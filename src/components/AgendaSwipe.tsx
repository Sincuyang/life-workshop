import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronRight, Ellipsis, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { ImportantEventRecord, TimelineEvent } from "../types";
import "./AgendaSwipe.css";

interface Props {
  event?: TimelineEvent;
  reminder?: ImportantEventRecord;
  children: ReactNode;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}
type Drag = { id: number; x: number; y: number; sliding: boolean };
const reveal = 76;

function deleteMessage(event?: TimelineEvent, reminder?: ImportantEventRecord) {
  if (reminder) {
    const range = reminder.startDate + (reminder.endDate ? " 至 " + reminder.endDate : "");
    return `永久删除全局重要事项「${reminder.title}」(${range})？\n所有栏目将不再显示这项提醒。此操作无法撤销。`;
  }
  if (!event) return "";
  const yearly = event.eventType === "anniversary" && event.specialConfig?.yearly;
  const warning = yearly ? "这会删除原始纪念日和每年的重复提醒，并非仅取消本次提醒。\n" : "";
  return `永久删除「${event.title || "未命名记录"}」(${event.date})？\n${warning}所有时间线中的这条记录、正文和内容节点都会删除。照片和附件原件保留在资料库。此操作无法撤销。`;
}

export function AgendaSwipe({ children, event, reminder, disabled, onBusyChange }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  const swallowClick = useRef(false);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = reminder ?? event;
  const enabled = Boolean(item?.id) && !(reminder && event) && !disabled && !busy;
  const open = enabled && revealed;

  function resetDrag() {
    drag.current = undefined;
    root.current?.style.removeProperty("--agenda-offset");
    root.current?.removeAttribute("data-sliding");
  }
  useEffect(() => {
    if (!enabled) { resetDrag(); setRevealed(false); }
    if (!open) return;
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) setRevealed(false); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setRevealed(false);
      root.current?.querySelector<HTMLButtonElement>("[data-agenda-toggle]")?.focus({preventScroll:true});
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open, enabled]);

  function start(e: PointerEvent<HTMLDivElement>) {
    swallowClick.current = false;
    if (!enabled || e.button !== 0 || !e.isPrimary) { resetDrag(); return; }
    drag.current = { id:e.pointerId, x:e.clientX, y:e.clientY, sliding:false };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const point = drag.current;
    if (!point || point.id !== e.pointerId) return;
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    if (!point.sliding) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      swallowClick.current = true;
      if (Math.abs(dx) < 1.25 * Math.abs(dy) || (!open && dx > 0)) { resetDrag(); return; }
      point.sliding = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      root.current?.setAttribute("data-sliding", "");
    }
    const offset = Math.max(-reveal, Math.min(0, (open ? -reveal : 0) + dx));
    root.current?.style.setProperty("--agenda-offset", offset + "px");
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const point = drag.current;
    if (!point || point.id !== e.pointerId) return;
    if (point.sliding && e.type === "pointerup") {
      const dx = e.clientX - point.x;
      setRevealed(open ? dx < 30 : dx <= -30);
    }
    resetDrag();
  }

  async function remove() {
    if (!open || !item) return;
    setRevealed(false);
    if (!window.confirm(deleteMessage(event, reminder))) return;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const state = useAppStore.getState();
      if (reminder) await state.deleteImportantEvent(reminder.id);
      else if (event) await state.deleteEvent(event.id);
    } catch {
      window.alert("未能确认删除结果，请刷新后核对记录。");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return <div ref={root} className="agenda-swipe" data-open={open}
    data-agenda-swipe={item && (reminder ? "important:" : "event:") + item.id} aria-busy={busy || undefined}>
    <div className="agenda-swipe-face" onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={finish} onLostPointerCapture={e => { if (e.target === e.currentTarget) finish(e); }}
      onClickCapture={e => {
        if (busy || (swallowClick.current && e.detail > 0) || (open && !(e.target as Element).closest("[data-agenda-toggle]"))) {
          e.preventDefault();
          e.stopPropagation();
          if (!swallowClick.current) setRevealed(false);
        }
      }}>
      {children}
      {enabled && <button type="button" data-agenda-toggle aria-expanded={open}
        aria-label={(open ? "收起操作" : "显示删除操作") + " · " + item?.title}
        onClick={() => setRevealed(!open)}>{open ? <ChevronRight size={18}/> : <Ellipsis size={18}/>}</button>}
    </div>
    {enabled && <button type="button" data-agenda-delete aria-label={"删除 · " + item?.title}
      aria-hidden={!open} disabled={!open} style={{width:reveal}} onClick={() => void remove()}>
      <Trash2 size={17}/>删除
    </button>}
  </div>;
}
