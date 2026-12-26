import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { navigationStep, timelineNavigationMetrics, type TimelineNavigationMetrics } from "./timelineNavigation";
import "./timelineNavigator.css";

interface TimelineNavigatorProps {
  orientation: "horizontal" | "vertical";
  contentSize: number;
  viewportSize: number;
  offset: number;
  onOffsetChange: (offset: number) => void;
  onCommit?: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const holdDelay = 320;
const holdSpeed = 0.68;

/**
 * Shared overview navigator and press-and-hold arrow controls. It owns only
 * pointer/keyboard mechanics; the caller maps offset to the real camera or DOM
 * scroller, so zoom and content range remain authoritative.
 */
export function TimelineNavigator({ orientation, contentSize, viewportSize, offset, onOffsetChange, onCommit }: TimelineNavigatorProps) {
  const metrics = timelineNavigationMetrics(contentSize, viewportSize, offset);
  const metricsRef = useRef(metrics);
  const offsetChangeRef = useRef(onOffsetChange);
  const commitRef = useRef(onCommit);
  metricsRef.current = metrics;
  offsetChangeRef.current = onOffsetChange;
  commitRef.current = onCommit;
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackPixels, setTrackPixels] = useState(0);
  const [pressed, setPressed] = useState<"past" | "future" | null>(null);
  const holdRef = useRef<{ frame: number; direction: -1 | 1; startedAt: number; lastAt: number; finish: () => void } | null>(null);
  const dragRef = useRef<{ pointerId: number; start: number; startOffset: number; travel: number } | null>(null);

