import type { Card, Point } from "../../lib/studio";

/** Keep input state synchronous. Only the latest visual update needs a paint. */
export function createCanvasFrame(
  request: (paint: FrameRequestCallback) => number = callback => requestAnimationFrame(callback),
  cancel: (id: number) => void = id => cancelAnimationFrame(id),
) {
  let frame: number | undefined;
  let pending: (() => void) | undefined;
  function paint() {
    frame = undefined;
    const update = pending;
    pending = undefined;
    update?.();
  }
  function discard() {
    if (frame !== undefined) cancel(frame);
    pending = undefined;
    frame = undefined;
  }
  return {
    schedule(update: () => void) {
      pending = update;
      if (frame === undefined) frame = request(paint);
    },
    flush() {
      if (frame === undefined) return;
      cancel(frame);
      paint();
    },
    discard,
  };
}

/** Preserve the existing 2px stroke spacing and 4096-point limit, including the release tip. */
export function appendStroke(path: Point[], point: Point, zoom: number, final = false) {
  const last = path[path.length - 1];
  const distance = Math.hypot(point.x - last.x, point.y - last.y) * zoom;
  if (!distance || (!final && distance < 2)) return false;
  if (path.length < 4096) path.push(point);
  else if (final) path[path.length - 1] = point;
  else return false;
  return true;
}

/** Always derive from the drag-start document. Fractional deltas never accumulate rounding. */
export function translateCards(
  original: Card[], ids: string[], visible: ReadonlySet<string>, origin: Point,
  dx: number, dy: number, zoom: number, snap: boolean, branch?: (card: Card) => boolean,
) {
  const moving = new Set(ids);
  if (original.some(c => moving.has(c.id) && c.locked)) return;
  const delta = { x: dx / zoom, y: dy / zoom };
  const guides: Partial<Point> = {};
  if (snap) {
    const others = original.filter(c => visible.has(c.id) && !moving.has(c.id));
    for (const key of ["x", "y"] as const) {
      const at = origin[key] + delta[key];
      const nearest = others.reduce((a,c) => Math.abs(c[key] - at) < Math.abs(a - at) ? c[key] : a, 0);
      if (Math.abs(nearest - at) * zoom < 6) {
        guides[key] = nearest;
        delta[key] = nearest - origin[key];
      }
    }
  }
  const cards = original.map(c => {
    if (!moving.has(c.id)) return c;
    const pos = { x: c.x + delta.x, y: c.y + delta.y };
    return branch?.(c) ? { ...c, ...pos, branch: { ...c.branch, manual: pos } } : { ...c, ...pos };
  });
  return { cards, guides };
}
