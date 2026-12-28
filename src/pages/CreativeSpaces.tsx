import {eventPolicy,hiddenEvent} from "../lib/eventPolicy";
import {localDateKey} from "../importantEvents";
import {useTodayKey} from "../lib/useTodayKey";
import {useMemo,useState} from "react";
import {usePeople} from "../components/BondBook";
import {useAppStore} from "../store";
import {layout,skin,type Board,type Card} from "../lib/studio";
import {makeTree} from "../lib/lifeTree";
import {fresh} from "./TopicCreator";
import {pin,TravelMap} from "../features/timeline/TravelBoard";
import {resolveEventMedia} from "../features/timeline/eventMedia";
import type {TimelineEvent} from "../types";
import "./spaces.css";
import {RelationshipWorkspace} from "../features/relationshipNetwork/RelationshipWorkspace";

import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../components/ui/dialog";
import {Button} from "../components/ui/button";
import {listRecipes,saveRecipe} from "../lib/creativeRecipes";
import {publishedWorkflows,workflowSteps} from "../lib/workflowDraft";
import {asWorkflow,builtInRecipes,materialLabels,materialIndex} from "../lib/sharedMaterials";

export function useRecipes(enabled:boolean){
 const collection=useAppStore(s=>s.activeCollectionId);
 const templates=useAppStore(s=>s.eventTemplates);
 const versions=useAppStore(s=>s.templateVersions);
 const nodes=useAppStore(s=>s.templateNodes);
 return useMemo(()=>{
   const sources=enabled?[...listRecipes(collection),...builtInRecipes()]:[];
   const workflows=sources.map(r=>({...r,name:r.board.name}));
   // AI works from a private board copy. Only the regular builder instantiates typed inputs.
   if(enabled)for(const t of publishedWorkflows(templates,versions)){
     const steps=workflowSteps(t.publishedVersionId!,nodes);
     if(!steps.length||steps.length>500)continue;
     const cards=steps.map((step,i)=>({
       id:"field-"+i,title:step.title,icon:step.glyph,date:"",note:step.note,size:1,x:0,y:0,
       fields:step.fields.map(f=>({name:f.label,value:f.value}))
     }));
     const board:Board={name:t.name,mode:"自由画布",style:skin(3),cards:layout(cards,"自由画布")};
     workflows.push({name:t.name+" · 事件模板",id:t.id,board});
   }
   return {sources,recipes:sources.map(asWorkflow),workflows};
 },[enabled,collection,templates,versions,nodes]);
}

export function SaveWorkflow({name,build,onClose,onSaved,hint}:{
 name:string;build:()=>Board;onClose:()=>void;onSaved:()=>void;hint:string;
}){
 const collection=useAppStore(s=>s.activeCollectionId);
 const [title,setTitle]=useState(name);
 const [error,setError]=useState("");
 return <Dialog open onOpenChange={v=>{if(!v)onClose()}}>
  <DialogContent className="max-w-md p-5" onKeyDown={e=>e.stopPropagation()}>
   <DialogTitle>保存为工作流</DialogTitle>
   <DialogDescription>{hint} 将在本机当前栏目的「人生素材箱 → 创作工作流」中新增一份模板，已有作品保持原样。</DialogDescription>
   <form className="grid gap-4" onSubmit={e=>{
     e.preventDefault();
     try{saveRecipe(collection,{...build(),name:title.trim()});onSaved();onClose()}
     catch(reason){setError(reason instanceof Error?reason.message:"保存失败")}
   }}>
    <label className="grid gap-2 text-sm">模板名称<input data-workflow-name maxLength={80} required autoFocus
     className="h-11 rounded-xl border bg-background px-3" value={title} onChange={e=>setTitle(e.target.value)}/></label>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>取消</Button>
     <Button data-confirm-workflow type="submit" disabled={!title.trim()}>保存模板</Button></div>
   </form>
  </DialogContent>
 </Dialog>;
}