  function stopHold(commit = true) {
    const hold = holdRef.current;
    if (!hold) return;
    cancelAnimationFrame(hold.frame);
    window.removeEventListener("pointerup", hold.finish);
    window.removeEventListener("pointercancel", hold.finish);
    window.removeEventListener("blur", hold.finish);
    holdRef.current = null;
    setPressed(null);
    if (commit) commitRef.current?.();
  }

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !metrics.visible) return;
    const measure = () => setTrackPixels(Math.max(0, orientation === "horizontal" ? track.clientWidth : track.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [metrics.visible, orientation]);

  useEffect(() => {
    if (!metrics.visible) stopHold(false);
  }, [metrics.visible]);

  useEffect(() => () => {
    stopHold(false);
    dragRef.current = null;
  }, []);

  if (!metrics.visible) return null;

  const pastDisabled = metrics.offset <= 0.5;
  const futureDisabled = metrics.offset >= metrics.maxOffset - 0.5;
  const horizontal = orientation === "horizontal";
  const PastIcon = horizontal ? ChevronLeft : ChevronUp;
  const FutureIcon = horizontal ? ChevronRight : ChevronDown;
  const thumbSize = Math.max(24, trackPixels * metrics.viewportRatio);
  const thumbTravel = Math.max(0, trackPixels - thumbSize);
  const thumbPosition = thumbTravel * metrics.progress;

  function tick(time: number) {
    const hold = holdRef.current;
    if (!hold) return;
    if (time - hold.startedAt < holdDelay) {
      hold.lastAt = time;
      hold.frame = requestAnimationFrame(tick);
      return;
    }
    const delta = Math.min(48, Math.max(0, time - hold.lastAt));
    hold.lastAt = time;
    const current = metricsRef.current;
    const next = clamp(current.offset + hold.direction * current.viewportSize * holdSpeed * delta / 1000, 0, current.maxOffset);
    offsetChangeRef.current(next);
    if ((hold.direction < 0 && next <= 0.5) || (hold.direction > 0 && next >= current.maxOffset - 0.5)) {
      stopHold(true);
      return;
    }
    hold.frame = requestAnimationFrame(tick);
  }

  function beginHold(direction: -1 | 1, event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !metricsRef.current.visible) return;
    event.preventDefault();
    stopHold(false);
    const current = metricsRef.current;
    offsetChangeRef.current(navigationStep(current, direction));
    const finish = () => stopHold(true);
    holdRef.current = { frame: 0, direction, startedAt: performance.now(), lastAt: performance.now(), finish };
    holdRef.current.frame = requestAnimationFrame(tick);
    setPressed(direction < 0 ? "past" : "future");
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  }

  function keyboardStep(direction: -1 | 1) {
    offsetChangeRef.current(navigationStep(metricsRef.current, direction));
    commitRef.current?.();
  }

  function pointerTrack(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || dragRef.current) return;
    event.preventDefault();
    stopHold(false);
    const track = trackRef.current;
    const current = metricsRef.current;
    if (!track || !current.visible) return;
    const rect = track.getBoundingClientRect();
    const length = horizontal ? rect.width : rect.height;
    const thumb = Math.max(24, length * current.viewportRatio);
    const travel = Math.max(0, length - thumb);
    const pointer = horizontal ? event.clientX - rect.left : event.clientY - rect.top;
    const progress = travel > 0 ? clamp((pointer - thumb / 2) / travel, 0, 1) : 0;
    const nextOffset = current.maxOffset * progress;
    offsetChangeRef.current(nextOffset);
    dragRef.current = { pointerId: event.pointerId, start: horizontal ? event.clientX : event.clientY, startOffset: nextOffset, travel };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Window-level pointerup still finishes the drag. */ }
  }

  function moveTrack(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const axis = horizontal ? event.clientX : event.clientY;
    const current = metricsRef.current;
    const delta = drag.travel > 0 ? (axis - drag.start) / drag.travel * current.maxOffset : 0;
    offsetChangeRef.current(clamp(drag.startOffset + delta, 0, current.maxOffset));
  }

  function endTrack(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Pointer may already be released. */ }
    commitRef.current?.();
  }

  function keyTrack(event: ReactKeyboardEvent<HTMLDivElement>) {
    const current = metricsRef.current;
    let next: number | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = navigationStep(current, -1);
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") next = navigationStep(current, 1);
    else if (event.key === "PageUp") next = navigationStep(current, -1, 3);
    else if (event.key === "PageDown") next = navigationStep(current, 1, 3);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = current.maxOffset;
    if (next === null) return;
    event.preventDefault();
    offsetChangeRef.current(next);
    commitRef.current?.();
  }

  const stepLabel = horizontal ? (pastDisabled ? "已到最左侧" : "向过去移动（向左）") : (pastDisabled ? "已到最上方" : "向过去移动（向上）");
  const futureLabel = horizontal ? (futureDisabled ? "已到最右侧" : "向未来移动（向右）") : (futureDisabled ? "已到最下方" : "向未来移动（向下）");
  return <div className={`timeline-navigator timeline-navigator-${orientation}`} data-timeline-navigator={orientation} data-timeline-overview aria-label="时间轴整体导航">
    <button type="button" className="timeline-nav-arrow" data-timeline-nav="past" aria-label={stepLabel} title={stepLabel} disabled={pastDisabled} data-pressed={pressed === "past" || undefined} onPointerDown={(event) => beginHold(-1, event)} onClick={(event) => { if (event.detail === 0) keyboardStep(-1); }}><PastIcon size={18} /></button>
    <div ref={trackRef} className="timeline-nav-track" data-timeline-nav-track role="slider" tabIndex={0} aria-label="时间轴整体导航，拖动当前位置或使用方向键" aria-orientation={orientation} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(metrics.progress * 100)} aria-valuetext={`当前位于时间轴的 ${Math.round(metrics.progress * 100)}%`} onPointerDown={pointerTrack} onPointerMove={moveTrack} onPointerUp={endTrack} onPointerCancel={endTrack} onLostPointerCapture={endTrack} onKeyDown={keyTrack}>
      <span className="timeline-nav-hitline" aria-hidden="true" />
      <span className="timeline-nav-thumb" data-timeline-nav-thumb aria-hidden="true" style={horizontal ? { left: thumbPosition, width: thumbSize } : { top: thumbPosition, height: thumbSize }}><i /></span>
    </div>
    <button type="button" className="timeline-nav-arrow" data-timeline-nav="future" aria-label={futureLabel} title={futureLabel} disabled={futureDisabled} data-pressed={pressed === "future" || undefined} onPointerDown={(event) => beginHold(1, event)} onClick={(event) => { if (event.detail === 0) keyboardStep(1); }}><FutureIcon size={18} /></button>
  </div>;
}

/** Real vertical DOM scroller observer; isolates scroll-frequency updates from the event list. */
export function ElementTimelineNavigator({ scrollRef }: { scrollRef: RefObject<HTMLDivElement> }) {
  const [state, setState] = useState({ contentSize: 0, viewportSize: 0, offset: 0 });
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const next = { contentSize: element.scrollHeight, viewportSize: element.clientHeight, offset: element.scrollTop };
      const old = stateRef.current;
      if (old.contentSize !== next.contentSize || old.viewportSize !== next.viewportSize || Math.abs(old.offset - next.offset) > 0.25) setState(next);
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(measure); };
    measure();
    element.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    const content = element.firstElementChild;
    if (content) observer.observe(content);
    return () => {
      element.removeEventListener("scroll", schedule);
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [scrollRef]);
  function scrollToOffset(offset: number) {
    const element = scrollRef.current;
    if (!element) return;
    const next = clamp(offset, 0, Math.max(0, element.scrollHeight - element.clientHeight));
    element.scrollTop = next;
    setState({ contentSize: element.scrollHeight, viewportSize: element.clientHeight, offset: next });
  }
  return <TimelineNavigator orientation="vertical" contentSize={state.contentSize} viewportSize={state.viewportSize} offset={state.offset} onOffsetChange={scrollToOffset} />;
}
