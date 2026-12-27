import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Content, Portal, Overlay } from "@radix-ui/react-dialog";
import { CalendarDays, Maximize, Pause, Play, RotateCcw, Settings2, SkipBack, SkipForward, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { useAppStore } from "../../store";
import { formatMemoryPlaybackTime } from "../../lib/memoryPlayback";
import { localDateValue } from "../../lib/localDate";
import { memoryLayout } from "../../lib/presentationSchemes";
import type { MemoryLayout, ImportantEventRecord, PresentationRecord, TimelineEvent } from "../../types";
import { PlaybackSettings } from "./PlaybackSettings";
import { PlaybackStage } from "./PlaybackStage";
import { atTime, defaults, frameAtDate, makeReel, readEntries, units, type Layout, type Media, type Unit } from "./playbackPlan";
import { clamp } from "./memoryProjection";
import "./memoryPlayer.css";

interface Props {
  events: TimelineEvent[];
  important: ImportantEventRecord[];
  scheme: PresentationRecord;
  scene?: MemoryLayout;
  close: () => void;
}
type Panel = "date" | "settings" | "details" | "speed" | { media: Media };
const modes = { card: "单卡片", center: "居中轴", bottom: "底部轴", single: "单绳", wall: "多绳墙" };
const rates = [.5, 1, 1.5, 2, 4];

export function MemoryPlayer({ events, important, scheme, scene, close }: Props) {
  const { content, image } = scheme.display!;
  const { events: all, assets, assetRefs, assetUrls, importantEvents, collections, activeCollectionId } = useAppStore();
  const [today] = useState(() => localDateValue());
  const [options, setOptions] = useState(defaults);
  const [layout, setLayout] = useState<Layout>(scene?.mode ?? "card");
  const rope = useMemo(() => layout === "single" || layout === "wall"
    ? memoryLayout(layout, scene && scene.mode !== "bottom" ? scene : undefined) : undefined, [layout, scene]);
  const categories = useMemo(() => new Map(all.map(e => ["event:" + e.id, e.category || "记录"])), [all]);
  const [unit, setUnit] = useState<Unit>("single");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [broken, setBroken] = useState(new Set<string>());
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const clock = useRef(0);
  const inspectPoint = useRef<number | null>(null);
  const scrub = useRef(false);
  const fullscreen = useRef(false);
  const title = options.all ? "全部人生记录" : collections.find(c => c.id === activeCollectionId)?.name ?? scheme.name;

  const source = useMemo(() => readEntries(options.all ? all : events, options.globalImportant ? importantEvents : important,
    assets, assetRefs, assetUrls, content.showImages, content.showDescription, broken),
    [options.all, options.globalImportant, all, events, importantEvents, important, assets, assetRefs, assetUrls,
      content.showImages, content.showDescription, broken]);
  const reel = useMemo(() => makeReel(source, unit, options, today), [source, unit, options, today]);
  const previous = useRef(reel);
  const moment = atTime(reel, elapsed);
  const frame = moment?.frame;
  const seek = useCallback((ms: number) => {
    clock.current = clamp(ms, 0, reel.totalMs);
    setElapsed(clock.current);
    if (clock.current === reel.totalMs) setPlaying(false);
  }, [reel.totalMs]);

  // Rebuilding a queue (filters, calendar unit, missing media) keeps the current item when possible.
  useLayoutEffect(() => {
    const old = previous.current;
    if (old === reel) return;
    previous.current = reel;
    const before = atTime(old, clock.current);
    const id = before?.frame.entries[0].id;
    const current = reel.frames.find(f => f.entries.some(e => e.id === id));
    inspectPoint.current = null;
    if (!before || old.reverse !== reel.reverse) seek(0);
    else if (current) seek(current.startMs + (old.unit === reel.unit ? before.frameProgress * (current.endMs - current.startMs) : 0));
    else seek(frameAtDate(reel, before.frame.start)?.startMs ?? 0);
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
    const hide = () => { if (document.hidden) { scrub.current = false; setPlaying(false); } };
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

  return <Dialog open onOpenChange={on => { if (!on) close(); }}>
    <Portal><Overlay className="rp-overlay"/>
      <Content className="rp-player" data-replay={layout} data-unit={unit} data-playing={playing}
        onKeyDown={e => {
          if (panel || e.ctrlKey || e.altKey || e.metaKey || (e.target as Element).matches("input,select,video")) return;
          if (e.key === " ") { e.preventDefault(); toggle(); }
          if (e.key === "ArrowLeft") next(-1);
          if (e.key === "ArrowRight") next(1);
          if (e.key.toLowerCase() === "f") void full();
        }}>
        {backdrop && <img alt="" className="rp-ambient" src={backdrop.url}/>}
        <header>
          <DialogTitle><span>自动回忆</span> {title}</DialogTitle>
          <DialogDescription className="sr-only">空格播放或暂停，左右键切换，F 全屏。拖动时间轴后可以继续播放。</DialogDescription>
          <nav aria-label="回忆形式">
            {(Object.keys(modes) as Layout[]).map(m => <button key={m} data-replay-mode={m} aria-pressed={layout === m}
              onClick={() => setLayout(m)}>{modes[m]}</button>)}
            <select aria-label="播放单位" data-replay-unit value={unit} onChange={e => setUnit(e.target.value as Unit)}>
              {Object.entries(units).map(([id,text]) => <option key={id} value={id}>{text}</option>)}
            </select>
          </nav>
          <div><button title="全屏 (F)" aria-label="全屏" onClick={full}><Maximize/></button>
            <button data-replay-close onClick={close} aria-label="退出播放"><X/>退出</button></div>
        </header>
        {moment && frame ? <PlaybackStage key={unit} rope={rope} categories={categories} scheme={scheme}
          reel={reel} moment={moment} layout={layout} playing={playing}
          speed={speed} elapsed={elapsed} showDate={showDate} fit={image.fit === "contain" ? "contain" : "cover"}
          inspect={inspect} restore={() => { if (inspectPoint.current !== null) seek(inspectPoint.current); inspectPoint.current = null; }}
          next={next} seek={seek} details={() => open("details")} enlarge={media => open({ media })}
          failed={url => {
            setNotice("影像无法读取，已跳过");
            setBroken(prev => prev.has(url) ? prev : new Set([...prev, url]));
          }}/>
          : <div className="rp-empty"><h2>没有可播放的回忆</h2>
            <p>请调整日期或内容筛选。未来记录和未定日期的素材不会进入回忆。</p>
            <button onClick={() => open("settings")}>调整范围</button></div>}
        {notice && <div role="status" className="rp-toast">{notice}</div>}
        <footer>
          <div className="rp-scrub">
            <span>{moment ? moment.frameIndex+1 : 0} / {reel.frames.length}</span>
            <input type="range" data-replay-progress aria-label="回忆进度" min={0} max={reel.totalMs} step={1}
              value={Math.round(elapsed)} disabled={!moment} onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scrub.current = playing; setPlaying(false);
              }} onChange={e => { inspectPoint.current = null; seek(+e.target.value); }}
              onPointerUp={() => { if (scrub.current && clock.current < reel.totalMs) setPlaying(true); scrub.current = false; }}
              onPointerCancel={() => { scrub.current = false; }}/>
            <span>{formatMemoryPlaybackTime(elapsed)} / {formatMemoryPlaybackTime(reel.totalMs)}</span>
          </div>
          <div className="rp-controls">
            <div><button aria-label="重新开始" title="重新开始" onClick={() => start(0)} disabled={!moment}><RotateCcw/><span>重新开始</span></button>
              <button aria-label="按日期播放" data-replay-jump onClick={() => open("date")} disabled={!moment}><CalendarDays/><span>定位</span></button></div>
            <div><button aria-label="上一幕" data-replay-prev onClick={() => next(-1)} disabled={!elapsed}><SkipBack/></button>
              <button data-replay-play disabled={!moment} onClick={toggle}>{playing ? <Pause/> : <Play/>}{label}</button>
              <button aria-label="下一幕" data-replay-next onClick={() => next(1)} disabled={!moment || moment.ended}><SkipForward/></button></div>
            <div><select aria-label="播放速度" data-replay-speed value={speed} onChange={e => {
              if (e.target.value === "custom") open("speed");
              else setSpeed(+e.target.value);
            }}>
              {Array.from(new Set([...rates,speed])).sort((a,b) => a-b).map(s => <option key={s} value={s}>{s}×</option>)}
              <option value="custom">自定</option>
            </select>
            <button aria-label="播放设置" data-replay-settings onClick={() => open("settings")}><Settings2/><span>设置</span></button></div>
          </div>
        </footer>
        <Dialog open={!!panel} onOpenChange={v => { if (!v) setPanel(null); }}>
          {panel && <DialogContent className={"rp-panel max-h-[88dvh] overflow-y-auto p-5" + (typeof panel === "object" ? " w-[94vw] max-w-6xl" : "")}
            onKeyDown={e => e.stopPropagation()}>
            {panel === "settings" && <PlaybackSettings value={options} today={today}
              years={Array.from(new Set(all.map(e => e.date?.slice(0,4)).concat(importantEvents.map(e => e.startDate?.slice(0,4)))
                .filter(y => /^\d{4}$/.test(y) && y <= today.slice(0,4)))).sort().reverse()}
              event={unit === "single" ? frame?.entries[0] : undefined} apply={settings => { setPanel(null); setOptions(settings); }}/>}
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
              const target = frameAtDate(reel, date);
              if (target) {
                if (target.start > date || target.end < date) setNotice("该日没有记录，已定位至 " + target.start);
                setPanel(null); start(target.startMs);
              }
            }}>
              <DialogTitle>从指定日期播放</DialogTitle><DialogDescription>时间段将从该日期所在的一组开始，空白日按播放方向查找。</DialogDescription>
              <input aria-label="起始日期" type="date" name="date" required min="2000-01-01" max={today}
                defaultValue={frame?.entries[0].date}/>
              <Button type="submit">开始播放</Button>
            </form>}
            {panel === "details" && <>
              <DialogTitle>本幕记录</DialogTitle><DialogDescription>共 {frame?.entries.length ?? 0} 件事</DialogDescription>
              {frame?.entries.slice(page*20, page*20+20).map(e => <article key={e.id}>
                {showDate && <small>{e.date}</small>}
                <h3>{e.title}</h3><p>{e.text}</p>
                <div>{e.media.map(m => <button key={m.id} onClick={() => open({ media: m })}>
                  {m.kind === "image" ? <img loading="lazy" src={m.url} alt={m.title}/> : "视频 · " + m.title}
                </button>)}</div>
              </article>)}
              {frame && frame.entries.length > 20 && <div className="flex justify-between">
                <Button disabled={!page} onClick={() => setPage(page-1)}>上一页</Button>
                <Button disabled={(page+1)*20 >= frame.entries.length} onClick={() => setPage(page+1)}>下一页</Button>
              </div>}
            </>}
            {typeof panel === "object" && <>
              <DialogTitle>{panel.media.title || "回忆"}</DialogTitle>
              <DialogDescription>{panel.media.kind === "image" ? "原图" : "视频"}</DialogDescription>
              {panel.media.kind === "image" ? <img className="max-h-[70dvh] w-full object-contain" src={panel.media.url} alt={panel.media.title}/>
                : <video className="max-h-[70dvh] w-full" src={panel.media.url} playsInline controls/>}
            </>}
          </DialogContent>}
        </Dialog>
      </Content>
    </Portal>
  </Dialog>;
}
