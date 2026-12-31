import {useEffect,useMemo,useRef,useState} from "react";
import {Palette,Play,Pause,ChevronLeft,ChevronRight} from "lucide-react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "./ui/dialog";
import {useAppStore} from "../store";
import {db,createId} from "../db";
import {usePeople} from "./BondBook";
import {useTodayKey} from "../lib/useTodayKey";
import {usePlaybackHistory} from "../features/timeline/sessionSource";
import {playbackOriginal} from "../lib/memory/session";
import {boardHistory,type BoardPlaybackItem,artPlaybackItems,collagePhotos,type ArtContent} from "./artPlayback";
import {localDateValue} from "../lib/localDate";
import type {TimelineEvent,ImportantEventRecord} from "../types";
import {ArtScene} from "./ArtScene";
import {preset,shapes,modes,textures,markers,finishes,themes,lanes,usesDynamicNodeColors,type Art,type ArtItem,type ArtNode} from "../lib/axisArt";
import "./artDesk.css";

import { portableArt, type Library, type Scheme, type SavedArt } from "./ArtLibrary";
import { buildMemoryPlaybackPlan, formatMemoryPlaybackTime, locateMemoryPlayback, memoryPlaybackStartForItem, type MemoryPlaybackMode } from "../lib/memoryPlayback";
const stages=["#f7ce72","#abd674","#74c4eb","#5466bd","#9b75d1","#ed865e","#187a7a","#a97954"];
const tabs=["主题","形状","色彩","材质","节点"];
const pageSize=6;

