import {useMemo} from "react";
import {usePeople} from "../components/BondBook";
import {useAppStore} from "../store";
import {layout,skin,type Board,type Card} from "../lib/studio";
import {makeTree} from "../lib/lifeTree";
import {fresh} from "./TopicCreator";
import {pin,TravelMap} from "../features/timeline/TravelBoard";
import {resolveEventMedia} from "../features/timeline/eventMedia";
import type {TimelineEvent} from "../types";
import "./spaces.css";

export const spaces=[
 ["🧩","自由画布","自由画布",6],["🗺️","足迹地图","自由画布",7],["🖼️","回忆墙","自由画布",1],
 ["📚","人生相册","故事册",8],["🌌","记忆星空","星系图",4],["🛤️","人生旅途","旅程轴",2],
 ["🕸️","关系网络","自由画布",0],["🎯","目标成长树","人生树",3],
 ["❤️","情感时间线","时间轴",0],["📆","年度回顾","时间轴",1]
] as const;
export function newSpace(i:number,events:TimelineEvent[]){
 const [,space,mode,n]=spaces[i];
 const board:Board={name:space,mode,space,style:skin(n),cards:[]};
 if(mode==="人生树")return {...board,treeMode:"自动生长",treeTemplate:space,...makeTree(space,fresh)} as Board;
 if(space==="足迹地图"){
  board.cards=events.filter(e=>e.eventType==="place"&&pin(e)).slice(0,500).map(e=>{
   const [x,y]=pin(e)!;
   return {...reference(e),x:x*2,y:y*2};
  });
 }
 if(space==="情感时间线"||space==="年度回顾"){
  const year=new Date().getFullYear();
  board.name=space==="年度回顾"?year+" "+space:space;
  board.cards=layout(events.filter(e=>space==="年度回顾"?e.date.startsWith(year+"-"):e.eventType==="bond"||e.personId).slice(0,500).map(reference),mode);
 }
 return board;
}
export function reference(e:TimelineEvent):Card{
 return {...fresh(e.title,e.specialConfig?.glyph||"◷"),date:e.date,source:{type:"event",id:e.id}};
}
export function SpaceMap(){
 return <svg width={2000} height={1000} viewBox="0 0 1000 500" data-space-map className="absolute pointer-events-none" style={{background:"#c0e3ee"}}><TravelMap/></svg>
}
export function useSources(projects:(Board&{id:string})[]){
 const collection=useAppStore(s=>s.activeCollectionId),all=useAppStore(s=>s.events);
 const assets=useAppStore(s=>s.assets),urls=useAppStore(s=>s.assetUrls);
 const {people}=usePeople();
 const events=useMemo(()=>all.filter(e=>e.collectionId===collection),[all,collection]);
 const records=useMemo(()=>new Map(events.map(e=>[e.id,e])),[events]);
 const photos=useMemo(()=>assets.filter(a=>a.kind==="image"),[assets]);
 function resolve(c:Card):Card{
  const ref=c.source;
  if(!ref)return c;
  const missing={...c,title:"原内容已移除",icon:"⚠",date:"",note:"可移除此引用"};
  if(ref.type==="event"){
   const e=records.get(ref.id);
   if(!e)return missing;
   const {imageUrl,videoUrl}=resolveEventMedia(e,assets,urls);
   return {...c,title:e.title,date:e.date,note:e.description,icon:c.icon||e.specialConfig?.glyph||"◷",photo:imageUrl||c.photo,video:videoUrl||c.video};
  }
  if(ref.type==="person"){
   const person=people.find(p=>p.id===ref.id);
   return person?{...c,title:person.name,note:person.kind,photo:person.avatar||undefined,date:person.met}:missing;
  }
  if(ref.type==="asset"){
   const photo=photos.find(a=>a.id===ref.id);
   return photo?{...c,title:photo.name,photo:urls[photo.id]}:missing;
  }
  const board=projects.find(v=>v.id===ref.id);
  return board?{...c,title:board.name,note:board.mode,photo:board.cards.find(v=>v.photo)?.photo}:missing;
 }
 return {events,records,people,photos,urls,resolve};
}

export function SpaceActions({board,events,replace,add,open}:{board:Board;events:TimelineEvent[];replace:(cards:Card[],name?:string)=>void;add:()=>void;open:()=>void}){
 const name=board.space;
 if(!name)return null;
 const years=[...new Set([String(new Date().getFullYear()),...events.map(e=>e.date.slice(0,4))])].sort().reverse();
 return <>
  <button onClick={add}>＋ 引用记录</button>
  {name==="回忆墙"&&<button onClick={()=>replace(board.cards.map((c,i)=>({...c,x:i%4*210,y:Math.floor(i/4)*250,rotation:[-4,2,5,-2][i%4]})))}>整理照片墙</button>}
  {name==="关系网络"&&<button onClick={open}>连接人物</button>}
  {name==="年度回顾"&&<select aria-label="添加年份" value="" onChange={e=>{
   const year=e.target.value;
   const seen=new Set(board.cards.filter(c=>c.source?.type==="event").map(c=>c.source!.id));
   const extra=events.filter(e=>e.date.startsWith(year+"-")&&!seen.has(e.id)).map(reference);
   replace(layout([...board.cards,...extra],"时间轴"));
  }}><option value="" disabled>追加年度记录</option>{years.map(y=><option key={y} value={y}>{y} 年</option>)}</select>}
 </>
}