export const spaces=[
 ["🧩","自由画布","自由画布",6],["🗺️","足迹地图","自由画布",7],["🖼️","回忆墙","自由画布",1],
 ["📚","人生相册","故事册",8],["🌌","记忆星空","星系图",4],["🛤️","人生旅途","旅程轴",2],
 ["🕸️","关系网络","自由画布",0],["🎯","目标成长树","人生树",3],
 ["❤️","情感时间线","时间轴",0],["📆","年度回顾","时间轴",1]
] as const;
export function newSpace(i:number,events:TimelineEvent[]){
 const [,space,mode,n]=spaces[i];
 events=events.filter(e=>!hiddenEvent(e));
 const today=localDateKey();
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
  board.cards=layout(events.filter(e=>space==="年度回顾"?eventPolicy(e,today).history&&e.date.startsWith(year+"-"):e.eventType==="bond"||e.personId).slice(0,500).map(reference),mode);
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
 const events=useMemo(()=>all.filter(e=>e.collectionId===collection&&!hiddenEvent(e)),[all,collection]);
 const materials=useAppStore(s=>s.contentLibraryItems);
 const index=useMemo(()=>materialIndex(materials),[materials]);
 const records=useMemo(()=>new Map(events.map(e=>[e.id,e])),[events]);
 const photos=useMemo(()=>assets.filter(a=>a.kind==="image"),[assets]);
 const privateIds=useMemo(()=>new Set(all.filter(hiddenEvent).map(e=>e.id)),[all]);
 const restricted=(c:Card)=>c.source?.type==="event"&&!records.has(c.source.id);
 function resolve(c:Card):Card{
  const ref=c.source;
  if(!ref && c.materialIds?.length){
   const names=materialLabels(c.materialIds,index);
   return c.title?{...c,note:[names,c.note].filter(Boolean).join("\n")}:{...c,title:names};
  }
  if(!ref)return c;
  const missing={...c,title:"原内容已移除",icon:"⚠",date:"",note:"可移除此引用"};
  if(ref.type==="event"){
   const e=records.get(ref.id);
   if(!e){
    // Do not spread a cached title, cover, glyph or field into a restricted preview.
    // The editable project still holds the original reference and layout.
    return {id:c.id,x:c.x,y:c.y,size:c.size,parent:c.parent,source:ref,locked:c.locked,
     rotation:c.rotation,opacity:c.opacity,layer:c.layer,group:c.group,
     title:privateIds.has(ref.id)?"此记录不可见":"原内容已移除",icon:"⚠",date:"",note:"可移除此引用"};
   }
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
  return board?{...c,title:board.name,note:board.mode,photo:board.cards.find(v=>v.photo&&!restricted(v))?.photo}:missing;
 }
 return {events,records,people,photos,urls,resolve,restricted,materials:index};
}

export function SpaceActions({board,events,replace,add,open}:{board:Board;events:TimelineEvent[];replace:(cards:Card[],name?:string)=>void;add:()=>void;open:()=>void}){
 const name=board.space;
 const today=useTodayKey();
 if(!name)return null;
 const history=name==="年度回顾"?events.filter(e=>eventPolicy(e,today).history):[];
 const years=[...new Set([String(new Date().getFullYear()),...history.map(e=>e.date.slice(0,4))])].sort().reverse();
 return <>
  <button onClick={add}>＋ 引用记录</button>
  {name==="回忆墙"&&<button onClick={()=>replace(board.cards.map((c,i)=>({...c,x:i%4*210,y:Math.floor(i/4)*250,rotation:[-4,2,5,-2][i%4]})))}>整理照片墙</button>}
  {name==="关系网络"&&<><RelationshipWorkspace/><button onClick={open}>连接人物</button></>}
  {name==="年度回顾"&&<select aria-label="添加年份" value="" onChange={e=>{
   const year=e.target.value;
   const seen=new Set(board.cards.filter(c=>c.source?.type==="event").map(c=>c.source!.id));
   const extra=history.filter(e=>e.date.startsWith(year+"-")&&!seen.has(e.id)).map(reference);
   replace(layout([...board.cards,...extra],"时间轴"));
  }}><option value="" disabled>追加年度记录</option>{years.map(y=><option key={y} value={y}>{y} 年</option>)}</select>}
 </>
}
