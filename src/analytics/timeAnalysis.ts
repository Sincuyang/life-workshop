import { eventMoodPresets } from "../features/timeline/eventMoods";
import { localDateKey } from "../importantEvents";
import type { ActivityIntervalRecord, TimelineEvent } from "../types";

export type AnalysisRange = "30" | "90" | "365" | "all";

export const weekdayLabels = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
export const timeSlotLabels = ["00–04", "04–08", "08–12", "12–16", "16–20", "20–24"];

function rangeStart(range: AnalysisRange) {
  if (range === "all") return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (Number(range) - 1));
  return start;
}

function moodCoordinates(event: TimelineEvent) {
  const preset = event.mood ? eventMoodPresets.find((item) => item.id === event.mood?.id) : undefined;
  return {
    valence: event.mood?.valence ?? preset?.valence,
    energy: event.mood?.energy ?? preset?.energy,
  };
}

export function analyzeTimeAllocation(events: TimelineEvent[], intervals: ActivityIntervalRecord[], range: AnalysisRange) {
  const since = rangeStart(range);
  const eventById = new Map(events.map((event) => [event.id, event]));
  const usable = intervals
    .map((interval) => ({ interval, event: eventById.get(interval.eventId), start: new Date(interval.startTime), end: new Date(interval.endTime) }))
    .filter((item) => item.event && Number.isFinite(item.start.getTime()) && Number.isFinite(item.end.getTime()) && item.end > item.start && (!since || item.end > since))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  let totalMinutes = 0;
  let shortIntervals = 0;
  let shortGapCount = 0;
  let shortGapMinutes = 0;
  const categoryMap = new Map<string, { minutes: number; count: number }>();
  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => 0));
  const focusMap = Array.from({ length: 6 }, () => ({ weighted: 0, minutes: 0, samples: 0 }));
  const byDay = new Map<string, Array<{ start: Date; end: Date }>>();

  for (const { interval, event, start, end } of usable) {
    const minutes = (end.getTime() - start.getTime()) / 60_000;
    totalMinutes += minutes;
    if (minutes <= 15) shortIntervals += 1;
    const category = event!.category || "未分类";
    const current = categoryMap.get(category) ?? { minutes: 0, count: 0 };
    current.minutes += minutes;
    current.count += 1;
    categoryMap.set(category, current);
    const dayKey = localDateKey(start);
    const day = byDay.get(dayKey) ?? [];
    day.push({ start, end });
    byDay.set(dayKey, day);

    let cursor = new Date(start);
    while (cursor < end) {
      const hour = cursor.getHours();
      const slot = Math.floor(hour / 4);
      const chunkEnd = new Date(cursor);
      chunkEnd.setMinutes(0, 0, 0);
      chunkEnd.setHours(hour + 1);
      const boundary = chunkEnd < end ? chunkEnd : end;
      const hours = (boundary.getTime() - cursor.getTime()) / 3_600_000;
      const weekday = (cursor.getDay() + 6) % 7;
      heatmap[weekday][slot] += hours;
      if (typeof event!.focusScore === "number") {
        focusMap[slot].weighted += hours * event!.focusScore;
        focusMap[slot].minutes += hours * 60;
        focusMap[slot].samples += 1;
      }
      cursor = boundary;
    }
  }

  for (const day of byDay.values()) {
    day.sort((a, b) => a.start.getTime() - b.start.getTime());
    for (let index = 1; index < day.length; index += 1) {
      const gap = (day[index].start.getTime() - day[index - 1].end.getTime()) / 60_000;
      if (gap > 0 && gap <= 30) {
        shortGapCount += 1;
        shortGapMinutes += gap;
      }
    }
  }

  const moodEvents = events.filter((event) => {
    if (event.date < localDateKey(since ?? new Date(0))) return false;
    return moodCoordinates(event).valence !== undefined;
  });
  const moodSampleCount = moodEvents.length;
  const moodValence = moodEvents.length
    ? moodEvents.reduce((sum, event) => sum + (moodCoordinates(event).valence ?? 0), 0) / moodEvents.length
    : null;
  const focusedEvents = moodEvents.length ? events.filter((event) => event.date >= localDateKey(since ?? new Date(0)) && typeof event.focusScore === "number") : events.filter((event) => typeof event.focusScore === "number" && (!since || event.date >= localDateKey(since)));
  const focusScore = focusedEvents.length
    ? focusedEvents.reduce((sum, event) => sum + (event.focusScore ?? 0), 0) / focusedEvents.length
    : null;

  return {
    totalMinutes,
    intervalCount: usable.length,
    trackedEventCount: new Set(usable.map((item) => item.event!.id)).size,
    averageMinutes: usable.length ? totalMinutes / usable.length : 0,
    shortIntervals,
    shortGapCount,
    shortGapMinutes,
    fragmentation: usable.length > 1 ? shortGapCount / (usable.length - 1) : 0,
    categories: [...categoryMap.entries()].map(([category, value]) => ({ category, ...value })).sort((a, b) => b.minutes - a.minutes),
    heatmap,
    heatmapMax: Math.max(0, ...heatmap.flat()),
    moodSampleCount,
    moodValence,
    focusSampleCount: focusedEvents.length,
    focusScore,
    focusSlots: focusMap.map((slot, index) => ({
      slot: timeSlotLabels[index],
      minutes: slot.minutes,
      average: slot.minutes > 0 ? slot.weighted / (slot.minutes / 60) : null,
      samples: slot.samples,
    })),
  };
}

