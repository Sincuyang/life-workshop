import { useState } from "react";
import { DockTools } from "./TimelineDock";
import { CalendarDays, Maximize, ScanSearch } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import type { TimelineEvent } from "../../types";
import { TodayControl } from "./TodayControl";
import "./timelinePosition.css";

interface Props {
  events: TimelineEvent[];
  selectedId: string | null;
  today: string;
  onToday: (days: number) => void;
  onDate: (date: string) => void;
  onRecord: (event: TimelineEvent) => void;
  onOverview?: () => void;
}

/** Navigation uses the current view only. It never expands a user's visibility filters. */
export function TimelinePosition({ events, selectedId, today, onToday, onDate, onRecord, onOverview }: Props) {
  const [panel, setPanel] = useState<"date" | "records" | "overview" | null>(null);
  const [query, setQuery] = useState("");
  const selected = events.find(event => event.id === selectedId);
  function jump(date: string) {
    setPanel(null);
    onDate(date);
  }
  const counts = new Map<string, number>();
  if (panel === "overview") {
    for (const event of events) counts.set(event.date, (counts.get(event.date) ?? 0) + 1);
  }
  const matches = panel === "records" ? events.filter(event =>
    (event.date + " " + event.title).toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a,b) => b.date.localeCompare(a.date)) : [];

  return <DockTools><nav data-timeline-position aria-label="时间线定位">
    <TodayControl locate={onToday}/>
    <button type="button" data-jump-date onClick={() => setPanel("date")}><CalendarDays/>跳日期</button>
    <button type="button" data-mobile-enter-overview onClick={onOverview ?? (() => setPanel("overview"))}><Maximize/>全览</button>
    <button type="button" data-locate-record title={selected ? "定位选中记录 · " + selected.title : "查找并定位记录"}
      onClick={() => {
        if (selected) onRecord(selected);
        else { setQuery(""); setPanel("records"); }
      }}><ScanSearch/>{selected ? "定位选中" : "找记录"}</button>
    <Dialog open={!!panel} onOpenChange={open => { if (!open) setPanel(null); }}>
      <DialogContent aria-describedby={undefined} className="timeline-sheet">
        <DialogTitle>{panel === "date" ? "跳转到日期" : panel === "overview" ? "日期全览" : "查找记录"}</DialogTitle>
        {panel === "date" ? <form className="grid gap-3" onSubmit={e => {
          e.preventDefault();
          jump(String(new FormData(e.currentTarget).get("date")));
        }}>
          <input type="date" name="date" aria-label="目标日期" required min="2000-01-01" max="2100-12-31"
            className="w-full min-w-0 rounded-xl border bg-background px-3" defaultValue={selected?.date ?? today}/>
          {!onOverview && <p className="text-xs text-muted-foreground">当天没有记录时，定位到最接近的日期。</p>}
          <button className="rounded-xl bg-primary text-primary-foreground" type="submit">跳转</button>
        </form> : <>
          {panel === "records" && <input type="search" aria-label="按标题或日期查找" placeholder="搜索标题或日期"
            value={query} onChange={e => setQuery(e.target.value)} className="rounded-xl border bg-background px-3"/>}
          <div className="min-h-0 divide-y overflow-y-auto overscroll-contain text-sm">
            {panel === "overview" ? [...counts.keys()].sort().reverse().map(date =>
              <button type="button" className="flex w-full items-center justify-between" key={date} onClick={() => jump(date)}>
                {date}<span className="text-muted-foreground">{counts.get(date)} 条记录</span>
              </button>) : matches.map(event =>
              <button type="button" key={event.id} data-position-record={event.id}
                className="flex w-full items-center gap-3 text-left" onClick={() => { setPanel(null); onRecord(event); }}>
                <span className="shrink-0 text-xs text-muted-foreground">{event.date}</span>
                <span className="truncate">{event.title || "未命名记录"}</span>
              </button>)}
            {!matches.length && !counts.size && <p className="py-4 text-center text-muted-foreground">当前范围内没有匹配的记录</p>}
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </nav></DockTools>;
}
