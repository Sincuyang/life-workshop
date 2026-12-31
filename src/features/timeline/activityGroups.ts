import type { TimelineEvent } from "../../types";
import { useAppStore } from "../../store";
import { AXIS, cardVisualScale, dateToAxisX } from "./coords";

interface Entry {
  event: TimelineEvent;
  x: number;
}

export const STACK_WIDTH = 128;
const gap = 12;
const pitch = STACK_WIDTH + gap;

function chronological(a: Entry, b: Entry) {
  return a.x - b.x || (a.event.specialConfig?.clock ?? "").localeCompare(b.event.specialConfig?.clock ?? "")
    || a.event.id.localeCompare(b.event.id);
}

// Bin from the first date, never from world zero. Panning cannot change
// membership, and a dense run cannot chain into one century-long stack.
function packDates(rows: Entry[], spacing: number) {
  const groups: {key: number; x: number; items: TimelineEvent[]}[] = [];
  for (let i = 0; i < rows.length;) {
    const start = rows[i].x;
    const items: TimelineEvent[] = [];
    do { items.push(rows[i++].event); } while (i < rows.length && rows[i].x < start + spacing);
    groups.push({key: start, x: (start + rows[i-1].x) / 2, items});
  }
  // Centre where possible without pushing the next anchor aside.
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (i + 1 < groups.length) g.x = Math.min(g.x, groups[i+1].x - spacing);
  }
  return groups;
}

// Coordinates are immutable for a given event and date. Weak keys let old
// records and their cached positions leave with the corresponding data.
const positions = new WeakMap<TimelineEvent, { date: string; x: number }>();
function eventX(event: TimelineEvent) {
  const saved = positions.get(event);
  if (saved && saved.date === event.date) return saved.x;
  const x = dateToAxisX(event.date);
  positions.set(event, {date:event.date, x});
  return x;
}

// A positive zoom preserves chronological order. Keep dates sorted between
// camera frames, but never cache the mutable rectangles or viewport state.
type SourceEntry = Entry & { id: string; date: string; clock?: string };
const orders = new WeakMap<TimelineEvent[], { source: SourceEntry[]; ordered: Entry[] }>();
function dateOrder(events: TimelineEvent[]) {
  const saved = orders.get(events);
  if (saved && saved.source.length === events.length && saved.source.every((r, i) =>
    r.event === events[i] && r.date === r.event.date && r.id === r.event.id &&
    r.clock === r.event.specialConfig?.clock)) return saved.ordered;
  const source = events.map(event => ({
    event, x: eventX(event), id: event.id, date: event.date, clock: event.specialConfig?.clock
  }));
  const ordered = source.filter(row => Number.isFinite(row.x)).sort(chronological);
  orders.set(events, { source, ordered });
  return ordered;
}

function stackRows(groups: ReturnType<typeof packDates>, zoom: number, twoSides: boolean) {
  if (twoSides) return groups;
  const rows: Entry[] = [];
  for (const group of groups) for (const event of group.items) rows.push({event, x: eventX(event) * zoom});
  return packDates(rows, pitch);
}

// Decide which side has room before calculating card heights. A single side
// needs a full card pitch between dates, two sides need only half.
export function stackLayout(groups: ReturnType<typeof packDates>, zoom: number, y: number, height: number) {
  const clearance = Math.min(58, Math.max(24, height / 2 - 84));
  const above = y - clearance - 8, below = height - y - clearance - 8;
  const twoSides = Math.min(above, below) >= 88;
  const rows = stackRows(groups, zoom, twoSides);
  return rows.map((group,i) => {
    const up = twoSides ? i % 2 === 0 : above >= below;
    const room = up ? above : below;
    return {...group,up,clearance,room};
  });
}

export function activityGroups(events: TimelineEvent[], zoom: number, enabled: boolean, cardZoom = zoom) {
  if (!enabled || !Number.isFinite(zoom) || zoom <= 0) return {singles: events, groups: []};
  const rows = dateOrder(events).map(row => ({event:row.event, x:row.x * zoom}));
  const compact = new Set<TimelineEvent>();
  if (zoom < 95) {
    for (const bin of packDates(rows.filter(r => r.event.eventType === "activity"), 104)) {
      if (bin.items.length >= 3) bin.items.forEach(e => compact.add(e));
    }
  }

  // Only measured cards have a layout. Keep imported, incomplete rows out
  // of collision detection. The canvas subscribes to both camera and mode.
  const measured = rows.filter(({event:e}) => Number.isFinite(e.x) && Number.isFinite(e.y)
    && Number.isFinite(e.width) && Number.isFinite(e.height));
  if (measured.length) {
    const {fixedCardZoom, camera} = useAppStore.getState();
    const scale = cardVisualScale(zoom, fixedCardZoom) * zoom;
    const axisY = camera.panY + AXIS.y * zoom;
    const viewport = typeof document === "undefined" ? null : document.querySelector("[data-timeline-viewport]");
    const heightLimit = viewport?.clientHeight || Infinity;
    const boxes = measured.map(({event:e,x}) => {
      const width = e.width * scale, height = e.height * scale;
      const left = cardZoom === zoom ? e.x * zoom : x + (e.x - eventX(e)) * cardZoom;
      const top = (e.y - AXIS.y) * cardZoom;
      const bottom = top + height;
      const detached = Math.abs(left + width / 2 - x) > Math.max(84, width * .65)
        || top < -285 || bottom > 285 || axisY + top < 4 || axisY + bottom > heightLimit - 4;
      if (detached || (top < 26 && bottom > -26)) compact.add(e);
      // A lost card occupies only its date, not the span to its old location.
      if (compact.has(e)) return {e,x,left:x,top:0,right:x,bottom:0,start:x-pitch/2};
      return {e,x,left,top,right:left+width,bottom, start:Math.min(x-pitch/2, left-gap/2)};
    }).sort((a,b) => a.start - b.start);
    // Test local neighbours only. Once two collide, the entire nearby
    // run is laid out together so its previews never cover a retained card.
    let i = 0;
    while (i < boxes.length) {
      const start = i;
      let right = -Infinity, crowded = false, first = start;
      for (; i < boxes.length; i++) {
        const b = boxes[i];
        const l = b.start;
        if (i > start && l >= right) break;
        right = Math.max(right, b.x + pitch / 2, b.right + gap / 2);
        crowded ||= compact.has(b.e);
        // A long chain of adjacent days can share one run without colliding.
        // Starts are monotone. Once both a date and its card are clear of this
        // start they cannot collide again, but still belong to the same run.
        while (!crowded && first < i && boxes[first].x + pitch / 2 < l && boxes[first].right + gap < l) first++;
        for (let j = first; !crowded && j < i; j++) {
          const a = boxes[j];
          crowded = (Math.abs(b.x - a.x) < 24 && a.e.date !== b.e.date)
            || (a.left < b.right + gap && a.right + gap > b.left &&
                a.top < b.bottom + gap && a.bottom + gap > b.top);
        }
      }
      if (crowded) for (let j = start; j < i; j++) compact.add(boxes[j].e);
    }
  }
  return {
    singles: events.filter(e => !compact.has(e)),
    groups: packDates(rows.filter(r => compact.has(r.event)), pitch / 2),
  };
}
