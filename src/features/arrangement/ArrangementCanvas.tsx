import { createTouchGlide } from "../../lib/touchGlide";
import { createCanvasFrame } from "./canvasMotion";
import { axisIntent, createAxisPress } from "./axisGesture";
import { useLibraryCovers } from "../../components/MaterialPicker";
import type { Target } from "./ArrangementToolbox";
import { useImperativeHandle, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, FileText, Maximize, Minus, Plus } from "lucide-react";
import { pathFor } from "../../lib/axisArt";
import { Sheet } from "./ArrangementPanels";
import { presentationBackgroundStyle } from "../../lib/presentationSchemes";
import { fontFamilies, presentationGradients } from "../../presentations";
import { useAppStore } from "../../store";
import type { PresentationRecord } from "../../types";
import { ArtMark, useArtColors } from "../timeline/PresentationArt";
import { readEntries } from "../timeline/playbackPlan";
import { DAY, day, cardSymbols, clamp, clock, contentTrack, prepareContentTrack, distribute, frame, home, iso, place, projection, snapStep, snapTime, ticks,
  type Member, type Project, type Row } from "./arrangement";

export type Change = { source: Row; member: Member; date?: string };
import { ShowcasePosition } from "../timeline/ShowcasePosition";
import { DockTools } from "../timeline/TimelineDock";

type Props = {
  showPosition?:boolean;
  p:Project; rows:Row[]; appearance:PresentationRecord; readOnly:boolean;
  open:(r:Row)=>void;
  actions?:(r:Row)=>void;
  legacyFree?:boolean;
  target?:React.RefObject<Target>;
  reveal?:{id:string};
} & ({readOnly:true;commit?:never;link?:never;create?:never} |
  {commit:(change:Change)=>void;link:(id:string,offset:number)=>void;create:(date:string)=>void});
