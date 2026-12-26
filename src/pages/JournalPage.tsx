import { defaults as everyday } from "../features/timeline/materials";
import { AgeBook } from "../features/timeline/AgeBook";
import { ArtPicker } from "../features/timeline/CardArt";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, GalleryHorizontal, ImagePlus, Plus, X } from "lucide-react";
import { useAppStore } from "../store";
import { useTodayKey } from "../lib/useTodayKey";
import { adjacentMonth, monthCells } from "../lib/calendar";
import {liveQuery} from "dexie";
import {useNavigate} from "react-router-dom";
import {db} from "../db";
import type {Board} from "../lib/studio";
import { EventMoodPicker } from "../components/EventMoodPicker";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { cardTintPalette } from "../features/timeline/cardTints";
import { EventCard } from "../features/timeline/EventCard";
import type { EventMood, EventTypographySettings, TimelineEvent } from "../types";

type Draft = {
  id?: string; title: string; description: string; mood?: EventMood;
  tint: string; typography: EventTypographySettings; files: File[];
  layout: "mixed" | "image" | "text";
};

function draftOf(event?: TimelineEvent): Draft {
  return { id:event?.id, title:event?.title ?? "", description:event?.description ?? "",
    mood:event?.mood, tint:event?.cardTint ?? cardTintPalette[6], typography:event?.typography ?? {},
    files:[], layout:event?.contentType ?? "mixed" };
}

function usePreviews(files: File[]) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const next = files.map(file => URL.createObjectURL(file));
    setUrls(next);
    return () => next.forEach(url => URL.revokeObjectURL(url));
  }, [files]);
  return urls;
}

