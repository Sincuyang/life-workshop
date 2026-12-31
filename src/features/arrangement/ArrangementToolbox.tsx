import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createMaterialDrag, positionMaterialPreview } from "../../lib/materialDrag";
import { Check, FileText, GripVertical, LayoutGrid, Search, X } from "lucide-react";
import { useProfile } from "../../components/ProfilePanel";
import { activeRoles, roles } from "../../lib/profile";
import { useAppStore } from "../../store";
import { MaterialPicker } from "../../components/MaterialPicker";
import type { TimelineEvent,ContentLibraryItemRecord } from "../../types";
import { cardTemplates, type CardTemplateDefinition as Template } from "../timeline/cardTemplates";
import { defaults, symbols } from "../timeline/materials";
import { saved, toolboxData } from "../timeline/toolboxData";
import { useCatalog } from "../timeline/useCatalog";
import { resolveEventMedia } from "../timeline/eventMedia";
import { cardSymbols, resolveRows, valid, type Project } from "./arrangement";
import "./toolbox.css";

export type Spot = {date:string;offset?:number;minute?:number};
export type Target = (x:number,y:number)=>Spot|undefined;
export type Material = {item:ContentLibraryItemRecord} | {event:TimelineEvent} | {template:Template;local:boolean};
type Tile = {key:string;label:string;glyph?:string;image?:string;hint:string;material:Material};
type Props = {
  p:Project;events:TimelineEvent[];target:React.RefObject<Target>;notice:string;
  useItem:(item:Material,spot:Spot)=>void;close:()=>void;workflow:()=>void;
};
const icons:Record<string,string>={text:"Aa",anniversary:"🎂",holiday:"🏝️",deadline:"⏳",countdown:"⏱️",
  life:"🌱",memory:"📷",place:"📍",milestone:"🏆"};
const tabs=["卡片","图形","事件","内容库"] as const;
const graphic=(t:Template)=>t.create.eventType==="activity" && !!t.create.specialConfig?.glyph;