function Range({label,value,min=0,max=100,change}:{label:string;value:number;min?:number;max?:number;change:(v:number)=>void}){
 return <label>{label}<input type="range" aria-label={label} value={value} min={min} max={max} onChange={e=>change(+e.target.value)}/><output>{value}</output></label>
}
function Options({values,value,change}:{values:string[];value:number;change:(v:number)=>void}){
 return <div className="art-options">{values.map((label,i)=><button key={label} aria-pressed={value===i} onClick={()=>change(i)}>{label}</button>)}</div>
}
export function usePhotoPalette(url?:string){
 const [colors,set]=useState<string[]>([]);
 useEffect(()=>{
  set([]);if(!url||!url.startsWith("blob:"))return;
  const img=new Image();
  img.onload=()=>{
   const canvas=document.createElement("canvas");canvas.width=48;canvas.height=18;
   const ctx=canvas.getContext("2d");if(!ctx)return;
   ctx.drawImage(img,0,0,48,18);
   const palette=Array.from({length:6},(_,i)=>{
    const data=ctx.getImageData(i*8,0,8,18).data;
    const rgb=[0,0,0];
    for(let j=0;j<data.length;j+=4)for(let k=0;k<3;k++)rgb[k]+=data[j+k];
    return "#"+rgb.map(n=>Math.round(n/144).toString(16).padStart(2,"0")).join("");
   });
   set(palette);
  };
  img.src=url;return ()=>{img.onload=null};
 },[url]);
 return colors;
}
export function ArtDesk({events,important,content,close,openItem,source,boardItems,includeReminders=false,onShow,initialArt,onApply}:{content?:ArtContent;initialArt?:Art;onApply?:(art:Art)=>void;source?:SavedArt;boardItems?:BoardPlaybackItem[];includeReminders?:boolean;onShow?:(entry:Scheme)=>Promise<void>;events:TimelineEvent[];important:ImportantEventRecord[];close:()=>void;openItem:(id:string,source?:"event"|"important")=>void}){
 const collection=useAppStore(s=>s.activeCollectionId),rawUrls=useAppStore(s=>s.assetUrls),assets=useAppStore(s=>s.assets);
 const {people}=usePeople();
 const key="axis.art.v1."+collection;
 const today=useTodayKey();
 const [reminders,setReminders]=useState(includeReminders);
 const all=useAppStore(s=>s.events);
 const scope=useMemo(()=>{
  if(!boardItems)return events;
  const ids=new Set(boardItems.map(item=>item.source?.type==="event"?item.source.id:undefined));
  return all.filter(e=>ids.has(e.id));
 },[events,boardItems,all]);
 const history=usePlaybackHistory(scope,today);
 const photos=useMemo(()=>assets.filter(a=>a.kind==="image"&&playbackOriginal(a,today)),[assets,today]);
 const urls=useMemo(()=>Object.fromEntries(photos.map(a=>[a.id,rawUrls[a.id]])),[photos,rawUrls]);
 const sources=useMemo(()=>({events,important,collection,assets,urls,people,content,today}),
  [events,important,collection,assets,urls,people,content,today]);
 const items=useMemo(()=>boardItems?boardHistory(boardItems,history,assets,today):
  artPlaybackItems({...sources,events:history,important:reminders?important:[]}),[boardItems,history,assets,today,sources,reminders,important]);
 const showImages=content?.showImages!==false;
 const [lib,setLib]=useState<Library>({chosen:"",list:[]}),[ready,setReady]=useState(false);
 const [draft,setArt]=useState<Art>(()=>initialArt ?? preset(0)),[title,name]=useState("我的时间线"),[active,setActive]=useState("");
 const [tab,setTab]=useState(0),[index,seek]=useState(0),[playing,play]=useState(false),[single,only]=useState(false);
 const [playMode,setPlayMode]=useState<MemoryPlaybackMode>("single"),[elapsed,setElapsed]=useState(0),[ended,setEnded]=useState(false);
 const elapsedRef=useRef(0);
 const art=source ? (boardItems || source.source!==collection ? portableArt(source.art) : source.art) : draft;
 const [viewOnly,read]=useState(!!source),[status,report]=useState(""),[saving,busy]=useState(false);
 const [planId,designPlan]=useState("");
 const previewOrigin=useRef<string>();
 function toggleDraftPreview(){
   play(false);
   if(!viewOnly)previewOrigin.current=items[index]?.id;
   else {
     const original=items.findIndex(item=>item.id===previewOrigin.current);
     if(original>=0)go(original);
     previewOrigin.current=undefined;
   }
   // Future-node design remains selected in the editor but is never played as history.
   read(!viewOnly);
 }
 const editingNodes=!viewOnly&&!playing&&tab===4;
 const plans=useMemo(()=>editingNodes?artPlaybackItems(sources,"futureDesign"):[],[editingNodes,sources]);
 const plan=plans.find(item=>item.id===planId);
 const page=Math.floor(index/pageSize),start=page*pageSize,visible=plan?[plan]:items.slice(start,start+pageSize);
 const playbackPlan=useMemo(()=>buildMemoryPlaybackPlan(items,playMode),[items,playMode]);
 const playback=locateMemoryPlayback(playbackPlan,elapsed);
 const playbackFrame=playback?.frame;
 const playbackItems=useMemo(()=>new Map(playbackFrame?.itemIds.flatMap(id=>{const item=items.find(candidate=>candidate.id===id);return item?[[id,item] as const]:[]})??[]),[items,playbackFrame]);
 const playbackPhotos=useMemo(()=>boardItems?[...playbackItems.values()].filter(item=>item.photo):collagePhotos(playbackItems.values()),[boardItems,playbackItems]);
 const current=plan??items[index],individual=single&&current;
 const captionItem=playbackItems.size?[...playbackItems.values()][0]:current;
 const reminderId=(captionItem as (ArtItem & {reminderId?:string}) | undefined)?.reminderId;
 const node={...art.node,...(individual?art.overrides[current.id]:{})};
 const sample=usePhotoPalette(showImages?urls[art.photo]:undefined);
 const emptyHistory=viewOnly&&!visible.length;
 function choose(s:Scheme){
   setActive(s.id);setArt(s.art);name(s.name);report("");play(false);elapsedRef.current=0;setElapsed(0);setEnded(false);
 }
 useEffect(()=>{
  if(source || initialArt)return;
  let live=true;
  Promise.all([db.settings.get(key),db.settings.get("lifeBirthday")]).then(([row,birth])=>{
   if(!live)return;
   const library=row?.value as Library|undefined;
   if(library?.list?.length){
    setLib(library);choose(library.list.find(s=>s.id===library.chosen)??library.list[0]);
   }else if(birth?.value)setArt({...preset(0),birth:Number(String(birth.value).slice(0,4))||2000});
   setReady(true);
  }).catch(()=>report("无法读取方案，请关闭后重试"));
  return ()=>{live=false};
 },[key,source,initialArt]);
 function setClock(value:number){const next=Math.max(0,Math.min(playbackPlan.totalMs,Number.isFinite(value)?value:0));elapsedRef.current=next;setElapsed(next)}
 function clock(ms:number,keepPlaying=false){setClock(ms);setEnded(ms>=playbackPlan.totalMs&&playbackPlan.totalMs>0);if(!keepPlaying)play(false)}
 const playbackKey=playMode+"|"+playbackPlan.frames.map(frame=>frame.id).join("|");
 useEffect(()=>{
  play(false);elapsedRef.current=0;setElapsed(0);setEnded(false);
  const first=playbackPlan.frames[0]?.itemIds[0],i=items.findIndex(item=>item.id===first);
  if(i>=0)seek(i);else if(index>=items.length)seek(0);
 },[playbackKey]);
 useEffect(()=>{
  if(!playbackFrame)return;
  const first=playbackFrame.itemIds[0],i=items.findIndex(item=>item.id===first);
  if(i>=0&&i!==index&&!playbackFrame.itemIds.includes(items[index]?.id))seek(i);
 },[playbackFrame?.id]);
 useEffect(()=>{
  if(!playing||!playbackPlan.totalMs)return;
  let frame=0,last=performance.now();
  const tick=(now:number)=>{
   const next=Math.min(playbackPlan.totalMs,elapsedRef.current+Math.max(0,now-last));last=now;elapsedRef.current=next;setElapsed(next);
   if(next>=playbackPlan.totalMs){setEnded(true);play(false);return}
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
 },[playing,playbackPlan.totalMs]);
 function change(v:Partial<Art>){setArt(a=>({...a,...v}));report("")}
 function editNode(patch:Partial<ArtNode>){
  if(individual)change({overrides:{...art.overrides,[current.id]:{...art.overrides[current.id],...patch}}});
  else change({node:{...art.node,...patch}});
 }
 async function save(copy:boolean,show=false){
  if(!title.trim()||saving||!ready)return;
  const entry={id:copy||!active?createId("style"):active,name:title.trim(),art};
  busy(true);
  try{
   const next=await db.transaction("rw",db.settings,async()=>{
    const row=await db.settings.get(key);
    const before=(row?.value as Library|undefined)?.list??[];
    const data={list:[entry,...before.filter(s=>s.id!==entry.id)],chosen:entry.id};
    await db.settings.put({key,value:data});return data;
   });
   setLib(next);setActive(entry.id);report("已保存，可在展示方案中导入");
   if(show)await onShow?.(entry);
  }catch{report("保存失败，请检查本机存储空间")}
  finally{busy(false)}
 }
 function theme(i:number){
  const base=preset(i);
  setArt({...base,birth:art.birth,photo:art.photo,points:art.points});
  setActive("");name(themes[i][1]);report("");only(false);
 }
 function go(i:number){const item=items[Math.max(0,Math.min(items.length-1,i))];if(!item)return;seek(Math.max(0,Math.min(items.length-1,i)));clock(memoryPlaybackStartForItem(playbackPlan,item.id))}
 function togglePlayback(){
  if(playing){play(false);return}
  if(!playbackPlan.frames.length)return;
  if(ended||elapsedRef.current>=playbackPlan.totalMs){elapsedRef.current=0;setElapsed(0);setEnded(false);const first=playbackPlan.frames[0].itemIds[0],i=items.findIndex(item=>item.id===first);if(i>=0)seek(i)}
  play(true);
 }
 function seekPlayback(value:number){
  const at=Math.max(0,Math.min(playbackPlan.totalMs,value));clock(at);
  const target=locateMemoryPlayback(playbackPlan,at)?.frame.itemIds[0],i=items.findIndex(item=>item.id===target);if(i>=0)seek(i);
 }
 function stepPlayback(direction:number){
  if(!playback)return;const target=playbackPlan.frames[playback.frameIndex+direction];if(!target)return;
  clock(target.startMs);const i=items.findIndex(item=>item.id===target.itemIds[0]);if(i>=0)seek(i);
 }
 function changePlayMode(next:MemoryPlaybackMode){if(next===playMode)return;play(false);elapsedRef.current=0;setElapsed(0);setEnded(false);setPlayMode(next);seek(0)}
 function stop(i:number,v:Partial<Art["stops"][number]>){
  change({stops:art.stops.map((s,j)=>j===i?{...s,...v}:s)});
 }
 return <Dialog open onOpenChange={v=>{if(!v)close()}}>
  <DialogContent className="art-desk w-[min(1440px,calc(100vw-20px))]" onKeyDown={e=>e.stopPropagation()}>
   <header><DialogTitle style={source?{minWidth:0,overflow:"hidden",textOverflow:"ellipsis"}:undefined}><Palette size={19}/>{source ? source.name : "时间轴设计"}</DialogTitle>
    <DialogDescription className="sr-only">实时预览当前栏目筛选后的事件。保存方案不改变日期和卡片位置。</DialogDescription>
    {source ? <button onClick={close}>返回</button> : <>
    {!initialArt&&<select disabled={viewOnly} aria-label="切换美术方案" value={active} onChange={e=>{const s=lib.list.find(t=>t.id===e.target.value);if(s)choose(s)}}>
     <option value="" disabled>我的方案 · {lib.list.length}</option>{lib.list.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
    </select>}
    <button data-art-draft-preview onClick={toggleDraftPreview}>{viewOnly?"返回编辑":"预览草稿"}</button></>}
   </header>
   <div className={"art-main"+(viewOnly?" reading":"")}>
    <section className="art-view">
     <div className="art-scroll">{emptyHistory?
      <p data-art-playback-empty role="status" className="p-6 text-center text-muted-foreground">{boardItems?"这件作品还没有可播放的内容":"当前范围没有可播放的历史回忆"}</p>:
      <ArtScene art={art} items={visible} selected={current?.id||""} select={id=>{if(!plan)go(items.findIndex(e=>e.id===id))}}
       edit={!viewOnly&&tab===1} change={change} assets={showImages?urls:{}} sample={showImages?sample:[]}/>}</div>
     {plan?<div className="art-controls">仅设计未来节点，不参与回忆<button onClick={()=>designPlan("")}>返回回忆</button></div>:<>
     <div className="art-controls">
      <button aria-label="上一条" data-playback-prev disabled={!playback||playback.frameIndex<=0} onClick={()=>stepPlayback(-1)}><ChevronLeft size={17}/></button>
      <button data-playback-toggle disabled={!playbackPlan.frames.length} onClick={togglePlayback}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?"暂停":ended?"重新播放":elapsed>0?"继续":"播放回忆"}</button>
      <button aria-label="下一条" data-playback-next disabled={!playback||playback.frameIndex>=playbackPlan.frames.length-1} onClick={()=>stepPlayback(1)}><ChevronRight size={17}/></button>
      <button disabled={!items.length} onClick={()=>{
       const i=items.findIndex(e=>e.date>=localDateValue());go(i<0?items.length-1:i);
      }}>今天</button>
      <select aria-label="回忆播放方式" data-playback-mode value={playMode} onChange={event=>changePlayMode(event.target.value as MemoryPlaybackMode)}><option value="single">逐条播放</option><option value="week">按周拼贴</option></select>
      {!boardItems&&!!important.length&&<button type="button" aria-pressed={reminders} onClick={()=>setReminders(v=>!v)}>{reminders?"移除提醒":"加入提醒"}</button>}
      <span data-playback-counter>{playback?playback.frameIndex+1+" / "+playbackPlan.frames.length:viewOnly?"0 / 0":"示例"}</span>
     </div>
     {playbackFrame&&<div className="memory-playback-bar" data-memory-playback={playMode} data-playback-state={playing?"playing":ended?"ended":elapsed>0?"paused":"idle"} data-playback-frame={playbackFrame.id} data-playback-date={playbackFrame.dateLabel}>
      <div className="memory-playback-heading"><b><time data-playback-date dateTime={playbackFrame.dateStart||undefined}>{playbackFrame.dateLabel}</time></b><span>{playback?Math.round(playback.overallProgress*100):0}%</span></div>
      <input data-playback-progress type="range" aria-label="回忆播放进度" min={0} max={playbackPlan.totalMs} step={10} value={Math.min(elapsed,playbackPlan.totalMs)} aria-valuetext={playbackFrame.dateLabel+" · "+Math.round((playback?.frameProgress??0)*100)+"%"} onChange={event=>seekPlayback(Number(event.target.value))}/>
      <div className="memory-playback-time"><span data-playback-elapsed>{formatMemoryPlaybackTime(Math.min(elapsed,playbackPlan.totalMs))}</span><span>{formatMemoryPlaybackTime(playbackPlan.totalMs)}</span></div>
     </div>}
     {captionItem&&playbackFrame&&<div className={"art-caption"+(playMode==="week"?" has-collage":"")} data-playback-caption data-playback-frame={playbackFrame.id} data-playback-date={playbackFrame.dateLabel}>
      {playMode==="week"?<div className="memory-week-collage" data-week-collage data-date-start={playbackFrame.dateStart} data-date-end={playbackFrame.dateEnd} data-photo-count={playbackPhotos.length}>
       {playbackPhotos.length?playbackPhotos.map(item=><figure key={item.id} data-week-photo={item.id}><img src={item.photo} alt={item.title}/><figcaption><time>{item.date}</time><span>{item.title}</span></figcaption></figure>):<p>这一周没有照片，保留文字回忆。</p>}
      </div>:playbackPhotos[0]?.photo?<img className="memory-playback-photo" data-playback-photo src={playbackPhotos[0].photo} alt={captionItem.title}/>:null}
      <div className="memory-caption-copy"><b><time dateTime={playbackFrame.dateStart||undefined}>{playbackFrame.dateLabel}</time>　{captionItem.title}</b><p>{captionItem.note}</p></div>
      {!boardItems&&!initialArt&&<button onClick={()=>openItem(reminderId??captionItem.id,reminderId?"important":"event")}>打开记录</button>}
     </div>}
     </>}
     </section>
    {!viewOnly&&<section className="art-tools">
     <nav>{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>{designPlan("");setTab(i)}}>{t}</button>)}</nav>
     <div className="art-settings">
      {tab===0&&<>
       <div className="art-themes">{themes.map(([icon,label,bg,a,b],i)=><button key={label} aria-pressed={art.theme===i} onClick={()=>theme(i)}>
        <span style={{background:bg}}><i style={{background:`linear-gradient(90deg,${a},${b})`}}/>{icon}</span>{label}</button>)}</div>
       <label>背景色<input type="color" value={art.bg} onChange={e=>change({bg:e.target.value})}/></label>
       <label>背景照片<select value={art.photo} onChange={e=>change({photo:e.target.value})}><option value="">无</option>{photos.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
       <label>自动适配背景<input type="checkbox" checked={art.adapt} onChange={e=>change({adapt:e.target.checked})}/></label>
      </>}
      {tab===1&&<>
       <Options values={shapes} value={art.shape} change={shape=>change({shape})}/>
       <Range label="弯曲程度" value={art.bend} change={bend=>change({bend})}/>
       {art.shape===11&&<><p>点空白处延长路径，拖动圆形控制点改变曲线。</p>
        <button disabled={art.points.length<=2} onClick={()=>change({points:art.points.slice(0,-1)})}>撤回一点</button>
        <button onClick={()=>change({points:preset(0).points})}>重置路径</button></>}
       {lanes(art.shape)>1&&art.tracks.slice(0,lanes(art.shape)).map((v,i)=><label key={i}>轨道 {i+1}<input value={v} onChange={e=>change({tracks:art.tracks.map((t,j)=>j===i?e.target.value:t)})}/></label>)}
      </>}
      {tab===2&&<>
       <Options values={modes} value={art.palette} change={palette=>change({palette,...(palette===6&&art.stops.length===2?{stops:stages.map((color,i)=>({color,age:[0,6,12,15,18,22,30,40][i],at:i*100/7}))}:{})})}/>
       <label>渐变方式<select value={art.finish} onChange={e=>change({finish:+e.target.value})}>{finishes.map((v,i)=><option value={i} key={v}>{v}</option>)}</select></label>
       {(art.palette===5||art.palette===6||art.theme===3)&&<label>出生年份<input type="number" min={1} max={9999} value={art.birth} onChange={e=>change({birth:+e.target.value})}/></label>}
       {(art.palette<5&&art.palette!==3||art.palette===6)&&<>
        {art.stops.map((s,i)=><div key={i} className="art-stop">
         <input type="color" aria-label={"颜色 "+(i+1)} value={s.color} onChange={e=>stop(i,{color:e.target.value})}/>
         {art.palette===6?<label>起始年龄<input type="number" min={0} value={s.age} onChange={e=>stop(i,{age:+e.target.value})}/></label>:
          <><input type="range" min={0} max={100} value={s.at} aria-label="颜色位置" onChange={e=>{stop(i,{at:+e.target.value});change({palette:4})}}/>{Math.round(s.at)}%</>}
         <button disabled={art.stops.length<=2} onClick={()=>change({stops:art.stops.filter((_,j)=>i!==j)})}>移除</button>
        </div>)}
        <button onClick={()=>change({palette:art.palette===6?6:4,stops:[...art.stops,{at:50,color:"#e88c81",age:Math.max(...art.stops.map(s=>s.age))+5}]})}>＋ 添加颜色节点</button>
       </>}
       {art.palette===11&&<p>{sample.length?"已从背景提取 6 种颜色":"先在主题中选择图库背景照片"}</p>}
       {art.palette>=5&&art.palette<11&&<p>按当前页事件日期和内容生成颜色。密度按同月事件数计算。</p>}
      </>}
      {tab===3&&<Options values={textures} value={art.texture} change={texture=>change({texture})}/>}
      {tab===4&&<>
       {!!plans.length&&<label>设计未来节点<select data-art-future-node value={plan?.id??""} onChange={e=>{designPlan(e.target.value);only(true)}}>
        <option value="">返回回忆</option>{plans.map(item=><option key={item.id} value={item.id}>{item.date} · {item.title}</option>)}
       </select></label>}
       <button aria-pressed={!single} onClick={()=>only(false)}>所有节点</button>
       <button disabled={!current} aria-pressed={single} onClick={()=>only(true)}>当前事件</button>
       {individual&&<p>{current.title}</p>}
       <Options values={markers} value={node.marker} change={marker=>editNode({marker})}/>
       <Range label="节点大小" min={6} max={36} value={node.radius} change={radius=>editNode({radius})}/>
       <Range label="节点光晕" max={20} value={node.halo} change={halo=>editNode({halo})}/>
       <Range label="节点透明度" value={node.alpha} change={alpha=>editNode({alpha})}/>
        <label className={!individual&&usesDynamicNodeColors(art.palette)?"opacity-45":""}>节点颜色<input type="color" value={node.fill} disabled={!individual&&usesDynamicNodeColors(art.palette)} onChange={e=>editNode({fill:e.target.value})}/></label>
        {!individual&&usesDynamicNodeColors(art.palette)&&<p>当前色彩模式会按规则自动着色；选择“当前事件”后可单独指定节点颜色。</p>}
       <label>边框颜色<input type="color" value={node.border} onChange={e=>editNode({border:e.target.value})}/></label>
       <label>指定照片<select value={node.asset||""} onChange={e=>editNode({asset:e.target.value})}><option value="">跟随节点类型</option>{photos.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
       {individual&&lanes(art.shape)>1&&<label>所属轨道<select value={node.track??index%lanes(art.shape)} onChange={e=>editNode({track:+e.target.value})}>{art.tracks.slice(0,lanes(art.shape)).map((v,i)=><option key={i} value={i}>{v}</option>)}</select></label>}
       {individual&&<button onClick={()=>{const overrides={...art.overrides};delete overrides[current.id];change({overrides})}}>清除单独设置</button>}
      </>}
      {tab!==4&&<>
       <Range label="轴线粗细" min={1} max={36} value={art.width} change={width=>change({width})}/>
       <Range label="透明度" value={art.alpha} change={alpha=>change({alpha})}/>
       <Range label="光晕强度" max={24} value={art.halo} change={halo=>change({halo})}/>
      </>}
      <label>动态效果<input type="checkbox" checked={art.motion} onChange={e=>change({motion:e.target.checked})}/></label>
     </div>
     {onApply ? <footer><button onClick={close}>取消</button><button className="art-save" data-art-apply onClick={()=>onApply(art)}>应用到展示草稿</button></footer> : <footer><input aria-label="方案名称" placeholder="方案名称" value={title} onChange={e=>name(e.target.value)}/>
      <button onClick={()=>theme(0)}>恢复默认</button>
      {active&&<button onClick={()=>void save(true)} disabled={saving||!title.trim()}>另存</button>}
      <button className="art-save" onClick={()=>void save(false)} disabled={!ready||saving||!title.trim()}>保存方案</button>
      {onShow&&<button disabled={!ready||saving||!title.trim()} onClick={()=>void save(false,true)} title="保存到旧版库，并创建独立展示方案">保存并展示</button>}
      {status&&<small role="status">{status}</small>}
     </footer>}
    </section>}
   </div>
  </DialogContent>
 </Dialog>
}
