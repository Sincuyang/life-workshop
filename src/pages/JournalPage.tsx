import { hiddenEvent } from "../lib/eventPolicy";
import { useViewChange } from "../components/useViewChange";
import { defaults as everyday } from "../features/timeline/materials";
import { AgeBook } from "../features/timeline/AgeBook";
import { ArtPicker } from "../features/timeline/CardArt";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { CalendarDays, Camera, ChevronDown, GalleryHorizontal, ImagePlus, Images, Menu, Smile, SquarePen, X } from "lucide-react";
import { useAppStore } from "../store";
import { useTodayKey } from "../lib/useTodayKey";
import { JournalCalendar } from "../features/journal/JournalCalendar";
import { useCalendarSelection } from "../features/journal/CalendarSelection";
import { JournalPhotoPicker } from "../features/journal/JournalPhotoPicker";
import { directReference } from "../lib/memory/usage";
import {liveQuery} from "dexie";
import {useLocation, useNavigate, useOutletContext} from "react-router-dom";
import {db} from "../db";
import type {Board} from "../lib/studio";
import { EventMoodPicker } from "../components/EventMoodPicker";
import { Button } from "../components/ui/button";
import { DeleteRecordButton } from "../components/RecordRemoval";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { cardTintPalette } from "../features/timeline/cardTints";
import { EventCard } from "../features/timeline/EventCard";
import type { EventMood, EventTypographySettings, TimelineEvent } from "../types";
import "./journalExtras.css";
import "./journalHeader.css";

type Draft = {
  id?: string; title: string; description: string; mood?: EventMood;
  tint: string; typography: EventTypographySettings; files: File[];
  photoIds: string[]; confirmOccurrence: boolean;
  layout: "mixed" | "image" | "text";
};

function draftOf(event?: TimelineEvent): Draft {
  return { id:event?.id, title:event?.title ?? "", description:event?.description ?? "",
    mood:event?.mood, tint:event?.cardTint ?? cardTintPalette[6], typography:event?.typography ?? {},
    files:[], photoIds:[], confirmOccurrence:false, layout:event?.contentType ?? "mixed" };
}

// Draft files are locally owned. Never revoke the shared URLs of saved assets.
function syncPreviewUrls(pool: Map<File, string>, files: File[]) {
  const keep = new Set(files);
  for (const [file, url] of pool) {
    if (!keep.has(file)) {
      URL.revokeObjectURL(url);
      pool.delete(file);
    }
  }
  return files.map(file => {
    const existing = pool.get(file);
    if (existing) return existing;
    const url = URL.createObjectURL(file);
    pool.set(file, url);
    return url;
  });
}

function usePreviews(files: File[]) {
  const pool = useRef(new Map<File, string>());
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    if (files.length || pool.current.size) setUrls(syncPreviewUrls(pool.current, files));
  }, [files]);
  useEffect(() => {
    const owned = pool.current;
    return () => { syncPreviewUrls(owned, []); };
  }, []);
  return urls;
}

