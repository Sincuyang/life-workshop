import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useTimelineHold } from "./timelineHold";
import { ArrowLeftRight, ArrowUpDown, CalendarDays, ChevronLeft, ChevronRight, GalleryHorizontal,
  List, Maximize, Minus, Play, Plus, Video } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import type { TimelineEvent, TimelineEventType } from "../../types";
import { axisXToDate } from "./coords";
import { buildAdaptiveScale } from "./adaptiveScale";
import { clamp, dayWidth, datePosition, inverse, project, type Lens, type Stack } from "./memoryProjection";
import { memoryGlyphs } from "./MemoryLane";
import { collisionZoom, focusStory, groupStory, indexStory, moveStory, storyFrame, storyLevel,
  storyWindow, type Direction, type Frame, type Level, type Rule, type StoryItem } from "./storyProjection";

type Props = {items:StoryItem[];onOpen:(event:TimelineEvent)=>void;accent?:string;showDate?:boolean;showDescription?:boolean};
type Panel = {start:number;end:number;outside?:boolean;title:string};
const kinds: Record<TimelineEventType,string> = {
  normal:"事件", anniversary:"纪念日", holiday:"假期", deadline:"期限", countdown:"倒计时", milestone:"里程碑",
  life:"生活", memory:"回忆", place:"地点", activity:"活动", identity:"身份", bond:"关系",
};
const levels = { year:"年", month:"月", day:"日", event:"事件" };
const button="inline-flex h-10 min-w-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 aria-pressed:bg-accent aria-pressed:text-accent-foreground sm:min-w-10 sm:text-sm";
const axisPair = (vertical:boolean, position:number, cross:number) => vertical ? {x:cross,y:position} : {x:position,y:cross};

function Scale({frame,lens,color,markers}:{frame:Frame;lens:Lens;color:string;markers:number[]}) {
  const {axis,length,vertical}=frame;
  const scale=frame.even?undefined:buildAdaptiveScale(lens.zoom,inverse(0,lens,length),inverse(length,lens,length));
  const ticks=scale?.ticks.map(t=>({pos:project(t.x,lens,length),size:t.length,opacity:t.opacity})) ??
    markers.map(i=>({pos:project(i,lens,length),size:6,opacity:.65}));
  const labels=scale?.labels.map(t=>({pos:project(t.x,lens,length),text:t.text})) ??
    markers.map(i=>({pos:project(i,lens,length),text:String(i+1)}));
  const a=axisPair(vertical,0,axis),b=axisPair(vertical,length,axis);
  let last=-Infinity;
  return <g>
    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={3.5} opacity=".85"/>
    {ticks.map(({pos,size,opacity},i)=>{
      if(pos<0||pos>length)return null;
      const start=axisPair(vertical,pos,axis-size*.7),end=axisPair(vertical,pos,axis+size*.7);
      return <line key={i} x1={start.x} y1={start.y} x2={end.x} y2={end.y} opacity={opacity} stroke="currentColor"/>;
    })}
    {labels.sort((x,y)=>x.pos-y.pos).map(({pos,text},i)=>{
      if(pos<10||pos>length-10||pos-last<(vertical?25:52))return null;
      last=pos;
      const at=axisPair(vertical,pos,axis+(vertical?-11:18));
      return <text key={i} data-story-tick={text} x={at.x} y={at.y} dominantBaseline="central"
        textAnchor={vertical?"end":"middle"} fontSize={11} fill="currentColor"
        style={{paintOrder:"stroke",stroke:"hsl(var(--background))",strokeWidth:4}}>{text}</text>;
    })}
  </g>;
}

