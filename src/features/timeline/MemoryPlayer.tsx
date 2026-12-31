import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Content, Portal, Overlay } from "@radix-ui/react-dialog";
import { CalendarRange, GalleryHorizontalEnd, ListPlus, CalendarDays, Maximize, PanelBottomClose, PanelBottomOpen, Pause, Play, RotateCcw, Settings2, SkipBack, SkipForward, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { useAppStore } from "../../store";
import { formatMemoryPlaybackTime } from "../../lib/memoryPlayback";
import { useTodayKey } from "../../lib/useTodayKey";
import { memoryLayout } from "../../lib/presentationSchemes";
import type { MemoryLayout, ImportantEventRecord, PresentationRecord, TimelineEvent } from "../../types";
import { PlaybackSettings } from "./PlaybackSettings";
import { canChooseEvent, eventStatus, EventRangePicker, type EventRange } from "./EventRange";
import { PlaybackStage } from "./PlaybackStage";
import { atTime, defaults, frameAtDate, makeReel, readEntries, units, type Layout, type Media, type Unit } from "./playbackPlan";
import { clamp } from "./memoryProjection";
import "./memoryPlayer.css";
import { MemoryPicker } from "./MemoryPicker";
import "./recall.css";
import { playbackOriginal, recheckMemorySession, type SessionRequest } from "../../lib/memory/session";
import { mediaKeys, useSessionMedia } from "./sessionMedia";
import { continuePlayback, locateAnchor, photoEntries, type PlaybackAnchor } from "./playbackContinuity";
import { playerEntries, selectedReel, useMemoryLibrary, usePlaybackHistory, useCheckedEvents, type Picked } from "./sessionSource";

interface Props {
  events: TimelineEvent[];
  important: ImportantEventRecord[];
  scheme: PresentationRecord;
  scene?: MemoryLayout;
  close: () => void;
  initialPick?: Picked;
  rangeTitle?: string;
  startId?: string;
}
type Panel = "events" | "picker" | "date" | "settings" | "details" | "speed" | { media: Media };
const shortModes = { card: "单卡", center: "居中", bottom: "底轴", single: "单绳", wall: "多绳" };
const modes = { card: "单卡片", center: "居中轴", bottom: "底部轴", single: "单绳", wall: "多绳墙" };
const rates = [.5, 1, 1.5, 2, 4];

// A viewing preference for this run only. Never drive this timer from the frame clock.
function useViewingControls(playing: boolean, available: boolean) {
  const [mode, setMode] = useState<"auto" | "open" | "folded">("auto");
  useEffect(() => {
    if (!playing || !available) setMode("auto");
  }, [playing, available]);
  useEffect(() => {
    if (!playing || !available || mode !== "auto") return;
    const timer = window.setTimeout(() => setMode("folded"), 2600);
    return () => window.clearTimeout(timer);
  }, [playing, available, mode]);
  const folded = available && mode === "folded";
  return {
    folded,
    toggle: () => setMode(folded ? (playing ? "open" : "auto") : "folded"),
    reveal: () => setMode(playing ? "open" : "auto"),
  };
}

export function MemoryPlayer({ events, scheme, scene, close, startId, initialPick, rangeTitle }: Props) {
  const { content, image } = scheme.display!;
  const { events: all, assets, assetRefs, assetUrls, eventContentNodes, importantEvents, collections, activeCollectionId, activeWorkspaceId } = useAppStore();
  const today = useTodayKey();
  const [options, setOptions] = useState(defaults);
  const [layout, setLayout] = useState<Layout>(scene?.mode ?? "card");
  const rope = useMemo(() => layout === "single" || layout === "wall"
    ? memoryLayout(layout, scene && scene.mode !== "bottom" ? scene : undefined) : undefined, [layout, scene]);
  const categories = useMemo(() => new Map(all.map(e => ["event:" + e.id, e.category || "记录"])), [all]);
  const [organization,setUnit] = useState<Unit | "photo">("single");
  const unit = organization==="photo" ? "single" : organization;
  const anchor = useRef<PlaybackAnchor | null>(startId ? {entryId:startId} : null);
  const focusPending = useRef(!!startId);
  const largeVideo = useRef<HTMLVideoElement>(null);
  const [previewIds, requestPreview] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  // Mount the second modal after Radix has installed the outer focus layer.
  const openPickerOnMount = useRef(!initialPick && new URLSearchParams(window.location.search).get("pick")==="1");
  const [picked,setPicked] = useState<Picked | null>(initialPick ?? null);
  const pendingStart = useRef<"resume"|"new"|"preview"|null>(null);
  const space = collections.find(c=>c.id===activeCollectionId)?.workspaceId ?? activeWorkspaceId;
  const [range, setRange] = useState<EventRange>();
  const catalog = useCheckedEvents(all, today, panel==="events" || !!range, canChooseEvent);
  const availableEvents = catalog.rows;
  const through = range?.future ? "2100-12-31" : today;
  const library = useMemoryLibrary(space,content,panel === "picker" || !!picked,today);
  const history = usePlaybackHistory(options.all ? all : events, today, !picked || panel === "picker");
  const reminders = useMemo(() => options.globalImportant
    ? importantEvents.filter(e => e.startDate <= today) : [], [options.globalImportant,importantEvents,today]);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [cardFit, setCardFit] = useState<"contain" | "cover">();
  const [elapsed, setElapsed] = useState(0);
  const [failures, setBroken] = useState(new Set<string>());
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const clock = useRef(0);
  const inspectPoint = useRef<number | null>(null);
  const scrub = useRef(false);
  const fullscreen = useRef(false);
  const origin = initialPick?.request.sources[0];
  const sameLine = origin?.kind === "timeline" && picked?.request.sources.length === 1 &&
    picked.request.sources[0].kind === origin.kind && picked.request.sources[0].id === origin.id;
  const title = range ? "自选事件" : picked ? (sameLine && rangeTitle ? rangeTitle : "自选回忆") : options.all ? "全部已确认回忆" : rangeTitle ?? collections.find(c => c.id === activeCollectionId)?.name ?? scheme.name;

  const initial = useMemo<SessionRequest>(()=>initialPick?.request ?? ({
    space, asOfDay:today, placement:"card",
    showImages:content.showImages, showDescriptions:content.showDescription, showTitles:true,
    sources: [...history.map(e=>({kind:"event" as const,id:e.id})),
      ...reminders.map(e=>({kind:"important" as const,id:e.id}))],
  }),[initialPick,space,today,content.showImages,content.showDescription,history,reminders]);
  useLayoutEffect(() => {
    if (!picked || library === undefined || (library && picked.session.version === library.input.version)) return;
    const request = {...picked.request, asOfDay: picked.request.asOfDay < today ? picked.request.asOfDay : today,
      showImages:picked.request.showImages && content.showImages,
      showDescriptions:picked.request.showDescriptions && content.showDescription};
    const result = recheckMemorySession(picked.session,library?.input ?? null,request);
    setPicked({request,session:result.session});
    if (result.invalidated || !library) {
      setPlaying(false);
      setPanel(p=>p==="picker"?p:null);
      setNotice("内容已变更，已暂停播放。请重新核对所选记录。");
    }
  }, [library,content.showImages,content.showDescription,picked?.session.version,today]);
  const requested = useMemo(()=>content.showImages ? [
    ...(panel==="picker" ? previewIds : []),
    ...(picked?.session.entries.flatMap(e=>e.media.map(m=>m.id)) ?? [])
  ] : [],[picked,panel,previewIds,content.showImages]);
  const verifiedUrls = useSessionMedia(library,assets,assetUrls,requested);
  const revisionKeys = useMemo(()=>mediaKeys(picked ? library?.shelf.originals ?? [] : assets,
    picked ? verifiedUrls : assetUrls),[library,!!picked,assets,verifiedUrls,assetUrls]);
  const broken = useMemo(()=>{
    const blocked=new Set(failures);
    for (const [url,key] of revisionKeys) if (failures.has(key)) blocked.add(url);
    return blocked;
  },[failures,revisionKeys]);
  const statusById = useMemo(() => {
    const labels = new Map<string,string>();
    if (!range || range.space !== space) return labels;
    for (const e of availableEvents) if (range.ids.has("event:"+e.id) && e.date<=through)
      labels.set("event:"+e.id, eventStatus(e,today));
    for (const e of importantEvents) if (range.ids.has("important:"+e.id) && e.startDate<=through)
      labels.set("important:"+e.id, e.startDate>today?"未来计划":"重要事项");
    return labels;
  },[range,space,availableEvents,importantEvents,through,today]);
  const source = useMemo(() => {
    if (picked) {
      if (!library || picked.session.space !== space) return [];
      const validated = picked.session.version === library.input.version ? picked.session
        : recheckMemorySession(picked.session, library.input, {...picked.request,asOfDay:today}).session;
      return playerEntries(validated,verifiedUrls,broken);
    }
    const owners = new Map(eventContentNodes.map(n => [n.id,n.eventId]));
    const refs = assetRefs.filter(r => r.targetType === "contentNode"
      ? !!r.targetId && owners.get(r.targetId) === r.eventId
      : (!r.targetType || r.targetType === "event") && (!r.targetId || r.targetId === r.eventId));
    if (range && range.space !== space) return [];
    const selectedEvents = range ? availableEvents.filter(e=>statusById.has("event:"+e.id)) : history;
    const selectedImportant = range ? importantEvents.filter(e=>statusById.has("important:"+e.id)) : reminders;
    return readEntries(selectedEvents, selectedImportant, assets.filter(a => playbackOriginal(a,through)), refs,
      assetUrls, content.showImages, content.showDescription, broken);
  }, [picked,library,verifiedUrls,space,history,reminders,assets,eventContentNodes,assetRefs,assetUrls,
      content.showImages,content.showDescription,broken,today,range,availableEvents,importantEvents,through,statusById]);
  const reel = useMemo(() => {
    const perPhoto = organization === "photo";
    const eligible = perPhoto ? photoEntries(source.filter(e=>
      (picked || (e.date >= "2000-01-01" && e.date <= "2100-12-31" && Number.isFinite(Date.parse(e.date)))) &&
      (!e.date || e.date<=through) && (!options.from || e.date>=options.from) && (!options.to || e.date<=options.to))
      .map(e=>({...e,media:e.media.filter(m=>options.kinds.includes(m.kind))}))) : source;
    const rules = perPhoto ? {...options,visualOnly:true} : options;
    return picked ? selectedReel(eligible,layout,unit,rules,today) : makeReel(eligible,unit,rules,through);
  }, [source,organization,options,today,through,!!picked,layout==="card"]);
  const dated = useMemo(()=>({...reel,frames:reel.frames.filter(f=>f.entries[0].date)}),[reel]);
  const enlarged = panel && typeof panel==="object" ? panel.media : null;
  const currentMedia = enlarged && content.showImages ? source.flatMap(e=>e.media).find(m=>m.id===enlarged.id) : undefined;
  const canEnlarge = !!currentMedia;
  useLayoutEffect(()=>{
    if (enlarged && !canEnlarge) setPanel(null);
  },[enlarged,canEnlarge]);
  const previous = useRef(reel);
  const moment = atTime(reel, elapsed);
  const frame = moment?.frame;
  const frameStatus = useMemo(() => {
    if (!range || !frame) return "";
    const statuses = new Set<string>();
    const media = organization === "photo" ? new Set(frame.media.map(m=>m.id)) : null;
    for (const entry of media ? source : frame.entries) {
      if (media && !entry.media.some(m=>media.has(m.id))) continue;
      const status = statusById.get(entry.id);
      if (status) statuses.add(status);
    }
    return [...statuses].join(" / ");
  }, [range,frame,organization,source,statusById]);
  const seek = useCallback((ms: number) => {
    clock.current = clamp(ms, 0, reel.totalMs);
    setElapsed(clock.current);
    if (clock.current === reel.totalMs) setPlaying(false);
  }, [reel.totalMs]);

  // Rebuilding a queue (filters, calendar unit, missing media) keeps the current item when possible.
  useLayoutEffect(() => {
    const old = previous.current;
    if (focusPending.current && reel.frames.length) {
      focusPending.current=false;
      previous.current=reel;
      seek(locateAnchor(reel,anchor.current!));
      return;
    }
    if (old === reel) return;
    previous.current = reel;
    const action = pendingStart.current;
    pendingStart.current=null;
    if (!reel.frames.length) setPlaying(false);
    inspectPoint.current=null;
    const next = continuePlayback(old,clock.current,reel,anchor.current);
    anchor.current = action==="new" || action==="preview" ? null : next.anchor;
    seek(action==="new" || action==="preview" ? 0 : next.ms);
    if (action==="resume" && clock.current>=reel.totalMs) seek(0);
    if (action) setPlaying(action!=="preview" && !!reel.totalMs && !document.hidden);
  }, [reel, seek]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now(), id = 0;
    const tick = (now: number) => {
      seek(clock.current + Math.max(0, now - last)*speed);
      last = now;
      if (clock.current < reel.totalMs) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, reel.totalMs, seek]);
  useEffect(() => {
    const hide = () => { if (document.hidden) { largeVideo.current?.pause(); scrub.current = false; setPlaying(false); } };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      if (fullscreen.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(id);
  }, [notice]);
  const inspect = useCallback(() => {
    inspectPoint.current ??= clock.current;
    setPlaying(false);
  }, []);
  function open(value: Panel) {
    setPlaying(false); setPanel(value); setPage(0);
  }
  function applySelection(choice:Picked|null, preview=false) {
    setRange(undefined);
    const value=choice ?? initialPick ?? null;
    const reapply=!!picked && !!value && JSON.stringify(picked.request)===JSON.stringify(value.request);
    focusPending.current=false;
    const extra = value?.session.entries.some(e=>!e.date || e.date<"2000-01-01");
    if (extra) { setLayout("card"); setUnit("single"); setNotice("包含无法放上时间轴的影像，已使用单卡片播放"); }
    if(value?.request.mediaOnly) setUnit("photo");
    else if (picked?.request.mediaOnly || !value) setUnit("single");
    setOptions(prev=>({...defaults(),overrides:prev.overrides,groupSeconds:prev.groupSeconds,singleSeconds:prev.singleSeconds,
      reverse:prev.reverse,gap:prev.gap,perDay:prev.perDay,limit:prev.limit,weekStart:prev.weekStart}));
    pendingStart.current = !choice ? null : preview ? "preview" : reapply ? "resume" : "new";
    inspectPoint.current=null;
    setPanel(null); setPlaying(false); setPicked(value);
    if (!reapply) setBroken(new Set());
  }
  function start(ms: number) {
    if (!reel.totalMs) return;
    inspectPoint.current = null;
    seek(ms);
    setPlaying(true);
  }
  function toggle() {
    if (playing) setPlaying(false);
    else start(moment?.ended ? 0 : clock.current);
  }
  function next(direction: number) {
    if (!moment) return;
    inspectPoint.current = null;
    const index = Math.max(0, moment.frameIndex + direction);
    seek(reel.frames[index]?.startMs ?? reel.totalMs);
  }
  async function full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else { await document.documentElement.requestFullscreen(); fullscreen.current = true; }
    } catch { setNotice("当前浏览器不支持全屏"); }
  }
  const label = playing ? "暂停" : moment?.ended ? "重播" : elapsed ? "继续" : "播放";
  const backdrop = frame?.media.find(m => m.kind === "image");
  const showDate = content.showDate;
  const controls = useViewingControls(playing, !!moment && !panel);
  const controlsLabel = controls.folded ? "展开控制栏" : "收起控制栏";
  const fit = layout === "card" && cardFit ? cardFit : image.fit === "contain" ? "contain" : "cover";
  const fitAvailable = layout === "card" && !!frame?.media.length;

  return <Dialog open onOpenChange={on => { if (!on) close(); }}>
    <Portal><Overlay className="rp-overlay"/>
      <Content onOpenAutoFocus={()=>{
          if (openPickerOnMount.current) {
            openPickerOnMount.current=false;
            setPanel("picker");
          }
        }} className="rp-player" data-replay={layout} data-unit={organization} data-playing={playing}
        data-controls={controls.folded ? "folded" : "open"} data-card-fit={layout === "card" ? fit : undefined}
        onPointerDownCapture={e => {
          // Don't let a pending auto-fold move a select or button out from under the finger.
          if (playing && !controls.folded && (e.target as Element).closest("header,footer")) controls.reveal();
        }}
        onClick={e => {
          if (controls.folded && (e.target as Element).matches("[data-replay-stage]")) controls.reveal();
        }}
        onKeyDown={e => {
          if (panel || e.ctrlKey || e.altKey || e.metaKey) return;
          if (e.key === "Tab") controls.reveal();
          if ((e.target as Element).matches("input,select,video")) return;
          if (e.key.toLowerCase() === "h" && moment && !e.repeat) controls.toggle();
          if (e.key === " " && (e.target as Element).closest("[data-replay-controls],[data-replay-fit]")) return;
          if (e.key === " ") { e.preventDefault(); toggle(); }
          if (e.key === "ArrowLeft") next(-1);
          if (e.key === "ArrowRight") next(1);
          if (e.key.toLowerCase() === "f") void full();
        }}>
        {backdrop && <img alt="" className="rp-ambient" src={backdrop.url}/>}
        <header>
          <DialogTitle><span>自动回忆</span> {title}</DialogTitle>
          <DialogDescription className="sr-only">空格播放或暂停，左右键切换，F 全屏，H 收起或展开控制栏。拖动时间轴后可以继续播放。</DialogDescription>
          <nav aria-label="回忆形式">
            {(Object.keys(modes) as Layout[]).map(m => <button key={m} data-replay-mode={m} aria-pressed={layout === m}
              aria-label={modes[m]} onClick={() => setLayout(m)}><span className="max-sm:hidden">{modes[m]}</span><span className="sm:hidden">{shortModes[m]}</span></button>)}
            <select aria-label="播放单位" data-replay-unit value={organization} onChange={e => setUnit(e.target.value as Unit | "photo")}>
              {content.showImages && <option value="photo">单张影像</option>}
              {Object.entries(units).map(([id,text]) => <option key={id} value={id}>{text}</option>)}
            </select>
          </nav>
          <div><button className="mp-open" data-replay-events onClick={()=>open("events")}><CalendarRange/>事件范围</button>
            <button className="mp-open" data-replay-pick onClick={()=>open("picker")}><ListPlus/>选内容{picked ? " · "+source.length : ""}</button>
            <button title="全屏 (F)" aria-label="全屏" onClick={full}><Maximize/></button>
            <button data-replay-close title="退出播放" onClick={close} aria-label="退出播放"><X/><span>退出</span></button></div>
        </header>
        {frameStatus && <div data-range-status className="shrink-0 px-3 text-center text-xs text-white/85">{frameStatus}</div>}
        {moment && frame ? <PlaybackStage key={organization} rope={rope} categories={categories} scheme={scheme}
          reel={reel} moment={moment} layout={layout} playing={playing}
          speed={speed} elapsed={elapsed} showDate={showDate} fit={fit}
          inspect={inspect} restore={() => { if (inspectPoint.current !== null) seek(inspectPoint.current); inspectPoint.current = null; }}
          next={next} seek={seek} details={() => open("details")} enlarge={media => open({ media })}
          failed={url => {
            setNotice("影像无法读取，已跳过");
            const key=revisionKeys.get(url) ?? url;
            setBroken(prev => prev.has(key) ? prev : new Set([...prev, key]));
          }}/>
          : <div className="rp-empty"><GalleryHorizontalEnd aria-hidden/><h2>没有可播放的回忆</h2>
            <p>{picked && library===null ? "资料库暂不可用，请重新选择。" : reel.excluded>0 && picked
              ? "当前布局无法放置这些日期。请切换到单卡片逐事件或单张影像。"
              : organization==="photo" ? "本次范围没有可用影像，可改为逐事件。" : "可以从事件范围中加入普通、未设置和待确认的事件，或从「选内容」挑选照片。"}</p>
            <button onClick={() => open("events")}>选择全部或部分事件</button>
            <button onClick={() => open(picked ? "picker":"settings")}>调整范围</button></div>}
        {picked && !notice && reel.excluded>0 && <div className="mp-omitted" role="status">当前布局跳过 {reel.excluded} 条，可切换到单卡片逐事件查看</div>}
        {notice && <div role="status" className="rp-toast">{notice}</div>}
        <footer>
          <div className="rp-scrub">
            <span>{moment ? moment.frameIndex+1 : 0} / {reel.frames.length}</span>
            <input type="range" data-replay-progress aria-label="回忆进度" min={0} max={reel.totalMs} step={1}
              style={{backgroundSize: (reel.totalMs ? elapsed / reel.totalMs * 100 : 0) + "% 3px"}}
              value={Math.round(elapsed)} disabled={!moment} onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scrub.current = playing; setPlaying(false);
              }} onChange={e => { inspectPoint.current = null; seek(+e.target.value); }}
              onPointerUp={() => { if (scrub.current && clock.current < reel.totalMs) setPlaying(true); scrub.current = false; }}
              onPointerCancel={() => { scrub.current = false; }}/>
            <span>{formatMemoryPlaybackTime(elapsed)} / {formatMemoryPlaybackTime(reel.totalMs)}</span>
          </div>
          <div className="rp-controls">
            <div className="rp-jump"><button aria-label="重新开始" title="重新开始" onClick={() => start(0)} disabled={!moment}><RotateCcw/><span>重新开始</span></button>
              <button aria-label="按日期播放" data-replay-jump onClick={() => open("date")} disabled={!dated.frames.length}><CalendarDays/><span>定位</span></button></div>
            <div className="rp-transport">
              {controls.folded && fitAvailable && <button data-replay-fit title={fit === "cover" ? "完整显示影像" : "铺满画面"}
                onClick={() => setCardFit(fit === "cover" ? "contain" : "cover")}>{fit === "cover" ? "看全" : "铺满"}</button>}
              <button aria-label="上一幕" data-replay-prev onClick={() => next(-1)} disabled={!elapsed}><SkipBack/></button>
              <button data-replay-play aria-label={label} disabled={!moment} onClick={toggle}>{playing ? <Pause/> : <Play/>}{label}</button>
              <button aria-label="下一幕" data-replay-next onClick={() => next(1)} disabled={!moment || moment.ended}><SkipForward/></button></div>
            <div className="rp-options"><select aria-label="播放速度" data-replay-speed value={speed} onChange={e => {
              if (e.target.value === "custom") open("speed");
              else setSpeed(+e.target.value);
            }}>
              {Array.from(new Set([...rates,speed])).sort((a,b) => a-b).map(s => <option key={s} value={s}>{s}×</option>)}
              <option value="custom">自定</option>
            </select>
            <button aria-label="播放设置" title="播放速度、内容和时长" data-replay-settings onClick={() => open("settings")}><Settings2/><span>设置</span><small className="rp-speed-label">{speed}×</small></button>
            {moment && <button data-replay-controls aria-expanded={!controls.folded} aria-label={controlsLabel}
              title={controlsLabel + " (H)"} onClick={controls.toggle}>
              {controls.folded ? <PanelBottomOpen/> : <PanelBottomClose/>}
            </button>}</div>
          </div>
        </footer>
        <Dialog open={!!panel} onOpenChange={v => { if (!v) setPanel(null); }}>
          {panel && <DialogContent className={panel === "picker" ? "mp-shell" : "rp-panel max-h-[88dvh] overflow-y-auto p-5" + (typeof panel === "object" ? " w-[94vw] max-w-6xl" : "")}
            onKeyDown={e => e.stopPropagation()}>
            {panel === "events" && !catalog.ready && <><DialogTitle>事件范围</DialogTitle><DialogDescription>
              {catalog.failed?"无法核对事件，请关闭后重试。":"正在核对事件…"}
            </DialogDescription></>}
            {panel === "events" && catalog.ready && <EventRangePicker events={availableEvents} important={importantEvents}
              collections={collections} space={space} today={today} current={range} apply={choice=>{
                applySelection(null);
                if (choice) {
                  setPicked(null);
                  setRange(choice);
                  setUnit(organization === "photo" ? "single" : organization);
                  setNotice("");
                  pendingStart.current = "new";
                }
              }}/>}
            {panel === "picker" && (library
              ? <MemoryPicker chooseEvents={()=>open("events")} requestPreview={requestPreview} library={library} urls={verifiedUrls} initial={initial} picked={picked?.request.space === space ? picked : undefined}
                  apply={applySelection} cancel={()=>setPanel(null)}/>
              : <div className="p-6"><DialogTitle>选择回忆</DialogTitle><DialogDescription>
                  {library === null ? "未能读取资料库，请关闭后重试。" : "正在读取资料库…"}
                </DialogDescription></div>)}
            {panel === "settings" && <PlaybackSettings speed={speed} rates={rates} custom={!!picked || !!range} eventRange={!!range} value={options} today={through}
              years={Array.from(new Set(source.map(e => e.date?.slice(0,4))
                .filter(y => /^\d{4}$/.test(y) && y <= through.slice(0,4)))).sort().reverse()}
              event={unit === "single" ? frame?.entries[0] : undefined} apply={(settings, rate) => { setPanel(null); setSpeed(rate); setOptions(settings); }}/>}
            {panel === "speed" && <form onSubmit={e => {
              e.preventDefault(); setSpeed(Number(new FormData(e.currentTarget).get("rate"))); setPanel(null);
            }}>
              <DialogTitle>自定义倍速</DialogTitle><DialogDescription>可设置 0.25 至 8 倍速</DialogDescription>
              <input aria-label="倍速" type="number" name="rate" min=".25" max="8" step=".05" required defaultValue={speed}/>
              <Button type="submit">应用</Button>
            </form>}
            {panel === "date" && <form onSubmit={e => {
              e.preventDefault();
              const date = String(new FormData(e.currentTarget).get("date"));
              const target = frameAtDate(dated, date);
              if (target) {
                if (target.start > date || target.end < date) setNotice("该日没有记录，已定位至 " + target.start);
                setPanel(null); start(target.startMs);
              }
            }}>
              <DialogTitle>从指定日期播放</DialogTitle><DialogDescription>时间段将从该日期所在的一组开始，空白日按播放方向查找。</DialogDescription>
              <input aria-label="起始日期" type="date" name="date" required min={picked?"0001-01-01":"2000-01-01"} max={through}
                defaultValue={frame?.entries[0].date}/>
              <Button type="submit">开始播放</Button>
            </form>}
            {panel === "details" && <>
              <DialogTitle>本幕记录</DialogTitle><DialogDescription>共 {frame?.entries.length ?? 0} 件事</DialogDescription>
              {frame?.entries.slice(page*20, page*20+20).map(e => <article key={e.id}>
                {showDate && <small>{e.date}</small>}
                    <h3>{statusById.has(e.id) && <small>【{statusById.get(e.id)}】 </small>}{e.title}</h3><p>{e.text}</p>
                <div>{e.media.map(m => <button key={m.id} onClick={() => open({ media: m })}>
                  {m.kind === "image" ? <img loading="lazy" src={m.url} alt={m.title}/> : "视频 · " + m.title}
                </button>)}</div>
              </article>)}
              {frame && frame.entries.length > 20 && <div className="flex justify-between">
                <Button disabled={!page} onClick={() => setPage(page-1)}>上一页</Button>
                <Button disabled={(page+1)*20 >= frame.entries.length} onClick={() => setPage(page+1)}>下一页</Button>
              </div>}
            </>}
            {typeof panel === "object" && canEnlarge && <>
              <DialogTitle>{currentMedia!.title || "回忆"}</DialogTitle>
              <DialogDescription>{currentMedia!.kind === "image" ? "原图" : "视频"}</DialogDescription>
              {currentMedia!.kind === "image" ? <img className="max-h-[70dvh] w-full object-contain" src={currentMedia!.url} alt={currentMedia!.title}/>
                : <video ref={largeVideo} className="max-h-[70dvh] w-full" src={currentMedia!.url} playsInline controls/>}
            </>}
          </DialogContent>}
        </Dialog>
      </Content>
    </Portal>
  </Dialog>;
}
