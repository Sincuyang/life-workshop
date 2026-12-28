import type { TimelineEvent } from "../../types";
import { AXIS } from "./coords";
import {
  anchoredLens, clamp, datePosition, dayWidth, inverse, lastDateX, nearest, pack, project,
  visibleStacks, type Lens, type MemoryItem, type Stack,
} from "./memoryProjection";

export type StoryItem = {
  event: TimelineEvent; sortKey: string; imageUrl?: string; videoUrl?: string; source: string; count: number;
};
export type Rule = "strict" | "even";
export type Direction = "horizontal" | "vertical";
export type Level = "year" | "month" | "day" | "event";
type Point = MemoryItem & { item:StoryItem; u:number };
type Bucket = Point & { start:number; end:number };

function compare(a:string,b:string) { return a<b ? -1 : a>b ? 1 : 0; }
function clock(event: TimelineEvent) {
  const c = event.specialConfig;
  const value = c?.clock || c?.dueTime || c?.targetTime;
  return value && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value) ? value : "~";
}

// Index once per input change. Calendar groups always anchor at the first
// actual date in their range. Same-day members share a single exact point.
export function indexStory(items: StoryItem[], rule:Rule) {
  const outside: StoryItem[] = [];
  const points: Point[] = [];
  for (const item of items) {
    const event = item.event;
    const u = datePosition(event.date);
    if (u === null && rule === "strict") { outside.push(item); continue; }
    points.push({ item, u:u ?? 0, id:event.id, title:event.title, text:event.description,
      kind:event.eventType ?? "normal", date:event.date });
  }
  points.sort((a,b)=>(rule==="strict" ? a.u-b.u || compare(clock(a.item.event),clock(b.item.event)) : 0)
    || compare(a.item.sortKey,b.item.sortKey) || compare(a.id,b.id));
  const indices = new Map<string,number>();
  const buckets: Record<"year"|"month"|"day",Bucket[]> = {year:[],month:[],day:[]};
  const even:Stack[] = [];
  points.forEach((point,index)=>{
    indices.set(point.id,index);
    if (rule === "even") {
      point.u = index;
      even.push({u:index,start:index,end:index,lane:index%2});
      return;
    }
    for (const level of ["year","month","day"] as const) {
      const list = buckets[level], last = list[list.length-1];
      const length = level==="year" ? 4 : level==="month" ? 7 : 10;
      if (last && last.date.slice(0,length)===point.date.slice(0,length)) last.end = index;
      else list.push({...point,start:index,end:index});
    }
  });
  // Pick preview media in O(1) even for a day containing thousands of events.
  const nextPhoto:number[]=[], nextVideo:number[]=[];
  for(let i=points.length-1;i>=0;i--) {
    const {item} = points[i];
    nextPhoto[i] = item.imageUrl && item.event.contentType!=="text" ? i : nextPhoto[i+1] ?? Infinity;
    nextVideo[i] = item.videoUrl && item.event.contentType!=="text" ? i : nextVideo[i+1] ?? Infinity;
  }
  return { rule,points,indices,outside,buckets,even,nextPhoto,nextVideo };
}
export type StoryIndex = ReturnType<typeof indexStory>;

