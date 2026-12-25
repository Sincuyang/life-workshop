import { useEffect, useRef } from "react";
import { CalendarClock, LayoutGrid, Plus } from "lucide-react";
import type { ImportantEventRecord, TimelineEvent } from "../../types";
import { useAppStore } from "../../store";
import { EventCard } from "./EventCard";
import { countdownFor, importantKindLabels, importantPriorityLabels, localDateKey } from "../../importantEvents";
import { formatDate } from "../../lib/utils";
import { resolveEventMedia } from "./eventMedia";

export function VerticalTimeline({
  events,
  importantEvents,
  selectedId,
  onSelect,
  onOpen,
  onOpenCardLibrary,
}: {
  events: TimelineEvent[];
  importantEvents: ImportantEventRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: () => void;
  onOpenCardLibrary: () => void;
}) {
  const { presentations, activePresentationId, theme, assets, assetRefs, assetUrls, openCreateEvent, verticalTimelineScrollTop, setVerticalTimelineScrollTop } = useAppStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const persistTimer = useRef<number | null>(null);
  const presentation = presentations.find((item) => item.id === activePresentationId) ?? presentations[0];
  const sorted = [...events].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const groups = sorted.reduce<Array<{ date: string; items: TimelineEvent[] }>>((result, event) => {
    const last = result[result.length - 1];
    if (last?.date === event.date) last.items.push(event);
    else result.push({ date: event.date, items: [event] });
    return result;
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = verticalTimelineScrollTop;
  }, []);

  function handleScroll() {
    if (!scrollRef.current) return;
    const value = scrollRef.current.scrollTop;
    if (persistTimer.current) window.clearTimeout(persistTimer.current);
    persistTimer.current = window.setTimeout(() => void setVerticalTimelineScrollTop(value), 180);
  }

  return <div className="relative flex min-h-0 flex-1 flex-col bg-background" data-vertical-timeline>
    <div ref={scrollRef} onScroll={handleScroll} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-24 pt-3 sm:px-5">
      <div className="mx-auto w-full max-w-[620px]">
        {importantEvents.length > 0 && <section className="mb-5" data-vertical-important-section><div className="mb-2 flex items-center gap-2"><CalendarClock className="h-3.5 w-3.5 text-primary"/><h3 className="text-xs font-semibold">关键倒计时</h3><span className="text-[9px] text-muted-foreground">按日期自动刷新</span></div><div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">{importantEvents.map((event) => { const countdown = countdownFor(event, localDateKey()); const priority = importantPriorityLabels[event.priority]; return <article key={event.id} data-vertical-important-card={event.id} className="w-44 shrink-0 rounded-xl border bg-card p-3 shadow-sm" style={{ borderColor: `${priority.color}45` }}><div className="flex items-center gap-2"><strong className="min-w-0 flex-1 truncate text-[11px] font-semibold">{event.title}</strong><span className="text-[8px] font-semibold" style={{ color: priority.color }}>{event.priority}</span></div><div className="mt-2 flex items-end gap-1" style={{ color: priority.color }}><span className="pb-0.5 text-[9px]">{countdown.state}</span><strong className="text-xl leading-none">{countdown.number}</strong><span className="text-[9px] text-muted-foreground">{countdown.unit}</span></div><div className="mt-2 flex justify-between text-[8px] text-muted-foreground"><span>{event.startDate}</span><span>{importantKindLabels[event.kind]}</span></div></article>; })}</div></section>}

        {groups.length ? <div className="relative"><div className="absolute bottom-0 left-[7px] top-2 w-px bg-border"/>{groups.map((group) => <section key={group.date} data-vertical-day={group.date} className="relative mb-5 pl-7"><span className="absolute left-[2px] top-1.5 grid h-[11px] w-[11px] place-items-center rounded-full border-2 border-primary bg-background"/><div className="mb-2 flex items-baseline gap-2"><h2 className="text-sm font-semibold tracking-tight">{formatDate(group.date)}</h2><span className="text-[10px] text-muted-foreground">{group.items.length} 个事件</span></div><div className="space-y-3">{group.items.map((event) => { const available = typeof window === "undefined" ? 360 : Math.min(window.innerWidth - 70, 560); const scale = Math.min(1, available / event.width); const media = resolveEventMedia(event, assets, assetUrls); return <div key={event.id} data-vertical-event={event.id} onClick={() => { onSelect(event.id); onOpen(); }} className={`relative cursor-pointer overflow-hidden rounded-xl transition ${selectedId === event.id ? "ring-2 ring-primary/25" : ""}`} style={{ width: event.width * scale, height: event.height * scale, maxWidth: "100%" }}><EventCard event={event} left={0} top={0} presentation={presentation} visualScale={scale} imageUrl={media.imageUrl} videoUrl={media.videoUrl} selected={false} photoCount={assetRefs.filter((ref) => ref.eventId === event.id).length} dragging={false} dark={theme === "dark"} onPointerDown={() => undefined} onResizePointerDown={() => undefined}/></div>; })}</div></section>)}</div> : <div className="grid min-h-64 place-items-center rounded-xl border border-dashed bg-card text-center"><div><p className="text-sm font-medium">这个视图暂时没有事件</p><p className="mt-1 text-xs text-muted-foreground">切换时间线或添加一个事件。</p></div></div>}
      </div>
    </div>
    <button type="button" data-vertical-open-card-library onClick={onOpenCardLibrary} className="absolute bottom-5 right-[76px] z-20 flex h-11 items-center gap-1.5 rounded-2xl border bg-card px-3 text-xs font-medium text-foreground shadow-lg transition active:scale-95" aria-label="打开卡片素材库"><LayoutGrid className="h-4 w-4 text-primary"/>卡片库</button>
    <button type="button" data-vertical-add-event onClick={openCreateEvent} className="absolute bottom-5 right-5 z-20 grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition active:scale-95" aria-label="快速添加事件"><Plus className="h-5 w-5"/></button>
  </div>;
}
