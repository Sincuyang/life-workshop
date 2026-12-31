import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff, Maximize, Minus, Plus, Scan } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { useAppStore } from "../../store";
import { localDateValue } from "../../lib/localDate";
import { fontFamilies } from "../../presentations";
import type { ImportantEventRecord, MemoryLayout, PresentationRecord, RopeStyle, TimelineEvent } from "../../types";
import { axisXToDate } from "./coords";
import { resolveEventMedia } from "./eventMedia";
import { bindMemoryGestures, MemoryCamera } from "./memoryCamera";
import { ShowcasePosition } from "./ShowcasePosition";
import { DockTools } from "./TimelineDock";
import { clamp, datePosition, memoryMetrics, nearest, splitRows, type MemoryItem } from "./memoryProjection";
import { MemoryLane, memoryGlyphs } from "./MemoryLane";
import { RopeFields } from "./MemorySettings";
import "./memoryTimeline.css";

interface Props {
  events: TimelineEvent[];
  important: ImportantEventRecord[];
  config: MemoryLayout;
  scheme: PresentationRecord;
  change: (config:MemoryLayout)=>void;
  quiet: boolean;
  setQuiet: (v:boolean)=>void;
  paused: boolean;
  anchor?: {current?:string};
}
type Panel = {kind:"date"} | {kind:"list";items:MemoryItem[]} | {kind:"detail";item:MemoryItem} |
  {kind:"row";key:string;name:string;patch:Partial<RopeStyle>};

