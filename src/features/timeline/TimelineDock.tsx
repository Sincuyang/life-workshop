import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Compass, X } from "lucide-react";
import { TimelineFullscreen } from "./TimelineFocus";

export const DockTarget = createContext<HTMLDivElement | null>(null);

// Chromium can suppress the next compatibility click after a fast slider drag.
// Handle single taps on the rail itself at touchend, cancelling the duplicate
// click. Native selects, range inputs, nested panels, mouse and keyboard stay native.
export function useRailButtons(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = ref.current;
    if (!enabled || !rail) return;
    const listeners = new AbortController();
    const opts = { signal: listeners.signal, passive: true };
    let press: { button: HTMLButtonElement; x: number; y: number; time: number } | null = null;
    const cancel = () => { press = null; };
    rail.addEventListener("touchstart", e => {
      const button = e.target instanceof Element && e.target.closest("button");
      const p = e.touches[0];
      press = e.touches.length === 1 && button && button.parentElement === rail && !button.disabled
        ? { button, x:p.clientX, y:p.clientY, time:e.timeStamp } : null;
    }, opts);
    rail.addEventListener("touchcancel", cancel, opts);
    rail.addEventListener("touchmove", e => {
      if (press && (e.touches.length !== 1 || Math.hypot(e.touches[0].clientX-press.x, e.touches[0].clientY-press.y)>8)) cancel();
    }, opts);
    rail.addEventListener("touchend", e => {
      const start = press;
      cancel();
      if (!start || e.touches.length || !e.cancelable || e.defaultPrevented || e.timeStamp-start.time>500) return;
      const end = e.changedTouches[0];
      if (!start.button.contains(document.elementFromPoint(end.clientX,end.clientY))) return;
      e.preventDefault();
      start.button.click();
    }, {signal:listeners.signal, passive:false});
    return () => listeners.abort();
  }, [enabled]);
  return ref;
}

// Touch layouts keep the same dock mounted through rotation and resizing.
// Only the desktop toolbar needs to know when to offer its own fullscreen button.
export function useLandscapeTimeline(active: boolean) {
  const [landscape, setLandscape] = useState(false);
  useEffect(() => {
    if (!active) return;
    const media = matchMedia("(orientation:landscape)");
    const update = () => setLandscape(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [active]);
  return active && landscape;
}

// The controls remain live when folded. In particular the slider uses the real camera.
export function DockTools({children}: {children: ReactNode}) {
  const target = useContext(DockTarget);
  return target ? createPortal(children, target) : <>{children}</>;
}

export function TimelineDock({children, mount}: {
  children: ReactNode;
  mount: (node: HTMLDivElement | null) => void;
}) {
  const [open,setOpen] = useState(false);
  const root = useRailButtons(true);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false);
    };
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus({preventScroll:true});
      }
    };
    const afterAction = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest(
        "[data-dock-tools] :is([data-timeline-position] button,[data-vertical-range] button,[data-column-summary] button,.mw-date,[title=目录],[title=隐藏控件],[title=全屏],[aria-label=隐藏控件],[aria-label=目录])"
      )) setOpen(false);
    };
    document.addEventListener("click",afterAction,true);
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",close);
    return () => {
      document.removeEventListener("click",afterAction,true);
      document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("keydown",close);
    };
  }, [open]);
  return <div ref={root} data-timeline-dock>
    <button ref={trigger} type="button" data-dock-toggle aria-label={open?"收起导航与定位":"导航与定位"}
      aria-expanded={open} aria-controls="timeline-dock-panel" onClick={()=>setOpen(!open)}>
      {open ? <X size={18}/> : <Compass size={18}/>}{open?"收起":"导航"}
    </button>
    <TimelineFullscreen onEnter={() => setOpen(false)}/>
    <div id="timeline-dock-panel" data-dock-panel hidden={!open} onClick={e=>{
      if ((e.target as Element).closest("[data-mobile-bottom-item],[data-mobile-menu]")) setOpen(false);
    }}>
      <div className="dock-section-title">切换页面</div>
      {children}
      <div ref={mount} data-dock-tools/>
    </div>
  </div>;
}