export function analyzeMood(events: TimelineEvent[], range: AnalysisRange) {
  const since = rangeStart(range);
  const sinceKey = localDateKey(since ?? new Date(2000, 0, 1));
  const categoryMap = new Map<string, { sum: number; count: number }>();
  const daily = new Map<string, { sum: number; count: number }>();
  for (const event of events) {
    if (event.date < sinceKey) continue;
    const { valence } = moodCoordinates(event);
    if (valence === undefined) continue;
    const category = categoryMap.get(event.category) ?? { sum: 0, count: 0 };
    category.sum += valence;
    category.count += 1;
    categoryMap.set(event.category, category);
    const day = daily.get(event.date) ?? { sum: 0, count: 0 };
    day.sum += valence;
    day.count += 1;
    daily.set(event.date, day);
  }
  let cappedDays = range === "30" ? 30 : range === "90" ? 90 : 365;
  if (range === "all") {
    const datedEvents = events.filter((event) => moodCoordinates(event).valence !== undefined && event.date >= sinceKey).map((event) => event.date).sort();
    if (datedEvents.length) {
      const earliest = new Date(`${datedEvents[0]}T12:00:00`);
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      cappedDays = Math.max(1, Math.min(3660, Math.round((today.getTime() - earliest.getTime()) / 86_400_000) + 1));
    }
  }
  const points: Array<{ date: string; value: number | null; rolling: number | null; count: number }> = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  cursor.setDate(cursor.getDate() - (cappedDays - 1));
  for (let index = 0; index < cappedDays; index += 1) {
    const key = localDateKey(cursor);
    const day = daily.get(key);
    const value = day ? day.sum / day.count : null;
    const recent = points.slice(-6).map((point) => point.value).filter((item): item is number => item !== null);
    if (value !== null) recent.push(value);
    points.push({ date: key, value, rolling: recent.length ? recent.reduce((sum, item) => sum + item, 0) / recent.length : null, count: day?.count ?? 0 });
    cursor.setDate(cursor.getDate() + 1);
  }
  return {
    categories: [...categoryMap.entries()].map(([category, value]) => ({ category, count: value.count, average: value.sum / value.count })).sort((a, b) => b.count - a.count),
    points,
  };
}

export function moodDescription(value: number, count: number) {
  if (count < 3) return "样本不足";
  if (value >= 0.55) return "偏积极";
  if (value >= 0.15) return "略偏积极";
  if (value > -0.15) return "较为平稳";
  if (value > -0.55) return "略偏低落";
  return "偏低落";
}
