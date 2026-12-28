import type { AssetRecord, AssetReference, ImportantEventRecord, TimelineEvent } from "../../types";
import { locatePlaybackFrame, memoryWeekRange } from "../../lib/memoryPlayback";
import { clamp, datePosition, dayWidth } from "./memoryProjection";
import { dateToAxisX } from "./coords";

export const units = { single: "逐事件", day: "按日", week: "按周", month: "按月", quarter: "按季度", year: "按年" };
export type Unit = keyof typeof units;
export type Layout = "card" | "center" | "bottom" | "single" | "wall";
export const kinds = { image: "照片", video: "视频", diary: "日记", event: "普通事件", important: "重要事件" };
export interface Media { id: string; kind: "image" | "video"; url: string; title: string }
export interface Entry {
  id: string; title: string; date: string; kind: "diary" | "event" | "important"; text: string; media: Media[];
}
export interface Settings {
  all: boolean; globalImportant: boolean; from: string; to: string; reverse: boolean;
  kinds: (keyof typeof kinds)[]; visualOnly: boolean; weekStart: "monday" | "range";
  singleSeconds: number; overrides: Record<string, number>; groupSeconds: number;
  gap: "skip" | "real" | "limit"; perDay: number; limit: number;
}
export function defaults(): Settings {
  return { all: false, globalImportant: false, from: "", to: "", reverse: false,
    kinds: ["image", "video", "event", "diary", "important"], visualOnly: false, weekStart: "monday",
    singleSeconds: 6, overrides: {}, groupSeconds: 10, gap: "skip", perDay: 1, limit: 3 };
}

// Resolve a cover and all event attachments once per source change, not on every animation frame.
export function readEntries(events: TimelineEvent[], important: ImportantEventRecord[], assets: AssetRecord[],
  refs: AssetReference[], urls: Record<string, string>, images: boolean, descriptions: boolean, failed: Set<string>) {
  const byId = new Map(assets.map(a => [a.id, a]));
  const attached = new Map<string, string[]>();
  if (images) for (const ref of refs) {
    if (ref.targetType === "libraryItem") continue;
    const list = attached.get(ref.eventId) ?? [];
    list.push(ref.assetId);
    attached.set(ref.eventId, list);
  }
  const entries: Entry[] = events.map(e => {
    const media: Media[] = [];
    if (images) {
      const ids = new Set([e.coverAssetId, ...(attached.get(e.id) ?? [])]);
      for (const id of ids) {
        if (!id || !urls[id] || failed.has(urls[id])) continue;
        const a = byId.get(id);
        if (a && (a.kind === "video" || a.kind === "image"))
          media.push({ id, kind: a.kind, url: urls[id], title: e.title || a.name });
      }
      if (!media.length && !e.coverAssetId && !attached.has(e.id) && e.mockImage && e.contentType !== "text" && !failed.has(e.mockImage))
        media.push({ id: "mock:" + e.id, kind: "image", url: e.mockImage, title: e.title });
    }
    const type = e.eventType ?? "normal";
    return { id: "event:" + e.id, title: e.title, date: e.date, text: descriptions ? e.description : "", media,
      kind: type === "normal" ? "diary" : ["milestone", "anniversary", "deadline", "countdown", "memory"].includes(type) ? "important" : "event" };
  });
  for (const e of important) entries.push({ id: "important:" + e.id, title: e.title, date: e.startDate,
    kind: "important", text: descriptions ? e.description : "", media: [] });
  return entries;
}

const DAY = 86400000;
const ordinal = (s: string) => Date.parse(s + "T00:00:00Z") / DAY;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// Calendar arithmetic on date keys only. Local axis projection happens after grouping.
function period(date: string, unit: Unit, origin: string, options: Settings) {
  if (unit === "single" || unit === "day") return { start: date, end: date };
  if (unit === "week") {
    if (options.weekStart === "monday") return memoryWeekRange(date)!;
    const day = ordinal(date) - (ordinal(date) - ordinal(origin)) % 7;
    return { start: iso(day * DAY), end: iso((day + 6) * DAY) };
  }
  const [y, m] = date.split("-").map(Number);
  const months = unit === "month" ? 1 : unit === "quarter" ? 3 : 12;
  const month = Math.floor((m - 1) / months) * months;
  return { start: iso(Date.UTC(y, month, 1)), end: iso(Date.UTC(y, month + months, 0)) };
}

export interface Frame {
  start: string; end: string; entries: Entry[]; media: Media[];
  fromX: number; toX: number; enterX: number; leaveX: number; startMs: number; endMs: number; holdMs: number; gapDays: number;
}
export interface Reel { frames: Frame[]; totalMs: number; unit: Unit; reverse: boolean; excluded: number }

