import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarRange, Check, ChevronRight, LocateFixed, Minus } from "lucide-react";
import { recordedMonths } from "./recordedMonths";
import { DayPeek, useDayPeek } from "./DayPeek";
import "./calendarDates.css";
import type { TimelineEvent } from "../../types";
import {
  CALENDAR_MONTH_HEIGHT, CALENDAR_TOTAL_MONTHS, calendarMonthAtScroll, calendarMonthLabel,
  calendarMonths, calendarVisibleWindow, monthCells, monthFromIndex, monthIndex,
} from "../../lib/calendar";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";

type StudioPhoto = { board: string; name: string; url: string };
interface Props {
  today: string;
  selectedDate: string;
  days: Map<string, TimelineEvent[]>;
  images: Map<string, string[]>;
  studioPhotos: Map<string, StudioPhoto[]>;
  onSelectDate: (date: string) => void;
  batch?: { selected: ReadonlyMap<string, TimelineEvent>; toggle: (events: TimelineEvent[]) => void };
}

const CalendarMonth = memo(function CalendarMonth({ index, month, today, selectedDate, days, images, studioPhotos, onSelectDate, batch }:
  Props & { index: number; month: string }) {
  const todayMonth = today.slice(0, 7);
  const cells = monthCells(month);
  const records = batch ? cells.flatMap(date => days.get(date) ?? []) : [];
  const all = batch && records.length > 0 && records.every(record=>batch.selected.has(record.id));
  return <section data-month={month} data-month-index={index} aria-label={calendarMonthLabel(month)} className="journal-calendar-month" style={{ top: index * CALENDAR_MONTH_HEIGHT, height: CALENDAR_MONTH_HEIGHT }}>
    <div className="journal-calendar-month-heading" data-month-heading={month}>
      <time className="journal-month-label" dateTime={month}>{Number(month.slice(5))}<span>月</span></time>
      <span className="h-px min-w-4 flex-1 bg-border"/>
      {batch && records.length > 0 ? <button type="button" className="journal-month-pick" data-calendar-month-select={month}
        onClick={()=>batch.toggle(records)} aria-pressed={all} aria-label={calendarMonthLabel(month)+(all?"取消全选":"全选")+"，"+records.length+" 条记录"}>
        {all?"取消全选":"全选此月"} · {records.length}
      </button> : month === todayMonth && <small className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">本月</small>}
    </div>
    {/* Keep a stable virtual month height, but give all of its space to actual weeks. */}
    <div className="journal-month journal-calendar-grid" style={{gridTemplateRows:`repeat(${cells.length / 7},minmax(0,1fr))`}}>
      {cells.map((key, position) => {
        if (!key) return <span key={month + "-pad-" + position} aria-hidden="true"/>;
        const list = days.get(key) ?? [];
        const count = batch ? list.reduce((n,e)=>n+Number(batch.selected.has(e.id)),0) : 0;
        const picked = count === 0 ? false : count === list.length ? true : "mixed";
        const photo = list.find(event => event.contentType !== "text" && images.has(event.id));
        const mood = list.find(event => event.mood)?.mood;
        const symbol = list.find(event => event.specialConfig?.glyph)?.specialConfig?.glyph ?? (list.some(event => event.eventType === "place") ? "📍" : "");
        return <button type="button" key={key} data-day={key} aria-label={key + "，" + list.length + " 条记录" + (batch ? "，已选 "+count+" 条" : mood ? "，" + mood.label : "")}
          disabled={!!batch && !list.length}
          className="journal-day select-none [&>img]:pointer-events-none" style={{ WebkitTouchCallout: "none" }}
          aria-current={key === today ? "date" : undefined} aria-pressed={batch ? picked : key === selectedDate}
          onClick={() => batch ? batch.toggle(list) : onSelectDate(key)}>
          {photo ? <img src={images.get(photo.id)?.[0]} alt="" loading="lazy" decoding="async"/> : studioPhotos.has(key) && <img data-studio-photo src={studioPhotos.get(key)?.[0].url} alt="主题画布照片" loading="lazy" decoding="async"/>}
          {list.length || studioPhotos.has(key)
            ? <time className="journal-record-date" dateTime={key}>{Number(key.slice(-2))}</time>
            : <span>{Number(key.slice(-2))}</span>}
          {list.length > 1 && <small>{list.length}</small>}
          {batch ? list.length > 0 && <b className="journal-date-check">{picked==="mixed"?<Minus/>:picked&&<Check/>}</b>
            : mood || symbol ? <b>{mood?.emoji || symbol}</b> : list.length > 0 && <i/>}
        </button>;
      })}
    </div>
  </section>;
});

const padMonth = (value: number) => String(value).padStart(2, "0");
/**
 * A real native scroll viewport over a fixed-height virtual month axis.
 * Only the viewport window (plus one month on either side) is mounted, so
 * dragging, inertia and touch gestures stay native while cross-year jumps
 * never require loading all 101 years of day buttons.
 */
export const JournalCalendar = memo(function JournalCalendar({ today, selectedDate, days, images, studioPhotos, onSelectDate, batch }: Props) {
  const todayMonth = today.slice(0, 7);
  const initialIndex = Math.max(0, monthIndex(selectedDate.slice(0, 7)));
  const scrollRef = useRef<HTMLDivElement>(null);
  const peekDate = useDayPeek(scrollRef);
  const frameRef = useRef<number | null>(null);
  const revealFrame = useRef<number | null>(null);
  function cancelReveal() {
    if (revealFrame.current !== null) cancelAnimationFrame(revealFrame.current);
    revealFrame.current = null;
  }
  function scheduleReveal(index: number, date: string) {
    revealFrame.current = requestAnimationFrame(() => {
      revealFrame.current = null;
      revealDateInMonth(index, date);
    });
  }
  const [viewIndex, setViewIndex] = useState(initialIndex);
  const [range, setRange] = useState(() => ({ start: Math.max(0, initialIndex - 1), end: Math.min(CALENDAR_TOTAL_MONTHS, initialIndex + 3) }));
  const [trailingHeight, setTrailingHeight] = useState(0);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [limit, setLimit] = useState(4);
  const recorded = useMemo(() => jumpOpen ? recordedMonths(days, studioPhotos) : [], [jumpOpen, days, studioPhotos]);
  const initial = monthFromIndex(viewIndex).split("-").map(Number);
  const [jumpYear, setJumpYear] = useState(initial[0]);
  const [jumpMonth, setJumpMonth] = useState(initial[1]);
  const currentMonth = monthFromIndex(viewIndex);
  const months = useMemo(() => calendarMonths(range.start, range.end), [range]);

  function syncFromScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const index = calendarMonthAtScroll(element.scrollTop, element.clientHeight, CALENDAR_MONTH_HEIGHT, CALENDAR_TOTAL_MONTHS);
    setViewIndex(index);
    const next = calendarVisibleWindow(element.scrollTop, element.clientHeight, CALENDAR_MONTH_HEIGHT, CALENDAR_TOTAL_MONTHS, 1);
    setRange(previous => previous.start === next.start && previous.end === next.end ? previous : next);
  }
  function handleScroll() {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      syncFromScroll();
    });
  }
  function revealDateInMonth(index: number, date: string) {
    const element = scrollRef.current;
    if (!element) return;
    const monthTop = index * CALENDAR_MONTH_HEIGHT;
    // A full month already fits on normal viewports. On very short screens,
    // nudge only within this month so the heading never drifts to a neighbour.
    if (element.clientHeight >= CALENDAR_MONTH_HEIGHT) return;
    const day = element.querySelector<HTMLElement>(`[data-day="${date}"]`);
    if (!day) return;
    const viewportRect = element.getBoundingClientRect();
    const dayRect = day.getBoundingClientRect();
    const centered = element.scrollTop + dayRect.top - viewportRect.top - Math.max(8, (element.clientHeight - dayRect.height) / 2);
    element.scrollTop = Math.max(monthTop, Math.min(monthTop + CALENDAR_MONTH_HEIGHT - element.clientHeight, centered));
    syncFromScroll();
  }
  function goToMonth(month: string, revealDate?: string) {
    const index = monthIndex(month);
    const element = scrollRef.current;
    if (index < 0 || !element) return;
    const top = index * CALENDAR_MONTH_HEIGHT;
    element.scrollTop = top;
    setViewIndex(index);
    setRange(calendarVisibleWindow(top, element.clientHeight || 600, CALENDAR_MONTH_HEIGHT, CALENDAR_TOTAL_MONTHS, 1));
    setTrailingHeight(Math.max(0, element.clientHeight - CALENDAR_MONTH_HEIGHT));
    cancelReveal();
    if (revealDate) scheduleReveal(index, revealDate);
  }
  function openJump() {
    setLimit(4);
    const [year, number] = monthFromIndex(viewIndex).split("-").map(Number);
    setJumpYear(year); setJumpMonth(number); setJumpOpen(true);
  }
  function confirmJump() {
    goToMonth(`${jumpYear}-${padMonth(jumpMonth)}`);
    setJumpOpen(false);
  }

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const index = initialIndex;
    const top = index * CALENDAR_MONTH_HEIGHT;
    element.scrollTop = top;
    setViewIndex(index);
    setRange(calendarVisibleWindow(top, element.clientHeight || 600, CALENDAR_MONTH_HEIGHT, CALENDAR_TOTAL_MONTHS, 1));
    scheduleReveal(index, selectedDate);
    return () => {
      cancelReveal();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
    // One-time native initial position; later today ticks must not yank a reader away from the month they browse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setTrailingHeight(Math.max(0, element.clientHeight - CALENDAR_MONTH_HEIGHT));
      syncFromScroll();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div className="journal-calendar" data-journal-calendar>
    <div className="journal-calendar-toolbar">
      <h2 data-calendar-current-month={currentMonth} className="journal-year" aria-live="polite"
        aria-label={calendarMonthLabel(currentMonth)}>{currentMonth.slice(0,4)}<span>年</span></h2>
      <div className="flex shrink-0 items-center gap-1.5">
        <button type="button" data-calendar-today className="flex h-10 items-center gap-1.5 rounded-xl border bg-background px-3 text-xs font-medium text-primary hover:bg-secondary" onClick={() => goToMonth(todayMonth, today)}><LocateFixed size={15}/>今天</button>
        <button type="button" data-calendar-jump-open className="flex h-10 items-center gap-1.5 rounded-xl border bg-background px-3 text-xs font-medium hover:bg-secondary" onClick={openJump}><CalendarRange size={15}/>年月跳转</button>
      </div>
    </div>
    <div className="journal-calendar-weekdays" aria-hidden="true">{["日", "一", "二", "三", "四", "五", "六"].map(day => <span key={day}>周{day}</span>)}</div>
    <div ref={scrollRef} data-calendar-scroll role="region" aria-label="纵向连续月历" tabIndex={0} onScroll={handleScroll} onPointerDownCapture={cancelReveal} onWheelCapture={cancelReveal} onKeyDownCapture={cancelReveal} className="journal-calendar-scroll">
      <div data-calendar-spacer className="relative" style={{ height: CALENDAR_TOTAL_MONTHS * CALENDAR_MONTH_HEIGHT + trailingHeight }}>
        {months.map(({ index, month }) => <CalendarMonth key={month} index={index} month={month}
          today={today} selectedDate={selectedDate} days={days} images={images} studioPhotos={studioPhotos}
          batch={batch} onSelectDate={onSelectDate}/>)}
      </div>
    </div>
    {peekDate && <DayPeek key={peekDate} date={peekDate} events={days.get(peekDate) ?? []}
      images={images} studio={studioPhotos.get(peekDate) ?? []}/>}
    <Dialog open={jumpOpen} onOpenChange={setJumpOpen}>
      <DialogContent data-calendar-jump className="max-h-[calc(100dvh-24px)] w-[min(380px,calc(100vw-24px))] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>跳转到年月</DialogTitle>
          <DialogDescription>只移动日历到目标月份，不会修改已选日期或事件。</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 px-5 py-4">
          <label className="grid gap-1.5 text-xs font-medium">年份<select data-calendar-jump-year value={jumpYear} onChange={event => setJumpYear(Number(event.target.value))} className="h-11 rounded-xl border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring">{Array.from({ length: 101 }, (_, index) => 2000 + index).map(year => <option key={year} value={year}>{year}年</option>)}</select></label>
          <label className="grid gap-1.5 text-xs font-medium">月份<select data-calendar-jump-month value={jumpMonth} onChange={event => setJumpMonth(Number(event.target.value))} className="h-11 rounded-xl border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring">{Array.from({ length: 12 }, (_, index) => index + 1).map(number => <option key={number} value={number}>{number}月</option>)}</select></label>
        </div>
        <DialogFooter className="pt-0">
          <Button type="button" variant="secondary" onClick={() => setJumpOpen(false)}>取消</Button>
          <Button type="button" data-calendar-jump-go onClick={confirmJump}>前往 {jumpYear}年{jumpMonth}月</Button>
        </DialogFooter>
        <section className="border-t px-5 py-4" aria-label="有记录的月份">
          <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
            有记录的月份<span className="text-xs font-normal text-muted-foreground">共 {recorded.length} 个月</span>
          </h3>
          {!recorded.length && <p className="text-xs text-muted-foreground">当前栏目还没有带日期的记录或画布照片。</p>}
          {recorded.slice(0, limit).map(({month, count, first}) =>
            <button key={month} type="button" data-recorded-month={month}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => { setJumpOpen(false); goToMonth(month, first); }}>
              <span>{calendarMonthLabel(month)}</span>
              <span className="ml-auto text-xs text-muted-foreground">{count} 天</span>
              <ChevronRight size={15} aria-hidden className="text-muted-foreground"/>
            </button>)}
          {recorded.length > limit && <button type="button" data-more-months
            className="min-h-11 w-full rounded-lg bg-secondary text-sm font-medium"
            onClick={() => setLimit(n => n + 12)}>查看更多月份</button>}
        </section>
      </DialogContent>
    </Dialog>
  </div>;
});
