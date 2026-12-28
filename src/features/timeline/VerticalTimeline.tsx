import { ArtMark, useArtColors } from "./PresentationArt";
import {TodayControl,TodayMarkerVertical} from "./TodayControl";
import {ElementTimelineNavigator} from "./TimelineNavigator";
import {useTodayKey} from "../../lib/useTodayKey";
import {usePeople} from "../../components/BondBook";
import { Fragment, useEffect, useRef, useState } from "react";
import { CalendarClock, LayoutGrid, Plus } from "lucide-react";
import type { ImportantEventRecord, PresentationRecord, TimelineEvent } from "../../types";
import { useAppStore } from "../../store";
import { EventCard } from "./EventCard";
import { countdownFor, importantKindLabels, importantPriorityLabels } from "../../importantEvents";
import {formatDate} from "../../lib/utils";
import {RoundDate,dateWidth} from "./RoundDate";

function DayHeading({date}:{date:string}){
 const [year,month,day]=date.split("-").map(Number);
 const text=month+"月"+day+"日",width=Math.ceil(dateWidth(text,19))+2;
 return <h2 aria-label={formatDate(date)} className="flex items-center gap-2 text-sm font-semibold">
 <span>{year}年</span><svg aria-hidden="true" width={width} height={24} className="text-primary"><RoundDate text={text} size={19} color="currentColor" x={width/2} y={12}/></svg></h2>;
}
import { resolveEventMedia } from "./eventMedia";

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
  const { presentations, activePresentationId, theme, assets, assetRefs, assetUrls, openCreateEvent, verticalTimelineScrollTop, setVerticalTimelineScrollTop } = useAppStore();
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const persistTimer = useRef<number | null>(null);
  const settleToken = useRef(0);
  const presentation = presentationOverride ?? presentations.find((item) => item.id === activePresentationId) ?? presentations[0];
  const art = presentation.display?.art;
  const colors = useArtColors(art, events);
  const displayCardGap = presentation.display?.card.gap;
  const hideImages = presentation.display?.content.showImages === false;
  const [expanded, setExpanded] = useState(false);
  const {people}=usePeople();
  const today = useTodayKey();
  const [span,setSpan]=useState(0);
  const distance=(date:string)=>(Date.parse(date)-Date.parse(today))/86400000;
  const from=-Math.floor(span/2),to=from+span-1;
  const upcoming = importantEvents.filter(e=>!span||distance(e.startDate)<=to&&distance(e.endDate||e.startDate)>=from).sort((a,b) => {
    const past = (a.endDate || a.startDate) < today;
    const otherPast = (b.endDate || b.startDate) < today;
    return past === otherPast ? (past ? -1 : 1) * a.startDate.localeCompare(b.startDate) : past ? 1 : -1;
  });
  const next = upcoming[0];
  const countdown = next && countdownFor(next, today);
  const imageCounts = new Map<string,number>();
  for (const ref of assetRefs) {
    if (ref.role === "image" && (!ref.targetType || ref.targetType === "event")) {
      imageCounts.set(ref.eventId,(imageCounts.get(ref.eventId) ?? 0)+1);
    }
  }
  const sorted = events.filter(e=>!span||distance(e.date)>=from&&distance(e.date)<=to).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const groups = sorted.reduce<Array<{ date: string; items: TimelineEvent[] }>>((result, event) => {
    const last = result[result.length - 1];
    if (last?.date === event.date) last.items.push(event);
    else result.push({ date: event.date, items: [event] });
    return result;
  }, []);

  function dateElements(list: HTMLDivElement) {
    return Array.from(list.querySelectorAll<HTMLElement>("[data-vertical-day],[data-vertical-date]"));
  }
  function scrollToDate(date: string, center = true) {
    const list = scrollRef.current;
    if (!list) return;
    const candidates = dateElements(list);
    if (!candidates.length) return;
    let target = candidates.find((item) => (item.dataset.verticalDay ?? item.dataset.verticalDate) === date);
    if (!target) {
      const targetTime = Date.parse(date);
      target = [...candidates].sort((left, right) => Math.abs(Date.parse(left.dataset.verticalDay ?? left.dataset.verticalDate ?? "") - targetTime) - Math.abs(Date.parse(right.dataset.verticalDay ?? right.dataset.verticalDate ?? "") - targetTime))[0];
    }
    if (!target) return;
    const listRect = list.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const desired = center ? Math.max(12, (list.clientHeight - rect.height) / 2) : 12;
    list.scrollTop += rect.top - listRect.top - desired;
  }
  function reportVisibleDate() {
    const list = scrollRef.current;
    if (!list) return;
    const candidates = dateElements(list);
    if (!candidates.length) return;
    const listRect = list.getBoundingClientRect();
    const visibleTop = listRect.top + Math.min(72, list.clientHeight * 0.22);
    const visible = candidates.find((item) => item.getBoundingClientRect().bottom > visibleTop) ?? candidates[candidates.length - 1];
    const date = visible.dataset.verticalDay ?? visible.dataset.verticalDate;
    if (date) onVisibleDateChange?.(date);
  }
  function settleScrollToDate(date: string, center = true) {
    // Card widths and the navigator rail settle over a couple of layout frames;
    // repeat the anchor only while the user has not taken over scrolling.
    const token = ++settleToken.current;
    for (const delay of [0, 110, 300, 560]) {
      window.setTimeout(() => { if (settleToken.current === token) scrollToDate(date, center); }, delay);
    }
  }
  function locateTodayFromControl(days: number) {
    setSpan(days);
    settleScrollToDate(today, true);
  }

  useEffect(() => {
    const list = scrollRef.current;
    if (!list) return;
    if (initialDate) settleScrollToDate(initialDate, true);
    else list.scrollTop = verticalTimelineScrollTop;
    reportVisibleDate();
    return () => {
      settleToken.current += 1;
      if (!persistTimer.current) return;
      window.clearTimeout(persistTimer.current);
      persistTimer.current = null;
      void setVerticalTimelineScrollTop(list.scrollTop);
    };
  }, []);
  useEffect(() => {
    const list = scrollRef.current;
    if (!list) return;
    const userTakesOver = () => { settleToken.current += 1; };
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
    reportVisibleDate();
    if (persistTimer.current) window.clearTimeout(persistTimer.current);
    persistTimer.current = window.setTimeout(() => void setVerticalTimelineScrollTop(value), 180);
  }
  const todayInsertIndex = groups.findIndex((group) => group.date <= today);

  return <div className="relative flex min-h-0 flex-1 flex-col bg-background" data-vertical-timeline data-vertical-anchor={initialDate??undefined}>
    {!showcase&&<div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-1">
      <TodayControl locate={locateTodayFromControl}/>
      {span>0&&<button className="rounded-lg bg-secondary px-2 py-2 text-xs" onClick={()=>setSpan(0)}>显示全部日期 ×</button>}
    </div>}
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
        </svg> : <span className="absolute left-[2px] top-1.5 grid h-[11px] w-[11px] place-items-center rounded-full border-2 border-primary bg-background"/>}<div className="mb-2 flex flex-wrap items-center gap-2"><DayHeading date={group.date}/><span className="text-[10px] text-muted-foreground">{group.items.length} 个事件</span></div><div style={{display:"flex",flexDirection:"column",gap:displayCardGap ?? 12}}>{group.items.map((event) => { const media = resolveEventMedia(event, assets, assetUrls); const pure = event.contentType==="image" && !!media.imageUrl; const scale = Math.min(1.3, cardWidth / event.width, pure ? Math.max(160,window.innerHeight*.62)/event.height : Infinity);
          return <div key={event.id} role="button" tabIndex={0} onKeyDown={e=>{if(e.target===e.currentTarget && (e.key==="Enter"||e.key===" ")){e.preventDefault();if(!showcase){onSelect(event.id);onOpen();}}}} data-vertical-event={event.id} onClick={() => {if(!showcase){onSelect(event.id);onOpen();}}} className={`relative mx-auto cursor-pointer overflow-hidden rounded-xl transition ${selectedId === event.id ? "ring-2 ring-primary/25" : ""}`} style={{borderRadius:pure?0:undefined, width: event.width * scale, height: event.height * scale, maxWidth: "100%" }}><EventCard person={people.find(p=>p.id===event.personId)?.name} event={event} left={0} top={0} presentation={presentation} visualScale={scale} imageUrl={hideImages?"":media.imageUrl} videoUrl={hideImages?"":media.videoUrl} selected={false} photoCount={imageCounts.get(event.id) ?? 0} dragging={false} dark={theme === "dark"} onPointerDown={() => undefined} onResizePointerDown={() => undefined}/></div>; })}</div></section></Fragment>)}</div>{todayInsertIndex<0&&<TodayMarkerVertical today={today} variant={presentation.display?.axis.todayStyle}/>}{!groups.length&&<div className="grid min-h-64 place-items-center rounded-xl border border-dashed bg-card text-center"><div><p className="text-sm font-medium">这个视图暂时没有事件</p><p className="mt-1 text-xs text-muted-foreground">切换时间线或添加一个事件。</p></div></div>}
      </div>
    </div>
    {!showcase&&<div className="absolute bottom-5 right-3 z-20 flex items-center gap-2 sm:right-5">
    <button type="button" data-vertical-open-card-library onClick={onOpenCardLibrary} className="flex h-11 items-center gap-1.5 rounded-2xl border bg-card px-3 text-xs font-medium text-foreground shadow-lg transition active:scale-95" aria-label="打开人生素材箱"><LayoutGrid className="h-4 w-4 text-primary"/>素材箱</button>
    <button type="button" data-vertical-add-event onClick={openCreateEvent} className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition active:scale-95" aria-label="快速添加事件"><Plus className="h-5 w-5"/></button>
    </div>}
    </div>
    <ElementTimelineNavigator scrollRef={scrollRef}/>
    </div>
  </div>;
}
