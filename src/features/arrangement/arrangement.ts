import { TIME_RANGE } from "../timeline/coords";
import type { TimelineEvent } from "../../types";

export const layouts = { free: "自由画布", long: "居中长轴" };
export const periods = ["日","周","月","季","年","自定义"] as const;
export type Period = typeof periods[number];
export type Range = { from: string; to: string; period: Period };
export type Side = -1 | 0 | 1;
export type Placement = { offset?: number; width?: number; height?: number };
export type Member = {
  id: string;
  note?: { title: string; date: string; description: string; materialIds?:string[]; glyph?:string };
  // A local clock annotation relative to the linked event's calendar day.
  minute?: number;
  duration?: number;
  positions: Record<string,Placement>;
};
export type Project = Range & {
  id: string; name: string; members: Member[];
  mode: keyof typeof layouts; spacing?:number; vertical: boolean; side: Side; snap: boolean;
  look: string; lines: "solid" | "dashed" | "none";
};
export type Row = { member: Member; event?: TimelineEvent; title: string; date: string; description: string; start: number; end: number };
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x,b));
export const DAY = 1440;
export const earliest=TIME_RANGE.startYear+"-01-01", latest=TIME_RANGE.endYear+"-12-31";
export const validEventDate=(date:string)=>valid(date) && date>=earliest && date<=latest;
// UTC here is a numbering system for calendar dates, independent of DST and device zone.
export const day = (date: string) => Date.parse(date + "T00:00:00Z") / 86400000;
export const iso = (n: number) => new Date(Math.floor(n)*86400000).toISOString().slice(0,10);
export const valid = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(day(s)) && iso(day(s))===s && s>="0100-01-01" && s<="9999-12-31";
export function today() {
  const now = new Date();
  return iso(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
}
export const clock = (v: number) => new Date(v*60000).toISOString().slice(11,16);
export function rangeOf(date: string, period: Period, step = 0, last = date): Range {
  const start = day(date);
  if (period==="日" || period==="周" || period==="自定义") {
    const days = period==="周" ? 7 : period==="日" ? 1 : day(last)-start+1;
    const from = start - (period==="周" ? ((start+3)%7+7)%7 : 0) + days*step;
    return { from: iso(from), to: iso(from+days-1), period };
  }
  const span = period==="年" ? 12 : period==="季" ? 3 : 1;
  const year = Number(date.slice(0,4));
  const month = span*(Math.floor((Number(date.slice(5,7))-1)/span)+step);
  const first = (m: number) => Date.UTC(year,m,1)/86400000;
  return { from: iso(first(month)), to: iso(first(month+span)-1), period };
}
export function resolveRows(members: Member[], events: TimelineEvent[]) {
  const byId = new Map(events.map(e=>[e.id,e]));
  const rows: Row[] = [];
  for (const member of members) {
    const event = member.note ? undefined : byId.get(member.id);
    const source = member.note || event;
    if (!source || !valid(source.date)) continue;
    const { title, date, description } = source;
    const holidayEnd = event?.eventType==="holiday" && event.specialConfig?.endDate;
    const start = day(date)*DAY + (member.minute ?? 0);
    const end = holidayEnd && valid(holidayEnd) && holidayEnd>=date
      ? (day(holidayEnd)+1)*DAY : start + (member.duration || 0);
    rows.push({ member, event, title, date, description, start, end });
  }
  return rows.sort((a,b)=>a.start-b.start);
}
export const overlaps = (r:Row, p:Range) => r.start<(day(p.to)+1)*DAY && Math.max(r.start+1,r.end)>day(p.from)*DAY;
export function extent(rows:Row[]): Range {
  const from = rows.reduce((t,r)=>Math.min(t,r.start), Infinity);
  const to = rows.reduce((t,r)=>Math.max(t,r.start,r.end-1), -Infinity);
  return rows.length ? { from:iso(from/DAY),to:iso(to/DAY),period:"自定义" } : rangeOf(today(),"月");
}
export const positionKey = (p: Project) => p.mode + (p.vertical?"V":"H") + p.side;
export function place(m:Member, p:Project, patch:Placement) {
  const k = positionKey(p);
  return {...m, positions:{...m.positions,[k]:{...m.positions[k], ...patch}}};
}

export type Camera = { zoom:number; pan:number };
export const home:Camera = { zoom:1, pan:0 };
export function projection(p:Project, length:number, camera:Camera) {
  const start = day(p.from)*DAY, end = (1+day(p.to))*DAY;
  const reversed = p.vertical && p.mode==="long";
  const inset = Math.min(p.vertical?82:98,length*.22);
  const base = Math.max(1,length-inset-(p.vertical?Math.min(125,length*.27):inset));
  const span = base*camera.zoom;
  const origin = reversed ? end : start;
  const k = (reversed?-1:1)*span/(end-start);
  const at = (time:number) => inset+camera.pan+(time-origin)*k;
  const time = (u:number) => origin+(u-inset-camera.pan)/k;
  const move = (pan:number, zoom = camera.zoom):Camera => ({zoom,pan:clamp(pan,base*(1-zoom),0)});
  // Keep the calendar instant under the pointer, including a moving pinch midpoint.
  function scale(z:number, anchor:number, destination = anchor) {
    const zoom = clamp(z,1,Math.max(32,Math.min(65536,(end-start)/DAY*8)));
    return move(destination-inset-(anchor-inset-camera.pan)*zoom/camera.zoom,zoom);
  }
  return {at,time,move,scale,start,end,k,inset,base};
}
export function ticks(view:ReturnType<typeof projection>, length:number, vertical:boolean) {
  const lo = Math.max(view.start,Math.min(view.time(0),view.time(length)));
  const hi = Math.min(view.end-1,Math.max(view.time(0),view.time(length)));
  const min = (vertical ? 36 : 65) / Math.abs(view.k);
  const step = [1,5,15,30,60,120,240,360,720,DAY,DAY*2,DAY*7,DAY*14].find(v=>v>=min);
  const result:{value:number; label:string}[] = [];
  if (step) {
    for(let t=Math.ceil(lo/step)*step;t<=hi;t+=step)
      result.push({value:t,label:step<DAY && t%DAY!==0?clock(t):iso(t/DAY).slice(5).replace("-","/")});
  } else {
    const stride = [1,2,3,6,12,24,60,120,240,600,1200,6000,12000,120000].find(v=>v*28*DAY>=min) || 120000;
    const d = new Date(lo*60000);
    for(let m=Math.floor((d.getUTCFullYear()*12+d.getUTCMonth())/stride)*stride; m<120000; m+=stride) {
      const value = Date.UTC(Math.floor(m/12),m%12,1)/60000;
      if(value>hi) break;
      if(value>=lo) result.push({value,label:stride>=12?iso(value/DAY).slice(0,4):iso(value/DAY).slice(0,7)});
    }
  }
  return result;
}

// Plan against the entire calendar window, not the currently visible slice.
// Panning and zooming never displace the rail across the screen.
export function frame(p:Project, rows:Row[], width:number, height:number, legacyFree=false) {
  const v=p.vertical, long=p.mode==="long", single=p.side!==0;
  const cross=v?width:height, short=cross<380;
  const gap = long && single && v ? clamp(cross*.3,86,222) : short ? 31 : 44;
  const rim = v ? 15 : 32;
  const room = Math.max(42,single?cross-rim-(long?30:18):cross/2-10);
  const cap = Math.max(42,room-gap-6);
  const usable=(v?height-86:width-32)-(p.spacing??24)*Math.max(0,rows.length-1);
  const natural=clamp(cross*(single ? .28 : .22),82,146);
  const size = Math.min(cap,natural,Math.max(v?68:90,usable/Math.max(1,rows.length)/(v?1:1.22)));
  const sorted = v && long ? [...rows].reverse() : rows;
  const same = new Map<number,number>();
  let lo=-rim, hi=rim;
  const key=positionKey(p);
  const previous=legacyFree ? positionKey({...p,mode:"free"}) : undefined;
  const boxes = sorted.map((row,i)=>{
    const {member:m,event}=row;
    // An old project can use its existing offsets and dimensions without
    // migrating the stored layout or writing over its free-canvas placements.
    const pos=previous ? {...m.positions[previous],...m.positions[key]} : m.positions[key] || {};
    const dir = p.side || Math.sign(pos.offset || 0) || (i%2?1:-1);
    const photo = !!(event?.coverAssetId || event?.mockImage);
    const desiredWidth=photo?size*1.22:clamp(64+Array.from(row.title).length*10,88,size*1.2);
    const w = Math.min(pos.width || (long ? desiredWidth : photo?184:156),v?cap:width*.72);
    const h = Math.min(pos.height || (long ? size : photo?128:96),v?height*.55:cap);
    const half=(v?w:h)/2;
    const near=gap+half, far=Math.max(near,room-half);
    const n=same.get(row.start)||0;
    same.set(row.start,n+1);
    const lane = long ? (single && !v ? i%2 : 0)
      : n ? (single?n:Math.floor(n/2)) : single ? i%2 : Math.floor(i/2)%2;
    const preferred=pos.offset!=null ? Math.abs(pos.offset)*room :
      near+Math.min(24,cross*.04)+lane*(2*half+14);
    const dist = clamp(preferred,near,far);
    lo=Math.min(lo,dir*dist-half);
    hi=Math.max(hi,dir*dist+half);
    return {row,w,h,offset:dir*dist};
  });
  const rail=long && boxes.length ? (cross-lo-hi)/2 : p.side===1?rim+10:p.side===-1?cross-rim-10:cross/2;
  return {rail,room,lo,hi,boxes,gap};
}

// Resolve dense clusters along the date axis only. Anchors never move.
// Each card keeps a leader to the real date and a bounded shift.
export function distribute(boxes:ReturnType<typeof frame>["boxes"], v:boolean, at:(value:number)=>number,
  first:number,last:number) {
  type Item=typeof boxes[number] & {anchor:number;center:number;group:Row[]};
  const placed:Item[]=[];
  // The window bounds move with the calendar, so panning cannot reflow a cluster.
  let nearby:{end:number; low:number; high:number; item:Item}[]=[];
  for(const box of boxes) {
    const {w,h,offset,row}=box;
    const half=(v?h:w)/2, across=(v?w:h)/2;
    const anchor=at(row.start);
    const low=offset-across, high=offset+across;
    nearby=nearby.filter(o=>o.end>=anchor-half-10);
    const natural=clamp(anchor,first+half,last-half);
    let center=natural, collision:Item|undefined;
    for(const o of nearby) {
      if(o.low>=high+5 || o.high<=low-5 || center>=o.end+half+9)continue;
      center=o.end+half+9;
      collision=o.item;
    }
    if(collision && (center>natural+half*2.3 || center>last-half)) {
      collision.group.push(row);
      continue;
    }
    const item:Item={...box,anchor,center,group:[row]};
    nearby.push({end:center+half,low,high,item});
    placed.push(item);
  }
  return placed;
}
export function snapStep(p:Project) {
  if(!p.snap)return 1;
  const days=day(p.to)-day(p.from)+1;
  return days<=1?15:days<=7?60:DAY;
}
export function snapTime(delta:number,p:Project) {
  const step = snapStep(p);
  return Math.round(delta/step)*step;
}

// Long axes preserve chronological order, including separate anchors for simultaneous
// records. Their distances are measured in card space, never in calendar milliseconds.
export function contentTrack(boxes:ReturnType<typeof frame>["boxes"], vertical:boolean,
  length:number, gap:number, camera:Camera) {
  return prepareContentTrack(boxes,vertical,length,gap)(camera);
}

// Compute widths once. Panning, coasting and pinching only transform a
// visible slice; tool drops and explicit location can still use all items.
export function prepareContentTrack(boxes:ReturnType<typeof frame>["boxes"], vertical:boolean,
  length:number, gap:number) {
  const edge=16, usable=Math.max(1,length-(vertical?70:16)-edge);
  const sizes=boxes.map(b=>Math.max(vertical?60:84,vertical?b.h:b.w));
  let total=0;
  const centres=sizes.map(size=>{
    const centre=total+size/2;
    total+=size+gap;
    return centre;
  });
  const extent=Math.max(0,total-gap);
  // Scale the *distances between anchors*. The two outer card margins keep
  // their actual screen size even at maximum zoom.
  const first=(sizes[0]??0)/2, last=(sizes[sizes.length-1]??0)/2;
  const span=(z:number)=>first+last+Math.max(0,extent-first-last)*z;
  const origin=(z:number)=>edge+first+Math.max(0,usable-span(z))/2;
  const minPan=(z:number)=>Math.min(0,usable-span(z));
  return function project(camera:Camera) {
  function move(pan:number,zoom=camera.zoom) {
    return {zoom,pan:clamp(pan,minPan(zoom),0)};
  }
  const {pan,zoom}=move(camera.pan);
  const at=(u:number)=>origin(zoom)+pan+(u-first)*zoom;
  function scale(value:number,anchor:number,destination=anchor) {
    const next=clamp(value,1,8);
    const u=(anchor-origin(zoom)-pan)/zoom;
    return move(destination-origin(next)-u*next,next);
  }
  function slice(left:number,right:number) {
    let i=0, end=centres.length;
    while(i<end){
      const mid=(i+end)>>>1;
      if(at(centres[mid])<left)i=mid+1;else end=mid;
    }
    const items=[];
    for(;i<centres.length;i++){
      const anchor=at(centres[i]);
      if(anchor>right)break;
      const box=boxes[i];
      items.push({...box,anchor,center:anchor,group:[box.row]});
    }
    return items;
  }
  let all:ReturnType<typeof slice>|undefined;
  return {move,scale,slice,get items(){return all??=slice(-Infinity,Infinity)},minPan:minPan(zoom),pan};
  };
}

// Symbols are content, not part of the event name. Give each record in a
// cluster a chance before filling remaining space with decorative stickers.
export function cardSymbols(rows:Row[]) {
  const main:string[]=[], decoration:string[]=[];
  for(const {event,title,member} of rows) {
    const glyph=member?.note?.glyph || event?.specialConfig?.glyph?.trim() ||
      (event?.eventType==="activity"?"⭐":event?.eventType==="place"?"📍":event?.eventType==="identity"?"📚":"");
    const emoji=title.match(/\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/gu)??[];
    const stickers=event?.stickers?.map(s=>s.glyph.trim()).filter(Boolean)??[];
    const first=glyph||stickers[0]||emoji[0]||event?.mood?.emoji;
    if(first)main.push(first);
    decoration.push(...stickers,...emoji);
  }
  return [...new Set([...main,...decoration])];
}
