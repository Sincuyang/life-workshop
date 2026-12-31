import { ArtMark, useArtColors } from "./PresentationArt";
import { useCoarsePointer } from "../../lib/useCoarsePointer";
import { TimelinePosition } from "./TimelinePosition";
import { DockTools } from "./TimelineDock";
import {TodayControl,TodayMarkerVertical} from "./TodayControl";
import {ElementTimelineNavigator} from "./TimelineNavigator";
import {useTodayKey} from "../../lib/useTodayKey";
import {usePeople} from "../../components/BondBook";
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { CalendarClock, LayoutGrid, Plus } from "lucide-react";
import type { ImportantEventRecord, PresentationRecord, TimelineEvent } from "../../types";
import { useAppStore } from "../../store";
import { EventCard } from "./EventCard";
import { countdownFor, importantKindLabels, importantPriorityLabels } from "../../importantEvents";
import {formatDate} from "../../lib/utils";
import {RoundDate,dateWidth} from "./RoundDate";

// One observer for the list. Keep the exact card rectangles and date anchors
// in the document so seeking, focus and scroll restoration still use real geometry.
type Watch = (node: Element, change: (visible: boolean) => void) => () => void;

function createWatcher(root: React.RefObject<HTMLElement | null>): Watch {
 const changes = new Map<Element, (visible:boolean) => void>();
 let observer: IntersectionObserver | undefined;
 return (node, change) => {
   observer ??= new IntersectionObserver(entries => {
     for (const entry of entries) changes.get(entry.target)?.(entry.isIntersecting);
   }, { root: root.current, rootMargin: "1200px 0px" });
   changes.set(node, change);
   observer.observe(node);
   return () => {
     observer?.unobserve(node);
     changes.delete(node);
     if (!changes.size) { observer?.disconnect(); observer = undefined; }
   };
 };
}

function useNear<T extends HTMLElement>(watch?: Watch) {
 const ref = useRef<T>(null);
 const [near, setNear] = useState(false);
 useEffect(() => {
   if (watch && ref.current) return watch(ref.current, setNear);
 }, [watch]);
 return [ref, !watch || near] as const;
}

function CardSlot({watch, children, ...props}: Omit<React.HTMLAttributes<HTMLDivElement>,"children"> &
 {watch?:Watch; children:()=>React.ReactNode}) {
 const [ref, near] = useNear<HTMLDivElement>(watch);
 return <div {...props} ref={ref} data-vertical-mounted={near || undefined}>{near && children()}</div>;
}

function DayHeading({date,watch}:{date:string;watch?:Watch}){
 const [ref, near] = useNear<HTMLHeadingElement>(watch);
 const [year,month,day]=date.split("-").map(Number);
 const text=month+"月"+day+"日",width=Math.ceil(dateWidth(text,19))+2;
 return <h2 ref={ref} aria-label={formatDate(date)} className="flex items-center gap-2 text-sm font-semibold">
 <span>{year}年</span><svg aria-hidden="true" width={width} height={24} className="text-primary">{near && <RoundDate text={text} size={19} color="currentColor" x={width/2} y={12}/>}</svg></h2>;
}
import { resolveEventMedia } from "./eventMedia";

const VerticalCard = memo(EventCard);
const ignorePointer = () => undefined;

// Day sections and the optional today marker follow document order without overlapping.
function firstVisibleDay(rows: HTMLElement[], top: number) {
  let left = 0;
  let right = rows.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (rows[mid].getBoundingClientRect().bottom > top) right = mid;
    else left = mid + 1;
  }
  return rows[Math.min(left, rows.length - 1)];
}

function nearestDay(rows: HTMLElement[], date: string) {
  const target = Date.parse(date);
  let nearest = rows[0];
  let distance = Infinity;
  for (const row of rows) {
    const key = row.dataset.verticalDay ?? row.dataset.verticalDate;
    if (key === date) return row;
    const delta = Math.abs(Date.parse(key ?? "") - target);
    if (delta < distance) {
      nearest = row;
      distance = delta;
    }
  }
  return nearest;
}