export function MemoryTimeline(props:Props){
  const {events,config,scheme,change,quiet,setQuiet,paused,anchor}=props;
  // The parent filters important events on every store notification. Rebuilding
  // the same rows here would dispose the camera halfway through a gesture.
  const selectImportant=useShallow((p:Props)=>p.config.includeImportant?p.important:undefined);
  const important=selectImportant(props);
  const stage=useRef<HTMLDivElement>(null);
  const assets=useAppStore(s=>s.assets), urls=useAppStore(s=>s.assetUrls);
  const refs=useAppStore(s=>s.assetRefs), all=useAppStore(s=>s.events);
  const {content,background}=scheme.display!;
  const [request,setPanel]=useState<Panel|null>(null);
  const [page,setPage]=useState(0);
  const [notice,setNotice]=useState("");
  const [size,setSize]=useState({width:0,height:0});
  const [,paint]=useReducer((v:number)=>v+1,0);
  const gestures=useRef<ReturnType<typeof bindMemoryGestures>>();
  const previous=useRef<MemoryCamera>();
  const items=useMemo(()=>{
    const covers = new Map(assets.map(asset => [asset.id, asset]));
    const list:MemoryItem[]=events.map(event=>({
      id:"event:"+event.id,date:event.date,u:datePosition(event.date),title:event.title,
      text:content.showDescription ? event.description : "",kind:event.category||"记录",
      important:["anniversary","milestone","deadline","countdown"].includes(event.eventType||""),
      ...(content.showImages?{
        ...resolveEventMedia(event,assets,urls,covers),glyphs:memoryGlyphs(event),
        glyphOnly:event.eventType==="activity" && event.specialConfig?.display==="图形",
      }:{}),
    }));
    if(important)for(const e of important)list.push({
      id:"important:"+e.id,date:e.startDate,u:datePosition(e.startDate),title:e.title,text:content.showDescription ? e.description : "",kind:"重要事项",important:true
    });
    if(config.includeUnplaced&&content.showImages){
      const used=new Set([...refs.map(ref=>ref.assetId),...all.map(e=>e.coverAssetId)]);
      for(const a of assets)if(!a.eventId&&!used.has(a.id)&&(a.kind==="image"||a.kind==="video")){
        list.push({id:"asset:"+a.id,date:"",u:null,title:a.name,text:"",kind:a.kind==="image"?"照片":"视频",
          imageUrl:a.kind==="image"?urls[a.id]:undefined,videoUrl:a.kind==="video"?urls[a.id]:undefined});
      }
    }
    return list.sort((a,b)=>(a.u??Infinity)-(b.u??Infinity));
  },[events,important,assets,urls,refs,all,config.includeUnplaced,content.showImages,content.showDescription]);
  // Details must follow replacement URLs. A cached item can refer to a
  // retired object URL after a media edit, restore or cross-tab refresh.
  const panel=useMemo<Panel|null>(()=>{
    if(request?.kind==="detail"){
      const item=items.find(i=>i.id===request.item.id);
      return item?{kind:"detail",item}:null;
    }
    if(request?.kind==="list"){
      const byId=new Map(items.map(i=>[i.id,i]));
      const current=request.items.flatMap(i=>byId.get(i.id)??[]);
      return current.length?{kind:"list",items:current}:null;
    }
    return request;
  },[request,items]);
  useLayoutEffect(()=>{
    if(request&&!panel)setPanel(null);
    if(panel?.kind==="list" && page*40>=panel.items.length)setPage(0);
  },[request,panel,page]);
  const rows=useMemo(()=>splitRows(items,config),[items,config]);
  const m=useMemo(()=>memoryMetrics(size.width,Math.max(90,size.height),config),[size,config]);
  const cam=useMemo(()=>{
    const old=previous.current;
    const target=old?.m.width ? old.row?.items[old.index]?.id : undefined;
    const next=new MemoryCamera(rows,m,config.linked,target);
    if(old?.m.width&&old.m.strict===m.strict&&old.m.wall===m.wall&&old.m.bottom===m.bottom){
      const saved=new Map(old.rows.map((r,i)=>[r.key,old.lenses[i]]));
      next.rows.forEach((row,i)=>{
        const lens=saved.get(row.key);
        if(!lens)return;
        const zoom=m.strict?lens.zoom:lens.zoom*m.pitch/old.m.pitch;
        next.lenses[i]=next.frame(i,{center:lens.center,zoom});
      });
      if(next.row&&saved.has(next.row.key)){
        next.scroll=clamp(old.scroll*m.rowHeight/old.m.rowHeight,0,next.maxScroll);
        const keep=old.focus!==undefined ? next.focus : undefined;
        if(keep!==undefined && m.wall){
          const top=next.active*m.rowHeight-next.scroll;
          if(top<0 || top+Math.min(m.rowHeight,m.height)>m.height)next.reveal(next.active);
        }
        next.set(keep===undefined?next.lens:{...next.lens,center:keep},keep);
      }
    }
    return next;
  },[rows,m,config.linked]);
  useLayoutEffect(()=>{previous.current=cam;},[cam]);
  useLayoutEffect(()=>{
    const element=stage.current!;
    const measure=()=>{
      const width=element.clientWidth,height=element.clientHeight;
      setSize(old=>old.width===width&&old.height===height?old:{width,height});
    };
    // Fit and zoom can be invoked before the first observer notification.
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    if(!cam.row||paused||panel)return;
    const binding=bindMemoryGestures(stage.current!,cam,paint);
    gestures.current=binding;
    return ()=>binding.dispose();
  },[cam,paused,panel]);
  useEffect(()=>{
    if(!notice)return;
    const id=window.setTimeout(()=>setNotice(""),2600);
    return ()=>window.clearTimeout(id);
  },[notice]);
  const pending=useMemo(()=>items.filter(e=>e.u===null).length,[items]);
  const r=cam.row,c=cam.lens;
  // Keep the slider tied to the active row. Even spacing has zoom-dependent edge insets.
  const first=r?cam.frame(cam.active,{zoom:c.zoom,center:m.strict?r.items[0].u!:0}).center:0;
  const last=r?cam.frame(cam.active,{zoom:c.zoom,center:m.strict?r.items[r.items.length-1].u!:r.items.length-1}).center:0;
  const browsed = useRef(false);
  useLayoutEffect(()=>{
    // Initial fit has a geometric centre, but no user-selected starting point.
    if (anchor && browsed.current) anchor.current = r?.items[cam.index]?.id;
    return ()=>{ if (anchor) anchor.current=undefined; };
  });
  const date=r?(m.strict?axisXToDate(c.center):r.items[cam.index].date):"";
  const stop=()=>gestures.current?.stop();
  function locate(item:MemoryItem){
    browsed.current=true;
    stop();setPanel(null);
    if(m.strict&&item.u===null){
      setNotice("未定日期的素材请切换到均匀排列查看");return;
    }
    const i=rows.findIndex(row=>row.items.includes(item));
    if(i<0)return;
    cam.reveal(i);
    const center=m.strict?item.u!:cam.row.items.indexOf(item);
    cam.set({...cam.lens,center},m.strict?undefined:center);paint();
  }
  function jump(value:string){
    browsed.current=true;
    stop();setPanel(null);
    const u=datePosition(value);
    if(u===null||!rows.length)return;
    const dated=items.slice(0,items.length-pending);
    if(!dated.length){setNotice("没有已标注日期的内容");return;}
    const closest=dated[nearest(dated,u,true)];
    if(!m.strict){
      locate(closest);
      if(closest.date!==value)setNotice("等距排列 · 已定位最近记录 "+closest.date);
      return;
    }
    const i=rows.findIndex(row=>row.items.includes(closest));
    if(i>=0)cam.reveal(i);
    cam.set({...cam.lens,center:u});paint();
  }
  function step(d:number){
    if(!r)return;
    let i=cam.index;
    if(!m.strict||(r.items[i].u!-c.center)*d<=0)i+=d;
    if(r.items[i])locate(r.items[i]);
    else{
      const row=rows[cam.active+d];
      if(row)locate(row.items[d>0?0:row.items.length-1]);
      else setNotice(d>0?"已到末尾":"已到开头");
    }
  }
  function fit(i:number){
    stop();cam.reveal(i);
    const list=cam.row.items;
    const a=m.strict?list[0].u!:0,b=m.strict?list[list.length-1].u!:list.length-1;
    const zoom=m.strict?(m.width-m.card-24)/Math.max(.01,b-a):Math.min(m.max,(m.width-12)/(list.length-1+m.lanes));
    if(!m.strict&&zoom<m.min)setNotice("已到清晰浏览的最小尺寸，左右拖动查看更多");
    cam.set({zoom:b===a?m.initial:zoom,center:(a+b)/2});paint();
  }
  function zoom(value:number){stop();cam.zoom(value);paint();}
  const stepZoom=m.strict?1.5:1.16;
  function directory(list:MemoryItem[]){setPage(0);setPanel({kind:"list",items:list});}
  async function full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{setQuiet(true);setNotice("浏览器未允许全屏，已收起控件");}
  }
  const start=Math.floor(cam.scroll/m.rowHeight);
  const end=Math.min(rows.length,Math.ceil((cam.scroll+m.height)/m.rowHeight));
  return <div className="mw" data-memory-layout={config.mode} data-rule={config.rule} data-quiet={quiet}
    data-scenery={background.type==="theme"?scheme.theme:undefined} style={{fontFamily:fontFamilies[scheme.fontFamily]}}>
    {!quiet&&<DockTools><div className="mw-header">
      <div className="mw-segment">
        <button aria-pressed={m.strict} onClick={()=>change({...config,rule:"strict"})}>严格时间比例</button>
        <button aria-pressed={!m.strict} onClick={()=>change({...config,rule:"even"})}>均匀排列</button>
      </div>
      <button className="mw-date" onClick={()=>setPanel({kind:"date"})} title="前往日期">{date?date.replace(/-/g," . "):"未定日期"} ›</button>
      <small>{m.wall&&r?r.label+" · ":""}{m.strict?"按日期定位":r?"第 "+(cam.index+1)+" / "+r.items.length+" 条 · 等距非日历":"暂无记录"}{m.strict&&pending?" · 未定位 "+pending+" 条":""}</small>
    </div></DockTools>}
    <div ref={stage} onPointerDownCapture={()=>{browsed.current=true;}} onWheelCapture={()=>{browsed.current=true;}}
      onKeyDownCapture={()=>{browsed.current=true;}} className="mw-stage" data-memory-stage tabIndex={0} aria-label="拖动浏览，滚轮或双指缩放"
      onKeyDown={e=>{
        if(e.key==="ArrowRight"||e.key==="ArrowLeft")step(e.key==="ArrowRight"?1:-1);
        if(e.key==="Escape")setQuiet(false);
        if(c&&(e.key==="+"||e.key==="-"))zoom(c.zoom*(e.key==="+"?stepZoom:1/stepZoom));
      }}>
      {size.width>0&&rows.slice(start,end).map((row,idx)=>{
        const i=idx+start;
        return <MemoryLane key={row.key} row={row} active={i===cam.active} focus={i===cam.active?cam.focus:undefined} lens={cam.lenses[i]} top={i*m.rowHeight-cam.scroll}
          m={m} config={config} scheme={scheme} onFit={()=>fit(i)}
          onStyle={()=>setPanel({kind:"row",key:row.key,name:row.label,patch:config.rows[row.key]??{}})}
          onOpen={(a,b)=>a===b?setPanel({kind:"detail",item:row.items[a]}):directory(row.items.slice(a,b+1))}/>;
      })}
      {!r&&<p className="mw-empty">{pending?"这些内容没有日期，请切换到均匀排列。":"当前筛选下没有记录"}</p>}
      {cam.maxScroll>0&&<i className="mw-scroll" style={{height:Math.max(12,m.height*m.height/(m.height+cam.maxScroll)),
        top:(m.height-Math.max(12,m.height*m.height/(m.height+cam.maxScroll)))*cam.scroll/cam.maxScroll}}/>}
    </div>
    {notice&&<div className="mw-notice" role="status">{notice}</div>}
    {quiet?<button className="mw-show" aria-label="显示控件" onClick={()=>setQuiet(false)}><Eye/></button>:<DockTools>
      {r && <ShowcasePosition onDate={() => setPanel({kind:"date"})} start={first} end={last} position={c.center}
        label={m.strict?date:`第 ${cam.index+1} 条，共 ${r.items.length} 条`} seek={center=>{
          browsed.current=true;
          stop();
          cam.set({center,zoom:c.zoom});
          paint();
        }}/>}
      <div className="mw-controls">
        <div><button title="今天" onClick={()=>jump(localDateValue())}><CalendarDays/><span>今天</span></button>
          <button title="适配本行" disabled={!r} onClick={()=>fit(cam.active)}><Scan/></button></div>
        <div><button title="缩小" disabled={!c||c.zoom<=m.min} onClick={()=>zoom(c.zoom/stepZoom)}><Minus/></button>
          <input aria-label="展示缩放" type="range" min={0} max={1000} disabled={!c} value={c&&m.min>0?Math.round(1000*Math.log(c.zoom/m.min)/Math.log(m.max/m.min)):0}
            onChange={e=>zoom(m.min*(m.max/m.min)**(+e.target.value/1000))}/>
          <button title="放大" disabled={!c||c.zoom>=m.max} onClick={()=>zoom(c.zoom*stepZoom)}><Plus/></button></div>
        <div><button title="上一条" onClick={()=>step(-1)}><ChevronLeft/></button>
          <button title="目录" onClick={()=>directory(items)}><BookOpen/><span>{items.length} 条</span></button>
          <button title="下一条" onClick={()=>step(1)}><ChevronRight/></button></div>
        <div><button title="全屏" onClick={full}><Maximize/></button>
          <button title="隐藏控件" onClick={()=>setQuiet(true)}><EyeOff/></button></div>
      </div>
    </DockTools>}
    <Dialog open={!!panel} onOpenChange={v=>{if(!v)setPanel(null);}}>
      {panel&&<DialogContent className="max-h-[87dvh] overflow-auto p-5" onKeyDown={e=>e.stopPropagation()}>
        <DialogTitle className="break-words pr-10">{panel.kind==="row"?panel.name+" · 本行样式":panel.kind==="date"?"前往日期":panel.kind==="list"?"记录目录":panel.item.title}</DialogTitle>
        <DialogDescription>{panel.kind==="detail"?[content.showDate?panel.item.date||"未定日期":"",panel.item.kind].filter(Boolean).join(" · "):panel.kind==="row"?"仅调整这一行，完成后可在展示方案中保存。":m.strict?"按真实日期定位":"等距排列，指定日期时定位到最近记录"}</DialogDescription>
        {panel.kind==="date"&&<form className="flex gap-2 pt-4" onSubmit={e=>{e.preventDefault();jump(String(new FormData(e.currentTarget).get("date")));}}>
          <input className="min-w-0 flex-1 rounded-xl border bg-background px-2" type="date" name="date" required min="2000-01-01" max="2100-12-31" defaultValue={date||localDateValue()}/>
          <Button type="submit">前往</Button></form>}
        {panel.kind==="detail"&&<>
          {content.showImages && !!panel.item.glyphs?.length && <div className="mw-detail-glyphs">{panel.item.glyphs.join(" ")}</div>}
          {panel.item.imageUrl&&<img src={panel.item.imageUrl} alt={panel.item.title} className="mt-3 max-h-[56dvh] w-full object-contain"/>}
          {panel.item.videoUrl&&<video src={panel.item.videoUrl} controls playsInline className="mt-3 max-h-[56dvh] w-full"/>}
          {content.showDescription&&<p className="my-4 whitespace-pre-wrap break-words">{panel.item.text}</p>}
          <Button onClick={()=>locate(panel.item)}>定位此条</Button>
        </>}
        {panel.kind==="list"&&<>
          {panel.items.slice(page*40,page*40+40).map(item=><button key={item.id} className="flex min-h-11 w-full items-center justify-between gap-3 border-b py-2 text-left" onClick={()=>setPanel({kind:"detail",item})}>
            <span className="truncate">{content.showImages && item.glyphs?.[0]} {item.title}</span>{content.showDate&&<small className="shrink-0">{item.date||"未定日期"}</small>}
          </button>)}
          {panel.items.length>40&&<div className="flex justify-between pt-3"><Button disabled={!page} onClick={()=>setPage(page-1)}>上一页</Button>
            <Button disabled={(page+1)*40>=panel.items.length} onClick={()=>setPage(page+1)}>下一页</Button></div>}
        </>}
        {panel.kind==="row"&&<div className="mw-settings">
          <RopeFields style={{...config.rope,...panel.patch}} update={patch=>setPanel({...panel,patch:{...panel.patch,...patch}})}/>
          <div className="flex justify-end gap-3 pt-3">
            <Button variant="secondary" onClick={()=>{const rows={...config.rows};delete rows[panel.key];change({...config,rows});setPanel(null);}}>跟随整墙</Button>
            <Button onClick={()=>{change({...config,rows:{...config.rows,[panel.key]:panel.patch}});setPanel(null);}}>应用到本行</Button>
          </div>
        </div>}
      </DialogContent>}
    </Dialog>
  </div>;
}