export function storyFrame(index:StoryIndex, direction:Direction, width:number, height:number) {
  const vertical = direction==="vertical";
  const length = Math.max(1,vertical ? height : width);
  const cross = Math.max(1,vertical ? width : height);
  const lanes = cross >= (vertical ? 644 : 348) ? 2 : 1;
  const axis = lanes===2 ? cross/2 : vertical ? Math.min(68,cross*.24) : Math.max(0,cross-29);
  const margin = vertical ? 18 : lanes===2 ? 32 : 14;
  const room = Math.max(1,(lanes===2 ? cross/2 : vertical ? cross-axis : axis)-margin-9);
  const breadth = Math.min(room, vertical ? 410 : 275);
  const extent = Math.max(1,Math.min(length*.78, vertical ? clamp(length*.35,127,192) : clamp(length*.45,158,265)));
  const count = index.points.length, start=index.points[0]?.u ?? AXIS.startX, end=index.points[count-1]?.u ?? start;
  const even = index.rule==="even";
  const bounds = even ? [0,Math.max(0,count-1)] : [AXIS.startX,lastDateX];
  const min = even ? (vertical?110:138)/lanes : Math.max(.001,(length-extent-24)/(lastDateX-AXIS.startX));
  const max = even ? (extent*1.25+40)/lanes : 360/dayWidth;
  const span = Math.max(1,length-extent-24);
  const ideal = even ? Math.min((extent+20)/lanes, span/Math.max(1,count-1)) :
    end>start ? span/(end-start) : 96/dayWidth;
  const fit: Lens = {center:(start+end)/2,zoom:clamp(ideal,min,Math.max(min,max))};
  return {vertical,length,cross,lanes,axis,margin,breadth,extent,bounds,min,max:Math.max(min,max),fit,even};
}
export type Frame = ReturnType<typeof storyFrame>;
export function moveStory(frame:Frame, lens:Lens, from:number, to:number, factor=1) {
  const anchor = inverse(from,lens,frame.length);
  return anchoredLens(anchor,to,frame.length,clamp(lens.zoom*factor,frame.min,frame.max),frame.bounds);
}
export function focusStory(index:StoryIndex,lens:Lens,selected?:string) {
  const pin=selected ? index.indices.get(selected) : undefined;
  if(pin!==undefined && Math.abs(index.points[pin].u-lens.center)*lens.zoom<.1)return pin;
  return index.points.length ? nearest(index.points,lens.center,index.rule==="strict") : -1;
}

const levels = ["year","month","day","event"] as const;
// Hysteresis prevents calendar levels from flickering around a boundary.
export function storyLevel(frame:Frame, zoom:number, previous?:Level):Level {
  if(frame.even)return "event";
  const pixels = zoom*dayWidth;
  const thresholds = [.6,5,56].map(n=>n*frame.extent/210);
  let level=previous?levels.indexOf(previous):0;
  while(level<3 && pixels>=thresholds[level]*(previous?1.09:1))level++;
  while(level>0 && pixels<thresholds[level-1]*.91)level--;
  return levels[level];
}

// Quantize only collision calculations. The projected positions always use the
// exact live lens, and pan/zoom within a band reuses the same packed array.
export function collisionZoom(zoom:number) {
  return Math.pow(1.15,Math.floor(Math.log(zoom)/Math.log(1.15)));
}
export function groupStory(index:StoryIndex, frame:Frame, level:Level, zoomFloor:number):Stack[] {
  if(frame.even)return index.even;
  const buckets=index.buckets[level==="event"?"day":level];
  return pack(buckets,true,frame.lanes,(frame.extent+14)/zoomFloor).map(stack=>({
    ...stack,start:buckets[stack.start].start,end:buckets[stack.end].end,
  }));
}
export function storyWindow(index:StoryIndex, frame:Frame, groups:Stack[], lens:Lens & {selected?:string}, focus:number) {
  const extent = frame.even ? Math.min(frame.extent,lens.zoom*frame.lanes-12) : frame.extent;
  return visibleStacks(groups,lens,frame.length,extent/2+6).map(group=>{
    const position = project(group.u,lens,frame.length);
    const current = focus>=group.start && focus<=group.end;
    const cover=index.nextPhoto[group.start]<=group.end ? index.nextPhoto[group.start] :
      index.nextVideo[group.start]<=group.end ? index.nextVideo[group.start] : group.start;
    const point = index.points[current && lens.selected===index.points[focus].id ? focus : cover];
    const before=frame.lanes===2 ? group.lane===0 : !frame.vertical;
    const offset=frame.axis+(before ? -frame.margin-frame.breadth : frame.margin);
    const edge=before ? offset+frame.breadth : offset;
    const box = frame.vertical
      ? {left:offset,top:position-extent/2,width:frame.breadth,height:extent}
      : {left:position-extent/2,top:offset,width:extent,height:frame.breadth};
    return {group,current,point,position,edge,box};
  });
}