type Point={x:number;y:number};
type Box=ReturnType<typeof distribute>[number];
type Controller=Pick<ReturnType<typeof projection>,"move"|"scale">;
type Motion={origin:Point;camera:typeof home;control:Controller;glide?:boolean;caught?:boolean;kind:string;box?:Box;pinch?:number;moved?:boolean};
type Draft={box:Box;change:Change};
const middle=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a:Point,b:Point)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
export function ArrangementCanvas({p,rows,appearance,readOnly,open,commit,link,create,target,reveal,showPosition,actions,legacyFree}:Props) {
  const ref=useRef<HTMLDivElement>(null);
  const [{width,height},resize]=useState({width:800,height:480});
  const [camera,renderCamera]=useState(home);
  const liveCamera=useRef(camera);
  const [cameraFrame]=useState(()=>createCanvasFrame());
  const [draftFrame]=useState(()=>createCanvasFrame());
  const [glide]=useState(()=>createTouchGlide());
  const [press]=useState(()=>createAxisPress());
  const coasting=useRef(false);
  const brake=useRef<number>();
  function setCamera(next:typeof home,continuous=false){
    const before=liveCamera.current;
    if(before.zoom===next.zoom&&before.pan===next.pan){
      if(!continuous)cameraFrame.flush();
      return;
    }
    liveCamera.current=next;
    if(continuous)cameraFrame.schedule(()=>renderCamera(liveCamera.current));
    else {cameraFrame.discard();renderCamera(next)}
  }
  const points=useRef(new Map<number,Point>());
  const gesture=useRef<Motion>();
  const [draft,setDraft]=useState<Draft>();
  const pending=useRef<Draft>();
  const [cluster,setCluster]=useState<string[]>([]);
  const [selected,setSelected]=useState("");
  const assets=useAppStore(s=>s.assets), urls=useAppStore(s=>s.assetUrls);
  const dark=useAppStore(s=>s.theme==="dark");
  const display=appearance.display!;
  const {art,axis,content,card}=display;
  const events=useMemo(()=>rows.flatMap(r=>r.event?[r.event]:[]),[rows]);
  const eventOrder=useMemo(()=>new Map(events.map((event,i)=>[event.id,i])),[events]);
  const refs=useAppStore(s=>s.assetRefs);
  const cover=useLibraryCovers();
  const gallery=useMemo(()=>{
    const entries=readEntries(events.filter(e=>e.contentType!=="text"),[],assets,refs,urls,content.showImages,false,new Set());
    return new Map(entries.map(e=>[e.id,e.media]));
  },[events,assets,refs,urls,content.showImages]);
  const colors=useArtColors(art,events) || (axis.color?[axis.color]:presentationGradients[appearance.theme])
    .map((color,i,a)=>({color,at:i*100/Math.max(1,a.length-1)}));
  const gradient=useId().replace(/:/g,"");
  const bg=display.background.type==="solid"?display.background.color:undefined;
  const night=bg ? parseInt(bg.slice(1,3),16)*.3+parseInt(bg.slice(3,5),16)*.59+parseInt(bg.slice(5),16)*.11<140 : dark;
  const v=p.vertical, long=p.mode==="long";
  const length=v?height:width, cross=v?width:height;
  const main=(point:Point)=>v?point.y:point.x;
  const other=(point:Point)=>v?point.x:point.y;
  const xy=(u:number,c:number)=>v?{x:c,y:u}:{x:u,y:c};
  const {rail,boxes,room,gap}=useMemo(()=>frame(p,rows,width,height,legacyFree),[p,rows,width,height,legacyFree]);
  const view=useMemo(()=>projection(p,length,camera),[p,length,camera]);
  const screen=(t:number)=>view.at(clamp(t,view.start,view.end));
  const trackBoxes=useMemo(()=>long && draft ? boxes.map(b=>b.row.member.id===draft.box.row.member.id ? draft.box : b) : boxes,[long,draft,boxes]);
  const trackFor=useMemo(()=>long ? prepareContentTrack(trackBoxes,v,length,p.spacing??24) : undefined,
    [long,trackBoxes,v,length,p.spacing]);
  const track=useMemo(()=>trackFor?.(camera),[trackFor,camera]);
  const control=track || view;
  const minPan=track?.minPan ?? view.base*(1-camera.zoom);
  const positioned=useMemo(()=>{
    if(track)return track.slice(-600,length+600);
    const visible=boxes.filter(b=>{const u=screen(b.row.start);return u>=-850 && u<=length+850});
    return distribute(visible,v,screen,camera.pan+7,
      camera.pan+view.base*(camera.zoom-1)+length-(v?Math.min(58,length*.2):7));
  },[track,boxes,v,view,length,camera]);
  // Each gesture keeps its original projection. A second pointer must use any
  // position already sampled since the last React render.
  function currentControl():Controller{
    const latest=liveCamera.current;
    return latest===camera?control:trackFor?trackFor(latest):projection(p,length,latest);
  }
  const items=long?positioned:positioned.map(b=>draft?.box.row.member.id===b.row.member.id?draft.box:b);
  const marks=useMemo(()=>long?[]:ticks(view,length,v),[long,view,length,v]);
  const singleDate=v && long && !!p.side;
  const color=night?"#c2d5ef":"#48655f";
  const thickness=clamp(art?.width || axis.thickness,1,28);
  const ink="url(#"+gradient+")";
  // Only paths that progress monotonically in time can bend the free canvas ruler.
  const path=useMemo(()=>art && !long && [1,2,4,5].includes(art.shape) ? pathFor(art) : null,[art,long]);
  const bend=Math.min(v?12:18,cross*.04,length*.04);
  const railAt=(u:number)=>{
    if(!path || !art)return rail;
    const progress=clamp((view.time(u)-view.start)/(view.end-view.start),0,1);
    const i=progress*(path.length-1);
    const a=path[Math.floor(i)], b=path[Math.ceil(i)];
    const y=art.shape===5?path[Math.floor(i/2)*2].y:a.y+(b.y-a.y)*(i-Math.floor(i));
    return rail+clamp((y-250)/90,-1,1)*bend;
  };
  const stroke=Array.from({length:path?Math.ceil(length/3)+1:2},(_,i)=>{
    const u=path?i*3:i*length;
    const {x,y}=xy(u,railAt(u));
    return (i?"L":"M")+x+" "+y;
  }).join(" ");
  function inspect(box:Box) {
    if(box.group.length===1)open(box.row);
    else setCluster(box.group.map(r=>r.member.id));
  }
  const wheel=useRef<(e:WheelEvent)=>void>();
  wheel.current=e=>{
    if(gesture.current)return;
    const rect=ref.current!.getBoundingClientRect();
    const live=liveCamera.current, controller=currentControl();
    if(e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY))
      setCamera(controller.move(live.pan-(e.deltaX||e.deltaY)),true);
    else setCamera(controller.scale(live.zoom*Math.exp(-clamp(e.deltaY,-240,240)*.0025),v?e.clientY-rect.top:e.clientX-rect.left),true);
  };

  function cancel() {
    press.clear();glide.stop();cameraFrame.flush();draftFrame.discard();
    gesture.current=undefined;pending.current=undefined;setDraft(undefined);points.current.clear();
  }
  useLayoutEffect(()=>{
    const element=ref.current!;
    const observer=new ResizeObserver(()=>{
      cancel(); resize({width:element.clientWidth,height:element.clientHeight});
    });
    observer.observe(element);
    const scroll=(e:WheelEvent)=>{e.preventDefault();if(gesture.current)cancel();wheel.current?.(e)};
    const escape=(e:KeyboardEvent)=>{glide.stop();if(e.key==="Escape")cancel()};
    const hidden=()=>{if(document.hidden)cancel()};
    const interrupt=(e:globalThis.PointerEvent)=>{
      brake.current=coasting.current?e.pointerId:undefined;
      glide.stop();
      press.clear();
    };
    window.addEventListener("pointerdown",interrupt,true);
    window.addEventListener("wheel",glide.stop,{capture:true,passive:true});
    window.addEventListener("pagehide",cancel);
    document.addEventListener("visibilitychange",hidden);
    element.addEventListener("wheel",scroll,{passive:false});
    window.addEventListener("keydown",escape);
    window.addEventListener("blur",cancel);
    return ()=>{
      press.clear();glide.stop();cameraFrame.discard();draftFrame.discard();
      window.removeEventListener("pointerdown",interrupt,true);
      window.removeEventListener("wheel",glide.stop,true);
      window.removeEventListener("pagehide",cancel);
      document.removeEventListener("visibilitychange",hidden);
      observer.disconnect();element.removeEventListener("wheel",scroll);
      window.removeEventListener("keydown",escape);window.removeEventListener("blur",cancel);
    };
  },[]);
  useEffect(()=>{
    if(liveCamera.current===camera&&camera.pan<minPan)setCamera({...camera,pan:minPan});
  },[minPan,camera]);
  useLayoutEffect(()=>{cancel()},[rows,readOnly,p.spacing]);
  function local(e:Point | {clientX:number;clientY:number}) {
    const rect=ref.current!.getBoundingClientRect();
    return "clientX" in e?{x:e.clientX-rect.left,y:e.clientY-rect.top}:e;
  }
  // Resolve only on this editor's actual canvas. Keep private template data
  // inside React, never in a drag payload sent to another window.
  useImperativeHandle(target,()=> (x:number,y:number)=>{
    if(readOnly || gesture.current || document.elementFromPoint(x,y)?.closest(".ar-plane")!==ref.current)return;
    const point=local({clientX:x,clientY:y}), u=main(point);
    const offset=clamp((other(point)-rail)/Math.max(1,room),-1,1);
    if(track){
      const near=track.items.reduce((best,b)=>Math.abs(u-b.anchor)<Math.abs(u-best.anchor)?b:best,track.items[0]);
      return {date:near?.row.date??p.from,offset};
    }
    const time=clamp(Math.floor(view.time(u)),view.start,view.end-1);
    const date=iso(time/DAY);
    const minute=clamp(snapTime(time-day(date)*DAY,p),0,DAY-snapStep(p));
    return {date,offset,minute};
  });
  const seen=useRef<typeof reveal>();
  useLayoutEffect(()=>{
    if(readOnly || !reveal || seen.current===reveal || ref.current?.clientWidth!==width || ref.current.clientHeight!==height)return;
    const row=rows.find(r=>r.member.id===reveal.id);
    if(!row)return;
    const box=positioned.find(b=>b.group.some(r=>r.member.id===reveal.id));
    const anchor=track?.items.find(b=>b.row.member.id===reveal.id)?.anchor??screen(row.start);
    const u=box?.center??anchor;
    const margin=box?(v?box.h:box.w)/2+8:60;
    if(u<margin || u>length-margin-(v?54:0))setCamera(control.move(camera.pan+length/2-u));
    setSelected(box?.row.member.id??row.member.id);
    seen.current=reveal;
  },[reveal,readOnly,width,height,rows,positioned,track,control,camera.pan,v,length]);
  function start(e:PointerEvent<HTMLDivElement>) {
    if(e.button!==0 || points.current.size>=2)return;
    glide.stop();
    cameraFrame.flush();
    const point=local(e);
    ref.current!.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId,point);
    const [a,b]=Array.from(points.current.values());
    if(b) {
      draftFrame.discard();pending.current=undefined;setDraft(undefined);
      // A second finger cancels a resize. Anchor to the saved dimensions.
      const initial=long&&draft?contentTrack(boxes,v,length,p.spacing??24,liveCamera.current):currentControl();
      gesture.current={origin:middle(a,b),camera:liveCamera.current,control:initial,kind:"pinch",pinch:distance(a,b),moved:true};
      return;
    }
    const element=e.target as HTMLElement;
    const card=element.closest<HTMLElement>("[data-arr-card]");
    const id=card?.dataset.arrCard;
    const box=items.find(b=>b.row.member.id===id);
    const caught=brake.current===e.pointerId;
    brake.current=undefined;
    const kind=box&&!readOnly&&!caught?(element.closest<HTMLElement>("[data-handle]")?.dataset.handle || (long?"card":"move")):"pan";
    const coast=(kind==="pan"||kind==="card") && e.pointerType==="touch";
    if(coast)glide.begin(main(point),0);
    gesture.current={origin:a,camera:liveCamera.current,control:currentControl(),box,kind,glide:coast,caught};
    if(!caught){
      setSelected(id||"");
      if(card&&box&&long&&(kind==="pan"||kind==="card")){
        press.begin(card,kind==="card"&&actions?()=>{
          // Stop the gesture before opening the sheet. The remaining pointerup
          // must not open details, drop the card or start a fling.
          points.current.clear();gesture.current=undefined;glide.stop();
          actions(box.row);
        }:undefined);
      }
    }
  }
  function move(e:PointerEvent<HTMLDivElement>,final=false) {
    const g=gesture.current;
    if(!g || !points.current.has(e.pointerId))return;
    const point=local(e);
    points.current.set(e.pointerId,point);
    const [a,b]=Array.from(points.current.values());
    const initial=g.control;
    if(b && g.pinch) {
      setCamera(initial.scale(g.camera.zoom*distance(a,b)/g.pinch,main(g.origin),main(middle(a,b))),true);
      return;
    }
    const du=main(point)-main(g.origin), dc=other(point)-other(g.origin);
    if(g.kind==="card"){
      const intent=axisIntent(du,dc);
      if(!intent)return;
      g.kind=intent;
    }
    if(!g.moved && distance(point,g.origin)<5)return;
    if(!g.moved)press.clear();
    g.moved=true;
    if(g.kind==="pan") {
      if(g.glide&&!final)glide.sample(main(point),0);
      setCamera(initial.move(g.camera.pan+du),true);
      return;
    }
    if(!g.box || readOnly)return;
    const {row,offset,w,h}=g.box;
    const adjustable=!long && (!row.event?.eventType || row.event.eventType==="normal");
    const delta=long || Math.abs(du)<5 || (g.kind==="move" && Math.abs(dc)>Math.abs(du)*4)?0:snapTime(du/view.k,p);
    let {start,end,member}=row;
    const box={...g.box};
    if(g.kind==="resize") {
      box.w=clamp(w+2*(point.x-g.origin.x),48,v?Math.min(560,Math.max(48,room-gap)):Math.min(560,width*.72));
      box.h=clamp(h+2*(point.y-g.origin.y),44,v?Math.min(460,height*.55):Math.min(460,Math.max(44,room-gap)));
      member=place(member,p,{width:box.w,height:box.h});
    } else {
      if(g.kind==="move") {
        const half=(v?w:h)/2;
        const side=p.side || Math.sign(offset+dc) || 1;
        const distance=Math.abs(offset+dc);
        box.offset=side*clamp(distance,gap+half,Math.max(gap+half,room-half));
        member=place(member,p,{offset:clamp(box.offset/room,-1,1)});
        if(adjustable && delta!==0) {
          const step=snapStep(p);
          const earliest=row.start+Math.ceil((view.start-row.start)/step)*step;
          const latest=row.start+Math.floor((view.end-1-row.start)/step)*step;
          start=clamp(start+delta,earliest,latest);
          end=start+(row.end-row.start);
        }
      } else if(adjustable && delta && g.kind==="begin") {
        start=clamp(start+delta,end-366*DAY,end);
      } else if(adjustable && delta && g.kind==="end") {
        end=clamp(end+delta,start,start+366*DAY);
      }
      if(start!==row.start || end!==row.end) {
        member={...member,minute:((start%DAY)+DAY)%DAY,duration:end-start};
        box.anchor=screen(start);
        box.center+=box.anchor-g.box.anchor;
      }
    }
    const date=iso(start/DAY);
    box.row={...row,start,end,date};
    const result={box,change:{source:row,member,date}};
    pending.current=result;draftFrame.schedule(()=>setDraft(result));
  }
  function finish(e:PointerEvent<HTMLDivElement>) {
    const g=gesture.current;
    if(!g || !points.current.has(e.pointerId))return;
    move(e,true);
    cameraFrame.flush();
    points.current.delete(e.pointerId);
    if(points.current.size) {
      gesture.current={origin:[...points.current.values()][0],camera:liveCamera.current,control:currentControl(),kind:"pan",moved:true};
      return;
    }
    const result=pending.current;
    draftFrame.discard();pending.current=undefined;gesture.current=undefined;setDraft(undefined);
    if(!g.moved)press.release();
    if(g.kind==="pan"&&g.glide&&g.moved){
      coasting.current=glide.release(dx=>{
        const last=liveCamera.current;
        const next=g.control.move(last.pan+dx);
        if(next.pan===last.pan)return false;
        setCamera(next);
        return true;
      },()=>{coasting.current=false});
    }else glide.stop();
    if(!g.caught && !g.moved && g.box)inspect(g.box);
    else if(result && !readOnly)commit?.(result.change);
  }
  const line=(from:number,c1:number,to:number,c2:number)=>{
    const a=xy(from,c1), b=xy(to,c2);
    return {x1:a.x,y1:a.y,x2:b.x,y2:b.y};
  };
  const labelled:number[]=[];
  const counts=useMemo(()=>{
    const dates=new Map<string,number>();
    for(const row of rows)dates.set(row.date,(dates.get(row.date)||0)+1);
    return dates;
  },[rows]);
  return <><div className="ar-stage" data-look={p.look} data-night={night} data-direction={v?"vertical":"horizontal"} data-layout={p.mode}
    style={{...presentationBackgroundStyle(appearance,dark,urls),fontFamily:fontFamilies[appearance.fontFamily]}}>
    <div ref={ref} className="ar-plane" data-zoom={camera.zoom} data-pan={camera.pan} data-rail={rail}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onContextMenu={e=>{if(long && !readOnly && (e.target as Element).closest("[data-arr-card]"))e.preventDefault()}}
      onPointerCancel={cancel} onLostPointerCapture={e=>{if(points.current.has(e.pointerId))cancel()}}
      onDoubleClick={e=>{if(!readOnly && !(e.target as Element).closest("[data-arr-card]"))
        create?.(track ? track.items.reduce((best,item)=>Math.abs(item.anchor-main(local(e)))<Math.abs(best.anchor-main(local(e)))?item:best,
          track.items[0])?.row.date??p.from : iso(clamp(view.time(main(local(e))),view.start,view.end-1)/DAY))}}
      onDragOver={e=>{if(!readOnly && e.dataTransfer.types.includes("application/x-lw-event"))e.preventDefault()}}
      onDrop={e=>{
        e.preventDefault();
        if(!readOnly)link?.(e.dataTransfer.getData("application/x-lw-event"),clamp((other(local(e))-rail)/room,-1,1));
      }}>
      <svg className="ar-track" aria-hidden width={width} height={height}>
        <defs><linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={v?0:width} y2={v?height:0}>
          {colors.map((stop,i)=><stop key={i} offset={stop.at+"%"} stopColor={stop.color}/>)}
        </linearGradient></defs>
        <path d={stroke} fill="none" data-arr-rail stroke={ink} strokeWidth={thickness}
          strokeOpacity={(art?.alpha??100)/100} strokeDasharray={art?.texture===1?"10 7":art?.texture===2?"2 6":art?.texture===23&&!v?"3 4":undefined}
          style={art?.halo?{filter:"drop-shadow(0 0 "+art.halo+"px "+colors[0]?.color+")"}:undefined}/>
        {(!singleDate || !content.showDate) && marks.map(({value,label},i)=>{
          const u=view.at(value), track=railAt(u), pos=xy(u,track+(v?0:24));
          return <g key={value}>
            <line {...line(u,track-7,u,track+7)} stroke={color} opacity={.7}/>
            {(axis.tickStyle!=="minimal"||i%3===0) &&
              <text {...pos} dy="0.35em" textAnchor="middle" strokeWidth="4" stroke={night?"#162038":"#f6f8f6"}
                paintOrder="stroke" fill={color} fontSize="11">{label}</text>}
          </g>
        })}
        {items.map(({row,offset,anchor,center,h,w})=>{
          const side=Math.sign(offset), end=rail+offset-side*(v?w:h)/2;
          const track=railAt(anchor),a=xy(anchor,track);
          const dateLabel=singleDate && content.showDate && labelled.every(t=>Math.abs(t-anchor)>52);
          if(dateLabel)labelled.push(anchor);
          const labelX=rail+side*(gap/2+5);
          const index=eventOrder.get(row.member.id)??-1;
          const fill=colors[Math.max(0,index)%colors.length]?.color || appearance.accentColor;
          return <g key={row.member.id} data-arr-node={row.member.id}>
            {!long && row.end>row.start && <line {...line(anchor,track+side*11,screen(row.end),railAt(screen(row.end))+side*11)} stroke={fill} strokeWidth={5} strokeLinecap="round"/>}
            {p.lines!=="none" && <line {...line(anchor,track+side*(dateLabel?gap:13),center,end)} stroke={color}
              strokeWidth={1.5} opacity={.8} strokeDasharray={p.lines==="dashed"?"5 4":undefined}/>}
            {long && !singleDate && content.showDate && <text data-arr-date={row.date}
              {...xy(anchor,v?track-side*20:track+24)}
              fill={color} fontSize="11" dy=".34em" textAnchor={v?(side>0?"end":"start"):"middle"}
              strokeWidth="4" stroke={night?"#162038":"#f6f8f6"} paintOrder="stroke">{row.date.split("-").join("/")}</text>}
            {dateLabel && <text data-arr-date={row.date} x={labelX} y={anchor-14} fill={color} textAnchor="middle" fontSize={gap>140?13:10}>
              <tspan x={labelX}>{row.date.slice(0,4)}年</tspan>
              <tspan x={labelX} dy={18} fontWeight="bold" fontSize={gap>140?18:13}>{Number(row.date.slice(5,7))}月{Number(row.date.slice(8))}日</tspan>
              <tspan x={labelX} dy={16}>{counts.get(row.date)||1} 个事件</tspan>
            </text>}
            <g transform={"translate("+a.x+" "+a.y+")"}>
              {art && row.event ? <g transform={"scale("+Math.min(1,(v?8:12)/art.node.radius)+")"}>
                <ArtMark art={art} event={row.event} color={fill}/></g> :
                <circle r={7} fill={axis.nodeStyle==="ring"?"white":fill} stroke={axis.nodeStyle==="ring"?fill:"white"} strokeWidth={2}/>}
            </g>
          </g>;
        })}
      </svg>
      {items.map(box=>{
        const {row,w,h,center,offset,anchor,group}=box;
        const id=row.member.id, active=selected===id;
        const point=xy(center,rail+offset);
        const symbols=content.showImages?cardSymbols(group):[];
        const media:{kind:string;url:string}[]=group.flatMap(r=>gallery.get("event:"+r.member.id)??[]);
        if(content.showImages)for(const r of group)for(const item of r.member.note?.materialIds??[]){
          const file=cover(item);
          if(file)media.push({kind:file.video?"video":"image",url:file.url});
        }
        const tiles=media.slice(0,w<100 || h<75?1:3);
        const capacity=Math.min(3,Math.max(1,Math.floor((w-8)/32)));
        const shown=symbols.slice(0,capacity);
        const isVisual=!!(tiles.length || shown.length);
        const pure=shown.length>0 && row.event?.eventType==="activity" && row.event.specialConfig?.display==="图形";
        const title=shown.reduce((text,icon)=>text.replace(icon,""),row.title).trim()||row.title;
        const iconHeight=tiles.length?Math.min(h*.29,30):pure?h*.68:(h-26)*.77;
        const fontSize=Math.max(12,Math.min(iconHeight,(w-12)/(shown.length||1)/1.2));
        const rest=symbols.length-shown.length+media.length-tiles.length;
        const adjustable=!long && (!row.event?.eventType || row.event.eventType==="normal");
        const fit=display.image.fit==="contain"?"contain":"cover";
        return <div key={id} className="ar-card" data-arr-card={id} data-active={active} data-anchor={anchor}
          data-visual={isVisual} data-shadow={card.shadow} role="button" tabIndex={0} aria-label={(content.showDate?row.date+" ":"")+row.title}
          onKeyDown={e=>{
            if(e.key==="Enter" || e.key===" "){e.preventDefault();inspect(box)}
            else if(!readOnly&&actions&&(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")){e.preventDefault();actions(row)}
          }}
          style={{width:w,height:h,left:point.x-w/2,top:point.y-h/2,borderRadius:card.radius,
            backgroundColor:card.background||undefined,fontSize:clamp(Math.min(w,h)*.14,11,17)}}>
          {!!tiles.length && <div className="ar-mosaic" data-tiles={tiles.length} style={{borderRadius:display.image.radius}}>
            {tiles.map((tile,i)=>tile.kind==="image"
              ? <img key={i} src={tile.url} alt="" draggable={false} style={{objectFit:fit}}/>
              : <video key={i} src={tile.url} muted playsInline preload="metadata" style={{objectFit:fit}}/>)}
          </div>}
          {!!shown.length && <span className="ar-symbols" data-overlay={!!tiles.length} data-symbols={shown.length}
            style={{fontSize,bottom:pure?0:Math.min(32,h*.32)}}>
            {shown.map(g=><span key={g} data-glyph={g}>{g}</span>)}
          </span>}
          {!isVisual && !long && h>80 && <FileText size={17}/>}
          {!pure && <b>{title}</b>}
          {rest>0 && <span className="ar-more" aria-label={"还有 "+rest+" 个图形或素材"}>+{rest}</span>}
          {group.length>1 && <span className="ar-count">{group.length} 项</span>}
          {content.showDate && !long && !isVisual && h>=74 && <small>{row.date}{row.member.minute!=null?" "+clock(row.start):""}</small>}
          {content.showDescription && !isVisual && h>122 && row.description && <p>{row.description}</p>}
          {!readOnly && <>
            <span data-handle="resize" title="调整卡片尺寸"/>
            {adjustable && <>
              <span data-handle="begin" title="调整时段开始"/>
              <span data-handle="end" title="调整时段结束"/>
            </>}
          </>}
        </div>;
      })}
    </div>
    {!!cluster.length && <Sheet title="相邻记录" hint="选择一条查看，或放大时间轴分开浏览。" close={()=>setCluster([])}>
      <div className="ar-cluster">{rows.filter(r=>cluster.includes(r.member.id)).map(r=>
        <button key={r.member.id} onClick={()=>{setCluster([]);open(r)}}>{content.showDate && <small>{r.date}</small>}{content.showImages && cardSymbols([r]).slice(0,2).join("")} {r.title}</button>)}</div>
    </Sheet>}
    {draft && <div className="ar-hint">{draft.box.row.date} {clock(draft.box.row.start)}
      {draft.box.row.end>draft.box.row.start && " — "+iso(draft.box.row.end/DAY)+" "+clock(draft.box.row.end)}</div>}
    {!rows.length && <div className="ar-empty"><strong>这段时间还没有内容</strong>
      <span>{readOnly?"切换日期范围，看看其他时段":"引用已有事件，或新建第一条记录"}</span></div>}
    <DockTools><div className="ar-zoom ar-row">
      <button aria-label="向前浏览" disabled={camera.pan>=0} onClick={()=>setCamera(currentControl().move(liveCamera.current.pan+length*.6))}><ChevronLeft size={15}/></button>
      <button aria-label="向后浏览" disabled={camera.pan<=minPan} onClick={()=>setCamera(currentControl().move(liveCamera.current.pan-length*.6))}><ChevronRight size={15}/></button>
      <button aria-label="缩小" onClick={()=>setCamera(currentControl().scale(liveCamera.current.zoom/1.4,length/2))}><Minus size={15}/></button>
      <span>{Math.round(camera.zoom*100)}%</span>
      <button aria-label="放大" onClick={()=>setCamera(currentControl().scale(liveCamera.current.zoom*1.4,length/2))}><Plus size={15}/></button>
      <button aria-label={long?"复位":"全览"} onClick={()=>setCamera(home)}><Maximize size={14}/>{long?"复位":"全览"}</button>
    </div></DockTools>
  </div>
    {readOnly && showPosition && rows.length>0 && <DockTools><ShowcasePosition start={0} end={-minPan}
      position={-camera.pan} seek={offset=>setCamera(currentControl().move(-offset))}/></DockTools>}
  </>;
}
