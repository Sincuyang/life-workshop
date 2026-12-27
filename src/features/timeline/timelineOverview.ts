import { AXIS, FIXED_CARD_SCREEN_SCALE, dateToAxisX } from "./coords";

export const OVERVIEW_MIN_ZOOM = 0.08;
export const OVERVIEW_MAX_FIT_ZOOM = 1;
export const TIMELINE_OVERVIEW_INSETS = { top: 68, right: 24, bottom: 24, left: 24 } as const;
export const TIMELINE_AXIS_HALF_HEIGHT = 24;
const AXIS_HORIZONTAL_PAD = 12;
const EPS = 1e-7;

export interface TimelineGeometryEvent {
  id: string;
  date: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The renderer's actual screen-space visual scale (EventCard transform). */
export function timelineCardScreenScale(zoom: number, fixedCardZoom: boolean) {
  return fixedCardZoom ? FIXED_CARD_SCREEN_SCALE : Math.max(.36, Math.min(zoom * 1.15, .82));
}

export type TimelineOverviewProjection =
  | { mode: "free"; cards: Array<{ id: string; x: number; y: number; width: number; height: number }> }
  | { mode: "fixed"; cards: Array<{ id: string; anchorX: number; offsetX: number; offsetY: number; width: number; height: number }> };

/**
 * In fixed mode stored x/y are relative to anchors at referenceZoom. The
 * resulting screen offsets are invariant while fixed screen sizing stays on.
 */
export function deriveTimelineOverviewProjection(events: TimelineGeometryEvent[], fixedCardZoom: boolean, referenceZoom: number): TimelineOverviewProjection {
  if (!fixedCardZoom) return { mode: "free", cards: events.map(event => ({ id: event.id, x: event.x, y: event.y, width: event.width, height: event.height })) };
  return {
    mode: "fixed",
    cards: events.map(event => {
      const anchorX = dateToAxisX(event.date);
      return { id: event.id, anchorX, offsetX: (event.x - anchorX) * referenceZoom, offsetY: (event.y - AXIS.y) * referenceZoom, width: event.width * FIXED_CARD_SCREEN_SCALE, height: event.height * FIXED_CARD_SCREEN_SCALE };
    }),
  };
}

/** Reproject a stored fixed-card position exactly as the store does on zoom. */
export function reprojectTimelineXY(event: Pick<TimelineGeometryEvent, "date" | "x" | "y">, fromZoom: number, toZoom: number) {
  const anchorX = dateToAxisX(event.date);
  return { x: anchorX + (event.x - anchorX) * fromZoom / toZoom, y: AXIS.y + (event.y - AXIS.y) * fromZoom / toZoom };
}

export interface TimelineRelativeExtents {
  minLeft: number; maxRight: number; minTop: number; maxBottom: number;
  width: number; height: number;
}

/**
 * Extents relative to pan (equivalent to panX=panY=0), for a candidate zoom.
 * Does not read DOM or mutate events.
 */
export function timelineRelativeExtents(projection: TimelineOverviewProjection, zoom: number, axisHalfHeight = TIMELINE_AXIS_HALF_HEIGHT): TimelineRelativeExtents {
  let minLeft = AXIS.startX * zoom - AXIS_HORIZONTAL_PAD;
  let maxRight = AXIS.endX * zoom + AXIS_HORIZONTAL_PAD;
  let minTop = AXIS.y * zoom - axisHalfHeight;
  let maxBottom = AXIS.y * zoom + axisHalfHeight;
  if (projection.mode === "free") {
    const scale = timelineCardScreenScale(zoom, false);
    for (const card of projection.cards) {
      const left = card.x * zoom, top = card.y * zoom;
      minLeft = Math.min(minLeft, left); maxRight = Math.max(maxRight, left + card.width * scale);
      minTop = Math.min(minTop, top); maxBottom = Math.max(maxBottom, top + card.height * scale);
    }
  } else {
    for (const card of projection.cards) {
      const left = card.anchorX * zoom + card.offsetX, top = AXIS.y * zoom + card.offsetY;
      minLeft = Math.min(minLeft, left); maxRight = Math.max(maxRight, left + card.width);
      minTop = Math.min(minTop, top); maxBottom = Math.max(maxBottom, top + card.height);
    }
  }
  return { minLeft, maxRight, minTop, maxBottom, width: maxRight - minLeft, height: maxBottom - minTop };
}

export interface TimelineOverviewFit {
  camera: { zoom: number; panX: number; panY: number };
  fullyVisible: boolean;
  limiting: "width" | "height" | "maxZoom" | "readability";
  extents: TimelineRelativeExtents;
}

/**
 * Find the largest readable zoom that fits all cards and the full axis, then
 * place that content box at the centre of the usable viewport (after insets).
 */
export function fitTimelineOverview(projection: TimelineOverviewProjection, viewport: { width: number; height: number }, options?: { insets?: Partial<typeof TIMELINE_OVERVIEW_INSETS>; minZoom?: number; maxZoom?: number; axisHalfHeight?: number }): TimelineOverviewFit | null {
  if (!Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) || viewport.width <= 0 || viewport.height <= 0) return null;
  const insets = { ...TIMELINE_OVERVIEW_INSETS, ...(options?.insets ?? {}) };
  const minZoom = options?.minZoom ?? OVERVIEW_MIN_ZOOM, maxZoom = options?.maxZoom ?? OVERVIEW_MAX_FIT_ZOOM;
  if (!Number.isFinite(minZoom) || !Number.isFinite(maxZoom) || minZoom <= 0 || maxZoom < minZoom) return null;
  const axisHalfHeight = options?.axisHalfHeight ?? TIMELINE_AXIS_HALF_HEIGHT;
  const availableWidth = viewport.width - insets.left - insets.right, availableHeight = viewport.height - insets.top - insets.bottom;
  if (!Number.isFinite(availableWidth) || !Number.isFinite(availableHeight) || availableWidth <= 0 || availableHeight <= 0) return null;
  const extentsAt = (zoom: number) => timelineRelativeExtents(projection, zoom, axisHalfHeight);
  const fits = (zoom: number) => { const box = extentsAt(zoom); return box.width <= availableWidth + EPS && box.height <= availableHeight + EPS; };
  const fitsAtMin = fits(minZoom);
  let zoom = minZoom;
  if (fitsAtMin) {
    if (fits(maxZoom)) zoom = maxZoom;
    else {
      let low = minZoom, high = maxZoom;
      for (let i = 0; i < 56; i += 1) { const middle = (low + high) / 2; if (fits(middle)) low = middle; else high = middle; }
      zoom = low;
    }
  }
  const box = extentsAt(zoom);
  const camera = {
    zoom,
    panX: insets.left + (availableWidth - box.width) / 2 - box.minLeft,
    panY: insets.top + (availableHeight - box.height) / 2 - box.minTop,
  };
  const fullyVisible = fits(zoom);
  const limiting = !fullyVisible ? "readability" : zoom === maxZoom ? "maxZoom" : availableWidth / box.width < availableHeight / box.height ? "width" : "height";
  return { camera, fullyVisible, limiting, extents: { ...box, minLeft: box.minLeft + camera.panX, maxRight: box.maxRight + camera.panX, minTop: box.minTop + camera.panY, maxBottom: box.maxBottom + camera.panY } };
}