function Preview({ event, image, video, photoCount }: { event: TimelineEvent; image: string; video: string; photoCount: number }) {
  const { theme, presentations, activePresentationId } = useAppStore(useShallow(s => ({
    theme:s.theme, presentations:s.presentations, activePresentationId:s.activePresentationId,
  })));
  const box = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState({width:300, height:340});
  useEffect(() => {
    const node = box.current!;
    const measure = () => {
      const width = node.clientWidth, height = parseFloat(getComputedStyle(node).maxHeight) || 340;
      setBounds(old => old.width === width && old.height === height ? old : { width, height });
    };
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(node);
    const viewport = node.closest(".journal-scroll");
    if (viewport) observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(bounds.width / event.width, bounds.height / event.height);
  return <div ref={box} data-journal-preview className="mx-auto w-full max-w-[520px]">
    <div className="pointer-events-none relative mx-auto" style={{width:event.width * scale,height:event.height * scale}}>
      <EventCard event={event} left={0} top={0} visualScale={scale} dark={theme === "dark"}
        imageUrl={image} videoUrl={video} presentation={presentations.find(p=>p.id===activePresentationId) ?? presentations[0]}
        selected={false} dragging={false} photoCount={photoCount} showResizeHandles={false}/>
    </div>
  </div>;
}

const extraLabels = { mood:"心情", quick:"活动速记", special:"特殊事件" };
type Extra = keyof typeof extraLabels;

function JournalExtras({mood, clean, saving, onMood, onSpecial, onActivity, contentAction}: {
  mood?: EventMood;
  clean: boolean;
  saving: boolean;
  onMood: (value?: EventMood) => void;
  onSpecial: (type:"place"|"life"|"memory") => void;
  onActivity: (item: typeof everyday[number]) => void;
  contentAction: ReactNode;
}) {
  const [expanded, setExpanded] = useState<Extra|null>(null);
  const container = useRef<HTMLDivElement>(null);
  const panel = useId();
  const active = clean || expanded === "mood" ? expanded : null;
  useLayoutEffect(()=>{
    const row = container.current;
    const scroller = row?.closest(".journal-scroll");
    if (!active || !row || !scroller) return;
    // On a short screen keep the disclosure buttons in view as the choices open.
    const box = row.getBoundingClientRect(), viewport = scroller.getBoundingClientRect();
    scroller.scrollTop += Math.max(0, Math.min(box.top - viewport.top, box.bottom - viewport.bottom));
  }, [active]);
  const toggle = (name:Extra) => <button type="button" data-journal-extra={name} disabled={saving}
    aria-label={name==="mood" && mood ? "心情 · "+mood.label : undefined}
    aria-expanded={active===name} aria-controls={active===name?panel:undefined}
    onClick={()=>setExpanded(active===name ? null : name)}>
    {name==="mood" && (mood ? <span aria-hidden>{mood.emoji}</span> : <Smile size={16} aria-hidden/>)}
    {name==="mood" && mood ? mood.label : extraLabels[name]}<ChevronDown size={15} aria-hidden/>
  </button>;
  return <div ref={container} className="journal-extras">
    <div className="journal-extra-actions" role="group" aria-label="记录选项">
      {toggle("mood")}
      {clean&&<>{toggle("quick")}{toggle("special")}</>}
      {contentAction}
    </div>
    {active&&<div id={panel} role="group" aria-label={extraLabels[active]}>
      {active==="mood"&&<EventMoodPicker value={mood} onChange={onMood}/>}
      {active==="quick"&&<>
        <p className="mb-2 text-xs text-muted-foreground">点一下，直接保存为当天的活动</p>
        <div className="journal-extra-grid" role="group" aria-label="快速添加活动">
          {everyday.map(t=><button type="button" disabled={saving} key={t.id} data-journal-symbol={t.name}
            className="flex flex-col items-center gap-1 rounded-xl bg-muted py-2 text-xs" onClick={()=>onActivity(t)}>
            <span className="text-xl" aria-hidden>{t.create.specialConfig?.glyph}</span>{t.name}
          </button>)}
        </div>
      </>}
      {active==="special"&&<div className="flex flex-wrap gap-2">
        <button type="button" data-new-place className="min-h-11 rounded-xl bg-secondary px-3 text-sm" onClick={()=>onSpecial("place")}>📍地点</button>
        <button type="button" data-new-life className="min-h-11 flex-auto rounded-xl bg-[#184a43] px-2 text-sm text-white" onClick={()=>onSpecial("life")}>⚑ 人生大事件</button>
        <button type="button" data-new-memory className="min-h-11 flex-auto rounded-xl bg-[#fae8c6] px-2 text-sm text-[#764521]" onClick={()=>onSpecial("memory")}>★ 重要瞬间</button>
      </div>}
    </div>}
  </div>;
}

export function JournalPage() {
  const collection = useAppStore(s => s.activeCollectionId);
  return <Journal key={collection} activeCollectionId={collection}/>;
}

function Journal({ activeCollectionId }: { activeCollectionId: string }) {
  const { events:allEvents, assets, assetRefs, assetUrls, createEvent, editEvent,
    addAssets, openCreateOnDate, openEditEvent, selectEvent, editorOpen } = useAppStore(useShallow(s => ({
      events:s.events, assets:s.assets, assetRefs:s.assetRefs, assetUrls:s.assetUrls,
      createEvent:s.createEvent, editEvent:s.editEvent, addAssets:s.addAssets, openCreateOnDate:s.openCreateOnDate,
      openEditEvent:s.openEditEvent, selectEvent:s.selectEvent, editorOpen:s.editorOpen,
    })));
  const events = useMemo(() => allEvents.filter(e => e.collectionId === activeCollectionId && !hiddenEvent(e)),
    [allEvents, activeCollectionId]);
  const today = useTodayKey();
  const location = useLocation();
  const openNavigation = useOutletContext<{openNavigation?: () => void} | null>()?.openNavigation;
  const [resume] = useState<TimelineEvent | undefined>(() => {
    const previous = location.state?.journalEntry;
    if (!previous) return undefined;
    return events.find(event => event.id === previous.id &&
      event.collectionId === activeCollectionId && event.date === previous.date);
  });
  const [day, setDay] = useState<string>(resume?.date ?? today);
  const [mode, setMode] = useState<"calendar"|"card">(resume && location.state?.journalEntry?.mode === "card" ? "card" : "calendar");
  const [open, setOpen] = useState(Boolean(resume));
  const [editingId, setEditingId] = useState("");
  const [tab, setTab] = useState("内容");
  const [draft, setDraft] = useState(() => draftOf(resume));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const navigate=useNavigate();
  const [studioPhotos,setStudioPhotos]=useState<Map<string,{board:string;name:string;url:string}[]>>(new Map());
  useEffect(()=>{
    const linked=new Set(events.filter(e=>e.studioId).map(e=>e.studioId));
    if(!linked.size){setStudioPhotos(previous=>previous.size ? new Map() : previous);return}
    const subscription=liveQuery(async()=>{
      const row=await db.settings.get("studio.v1."+activeCollectionId);
      const result=new Map<string,{board:string;name:string;url:string}[]>();
      for(const b of (row?.value??[]) as (Board&{id:string})[]){
        if(!linked.has(b.id)||b.mode!=="时间轴")continue;
        for(const c of b.cards){
          if(!c.photo||c.source)continue;
          const entries=result.get(c.date)??[];
          entries.push({board:b.id,name:b.name,url:c.photo});result.set(c.date,entries);
        }
      }
      return result;
    }).subscribe({next:setStudioPhotos,error:()=>setStatus("画布照片暂时无法读取")});
    return ()=>subscription.unsubscribe();
  },[events,activeCollectionId]);
  const previews = usePreviews(draft.files);
  const days = useMemo(() => {
    const groups = new Map<string,TimelineEvent[]>();
    for (const event of events) {
      const group = groups.get(event.date) ?? [];
      group.push(event);
      groups.set(event.date, group);
    }
    for (const group of groups.values()) group.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    return groups;
  },[events]);
  const assetKinds = useMemo(() => new Map(assets.map(asset => [asset.id, asset.kind])), [assets]);
  const images = useMemo(() => {
    const map = new Map<string,string[]>();
    const owners = new Set(events.map(event=>event.id));
    for (const ref of assetRefs) {
      if (!owners.has(ref.eventId) || !directReference(ref) || assetKinds.get(ref.assetId) !== "image" || !assetUrls[ref.assetId]) continue;
      const list = map.get(ref.eventId) ?? [];
      list.push(assetUrls[ref.assetId]);
      map.set(ref.eventId,list);
    }
    for (const event of events) {
      const cover = event.coverAssetId ? assetKinds.get(event.coverAssetId) === "image" && assetUrls[event.coverAssetId] : event.mockImage;
      if (cover) map.set(event.id, [...new Set([cover,...(map.get(event.id) ?? [])])]);
    }
    return map;
  },[events,assetKinds,assetRefs,assetUrls]);
  const records = days.get(day) ?? [];
  const original = records.find(e=>e.id===draft.id);
  const existing = original ? images.get(original.id) ?? [] : [];
  const excludedIds = useMemo(() => {
    const ids = new Set(draft.photoIds);
    if (original) {
      if (original.coverAssetId) ids.add(original.coverAssetId);
      for (const ref of assetRefs) {
        if (ref.eventId === original.id && directReference(ref)) ids.add(ref.assetId);
      }
    }
    return ids;
  }, [original, assetRefs, draft.photoIds]);
  const video = original?.coverAssetId && assetKinds.get(original.coverAssetId)==="video" ? assetUrls[original.coverAssetId] : "";
  const firstNew = previews[0] || assetUrls[draft.photoIds[0]];
  const cover = video ? "" : original?.coverAssetId ? existing[0] || firstNew : firstNew || existing[0];
  const title = draft.title.trim() || Array.from(draft.description.trim().split("\n")[0]).slice(0,24).join("") || draft.mood?.label || "照片日记";
  const fields = { title, description:draft.description.trim(), mood:draft.mood, date:day,
    tags:original?.tags ?? [], category:original?.category ?? "生活", categoryId:original?.categoryId,
    contentType:draft.layout, cardTint:draft.tint, typography:draft.typography };
  const preview: TimelineEvent = { id:"preview", x:0,y:0,width:320,height:200,createdAt:"",updatedAt:"",
    ...original, ...fields, title:!dirty && !original ? "写下这一天" : title };
  const card = mode === "card";
  const editorContent = useViewChange(open ? (card ? tab : "calendar") : null);
  function patch(changes: Partial<Draft>) {
    if (saving) return;
    setDraft(old=>({...old,...changes})); setDirty(true); setError("");
  }
  function addFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    if (files.some(f => !f.size || f.size > 25 * 1024 * 1024 || !f.type.startsWith("image/"))) {
      setError("请选择有效的照片，每张不超过 25 MB。"); return;
    }
    patch({ files: [...draft.files, ...files], layout: draft.layout === "text" ? "mixed" : draft.layout });
  }
  function canLeave() { return !saving && (!dirty || window.confirm("放弃本次未保存的修改？")); }
  const load = useCallback((date:string, event?:TimelineEvent) => {
    setDay(date); setDraft(draftOf(event)); setTab("内容");
    setDirty(false); setError(""); setStatus("");
  }, []);
  const show = useCallback((date:string, asCard=false, fresh=false) => {
    load(date, fresh ? undefined : days.get(date)?.find(e=>!e.eventType || e.eventType==="normal"));
    setMode(asCard ? "card" : "calendar"); setOpen(true);
  }, [days, load]);
  function openContent() {
    if (!original || !canLeave()) return;
    // Store only the entry point on the current history item so system Back also restores it.
    const journalEntry = { id:original.id, date:day, mode };
    navigate(location, { replace:true, state:{...location.state, journalEntry} });
    navigate("/events/" + encodeURIComponent(original.id), { state:{fromJournal:mode} });
  }
  useEffect(() => {
    if (!editingId || editorOpen) return;
    setEditingId("");
    const saved = records.find(event => event.id === editingId && (!event.eventType || event.eventType === "normal"));
    if (saved) { load(day, saved); setOpen(true); }
    else setMode("calendar");
  }, [editingId, editorOpen, day, records, load]);
  function resetEditor() {
    setPicking(false);
    if (location.state?.journalEntry) {
      navigate(location, { replace:true, state:{ ...location.state, journalEntry:undefined } });
    }
    setOpen(false); setMode("calendar"); setDraft(draftOf()); setDirty(false);
    setError("");
  }
  function close() {
    if (canLeave()) resetEditor();
  }
  const submitting = useRef(false);
  async function save() {
    if (saving || submitting.current) return;
    if (!draft.title.trim() && !draft.description.trim() && !draft.mood && !draft.files.length && !draft.photoIds.length && !existing.length && !video) {
      setError("写点文字、选个心情或添加照片后再保存。"); return;
    }
    if (draft.id && !original) { setError("这条记录已变化，请重新打开。"); return; }
    if (!dirty && original) { close(); return; }
    submitting.current = true;
    setSaving(true);
    try {
      if (draft.photoIds.some(id => assetKinds.get(id) !== "image" || !assetUrls[id]))
        throw Error("所选照片已不可用，请移除后重选。");
      if (original) {
        if (draft.files.length || draft.photoIds.length) await addAssets(original.id, draft.files, fields, draft.photoIds);
        else await editEvent(original.id, fields);
        selectEvent(original.id);
      } else await createEvent({
        ...fields, files:draft.files, existingAssetIds:draft.photoIds,
        ...(draft.confirmOccurrence && day <= today ? { occurrenceStatus: "occurred" } : {}),
      });
      resetEditor(); setStatus(day+" 已保存");
    } catch (e) { setError(e instanceof Error ? e.message : "保存失败，草稿已保留。"); }
    finally { submitting.current = false; setSaving(false); }
  }
  const selection = useCalendarSelection(days,images,setStatus);
  const contentAction = original && <Button type="button" data-journal-content variant="secondary" className="min-h-11"
    disabled={saving} onClick={openContent}>事件内容与字段</Button>;
  const switcher = <div className="journal-modes" role="group" aria-label="记录模式">
    <button data-mode="calendar" aria-pressed={!card} onClick={()=>setMode("calendar")}><CalendarDays size={16}/>日历</button>
    <button data-mode="card" aria-pressed={card} onClick={()=>open ? setMode("card") : show(day,true)}><GalleryHorizontal size={16}/>卡片</button>
  </div>;
  return <main className="journal-page" data-journal data-inline-header={!!openNavigation || undefined}
    style={{gridTemplateRows:"auto minmax(0,1fr) auto"}}>
    {openNavigation && <h1 className="sr-only">记录</h1>}
    <div className="journal-tools flex items-center justify-between gap-2">
      {selection.header ?? <>
        {openNavigation ? <div className="journal-mode-group">
          <Button type="button" variant="ghost" size="icon" data-mobile-menu aria-label="打开导航"
            title="打开导航" onClick={openNavigation}><Menu size={20} aria-hidden/></Button>
          {switcher}
        </div> : switcher}
        <AgeBook/>
        <div className="journal-record-buttons">
          {selection.entry}
          {day !== today && <Button data-journal-write-today variant="secondary"
            onClick={()=>show(today,false,true)}>写今天</Button>}
          <Button data-journal-write-selected title={"记录 "+day} aria-label={"写一条 · "+(day === today ? "今天" : day)}
            onClick={()=>show(day,false,true)}>
            <SquarePen size={15} aria-hidden/><span><span className="journal-write-label">写一条 · </span>{day === today ? "今天" : day}</span>
          </Button>
        </div>
      </>}
    </div>
    <JournalCalendar today={today} selectedDate={day} days={days} images={images} studioPhotos={studioPhotos}
      onSelectDate={show} batch={selection.batch}/>
    <div className="journal-actions flex flex-wrap items-center justify-between gap-2">
      {selection.actions ?? <span className="text-xs text-muted-foreground" role="status">{status || "点日期记录 · 上下滑动浏览"}</span>}
    </div>

    <Dialog open={open} onOpenChange={v=>{if(!v)close();}}>
      <DialogContent data-journal-editor data-card-mode={card} className="journal-sheet" onOpenAutoFocus={e=>e.preventDefault()}>
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <DialogTitle className="text-sm">{day}{dirty && <span className="ml-1 text-xs font-normal text-muted-foreground">未保存</span>}</DialogTitle>{switcher}
        </div>
        <DialogDescription className="sr-only">编辑当天记录，切换模式会保留草稿</DialogDescription>
        <div ref={editorContent} className="journal-scroll scrollbar-thin" aria-busy={saving}>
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
            <div className="journal-stage"><Preview event={preview} image={cover || ""} video={video} photoCount={draft.files.length + draft.photoIds.length + existing.length}/></div>
            <div className="journal-tabs">{["内容","照片","样式"].map(name=><button key={name} aria-pressed={name===tab} onClick={()=>setTab(name)}>{name}</button>)}</div>
          </>}
          {(!card || tab==="内容") && <>
            <input className="journal-field" aria-label="标题" maxLength={60} value={draft.title} onChange={e=>patch({title:e.target.value})} placeholder="标题（选填）"/>
            <textarea data-diary className="journal-field" rows={card?3:4} value={draft.description} onChange={e=>patch({description:e.target.value})} placeholder="今天发生了什么？" aria-label="日记"/>
          </>}
          {(!card || tab==="照片") && <div className="grid gap-2">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="添加照片">
              <label className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-secondary text-xs font-medium focus-within:ring-2 focus-within:ring-primary">
                <ImagePlus size={19}/>本机相册
                <input data-journal-photos className="sr-only" type="file" accept="image/*" multiple disabled={saving} onChange={e=>addFiles(e.currentTarget)}/>
              </label>
              <label className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-accent text-xs font-medium text-accent-foreground focus-within:ring-2 focus-within:ring-primary">
                <Camera size={19}/>拍照
                <input data-journal-camera className="sr-only" type="file" accept="image/*" capture="environment" disabled={saving} onChange={e=>addFiles(e.currentTarget)}/>
              </label>
              <button type="button" data-journal-library disabled={saving} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-secondary text-xs font-medium"
                onClick={()=>setPicking(true)}><Images size={19}/>资料库</button>
            </div>
            <div className="flex gap-2 overflow-x-auto empty:hidden">
            {previews.map((url,i)=><div key={url + i} className="relative shrink-0"><img src={url} alt="待添加照片" className="h-20 w-20 rounded-xl object-cover"/>
              <button aria-label="移除待添加照片" disabled={saving} className="absolute right-0 top-0 rounded-full bg-black/60 p-3 text-white" onClick={()=>patch({files:draft.files.filter((_,j)=>i!==j)})}><X size={16}/></button></div>)}
            {draft.photoIds.map(id=><div key={id} data-journal-linked={id} className="relative h-20 w-20 shrink-0">
              {assetUrls[id] ? <img src={assetUrls[id]} alt="待关联照片" className="h-full w-full rounded-xl object-cover"/> :
                <span className="flex h-full items-end justify-center rounded-xl bg-muted pb-2 text-xs">照片已失效</span>}
              <button type="button" aria-label="移除待关联照片" disabled={saving} className="absolute right-0 top-0 rounded-full bg-black/60 p-3 text-white"
                onClick={()=>patch({photoIds:draft.photoIds.filter(item=>item!==id)})}><X size={16}/></button>
            </div>)}
            {existing.map(url=><img key={url} src={url} alt="已有照片" className="h-20 w-20 shrink-0 rounded-xl object-cover"/>)}
            </div>
          </div>}
          {(!card || tab==="内容")&&<JournalExtras key={draft.id ?? day} mood={draft.mood} clean={!original&&!dirty} saving={saving}
            onMood={mood=>patch({mood})} contentAction={contentAction}
            onSpecial={type=>{setOpen(false);setMode("calendar");openCreateOnDate(day,type);}}
            onActivity={async t=>{
              setSaving(true);setError("");
              try{
                await createEvent({...t.create,date:day,category:"未分类",files:[],tags:[t.hint]});
                setOpen(false);setMode("calendar");setStatus(day+" · "+t.name+" 已添加");
              }catch{setError("未能保存活动，请重试。")}finally{setSaving(false)}
            }}/>}
          {card && tab==="样式" && <>
            <ArtPicker value={draft.typography.art} onChange={art=>patch({typography:{...draft.typography,art}})}/>
            <span className="text-xs text-muted-foreground">卡片底色</span>
            <div className="grid grid-cols-6 gap-2">{cardTintPalette.map(tint=><button key={tint} aria-label={"底色 "+tint} aria-pressed={draft.tint===tint}
              className="h-9 rounded-xl border aria-pressed:ring-2 aria-pressed:ring-primary" style={{backgroundColor:tint}} onClick={()=>patch({tint})}/>)}</div>
            <div className="journal-tabs">{(["mixed","image","text"] as const).map((layout,i)=><button key={layout} aria-pressed={draft.layout===layout} disabled={layout==="image"&&!cover&&!video} onClick={()=>patch({layout})}>{["图文","图片","文字"][i]}</button>)}</div>
            <label className="flex items-center gap-4 text-sm">字号<input type="range" min="0" max="2" step="1" className="min-w-0 flex-1" value={draft.typography.fontSize==="large"?2:draft.typography.fontSize==="small"?0:1} onChange={e=>patch({typography:{...draft.typography,fontSize:(["small","medium","large"] as const)[Number(e.target.value)]}})}/>{{auto:"自动",small:"小",medium:"中",large:"大"}[draft.typography.fontSize || "auto"]}</label>
            <div className="journal-tabs">{(["auto","left","center"] as const).map((align,i)=><button key={align} aria-pressed={(draft.typography.horizontalAlign??"auto")===align} onClick={()=>patch({typography:{...draft.typography,horizontalAlign:align}})}>{["自动对齐","左对齐","居中"][i]}</button>)}</div>
          </>}
          {card && tab!=="内容" && contentAction}
          {!original && day<=today && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input data-journal-occurred type="checkbox" className="h-5 w-5 accent-primary" disabled={saving} checked={draft.confirmOccurrence}
              onChange={e=>patch({confirmOccurrence:e.currentTarget.checked})}/>
            同时标为已发生
            <span className="text-xs text-muted-foreground">不勾选则待确认</span>
          </label>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-t pt-2 sm:gap-2">
          {original && <DeleteRecordButton record={original} className="h-11 gap-1 px-2" disabled={saving}
            onBusyChange={setSaving} onDeleted={()=>{
              resetEditor();
              setStatus(day+" 已删除一条记录");
            }}/>}
          <button className="mr-auto h-11 px-1 text-sm text-primary" disabled={saving} onClick={()=>{
            if(!canLeave())return;
            if(original){
              setEditingId(original.id);setOpen(false);setDirty(false);setDraft(draftOf());openEditEvent(original.id);
            }else{
              resetEditor();openCreateOnDate(day);
            }
          }}>{original?"完整编辑":"添加事件"}</button>
          <Button type="button" className="h-11 px-2 sm:px-4" variant="secondary" disabled={saving} data-discard-journal onClick={close}>不保存</Button>
          <Button className="h-11 min-w-16 px-2 sm:px-4" disabled={saving} data-save-journal onClick={save}>{saving?"保存中…":"保存"}</Button>
        </div>
        <JournalPhotoPicker open={picking} onOpenChange={setPicking} excludedIds={excludedIds} onConfirm={ids=>patch({
          photoIds:[...new Set([...draft.photoIds,...ids])], layout:draft.layout==="text"?"mixed":draft.layout,
        })}/>
      </DialogContent>
    </Dialog>
  </main>;
}
