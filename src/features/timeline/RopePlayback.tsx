import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Minus, Plus, Scan, Video } from "lucide-react";
import { presentationGradients } from "../../presentations";
import type { MemoryLayout, PresentationRecord } from "../../types";
import { clamp, project, visibleStacks } from "./memoryProjection";
import type { Frame, Moment, Reel } from "./playbackPlan";
import { hangingPlan, ropeMotion, rowColumn } from "./ropePlaybackPlan";
import "./ropePlayback.css";

interface Props {
  config: MemoryLayout; scheme: PresentationRecord; categories: ReadonlyMap<string, string>;
  reel: Reel; moment: Moment; children: ReactNode;
  inspect: () => void; seek: (ms: number) => void; restore: () => void;
}

function Preview({ frame, date, jump }: { frame: Frame; date: boolean; jump: () => void }) {
  const image = frame.media.find(m => m.kind === "image");
  const label = frame.entries.length > 1 ? frame.entries.length + " 件事" : frame.entries[0].title;
  return <button className="rp-print" onClick={jump} title={label}>
    {image ? <img alt="" src={image.url} draggable={false}/> :
      frame.media.length ? <Video/> : <span>{frame.entries[0].text || label}</span>}
    <strong>{label}</strong>
    {date && <time>{frame.start}</time>}
  </button>;
}

