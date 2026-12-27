import "./home.css";
import {ProfilePanel} from "../components/ProfilePanel";
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, FileText, ImagePlus, PencilLine, Plus } from "lucide-react";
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
    workspaces, importAssets, attachAsset, openCreateEvent, openPhotoEvent, openEditEvent, selectEvent } = useAppStore();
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

  const workspace = workspaces.find(w => w.id === collection?.workspaceId);
  const [failedCovers, setFailedCovers] = useState<string[]>([]);
  const featured = moments.find(moment => !failedCovers.includes(moment.url));
  const latest = featured?.event ?? recent[0];
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState("");
  const [assetId, setAssetId] = useState("");
  const [linkError, setLinkError] = useState("");
  const libraryPicker = useRef<HTMLInputElement>(null);
  const available = useMemo(() => {
    if (!target || !optionsOpen) return [];
    const linked = new Set(assetRefs.filter(ref => ref.eventId === target).map(ref => ref.assetId));
    return assets.filter(asset => !linked.has(asset.id));
  }, [target, optionsOpen, assets, assetRefs]);

  async function choosePhotos(input: HTMLInputElement, libraryOnly = false) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length || busy) return;
    setError("");
    setNotice("");
    if (files.some(file => file.size > 25 * 1024 * 1024 || !file.type.startsWith("image/"))) {
      setError("请选择单张不超过 25 MB 的图片，然后重新添加。");
      return;
    }
    if (!libraryOnly) {
      openPhotoEvent(files);
      return;
    }
    setBusy(true);
    try {
      await importAssets(files);
      setNotice(`已将 ${files.length} 张照片存入资料库`);
    } catch {
      setError("照片导入失败，请检查可用空间和资料库后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function linkAsset() {
    if (busy || !scoped.some(event => event.id === target) || !available.some(asset => asset.id === assetId)) return;
    setBusy(true);
    try {
      await attachAsset(target, assetId);
      setOptionsOpen(false);
      setNotice("已关联到所选记录");
    } catch {
      setLinkError("关联失败，请检查记录和素材后重试。");
    } finally {
      setBusy(false);
    }
  }

  return <div data-home className="home-surface scrollbar-thin h-full overflow-auto">
    <div className="home-content">
      <section className="home-heading">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">
            <span className="font-medium text-primary">{dateLabel}</span>
            <span className="mx-2">·</span>{workspace?.name} / {collection?.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[30px] sm:leading-10">今天，想记住什么？</h1>
        </div>
        <div className="home-actions">
          <div className="flex">
            <Button className="h-11 rounded-l-xl rounded-r-none border border-r-0 bg-card px-3 text-foreground hover:bg-accent" data-add-photos
              disabled={busy} onClick={() => picker.current?.click()}>
              <ImagePlus size={18}/>添加照片
            </Button>
            <Button className="h-11 w-11 rounded-l-none rounded-r-xl border bg-card p-0 text-foreground hover:bg-accent"
              aria-label="更多照片与素材操作" title="仅存资料库或关联已有素材" disabled={busy} onClick={() => {
                setTarget(""); setAssetId(""); setError(""); setLinkError(""); setNotice(""); setOptionsOpen(true);
              }}><ChevronDown size={17}/></Button>
          </div>
          <Button className="h-11 rounded-xl" onClick={openCreateEvent}><PencilLine size={17}/>写一条</Button>
          <input ref={picker} type="file" hidden accept="image/*" multiple onChange={e => void choosePhotos(e.currentTarget)}/>
          <input ref={libraryPicker} data-home-import type="file" hidden accept="image/*" multiple onChange={e => void choosePhotos(e.currentTarget,true)}/>
        </div>
      </section>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {(notice || (busy && !optionsOpen)) && <p role="status" className="text-sm text-primary">{busy ? "正在导入照片…" : notice}</p>}
      <div className="home-feature">
        <section className="home-cover" aria-label="生活回顾">
          {featured && <img src={featured.url} alt="" onError={() => setFailedCovers(previous => [...previous, featured.url])}/>}
          <div className="home-caption">
            <p>{latest ? `${featured ? "最近照片" : "最近记录"} · ${latest.date}` : dateLabel}</p>
            <h2>{latest ? latest.title : "从今天的一个瞬间开始"}</h2>
            {!featured && latest?.description && <p className="mb-4 line-clamp-2">{latest.description}</p>}
            <Button className="h-11 rounded-xl bg-white text-[#203734] hover:bg-[#e0eee8]" data-home-feature
              onClick={() => featured ? setIndex(moments.indexOf(featured)) : latest ? openRecord(latest.id) : openCreateEvent()}>
              {latest ? "重温这一天" : "写下第一条记录"}<ArrowRight size={16}/>
            </Button>
          </div>
        </section>
        <section id="home-plans" className="home-schedule" data-expanded={allPlans}>
          <div className="mb-1 flex items-center justify-between"><h2 className="text-xl font-semibold">近期安排</h2>
            <button className="flex min-h-11 items-center gap-1 text-sm text-primary" onClick={() => setImportantId("new")}><Plus size={16}/>重要事项</button>
          </div>
          <div className="home-plan-list divide-y">
            {plans.slice(0, allPlans ? plans.length : 4).map(plan => {
              const count = countdownFor(plan,today);
              return <button data-plan key={String(plan.global)+plan.id} className="flex w-full items-center gap-3 py-3 text-left hover:bg-muted"
                onClick={() => plan.global ? setImportantId(plan.id) : openRecord(plan.id)}>
                <span className="home-day"><span>{Number(plan.startDate.slice(5,7))}月</span><b>{plan.startDate.slice(8)}</b></span>
                <span className="min-w-0 flex-1"><strong className="block truncate text-sm font-medium">{plan.title}</strong>
                  <span className="mt-1 block text-xs text-muted-foreground">{plan.startDate}{plan.global && " · 全局"}</span>
                </span>
                <span className="shrink-0 text-xs font-medium text-primary">{count.phase === "ongoing" ? plan.startDate === today ? "今天" : "进行中" : "还有 " + count.number + " 天"}</span>
              </button>;
            })}
            {!plans.length && <p className="p-5 text-sm text-muted-foreground">暂无安排</p>}
          </div>
          {plans.length > 4 && <button aria-expanded={allPlans} className="min-h-11 w-full border-t text-sm text-primary" onClick={() => setAllPlans(!allPlans)}>{allPlans ? "收起" : "查看全部 " + plans.length + " 项"}</button>}
        </section>
      </div>
      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-semibold">精彩瞬间 <span className="ml-1 text-xs font-normal text-muted-foreground">{moments.length} 张</span></h2>
          {moments.length > 3 && <div className="hidden gap-1 md:flex">
            <Button size="icon" className="h-11 w-11" variant="ghost" aria-label="向前翻页" onClick={() => scrollPhotos(-1)}><ChevronLeft size={18}/></Button>
            <Button size="icon" className="h-11 w-11" variant="ghost" aria-label="向后翻页" onClick={() => scrollPhotos(1)}><ChevronRight size={18}/></Button>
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
            <h2 className="mb-3 text-xl font-semibold">那年今日</h2>
            <div className="divide-y rounded-2xl bg-accent">
              {memories.map(event => <button key={event.id} className="flex w-full items-center gap-3 p-4 text-left" onClick={() => openRecord(event.id)}>
                <strong className="shrink-0 text-sm text-accent-foreground">{Number(today.slice(0,4))-Number(event.date.slice(0,4))} 年前</strong>
                <span className="flex-1 truncate text-sm">{event.title}</span><ChevronRight size={16}/>
              </button>)}
            </div>
          </section>}
          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">最近记录</h2>
              <button className="flex min-h-11 items-center gap-1 text-sm text-primary" onClick={() => navigate("/timeline")}>打开时间线 <ArrowRight size={15}/></button>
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
        <aside className="min-w-0 space-y-5">
          <ProfilePanel/>
          <details className="rounded-2xl border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-medium">栏目概览 · {scoped.length} 条记录 · {categories.size} 个分类</summary>
            <p className="mt-3 text-xs text-muted-foreground">本机自动保存 · 资料库共 {assets.length} 份素材</p>
            {scoped.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{scoped[scoped.length-1].date} 至 {scoped[0].date}</p>}
            {[...categories].map(([name,count]) => <div className="mt-3" key={name}><div className="mb-1 flex justify-between text-xs"><span>{name}</span>{count}</div><progress className="h-1.5 w-full" value={count} max={scoped.length}/></div>)}
          </details>
        </aside>
      </div>
    </div>
    <Dialog open={optionsOpen} onOpenChange={open => { if (!busy) setOptionsOpen(open); }}>
      <DialogContent className="home-surface max-h-[90dvh] overflow-y-auto rounded-2xl p-5">
        <DialogTitle className="pr-8">照片与素材</DialogTitle>
        <DialogDescription className="mt-1 break-words">{workspace?.name} / {collection?.name}</DialogDescription>
        <Button variant="secondary" disabled={busy} className="my-4 h-11 w-full rounded-xl" onClick={() => {
          setOptionsOpen(false);
          libraryPicker.current?.click();
        }}><ImagePlus size={18}/>仅将本机照片存入资料库</Button>
        <div className="space-y-3 border-t pt-4 text-sm">
          <h3 className="font-semibold">关联已有素材</h3>
          {!scoped.length ? <p>当前栏目还没有记录，请先写一条。</p> : !assets.length ?
            <p>资料库中还没有素材。</p> : <>
            <label className="block">当前栏目中的记录
              <select className="mt-1 block h-11 w-full rounded-xl border bg-card px-3" value={target}
                onChange={e => {setTarget(e.target.value); setAssetId(""); setLinkError("");}} disabled={busy}>
                <option value="">选择记录</option>
                {scoped.map(event => <option key={event.id} value={event.id}>{event.date} · {event.title}</option>)}
              </select>
            </label>
            <label className="block">资料库素材
              <select className="mt-1 block h-11 w-full rounded-xl border bg-card px-3" value={assetId}
                onChange={e => setAssetId(e.target.value)} disabled={!available.length || busy}>
                <option value="">{target && !available.length ? "素材均已关联" : "选择未关联的素材"}</option>
                {available.map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
              </select>
            </label>
            {linkError && <p role="alert" className="text-destructive">{linkError}</p>}
            <Button className="h-11 w-full rounded-xl" disabled={busy || !available.some(asset => asset.id === assetId) || !scoped.some(event => event.id === target)}
              onClick={() => void linkAsset()}>{busy ? "正在关联…" : "确认关联"}</Button>
          </>}
        </div>
      </DialogContent>
    </Dialog>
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
          <Button size="icon" className="h-11 w-11" variant="secondary" aria-label="上一张" disabled={moments.length<2} onClick={() => shift(-1)}><ChevronLeft size={19}/></Button>
          <Button onClick={() => openRecord(current.event.id)}>编辑记录</Button>
          <Button size="icon" className="h-11 w-11" variant="secondary" aria-label="下一张" disabled={moments.length<2} onClick={() => shift(1)}><ChevronRight size={19}/></Button>
        </div>
      </DialogContent>}
    </Dialog>
  </div>;
}
