import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Minus, Plus, Scan, Star, VolumeX } from "lucide-react";
import "./playbackPaging.css";
import type { MemoryLayout, PresentationRecord } from "../../types";
import { RopePlayback } from "./RopePlayback";
import { buildAdaptiveScale } from "./adaptiveScale";
import { axisXToDate } from "./coords";
import { clamp, dayWidth, inverse, project, type Lens } from "./memoryProjection";
import { kinds, timeAtX, type Frame, type Layout, type Media, type Moment, type Reel } from "./playbackPlan";

type Props = {
  reel: Reel; moment: Moment; layout: Layout; playing: boolean; speed: number;
  showDate: boolean; fit: "contain" | "cover"; elapsed: number;
  inspect: () => void; seek: (time: number) => void; restore: () => void;
  next: (direction: number) => void; details: () => void; enlarge: (m: Media) => void;
  failed: (url: string) => void;
};

export function VideoClip({ media, playing, speed, time, failed }: {
  media: Media; playing: boolean; speed: number; time: number; failed: (url: string) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const v = ref.current!;
    v.playbackRate = speed;
    if (playing && ready) void v.play().catch(() => { /* The viewer can open native controls. */ });
    else v.pause();
  }, [playing, ready, speed]);
  useEffect(() => {
    const v = ref.current!;
    if (!ready || !(v.duration > 0)) return;
    const target = (time / 1000) % v.duration;
    if (!v.seeking && Math.abs(v.currentTime - target) > (playing ? .3 : .035)) v.currentTime = target;
  }, [time, playing, ready]);
  return <><video ref={ref} muted loop playsInline src={media.url} onError={() => failed(media.url)}
    onLoadedMetadata={() => setReady(true)}/><VolumeX className="rp-muted" size={18}/></>;
}

function Rail({ reel, moment, lens, width, y }: {
  reel: Reel; moment: Moment; lens: Lens; width: number; y: number;
}) {
  const { frame, frameIndex, center } = moment;
  const x = (u: number) => project(u, lens, width);
  const left = inverse(0, lens, width), right = inverse(width, lens, width);
  const scale = buildAdaptiveScale(lens.zoom, left, right);
  const range = reel.unit !== "single";
  const from = x(frame.fromX), to = x(frame.toX);
  // Only neighbouring units are needed. Stacked, same-day items share their exact pin.
  const nearby = reel.frames.slice(Math.max(frameIndex - 6, 0), frameIndex + 7);
  let edge = -50;
  const labels = scale.labels.filter(l => {
    const px = x(l.x);
    if (l.key === "context-month" || l.text.includes(":") || l.opacity < .3 || px < 0 || px > width || px - edge < 58) return false;
    edge = px;
    return true;
  });
  const next = reel.frames[frameIndex+1];
  const anchor = range ? clamp(width / 2, Math.min(from, to), Math.max(from, to)) : from;
  return <div className="rp-rail" data-replay-axis style={{ top: y }}>
    <svg width={width} height="48" aria-hidden>
      <line x2={width} stroke="currentColor" opacity=".52"/>
      {scale.ticks.map(t => <line key={t.key} x1={x(t.x)} x2={x(t.x)} y2={t.length} stroke="currentColor" opacity={t.opacity}/>)}
      {labels.map(l => <text key={l.key} x={x(l.x)} y={26} textAnchor="middle" fill="currentColor">{l.text}</text>)}
      {range && <line data-period-band x1={from} x2={to} stroke="var(--rp-accent)" strokeWidth="5" strokeLinecap="round"/>}
      {nearby.map(f => <circle key={f.startMs} cx={x(f.fromX)} r={4} fill="currentColor"/>)}
      <line data-replay-link x1={anchor} x2={anchor} y1={-39} strokeDasharray="3 4" stroke="var(--rp-accent)"/>
      {!range && next && moment.travel > 0 && <line x1={x(next.fromX)} x2={x(next.fromX)} y1={-39} strokeDasharray="3 4" stroke="var(--rp-accent)" opacity={moment.travel}/>}
      <circle data-replay-anchor cx={anchor} r={6} fill="var(--rp-accent)" stroke="#173332" strokeWidth="2"/>
      <path d={"M"+(width/2-5)+" -11h10l-5 7Z"} fill="white"/>
    </svg>
    <time>{axisXToDate(center).replace(/-/g, " · ")}</time>
    {nearby.map(f => {
      const px = x(f.fromX);
      if (px < -50 || px > width + 50 || Math.abs(px - width/2) < Math.min(width*.42, 420) || f === frame) return null;
      const prior = nearby[nearby.indexOf(f)-1];
      if (prior && Math.abs(x(prior.fromX)-px) < 114) return null;
      return <div className="rp-neighbor" key={f.startMs} style={{ left: px }}>
        {!range && f.media[0]?.kind === "image" && <img alt="" src={f.media[0].url}/>}
        {range ? f.entries.length + " 件事" : f.entries[0].title}
      </div>;
    })}
  </div>;
}

