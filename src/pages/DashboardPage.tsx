import {ProfilePanel} from "../components/ProfilePanel";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, FileText, ImagePlus, PencilLine, Plus } from "lucide-react";
import { useAppStore } from "../store";
import { useTodayKey } from "../lib/useTodayKey";
import { buildHome } from "../lib/home";
import { countdownFor } from "../importantEvents";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { ImportantEventsDialog } from "../components/ImportantEventsDialog";

export function DashboardPage() {
  const navigate = useNavigate();
  const { events, activeCollectionId, collections, assets, assetRefs, assetUrls, importantEvents,
    openCreateEvent, openPhotoEvent, openEditEvent, selectEvent } = useAppStore();
  const today = useTodayKey();
  const home = useMemo(() => buildHome(events, activeCollectionId, importantEvents, assets, assetRefs, assetUrls, today),
    [events, activeCollectionId, importantEvents, assets, assetRefs, assetUrls, today]);
  const { moments, memories, recent, plans, scoped, covers } = home;
  const [index, setIndex] = useState<number | null>(null);
  const [importantId, setImportantId] = useState<string | null>(null);
  const [allPlans, setAllPlans] = useState(false);
  const [error, setError] = useState("");
  const gallery = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const swipe = useRef<number | null>(null);
  const current = index === null ? null : moments[index];
  const shift = (by: number) => setIndex(i => i === null || !moments.length ? null : (i + by + moments.length) % moments.length);
  const collection = collections.find(c => c.id === activeCollectionId);
  const dateLabel = new Date(today + "T12:00").toLocaleDateString("zh-CN", {month:"long", day:"numeric", weekday:"long"}).replace("星期", " 星期");
  const categories = new Map<string,number>();
  for (const event of scoped) categories.set(event.category, (categories.get(event.category) ?? 0) + 1);
  const openRecord = (id: string) => { setIndex(null); selectEvent(id); openEditEvent(id); };
  const scrollPhotos = (direction: number) => {
    const strip = gallery.current;
    if (strip) strip.scrollBy({ left:direction * strip.clientWidth, behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  return <div data-home className="scrollbar-thin h-full overflow-auto">
    <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-6 px-4 py-5 sm:px-6 lg:gap-8 lg:p-8">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 truncate text-xs font-medium text-muted-foreground">{collection?.name} · {scoped.length} 条记录</p>
          <h2 className="text-2xl font-semibold">{dateLabel}</h2>
        </div>
        <div className="flex gap-2">
          <Button className="h-11" data-add-photos onClick={() => picker.current?.click()}><ImagePlus size={17}/>添加照片</Button>
          <Button className="h-11" variant="secondary" onClick={openCreateEvent}><PencilLine size={16}/>写一条</Button>
          <input ref={picker} type="file" hidden accept="image/*" multiple onChange={e => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            if (!files.length) return;
            if (files.some(file => file.size > 25 * 1024 * 1024 || !file.type.startsWith("image/"))) {
              setError("请选择单张不超过 25 MB 的图片，然后重新添加。"); return;
            }
            setError(""); openPhotoEvent(files);
          }}/>
        </div>
        {plans.length > 0 && <button className="flex w-full min-w-0 items-center gap-2 rounded-xl bg-accent px-3 py-3 text-left text-sm text-accent-foreground lg:hidden"
          onClick={() => document.getElementById("home-plans")?.scrollIntoView({block:"start"})}>
          <CalendarDays size={16}/><span className="min-w-0 flex-1 truncate">{plans[0].title}</span>
          <span className="text-xs">{plans[0].startDate <= today ? "进行中" : plans[0].startDate}</span><ChevronRight size={15}/>
        </button>}
        {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
      </section>
      <ProfilePanel/>

      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">精彩瞬间 <span className="ml-1 text-xs font-normal text-muted-foreground">{moments.length} 张</span></h2>
          {moments.length > 3 && <div className="hidden gap-1 md:flex">
            <Button size="icon" variant="ghost" aria-label="向前翻页" onClick={() => scrollPhotos(-1)}><ChevronLeft size={18}/></Button>
            <Button size="icon" variant="ghost" aria-label="向后翻页" onClick={() => scrollPhotos(1)}><ChevronRight size={18}/></Button>
          </div>}
        </div>
        {moments.length ? <div ref={gallery} data-moments className="scrollbar-thin flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {moments.map(({event,url}, i) => <button key={url} data-moment={event.id} onClick={() => setIndex(i)}
            className="group relative aspect-[4/3] w-[80%] shrink-0 snap-start overflow-hidden rounded-2xl bg-muted text-left sm:w-[47%] lg:w-[32%]">
            <img loading={i < 3 ? "eager" : "lazy"} src={url} alt={event.title} className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"/>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-12 text-white">
              <span className="block text-xs">{event.date}</span><strong className="mt-1 block truncate font-medium">{event.title}</strong>
            </span>
          </button>)}
        </div> : <button className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed bg-card px-4 py-10 text-sm text-primary" onClick={() => picker.current?.click()}><ImagePlus size={20}/>添加第一张照片</button>}
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(270px,1fr)] lg:gap-8">
        <div className="min-w-0 space-y-6">
          {memories.length > 0 && <section data-memories>
            <h2 className="mb-3 text-lg font-semibold">那年今日</h2>
            <div className="divide-y rounded-2xl bg-accent">
              {memories.map(event => <button key={event.id} className="flex w-full items-center gap-3 p-4 text-left" onClick={() => openRecord(event.id)}>
                <strong className="shrink-0 text-sm text-accent-foreground">{Number(today.slice(0,4))-Number(event.date.slice(0,4))} 年前</strong>
                <span className="flex-1 truncate text-sm">{event.title}</span><ChevronRight size={16}/>
              </button>)}
            </div>
          </section>}
          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">最近记录</h2>
              <button className="flex items-center gap-1 text-sm text-primary" onClick={() => navigate("/timeline")}>打开时间线 <ArrowRight size={15}/></button>
            </div>
            <div className="divide-y overflow-hidden rounded-2xl border bg-card">
              {recent.map(event => <button key={event.id} onClick={() => openRecord(event.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted sm:p-4">
                {covers.has(event.id) ? <img loading="lazy" src={covers.get(event.id)} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover"/> :
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground"><FileText size={20}/></span>}
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-semibold">{event.title}</strong>
                  {event.description && <span className="mt-1 block truncate text-sm text-muted-foreground">{event.description}</span>}
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{event.date} · {event.category}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted-foreground"/>
              </button>)}
              {!recent.length && <button className="w-full p-6 text-sm text-primary" onClick={openCreateEvent}>写下今天的第一条记录</button>}
            </div>
          </section>
        </div>
        <aside id="home-plans" className="min-w-0 space-y-5">
          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">近期安排</h2>
              <button className="flex items-center gap-1 text-sm text-primary" onClick={() => setImportantId("new")}><Plus size={16}/>重要事项</button>
            </div>
            <div className="divide-y rounded-2xl border bg-card">
              {plans.slice(0, allPlans ? plans.length : 4).map(plan => {
                const count = countdownFor(plan,today);
                return <button data-plan key={String(plan.global)+plan.id} className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted"
                  onClick={() => plan.global ? setImportantId(plan.id) : openRecord(plan.id)}>
                  <CalendarDays size={18} className="shrink-0 text-muted-foreground"/>
                  <span className="min-w-0 flex-1"><strong className="block truncate text-sm font-medium">{plan.title}</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">{plan.startDate}{plan.global && " · 全局"}</span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-primary">{count.phase === "ongoing" ? plan.startDate === today ? "今天" : "进行中" : "还有 " + count.number + " 天"}</span>
                </button>;
              })}
              {!plans.length && <p className="p-5 text-sm text-muted-foreground">暂无安排</p>}
              {plans.length > 4 && <button className="w-full py-3 text-sm text-primary" onClick={() => setAllPlans(!allPlans)}>{allPlans ? "收起" : "查看全部 " + plans.length + " 项"}</button>}
            </div>
          </section>
          <details className="rounded-2xl border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-medium">栏目概览 · {categories.size} 个分类</summary>
            <p className="mt-3 text-xs text-muted-foreground">本机自动保存 · 资料库共 {assets.length} 份素材</p>
            {scoped.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{scoped[scoped.length-1].date} 至 {scoped[0].date}</p>}
            {[...categories].map(([name,count]) => <div className="mt-3" key={name}><div className="mb-1 flex justify-between text-xs"><span>{name}</span>{count}</div><progress className="h-1.5 w-full" value={count} max={scoped.length}/></div>)}
          </details>
        </aside>
      </div>
    </div>
    <ImportantEventsDialog open={importantId !== null} initialEventId={importantId || null} onOpenChange={open => {if (!open) setImportantId(null);}}/>
    <Dialog open={!!current} onOpenChange={open => { if (!open) setIndex(null); }}>
      {current && <DialogContent data-photo-viewer className="max-h-[96dvh] w-[min(900px,96vw)] overflow-auto p-4" onKeyDown={e => {
        if (e.key === "ArrowLeft") shift(-1);
        if (e.key === "ArrowRight") shift(1);
      }}>
        <DialogTitle className="truncate pr-12">{current.event.title}</DialogTitle>
        <DialogDescription>{current.event.date} · {Number(index)+1} / {moments.length}</DialogDescription>
        <img alt={current.event.title} src={current.url} className="my-3 h-[55dvh] w-full rounded-xl bg-muted object-contain"
          onTouchStart={e => swipe.current = e.touches.length === 1 ? e.touches[0].clientX : null}
          onTouchEnd={e => {
            if (swipe.current === null) return;
            const dx = e.changedTouches[0].clientX - swipe.current;
            if (Math.abs(dx)>55) shift(dx>0 ? -1 : 1);
            swipe.current = null;
          }}/>
        {current.event.description && <p className="mb-4 whitespace-pre-wrap break-words text-sm leading-6">{current.event.description}</p>}
        <div className="flex items-center justify-between">
          <Button size="icon" variant="secondary" aria-label="上一张" disabled={moments.length<2} onClick={() => shift(-1)}><ChevronLeft size={19}/></Button>
          <Button onClick={() => openRecord(current.event.id)}>编辑记录</Button>
          <Button size="icon" variant="secondary" aria-label="下一张" disabled={moments.length<2} onClick={() => shift(1)}><ChevronRight size={19}/></Button>
        </div>
      </DialogContent>}
    </Dialog>
  </div>;
}
