import type { CameraState, TimelineEvent } from "../../types";

export const WORLD = { width: 3400, height: 1500 };
export const TIME_RANGE = { startYear: 2000, endYear: 2100 };
export const AXIS = { startX: 220, endX: 3180, y: 720 };
const RANGE_START = new Date(TIME_RANGE.startYear, 0, 1);
const RANGE_END = new Date(TIME_RANGE.endYear + 1, 0, 1);
const RANGE_MS = RANGE_END.getTime() - RANGE_START.getTime();
const AXIS_WIDTH = AXIS.endX - AXIS.startX;
export const RANGE_START_MS = RANGE_START.getTime();
export const RANGE_END_MS = RANGE_END.getTime();
export const MIN_CARD = { width: 260, height: 150 };
export const MAX_CARD = { width: 520, height: 360 };
export const FIXED_CARD_SCREEN_SCALE = 0.36;

export function dateToAxisX(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const bounded = Math.max(RANGE_START.getTime(), Math.min(RANGE_END.getTime() - 86400000, date.getTime()));
  return timeToAxisX(bounded);
}

/** Preserve the pixel offset from the real date and axis at a new zoom. */
export function projectFixedCard(event: TimelineEvent, from: number, to: number): TimelineEvent {
  if (from === to) return event;
  const dateX = dateToAxisX(event.date);
  return {
    ...event,
    x: dateX + (event.x - dateX) * from / to,
    y: AXIS.y + (event.y - AXIS.y) * from / to,
  };
}

export function axisXToDate(x: number) {
  const result = new Date(axisXToTime(x));
  return `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(result.getDate()).padStart(2, "0")}`;
}

export function timeToAxisX(time: number) {
  const bounded = Math.max(RANGE_START_MS, Math.min(RANGE_END_MS, time));
  return AXIS.startX + ((bounded - RANGE_START_MS) / RANGE_MS) * AXIS_WIDTH;
}

export function axisXToTime(x: number) {
  const progress = Math.max(0, Math.min(0.999999, (x - AXIS.startX) / AXIS_WIDTH));
  // Avoid truncating a fractional millisecond just before midnight.
  return Math.round(RANGE_START_MS + progress * RANGE_MS);
}

export function screenToWorld(clientX: number, clientY: number, rect: DOMRect, camera: CameraState) {
  return {
    x: (clientX - rect.left - camera.panX) / camera.zoom,
    y: (clientY - rect.top - camera.panY) / camera.zoom,
  };
}

/**
 * Keeps the real time axis and its screen-space labels inside the viewport.
 * Horizontal camera placement is not changed, so zooming around a date still
 * preserves the time under the pointer.
 */
export function keepAxisInView(camera: CameraState, viewportHeight: number, topInset = 104): CameraState {
  const topSafe = Math.max(Math.min(104, viewportHeight * 0.28), Math.min(topInset, viewportHeight * 0.45));
  const bottomSafe = Math.min(92, viewportHeight * 0.24);
  const minAxisY = topSafe;
  const maxAxisY = Math.max(minAxisY, viewportHeight - bottomSafe);
  const axisScreenY = camera.panY + AXIS.y * camera.zoom;
  if (axisScreenY < minAxisY) return { ...camera, panY: camera.panY + minAxisY - axisScreenY };
  if (axisScreenY > maxAxisY) return { ...camera, panY: camera.panY + maxAxisY - axisScreenY };
  return camera;
}

export function connectorPath(event: TimelineEvent, visualScale = 1) {
  const nx = dateToAxisX(event.date);
  const left = event.x;
  const right = event.x + event.width * visualScale;
  const top = event.y;
  const bottom = event.y + event.height * visualScale;
  const candidates = [
    { x: Math.max(left, Math.min(nx, right)), y: top, edge: "top" },
    { x: Math.max(left, Math.min(nx, right)), y: bottom, edge: "bottom" },
    { x: left, y: Math.max(top, Math.min(AXIS.y, bottom)), edge: "left" },
    { x: right, y: Math.max(top, Math.min(AXIS.y, bottom)), edge: "right" },
  ];
  const anchor = candidates.reduce((best, item) => {
    const distance = Math.hypot(item.x - nx, item.y - AXIS.y);
    return !best || distance < best.distance ? { ...item, distance } : best;
  }, null as (typeof candidates[number] & { distance: number }) | null)!;
  const bendY = AXIS.y + (anchor.y - AXIS.y) * 0.5;
  const path = anchor.edge === "top" || anchor.edge === "bottom"
    ? Math.abs(anchor.x - nx) < 2
      ? `M ${nx} ${AXIS.y} L ${anchor.x} ${anchor.y}`
      : `M ${nx} ${AXIS.y} L ${nx} ${bendY} Q ${nx} ${anchor.y} ${nx + (anchor.x - nx) * 0.18} ${anchor.y} L ${anchor.x} ${anchor.y}`
    : `M ${nx} ${AXIS.y} L ${nx} ${anchor.y} Q ${nx} ${anchor.y} ${nx + (anchor.x - nx) * 0.16} ${anchor.y} L ${anchor.x} ${anchor.y}`;
  return { path, anchor };
}

export function cardVisualScale(zoom: number, fixedScreenSize = false) {
  if (fixedScreenSize) return FIXED_CARD_SCREEN_SCALE / zoom;
  return Math.max(0.36, Math.min(zoom * 1.15, 0.82)) / zoom;
}

export function zoomAround(camera: CameraState, factor: number, x: number, y: number): CameraState {
  const zoom = Math.max(0.12, Math.min(30000, camera.zoom * factor));
  return { zoom, panX: x - (x - camera.panX) * zoom / camera.zoom,
    panY: y - (y - camera.panY) * zoom / camera.zoom };
}

export function yearView(width: number, height: number, date: string, days = 365.2425): CameraState {
  const zoom = width * (RANGE_END_MS - RANGE_START_MS) / (AXIS_WIDTH * days * 86400000);
  return { zoom, panX: width / 2 - dateToAxisX(date) * zoom, panY: height / 2 - AXIS.y * zoom };
}

export function nearAxis(worldY: number, zoom: number) {
  return Math.abs(worldY - AXIS.y) * zoom <= 22;
}

export function limitHorizontalPan(camera: CameraState, width: number): CameraState {
  if (width <= 0) return camera;
  const margin = Math.min(96, width / 3);
  const min = margin - AXIS.endX * camera.zoom;
  const max = width - margin - AXIS.startX * camera.zoom;
  return { ...camera, panX: Math.max(min, Math.min(max, camera.panX)) };
}
