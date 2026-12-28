import type { MediaAsset } from "../../lib/memory/schema";
import { reading } from "../../lib/memory/import/metadata";
import type { TimelineEvent } from "../../types";
import { TIME_RANGE } from "./coords";
import { datePosition } from "./memoryProjection";

export type GroupDecision = {
  assetIds: string[];
  title: string;
  date: string;
  eventId?: string;
  addToLine?: boolean;
};
export type DraftGroup = GroupDecision & { key: string };
export type GroupingDraft = { groups: DraftGroup[]; pending: string[]; next: number; order: Map<string,number> };
export const minDay = TIME_RANGE.startYear + "-01-01";
export const maxDay = TIME_RANGE.endYear + "-12-31";

export function pendingReason(asset: MediaAsset) {
  if (!asset.captureDay || asset.timeSource === "unknown") return "无可靠拍摄日期";
  try {
    // Validate the stored civil day, never the UTC instant, import time or file date.
    reading(asset.captureDay,asset.captureTime,asset.captureOffset,asset.timeSource ?? "unknown");
  } catch { return "拍摄时间无效"; }
  return datePosition(asset.captureDay) === null ? "超出时间轴范围" : "";
}

function clock(asset: MediaAsset) {
  if (!asset.captureTime || asset.capturePrecision === "day") return "~";
  const [time,decimal=""] = asset.captureTime.split(".");
  return (time.length === 5 ? time+":00" : time)+"."+decimal.padEnd(9,"0");
}

function titleFor(date: string) {
  return date ? Number(date.slice(5,7))+" 月 "+Number(date.slice(8))+" 日的回忆" : "我的回忆";
}

export function suggestGroups(assets: readonly MediaAsset[]): GroupingDraft {
  const buckets = new Map<string, { id: string; time: string; index: number }[]>();
  const pending: string[] = [], seen = new Set<string>();
  assets.forEach((asset,index)=>{
    if (seen.has(asset.id)) return;
    seen.add(asset.id);
    if (pendingReason(asset)) { pending.push(asset.id); return; }
    const day = asset.captureDay!;
    const list = buckets.get(day) ?? [];
    list.push({id:asset.id,time:clock(asset),index});
    buckets.set(day,list);
  });
  const groups = [...buckets.keys()].sort().map((date,index)=>{
    const items = buckets.get(date)!.sort((a,b)=>a.time < b.time ? -1 : a.time > b.time ? 1
      : a.index - b.index || a.id.localeCompare(b.id));
    return {key:"g"+index,title:titleFor(date),date,assetIds:items.map(item=>item.id)};
  });
  const order = new Map([...groups.flatMap(group=>group.assetIds),...pending].map((id,i)=>[id,i]));
  return {groups,pending,next:groups.length,order};
}

export function editGroup(
  draft: GroupingDraft, key: string, patch: Partial<Omit<DraftGroup,"key"|"assetIds">>,
): GroupingDraft {
  return {...draft,groups:draft.groups.map(group=>group.key === key
    ? {...group,...patch,...("eventId" in patch ? {addToLine:false} : {})} : group)};
}

// Stable partition. Only existing IDs can move and each stays in exactly one
// bucket. The target keeps its event, title and date, including across midnight.
export function moveSelected(draft: GroupingDraft, ids: ReadonlySet<string>, target: string): GroupingDraft {
  const dest = draft.groups.find(group=>group.key===target);
  if (!dest && target!=="new" && target!=="pending") throw Error("目标分组已变化，请重新选择。");
  const moved: string[] = [];
  function retain(values: string[], stay: boolean) {
    if (stay) return values;
    return values.filter(id=>{
      if (!ids.has(id)) return true;
      moved.push(id);
      return false;
    });
  }
  const groups = draft.groups.map(g=>({...g,assetIds:retain(g.assetIds,g===dest)})).filter(g=>g.assetIds.length);
  const pending = retain(draft.pending,target==="pending");
  if (!moved.length) return draft;
  const sequence = (a: string,b: string) => draft.order.get(a)! - draft.order.get(b)!;
  if (target==="pending") return {...draft,groups,pending:[...pending,...moved].sort(sequence)};
  if (dest) return {...draft,pending,groups:groups.map(g=>g.key===target ? {...g,assetIds:[...g.assetIds,...moved].sort(sequence)} : g)};
  const source = draft.groups.find(g=>g.assetIds.includes(moved[0]));
  const date = source?.date ?? "";
  const group = {key:"g"+draft.next,date,title:titleFor(date),assetIds:moved.sort(sequence)};
  const after = groups.findIndex(g=>g.key===source?.key);
  groups.splice(after < 0 ? groups.length : after+1,0,group);
  return {...draft,groups,pending,next:draft.next+1};
}

export function splitGroup(draft: GroupingDraft, key: string): GroupingDraft {
  const group = draft.groups.find(g=>g.key===key);
  if (!group || group.assetIds.length<2) return draft;
  let next = draft.next;
  const pieces = group.assetIds.map((id,i)=>i===0
    ? {...group,assetIds:[id]}
    : {key:"g"+next++,date:group.date,title:titleFor(group.date)+" · "+(i+1),assetIds:[id]});
  return {...draft,next,groups:draft.groups.flatMap(g=>g===group ? pieces : [g])};
}

export function groupDecisions(
  draft: GroupingDraft, assets: readonly MediaAsset[], events: readonly TimelineEvent[], memberIds: ReadonlySet<string>,
): GroupDecision[] {
  if (!draft.groups.length) throw Error("请先为选中的素材建立分组。");
  const available = new Set(assets.map(a=>a.id));
  const byId = new Map(events.map(event=>[event.id,event]));
  const targets = new Set<string>();
  const assigned = [...draft.pending,...draft.groups.flatMap(group=>group.assetIds)];
  if (assigned.length!==available.size || new Set(assigned).size!==available.size || assigned.some(id=>!available.has(id)))
    throw Error("选片范围已变化，请返回重新选片。");
  return draft.groups.map((group,index)=>{
    const label = "第 "+(index+1)+" 组";
    const assetIds = [...group.assetIds];
    if (!assetIds.length) throw Error(label+" 没有素材。");
    if (group.eventId) {
      const event = byId.get(group.eventId);
      if (!event) throw Error(label+" 的目标事件已不可用，请重新选择。");
      if (targets.has(event.id)) throw Error("多组指定了同一事件，请先合并这些分组。");
      targets.add(event.id);
      return {assetIds,title:event.title,date:event.date,eventId:event.id,
        addToLine:!memberIds.has(event.id) && group.addToLine===true};
    }
    if (!group.title.trim()) throw Error(label+" 请填写标题。");
    if (datePosition(group.date)===null)
      throw Error(label+" 请填写 "+TIME_RANGE.startYear+"–"+TIME_RANGE.endYear+" 年内有效的事件日期。");
    return {assetIds,title:group.title.trim(),date:group.date};
  });
}