export function VerticalTimeline({
  events,
  importantEvents,
  selectedId,
  onSelect,
  onOpen,
  onOpenCardLibrary,
  initialDate,
  onVisibleDateChange,
  presentation: presentationOverride,
  showcase = false,
}: {
  events: TimelineEvent[];
  importantEvents: ImportantEventRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: () => void;
  onOpenCardLibrary: () => void;
  initialDate?: string | null;
  onVisibleDateChange?: (date: string) => void;
  presentation?: PresentationRecord;
  showcase?: boolean;
}) {
  const { presentations, activePresentationId, theme, assets, assetRefs, assetUrls, openCreateEvent, setVerticalTimelineScrollTop } =
    useAppStore(useShallow(s => ({
      presentations: s.presentations, activePresentationId: s.activePresentationId, theme: s.theme,
      assets: s.assets, assetRefs: s.assetRefs, assetUrls: s.assetUrls,
      openCreateEvent: s.openCreateEvent, setVerticalTimelineScrollTop: s.setVerticalTimelineScrollTop,
    })));
  const [cardWidth,setCardWidth] = useState(300);
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = column.current!;
    const measure = () => setCardWidth(Math.max(100,node.clientWidth-28));
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, []);
  const timeline = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const large = events.length > 120 && typeof IntersectionObserver !== "undefined";
  const watch = useMemo(() => large ? createWatcher(scrollRef) : undefined, [large]);
  const lastScrollTop = useRef(0);
  const persistTimer = useRef<number | null>(null);
  const settleTimers = useRef<number[]>([]);
  const locateFrame = useRef<number | null>(null);
  const dateRows = useRef<HTMLElement[]>([]);
  const presentation = presentationOverride ?? presentations.find((item) => item.id === activePresentationId) ?? presentations[0];
  const art = presentation.display?.art;
  const colors = useArtColors(art, events);
  const displayCardGap = presentation.display?.card.gap;
  const hideImages = presentation.display?.content.showImages === false;
  const [expanded, setExpanded] = useState(false);
  const {people}=usePeople();
  const today = useTodayKey();
  const touchUi = useCoarsePointer(true);
  const [span,setSpan]=useState(0);
  const upcoming = useMemo(() => {
    const from = -Math.floor(span / 2), to = from + span - 1;
    const anchor = Date.parse(today);
    const distance = (date:string) => (Date.parse(date) - anchor) / 86400000;
    return importantEvents.filter(e => !span || distance(e.startDate) <= to && distance(e.endDate || e.startDate) >= from)
      .sort((a,b) => {
        const past = (a.endDate || a.startDate) < today;
        const otherPast = (b.endDate || b.startDate) < today;
        return past === otherPast ? (past ? -1 : 1) * a.startDate.localeCompare(b.startDate) : past ? 1 : -1;
      });
  }, [importantEvents, span, today]);
  const next = upcoming[0];
  const countdown = next && countdownFor(next, today);
  const peopleById = useMemo(() => new Map(people.map(person => [person.id, person.name])), [people]);
  const assetsById = useMemo(() => new Map(assets.map(asset => [asset.id, asset])), [assets]);
  const imageCounts = useMemo(() => {
    const counts = new Map<string,number>();
    for (const ref of assetRefs) {
      if (ref.role === "image" && (!ref.targetType || ref.targetType === "event")) {
        counts.set(ref.eventId, (counts.get(ref.eventId) ?? 0) + 1);
      }
    }
    return counts;
  }, [assetRefs]);
  const groups = useMemo(() => {
    const from = -Math.floor(span / 2), to = from + span - 1;
    const anchor = Date.parse(today);
    const sorted = events.filter(e => {
      if (!span) return true;
      const distance = (Date.parse(e.date) - anchor) / 86400000;
      return distance >= from && distance <= to;
    }).sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    return sorted.reduce<Array<{ date: string; items: TimelineEvent[] }>>((result, event) => {
      const last = result[result.length - 1];
      if (last?.date === event.date) last.items.push(event);
      else result.push({ date: event.date, items: [event] });
      return result;
    }, []);
  }, [events, span, today]);

  useLayoutEffect(() => {
    dateRows.current = Array.from(column.current?.querySelectorAll<HTMLElement>("[data-vertical-day],[data-vertical-date]") ?? []);
  }, [groups, today, presentation.display?.axis.todayStyle]);

  function scrollToDate(date: string, center = true) {
    const list = scrollRef.current;
    const target = nearestDay(dateRows.current, date);
    if (!list || !target) return;
    const listRect = list.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const desired = center ? Math.max(12, (list.clientHeight - rect.height) / 2) : 12;
    list.scrollTop += rect.top - listRect.top - desired;
    // The next orientation change can arrive before the native scroll event.
    reportVisibleDate();
  }
  function reportVisibleDate() {
    const list = scrollRef.current;
    if (!list) return;
    const top = list.getBoundingClientRect().top + Math.min(72, list.clientHeight * 0.22);
    const visible = firstVisibleDay(dateRows.current, top);
    if (!visible) return;
    const date = visible.dataset.verticalDay ?? visible.dataset.verticalDate;
    if (date) onVisibleDateChange?.(date);
  }
  function cancelSettling() {
    for (const timer of settleTimers.current) window.clearTimeout(timer);
    settleTimers.current = [];
    if (locateFrame.current !== null) cancelAnimationFrame(locateFrame.current);
    locateFrame.current = null;
  }
  function settleScrollToDate(date: string, center = true) {
    // Width and navigator layout settle over several frames. Never fight a new gesture.
    cancelSettling();
    settleTimers.current = [0, 110, 300, 560].map(delay =>
      window.setTimeout(() => scrollToDate(date, center), delay));
  }
  function locateTodayFromControl(days: number) {
    setSpan(days);
    settleScrollToDate(today, true);
  }

  useEffect(() => {
    const list = scrollRef.current;
    if (!list) return;
    if (initialDate) settleScrollToDate(initialDate, true);
    else list.scrollTop = useAppStore.getState().verticalTimelineScrollTop;
    reportVisibleDate();
    return () => {
      cancelSettling();
      if (persistTimer.current === null) return;
      window.clearTimeout(persistTimer.current);
      persistTimer.current = null;
      // A detached scroll container can already report zero when this passive cleanup runs.
      if (lastScrollTop.current !== useAppStore.getState().verticalTimelineScrollTop)
        void setVerticalTimelineScrollTop(lastScrollTop.current);
    };
  }, []);
  useEffect(() => {
    // The navigator is a sibling of the scroll viewport and can take over a pending jump too.
    const list = timeline.current;
    if (!list) return;
    const userTakesOver = cancelSettling;
    list.addEventListener("pointerdown", userTakesOver, { passive: true });
    list.addEventListener("wheel", userTakesOver, { passive: true });
    list.addEventListener("touchstart", userTakesOver, { passive: true });
    list.addEventListener("keydown", userTakesOver);
    return () => {
      list.removeEventListener("pointerdown", userTakesOver);
      list.removeEventListener("wheel", userTakesOver);
      list.removeEventListener("touchstart", userTakesOver);
      list.removeEventListener("keydown", userTakesOver);
    };
  }, []);

  const previousSelection = useRef(selectedId);
  useEffect(() => {
    if (selectedId && previousSelection.current !== selectedId) {
      const card = scrollRef.current?.querySelector<HTMLElement>('[data-vertical-event="' + CSS.escape(selectedId) + '"]');
      card?.scrollIntoView({ block: "nearest" });
    }
    previousSelection.current = selectedId;
  }, [selectedId]);

  function handleScroll() {
    if (!scrollRef.current) return;
    const value = scrollRef.current.scrollTop;
    lastScrollTop.current = value;
    reportVisibleDate();
    if (persistTimer.current !== null) window.clearTimeout(persistTimer.current);
    persistTimer.current = window.setTimeout(() => {
      persistTimer.current = null;
      if (value !== useAppStore.getState().verticalTimelineScrollTop) void setVerticalTimelineScrollTop(value);
    }, 180);
  }
  const todayInsertIndex = groups.findIndex((group) => group.date <= today);

  return <div ref={timeline} className="relative flex min-h-0 flex-1 flex-col bg-background" data-vertical-timeline data-vertical-anchor={initialDate??undefined}>
    {((!showcase && !touchUi) || span > 0) && <DockTools><div data-vertical-range className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-1">
      {!touchUi && <TodayControl locate={locateTodayFromControl}/>}
      {span>0&&<button className="rounded-lg bg-secondary px-2 py-2 text-xs" onClick={()=>setSpan(0)}>显示全部日期 ×</button>}
    </div></DockTools>}
    <div className="flex min-h-0 flex-1">
    <div className="relative flex min-h-0 min-w-0 flex-1">
    <div ref={scrollRef} onScroll={handleScroll} className="scrollbar-thin min-w-0 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-24 pt-3 sm:px-5">
      <div ref={column} className="mx-auto w-full max-w-[620px]">
        {upcoming.length > 0 && <section className="mb-5" data-vertical-important-section><button type="button" data-mobile-countdown aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="flex h-11 w-full items-center gap-2 rounded-xl border bg-card px-3 text-xs">
          <CalendarClock size={16} className="shrink-0 text-primary"/>
          <strong className="min-w-0 flex-1 truncate text-left">{next.title}</strong>
          <span className="shrink-0 text-primary">{countdown.state} {countdown.number} {countdown.unit}</span>
          <span className="shrink-0 text-muted-foreground">{expanded ? "收起" : "全部 " + upcoming.length}</span>
        </button>
        {expanded && <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">{upcoming.map((event) => { const countdown = countdownFor(event, today); const priority = importantPriorityLabels[event.priority]; return <article key={event.id} data-vertical-important-card={event.id} className="w-44 shrink-0 rounded-xl border bg-card p-3 shadow-sm" style={{ borderColor: `${priority.color}45` }}><div className="flex items-center gap-2"><strong className="min-w-0 flex-1 truncate text-[11px] font-semibold">{event.title}</strong><span className="text-[8px] font-semibold" style={{ color: priority.color }}>{event.priority}</span></div><div className="mt-2 flex items-end gap-1" style={{ color: priority.color }}><span className="pb-0.5 text-[9px]">{countdown.state}</span><strong className="text-xl leading-none">{countdown.number}</strong><span className="text-[9px] text-muted-foreground">{countdown.unit}</span></div><div className="mt-2 flex justify-between text-[8px] text-muted-foreground"><span>{event.startDate}</span><span>{importantKindLabels[event.kind]}</span></div></article>; })}</div>}</section>}

        <div className="relative">{groups.length>0&&<div className="absolute bottom-0 left-[7px] top-2 w-px bg-border" data-art-axis={art?.theme}
          style={art && colors ? {width:Math.min(14,art.width), transform:"translateX(-50%)", borderRadius:12, opacity:art.alpha/100,
            background: colors.length === 1 ? colors[0].color : "linear-gradient(" + colors.map(s=>s.color+" "+s.at+"%").join(",") + ")"} : undefined}/>}{groups.map((group,index) => <Fragment key={group.date}>{index===todayInsertIndex&&<TodayMarkerVertical today={today} variant={presentation.display?.axis.todayStyle}/>}<section data-vertical-day={group.date} className="relative mb-5 pl-7">{art ? <svg className="pointer-events-none absolute left-[-5px] top-0 h-6 w-6" viewBox="-24 -24 48 48" aria-hidden>
          <ArtMark art={art} event={group.items[0]} color={colors?.[index % colors.length]?.color} ring={presentation.display?.axis.nodeStyle === "ring"}/>
        </svg> : <span className="absolute left-[2px] top-1.5 grid h-[11px] w-[11px] place-items-center rounded-full border-2 border-primary bg-background"/>}<div className="mb-2 flex flex-wrap items-center gap-2"><DayHeading date={group.date} watch={watch}/><span className="text-[10px] text-muted-foreground">{group.items.length} 个事件</span></div><div style={{display:"flex",flexDirection:"column",gap:displayCardGap ?? 12}}>{group.items.map((event) => { const cover = event.coverAssetId ? assetsById.get(event.coverAssetId) : undefined; const media = resolveEventMedia(event, cover ? [cover] : [], assetUrls); const pure = event.contentType==="image" && !!media.imageUrl; const scale = Math.min(1.3, cardWidth / event.width, pure ? Math.max(160,window.innerHeight*.62)/event.height : Infinity);
          return <CardSlot watch={watch} key={event.id} aria-label={event.title} role="button" tabIndex={0} onKeyDown={e=>{if(e.target===e.currentTarget && (e.key==="Enter"||e.key===" ")){e.preventDefault();if(!showcase){onSelect(event.id);onOpen();}}}} data-vertical-event={event.id} onClick={() => {if(!showcase){onSelect(event.id);onOpen();}}} className={`relative mx-auto cursor-pointer overflow-hidden rounded-xl transition ${selectedId === event.id ? "ring-2 ring-primary/25" : ""}`} style={{borderRadius:pure?0:undefined, width: event.width * scale, height: event.height * scale, maxWidth: "100%" }}>{() => <VerticalCard person={event.personId ? peopleById.get(event.personId) : undefined} event={event} left={0} top={0} presentation={presentation} visualScale={scale} imageUrl={hideImages?"":media.imageUrl} videoUrl={hideImages?"":media.videoUrl} selected={false} photoCount={imageCounts.get(event.id) ?? 0} dragging={false} dark={theme === "dark"} onPointerDown={ignorePointer} onResizePointerDown={ignorePointer}/>}</CardSlot>; })}</div></section></Fragment>)}</div>{todayInsertIndex<0&&<TodayMarkerVertical today={today} variant={presentation.display?.axis.todayStyle}/>}{!groups.length&&<div className="grid min-h-64 place-items-center rounded-xl border border-dashed bg-card text-center"><div><p className="text-sm font-medium">这个视图暂时没有事件</p><p className="mt-1 text-xs text-muted-foreground">切换时间线或添加一个事件。</p></div></div>}
      </div>
    </div>
    {!showcase&&<div data-vertical-actions className="absolute bottom-5 right-3 z-20 flex items-center gap-2 sm:right-5">
    <button type="button" data-vertical-open-card-library onClick={onOpenCardLibrary} className="flex h-11 items-center gap-1.5 rounded-2xl border bg-card px-3 text-xs font-medium text-foreground shadow-lg transition active:scale-95" aria-label="打开人生素材箱"><LayoutGrid className="h-4 w-4 text-primary"/>素材箱</button>
    <button type="button" data-vertical-add-event onClick={openCreateEvent} className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition active:scale-95" aria-label="快速添加事件"><Plus className="h-5 w-5"/></button>
    </div>}
    </div>
    <ElementTimelineNavigator scrollRef={scrollRef}/>
    </div>
    {touchUi && <TimelinePosition events={events} selectedId={selectedId} today={today}
      onToday={locateTodayFromControl}
      onDate={date => { setSpan(0); settleScrollToDate(date); }}
      onRecord={event => {
        setSpan(0);
        cancelSettling();
        if (!showcase) onSelect(event.id);
        locateFrame.current = requestAnimationFrame(() => {
          locateFrame.current = null;
          scrollRef.current?.querySelector<HTMLElement>('[data-vertical-event="' + CSS.escape(event.id) + '"]')
            ?.scrollIntoView({ block: "center" });
        });
      }}/>}
  </div>;
}