function Preview({ event, image, video, photoCount }: { event: TimelineEvent; image: string; video: string; photoCount: number }) {
  const { theme, presentations, activePresentationId } = useAppStore();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useEffect(() => {
    const node = box.current!;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    setWidth(node.clientWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(width / event.width, 340 / event.height);
  return <div ref={box} data-journal-preview className="mx-auto w-full max-w-[520px]">
    <div className="pointer-events-none relative mx-auto" style={{width:event.width * scale,height:event.height * scale}}>
      <EventCard event={event} left={0} top={0} visualScale={scale} dark={theme === "dark"}
        imageUrl={image} videoUrl={video} presentation={presentations.find(p=>p.id===activePresentationId) ?? presentations[0]}
        selected={false} dragging={false} photoCount={photoCount} showResizeHandles={false}/>
    </div>
  </div>;
}

export function JournalPage() {
  const collection = useAppStore(s => s.activeCollectionId);
  return <Journal key={collection}/>;
}

function Journal() {
  const { activeCollectionId, collections, events, assets, assetRefs, assetUrls, createEvent, editEvent,
    addAssets, openCreateOnDate, openEditEvent, selectEvent } = useAppStore();
  const today = useTodayKey();
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(today.slice(0,7));
  const [mode, setMode] = useState<"calendar"|"card">("calendar");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("内容");
  const [draft, setDraft] = useState(() => draftOf());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const navigate=useNavigate();
  const [studioPhotos,setStudioPhotos]=useState<Map<string,{board:string;name:string;url:string}[]>>(new Map());
  useEffect(()=>{
    const linked=new Set(events.filter(e=>e.collectionId===activeCollectionId&&e.studioId).map(e=>e.studioId));
    if(!linked.size){setStudioPhotos(new Map());return}
    const subscription=liveQuery(async()=>{
      const row=await db.settings.get("studio.v1."+activeCollectionId);
      const result=new Map<string,{board:string;name:string;url:string}[]>();
      for(const b of (row?.value??[]) as (Board&{id:string})[]){
        if(!linked.has(b.id)||b.mode!=="时间轴")continue;
        for(const c of b.cards){
          if(!c.date.startsWith(month+"-")||!c.photo||c.source)continue;
          const entries=result.get(c.date)??[];
          entries.push({board:b.id,name:b.name,url:c.photo});result.set(c.date,entries);
        }
      }
      return result;
    }).subscribe({next:setStudioPhotos,error:()=>setStatus("画布照片暂时无法读取")});
    return ()=>subscription.unsubscribe();
  },[month,events,activeCollectionId]);
  const start = useRef<{ x:number; y:number } | null>(null);
  const previews = usePreviews(draft.files);
  const cells = monthCells(month);
  const days = useMemo(() => {
    const groups = new Map<string,TimelineEvent[]>();
    for (const event of events) {
      if (event.collectionId !== activeCollectionId) continue;
      const group = groups.get(event.date) ?? [];
      group.push(event);
      groups.set(event.date, group);
    }
    for (const group of groups.values()) group.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    return groups;
  },[events,activeCollectionId]);
  const images = useMemo(() => {
    const map = new Map<string,string[]>();
    const ids = new Set(assets.filter(a=>a.kind==="image").map(a=>a.id));
    for (const ref of assetRefs) {
      if ((ref.targetType && ref.targetType!=="event") || !ids.has(ref.assetId) || !assetUrls[ref.assetId]) continue;
      const list = map.get(ref.eventId) ?? [];
      list.push(assetUrls[ref.assetId]);
      map.set(ref.eventId,list);
    }
    for (const event of events) {
      const cover = event.coverAssetId ? ids.has(event.coverAssetId) && assetUrls[event.coverAssetId] : event.mockImage;
      if (cover) map.set(event.id, [...new Set([cover,...(map.get(event.id) ?? [])])]);
    }
    return map;
  },[events,assets,assetRefs,assetUrls]);
  const records = days.get(day) ?? [];
  const original = records.find(e=>e.id===draft.id);
  const existing = original ? images.get(original.id) ?? [] : [];
  const video = original?.coverAssetId && assets.find(a=>a.id===original.coverAssetId)?.kind==="video" ? assetUrls[original.coverAssetId] : "";
  const cover = video ? "" : original?.coverAssetId ? existing[0] : previews[0] || existing[0];
  const title = draft.title.trim() || Array.from(draft.description.trim().split("\n")[0]).slice(0,24).join("") || draft.mood?.label || "照片日记";
  const fields = { title, description:draft.description.trim(), mood:draft.mood, date:day,
    tags:original?.tags ?? [], category:original?.category ?? "生活", categoryId:original?.categoryId,
    contentType:draft.layout, cardTint:draft.tint, typography:draft.typography };
  const preview: TimelineEvent = { id:"preview", x:0,y:0,width:320,height:200,createdAt:"",updatedAt:"",
    ...original, ...fields, title:!dirty && !original ? "写下这一天" : title };
  const card = mode === "card";
  function patch(changes: Partial<Draft>) {
    if (saving) return;
    setDraft(old=>({...old,...changes})); setDirty(true); setError("");
  }
  function canLeave() { return !saving && (!dirty || window.confirm("放弃本次未保存的修改？")); }
  function load(date:string, event?:TimelineEvent) {
    setDay(date); setMonth(date.slice(0,7)); setDraft(draftOf(event)); setTab("内容");
    setDirty(false); setError(""); setStatus("");
  }
  function show(date:string, asCard=false, fresh=false) {
    load(date, fresh ? undefined : days.get(date)?.find(e=>!e.eventType || e.eventType==="normal"));
    setMode(asCard ? "card" : "calendar"); setOpen(true);
  }
  function close() {
    if (!canLeave()) return;
    setOpen(false); setMode("calendar"); setDraft(draftOf()); setDirty(false);
  }
  function changeMonth(value:string) {
    if (!/^20\d\d-(0[1-9]|1[0-2])$|^2100-(0[1-9]|1[0-2])$/.test(value)) return;
    setMonth(value); setDay(value === today.slice(0,7) ? today : value+"-01"); setStatus("");
  }
  async function save() {
    if (saving) return;
    if (!draft.title.trim() && !draft.description.trim() && !draft.mood && !draft.files.length && !existing.length && !video) {
      setError("写点文字、选个心情或添加照片后再保存。"); return;
    }
    if (draft.id && !original) { setError("这条记录已变化，请重新打开。"); return; }
    if (!dirty && original) { close(); return; }
    setSaving(true);
    try {
      if (original) {
        if (draft.files.length) await addAssets(original.id, draft.files, fields);
        else await editEvent(original.id, fields);
        selectEvent(original.id);
      } else await createEvent({...fields,files:draft.files});
      setDirty(false); setDraft(draftOf()); setOpen(false); setMode("calendar"); setStatus(day+" 已保存");
    } catch (e) { setError(e instanceof Error ? e.message : "保存失败，草稿已保留。"); }
    finally { setSaving(false); }
  }
  const switcher = <div className="journal-modes" role="group" aria-label="记录模式">
    <button data-mode="calendar" aria-pressed={!card} onClick={()=>setMode("calendar")}><CalendarDays size={16}/>日历</button>
    <button data-mode="card" aria-pressed={card} onClick={()=>open ? setMode("card") : show(day,true)}><GalleryHorizontal size={16}/>卡片</button>
  </div>;
  return <main className="journal-page" data-journal>
    <div className="flex items-center justify-between gap-2">
      {switcher}
      <AgeBook/>
    </div>
    <div className="flex items-center gap-1">
      <button className="journal-icon" aria-label="上个月" disabled={month==="2000-01"} onClick={()=>changeMonth(adjacentMonth(month,-1))}><ChevronLeft size={20}/></button>
      <input aria-label="年月" type="month" min="2000-01" max="2100-12" value={month} onChange={e=>changeMonth(e.target.value)} className="min-w-0 flex-1 bg-transparent text-center font-semibold"/>
      <button className="journal-icon" aria-label="下个月" disabled={month==="2100-12"} onClick={()=>changeMonth(adjacentMonth(month,1))}><ChevronRight size={20}/></button>
      <button className="h-10 px-2 text-sm font-medium text-primary" onClick={()=>changeMonth(today.slice(0,7))}>今天</button>
    </div>
    <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">{[..."日一二三四五六"].map(d=><span key={d}>周{d}</span>)}</div>
    <div className="journal-month" style={{gridTemplateRows:"repeat("+cells.length/7+",1fr)"}}
      onTouchStart={e=>{const t=e.touches[0];start.current={x:t.clientX,y:t.clientY};}}
      onTouchEnd={e=>{if(!start.current)return;const t=e.changedTouches[0],dx=t.clientX-start.current.x;
        if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(t.clientY-start.current.y)*1.5)changeMonth(adjacentMonth(month,dx>0?-1:1)); start.current=null;}}>
      {cells.map((key,i)=>{
        if (!key) return <span key={i}/>;
        const list = days.get(key) ?? [];
        const photo = list.find(e=>e.contentType!=="text" && images.has(e.id));
        const mood = list.find(e=>e.mood)?.mood;
        const symbol=list.find(e=>e.specialConfig?.glyph)?.specialConfig?.glyph??(list.some(e=>e.eventType==="place")?"📍":"");
        return <button key={key} data-day={key} aria-label={key+"，"+list.length+" 条记录"+(mood?"，"+mood.label:"")}
          className="journal-day" aria-current={key===today?"date":undefined} aria-pressed={key===day} onClick={()=>show(key)}>
          {photo?<img src={images.get(photo.id)?.[0]} alt="" loading="lazy"/>:studioPhotos.has(key)&&<img data-studio-photo src={studioPhotos.get(key)?.[0].url} alt="主题画布照片" loading="lazy"/>}
          <span>{Number(key.slice(-2))}</span>
          {list.length>1 && <small>{list.length}</small>}
          {mood || symbol ? <b>{mood?.emoji||symbol}</b> : list.length>0 && <i/>}
        </button>;
      })}
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-muted-foreground" role="status">{status || "点日期记录 · 左右滑动换月"}</span>
      <Button className="h-11" title={"记录 "+day} onClick={()=>show(day,false,true)}><Plus size={16}/>写一条</Button>
    </div>

    <Dialog open={open} onOpenChange={v=>{if(!v)close();}}>
      <DialogContent data-journal-editor data-card-mode={card} className="journal-sheet" onOpenAutoFocus={e=>e.preventDefault()}>
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <DialogTitle className="text-sm">{day}</DialogTitle>{switcher}
        </div>
        <DialogDescription className="sr-only">编辑当天记录，切换模式会保留草稿</DialogDescription>
        <div className="journal-scroll scrollbar-thin" aria-busy={saving}>
          {studioPhotos.has(day)&&<div className="flex gap-2 overflow-x-auto py-1" aria-label="当天画布照片">
            {studioPhotos.get(day)?.map((item,i)=><button key={i} type="button" className="flex shrink-0 items-center gap-2 rounded-xl border p-2 text-xs" onClick={()=>{
              if(canLeave())navigate("/studio?board="+encodeURIComponent(item.board));
            }}><img className="h-12 w-12 rounded-md object-cover" src={item.url} alt=""/>{item.name} ↗</button>)}
          </div>}
          {records.length>0 && <div className="journal-tabs overflow-x-auto" aria-label="当天记录">
            <button aria-pressed={!draft.id} onClick={()=>{if(canLeave())load(day);}}>＋ 新记录</button>
            {records.map(event=><button key={event.id} aria-pressed={draft.id===event.id} onClick={()=>{
              if(draft.id===event.id || !canLeave())return;
              if(event.eventType && event.eventType!=="normal"){setOpen(false);setDirty(false);setDraft(draftOf());setMode("calendar");openEditEvent(event.id);}
              else load(day,event);
            }}>{event.title}</button>)}
          </div>}
          {card && <>
            <div className="journal-stage"><Preview event={preview} image={cover || ""} video={video} photoCount={draft.files.length + (original?.coverAssetId ? existing.length : 0)}/></div>
            <div className="journal-tabs">{["内容","照片","样式"].map(name=><button key={name} aria-pressed={name===tab} onClick={()=>setTab(name)}>{name}</button>)}</div>
          </>}
          {(!card || tab==="内容") && <>
            {!original && !dirty && <div className="flex gap-2">
              <button data-new-place className="rounded-xl bg-secondary px-2 text-sm" onClick={()=>{setOpen(false);setMode("calendar");openCreateOnDate(day,"place");}}>📍地点</button>
              <button data-new-life className="flex-1 rounded-xl bg-[#184a43] py-3 text-sm text-white" onClick={()=>{setOpen(false);setMode("calendar");openCreateOnDate(day,"life");}}>⚑ 人生大事件</button>
              <button data-new-memory className="flex-1 rounded-xl bg-[#fae8c6] py-3 text-sm text-[#764521]" onClick={()=>{setOpen(false);setMode("calendar");openCreateOnDate(day,"memory");}}>★ 重要瞬间</button>
            </div>}
            {!original && !dirty && <div className="flex gap-1 overflow-x-auto pb-1" aria-label="快速添加活动">
              {everyday.map(t=><button type="button" disabled={saving} key={t.id} data-journal-symbol={t.name} className="flex w-14 shrink-0 flex-col items-center gap-1 rounded-xl bg-muted py-2 text-xs" onClick={async()=>{
                setSaving(true);setError("");
                try{
                  await createEvent({...t.create,date:day,category:"未分类",files:[],tags:[t.hint]});
                  setOpen(false);setMode("calendar");setStatus(day+" · "+t.name+" 已添加");
                }catch{setError("未能保存活动，请重试。")}finally{setSaving(false)}
              }}><span className="text-xl">{t.create.specialConfig?.glyph}</span>{t.name}</button>)}
            </div>}
            <EventMoodPicker value={draft.mood} onChange={mood=>patch({mood})}/>
            <input className="journal-field" aria-label="标题" maxLength={60} value={draft.title} onChange={e=>patch({title:e.target.value})} placeholder="标题（选填）"/>
            <textarea data-diary className="journal-field" rows={card?3:4} value={draft.description} onChange={e=>patch({description:e.target.value})} placeholder="今天发生了什么？" aria-label="日记"/>
          </>}
          {(!card || tab==="照片") && <div className="flex gap-2 overflow-x-auto">
            <label className="grid h-20 w-20 shrink-0 cursor-pointer place-content-center justify-items-center gap-1 rounded-xl border border-dashed bg-accent text-xs text-accent-foreground">
              <ImagePlus size={21}/>添加照片
              <input data-journal-photos className="sr-only" type="file" accept="image/*" multiple onChange={e=>{
                const files=Array.from(e.currentTarget.files ?? []);e.currentTarget.value="";
                if(!files.length)return;
                if(files.some(f=>f.size>25*1024*1024||!f.type.startsWith("image/"))){setError("请选择每张不超过 25 MB 的照片。");return;}
                patch({files:[...draft.files,...files],layout:draft.layout==="text"?"mixed":draft.layout});
              }}/>
            </label>
            {previews.map((url,i)=><div key={url} className="relative shrink-0"><img src={url} alt="待添加照片" className="h-20 w-20 rounded-xl object-cover"/>
              <button aria-label="移除待添加照片" className="absolute right-0 top-0 rounded-full bg-black/60 p-2 text-white" onClick={()=>patch({files:draft.files.filter((_,j)=>i!==j)})}><X size={16}/></button></div>)}
            {existing.map(url=><img key={url} src={url} alt="已有照片" className="h-20 w-20 shrink-0 rounded-xl object-cover"/>)}
          </div>}
          {card && tab==="样式" && <>
            <ArtPicker value={draft.typography.art} onChange={art=>patch({typography:{...draft.typography,art}})}/>
            <span className="text-xs text-muted-foreground">卡片底色</span>
            <div className="grid grid-cols-6 gap-2">{cardTintPalette.map(tint=><button key={tint} aria-label={"底色 "+tint} aria-pressed={draft.tint===tint}
              className="h-9 rounded-xl border aria-pressed:ring-2 aria-pressed:ring-primary" style={{backgroundColor:tint}} onClick={()=>patch({tint})}/>)}</div>
            <div className="journal-tabs">{(["mixed","image","text"] as const).map((layout,i)=><button key={layout} aria-pressed={draft.layout===layout} disabled={layout==="image"&&!cover&&!video} onClick={()=>patch({layout})}>{["图文","图片","文字"][i]}</button>)}</div>
            <label className="flex items-center gap-4 text-sm">字号<input type="range" min="0" max="2" step="1" className="min-w-0 flex-1" value={draft.typography.fontSize==="large"?2:draft.typography.fontSize==="small"?0:1} onChange={e=>patch({typography:{...draft.typography,fontSize:(["small","medium","large"] as const)[Number(e.target.value)]}})}/>{{auto:"自动",small:"小",medium:"中",large:"大"}[draft.typography.fontSize || "auto"]}</label>
            <div className="journal-tabs">{(["auto","left","center"] as const).map((align,i)=><button key={align} aria-pressed={(draft.typography.horizontalAlign??"auto")===align} onClick={()=>patch({typography:{...draft.typography,horizontalAlign:align}})}>{["自动对齐","左对齐","居中"][i]}</button>)}</div>
          </>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <button className="h-11 text-sm text-primary" onClick={()=>{
            if(!canLeave())return;setOpen(false);setDirty(false);setMode("calendar");setDraft(draftOf());
            if(original)openEditEvent(original.id);else openCreateOnDate(day);
          }}>{original?"完整编辑":"添加事件"}</button>
          <span className="text-xs text-muted-foreground">{dirty?"未保存":""}</span>
          <Button className="h-11" disabled={saving} data-save-journal onClick={save}>{saving?"保存中…":original?"保存修改":"保存记录"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </main>;
}
