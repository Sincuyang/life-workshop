import { openTimelineRecord } from "../lib/openTimelineRecord";
import {eventPolicy,hiddenEvent} from "../lib/eventPolicy";
import {useState} from "react";
import {useNavigate} from "react-router-dom";
import {useAppStore} from "../store";
import {localDateKey} from "../importantEvents";
import {dateToAxisX,AXIS} from "../features/timeline/coords";
import {type Board,type Card,type Point,type Crop,isNode,pinDateValue,PIN_DATE_MIN,PIN_DATE_MAX} from "../lib/studio";
import {topicIcon,fresh} from "./TopicCreator";

export function PinBoard({board,report,flush}:{board:Board&{id:string};report:(s:string)=>void;flush:()=>Promise<unknown>}){
 const navigate=useNavigate();
 const collection=useAppStore(s=>s.activeCollectionId);
 const linked=useAppStore(s=>s.events.find(e=>e.collectionId===collection&&e.studioId===board.id));
 const available=useAppStore(s=>s.events).filter(e=>e.collectionId===collection&&!e.studioId&&!hiddenEvent(e));
 const refs=new Set(board.cards.filter(c=>c.source?.type==="event").map(c=>c.source!.id));
 const [useId,choose]=useState(refs.size===1?available.find(e=>refs.has(e.id))?.id??"":"");
 const dates=board.cards.filter(isNode).map(c=>c.date).filter(Boolean).sort();
 const [confirmed,confirmOccurrence]=useState(false);
 const [date,setDate]=useState(pinDateValue(board.start||dates[0]||localDateKey())),[busy,setBusy]=useState(false);
 const end=board.end||dates[dates.length-1];
 const summary=[board.topic||board.mode,end&&end>date?"至 "+end:"",board.cards.filter(isNode).map(c=>c.title).filter(Boolean).slice(0,4).join(" · ")].filter(Boolean).join("　");
 const title=topicIcon(board.topic)+" "+(board.name.trim()||board.mode);
 async function pin(){
  if(busy)return;
  setBusy(true);
  try{
   await flush();
   const state=useAppStore.getState();
   if(state.activeCollectionId!==collection)return;
   const existing=state.events.find(e=>e.collectionId===collection&&e.studioId===board.id);
   if ((existing && hiddenEvent(existing)) || (!existing && useId &&
     !state.events.some(e=>e.id===useId&&e.collectionId===collection&&!e.studioId&&!hiddenEvent(e)))) {
     report("记录不可见，请先到时间线的全部事件中检查。");return;
   }
   const event=existing??(useId?await state.linkStudioEvent(useId,board.id):await state.createEvent({
    studioId:board.id,title,date,occurrenceStatus:confirmed && date<=localDateKey()?"occurred":"pending",description:"打开主题画布 ↗　"+summary,tags:["主题画布"],files:[],category:"未分类",
    position:state.fixedCardZoom?undefined:{x:dateToAxisX(date)-160,y:AXIS.y-228,width:320,height:200}
   }));
   if(useAppStore.getState().activeCollectionId===collection)openTimelineRecord(event.id,navigate,true);
  }catch(e){report("无法放回时间线，请检查画布保存状态。"+String(e))}
  finally{setBusy(false)}
 }
 if(linked&&hiddenEvent(linked))return <div className="pin-board" role="status">
  已关联的记录当前不可见。原关联已保留，可在时间线的全部事件中调整。
 </div>;
 return <form className="pin-board" onSubmit={e=>{e.preventDefault();void pin()}}>
  <strong>{linked?.title??title}</strong><p>{linked?.description??summary}</p>
  {linked?<><p>已关联 {linked.date}。{eventPolicy(linked,localDateKey()).daily?"点击时间线卡片即可打开当前作品。":"此记录未在日常轴展示，可打开详情核对归档和实际状态。"}</p>
   <button type="button" className="prime" disabled={busy} onClick={()=>void pin()}>{eventPolicy(linked,localDateKey()).daily?"查看时间线卡片":"查看事件详情"}</button>
   <button type="button" disabled={busy} onClick={async()=>{
    setBusy(true);
    try{await useAppStore.getState().linkStudioEvent(linked.id,board.id,true);choose(linked.id)}
    catch(e){report(String(e))}finally{setBusy(false)}
   }}>解除关联，保留事件</button></>:<>
   <label>时间线入口<select aria-label="时间线入口" value={useId} onChange={e=>choose(e.target.value)}>
    <option value="">新建摘要卡</option>
    {available.map(e=><option key={e.id} value={e.id}>{e.date} · {e.title}</option>)}</select></label>
   {useId?<p>沿用原事件及其日期，不新增统计。点击这条事件将打开本作品。</p>:<>
    <label>放置日期<input type="date" required min={PIN_DATE_MIN} max={PIN_DATE_MAX} value={date} onChange={e=>{setDate(e.target.value);confirmOccurrence(false)}}/></label>
    {date && date<=localDateKey() && <label><input type="checkbox" checked={confirmed} onChange={e=>confirmOccurrence(e.target.checked)}/>确认这件事已发生</label>}
    <p>新建摘要卡会增加一条事件。未确认发生的过往事件仅在管理列表中显示。</p></>}
   <button className="prime" disabled={busy}>{useId?"关联已有事件":"放回人生时间线"}</button></>}
 </form>
}