export function ArrangementToolbox({p,events,target,useItem,close,notice,workflow}:Props){
  const {items}=useCatalog();
  const {profile}=useProfile();
  const collection=useAppStore(s=>s.activeCollectionId);
  const assets=useAppStore(s=>s.assets), urls=useAppStore(s=>s.assetUrls);
  const [tab,setTab]=useState<typeof tabs[number]>("卡片");
  const [group,setGroup]=useState("");
  const [query,setQuery]=useState("");
  const [local,setLocal]=useState(true);
  const [limit,setLimit]=useState(60);
  const list=useRef<HTMLDivElement>(null);
  const [stamp,setStamp]=useState(0);
  const catalog=useMemo(()=>{
    const chosen=activeRoles(profile);
    const order=[...chosen,...roles.filter(r=>!chosen.includes(r))];
    const custom=saved("custom"), mine=saved("mine."+collection);
    const {all,resolve,courses,personalized}=toolboxData(items,profile,order,mine,custom);
    const cards=new Map<string,Template[]>([
      ["基础与特别事件",cardTemplates],
      ["栏目分类",all.filter(t=>t.id.startsWith("category:"))],
      ["已发布模板",all.filter(t=>t.id.startsWith("published:"))],
      ["我的模板",resolve(mine)],["情感",all.filter(t=>t.create.eventType==="bond")],
      ["工坊",all.filter(t=>t.id.startsWith("market:")&&!graphic(t))]
    ]);
    for(const r of order)cards.set(r,[...(r==="大学生"?courses:[]),...personalized.filter(t=>t.hint===r)]);
    const shapes=new Map<string,Template[]>([["常用",defaults],["自定义",resolve(custom)],
      ["工坊图形",all.filter(t=>t.id.startsWith("market:")&&graphic(t))]]);
    for(const t of symbols){
      if(!shapes.has(t.hint))shapes.set(t.hint,[]);
      shapes.get(t.hint)!.push(t);
    }
    const box=tab==="卡片"?cards:shapes;
    const allowed=new Set(all.map(t=>t.id));
    for(const [name,key] of [["收藏","stars"],["最近","recent"]])
      box.set(name,resolve(saved(key).filter(id=>allowed.has(id))).filter(t=>tab==="图形"?graphic(t)||t.id.startsWith("destination:"):!graphic(t)&&!t.id.startsWith("destination:")));
    return new Map([...box].filter(([,entries])=>entries.length));
  },[items,profile,collection,tab,stamp]);
  const linked=useMemo(()=>new Set(p.members.map(m=>m.id)),[p.members]);
  const active=catalog.has(group)?group:[...catalog.keys()][0];
  const key=query.trim().toLowerCase();
  const matches=useMemo(()=>tab==="事件" ? events.filter(e=>valid(e.date)
    && (e.title+" "+e.date+" "+e.category).toLowerCase().includes(key)) : [],[events,key,tab]);
  const covers=useMemo(()=>tab==="事件" ? new Map(assets.map(asset=>[asset.id,asset])) : undefined,[tab,assets]);
  const tiles=useMemo<Tile[]>(()=>{
    if(tab==="事件")return matches.slice(0,limit).map(event=>{
        const image=resolveEventMedia(event,assets,urls,covers).imageUrl;
        const glyph=cardSymbols(resolveRows([{id:event.id,positions:{}}],[event]))[0];
        return {key:event.id,label:event.title,glyph,image,hint:event.date,material:{event}};
      });
    const entries=key?[...new Map([...catalog.values()].flat().map(t=>[t.id,t])).values()]:catalog.get(active)??[];
    return entries.filter(t=>!key || [t.name,t.hint,t.structure,t.create.specialConfig?.landmark,t.create.specialConfig?.glyph]
      .join(" ").toLowerCase().includes(key)).map(template=>({
        key:template.id,label:template.name,image:template.previewImage,
        glyph:template.create.specialConfig?.glyph||icons[template.id],hint:template.structure||template.hint,
        material:{template,local:local && graphic(template)}
      }));
  },[matches,limit,covers,assets,urls,catalog,active,key,tab,local]);
  const [drag]=useState(createMaterialDrag);
  const ghost=useRef<HTMLDivElement>(null);
  const suppress=useRef(false);
  useLayoutEffect(()=>drag.cancel,[drag,tab,group,query,p.id,p.mode,local]);
  useEffect(()=>{list.current?.scrollTo(0,0);setLimit(60)},[tab,group,query]);
  function start(e:PointerEvent<HTMLElement>,tile:Tile){
    suppress.current=false;
    const handle=(e.target as Element).closest(".ar-box-thumb,svg,.mp-grip");
    drag.start(e,{
      scrollable: !handle,
      preview(x,y){
        const el=ghost.current;
        if(!el)return;
        const spot=target.current?.(x,y);
        if(!el.className){
          el.className="ar-box-ghost";
          el.hidden=false;
          el.firstElementChild!.textContent=[tile.glyph,tile.label].filter(Boolean).join(" ");
        }
        positionMaterialPreview(el,x,y);
        const hint=spot?("event" in tile.material?"保留 "+tile.material.event.date:spot.date):"拖到画布内放置";
        if(el.lastElementChild!.textContent!==hint){
          el.lastElementChild!.textContent=hint;
          el.dataset.valid=String(!!spot);
        }
      },
      finish(action,x,y){
        suppress.current=action!=="tap";
        const el=ghost.current;
        if(el){el.className="";el.hidden=true;}
        if(action!=="drop")return;
        const spot=target.current?.(x,y);
        if(spot)useItem(tile.material,spot);
      }
    });
  }
  const graphicTab=tab==="图形"&&tiles.some(t=>"template" in t.material&&graphic(t.material.template));
  return <section className="ar-box" aria-label="人生素材箱" data-arrange-toolbox>
    <div className="ar-row"><LayoutGrid size={17}/><strong>人生素材箱</strong><span className="ar-grow"/>
      <button aria-label="关闭素材箱" onClick={close}><X size={17}/></button></div>
    <div className="ar-tabs">{tabs.map(t=><button key={t} aria-pressed={tab===t}
      onClick={()=>{setTab(t);setQuery("");setGroup("");setStamp(n=>n+1)}}>{t}</button>)}</div>
    {tab==="内容库"?<div className="ar-picker">
      <button onClick={workflow}>套用工作流生成新编排</button>
      <MaterialPicker onPick={item=>useItem({item},{date:p.from})}
        onGrab={(item,e)=>start(e,{key:item.id,label:item.name,hint:item.description,material:{item}})}/>
    </div>:<>
    <div className="ar-row ar-box-filter">
      {tab!=="事件"&&<select aria-label="素材分组" value={active} onChange={e=>{setQuery("");setGroup(e.target.value)}}>
        {[...catalog.keys()].map(name=><option key={name}>{name}</option>)}
      </select>}
      <label><Search size={14}/><input type="search" aria-label="查找素材" placeholder={"搜索全部"+tab} value={query}
        onChange={e=>setQuery(e.target.value)}/></label>
    </div>
    {graphicTab&&<div className="ar-row ar-box-choice"><label><input type="checkbox" checked={local} onChange={e=>setLocal(e.target.checked)}/> 图形便签</label>
      <small>{local?"直接放置 · 仅本项目":"保存为共享事件"}</small></div>}
    <div ref={list} className="ar-box-list" data-kind={tab}>
      {tiles.slice(0,limit).map(tile=>{
        const item=tile.material;
        const event="event" in item?item.event:undefined;
        return <button key={tile.key} data-box-tile aria-label={tile.label} title={tile.label+" · "+tile.hint}
          onPointerDown={e=>start(e,tile)}
          onContextMenu={e=>e.preventDefault()}
          onClick={e=>{if(!e.detail||!suppress.current)useItem(item,{date:p.from})}}>
          <span className="ar-box-thumb">{tile.image?<img src={tile.image} draggable={false} loading="lazy" alt=""/>:tile.glyph||<FileText size={23}/>}</span>
          <span className="ar-box-caption"><b>{tile.label}</b>{event&&<small>{tile.hint}</small>}</span>
          {event&&linked.has(event.id)?<Check size={14} aria-label="已引用"/>:<GripVertical size={13}/>}
        </button>;
      })}
      {!tiles.length&&<small>没有匹配的{tab}，请换个关键词。</small>}
      {limit<(tab==="事件"?matches.length:tiles.length)&&<button className="ar-box-more" onClick={()=>setLimit(n=>n+60)}>显示更多</button>}
    </div>
    </>}
    <small aria-live="polite">{notice||(tab==="事件"?"拖入只引用原件 · 保留原日期":(p.mode==="long"?"拖至临近日期":"拖到目标日期")+" · 点按默认 "+p.from)}</small>
    <div ref={ghost} hidden aria-hidden="true"><b/><small/></div>
  </section>;
}
