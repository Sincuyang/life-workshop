import { useEffect } from "react";
import { pressFeedback, releaseFeedback } from "../../lib/pressFeedback";
import "./timelineHold.css";

// One listener per editable surface. A finger can still start a native scroll,
// drag or pinch until the hold wins. No per-card timers or React frame updates.
export function useTimelineHold(selector: string, action: (card: HTMLElement) => void) {
  useEffect(() => {
    const scope = new AbortController();
    let cancel: (() => void) | undefined;
    let consumed: HTMLElement | undefined;
    const capture = {capture:true, signal:scope.signal};
    window.addEventListener("pointerdown", e => {
      cancel?.();
      consumed = undefined;
      if (!e.isPrimary || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
          !(e.target instanceof Element)) return;
      const card = e.target.closest<HTMLElement>(selector);
      const control = e.target.closest("button, a, input, textarea, select, video[controls], [contenteditable=true]");
      if (!card || (control && control !== card && card.contains(control))) return;
      const active = new AbortController();
      const opts = {capture:true,signal:active.signal};
      const pointer = e.pointerId;
      const distance = e.pointerType === "mouse" ? 4 : card.matches("[data-story-card],[data-story-group]") ? 5 : 8;
      const end = () => {
        active.abort();
        window.clearTimeout(timer);
        releaseFeedback(card);
        cancel = undefined;
      };
      const timer = window.setTimeout(() => {
        end();
        if (!card.isConnected || !card.matches(selector) || document.hidden) return;
        action(card);
        consumed = card;
      }, 460);
      cancel = end;
      pressFeedback(card);
      window.addEventListener("pointermove", next => {
        if (next.pointerId === pointer && Math.hypot(next.clientX-e.clientX,next.clientY-e.clientY)>=distance) end();
      }, opts);
      for (const type of ["pointerup","pointercancel","lostpointercapture"] as const)
        window.addEventListener(type, next => { if (next.pointerId === pointer) end(); }, opts);
      window.addEventListener("blur", end, { signal:active.signal });
      for (const type of ["scroll","wheel","pagehide","keydown"] as const)
        window.addEventListener(type, end, { ...opts, passive:true });
      document.addEventListener("visibilitychange", end, opts);
    }, capture);
    window.addEventListener("contextmenu", e => {
      if ((cancel || consumed) && e.target instanceof Element && e.target.closest(selector)) e.preventDefault();
    }, capture);
    window.addEventListener("click", e => {
      if (consumed && e.target instanceof Node && consumed.contains(e.target) && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        consumed = undefined;
      }
    }, capture);
    return () => { cancel?.(); scope.abort(); };
  }, [selector, action]);
}
