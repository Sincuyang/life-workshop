import {Link,useSearchParams} from "react-router-dom";
import {MaterialPicker} from "../../components/MaterialPicker";
import {useViewChange} from "../../components/useViewChange";
import {Settings2} from "lucide-react";
import {useCatalog} from "./useCatalog";
import {BondBook,usePeople} from "../../components/BondBook";
import {bondGroups} from "../../lib/bonds";
import {bondCards,bondSymbols} from "./materials";
import {ProfilePanel,useProfile} from "../../components/ProfilePanel";
import {activeRoles,roles,type Role} from "../../lib/profile";
import {identityTemplate} from "./materials";
import { TravelBoard } from "./TravelBoard";
import { TimelineMore } from "./TimelineMore";
import { BatchPanel } from "./BatchPanel";
import { defaults, categories, material, symbols } from "./materials";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";
import { localDateKey } from "../../importantEvents";
import "./toolbox.css";

import {saved,writeIds,toolboxData} from "./toolboxData";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createMaterialDrag, positionMaterialPreview } from "../../lib/materialDrag";
import { Grip, LayoutGrid, ListFilter, MapPin, X } from "lucide-react";
import { EventCard } from "./EventCard";
import { cardTemplates, type CardTemplateDefinition, type CardTemplateId } from "./cardTemplates";
import { builtInPresentations } from "../../presentations";

const presentation = builtInPresentations("2026-01-01T00:00:00.000Z")[0];
const previewScale = 0.46;
const compactPreviewScale = 0.3;
const shelfTabs = ["常用","内容库","工坊","分类","模板","情感","专属","卡片","地点","收藏","最近","自定义"];
const touchTabs = ["常用","卡片","最近","收藏","分类","模板","内容库","工坊","情感","专属","地点","自定义"];
const shelfSizes = [32,54,88];

const TemplateCardPreview = memo(function TemplateCardPreview({ template, dark, scale = previewScale }: { template: CardTemplateDefinition; dark: boolean; scale?: number }) {
  const event = template.previewEvent;
  return <div data-card-preview className="relative overflow-hidden rounded-[10px]" style={{ width: event.width * scale, height: event.height * scale }}>
    <EventCard event={event} left={0} top={0} presentation={presentation} visualScale={scale} imageUrl={template.previewImage} selected={false} photoCount={template.id === "multi-image" ? 3 : 0} dragging={false} dark={dark} onPointerDown={() => undefined} onResizePointerDown={() => undefined} />
  </div>;
});

