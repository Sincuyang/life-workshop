import { useRef, type TouchEvent } from "react";

// Observe the home page only. Keep scrolling, gallery browsing and row actions native.
export function useHomeNavigation(enabled: boolean, open: () => void) {
  const start = useRef<{ id: number; x: number; y: number }>();

  function cancel() {
    start.current = undefined;
  }

  function begin(e: TouchEvent<HTMLDivElement>) {
    cancel();
    if (e.touches.length !== 1 || !(e.target instanceof Element)) return;
    const home = e.target.closest("[data-home]");
    if (!home || !e.currentTarget.contains(home) ||
        e.target.closest(".agenda-swipe,[data-moments],button,a,input,select,textarea,[role=button],[contenteditable=true]")) return;
    const touch = e.touches[0];
    if (touch.clientX <= window.innerWidth / 2) {
      start.current = {id:touch.identifier, x:touch.clientX, y:touch.clientY};
    }
  }

  function move(e: TouchEvent<HTMLDivElement>) {
    const from = start.current;
    if (!from) return;
    const touch = e.touches[0];
    if (e.touches.length !== 1 || touch.identifier !== from.id) return cancel();
    const dx = Math.abs(touch.clientX-from.x), dy = Math.abs(touch.clientY-from.y);
    if (dy > 10 && dy >= dx) cancel();
  }

  function finish(e: TouchEvent<HTMLDivElement>) {
    const from = start.current;
    cancel();
    const touch = e.changedTouches[0];
    if (!from || e.touches.length || !touch || touch.identifier !== from.id) return;
    const dx = touch.clientX-from.x, dy = touch.clientY-from.y;
    if (Math.abs(dx) < Math.abs(dy)*1.6) return;
    // Swipe left in the left half, or pull inwards from the left edge.
    if (dx <= -44 || (from.x <= 48 && dx >= 44)) open();
  }

  return enabled ? {
    onTouchStartCapture:begin, onTouchMoveCapture:move,
    onTouchCancelCapture:cancel, onTouchEndCapture:finish,
  } : undefined;
}