function dateLabel(frame: Frame) {
  return frame.start === frame.end ? frame.start : frame.start + " — " + frame.end;
}

export function PlaybackStage(props: Props & {
  rope?: MemoryLayout; scheme: PresentationRecord; categories: ReadonlyMap<string, string>;
}) {
  const { rope, reel, moment, scheme, categories, inspect, seek, restore } = props;
  if (rope) return <RopePlayback key={rope.mode} config={rope} reel={reel} moment={moment} scheme={scheme}
    categories={categories} inspect={inspect} seek={seek} restore={restore}>
    <Slide props={props} frame={moment.frame} shift={0} opacity={1}/>
  </RopePlayback>;
  return <AxisStage {...props}/>;
}

function AxisStage(props: Props) {
  const { reel, moment, layout, elapsed, seek, inspect } = props;
  const { frame, center, travel } = moment;
  const stage = useRef<HTMLDivElement>(null);
  const [{ width, height }, resize] = useState({ width: 1, height: 1 });
  const [factor, setFactor] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>()).current;
  const gesture = useRef({ x: 0, y: 0, center, factor, distance: 0, moved: false });
  useLayoutEffect(() => {
    const node = stage.current!;
    // A rope-to-axis switch mounts a fresh stage before the first observer callback.
    const measure = () => {
      const width = node.clientWidth, height = node.clientHeight;
      resize(prev => prev.width === width && prev.height === height ? prev : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const axis = layout !== "card";
  const grouped = reel.unit !== "single";
  const days = { single: 5, day: 3, week: 7, month: 31, quarter: 92, year: 366 }[reel.unit];
  const base = width * .58 / (days * dayWidth);
  const lens = { center, zoom: base * factor };
  const axisY = layout === "center" ? height * .55 : height - 38;
  const shift = axis && !grouped ? project(frame.fromX, lens, width) - width/2 : 0;
  const zoom = (value: number) => { inspect(); setFactor(clamp(value, .25, 8)); };
  useEffect(() => {
    const element = stage.current!;
    if (!axis) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      inspect();
      setFactor(prev => clamp(prev * Math.exp(-clamp(e.deltaY, -250, 250)*.002), .25, 8));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [axis, inspect]);
  function point(e: PointerEvent) {
    const rect = stage.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) gesture.current.moved = false;
    if ((e.target as HTMLElement).closest("[data-stationary]")) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
    const [a,b] = pointers.values();
    gesture.current = { x: b ? (a.x+b.x)/2 : a.x, y: a.y, center, factor,
      distance: b ? Math.max(1, Math.hypot(a.x-b.x, a.y-b.y)) : 0, moved: !!b };
    if (b && axis) inspect();
  }
  function move(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, point(e));
    const [a,b] = pointers.values(), g = gesture.current;
    if (!b && Math.hypot(a.x-g.x, a.y-g.y)<7 && !g.moved) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.moved = true;
    if (!axis) return;
    inspect();
    const newFactor = b ? clamp(g.factor*Math.hypot(a.x-b.x, a.y-b.y)/g.distance,.25,8) : g.factor;
    const anchor = inverse(g.x, { center: g.center, zoom: base*g.factor }, width);
    const newCenter = anchor - ((b ? (a.x+b.x)/2 : a.x)-width/2)/(base*newFactor);
    if (b) setFactor(newFactor);
    seek(timeAtX(reel, newCenter, elapsed));
  }
  function up(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    const p = point(e), g = gesture.current;
    if (!axis && pointers.size === 1 && Math.abs(p.x-g.x) > Math.max(44, Math.abs(p.y-g.y))) props.next(p.x < g.x ? 1 : -1);
    pointers.clear();
  }
  const upcoming = reel.frames[moment.frameIndex + 1];
  const incoming = axis && !grouped && upcoming ? project(upcoming.fromX, lens, width) - width/2 : 0;
  // Crossfade only while the clock actually travels. Never assign a new date to a card.
  const blend = travel ? clamp((travel-.24)/.76, 0, 1) : 0;
  const inGap = axis && frame.gapDays > 0 && travel > .1 && travel < .9;
  const style = { "--axis-y": axisY+"px" } as CSSProperties;

  return <div ref={stage} className="rp-stage" style={style} data-layout={layout} data-replay-stage
    onPointerDown={down} onPointerMove={move} onPointerUp={up}
    onPointerCancel={() => pointers.clear()}
    onClickCapture={e => { if (gesture.current.moved && e.detail) { e.preventDefault(); e.stopPropagation(); } }}>
    {axis && width > 1 && <Rail reel={reel} moment={moment} width={width} lens={lens} y={axisY}/>}
    <Slide key={frame.startMs} props={props} frame={frame} shift={shift} opacity={1-blend}/>
    {upcoming && blend > 0 && Math.abs(incoming) < width &&
      <Slide key={upcoming.startMs} props={props} frame={upcoming} shift={incoming} opacity={blend} preview/>}
    {inGap && <div className="rp-gap">跨过 {frame.gapDays} 天</div>}
    {axis && <div className="rp-zoom" data-stationary>
      <button aria-label="缩小" onClick={() => zoom(factor/1.4)}><Minus/></button>
      <button title="回到播放点" aria-label="回到播放点" onClick={() => { setFactor(1); props.restore(); }}><Scan/></button>
      <button aria-label="放大" onClick={() => zoom(factor*1.4)}><Plus/></button>
    </div>}
  </div>;
}

function Slide({ props, frame, shift, opacity, preview = false }: {
  props: Props; frame: Frame; shift: number; opacity: number; preview?: boolean;
}) {
  const { reel } = props;
  const grouped = reel.unit !== "single";
  const hold = preview ? 0 : props.moment.hold;
  const offsetMs = preview ? 0 : props.moment.offsetMs;
  const count = frame.media.length;
  const index = count ? Math.min(count-1, Math.floor(hold*count)) : 0;
  function turnPage(direction: -1 | 1) {
    props.inspect();
    const page = (index + direction + count) % count;
    // Stay just inside the chosen page despite floating-point division.
    props.seek(frame.startMs + page * frame.holdMs / count + .001);
  }
  const visible = Array.from({ length: Math.min(count, grouped ? 3 : 1) }, (_,i) => frame.media[(index+i)%count]);
  const lead = frame.entries[0];
  const summary = useMemo(() => frame.entries.slice(0,3).map(e =>
    (e.kind === "important" ? "★ " : "") + (e.title || "未命名记录")).join("　/　"), [frame]);
  const title = grouped ? ({ day: "这一天", week: "这一周", month: "这个月", quarter: "这一季", year: "这一年", single: "" })[reel.unit] + " · " + frame.entries.length + " 件事" : lead.title;
  return <div className="rp-frame" aria-hidden={preview || undefined} style={{opacity, "--shift": shift+"px"} as CSSProperties}
    data-entries={preview ? undefined : frame.entries.length} data-media={preview ? undefined : count} data-replay-date={preview ? undefined : frame.start}>
      <div className="rp-gallery" data-tiles={visible.length}>
        {visible.map((m,i) => <button type="button" disabled={preview} className="rp-tile" key={m.id} aria-label={"放大查看 " + m.title} onClick={() => props.enlarge(m)}>
          {m.kind === "image" ? <img src={m.url} alt={m.title} style={{ objectFit: props.fit }} draggable={false} onError={() => props.failed(m.url)}/>
            : <VideoClip media={m} playing={props.playing && !i && !preview && !props.moment.travel} speed={props.speed}
              time={i ? 0 : Math.min(offsetMs,frame.holdMs)-index*frame.holdMs/count} failed={props.failed}/>}
        </button>)}
        {!count && <button disabled={preview} className="rp-paper" onClick={props.details}>
          <BookOpen/><span>{lead.text || lead.title}</span>
        </button>}
        {/* Keep the stage's pinch and drag handling active over these buttons. */}
        {!preview && count > 1 && <div className="rp-paging" role="group" aria-label="组内影像">
          <button type="button" aria-label="上一张" onClick={() => turnPage(-1)}><ChevronLeft/></button>
          <span>{index + 1} / {count}</span>
          <button type="button" className="rp-pages" aria-label="下一张" onClick={() => turnPage(1)}><ChevronRight/></button>
        </div>}
      </div>
      <div className="rp-copy">
        {props.showDate && <time>{dateLabel(frame)}</time>}
        <h2>{!grouped && lead.kind === "important" && <Star size={18}/>} {title || "未命名记录"}</h2>
        <p>{grouped ? summary : count ? lead.text : kinds[lead.kind]}</p>
        <button disabled={preview} data-stationary className="rp-read" onClick={props.details}>
          {grouped ? count+" 份影像 · " : ""}查看记录 <ChevronRight size={14}/>
        </button>
      </div>
    </div>;
}
