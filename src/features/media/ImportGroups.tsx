import { useMemo, useState, useRef, type PointerEvent, type ReactNode } from "react";
import { CalendarDays, ChevronDown, ChevronUp } from "lucide-react";
import type { MediaAsset } from "../../lib/memory/schema";

// Imports count files, while organizing acts on unique original IDs.
export function ImportGroups({recent,assets,choose}:{
  recent:Set<string>; assets:Map<string,MediaAsset>; choose:(ids:string[])=>void;
}) {
  const [expanded,expand] = useState(false);
  const groups = useMemo(()=>{
    const months = new Map<string,string[]>();
    for (const id of recent) {
      const asset = assets.get(id);
      if (!asset) continue;
      const key = asset.kind!=="image" && asset.kind!=="video" ? "其他文件"
        : asset.captureDay && asset.timeSource!=="unknown" ? asset.captureDay.slice(0,7) : "待补日期";
      if (!months.has(key)) months.set(key,[]);
      months.get(key)!.push(id);
    }
    return [...months].sort(([a],[b])=>Number(!/^\d/.test(a))-Number(!/^\d/.test(b))||b.localeCompare(a));
  },[assets,recent]);
  if (!groups.length) return null;
  return <section className="mt-3 rounded-2xl border bg-card p-3 sm:p-4" aria-label="本批拍摄月份">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} className="text-primary"/>
      本批整理 <span className="text-xs font-normal text-muted-foreground">去重后 {groups.reduce((n,[,ids])=>n+ids.length,0)} 份 · 点月份选中整组</span>
    </h3>
    <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,138px),1fr))] gap-2">
      {groups.slice(0,expanded?undefined:6).map(([month,ids])=>
        <button key={month} type="button" data-import-month={month} onClick={()=>choose(ids)}
          className="flex min-h-11 items-center justify-between gap-1 rounded-xl bg-muted/60 px-3 text-sm hover:bg-accent">
          <span>{/^\d/.test(month)?month.slice(0,4)+"年"+Number(month.slice(-2))+"月":month}</span>
          <strong className="text-primary">{ids.length}</strong>
        </button>)}
    </div>
    {groups.length>6 && <button className="mt-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm text-primary"
      aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
      {expanded?"收起":"全部 "+groups.length+" 组"}</button>}
  </section>;
}

// Touch stays native for scrolling. Touch users can select a range with two taps.
export function SelectionGrid({children,onBox}:{children:ReactNode;onBox:(ids:string[])=>void}) {
  const origin=useRef<{x:number;y:number;id:number;drag:boolean}|null>(null);
  const mark=useRef<HTMLDivElement>(null);
  const blockClick=useRef(false);
  function start(e:PointerEvent<HTMLDivElement>) {
    blockClick.current=false;
    if (e.pointerType==="mouse" && e.button===0) origin.current={x:e.clientX,y:e.clientY,id:e.pointerId,drag:false};
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const point=origin.current;
    if (!point || point.id!==e.pointerId || !mark.current) return;
    if (!point.drag) {
      if (Math.hypot(e.clientX-point.x,e.clientY-point.y)<6) return;
      point.drag=true;
      e.currentTarget.setPointerCapture(point.id);
    }
    const rect=e.currentTarget.getBoundingClientRect();
    Object.assign(mark.current.style,{display:"block",left:Math.min(point.x,e.clientX)-rect.left+"px",
      top:Math.min(point.y,e.clientY)-rect.top+"px",width:Math.abs(point.x-e.clientX)+"px",height:Math.abs(point.y-e.clientY)+"px"});
  }
  function finish(e:PointerEvent<HTMLDivElement>) {
    if (origin.current?.id!==e.pointerId) return;
    const drag=origin.current.drag;
    origin.current=null;
    if (!drag || !mark.current) return;
    const box=mark.current.getBoundingClientRect();
    mark.current.style.display="none";
    if (e.type!=="pointerup") return;
    blockClick.current=true;
    const ids=Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-organize-asset]")).flatMap(el=>{
      const r=el.getBoundingClientRect();
      return box.right>=r.left && box.left<=r.right && box.bottom>=r.top && box.top<=r.bottom ? [el.dataset.organizeAsset!] : [];
    });
    if (ids.length) onBox(ids);
  }
  return <div className="relative mt-4 grid select-none grid-cols-2 gap-3 overflow-hidden p-0.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
    onPointerDown={start} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={finish}
    onPointerLeave={e=>{if(!origin.current?.drag)finish(e);}}
    onClickCapture={e=>{if(blockClick.current && e.detail){e.stopPropagation();blockClick.current=false;}}}>
    {children}
    <div ref={mark} aria-hidden className="pointer-events-none absolute hidden rounded-md border border-primary bg-primary/15"/>
  </div>;
}
