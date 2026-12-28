import { db } from "../db";
import { localDateKey } from "../importantEvents";
import type { TimelineEvent } from "../types";
import { policyKeys, validateDecision, type EventPolicyFields } from "./eventPolicy";

type Decision = Pick<TimelineEvent,"id"|"collectionId"|"workspaceId"|"updatedAt"|"date"> & EventPolicyFields;
const conflict = "记录已变更，请刷新后重试。";

export function checkEventVersion(saved:TimelineEvent|undefined, expected:Decision|undefined): asserts saved is TimelineEvent {
  if(!saved || !expected || saved.id!==expected.id || saved.collectionId!==expected.collectionId ||
    saved.workspaceId!==expected.workspaceId || saved.updatedAt!==expected.updatedAt ||
    policyKeys.some(k=>saved[k]!==expected[k])) throw Error(conflict);
}

function tick(previous:string) {
  return new Date(Math.max(Date.now(),(Date.parse(previous)||0)+1)).toISOString();
}

// Revalidate every target before changing any of them. Keep original absence
// for legacy rows, including when undoing an explicit first confirmation.
export async function decideEvents(events:TimelineEvent[], ids:string[], patch:EventPolicyFields) {
  const keys=Object.keys(patch);
  if(!ids.length || !keys.length || keys.some(k=>!policyKeys.includes(k as keyof EventPolicyFields) ||
    patch[k as keyof EventPolicyFields]===undefined)) throw Error("请选择记录和有效操作。");
  const unique = [...new Set(ids)];
  const expected = new Map(events.map(event=>[event.id,event]));
  const today = localDateKey();
  const changes = await db.transaction("rw",db.events,async()=>{
    const loaded = await db.events.bulkGet(unique);
    const rows = loaded.map((before,i)=>{
      checkEventVersion(before,expected.get(unique[i]));
      const next={...before,...patch,updatedAt:tick(before.updatedAt)};
      validateDecision(next,today);
      return {before,next};
    });
    await db.events.bulkPut(rows.map(r=>r.next));
    return rows;
  });
  return () => db.transaction("rw",db.events,async()=>{
    const current=await db.events.bulkGet(unique);
    const restored=changes.map(({before,next},i)=>{
      const row=current[i];
      checkEventVersion(row,next);
      return {...before,updatedAt:tick(row.updatedAt)};
    });
    await db.events.bulkPut(restored);
  });
}

export function reschedule(event:TimelineEvent, date:string): EventPolicyFields | null {
  if(date===event.date || !event.occurrenceStatus || event.occurrenceStatus==="pending") return {};
  if(event.occurrenceStatus==="occurred" && date<=localDateKey()) return {};
  if(event.occurrenceStatus==="occurred" || (event.occurrenceStatus==="notOccurred" && date>localDateKey())) {
    return window.confirm("新日期在未来。改为待确认并重新计划？取消将还原原日期。") ? {occurrenceStatus:"pending"} : null;
  }
  return window.confirm("是否重新计划为待确认？选择取消会保留原来的实际状态，仅修改日期。")
    ? {occurrenceStatus:"pending"} : {};
}

const channelName = "lifeworkshop.event-policy.v1";
// A notification is only an invalidation. Never trust another tab to supply an event.
export function notifyEventChange(ids:string[]) {
  if(typeof window==="undefined" || !window.BroadcastChannel) return;
  try {
    const channel=new BroadcastChannel(channelName);
    channel.postMessage(ids);
    channel.close();
  } catch { /* An isolated browser context may not support tab messages. */ }
}
export function listenEventChanges(update:(events:TimelineEvent[])=>void) {
  if(!window.BroadcastChannel) return;
  let channel:BroadcastChannel;
  try { channel=new BroadcastChannel(channelName); } catch { return; }
  let stopped=false;
  channel.onmessage=async({data})=>{
    if(!Array.isArray(data) || !data.length || !data.every(v=>typeof v==="string")) return;
    try {
      const rows=await db.events.bulkGet(data);
      if(!stopped) update(rows.filter((r):r is TimelineEvent=>!!r));
    } catch (error) { console.warn("未能重新核对另一窗口的事件，请刷新。",error); }
  };
  return ()=>{ stopped=true; channel.close(); };
}
