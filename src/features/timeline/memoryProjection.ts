import { AXIS, axisXToDate, dateToAxisX, RANGE_END_MS, RANGE_START_MS } from "./coords";
import type { MemoryLayout } from "../../types";

export interface MemoryItem {
  id: string;
  title: string;
  text: string;
  date: string;
  kind: string;
  important?: boolean;
  imageUrl?: string;
  videoUrl?: string;
  glyphs?: string[];
  glyphOnly?: boolean;
  u: number | null;
}
export interface MemoryRow { key: string; label: string; items: MemoryItem[] }
export interface Lens { center: number; zoom: number }
export interface Stack { start: number; end: number; u: number; lane: number }

export const dayWidth = (AXIS.endX - AXIS.startX) * 86400000 / (RANGE_END_MS - RANGE_START_MS);
export const lastDateX = dateToAxisX("2100-12-31");
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function datePosition(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const x = dateToAxisX(date);
  return axisXToDate(x) === date ? x : null;
}

export function splitRows(items: MemoryItem[], config: MemoryLayout) {
  const groups = new Map<string, MemoryRow>();
  let index = 0;
  for (const item of items) {
    if (config.rule === "strict" && item.u === null) continue;
    const label = config.mode !== "wall" ? "全部" : item.u === null ? "未定日期"
      : config.group === "year" ? item.date.slice(0,4) + " 年"
      : config.group === "type" ? item.kind : "第 " + (1 + Math.floor(index / 6)) + " 组";
    const key = config.group + ":" + label;
    if (!groups.has(key)) groups.set(key, { key, label, items: [] });
    groups.get(key)!.items.push(item);
    index++;
  }
  return Array.from(groups.values());
}

export function limits(row: MemoryRow, strict: boolean) {
  return strict ? [AXIS.startX, lastDateX] : [0, Math.max(0, row.items.length-1)];
}
export function project(u: number, lens: Lens, width: number) {
  return width / 2 + (u - lens.center) * lens.zoom;
}
export function inverse(x: number, lens: Lens, width: number) {
  return lens.center + (x - width / 2) / lens.zoom;
}
export function anchoredLens(anchor: number, x: number, width: number, zoom: number, bounds: number[]) {
  return { center: clamp(anchor - (x - width / 2) / zoom, bounds[0], bounds[1]), zoom };
}
export function nearest(items: MemoryItem[], center: number, strict: boolean) {
  if (!strict) return clamp(Math.round(center), 0, items.length-1);
  let l = 0, h = items.length-1;
  while (l < h) {
    const m = (l+h) >> 1;
    if (items[m].u! < center) l = m+1;
    else h = m;
  }
  return l && Math.abs(items[l-1].u! - center) <= Math.abs(items[l].u! - center) ? l-1 : l;
}

// Lane occupancy is independent of pan, so cards don't jump when others enter the viewport.
export function pack(items: MemoryItem[], strict: boolean, lanes: number, minDistance: number) {
  const ends = Array<number>(lanes).fill(-Infinity);
  const stacks: Stack[] = [];
  for (let index=0; index<items.length; index++) {
    const u = strict ? items[index].u! : index;
    let lane = index % lanes;
    if (strict) {
      lane = -1;
      for (let j=0; j<lanes; j++) {
        const n = (index+j) % lanes;
        if (u - ends[n] >= minDistance) { lane = n; break; }
      }
      if (lane < 0 || index>0 && items[index-1].u === u) {
        // Sorted dates: while even the earliest lane is full, the whole
        // range joins the same stack. Keep absolute indices for lane parity.
        const earliest = Math.min(...ends);
        let lo=index+1, hi=items.length;
        if (lo<hi && (items[lo].u===u || items[lo].u!-earliest<minDistance)) {
          while (lo<hi) {
            const mid=(lo+hi)>>>1;
            const next=items[mid].u!;
            if(next===u || next-earliest<minDistance) lo=mid+1;
            else hi=mid;
          }
          index=lo-1;
        }
        stacks[stacks.length-1].end = index;
        continue;
      }
    }
    ends[lane] = u;
    stacks.push({ u, start:index, end:index, lane });
  }
  return stacks;
}