export function CardTemplateLibrary({
  open,
  onOpenChange,
  dark,
  onDragMove,
  onDrop,
  onTapTemplate,onLocate,scope,filterBy,
  compact = false,canDrag=true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dark: boolean;
  onDragMove: (templateId: CardTemplateId, clientX: number, clientY: number) => void;
  onDrop: (templateId: CardTemplateId, clientX: number, clientY: number,personId?:string) => Promise<TimelineEvent|undefined>;
  onTapTemplate: (templateId: CardTemplateId,date?:string,personId?:string) => Promise<TimelineEvent|undefined>;
  scope:string;filterBy:(v:string)=>void;
  onLocate:(event:TimelineEvent)=>void;
  compact?: boolean;canDrag?:boolean;
}) {
  const {items,resolveTemplate:lookup}=useCatalog();
  const [params]=useSearchParams();
  const [cat,setCat]=useState("");
  const categoryCards=useMemo(()=>[...items.values()].filter(t=>t.id.startsWith("category:")),[items]);
  const published=useMemo(()=>[...items.values()].filter(t=>t.id.startsWith("published:")),[items]);
  const {people,key:peopleKey}=usePeople();
  const [who,setWho]=useState(()=>localStorage.getItem("default:"+peopleKey)||"");
  useEffect(()=>setWho(localStorage.getItem("default:"+peopleKey)||""),[peopleKey]);
  const personId=people.some(p=>p.id===who)?who:undefined;
  const [bondTab,setBondTab]=useState("情感卡片");
  const [aim,setAim]=useState(false);
  const [pending,setPending]=useState<CardTemplateId|null>(null);
  const [drag]=useState(createMaterialDrag);
  const [dragging, setDragging] = useState<CardTemplateDefinition>();
  const tray=useRef<HTMLElement>(null);
  const preview=useRef<HTMLDivElement>(null);
  const marker=useRef<HTMLDivElement>(null);
  const day=useRef<HTMLSpanElement>(null);
  const tabs=useRef<HTMLElement>(null);

  function pointerDown(event: ReactPointerEvent<HTMLDivElement>, template: CardTemplateDefinition) {
    if (busy || pending) return;
    const id=template.id;
    const handle=(event.target as Element).closest("[data-glyph],[data-card-preview]");
    const touch=event.pointerType==="touch";
    // In point mode the whole grid scrolls. Otherwise only the image is a touch handle.
    const direct=canDrag && !(touch && (!handle || (compact && aim)));
    const startX=event.clientX,startY=event.clientY;
    let vertical=false;
    drag.start(event,{
      scrollable:!direct,
      lift(x,y){
        if(!direct)return;
        // Expose the underlying date/card even on a flick that ends before the first paint.
        if(tray.current)tray.current.dataset.moving="true";
        vertical=!!document.querySelector("[data-vertical-timeline]");
        if(preview.current)positionMaterialPreview(preview.current,x,y);
        if(marker.current)marker.current.style.transform=`translate3d(${x}px,${y}px,0)`;
        setDragging(template);
      },
      preview(x,y){
        if(!direct)return;
        if(marker.current)marker.current.style.transform=`translate3d(${x}px,${y}px,0)`;
        const group=vertical && document.elementFromPoint(x,y)?.closest<HTMLElement>("[data-vertical-day]");
        const label=vertical ? (group && group.dataset.verticalDay) || date || today : "";
        if(day.current && day.current.textContent!==label)day.current.textContent=label;
        if(preview.current)positionMaterialPreview(preview.current,x,y);
        if(!vertical)onDragMove(id,x,y);
      },
      finish(action,x,y,moved){
        if(action==="tap"){tap(id);return;}
        if(!moved || !direct)return;
        if(!vertical)onDragMove(id,-1,-1);
        if(action==="drop" && (!touch || Math.hypot(x-startX,y-startY)>=16))dropAt(id,x,y);
        if(tray.current)tray.current.dataset.moving="false";
        if(day.current)day.current.textContent="";
        setDragging(undefined);
      }
    });
  }

  const [stick,setStick]=useState(false);
  const [batch,setBatch]=useState(false);
  const selected=useAppStore(s=>s.selectedEventId?s.events.find(e=>e.id===s.selectedEventId&&e.collectionId===s.activeCollectionId):undefined);
  async function decorate(id:CardTemplateId,point?:{x:number;y:number}){
    const t=lookup(id);
    if(t?.create.eventType!=="activity"){setMessage("请使用活动图形作为贴纸");return}
    const el=point?document.elementFromPoint(point.x,point.y)?.closest<HTMLElement>("[data-timeline-viewport] [data-event-card],[data-vertical-timeline] [data-event-card]"):null;
    const state=useAppStore.getState();
    const target=point?state.events.find(e=>e.id===el?.dataset.eventCard):selected;
    if(!target){setMessage("先选卡片，或拖动图形到卡片上");return}
    const old=target.stickers??[];
    if(old.length>=8){setMessage("每张卡最多 8 枚贴纸");return}
    const rect=el?.getBoundingClientRect();
    const limit=(n:number)=>Math.min(87,Math.max(13,n));
    const x=point&&rect?limit((point.x-rect.left)*100/rect.width):85-old.length%4*22;
    const y=point&&rect?limit((point.y-rect.top)*100/rect.height):old.length<4?16:84;
    try{
      await state.saveStickers(target,[...old,{glyph:t.create.specialConfig!.glyph!,name:t.name,x,y}]);
      state.selectEvent(target.id);setMessage("已贴到 "+target.title);
    }catch{setMessage("卡片已变化，请重试")}
  }
  function dropAt(id:CardTemplateId,x:number,y:number){
    const el=document.elementFromPoint(x,y);
    if(!el?.closest("[data-timeline-viewport],[data-vertical-timeline]")){
      setMessage("请放在时间轴画布或日期分组内");return;
    }
    if(stick){void decorate(id,{x,y});return}
    const day=el.closest<HTMLElement>("[data-vertical-day]")?.dataset.verticalDay;
    void place(id,()=>el.closest("[data-vertical-timeline]")?onTapTemplate(id,day||date||today,personId):onDrop(id,x,y,personId));
  }
  const {profile}=useProfile();
  const chosen=useMemo(()=>activeRoles(profile),[profile]);
  const order=useMemo(()=>[...chosen,...roles.filter(r=>!chosen.includes(r))],[chosen]);
  const project=useAppStore(s=>s.activeCollectionId);
  useLayoutEffect(()=>{setPending(null)},[project,open]);
  useEffect(()=>{
    if(!pending||!open)return;
    // Wait for a real click, so scrolling the date list or cancelling a touch never writes an event.
    const controller=new AbortController();
    const options={capture:true,signal:controller.signal};
    const onAxis=(e:MouseEvent)=>e.target instanceof Element && e.target.closest("[data-timeline-viewport],[data-vertical-timeline]");
    let start:PointerEvent|undefined;
    const clear=()=>{start=undefined};
    document.addEventListener("pointerdown",e=>{
      clear();
      if(!onAxis(e))return;
      e.stopPropagation();
      if(e.button===0 && e.isPrimary)start=e;
    },options);
    document.addEventListener("pointermove",e=>{
      if(start && (e.pointerId!==start.pointerId || Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>8))clear();
    },options);
    document.addEventListener("pointercancel",clear,options);
    document.addEventListener("click",e=>{
      if(!onAxis(e))return;
      e.preventDefault();e.stopPropagation();
      if(!start || Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>8)return;
      clear();
      dropAt(pending,e.clientX,e.clientY);
      setPending(null);
    },options);
    document.addEventListener("keydown",e=>{if(e.key==="Escape")setPending(null)},options);
    window.addEventListener("blur",clear,{signal:controller.signal});
    return ()=>controller.abort();
  },[pending,open,project]);
  const mineKey="mine."+project;
  const [mine,setMine]=useState(()=>saved(mineKey));
  useEffect(()=>{setMine(saved(mineKey));setHistory([]);setMessage("")},[mineKey]);
  function saveSelected(){
    if(!selected)return;
    const c=selected.specialConfig;
    const t=identityTemplate((c?.pack as Role)||chosen[0]||"大学生",c?.glyph||"🔖",selected.title,c?.fields??{},selected.description);
    const next=[t.id,...mine.filter(id=>id!==t.id)];
    setMine(next);writeIds(mineKey,next);setMessage("本机已保存文字和专属字段");choose("我的模板");
  }
  const [tab,setTab]=useState(params.get("box")==="library"?"内容库":params.get("box")==="market"?"工坊":params.get("box")==="categories"?"分类":params.get("box")==="templates"?"模板":"常用"), [query,setQuery]=useState(""), [date,setDate]=useState("");
  const [size,setSize]=useState(54);
  const shelfContent=useViewChange(open?tab:null);
  const grip=useRef<{pointer:number; start:number; size:number; side:boolean}>();
  function startResize(e: ReactPointerEvent<HTMLElement>) {
    if(!compact || !e.isPrimary || e.button!==0)return;
    const side=window.matchMedia("(orientation:landscape)").matches;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current={pointer:e.pointerId,start:side?e.clientX:e.clientY,size,side};
  }
  function resizeShelf(e: ReactPointerEvent<HTMLElement>) {
    const drag=grip.current;
    if(!drag || drag.pointer!==e.pointerId)return;
    const delta=drag.start-(drag.side?e.clientX:e.clientY);
    const steps=Math.abs(delta)<24?0:Math.abs(delta)>140?2:1;
    setSize(shelfSizes[Math.max(0,Math.min(2,shelfSizes.indexOf(drag.size)+Math.sign(delta)*steps))]);
  }
  const [stars,setStars]=useState(()=>saved("stars")), [recent,setRecent]=useState(()=>saved("recent")), [custom,setCustom]=useState(()=>saved("custom"));
  const [glyph,setGlyph]=useState("🌱"), [name,setName]=useState(""), [message,setMessage]=useState("");
  const [history,setHistory]=useState<{event:TimelineEvent;id?:CardTemplateId;material?:string;removed:boolean}[]>([]);
  const [busy,setBusy]=useState(false);
  const scroll=useRef<HTMLDivElement>(null);
  const today=localDateKey();
  async function place(id:CardTemplateId|undefined,run:()=>Promise<TimelineEvent|undefined>,material?:string) {
    if(busy)return;
    setBusy(true);
    try {
      const event=await run();
      if(!event)return;
      if(id){
        const next=[id,...recent.filter(x=>x!==id)].slice(0,40);
        writeIds("recent",next);setRecent(next);
      }
      setHistory(old=>[...old.filter(h=>!h.removed).slice(-29),{event,id,material,removed:false}]);
      setMessage(event.date+" · "+event.title+" 已添加");
    }catch{setMessage("未能保存，请检查本地存储后重试");}
    finally{setBusy(false)}
  }
  function tap(id:CardTemplateId){
    if(aim){setPending(id);return;}
    if(stick){void decorate(id);return;}
    void place(id,()=>onTapTemplate(id,date||today,personId));
  }
  const cursor=history.filter(h=>!h.removed).length;
  async function step(redo:boolean){
    if(busy)return;
    const item=history[redo?cursor:cursor-1];
    if(!item)return;
    const state=useAppStore.getState();
    const {event,id}=item;
    if(event.collectionId!==state.activeCollectionId){setMessage("请切回原项目操作");return;}
    setBusy(true);
    try{
      let current=event;
      if(redo){
        const {x,y,width,height}=event;
        if(item.material){
          current=await state.createEvent({title:event.title,date:event.date,description:event.description,category:event.category,
            libraryItemId:item.material,tags:event.tags,files:[],position:{x,y,width,height}});
        }else{
          if(!id)return;
          const entry=lookup(id);if(!entry||entry.create.templateVersionId!==event.templateVersionId){setMessage("模板版本已变动，请重新添加");return;}
          current=await state.createEvent({...entry.create,personId:event.personId,date:event.date,category:entry.categoryName??event.category,tags:event.tags,files:[],position:{x,y,width,height}});
        }
      }else{
        const live=state.events.find(e=>e.id===event.id);
        if(!live || live.updatedAt!==event.updatedAt || live.coverAssetId || state.eventContentNodes.some(n=>n.eventId===event.id&&n.updatedAt!==event.createdAt)){
          setHistory([]);setMessage("记录已变动，已停止撤销");return;
        }
        await state.deleteEvent(event.id);
      }
      setHistory(old=>old.map(h=>h===item?{...h,event:current,removed:!redo}:h));
      setMessage((redo?"已恢复 · ":"已撤销 · ")+event.title);
    }catch{setMessage("操作失败，请检查记录");}
    finally{setBusy(false)}
  }
  function star(id:CardTemplateId){
    const next=stars.includes(id)?stars.filter(x=>x!==id):[id,...stars];
    setStars(next);writeIds("stars",next);
  }
  function choose(value:string){
    if(value==="内容库"){setStick(false);setAim(false);setPending(null)}
    setMessage("");setQuery("");setTab(value);scroll.current?.scrollTo(0,0);
  }
  const key=query.trim().toLowerCase();
  useLayoutEffect(()=>{
    const rail=tabs.current;
    const active=rail?.querySelector<HTMLElement>("[aria-pressed=true]");
    if(!rail || !active)return;
    rail.scrollLeft=active.offsetLeft-(rail.clientWidth-active.offsetWidth)/2;
  },[tab,open,batch,compact]);
  useLayoutEffect(()=>drag.cancel,[drag,open,project,tab,query,batch,stick,compact,canDrag]);
  const {resolve,all,courses,personalized}=useMemo(()=>toolboxData(items,profile,order,mine,custom),[items,profile,order,mine,custom]);
  const cards=key ? all.filter(t=>
    (t.name+t.hint+(t.structure??"")+(t.create.specialConfig?.landmark??"")+(t.create.specialConfig?.glyph??"")).toLowerCase().includes(key)) :
    tab==="工坊"?[...items.values()].filter(t=>t.id.startsWith("market:")):
    tab==="分类"?(cat?[...items.values()].filter(t=>t.create.categoryId===cat):categoryCards):
    tab==="模板"?published:
    tab==="情感"?bondTab==="情感卡片"?bondCards:bondSymbols.filter(t=>t.hint===bondTab):
    tab==="收藏"?resolve(stars):tab==="最近"?resolve(recent):tab==="自定义"?resolve(custom):
    tab==="我的模板"?resolve(mine):tab==="专属"?[...courses,...personalized.filter(t=>chosen.includes(t.hint as Role))]:
    roles.includes(tab as Role)?[...(tab==="大学生"?courses:[]),...personalized.filter(t=>t.hint===tab)]:
    tab==="常用"?defaults:tab==="卡片"?cardTemplates:tab==="地点"?[lookup("place")!,...symbols.filter(t=>t.hint===tab)]:symbols.filter(t=>t.hint===tab);
  // Touch editors already have a toolbar trigger. Keep the selected shelf tab
  // and size while showing the classic presentation, without a floating opener.
  if(!open && compact)return null;
  if(!open)return <button data-open-card-library onClick={()=>onOpenChange(true)} className="absolute right-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-2 rounded-l-xl border bg-card px-2 py-4 text-xs shadow-lg"><LayoutGrid size={16}/><span style={{writingMode:"vertical-rl"}}>素材箱</span></button>;
  const changeTool = (mode: "stick" | "batch" | null) => {
    setMessage("");
    setPending(null);
    setStick(mode === "stick");
    setBatch(mode === "batch");
    if (mode === "stick") choose("常用");
    if (compact && (batch || mode === "batch")) setSize(mode === "batch" ? 88 : 54);
  };
  const materialTools = (close?: () => void) => <>
        <Link data-manage-materials to={"/materials?tab="+(tab==="内容库"?"library":tab==="分类"?"categories":"templates")} className="p-1" onClick={close} aria-label="管理分类和模板" title="管理分类和模板"><Settings2 size={17}/>{compact&&"管理分类和模板"}</Link>
        <TravelBoard/>
        <button data-stick-mode className="rounded-lg px-2 py-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" aria-pressed={stick} onClick={()=>{close?.();changeTool(stick?null:"stick")}}>{compact&&stick?"退出贴纸":"贴纸"}</button>
        <button data-batch-mode className="rounded-lg px-2 py-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" aria-pressed={batch} onClick={()=>{close?.();changeTool(batch?null:"batch")}}>{compact&&batch?"退出批量":"批量"}</button>
  </>;
  return <>
    {pending&&<button autoFocus className="absolute left-1/2 top-2 z-50 flex min-h-11 max-w-[94%] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={()=>setPending(null)}>
      <span className="truncate">{stick?"点卡片贴上":"点时间轴放置"}「{lookup(pending)?.name}」</span><span>取消</span>
    </button>}
    <aside ref={tray} data-moving={!!dragging||!!pending} data-card-template-library data-compact={compact} data-shelf-size={size} data-point-mode={aim}
      aria-label="人生素材箱" className="material-box absolute z-40 flex flex-col rounded-2xl border bg-card text-foreground shadow-2xl">
      <div className="shelf-header flex shrink-0 items-center gap-2 px-3 py-2">
        <strong className="shelf-grip flex-1 truncate text-sm" title={compact?"拖动调整素材箱大小":undefined}
          onPointerDown={startResize} onPointerMove={resizeShelf}
          onPointerUp={()=>{grip.current=undefined}}
          onPointerCancel={()=>{if(grip.current)setSize(grip.current.size);grip.current=undefined}}
          onLostPointerCapture={()=>{grip.current=undefined}}>
          {compact?<><Grip size={16} aria-hidden/>素材箱</>:"人生素材箱"}
        </strong>
        {compact ? <>
          {(stick||batch)&&<button type="button" data-exit-shelf-mode aria-pressed="true" onClick={()=>changeTool(null)}>{batch?"退出批量":"退出贴纸"}</button>}
          <TimelineMore area="shelf">{close=><div className="tool-grid">{materialTools(close)}</div>}</TimelineMore>
        </> : materialTools()}
        {compact && <button className="px-2 text-xs" onClick={()=>setSize(size===54?88:size===88?32:54)}>{size===54?"展开":size===88?"收起":"半屏"}</button>}
        <button data-close-card-library aria-label="关闭素材箱" className="p-1" onClick={()=>onOpenChange(false)}><X size={17}/></button>
      </div>
      <div className="shelf-filters flex shrink-0 gap-1 px-2">
        {batch||tab==="内容库"?<span className="flex-1 self-center text-xs">{batch?"选择起始日期":"点选素材创建事件"}</span>:<input aria-label="搜索素材" type="search" placeholder="搜索素材" className="h-9 min-w-0 flex-1 rounded-lg bg-muted px-2 text-xs" value={query} onChange={e=>{setQuery(e.target.value);scroll.current?.scrollTo(0,0)}}/>}
        {!batch&&tab!=="内容库"&&<button data-aim aria-pressed={aim} title="先点选素材，再点时间轴放置" className="flex items-center justify-center gap-1 rounded-lg bg-muted px-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>{setAim(!aim);setMessage("")}}>{compact&&<MapPin size={14}/>}点选放置</button>}
        <input aria-label="点击添加日期" type="date" className="h-9 w-[126px] rounded-lg bg-muted px-1 text-xs" min="2000-01-01" max="2100-12-31" value={date||today} onChange={e=>{if(e.target.validity.valid)setDate(e.target.value)}}/>
      </div>
      {batch?<BatchPanel day={date||today} custom={custom}/>:<>
      {stick&&<div className="shelf-stickers flex items-center gap-1 px-3 pt-1 text-xs"><span className="min-w-0 flex-1 truncate">{selected?"贴到 "+selected.title:"拖到卡片上或先选卡片"}</span>
        {selected?.stickers?.map((s,i)=><button key={i} aria-label={"移除贴纸"+s.name} className="py-1" onClick={async()=>{try{await useAppStore.getState().saveStickers(selected,selected.stickers!.filter((_,j)=>i!==j));setMessage("贴纸已移除")}catch{setMessage("移除失败，请重试")}}}>{s.glyph}×</button>)}</div>}
      <div className="shelf-sections flex shrink-0 items-center">
        <nav ref={tabs} aria-label="素材分区" className="relative min-w-0 flex-1">{(compact?touchTabs:shelfTabs).map(t=><button key={t} aria-pressed={!key&&tab===t} onClick={()=>choose(t)}>{t}</button>)}</nav>
        <label className="shelf-jump">
          <ListFilter size={15}/>全部
          <select aria-label="全部素材分区" value="" onChange={e=>choose(e.target.value)}>
            <option value="" disabled>选择素材分区</option>
            <optgroup label="分区">{shelfTabs.map(t=><option key={t}>{t}</option>)}</optgroup>
            <optgroup label="生活分类">{categories.filter(t=>t!=="情感").map(t=><option key={t}>{t}</option>)}</optgroup>
            <optgroup label="个人模板与身份">{["我的模板",...order].map(t=><option key={t}>{t}</option>)}</optgroup>
          </select>
        </label>
      </div>
      {(tab==="情感"||personId)&&<BondBook value={personId??""} change={id=>{setWho(id);localStorage.setItem("default:"+peopleKey,id)}}/>}
      {tab==="内容库"?<div ref={shelfContent} className="shelf-body flex min-h-0 flex-1 flex-col gap-2 border-y p-2">
        <MaterialPicker onPick={item=>void place(undefined,()=>useAppStore.getState().createEvent({
          title:item.name,date:date||today,description:"",category:"生活",libraryItemId:item.id,tags:[],files:[]
        }),item.id)}/>
        <Link className="mt-auto text-xs" to="/materials?tab=library">管理共享素材 ↗</Link>
      </div>:<div ref={shelfContent} className="shelf-body flex min-h-0 flex-1 border-y">
        <div className="box-groups">{tab==="分类"&&!key?<><button aria-pressed={!cat} onClick={()=>setCat("")}>全部</button>{categoryCards.map(t=><button key={t.id} title={t.name} className="truncate" aria-pressed={cat===t.create.categoryId} onClick={()=>{setCat(t.create.categoryId!);scroll.current?.scrollTo(0,0)}}>{t.name}</button>)}</>:tab==="情感"&&!key?["情感卡片",...Object.keys(bondGroups)].map(g=><button key={g} data-bond-group={g} aria-pressed={bondTab===g} onClick={()=>{setBondTab(g);scroll.current?.scrollTo(0,0)}}>{g}</button>):["我的模板",...chosen,...categories.filter(c=>c!=="情感"),...order.filter(r=>!chosen.includes(r))].map(t=><button key={t} aria-pressed={!key&&tab===t} onClick={()=>choose(t)}>{t}</button>)}</div>
        <div ref={scroll} className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {tab==="工坊"&&<Link className="mb-3 block rounded-lg bg-muted p-3 text-sm" to="/materials?tab=market">打开工坊市场 · 安装与导入 →</Link>}
          {(tab==="分类"||tab==="模板")&&!key&&<div className="mb-2 flex flex-wrap gap-2 text-xs">
            <Link className="rounded-md bg-muted p-2" to="/materials?tab=categories">管理分类</Link>
            <Link className="rounded-md bg-muted p-2" to="/materials?tab=templates">编辑模板</Link>
            {tab==="模板"&&<button className="rounded-md bg-muted p-2" onClick={()=>choose("我的模板")}>文字模板</button>}
            <p className="text-muted-foreground">{tab==="分类"?"左侧选分类查看关联模板，拖出分类卡可直接记一条。":"已发布模板 · 新建时复制完整结构"}</p>
          </div>}
          {tab==="情感"&&!key&&<select aria-label="情感时间线筛选" value={scope} className="mb-2 h-9 w-full rounded-lg bg-muted px-2 text-xs" onChange={e=>filterBy(e.target.value)}>
            <option value="">时间线筛选 · 全部记录</option>
            <option value="all">只看情感与关系</option><option value="hide">暂时隐藏情感与人物记录</option>
            {[...new Set(people.map(p=>p.kind))].map(k=><option key={k} value={"kind:"+k}>只看 · {k}</option>)}
            {people.map(p=><option key={p.id} value={p.id}>只看 · {p.name}</option>)}
          </select>}
          {(tab==="专属"||tab==="我的模板")&&!key&&<div className="mb-2 flex flex-wrap gap-1"><ProfilePanel compact/><button className="rounded-lg bg-muted p-2 text-xs" disabled={!selected} onClick={saveSelected}>{selected?"保存选中卡片为文字模板":"先选卡片可保存文字模板"}</button></div>}
          {tab==="自定义"&&!key&&<form className="mb-3 flex gap-1" onSubmit={e=>{
            e.preventDefault();if(!name.trim()||!glyph.trim())return;
            const id=material("自定义",glyph.trim(),name.trim()).id;
            const next=[id,...custom.filter(x=>x!==id)];setCustom(next);writeIds("custom",next);setName("");
          }}>
            <input aria-label="自定义图形" className="w-10 rounded-lg bg-muted text-center" maxLength={16} value={glyph} onChange={e=>setGlyph(e.target.value)}/>
            <input aria-label="素材名称" required maxLength={24} className="h-10 min-w-0 flex-1 rounded-lg bg-muted px-2 text-xs" value={name} onChange={e=>setName(e.target.value)} placeholder="素材名称"/>
            <button className="rounded-lg bg-primary px-2 text-xs text-primary-foreground">保存</button>
          </form>}
          {!cards.length&&<p className="p-4 text-xs text-muted-foreground">{key?"没有匹配的素材":tab==="模板"?"还没有发布的模板。点「编辑模板」创建并发布。":tab==="分类"?"请选择已有分类":tab==="专属"?"设置身份后，这里会出现专属卡片":tab==="我的模板"?"已保存的文字模板会出现在这里":tab==="收藏"?"点素材右上角的星标收藏":tab==="最近"?"使用过的图形和地点会出现在这里":"输入图形和名称，创建自己的素材"}</p>}
          <div className="box-grid">
            {cards.map(t=>{
              const icon=t.create.eventType==="identity"||t.create.eventType==="bond"?undefined:t.create.specialConfig?.glyph;
              return <div key={t.id} className={"box-cell "+(!icon?"wide":"")}>
                <div role="button" tabIndex={0} data-template-card={t.id} aria-label={t.name} title={t.create.specialConfig?.landmark||t.name}
                  onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!busy&&!pending&&!e.repeat)tap(t.id)}}}
                  onPointerDown={e=>pointerDown(e,t)} onDragStart={e=>e.preventDefault()}
                  onContextMenu={e=>{e.preventDefault();if(!compact)star(t.id)}} style={{touchAction:"pan-y"}}>
                  {icon?<span data-glyph={icon} style={{touchAction:canDrag&&!(compact&&aim)?"none":"pan-y"}}>{t.id.startsWith("market:")&&t.previewImage?<img draggable={false} className="size-10 rounded-lg object-cover" src={t.previewImage}/>:icon}</span>:<TemplateCardPreview template={t} dark={dark} scale={Math.min(compact?compactPreviewScale:previewScale,172/t.previewEvent.width)}/>}
                  <b>{t.name}</b>
                  {t.categoryName&&<small className="max-w-full truncate px-2 text-[11px] text-muted-foreground">{t.hint}</small>}
                </div>
                {tab==="我的模板"&&!key&&<button style={{left:0}} aria-label="移除模板" onClick={()=>{const next=mine.filter(id=>id!==t.id);setMine(next);writeIds(mineKey,next)}}>×</button>}
                <button aria-label={"收藏"+t.name} aria-pressed={stars.includes(t.id)} onClick={()=>star(t.id)}>{stars.includes(t.id)?"★":"☆"}</button>
              </div>
            })}
          </div>
        </div>
      </div>}
      <div data-has-history={history.length>0} className="shelf-actions flex shrink-0 items-center gap-2 px-2 py-1 text-[11px]">
        <span title={message} role="status" className="min-w-0 flex-1 truncate text-muted-foreground">{message||(tab==="内容库"?"按所选日期引用，原始标题保留":aim?stick?"先选贴纸，再点卡片":"先选素材，再点时间轴":stick?"贴纸模式 · 不创建新事件":compact&&canDrag?"拖图放置 · 滑文字浏览 · 点按日期添加":canDrag?"点击按日期添加，拖图形按落点添加":"选择上方日期，点击素材添加")}</span>
        {cursor>0&&(history[cursor-1].event.templateVersionId||history[cursor-1].material)&&<Link data-fill-content to={"/events/"+history[cursor-1].event.id}>填内容</Link>}
        {cursor>0&&history[cursor-1].event.eventType==="bond"&&<button data-edit-bond onClick={()=>useAppStore.getState().openEditEvent(history[cursor-1].event.id)}>补时间</button>}
        {cursor>0&&<button data-locate-material onClick={()=>{const e=useAppStore.getState().events.find(e=>e.id===history[cursor-1]?.event.id&&e.collectionId===useAppStore.getState().activeCollectionId);if(e){onOpenChange(false);onLocate(e)}else setMessage("当前项目中没有这条记录")}}>定位</button>}
        <button className="h-8 disabled:opacity-40" disabled={busy||!cursor} onClick={()=>step(false)}>撤销</button>
        <button className="h-8 disabled:opacity-40" disabled={busy||cursor===history.length} onClick={()=>step(true)}>重做</button>
      </div>
    </>}
    </aside>
    {compact&&<div ref={marker} hidden={!dragging} aria-hidden className="shelf-drop-point"/>}
    <div ref={preview} data-template-drag-preview={dragging?true:undefined} hidden={!dragging}
      aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[90] text-4xl">
      <span ref={day} className="block rounded-lg bg-card p-1 text-xs empty:hidden"/>
      {dragging && (dragging.create.specialConfig?.glyph||<TemplateCardPreview template={dragging} dark={dark} scale={0.3}/>)}
    </div>
  </>;
}
