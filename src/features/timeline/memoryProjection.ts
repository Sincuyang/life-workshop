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
  items.forEach((item, index) => {
    const u = strict ? item.u! : index;
    const previous = stacks[stacks.length-1];
    let lane = index % lanes;
    if (strict) {
      lane = -1;
      for (let j=0; j<lanes; j++) {
        const n = (index+j) % lanes;
        if (u - ends[n] >= minDistance) { lane = n; break; }
      }
      if (lane < 0 || previous && items[previous.end].u === u) {
        previous.end = index;
        return;
      }
    }
    ends[lane] = u;
    stacks.push({ u, start:index, end:index, lane });
  });
  return stacks;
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
  const base = short ? 148 : mobile ? Math.min(222,width*.52)
    : wall ? clamp(Math.min(width*.18,height*.36),164,265) : clamp(width*.204,205,310);
  const card = Math.min(base*config.size/100,width*.82);
  const rowHeight = wall ? Math.min(card*1.11,short ? 132 : mobile ? 235 : 263)+103+config.rowGap : height;
  const lanes = bottom ? clamp(Math.floor((height-44)/144),1,3) : 1;
  const pitch = card+config.gap;
  const strict = config.rule === "strict";
  return { width, height, rowHeight, lanes, card, pitch, strict, wall, bottom,
    min: strict ? width*.94/(lastDateX-AXIS.startX) : pitch*.45,
    max: strict ? 160/dayWidth : pitch*2.5,
    initial: strict ? width/(dayWidth*(mobile?165:385)) : pitch,
  };
}
export type Metrics = ReturnType<typeof memoryMetrics>;
