import type { CameraState, TimelineEvent } from "../../types";
import { dateToAxisX, projectFixedCard } from "./coords";

// Camera movement doesn't change the date. Drop an entry when its event goes
// away, and invalidate it on date edits even if the same object is reused.
const anchors = new WeakMap<TimelineEvent, { date: string; x: number }>();
function anchorOf(event: TimelineEvent) {
  const saved = anchors.get(event);
  if (saved && saved.date === event.date) return saved.x;
  const x = dateToAxisX(event.date);
  anchors.set(event, {date: event.date, x});
  return x;
}

// Keep a wide buffer for shadows, stickers, resize handles and fast flicks.
// Test the whole horizontal span of a connector, including its date endpoint.
// Deliberately do not window vertically: a very tall card may still intersect.
export function viewportCards(events: TimelineEvent[], camera: CameraState, width: number, scale: number,
  selection: ReadonlySet<string>, selected: string | null, dragging: string | null, cardZoom = camera.zoom) {
  const windowed = events.length > 80 && width > 0;
  const cards: TimelineEvent[] = [];
  const links: TimelineEvent[] = [];
  let top: TimelineEvent | undefined;
  const pad = Math.max(280, 100 * scale);
  const fixed = cardZoom !== camera.zoom;
  for (const event of events) {
    if (windowed && event.id !== selected && event.id !== dragging && !selection.has(event.id)) {
      // Same X arithmetic as projectFixedCard, but avoid cloning offscreen rows.
      const dateX = fixed ? anchorOf(event) : undefined;
      const x = dateX !== undefined ? dateX + (event.x - dateX) * cardZoom / camera.zoom : event.x;
      const left = camera.panX + x * camera.zoom;
      const right = left + event.width * scale;
      if (right < -pad || left > width + pad) {
        const anchor = camera.panX + (dateX ?? anchorOf(event)) * camera.zoom;
        if (anchor >= -pad && right < -pad || anchor <= width + pad && left > width + pad) {
          links.push(fixed ? projectFixedCard(event, cardZoom, camera.zoom) : event);
        }
        continue;
      }
    }
    const visible = fixed ? projectFixedCard(event, cardZoom, camera.zoom) : event;
    cards.push(visible);
    if (event.id === selected) top = visible;
    else links.push(visible);
  }
  if (top) links.push(top);
  return { cards, links };
}