export async function readMedia(file:File,video=false):Promise<string>{
 if(video){
  if(!["video/mp4","video/webm","video/ogg"].includes(file.type)||!file.size||file.size>8*1024*1024)throw Error("请选择 8 MB 以内的 MP4、WebM 或 Ogg 视频");
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("视频读取失败"));reader.readAsDataURL(file);
  });
 }
 const b=await createImageBitmap(file);
 try{
  const canvas=document.createElement("canvas"),k=Math.min(1,1440/Math.max(b.width,b.height));
  canvas.width=Math.max(1,b.width*k);canvas.height=Math.max(1,b.height*k);
  canvas.getContext("2d")!.drawImage(b,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/webp",.86);
 }finally{b.close()}
}
export function FileTool({label,video,load}:{label:string;video?:boolean;load:(file:File)=>void}){
 return <label>{label}<input type="file" aria-label={label} accept={video?"video/mp4,video/webm,video/ogg":"image/*"} onChange={e=>{
  const file=e.target.files?.[0];e.target.value="";if(file)load(file);
 }}/></label>
}
const full={left:0,right:0,top:0,bottom:0};
export function Photo({card}:{card:Card}){
 const {left,right,top,bottom}=card.crop??full;
 const w=100-left-right,h=100-top-bottom;
 const [ratio,setRatio]=useState(1.5);
 if(!card.crop&&card.kind!=="photo")return <img src={card.photo} alt="" draggable={false}/>;
 return <span className="studio-crop" style={{aspectRatio:ratio*w/h,width:Math.min(100,120*ratio*w/h)+"%"}}>
  <img src={card.photo} draggable={false} alt="" onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
   style={{width:10000/w+"%",height:10000/h+"%",left:-100*left/w+"%",top:-100*top/h+"%"}}/>
 </span>
}
type EditProps={card:Card;change:(patch:Partial<Card>)=>void};
export function CropTools({card,change}:EditProps){
 const crop=card.crop??full;
 const sides=["left","right","top","bottom"] as const;
 return <details><summary>图片裁剪</summary>
  <Photo card={{...card,crop}}/>
  {sides.map((side:keyof Crop,i)=><label key={side}>{["左","右","上","下"][i]} {crop[side]}%
   <input aria-label={"裁剪"+["左","右","上","下"][i]} type="range" min={0} max={95-crop[sides[i^1]]} value={crop[side]} onChange={e=>change({crop:{...crop,[side]:+e.target.value}})}/>
  </label>)}
  <button onClick={()=>change({crop:undefined})}>还原裁剪</button>
 </details>
}

export function Ink({points,arrow,color}:{points:Point[];arrow:boolean;color:string}){
 const last=points[points.length-1],prev=points[Math.max(0,points.length-2)];
 const angle=Math.atan2(last.y-prev.y,last.x-prev.x)*180/Math.PI;
 return <g fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
  <polyline points={points.map(p=>p.x+","+p.y).join(" ")}/>
  {arrow&&<path d="M-13 -7 L0 0 L-13 7" transform={`translate(${last.x},${last.y}) rotate(${angle})`}/>}
 </g>
}
export function inkSize(points:Point[]){
 return {width:Math.max(...points.map(p=>Math.abs(p.x)))*2+32,height:Math.max(...points.map(p=>Math.abs(p.y)))*2+32};
}
export function InkCard({card}:{card:Card}){
 const points=card.points!,{width,height}=inkSize(points);
 return <svg width={width} height={height} viewBox={[-width/2,-height/2,width,height].join(" ")}>
  <Ink points={points} arrow={card.kind==="arrow"} color={card.color||"#137b6b"}/>
 </svg>
}

const records=[
 ["日记","📔","地点","人物","心情"],["地点","📍","地址"],["人物","👥","关系"],["心情","💙","感受"],
 ["门票","🎫","场馆","票价"],["车票","🚆","出发地","目的地","车次","票价"],["消费记录","💰","金额","分类"],
 ["旅行路线","🗺️","起点","途经","终点","交通方式"],["每日行程","📅","上午","下午","晚上"]
];
export function InsertTools({add,draw}:{add:(c:Card)=>void;draw:(tool:string)=>void}){
 return <>
  <div className="tray">
   <button onClick={()=>add({...fresh("文本框",""),kind:"text"})}>文本框</button>
   <button onClick={()=>add({...fresh("照片",""),kind:"photo"})}>照片</button>
   <button onClick={()=>add(fresh("视频","🎬"))}>视频</button>
   {["手绘","手绘箭头"].map(t=><button key={t} onClick={()=>draw(t)}>{t}</button>)}
  </div>
  <b>装饰贴纸</b><div className="tray stickers">{["✨","💙","❄️","📌","🌸","🍃","🏔️","🌙","🎀","🐾","📸","✈️"].map(icon=>
   <button key={icon} onClick={()=>add({...fresh("贴纸",icon),kind:"sticker"})}>{icon}</button>)}</div>
  <b>记录与标注</b><div className="tray">{records.map(([title,icon,...fields])=>
   <button key={title} onClick={()=>add({...fresh(title,icon),fields:fields.map(name=>({name,value:""}))})}>{icon} {title}</button>)}</div>
 </>
}
