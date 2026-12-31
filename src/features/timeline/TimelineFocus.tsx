import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from "react";
import { Expand } from "lucide-react";
import { Capacitor } from "@capacitor/core";

export const ContentOnly = createContext(false);
export const EnterContent = createContext<(() => void) | undefined>(undefined);

// Keep the live timeline mounted. A layout change can then use its normal
// viewport observer, without replacing the selection, draft, or scroll node.
export function useTimelineFocus(route: string, eligible: boolean) {
  const [owner, setOwner] = useState<string>();
  const active = eligible && owner === route;
  const requested = useRef(false);
  const enter = useCallback(() => {
    if (document.querySelector('[role=dialog][data-state=open]')) return;
    setOwner(route);
    // Android handles transient system bars via TimelineBars. Other hosts
    // may refuse the fullscreen API, so the in-app layout works independently.
    if (!Capacitor.isNativePlatform() && document.fullscreenEnabled && !document.fullscreenElement) {
      requested.current = true;
      void document.documentElement.requestFullscreen().catch(() => { requested.current = false; });
    }
  }, [route]);
  useLayoutEffect(() => {
    if (!active) {
      setOwner(undefined);
      return;
    }
    const abort = new AbortController();
    const opts = { capture: true, signal: abort.signal };
    const exit = () => setOwner(undefined);
    const back = (e: Event) => {
      if (document.querySelector('[role=dialog][data-state=open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      exit();
    };
    window.addEventListener("keydown", e => { if (e.key === "Escape") back(e); }, opts);
    document.addEventListener("fullscreenchange", () => {
      if (requested.current && !document.fullscreenElement) exit();
    }, opts);
    // Only a short single tap restores the UI. Do not mistake a small pan,
    // cancelled pointer or either finger of a pinch for a tap.
    let tap: PointerEvent | undefined;
    window.addEventListener("pointerdown", e => {
      tap = e.isPrimary && e.button === 0 && e.target instanceof Element &&
        e.target.closest("[data-timeline-page]") && !e.target.closest("button,input,select,a,[role=dialog]") ? e : undefined;
    }, opts);
    const moved = (e: PointerEvent) => tap && (tap.pointerId !== e.pointerId ||
      Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) > 6);
    window.addEventListener("pointermove", e => { if (moved(e)) tap = undefined; }, opts);
    window.addEventListener("pointercancel", () => { tap = undefined; }, opts);
    window.addEventListener("pointerup", e => {
      if (tap && !moved(e) && e.timeStamp - tap.timeStamp < 400) exit();
      tap = undefined;
    }, opts);
    return () => {
      abort.abort();
      if (requested.current && document.fullscreenElement === document.documentElement)
        void document.exitFullscreen().catch(() => {});
      requested.current = false;
    };
  }, [active]);
  return { active, enter };
}

export function TimelineFullscreen({onEnter}: {onEnter?: () => void}) {
  const enter = useContext(EnterContent);
  return enter ? <button type="button" data-timeline-fullscreen onClick={() => { onEnter?.(); enter(); }}
    aria-label="全屏，轻点空白处退出" title="全屏 · 轻点空白处或按返回退出">
    <Expand size={18}/>全屏
  </button> : null;
}
