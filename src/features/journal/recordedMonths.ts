import { monthIndex } from "../../lib/calendar";

type DayMap = ReadonlyMap<string, readonly unknown[]>;

/** Calendar event markers and studio photos may share the same day. */
export function recordedMonths(days: DayMap, photos: DayMap) {
  const groups = new Map<string, { month: string; count: number; first: string }>();
  for (const date of new Set([...days.keys(), ...photos.keys()])) {
    if (!days.get(date)?.length && !photos.get(date)?.length) continue;
    const month = date.slice(0, 7);
    if (monthIndex(month) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const parsed = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) continue;
    const group = groups.get(month) ?? { month, count: 0, first: date };
    group.count++;
    if (date < group.first) group.first = date;
    groups.set(month, group);
  }
  return [...groups.values()].sort((a, b) => b.month.localeCompare(a.month));
}
