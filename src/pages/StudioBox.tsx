import {useEffect,useState,type PointerEvent} from "react";
import {Link} from "react-router-dom";
import {db} from "../db";
import {activeRoles,roles,type Role} from "../lib/profile";
import {useProfile} from "../components/ProfilePanel";
import {useAppStore} from "../store";
import {createId} from "../db";
import {useCatalog} from "../features/timeline/useCatalog";
import {saved,toolboxData} from "../features/timeline/toolboxData";
import {cardTemplates,type CardTemplateDefinition} from "../features/timeline/cardTemplates";
import {symbols,bondCards,bondSymbols,defaults} from "../features/timeline/materials";
import {MaterialPicker} from "../components/MaterialPicker";
import {pressFeedback, releaseFeedback} from "../lib/pressFeedback";
import type {ContentLibraryItemRecord} from "../types";
import type {Card} from "../lib/studio";
import {eventSnapshotCard} from "../lib/eventSnapshot";
import {readMedia} from "./StudioTools";
import type {useSources} from "./CreativeSpaces";

export function StudioBox({begin,add,parent,sources,initial,boards}:{begin:(e:PointerEvent,id:string,c:Card)=>void;add:(c:Card)=>void;parent?:string;sources:ReturnType<typeof useSources>;initial?:string;boards:{id:string;name:string}[]}){
 const {items}=useCatalog(),{profile}=useProfile();
 const collection=useAppStore(s=>s.activeCollectionId),events=sources.events,assets=useAppStore(s=>s.assets),nodes=useAppStore(s=>s.templateNodes);
 const chosen=activeRoles(profile),order=[...chosen,...roles.filter(r=>!chosen.includes(r))];
 const mine=saved("mine."+collection),custom=saved("custom");
 const {resolve,all,courses,personalized}=toolboxData(items,profile,order,mine,custom);
 const [group,choose]=useState(initial||"常用"),[query,search]=useState(""),[limit,more]=useState(48);
 const [snapshot,setSnapshot]=useState(false);
 const [snapshotPhotos,setSnapshotPhotos]=useState<Map<string,string>>(new Map());
 const [snapshotLoading,setSnapshotLoading]=useState(false);
 const groups=new Map<string,CardTemplateDefinition[]>([
 ["常用",defaults],["分类",all.filter(t=>t.id.startsWith("category:"))],["模板",all.filter(t=>t.id.startsWith("published:"))],
 ["工坊",all.filter(t=>t.id.startsWith("market:"))],["卡片",cardTemplates],["收藏",resolve(saved("stars"))],["最近",resolve(saved("recent"))],["自定义",resolve(custom)],["我的模板",resolve(mine)],
 ["专属",[...courses,...personalized.filter(t=>chosen.includes(t.hint as Role))]],["情感",[...bondCards,...bondSymbols]],["事件",[]]
 ]);
 for(const role of order)groups.set(role,[...(role==="大学生"?courses:[]),...personalized.filter(t=>t.hint===role)]);
 for(const t of symbols)groups.set(t.hint,[...(groups.get(t.hint)??[]),t]);
 groups.set("地点",[...cardTemplates.filter(t=>t.id==="place"),...(groups.get("地点")??[])]);
 useEffect(()=>{
  let live=true;
  if(!snapshot){setSnapshotPhotos(new Map());setSnapshotLoading(false);return}
  const covers=events.filter(e=>e.collectionId===collection&&e.coverAssetId&&assets.some(a=>a.id===e.coverAssetId&&a.kind==="image"));
  if(!covers.length){setSnapshotPhotos(new Map());setSnapshotLoading(false);return}
  setSnapshotPhotos(new Map());
  setSnapshotLoading(true);
  void (async()=>{
   const photos=new Map<string,string>();
   for(const event of covers){
    if(!live)return;
    const record=await db.blobs.get(event.coverAssetId!);
    if(!record?.blob.type.startsWith("image/"))continue;
    try{photos.set(event.coverAssetId!,await readMedia(new File([record.blob],"cover",{type:record.blob.type})))}catch{/* 封面无法解码时仍保留文字快照 */}
   }
   if(live){setSnapshotPhotos(photos);setSnapshotLoading(false)}
  })().catch(()=>{if(live)setSnapshotLoading(false)});
  return ()=>{live=false};
 },[snapshot,events,collection,assets]);
 const shared=["事件","内容库","人物档案","图库照片","其他作品"];
 shared.forEach(k=>{if(!groups.has(k))groups.set(k,[])});
 const key=query.trim().toLowerCase();
 const match=(str:string)=>str.toLowerCase().includes(key);
 function convert(t:CardTemplateDefinition){
 const sc=t.create.specialConfig,version=t.create.templateVersionId;
 const fields=Object.entries(sc?.fields??{}).map(([name,value])=>({name,value}));
 function walk(parentId:string|null,prefix:string){
 nodes.filter(n=>n.templateVersionId===version&&n.parentId===parentId).sort((a,b)=>a.order-b.order).forEach(n=>{
 const name=prefix+n.title;
 fields.push({name,value:""});walk(n.id,name+" / ");
 });
 }
 if(version)walk(null,"");
 return {title:t.name,icon:sc?.glyph??"▤",note:[t.create.description,sc?.landmark].filter(Boolean).join("\n"),date:"",fields,photo:t.id.startsWith("market:")&&t.previewImage.startsWith("data:image/")?t.previewImage:undefined};
 }
 const rows=(key?all:groups.get(group)??[]).filter(t=>match([t.name,t.hint,t.categoryName,t.structure,t.create.specialConfig?.glyph,t.create.specialConfig?.landmark].join(" "))).map(t=>({id:t.id,name:t.name,hint:t.hint,icon:t.create.specialConfig?.glyph??"▤",photo:t.id.startsWith("market:")?t.previewImage:"",get:()=>convert(t)}));
 const existing=key||group==="事件"?events.filter(e=>e.collectionId===collection&&match(e.title)).map(e=>{
  const coverLoading=snapshot&&snapshotLoading&&Boolean(e.coverAssetId&&assets.some(a=>a.id===e.coverAssetId&&a.kind==="image"));
  return {id:"event-"+e.id,name:e.title,hint:(snapshot?"副本":"引用")+" · "+e.date+(coverLoading?" · 封面加载中":""),icon:e.specialConfig?.glyph??"◷",photo:e.coverAssetId?sources.urls[e.coverAssetId]:"",disabled:coverLoading,get:()=>{
   if(!snapshot)return {title:e.title,icon:e.specialConfig?.glyph??"◷",note:"",date:e.date,source:{type:"event" as const,id:e.id}};
   return eventSnapshotCard(e,e.coverAssetId?snapshotPhotos.get(e.coverAssetId):undefined);
  }};
 }):[];
 const linked=[
  ...sources.people.map(p=>({id:p.id,name:p.name,icon:"👤",photo:p.avatar,hint:"人物档案",type:"person" as const})),
  ...sources.photos.map(a=>({id:a.id,name:a.name,icon:"📷",photo:sources.urls[a.id],hint:"图库照片",type:"asset" as const})),
  ...boards.map(p=>({id:p.id,name:p.name,icon:"📖",photo:"",hint:"其他作品",type:"board" as const}))
 ].filter(t=>(key||group===t.hint)&&match(t.name)).map(t=>({...t,get:()=>({title:t.name,icon:t.icon,note:"",date:"",source:{type:t.type,id:t.id}})}));
 const list=[...rows,...existing,...linked];
 function materialCard(item:ContentLibraryItemRecord):Card{
  return {id:createId("leaf"),x:0,y:0,size:1,title:"",icon:"🏷️",date:"",note:"",materialIds:[item.id]};
 }
 return <div className="studio-box">
 <p>{parent?"点按添加到「"+parent+"」，或拖到其他节点。":"点按添加，或按住图标拖到画布上。"}</p>
 <div className="shared-picks">{shared.map(name=><button key={name} aria-pressed={group===name&&!key} onClick={()=>{choose(name);search("");more(48)}}>{name}</button>)}</div>
 {(group==="事件"||key)&&<button aria-pressed={!snapshot} onClick={()=>setSnapshot(!snapshot)}>{snapshot?"事件 · 添加独立副本":"事件 · 引用原记录"}</button>}
 {shared.includes(group)&&<p>引用会跟随原内容更新。移除引用不会删除原内容。</p>}
 {group==="内容库"?<>
   <Link to="/materials?tab=library">管理共享素材 ↗</Link>
   <MaterialPicker onPick={item=>add(materialCard(item))} onGrab={(item,event)=>begin(event,"",materialCard(item))}/>
 </>:<>
 <input type="search" placeholder="搜索全部素材、分类与事件" value={query} onChange={e=>{search(e.target.value);more(48)}}/>
 <select aria-label="素材分组" value={group} onChange={e=>{choose(e.target.value);search("");more(48)}}>
 {[...groups].map(([name,list])=><option value={name} key={name}>{name}{shared.includes(name)?"":" · "+list.length}</option>)}</select>
 <Link to="/materials?tab=market">工坊市场 ↗</Link>
 <div className="tray">{list.slice(0,limit).map(t=>{
  const make=()=>({id:createId("leaf"),x:0,y:0,size:1,...t.get()});
  const disabled="disabled" in t&&Boolean(t.disabled);
  return <button data-source={t.id} key={t.id} aria-label={t.name} disabled={disabled}
   onPointerDown={e=>{
    if(disabled)return;
    if(e.pointerType==="touch")pressFeedback(e.currentTarget);
    else begin(e,"",make());
   }}
   onPointerUp={e=>releaseFeedback(e.currentTarget)} onPointerCancel={e=>releaseFeedback(e.currentTarget)}
   onLostPointerCapture={e=>releaseFeedback(e.currentTarget)}
   onClick={e=>{if(disabled)return;if(!e.detail||(e.nativeEvent as globalThis.PointerEvent).pointerType==="touch")add(make())}}>
  <b onPointerDown={e=>{if(!disabled&&e.pointerType==="touch")begin(e,"",make())}}
    onContextMenu={e=>e.preventDefault()} onClick={e=>e.stopPropagation()}>
   {t.photo?<img src={t.photo} loading="lazy" decoding="async" draggable={false}/>:t.icon}
  </b>{t.name}<small>{t.hint}</small></button>})}</div>
 {!list.length&&<p>暂无匹配内容，可切换分组或从工坊市场安装。</p>}
 {limit<list.length&&<button onClick={()=>more(limit+48)}>显示更多 · 还有 {list.length-limit} 项</button>}
 </>}
 </div>;
}
