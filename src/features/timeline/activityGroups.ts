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

function stackRows(groups: ReturnType<typeof packDates>, zoom: number, twoSides: boolean) {
  if (twoSides) return groups;
  return packDates(groups.flatMap(g => g.items.map(event => ({event, x: dateToAxisX(event.date) * zoom}))), pitch);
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

export function activityGroups(events: TimelineEvent[], zoom: number, enabled: boolean) {
  if (!enabled || !Number.isFinite(zoom) || zoom <= 0) return {singles: events, groups: []};
  const rows = events.map(event => ({event, x: dateToAxisX(event.date) * zoom})).filter(r => Number.isFinite(r.x)).sort(chronological);
  const compact = new Set<TimelineEvent>();
  if (zoom < 95) {
    for (const bin of packDates(rows.filter(r => r.event.eventType === "activity"), 104)) {
      if (bin.items.length >= 3) bin.items.forEach(e => compact.add(e));
    }
  }

  // Only measured cards have a layout. Keep imported, incomplete rows out
  // of collision detection. The canvas subscribes to both camera and mode.
  const measured = rows.filter(({event:e}) => [e.x,e.y,e.width,e.height].every(Number.isFinite));
  if (measured.length) {
    const {fixedCardZoom, camera} = useAppStore.getState();
    const scale = cardVisualScale(zoom, fixedCardZoom) * zoom;
    const axisY = camera.panY + AXIS.y * zoom;
    const viewport = typeof document === "undefined" ? null : document.querySelector("[data-timeline-viewport]");
    const heightLimit = viewport?.clientHeight || Infinity;
    const boxes = measured.map(({event:e,x}) => {
      const width = e.width * scale, height = e.height * scale;
      const left = e.x * zoom, top = (e.y - AXIS.y) * zoom;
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
      let right = -Infinity, crowded = false;
      for (; i < boxes.length; i++) {
        const b = boxes[i];
        const l = b.start;
        if (i > start && l >= right) break;
        right = Math.max(right, b.x + pitch / 2, b.right + gap / 2);
        crowded ||= compact.has(b.e);
        for (let j = start; !crowded && j < i; j++) {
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
