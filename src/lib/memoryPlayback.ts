/** Pure clock for the ArtDesk memory slideshow. Dates are calendar keys, never timezone-converted local instants. */
export type MemoryPlaybackMode = "single" | "week";
export type MemoryPlaybackItem = { id: string; date: string; photo?: string };
export interface MemoryPlaybackFrame {
  id: string; itemIds: string[]; dateStart: string; dateEnd: string; dateLabel: string;
  startMs: number; endMs: number; photoCount: number;
}
export interface MemoryPlaybackPlan { mode: MemoryPlaybackMode; unitMs: number; totalMs: number; frames: MemoryPlaybackFrame[] }
export interface MemoryPlaybackPosition {
  frame: MemoryPlaybackFrame; frameIndex: number; offsetMs: number;
  frameProgress: number; overallProgress: number; ended: boolean;
}
export const MEMORY_PLAYBACK_UNIT_MS = 3200;
const DAY_MS = 86_400_000;

function calendarMs(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const value = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== date) return null;
  return value;
}
function dateKey(value: number) { return new Date(value).toISOString().slice(0, 10); }

/** Monday through Sunday inclusive. Invalid/missing dates are not silently assigned to another week. */
export function memoryWeekRange(date: string): { start: string; end: string } | null {
  const value = calendarMs(date);
  if (value === null) return null;
  const mondayOffset = (new Date(value).getUTCDay() + 6) % 7;
  const start = value - mondayOffset * DAY_MS;
  return { start: dateKey(start), end: dateKey(start + 6 * DAY_MS) };
}

/**
 * One clock unit per item, or one unit per Monday-based week. The same-week photographs stay together;
 * undated items are retained as individual units rather than being dropped or attached to an arbitrary week.
 */
export function buildMemoryPlaybackPlan<T extends MemoryPlaybackItem>(items: T[], mode: MemoryPlaybackMode, unitMs = MEMORY_PLAYBACK_UNIT_MS): MemoryPlaybackPlan {
  const duration = Math.max(1, Math.round(Number.isFinite(unitMs) ? unitMs : MEMORY_PLAYBACK_UNIT_MS));
  const definitions: Array<Omit<MemoryPlaybackFrame, "startMs" | "endMs">> = [];
  if (mode === "single") {
    for (const item of items) {
      const week = memoryWeekRange(item.date);
      const dateStart = week ? item.date : "", dateEnd = dateStart;
      definitions.push({ id: "item:" + item.id, itemIds: [item.id], dateStart, dateEnd,
        dateLabel: dateStart || item.date || "未定日期", photoCount: item.photo ? 1 : 0 });
    }
  } else {
    const weeks = new Map<string, { start: string; end: string; items: T[] }>();
    const undated: typeof definitions = [];
    for (const item of items) {
      const week = memoryWeekRange(item.date);
      if (!week) {
        undated.push({ id: "undated:" + item.id, itemIds: [item.id], dateStart: "", dateEnd: "",
          dateLabel: item.date || "未定日期", photoCount: item.photo ? 1 : 0 });
        continue;
      }
      const group = weeks.get(week.start) ?? { ...week, items: [] };
      group.items.push(item); weeks.set(week.start, group);
    }
    for (const week of [...weeks.values()].sort((a, b) => a.start.localeCompare(b.start))) {
      definitions.push({ id: "week:" + week.start, itemIds: week.items.map(item => item.id),
        dateStart: week.start, dateEnd: week.end, dateLabel: week.start + " — " + week.end,
        photoCount: week.items.filter(item => item.photo).length });
    }
    definitions.push(...undated);
  }
  const frames = definitions.map((definition, index) => ({
    ...definition, startMs: index * duration, endMs: (index + 1) * duration,
  }));
  return { mode, unitMs: duration, totalMs: frames.length * duration, frames };
}

/** Clamp to [0,totalMs]. Reaching totalMs keeps the final photograph/date on screen and reports ended. */
export function locateMemoryPlayback(plan: MemoryPlaybackPlan, elapsedMs: number): MemoryPlaybackPosition | null {
  return locatePlaybackFrame(plan, elapsedMs);
}

/** A frame may include its own hold and travel times. Endpoints belong to the next frame except at the end. */
export function locatePlaybackFrame<T extends { startMs: number; endMs: number }>(
  plan: { frames: T[]; totalMs: number }, elapsedMs: number,
) {
  if (!plan.frames.length || !(plan.totalMs > 0)) return null;
  const clamped = Math.max(0, Math.min(plan.totalMs, Number.isFinite(elapsedMs) ? elapsedMs : 0));
  let low = 0, high = plan.frames.length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (plan.frames[mid].endMs <= clamped) low = mid + 1;
    else high = mid;
  }
  const frame = plan.frames[low], offsetMs = clamped - frame.startMs;
  return { frame, frameIndex: low, offsetMs, frameProgress: offsetMs / (frame.endMs - frame.startMs),
    overallProgress: clamped / plan.totalMs, ended: clamped === plan.totalMs };
}

export function memoryPlaybackStartForItem(plan: MemoryPlaybackPlan, itemId: string) {
  return plan.frames.find(frame => frame.itemIds.includes(itemId))?.startMs ?? 0;
}
export function formatMemoryPlaybackTime(ms: number) {
  const seconds = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}
