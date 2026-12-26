import {parseDocument,stringify} from "yaml";
import type {TemplateNodeKind,TemplateNodeConfig,TemplateNodeRecord} from "../types";

export type Item={name:string;icon:string;image?:string};
export type Category=Item & {color:string;items:Item[]};
export type Field={name:string;type:TemplateNodeKind;children:Field[];config:TemplateNodeConfig};
export type Template={name:string;category?:string;fields:Field[];description:string};
export type Pack={schema:"life-workshop";schemaVersion:1;type:"pack";name:string;categories:Category[];templates:Template[]};
export const yaml=(value:unknown)=>stringify(value,{lineWidth:0,aliasDuplicateObjects:false});
function fail(msg:string):never{throw Error(msg)}
function str(x:unknown,max=80):string{
 if(typeof x!=="string"||!x.trim()||x.trim().length>max)fail("请填写有效文字（最多 "+max+" 字）");
 return x.trim();
}
function arr(x:unknown):unknown[]{return x===undefined?[]:Array.isArray(x)?x:fail("请使用列表格式")}
function obj(x:unknown){if(!x||typeof x!=="object"||Array.isArray(x))fail("需要对象");return x as Record<string,unknown>}
function item(x:unknown):Item{
 const v=typeof x==="string"?{name:x}:obj(x);
 const image=v.image===undefined?undefined:str(v.image,300000);
 if(image&&!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(image))fail("仅支持内嵌 PNG、JPEG 或 WebP");
 return {name:str(v.name),icon:str(v.icon??"✨",24),...(image?{image}:{})};
}
function unique<T extends {name:string}>(list:T[]){
 const seen=new Set<string>();
 for(const v of list){if(seen.has(v.name))fail("蓝图中有重名项 · "+v.name);seen.add(v.name)}
 return list;
}
export function decode(code:string):Pack{
 if(new TextEncoder().encode(code).length>2000000)fail("蓝图超过 2 MB");
 const doc=parseDocument(code,{uniqueKeys:true});
 if(doc.errors.length||doc.warnings.length)fail((doc.errors[0]??doc.warnings[0]).message);
 const root=obj(doc.toJS({maxAliasCount:0}));
 if((root.schema!==undefined&&root.schema!=="life-workshop")||(root.schemaVersion!==undefined&&root.schemaVersion!==1))fail("仅支持 life-workshop 版本 1");
 const r={...root,...(root.content?obj(root.content):{})};
 const name=str(r.name??(r.metadata&&obj(r.metadata).name)??"我的套装");
 let cats=arr(r.categories),tpl=arr(r.templates);
 switch(r.type??"pack"){
 case "category":cats=[{...r,name}];break;
 case "material":case "icon":cats=[{name:typeof r.category==="object"?obj(r.category).name:r.category??"我的素材",items:[{...r,name}]}];break;
 case "eventTemplate":tpl=[{...r,name}];break;
 case "pack":break;
 default:fail("不支持的蓝图类型");
 }
 let count=0;
 function fields(list:unknown,depth=0):Field[]{
 return arr(list).map(x=>{
 if(depth>12||++count>1000)fail("最多 13 层、1000 个字段");
 const f=typeof x==="string"?{name:x}:obj(x);
 const type=(f.type==="group"?"section":f.type==="selection"?"choice":f.type??"text") as TemplateNodeKind;
 if(!["section","text","number","rating","link","choice","assets"].includes(type))fail("未知字段类型 · "+type);
 const c=obj(f.config??{}),config:TemplateNodeConfig={};
 for(const k of ["description","placeholder"] as const)if(c[k])config[k]=str(c[k],2000);
 for(const k of ["multiple","required","allowCustom"] as const)if(typeof c[k]==="boolean")config[k]=c[k];
 if(f.options)config.description=str(arr(f.options).map(o=>str(o)).join(" / "),2000);
 return {name:str(f.name),type,config,children:fields(f.children,depth+1)};
 });
 }
 const categories=unique(cats.map(x=>{
 const c=obj(x),color=str(c.color??"#0d9488");
 if(!/^#[0-9a-f]{6}$/i.test(color))fail("颜色格式应为 #RRGGBB");
 return {...item(c),color,items:unique(arr(c.items).map(item))};
 }));
 const templates=unique(tpl.map(x=>{
 const t=obj(x),category=t.category?str(typeof t.category==="object"?obj(t.category).name:t.category):undefined;
 if(category&&!categories.some(c=>c.name===category))categories.push({name:category,color:"#0d9488",icon:"📂",items:[]});
 return {name:str(t.name),category,description:t.description?str(t.description,2000):"",fields:fields(t.fields)};
 }));
 if(!categories.length&&!templates.length)fail("缺少分类、素材或模板");
 if(categories.length+templates.length+categories.reduce((n,c)=>n+c.items.length,0)>1000)fail("每次最多 1000 项");
 return {schema:"life-workshop",schemaVersion:1,type:"pack",name,categories,templates};
}
export function structure(nodes:TemplateNodeRecord[],parent:string|null=null):Field[]{
 return nodes.filter(n=>n.parentId===parent).sort((a,b)=>a.order-b.order).map(n=>({name:n.title,type:n.kind,config:n.config,children:structure(nodes,n.id)}));
}