export function RopePlayback({ config, scheme, categories, reel, moment, children, inspect, seek, restore }: Props) {
  const { frameIndex, frame } = moment;
  const plan = useMemo(() => hangingPlan(reel, config, categories), [reel, config, categories]);
  const { rows, positions, strict } = plan;
  const { from, to, next, mix, blend } = ropeMotion(plan, moment);
  const stage = useRef<HTMLDivElement>(null);
  const [{ width, height }, resize] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>()).current;
  const gesture = useRef({ x: 0, y: 0, distance: 0, zoom, moved: false });
  const wheelTime = useRef(0);
  useLayoutEffect(() => {
    const node = stage.current!;
    // Switching layouts or units remounts the rope. Project the first frame
    // before paint even when the browser defers its first ResizeObserver delivery.
    const measure = () => resize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const wall = rows.length > 1;
  const short = height < 390;
  const top = short ? 44 : 62;
  const space = Math.max(90, height - top);
  const gap = Math.min(config.rowGap + 12, space * .18);
  const base = wall ? (short ? space * .71 : (space - gap - 24) / 2) : space - 36;
  const h = clamp(base * config.size / 100 * zoom, Math.min(122, space * .8), Math.min(space * .94, width * 1.04, 685));
  const compact = short || h < 205;
  const w = Math.min(width * .79, Math.max(compact ? 352 : 228, h * (compact ? 2.16 : wall ? 1.14 : 1.05)), 730);
  const pitch = w + config.gap;
  const step = h + gap;
  const visibleHeight = space - 20;
  const scroll = (row: number) => clamp(row * step + (h - visibleHeight) / 2, 0,
    Math.max(0, (rows.length-1)*step + h - visibleHeight));
  const origin = top + Math.max(0, (visibleHeight - ((rows.length-1)*step + h)) / 2)
    - mix(scroll(from.row), scroll(to.row)) + drag.y;
  const start = Math.max(0, Math.floor(-origin / step));
  const end = Math.min(rows.length, Math.ceil((height - origin + 32) / step));

  function jump(index: number) {
    inspect();
    seek(reel.frames[index].startMs);
  }
  function navigate(direction: number, vertical: boolean) {
    if (vertical && wall) {
      const row = rows[from.row + direction];
      if (row) jump(row.indices[rowColumn(plan, from.row + direction, frameIndex)]);
      return;
    }
    const index = rows[from.row].indices[from.column + direction];
    if (index !== undefined) jump(index);
    else {
      const adjacent = frameIndex + direction * (reel.reverse ? -1 : 1);
      if (reel.frames[adjacent]) jump(adjacent);
    }
  }
  function magnify(value: number) { inspect(); setZoom(clamp(value, .62, 1.65)); }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return;
    gesture.current.moved = false;
    if ((e.target as Element).closest("[data-stationary]")) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a,b] = pointers.values();
    gesture.current = { ...a, zoom, moved: !!b, distance: b ? Math.max(1, Math.hypot(a.x-b.x, a.y-b.y)) : 0 };
    if (b) { inspect(); setDrag({ x: 0, y: 0 }); }
  }
  function move(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a,b] = pointers.values(), g = gesture.current;
    if (b) { magnify(g.zoom * Math.hypot(a.x-b.x, a.y-b.y) / g.distance); return; }
    const dx = a.x-g.x, dy = a.y-g.y;
    if (Math.hypot(dx,dy) < 7 && !g.moved) return;
    g.moved = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    inspect();
    setDrag(wall && Math.abs(dy) > Math.abs(dx)
      ? { x: 0, y: clamp(dy, -step, step) } : { x: clamp(dx, -pitch, pitch), y: 0 });
  }
  function release(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    const g = gesture.current;
    const dx = e.clientX-g.x, dy = e.clientY-g.y;
    const vertical = wall && Math.abs(dy) > Math.abs(dx);
    const delta = vertical ? dy : dx;
    if (g.moved && !g.distance && e.type === "pointerup" && Math.abs(delta) > 36)
      navigate(delta < 0 ? 1 : -1, vertical);
    pointers.clear();
    setDrag({ x: 0, y: 0 });
  }

  return <div ref={stage} className="rp-stage rp-rope" data-replay-stage data-layout={config.mode}
    data-compact={compact} data-row={from.row} data-rule={config.rule}
    onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    onClickCapture={e => { if (gesture.current.moved && e.detail) { e.preventDefault(); e.stopPropagation(); } }}
    onWheel={e => {
      if (e.ctrlKey || !wall && !e.deltaX) { magnify(zoom * Math.exp(-clamp(e.deltaY, -250, 250)*.002)); return; }
      const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX);
      if (e.timeStamp - wheelTime.current < 260) return;
      wheelTime.current = e.timeStamp;
      navigate((vertical ? e.deltaY : e.deltaX) > 0 ? 1 : -1, vertical);
    }}>
    {width > 1 && rows.slice(start, end).map((row, i) => {
      const r = start + i;
      const style = config.mode === "wall" ? { ...config.rope, ...config.rows[row.key] } : config.rope;
      const color = style.color || scheme.display!.axis.color || presentationGradients[scheme.theme][0];
      const position = (index: number) => config.linked ? positions[index].u :
        positions[row.indices[rowColumn(plan, r, index)]].u;
      const a = position(frameIndex), b = position(next);
      // Use some of the spare space at either end for neighbouring photos on wide displays.
      const edge = strict || config.linked ? 0 :
        clamp((width - w) / (pitch * 2) - .35, 0, row.items.length === 2 ? .35 : .55);
      const aim = (u: number) => row.items.length < 2 ? u :
        u + (u === 0 ? edge : u === row.items.length - 1 ? -edge : 0);
      const lens = { center: mix(aim(a), aim(b)) - drag.x * plan.scale / pitch, zoom: pitch / plan.scale };
      const wave = 2 * Math.PI / Math.max(330, width * .76);
      const bend = Math.min(style.bend, gap * .26);
      const y = (x: number) => bend * Math.cos((x - width/2 + lens.center*lens.zoom) * wave);
      const points = Array.from({ length: Math.ceil(width / 8) + 1 }, (_, k) => (k*8) + "," + y(k*8)).join(" ");
      const pins = visibleStacks(row.stacks, lens, width, w * .58);
      const rim = Math.min(config.rim, h * .05);
      const scale = Math.min(1.1, w/190) * style.clipSize / 100;
      return <div key={r} className="rp-line" data-rope-row={r} style={{ top: origin + r*step }}>
        <svg width={width} height={1} aria-hidden>
          <polyline points={points} fill="none" stroke={color} strokeOpacity={style.opacity/100} strokeWidth={style.weight}/>
          <polyline points={points} fill="none" stroke="white" opacity={style.opacity*.005} strokeWidth={style.weight*.62}
            strokeDasharray="1 4" strokeDashoffset={lens.center*lens.zoom%5}/>
        </svg>
        {pins.map(pin => {
          const active = r === from.row && from.column >= pin.start && from.column <= pin.end;
          const incoming = r === to.row && to.column >= pin.start && to.column <= pin.end;
          const index = active ? frameIndex : incoming ? next : row.indices[pin.start];
          const x = project(pin.u, lens, width);
          const angle = Math.min(config.tilt, config.gap*25/h) * Math.sin(17 * pin.start + 1);
          return <div key={pin.start} className="rp-hanging" data-current={active} data-pin={index}
            style={{ left: x, top: y(x), width: w, height: h, "--rim": rim+"px",
              transform: "translateX(-50%) rotate(" + (active ? 0 : angle) + "deg)" } as CSSProperties}>
            {style.clip !== "none" && <i className={"mw-clip " + style.clip}
              style={{ width: 10*scale, height: 28*scale, top: Math.min(12*scale,3+rim)-28*scale,
                "--wood": style.clipColor } as CSSProperties}/>}
            {active ? children : <Preview frame={reel.frames[index]} date={scheme.display!.content.showDate} jump={() => jump(index)}/>}
          </div>;
        })}
      </div>;
    })}
    <span className="rp-row-info">{config.mode === "wall"
      ? rows[from.row].label + "　" + (from.row+1) + "/" + rows.length
      : "单绳"}
      <small>{strict ? "时间比例" : "均匀排列"}</small></span>
    {strict && frame.gapDays > 0 && blend > .05 && blend < .95 && <div className="rp-gap">跨过 {frame.gapDays} 天</div>}
    <div className="rp-zoom" data-stationary>
      <button aria-label="缩小" onClick={() => magnify(zoom/1.2)}><Minus/></button>
      <button title="回到播放点" aria-label="回到播放点" onClick={() => { setZoom(1); restore(); }}><Scan/></button>
      <button aria-label="放大" onClick={() => magnify(zoom*1.2)}><Plus/></button>
    </div>
  </div>;
}