export function makeReel(source: Entry[], unit: Unit, options: Settings, today: string): Reel {
  const eligible = source.filter(e => e.date <= today && datePosition(e.date) !== null &&
    (e.title.trim() || e.text.trim() || e.media.length)).sort((a, b) => a.date.localeCompare(b.date));
  const origin = options.from || eligible[0]?.date;
  const groups = new Map<string, Frame>();
  for (const entry of eligible) {
    if (entry.date < origin || options.to && entry.date > options.to) continue;
    const media = entry.media.filter(m => options.kinds.includes(m.kind));
    if (!media.length && (options.visualOnly || !options.kinds.includes(entry.kind) || !(entry.text.trim() || entry.title.trim()))) continue;
    const { start, end } = period(entry.date, unit, origin, options);
    const key = unit === "single" ? entry.id : start;
    if (!groups.has(key)) {
      const left = start < "2000-01-01" ? "2000-01-01" : start;
      const right = end > "2100-12-31" ? "2100-12-31" : end;
      const seconds = unit === "single" ? options.overrides[entry.id] ?? options.singleSeconds : options.groupSeconds;
      groups.set(key, { start: left, end: right, entries: [], media: [],
        enterX: 0, leaveX: 0, fromX: dateToAxisX(options.reverse ? right : left), toX: dateToAxisX(options.reverse ? left : right),
        startMs: 0, endMs: 0, holdMs: seconds * 1000, gapDays: 0 });
    }
    groups.get(key)!.entries.push({ ...entry, media });
  }
  const frames = Array.from(groups.values());
  if (options.reverse) frames.reverse();
  let totalMs = 0;
  frames.forEach((frame, i) => {
    frame.media = Array.from(new Map(frame.entries.flatMap(e => e.media).map(m => [m.id, m])).values());
    const next = frames[i + 1];
    // A slow approach while reading, then a faster crossing. A shared date never drifts.
    const prev = frames[i - 1];
    const drift = unit === "single" || unit === "day" ? dayWidth * .18 * (options.reverse ? -1 : 1) : 0;
    frame.enterX = prev && prev.toX !== frame.fromX ? frame.fromX - drift : frame.fromX;
    frame.leaveX = next && next.fromX !== frame.toX ? frame.toX + drift : frame.toX;
    let travel = 0;
    if (next && frame.toX !== next.fromX) {
      frame.gapDays = Math.max(0, (options.reverse ? ordinal(frame.start) - ordinal(next.end)
        : ordinal(next.start) - ordinal(frame.end)) - 1);
      travel = 1200;
      if (frame.gapDays && options.gap !== "skip") {
        const real = frame.gapDays * options.perDay;
        travel = (options.gap === "real" ? real : Math.min(options.limit, real)) * 1000;
      }
    }
    frame.startMs = totalMs;
    totalMs += frame.holdMs + travel;
    frame.endMs = totalMs;
  });
  return { frames, unit, totalMs, reverse: options.reverse, excluded: source.length - eligible.length };
}

export function atTime(reel: Reel, elapsed: number) {
  const position = locatePlaybackFrame(reel, elapsed);
  if (!position) return null;
  const { frame, frameIndex, offsetMs } = position;
  const next = reel.frames[frameIndex + 1];
  const hold = Math.min(1, offsetMs / frame.holdMs);
  const travel = frame.endMs - frame.startMs - frame.holdMs;
  const p = travel > 0 ? clamp((offsetMs - frame.holdMs) / travel, 0, 1) : 0;
  const eased = p * p * (3 - 2 * p);
  const center = p && next ? frame.leaveX + (next.enterX - frame.leaveX) * eased
    : frame.enterX + (frame.leaveX - frame.enterX) * hold;
  return { ...position, center, travel: p, hold };
}
export type Moment = NonNullable<ReturnType<typeof atTime>>;

// Invert the same monotonic camera path, including the eased empty intervals.
// Constant stretches (same-day events) retain their current item until the user leaves that date.
export function timeAtX(reel: Reel, x: number, current: number) {
  const { frames, reverse } = reel;
  if (!frames.length) return 0;
  const here = atTime(reel, current)!;
  if (Math.abs(here.center - x) < 1e-9) return current;
  if (reverse ? x >= frames[0].fromX : x <= frames[0].fromX) return 0;
  const last = frames[frames.length - 1];
  if (reverse ? x <= last.toX : x >= last.toX) return last.endMs - .001;
  let low = 0, high = reel.totalMs;
  while (high - low > .001) {
    const mid = (low + high) / 2;
    const u = atTime(reel, mid)!.center;
    if (reverse ? u > x : u < x) low = mid;
    else high = mid;
  }
  return high;
}

export function frameAtDate(reel: Reel, date: string) {
  const match = reel.frames.find(f => date >= f.start && date <= f.end ||
    (reel.reverse ? f.end < date : f.start > date));
  return match ?? reel.frames[reel.frames.length - 1];
}