function MainCard({item,range,total,width,height,showDate,showDescription}:{item:StoryItem;range:string;total:number;width:number;height:number;showDate:boolean;showDescription:boolean}) {
  const {event}=item;
  const glyphs=memoryGlyphs(event);
  const glyphOnly=event.eventType==="activity" && event.specialConfig?.display==="图形" && glyphs.length>0;
  const image=event.contentType!=="text" ? item.imageUrl : undefined;
  const video=event.contentType!=="text" ? item.videoUrl : undefined;
  const [brokenImage,setBrokenImage]=useState(""),[brokenVideo,setBrokenVideo]=useState("");
  const photo=image && image!==brokenImage ? image : undefined;
  const movie=video && video!==brokenVideo ? video : undefined;
  const tiny=height<85, compact=height<138 || width<168;
  const media=!!photo || !!movie;
  const wide=width>=244 && height<170;
  const icon=event.eventType && event.eventType!=="normal" ? kinds[event.eventType] : event.category;
  const date=range || event.date || "未定日期";
  return <span className={"relative flex h-full min-h-0 w-full min-w-0 text-left "+(wide?"flex-row":"flex-col")}>
    {media && <span className={"block min-h-0 overflow-hidden bg-secondary "+(wide?"relative h-full w-[40%] shrink-0":tiny?"absolute inset-0":"relative flex-1")}>
      {photo?<img src={photo} alt="" draggable={false} className="h-full w-full object-cover" onError={()=>setBrokenImage(photo)}/>:
        <video src={movie} muted playsInline preload="metadata" className="h-full w-full object-cover" onError={()=>setBrokenVideo(movie!)}/>}
      {movie&&<span className="absolute left-2 top-2 rounded-full bg-black/60 p-1.5 text-white"><Play size={13} fill="currentColor"/></span>}
      {item.count>1 && total===1&&<span className="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-white">{item.count} 份</span>}
    </span>}
    <span className={"relative flex min-h-0 min-w-0 flex-col justify-center overflow-hidden "+(media&&!wide&&!tiny?"shrink-0":"flex-1")+
      (tiny&&media&&!wide?" bg-black/55 text-white":"")+(compact?" gap-0.5 px-2 py-1.5":" gap-1 p-3")}>
      {total>1?<span className="truncate text-xs font-semibold">{total} 条记录</span>:
        !media&&!!glyphs.length&&!tiny&&<span className={compact?"text-xl":"text-3xl"}>{glyphs.slice(0,3).join(" ")}</span>}
      {showDate && <span className="block truncate text-[11px] font-medium tabular-nums opacity-80">{date}</span>}
      {!glyphOnly && (!tiny||total===1) && <span className={"block font-semibold leading-tight "+(compact?"truncate text-sm":"line-clamp-2 break-words text-[15px]")}>
        {media&&glyphs[0]&&!event.title.includes(glyphs[0])?glyphs[0]+" ":""}{event.title}</span>}
      {glyphOnly&&(media||tiny)&&<span className="text-xl">{glyphs[0]}</span>}
      {showDescription && !media && !compact && !glyphOnly && event.description && event.typography?.showDescription!==false &&
        <span className="line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{event.description}</span>}
      {!compact && <span className="block truncate text-[11px] text-muted-foreground">
        {total>1?"查看这段时间": [icon,item.source].filter(Boolean).join(" · ")}</span>}
    </span>
  </span>;
}

type Point = {x:number;y:number};
type Camera = Lens & {selected?:string};
export function StoryAxis({items,onOpen,accent,showDate=true,showDescription=true}:Props) {
  const [direction,setDirection]=useState<Direction>("horizontal");
  const [rule,setRule]=useState<Rule>("strict");
  const [panel,setPanel]=useState<Panel>(), [limit,setLimit]=useState(48);
  const [size,setSize]=useState({width:0,height:0});
  const [camera,setCamera]=useState<Camera>();
  const viewport=useRef<HTMLDivElement>(null);
  const index=useMemo(()=>indexStory(items,rule),[items,rule]);
  const frame=useMemo(()=>storyFrame(index,direction,size.width,size.height),[index,direction,size]);
  const {length,vertical,axis}=frame;
  const cameraRef=useRef<Camera>(), request=useRef<number>();
  const pointers=useRef(new Map<number,Point>());
  const gesture=useRef<{origin:Point;dragged:boolean;button?:HTMLButtonElement|null}>();
  const priorLevel=useRef<Level>();
  const inspectHeld = useCallback((button: HTMLElement) => {
    pointers.current.clear();
    gesture.current=undefined;
    button.click();
  }, []);
  useTimelineHold("[data-story-card],[data-story-group],[data-story-member]", inspectHeld);
  const {points}=index;
  const lens:Camera=camera ? {center:clamp(camera.center,frame.bounds[0],frame.bounds[1]),zoom:clamp(camera.zoom,frame.min,frame.max),selected:camera.selected} : frame.fit;
  const focused=focusStory(index,lens,lens.selected);
  const current=points[focused];
  const level=storyLevel(frame,lens.zoom,priorLevel.current);
  const bucket=frame.even?0:collisionZoom(lens.zoom);
  const groups=useMemo(()=>groupStory(index,frame,level,bucket),[index,frame,level,bucket]);
  const visible=storyWindow(index,frame,groups,lens,focused);
  const color=accent || "hsl(var(--primary))";
  const [dateEntry,setDateEntry]=useState<string>();
  const ready=size.width>0&&size.height>0;
  const cursor=frame.even?current?.date:axisXToDate(lens.center);

  useLayoutEffect(()=>{
    const element=viewport.current!;
    const measure=()=>{
      const {width,height}=element.getBoundingClientRect();
      setSize(old=>width===old.width&&height===old.height?old:{width,height});
    };
    const observer=new ResizeObserver(measure);observer.observe(element);measure();
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    priorLevel.current=level;
    if(request.current===undefined)cameraRef.current=lens;
  });
  useEffect(()=>()=>{if(request.current!==undefined)cancelAnimationFrame(request.current);},[]);
  useEffect(()=>{setPanel(undefined);},[items]);
  function update(next?:Camera) {
    if(request.current!==undefined)cancelAnimationFrame(request.current);
    request.current=undefined;
    cameraRef.current=next;
    setCamera(next);
  }
  function motion(from:number,to:number,factor=1) {
    cameraRef.current=moveStory(frame,cameraRef.current??frame.fit,from,to,factor);
    if(request.current===undefined)request.current=requestAnimationFrame(()=>{
      request.current=undefined;
      setCamera(cameraRef.current);
    });
  }
  useEffect(()=>{
    const el=viewport.current!;
    function wheel(e:WheelEvent){
      if(!index.points.length || !e.deltaY)return;
      e.preventDefault();
      const rect=el.getBoundingClientRect();
      const pos=frame.vertical?e.clientY-rect.top:e.clientX-rect.left;
      const factor=Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-440,440)*.0025);
      motion(pos,pos,factor);
    }
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[frame,index]);
  function changeRule(next:Rule){
    if(next===rule)return;
    const nextIndex=indexStory(items,next);
    const target=current&&nextIndex.indices.get(current.id);
    const nextFrame=storyFrame(nextIndex,direction,size.width,size.height);
    setRule(next);setDateEntry(undefined);
    update(target===undefined?undefined:{...nextFrame.fit,center:nextIndex.points[target].u,selected:current.id});
  }
  function step(to:number) {
    const pt=points[clamp(to,0,points.length-1)];
    if(pt)update({center:pt.u,zoom:lens.zoom,selected:pt.id});
  }
  function goDate(date:string){
    const u=datePosition(date);
    if(u!==null){setDateEntry(undefined);update({center:u,zoom:lens.zoom});}
  }
  function show(detail:Panel){setLimit(48);setPanel(detail);}
  function activate(group:Stack){
    if(group.start===group.end){onOpen(points[group.start].item.event);return;}
    const first=points[group.start],last=points[group.end];
    const zoom=Math.min(frame.max,Math.max(lens.zoom*3,96/dayWidth));
    update({center:first.u,zoom,selected:first.id});
    show({...group,title:!showDate?"所选事件":first.date===last.date?first.date:first.date+" 至 "+last.date});
  }
  function press(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0||pointers.current.size>=2||!points.length)return;
    const target=e.target as Element;
    const pos={x:e.clientX,y:e.clientY};
    if(!pointers.current.size)gesture.current={origin:pos,dragged:false,button:target.closest("button")};
    else if(gesture.current)gesture.current.dragged=true;
    pointers.current.set(e.pointerId,pos);
    if(e.currentTarget.hasPointerCapture?.(e.pointerId)===false){
      try {e.currentTarget.setPointerCapture(e.pointerId);} catch { /* Non-native synthetic pointers have no capture. */ }
    }
  }
  function drag(e:PointerEvent<HTMLDivElement>){
    const track=pointers.current, state=gesture.current;
    if(!track.has(e.pointerId)||!state)return;
    if(!state.dragged && Math.hypot(e.clientX-state.origin.x,e.clientY-state.origin.y)<5)return;
    state.dragged=true;
    const rect=e.currentTarget.getBoundingClientRect();
    const measure=()=>{
      const [a,b=a]=[...track.values()];
      return {pos:vertical?(a.y+b.y)/2-rect.top:(a.x+b.x)/2-rect.left,span:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
    };
    const from=measure();
    track.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const to=measure();
    motion(from.pos,to.pos,to.span/from.span);
  }
  function release(e:PointerEvent<HTMLDivElement>){
    if(!pointers.current.has(e.pointerId))return;
    if(e.type==="pointerup")drag(e);
    pointers.current.delete(e.pointerId);
    if(pointers.current.size)return;
    const state=gesture.current;
    gesture.current=undefined;
    if(e.type==="pointerup" && state&&!state.dragged && e.currentTarget.hasPointerCapture(e.pointerId))state.button?.click();
  }

  const choices=panel?.outside?index.outside:points;
  const count=panel?panel.end-panel.start+1:0;
  const prev=focused>0 || !!current&&current.u<lens.center;
  const next=focused<points.length-1 || !!current&&current.u>lens.center;
  const backwards=()=>step(current?.u<lens.center?focused:focused-1);
  const forwards=()=>step(current?.u>lens.center?focused:focused+1);
  const zoom=(factor:number)=>motion(length/2,length/2,factor);
  return <section data-story-axis className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
    <div className="flex shrink-0 items-center justify-between gap-1 overflow-x-auto border-b bg-card px-1 py-1 sm:px-3" role="toolbar" aria-label="浏览方式">
      <div className="flex shrink-0 items-center">
        {(["horizontal","vertical"] as const).map((value,i)=><button type="button" key={value} className={button}
          data-story-orientation={value} aria-label={i?"纵向":"横向"} title={i?"纵向":"横向"} aria-pressed={direction===value}
          onClick={()=>setDirection(value)}>{i?<ArrowUpDown size={17}/>:<ArrowLeftRight size={17}/>}<span className="hidden md:inline">{i?"纵向":"横向"}</span></button>)}
        <span className="mx-1 h-5 border-l sm:mx-2"/>
        {(["strict","even"] as const).map((value,i)=><button type="button" key={value} className={button}
          data-story-rule={value} aria-label={i?"均匀排列":"真实日期"} title={i?"按成员顺序均匀排列":"按事件真实日期定位"} aria-pressed={rule===value}
          onClick={()=>changeRule(value)}>{i?<GalleryHorizontal className="hidden sm:block" size={15}/>:<CalendarDays className="hidden sm:block" size={15}/>}
          {i?"均匀":"日期"}<span className="hidden sm:inline">{i?"排列":"比例"}</span></button>)}
      </div>
      <div className="flex shrink-0 items-center">
        <button type="button" data-story-zoom="out" aria-label="缩小" title="缩小" disabled={!current||lens.zoom<=frame.min} className={button} onClick={()=>zoom(.55)}><Minus size={17}/></button>
        <button type="button" data-story-zoom="fit" title="适配全部内容" aria-label="适配全部内容" className={button} disabled={!current} onClick={()=>update()}><Maximize size={16}/><span className="hidden sm:inline">全览</span></button>
        <button type="button" data-story-zoom="in" aria-label="放大" title="放大" disabled={!current||lens.zoom>=frame.max} className={button} onClick={()=>zoom(1.8)}><Plus size={17}/></button>
      </div>
    </div>
    <div data-story-viewport data-center={lens.center} data-zoom={lens.zoom} data-level={level} data-direction={direction} data-rule={rule}
      ref={viewport} tabIndex={0} aria-label="时间线内容，拖动平移，滚轮或双指缩放，方向键定位记录"
      className="relative min-h-0 min-w-0 flex-1 touch-none select-none overflow-hidden bg-gradient-to-b from-secondary/60 to-background outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
      onPointerDown={press} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onKeyDown={e=>{
        if(e.key==="ArrowLeft"||e.key==="ArrowUp")backwards();
        else if(e.key==="ArrowRight"||e.key==="ArrowDown")forwards();
        else if(e.key==="Home")step(0);
        else if(e.key==="End")step(points.length-1);
        else if(e.key==="+"||e.key==="=")zoom(1.8);
        else if(e.key==="-")zoom(.55);
        else if(e.key==="Enter"&&e.target===e.currentTarget&&current)onOpen(current.item.event);
        else return;
        e.preventDefault();
      }}>
      {ready&&!!points.length&&<>
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {visible.map(({group,position,edge})=>{
            const a=axisPair(vertical,position,axis),b=axisPair(vertical,position,edge);
            return <line key={group.start} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-story-link={points[group.start].id}
              stroke={color} strokeWidth={1.5} opacity=".55"/>;
          })}
          <Scale frame={frame} lens={lens} color={color} markers={visible.map(row=>row.group.start)}/>
          {visible.map(({group,position,current})=>{
            const a=axisPair(vertical,position,axis),point=points[group.start];
            return <circle key={point.id} data-story-anchor={point.id} data-day={showDate?point.date:undefined} cx={a.x} cy={a.y}
              r={current?7:5} stroke="hsl(var(--background))" strokeWidth={2} fill={color}/>;
          })}
        </svg>
        {visible.map(({group,current,point,box})=>{
          const first=points[group.start],last=points[group.end],total=group.end-group.start+1;
          const format=(date:string)=>level==="year"?date.slice(0,4):level==="month"?date.slice(0,7):date;
          const range=total===1?"":first.date===last.date?first.date:format(first.date)===format(last.date)?format(first.date):
            format(first.date)+" – "+format(last.date);
          const label = total>1 ? (showDate ? range+" · " : "")+total+" 条记录"
            : (showDate ? point.date+" · " : "")+point.title+" · "+point.item.source;
          return <button type="button" key={first.id} data-story-card={total===1?first.id:undefined} data-story-group={total>1?total:undefined}
            data-story-first={first.id} data-story-last={last.id}
            title={label} aria-label={label}
            className={"absolute overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring "+(current?"border-primary/50 ring-1 ring-primary/20":"")}
            style={box} onClick={()=>activate(group)}>
            <MainCard showDate={showDate} showDescription={showDescription} item={point.item} range={range} total={total} width={box.width} height={box.height}/>
          </button>;
        })}
        {!visible.length && <div className={"absolute rounded-xl bg-card/95 px-3 py-2 text-center text-xs shadow-sm "+(vertical?"left-1/2 top-1/2 -translate-y-1/2":"left-1/2 top-2 -translate-x-1/2")}>
          <button data-story-nearest className="py-1 text-primary" onClick={()=>step(focused)}>前往最近记录{showDate && " · "+current.date}</button>
        </div>}
      </>}
      {ready&&!points.length&&<div className="grid h-full place-content-center px-5 text-center text-sm text-muted-foreground">
        {index.outside.length?"这些记录尚无可用的轴上日期，请切换均匀排列。":"这里还没有可展示的事件。"}</div>}
    </div>
    <footer className="flex shrink-0 items-center justify-between gap-1 overflow-x-auto border-t bg-card px-1 py-0.5 sm:px-3">
      <div className="flex shrink-0 items-center">
        <button type="button" className={button} data-story-step="prev" title="上一条" aria-label="上一条" disabled={!prev} onClick={backwards}><ChevronLeft size={17}/></button>
        <button type="button" className={button} data-story-list disabled={!current}
          onClick={()=>show({start:0,end:points.length-1,title:"全部事件"})}>
          <List size={16}/>{current?focused+1:0} / {points.length}</button>
        <button type="button" className={button} data-story-step="next" title="下一条" aria-label="下一条" disabled={!next} onClick={forwards}><ChevronRight size={17}/></button>
      </div>
      {current&&<button className={button+" hidden min-w-0 shrink truncate md:block"} title="查看当前事件" data-story-current={current.id} onClick={()=>onOpen(current.item.event)}>{current.title}</button>}
      {index.outside.length>0&&<button className={button} data-story-outside onClick={()=>show({start:0,end:index.outside.length-1,outside:true,title:"未定位日期"})}>待定位 {index.outside.length}</button>}
      {current && (frame.even?showDate && <span className="shrink-0 pr-2 text-xs">{current.date||"未定日期"}</span>:
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="hidden sm:inline">按{levels[level]}浏览</span>
          <input data-story-date type="date" min="2000-01-01" max="2100-12-31" value={dateEntry??cursor??""}
            aria-label="定位日期" onChange={e=>{setDateEntry(e.target.value);goDate(e.target.value);}} onBlur={()=>setDateEntry(undefined)}
            className="h-9 w-[130px] rounded-lg border bg-background px-1 text-xs text-foreground"/>
        </label>)}
    </footer>
    {panel&&<Dialog open onOpenChange={open=>{if(!open)setPanel(undefined);}}>
      <DialogContent className="flex max-h-[88dvh] flex-col">
        <DialogHeader><DialogTitle>{panel.title}</DialogTitle>
          <DialogDescription>{count} 条记录 · {panel.outside?"日期缺失或超出 2000–2100 年，未移动原日期":"选择记录查看完整内容"}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto p-3">
          {choices.slice(panel.start,panel.start+Math.min(limit,count)).map(entry=>{
            const item="item" in entry?entry.item:entry;
            return <button type="button" key={item.event.id} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-secondary"
              data-story-member={item.event.id} onClick={()=>{
                if(!panel.outside)step(index.indices.get(item.event.id)??0);
                setPanel(undefined);onOpen(item.event);
              }}>
              {item.imageUrl&&item.event.contentType!=="text"?<img alt="" className="h-14 w-16 shrink-0 rounded-lg object-cover" src={item.imageUrl} onError={e=>{e.currentTarget.hidden=true;}}/>:
                <span className="grid h-14 w-16 shrink-0 place-items-center rounded-lg bg-secondary">{memoryGlyphs(item.event)[0]||(item.videoUrl?<Video size={20}/>:<CalendarDays size={20}/>)}</span>}
              <span className="grid min-w-0 gap-1"><span className="truncate text-xs text-muted-foreground">{showDate && (item.event.date||"待定位")+" · "}{item.source}</span>
                <span className="truncate text-sm font-medium">{item.event.title}</span></span>
            </button>;
          })}
          {count>limit&&<button className={button+" w-full"} onClick={()=>setLimit(n=>n+48)}>查看更多</button>}
        </div>
      </DialogContent>
    </Dialog>}
  </section>;
}
