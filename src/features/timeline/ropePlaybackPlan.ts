import type { MemoryLayout } from "../../types";
import type { Moment, Reel } from "./playbackPlan";
import { clamp, dayWidth, pack, splitRows, type MemoryItem } from "./memoryProjection";

// K45 owns the order, calendar boundaries and clock. A pin represents one whole
// playback frame, even for a week spanning two years or several categories.
export function hangingPlan(reel: Reel, config: MemoryLayout, categories: ReadonlyMap<string, string>) {
  const strict = config.rule === "strict";
  const days = { single: 1, day: 1, week: 7, month: 28, quarter: 89, year: 364 }[reel.unit];
  const scale = strict ? days * dayWidth : 1;
  const items = reel.frames.map((frame, index): MemoryItem => {
    const first = frame.entries[0];
    return { id: String(index), date: first.date, title: first.title, text: first.text,
      kind: categories.get(first.id) ?? "重要事项", u: (frame.fromX + frame.toX) / 2 };
  });
  // Reverse playback changes travel direction, never the physical order of the prints.
  if (reel.reverse) items.reverse();
  let groups = splitRows(items, config);
  if (config.mode === "wall" && groups.length === 1 && items.length > 1) {
    const group = groups[0];
    const count = Math.max(2, Math.ceil(items.length / 6));
    groups = Array.from({ length: count }, (_, i) => ({
      ...group,
      items: items.slice(Math.ceil(i * items.length / count), Math.ceil((i + 1) * items.length / count)),
    }));
  }
  const positions: { row: number; column: number; u: number }[] = [];
  const rows = groups.map((group, row) => {
    const indices = group.items.map((item, column) => {
      const index = Number(item.id);
      positions[index] = { row, column, u: strict ? item.u! : column };
      return index;
    });
    // Same-day pins on a strict rope share an anchor, not a playback duration.
    return { ...group, indices, stacks: pack(group.items, strict, 1, scale * .97) };
  });
  return { rows, positions, scale, strict, reverse: reel.reverse };
}

type Plan = ReturnType<typeof hangingPlan>;

// The nearest frame in an unlinked row, in chronological order in either direction.
export function rowColumn(plan: Plan, row: number, index: number) {
  const indices = plan.rows[row].indices;
  let low = 0, high = indices.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (plan.reverse ? indices[mid] > index : indices[mid] < index) low = mid + 1;
    else high = mid;
  }
  return low && Math.abs(indices[low-1] - index) <= Math.abs(indices[low] - index) ? low - 1 : low;
}

export function ropeMotion(plan: Plan, moment: Moment) {
  const { frameIndex, frame, hold, travel } = moment;
  const next = Math.min(frameIndex + 1, plan.positions.length - 1);
  const from = plan.positions[frameIndex], to = plan.positions[next];
  // Consecutive events on the same day have no gap in the shared clock.
  const t = frame.endMs - frame.startMs > frame.holdMs ? travel : clamp((hold - .87) / .13, 0, 1);
  const blend = t * t * (3 - 2 * t);
  const mix = (a: number, b: number) => a + (b - a) * blend;
  return { from, to, next, blend, mix };
}