// In even mode grouping is independent of date, density and zoom. Compute
// just the slots intersecting the padded viewport, including tilted edges.
export function visibleEven(count:number, lanes:number, lens:Lens, width:number, margin:number): Stack[] {
  const first=Math.max(0,Math.ceil(inverse(-margin,lens,width)));
  const last=Math.min(count-1,Math.floor(inverse(width+margin,lens,width)));
  const result:Stack[]=[];
  for(let i=first;i<=last;i++) result.push({start:i,end:i,u:i,lane:i%lanes});
  return result;
}

export function visibleStacks(stacks: Stack[], lens: Lens, width: number, margin: number) {
  const left = inverse(-margin, lens, width), right = inverse(width+margin, lens, width);
  let low = 0, high = stacks.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (stacks[mid].u < left) low = mid+1;
    else high = mid;
  }
  let end = low;
  while (end < stacks.length && stacks[end].u <= right) end++;
  return stacks.slice(low,end);
}

export function memoryMetrics(width: number, height: number, config: MemoryLayout) {
  const wall = config.mode === "wall", bottom = config.mode === "bottom";
  const short = height < 320, mobile = width < 640;
  if (config.rule === "even") {
    // Two staggered rows share one pitch. Each upper connector passes between
    // the two cards below it. A single row leaves space for media on short screens.
    const lanes = bottom && height >= 394 ? 2 : 1;
    const slot = (height-44)/lanes;
    const desired = short ? 176 : mobile ? width*.438
      : wall ? clamp(width*.17,196,268) : clamp(width*.178,222,320);
    const wallHeight = Math.min(short ? 146 : 305,desired*config.size/100*(mobile ? 1.27 : 1.09))
      + 94 + config.rowGap*.65;
    const rowHeight = wall ? Math.min(wallHeight,Math.max(200,height)) : height;
    // Include the rope bend and the rotated lower corners at maximum zoom.
    const wallInset = rowHeight < 310 ? 110 : 128;
    const available = bottom ? slot-20 : rowHeight-(wall ? wallInset : 84);
    const ceiling = Math.max(1,Math.min(mobile ? width*.69 : Math.max(246,width*.315),
      Math.max(195,available*1.52),wall?360:450));
    const floor = Math.min(ceiling, mobile ? 134 : 166);
    const card = clamp(desired*config.size/100, floor,ceiling);
    // The camera advances by one event. Its limits must agree with the actual
    // rendered card size, including the extra space wanted for tilted photos.
    const gap = 12 + (config.gap-16)*(mobile ? .26 : .44);
    const pitch = (card+gap)/lanes;
    return {width,height,rowHeight,lanes,card,pitch,strict:false,wall,bottom,
      min:(floor+10)/lanes,max:(ceiling+gap)/lanes,initial:pitch,
      even:{floor,ceiling,gap,available}};
  }
  const base = short ? 148 : mobile ? Math.min(222,width*.52)
    : wall ? clamp(Math.min(width*.18,height*.36),164,265) : clamp(width*.204,205,310);
  const card = Math.min(base*config.size/100,width*.82);
  const rowHeight = wall ? Math.min(card*1.11,short ? 132 : mobile ? 235 : 263)+103+config.rowGap : height;
  const lanes = bottom ? clamp(Math.floor((height-44)/144),1,3) : 1;
  const pitch = card+config.gap;
  return { width, height, rowHeight, lanes, card, pitch, strict:true, wall, bottom,
    min: width*.94/(lastDateX-AXIS.startX), max: 160/dayWidth,
    initial: width/(dayWidth*(mobile?165:385)), even:null,
  };
}
export type Metrics = ReturnType<typeof memoryMetrics>;

// In even mode lens.zoom is pixels per event, not a scale factor for the image.
export function evenCardBox(m: Metrics,zoom:number) {
  if(!m.even) return null;
  const {floor,ceiling,gap,available}=m.even;
  const span=zoom*m.lanes;
  const gutter=span<m.pitch*m.lanes ? 10+(gap-10)*(zoom-m.min)/(m.pitch-m.min) : gap;
  const width=clamp(span-gutter,floor,ceiling);
  const height=Math.max(44,Math.min(available,
    m.wall ? Math.min(width*1.32,Math.max(m.card*(m.width<640 ? 1.22 : 1.08),width)) :
    m.bottom ? Math.min(width*1.25,Math.max(available*.93,width*.93)) :
    Math.min(width*1.34,Math.max(width*1.1,available*.68))));
  return {width,height,gap:span-width};
}
