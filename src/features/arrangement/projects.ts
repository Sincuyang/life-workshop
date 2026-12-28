import { notifyEventChange, reschedule } from "../../lib/eventDecisions";
import { createId, db } from "../../db";
import type { TimelineEvent } from "../../types";
import { DAY, extent, layouts, periods, rangeOf, resolveRows, today, valid, validEventDate, type Member, type Project } from "./arrangement";

// Local arrangement metadata only. Never put events, asset URLs or presentation copies here.
export type Book = { version:1; active:string; projects:Project[] };
export type Snapshot = { value:Book; raw:string|null; error?:string };
export const storageKey = (workspace:string, collection:string) =>
  "lifeWorkshop.arrangement.v1."+JSON.stringify([workspace,collection]);

export function project(name:string, vertical:boolean, events:TimelineEvent[]=[]):Project {
  const members = events.filter(e=>valid(e.date)).map(e=>({id:e.id, positions:{}}));
  const rows=resolveRows(members,events);
  const range=rows.length>1 && rows[0].date!==rows[rows.length-1].date ? extent(rows) : rangeOf(rows[0]?.date||today(),"月");
  return {id:createId("arr"),name,members,...range,mode:"long",vertical,side:vertical?1:-1,snap:true,look:"art:1",lines:"solid"};
}

function unique(list:{id:string}[]) {
  return new Set(list.map(item=>item.id)).size===list.length;
}
function isMember(m:Member) {
  return typeof m.id==="string" && !!m.id &&
    (!m.note || (typeof m.note.title==="string" && typeof m.note.description==="string" && valid(m.note.date) &&
      (m.note.materialIds===undefined || (Array.isArray(m.note.materialIds)&&m.note.materialIds.every(id=>typeof id==="string"))) &&
      (m.note.glyph===undefined || typeof m.note.glyph==="string"))) &&
    (m.minute===undefined || (Number.isInteger(m.minute) && m.minute>=0 && m.minute<DAY)) &&
    (m.duration===undefined || (Number.isInteger(m.duration) && m.duration>=0 && m.duration<=366*DAY)) &&
    !!m.positions && typeof m.positions==="object" && !Array.isArray(m.positions) &&
    Object.values(m.positions).every(pos=>pos && typeof pos==="object" &&
      (pos.offset===undefined || (Number.isFinite(pos.offset) && Math.abs(pos.offset)<=1)) &&
      [pos.width,pos.height].every(n=>n===undefined || (Number.isFinite(n) && n>0 && n<=800)));
}
function isProject(p:Project) {
  return typeof p.id==="string" && typeof p.name==="string" && valid(p.from) && valid(p.to) && p.from<=p.to &&
    (p.spacing===undefined || (Number.isFinite(p.spacing) && p.spacing>=10 && p.spacing<=80)) &&
    periods.includes(p.period) && Object.prototype.hasOwnProperty.call(layouts,p.mode) && [-1,0,1].includes(p.side) &&
    typeof p.vertical==="boolean" && typeof p.snap==="boolean" && typeof p.look==="string" &&
    ["solid","dashed","none"].includes(p.lines) && Array.isArray(p.members) && p.members.every(isMember) && unique(p.members);
}
export function loadBook(key:string, initial:Project):Snapshot {
  const fallback:Book={version:1,active:initial.id,projects:[initial]};
  try {
    const raw=localStorage.getItem(key);
    if(raw===null) return {raw,value:fallback};
    const value:Book=JSON.parse(raw);
    // Adapt K51 grid projects in memory only. Keep the original saved positions.
    if(value.version===1 && Array.isArray(value.projects)) {
      for(const p of value.projects)if(String(p.mode)==="grid") {
        p.mode="free";
        for(const m of p.members)for(const [name,pos] of Object.entries(m.positions)) {
          if(/^grid[HV](-1|0|1)$/.test(name))m.positions[name.replace("grid","free")]??=pos;
        }
      }
    }
    if(value.version!==1 || !Array.isArray(value.projects) || !value.projects.every(isProject) ||
       !unique(value.projects) || !value.projects.some(p=>p.id===value.active)) throw Error();
    return {raw,value};
  } catch {
    return {raw:null,value:fallback,error:"本机编排无法读取，已保护原有数据。请检查浏览器存储。"};
  }
}
export function saveBook(key:string, previous:Snapshot, value:Book):Snapshot {
  if(previous.error) throw Error(previous.error);
  if(!value.projects.every(isProject)) throw Error("请检查编排的日期、持续时间和卡片尺寸。");
  if(localStorage.getItem(key)!==previous.raw) throw Error("其他标签页已更新编排，请刷新后重试。");
  const raw=JSON.stringify(value);
  localStorage.setItem(key,raw);
  return {raw,value};
}

// Compare and change the day in the same transaction. A concurrent editor's
// title, tags, asset links and main timeline geometry must never be written back.
export async function changeLinkedDate(source:TimelineEvent, date:string, collection:string, key:string, raw:string|null) {
  if(!validEventDate(date))return false;
  const policy=reschedule(source,date);
  if (!policy) return false;
  const changed=await db.transaction("rw",db.events,async()=>{
    const current=await db.events.get(source.id);
    if(!current || current.updatedAt!==source.updatedAt || current.date!==source.date ||
      current.workspaceId!==source.workspaceId || current.collectionId!==collection ||
      (current.eventType && current.eventType!=="normal") || localStorage.getItem(key)!==raw)return false;
    return (await db.events.update(source.id,{...policy,date,updatedAt:new Date().toISOString()}))===1;
  });
  if (changed) notifyEventChange([source.id]);
  return changed;
}
