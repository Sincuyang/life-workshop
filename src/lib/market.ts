import {useState,useEffect} from "react";
import {liveQuery} from "dexie";
import {createId,db} from "../db";
import type {Pack,Item,Field} from "./blueprint";
import type {EventCategoryRecord,EventTemplateRecord,TemplateNodeRecord} from "../types";
const key="life.market.v1";
export type Install={id:string;pack:Pack;icons:(Item&{id:string;categoryId:string})[];cats:string[];templates:string[];stamp:string};
export type Shelf={stars:Pack[];packs:Install[]};
const get=async():Promise<Shelf>=>(await db.settings.get(key))?.value as Shelf??{stars:[],packs:[]};
const save=(value:Shelf)=>db.settings.put({key,value});
export function useShelf(){
 const [s,set]=useState<Shelf>({stars:[],packs:[]});
 useEffect(()=>{const sub=liveQuery(get).subscribe(set);return ()=>sub.unsubscribe()},[]);
 return s;
}
export function favorite(pack:Pack){return db.transaction("rw",db.settings,async()=>{
 const s=await get();s.stars=s.stars.some(p=>p.name===pack.name)?s.stars.filter(v=>v.name!==pack.name):[...s.stars,pack];await save(s);
})}
export function plan(p:Pack,cats:EventCategoryRecord[],templates:EventTemplateRecord[],s:Shelf,rename:boolean){
 const stamp=new Date().toISOString(),times={createdAt:stamp,updatedAt:stamp};
 const add:EventCategoryRecord[]=[],icons:Install["icons"]=[],mapping=new Map<string,string>();
 const skipped:string[]=[],shared:string[]=[],changed:string[]=[];
 function available(name:string,exists:(v:string)=>boolean){
 if(!exists(name))return name;
 if(!rename){skipped.push(name);return ""}
 let i=2,v;do{v=name.slice(0,70)+" ("+(i++)+")"}while(exists(v));
 changed.push(name+" → "+v);return v;
 }
 const categories=p.categories.map(c=>{
 let cat=cats.find(a=>a.name===c.name);
 if(!cat){cat={id:createId("cat"),name:c.name,color:c.color,builtIn:false,sortOrder:cats.length+add.length,...times};add.push(cat)}
 else shared.push(c.name);
 const categoryId=cat.id;mapping.set(c.name,categoryId);
 const names=new Set(s.packs.flatMap(a=>a.icons).filter(i=>i.categoryId===categoryId).map(i=>i.name));
 const items=c.items.flatMap(i=>{
 const name=available(i.name,v=>names.has(v));if(!name)return [];
 names.add(name);icons.push({...i,name,id:createId("icon"),categoryId});return [{...i,name}];
 });
 return {...c,color:cat.color,items};
 });
 const names=new Set(templates.map(t=>t.name));
 const list=p.templates.flatMap(t=>{
 const name=available(t.name,v=>names.has(v));if(!name)return [];
 names.add(name);return [{...t,name}];
 });
 const records=list.map(t=>{
 const id=createId("tpl"),versionId=createId("ver");
 const template:EventTemplateRecord={id,name:t.name,description:t.description,status:"active",categoryId:t.category?mapping.get(t.category):undefined,draftVersionId:versionId,publishedVersionId:versionId,...times};
 const version={id:versionId,templateId:id,version:1,state:"published" as const,publishedAt:stamp,...times};
 const nodes:TemplateNodeRecord[]=[];
 function walk(fields:Field[],parentId:string|null){
 fields.forEach((f,order)=>{
 const id=createId("node"),kind=f.type;
 nodes.push({id,templateVersionId:versionId,parentId,title:f.name,kind,order,config:f.config,fields:[],values:kind==="rating"?{value:5}:kind==="number"?{value:0}:{value:""},...times});
 walk(f.children,id);
 });
 }
 walk(t.fields,null);return {template,version,nodes};
 });
 const entry:Install={id:createId("install"),pack:{...p,categories,templates:list},icons,cats:add.map(c=>c.id),templates:records.map(r=>r.template.id),stamp};
 return {entry,add,records,skipped,shared,changed,total:add.length+icons.length+records.length};
}
const tables=[db.settings,db.eventCategories,db.eventTemplates,db.templateVersions,db.templateNodes,db.events,db.eventContentNodes];
export function install(p:Pack,rename:boolean){return db.transaction("rw",tables,async()=>{
 const s=await get(),r=plan(p,await db.eventCategories.toArray(),await db.eventTemplates.toArray(),s,rename);
 if(!r.total)throw Error("没有新增内容");
 await db.eventCategories.bulkAdd(r.add);
 for(const a of r.records){
 await db.eventTemplates.add(a.template);await db.templateVersions.add(a.version);await db.templateNodes.bulkAdd(a.nodes);
 }
 s.packs.unshift(r.entry);await save(s);return r.total;
})}
export function remove(id:string){return db.transaction("rw",tables,async()=>{
 const s=await get(),p=s.packs.find(a=>a.id===id);
 if(!p)throw Error("已卸载");
 s.packs=s.packs.filter(a=>a.id!==id);
 let kept=0;
 const events=await db.events.toArray();
 for(const tid of p.templates){
 const t=await db.eventTemplates.get(tid);if(!t)continue;
 const vid=t.publishedVersionId;
 if(!vid||t.updatedAt!==p.stamp||t.draftVersionId!==vid||events.some(e=>e.templateVersionId===vid)||await db.eventContentNodes.filter(n=>n.templateVersionId===vid).count()){kept++;continue}
 await db.templateNodes.filter(n=>n.templateVersionId===vid).delete();
 await db.templateVersions.delete(vid);await db.eventTemplates.delete(tid);
 }
 for(const cid of p.cats){
 const c=await db.eventCategories.get(cid);if(!c)continue;
 if(c.updatedAt!==p.stamp||events.some(e=>e.categoryId===cid||e.category===c.name)||await db.eventTemplates.filter(t=>t.categoryId===cid).count()){kept++;continue}
 const owner=s.packs.find(a=>a.icons.some(i=>i.categoryId===cid)||a.pack.categories.some(x=>x.name===c.name));
 if(owner){kept++;continue}
 await db.eventCategories.delete(cid);
 }
 await save(s);return kept;
})}
