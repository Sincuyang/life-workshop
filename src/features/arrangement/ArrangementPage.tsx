import { hiddenEvent } from "../../lib/eventPolicy";
import { DockTools } from "../timeline/TimelineDock";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LayoutGrid, ArrowLeft, ArrowLeftRight, ArrowUpDown, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Maximize, BookOpen, Layers, Palette, Pencil, Plus, Ruler, StickyNote, Trash2, Unlink } from "lucide-react";
import type { PresentationRecord, TimelineEvent } from "../../types";
import { useAppStore } from "../../store";
import { createId } from "../../db";
import { useArtLibrary } from "../../components/ArtLibrary";
import { DeleteRecordButton } from "../../components/RecordRemoval";
import { applyAxisArt, filterPresentationEvents, normalizePresentation, presentationsForTimeline, resolvePresentationForTimeline } from "../../lib/presentationSchemes";
import { themes, preset } from "../../lib/axisArt";
import { resolveEventMedia } from "../timeline/eventMedia";
import { DateFields, RecordForm, Sheet, Sources, Timing } from "./ArrangementPanels";
import { useLibraryCovers } from "../../components/MaterialPicker";
import { SaveWorkflow,useRecipes } from "../../pages/CreativeSpaces";
import { layout,skin } from "../../lib/studio";
import { WorkflowBuilder } from "../../components/WorkflowBuilder";
import { materialIndex, materialLabels, workflowMembers } from "../../lib/sharedMaterials";
import { ArrangementToolbox, type Material, type Spot, type Target } from "./ArrangementToolbox";
import type { CardTemplateDefinition } from "../timeline/cardTemplates";
import { saved as savedIds, writeIds } from "../timeline/toolboxData";
import { ArrangementCanvas, type Change } from "./ArrangementCanvas";
import { cardSymbols, day, DAY, extent, iso, layouts, overlaps, place, rangeOf, resolveRows, valid, validEventDate, type Member, type Project, type Range, type Row, type Side } from "./arrangement";
import { changeLinkedDate, loadBook, project, saveBook, storageKey, type Book } from "./projects";
import "./arrangement.css";

export function ArrangementPage({preview}:{preview:boolean}) {
  const [search,setSearch]=useSearchParams();
  const { activeCollectionId:collection,activeWorkspaceId:workspace,activeTimelineViewId:view,
    presentations,activePresentationId,presentationDefaults,events,assets,assetUrls,timelineOrientation,contentLibraryItems }=useAppStore();
  const scoped=useMemo(()=>events.filter(e=>!hiddenEvent(e)&&e.collectionId===collection && (!e.workspaceId || e.workspaceId===workspace))
    .sort((a,b)=>a.date.localeCompare(b.date)),[events,collection,workspace]);
  const key=storageKey(workspace,collection);
  const [snapshot,setSnapshot]=useState(()=>loadBook(key,project("我的时间编排",timelineOrientation==="vertical" || window.innerWidth<600,scoped)));
  const book=snapshot.value;
  const current=book.projects.find(p=>p.id===book.active)!;
  const [temporary,setTemporary]=useState<Partial<Project>>({});
  // The workbench always renders a long axis. Leave the original mode and
  // free positions in the book so an old project survives a round trip.
  const p=useMemo<Project>(()=>({...current,...(preview?temporary:{}),mode:"long"}),[current,temporary,preview]);
  const [panel,setPanel]=useState<"sources"|"dates"|"new"|"rename"|"looks"|"record"|"note"|"detail"|"actions"|null>(null);
  const [range,setRange]=useState<Range>(p);
  const [name,setName]=useState("");
  const [recordDate,setRecordDate]=useState("");
  const [box,setBox]=useState(false);
  const target=useRef<Target>(null);
  const [draft,setDraft]=useState<{template:CardTemplateDefinition;spot:Spot}>();
  const [reveal,setReveal]=useState<{id:string}>();
  // Preview has its own selection and temporary layout. Never replace the edit selection.
  const [editSelection,select]=useState("");
  const [previewSelection,selectPreview]=useState("");
  const selected=preview?previewSelection:editSelection;
  useEffect(()=>{if(!preview){selectPreview("");setTemporary({})}},[preview]);
  const [notice,setNotice]=useState("");
  const timeout=useRef<number>();
  const [busy,setBusy]=useState(false);
  const [workflow,setWorkflow]=useState("");
  const [savingRecipe,setSavingRecipe]=useState(false);
  const {recipes}=useRecipes(!!workflow);
  useEffect(()=>{
    if(preview || !search.has("workflow"))return;
    setWorkflow(search.get("workflow")||"pick");
    const next=new URLSearchParams(search);next.delete("workflow");setSearch(next,{replace:true});
  },[search,setSearch,preview]);
  const index=useMemo(()=>materialIndex(contentLibraryItems),[contentLibraryItems]);
  const protectedIds=useMemo(()=>new Set(events.filter(hiddenEvent).map(e=>e.id)),[events]);
  const rows=useMemo(()=>resolveRows(p.members.filter(m=>m.note || !protectedIds.has(m.id)),scoped).map(r=>{
    const names=materialLabels(r.member.note?.materialIds,index);
    return names?{...r,title:[r.title,names].filter(Boolean).join(" · ")}:r;
  }),[p.members,scoped,index,protectedIds]);
  const available=presentationsForTimeline(presentations,collection,view);
  const fallback=resolvePresentationForTimeline(presentations,activePresentationId,presentationDefaults,collection,view);
  const library=useArtLibrary(true);
  const saved=library.entries.filter(a=>a.source===collection && !a.refId.startsWith("presentation:"));
  const artIndex=themes.findIndex((_,i)=>p.look==="art:"+i);
  const art=artIndex>=0?preset(artIndex):saved.find(a=>"saved:"+a.refId===p.look)?.art;
  const scheme=available.find(a=>"scheme:"+a.id===p.look);
  const orientation=p.vertical?"vertical":"horizontal";
  const appearance=art ? applyAxisArt(fallback,art,orientation) : normalizePresentation(scheme||fallback,orientation);
  const rules=appearance.display!.content;
  const eligible=useMemo(()=>{
    if(!preview)return rows;
    const ids=new Set(filterPresentationEvents(scoped,rules).map(event=>event.id));
    return rows.filter(r=>r.event?ids.has(r.event.id):rules.categoryMode!=="include" && rules.eventMode!=="include");
  },[rows,scoped,preview,rules.categoryMode,rules.eventMode,JSON.stringify(rules.categoryIds),JSON.stringify(rules.eventIds)]);
  const visible=useMemo(()=>eligible.filter(r=>overlaps(r,p)),[eligible,p.from,p.to]);
  const row=eligible.find(r=>r.member.id===selected);
  const cover=useLibraryCovers();
  const media=row?.event && (!preview || rules.showImages) ? resolveEventMedia(row.event,assets,assetUrls) : undefined;
  const missingLook=!scheme && !art && p.look!=="current";

  function notify(text:string) {
    setNotice(text);
    window.clearTimeout(timeout.current);
    timeout.current=window.setTimeout(()=>setNotice(""),4800);
  }
  function navigate(action:"back"|"mode") {
    const next=new URLSearchParams(search);
    if(action==="back") next.delete("arrange");
    else if(preview) next.delete("mode");
    else next.set("mode","showcase");
    setPanel(null);
    if(action==="back"){next.delete("mode");setBox(false);setDraft(undefined)}
    setSearch(next);
  }
  function save(value:Book) {
    if(preview) return false;
    try {setSnapshot(saveBook(key,snapshot,value));return true}
    catch(err) {notify(err instanceof Error?err.message:"本机保存失败，请检查存储空间。");return false}
  }
  function patch(change:Partial<Project>) {
    if(preview) {setTemporary(t=>({...t,...change}));return true}
    return save({...book,projects:book.projects.map(item=>item.id===p.id?{...item,...change}:item)});
  }
  function changeRange(next:Range) {
    if(!valid(next.from)||!valid(next.to)||next.from>next.to) return notify("日期超出可用范围。");
    patch({from:next.from,to:next.to,period:next.period});
  }
  function editProject(kind:"dates"|"new"|"rename") {
    setRange({from:p.from,to:p.to,period:p.period});
    setName(kind==="new"?"":p.name);
    setPanel(kind);
  }
  function add(m:Member,date:string,offset?:number) {
    if(preview || p.members.some(a=>a.id===m.id)) return false;
    const member=offset==null?m:place(m,p,{offset});
    const expand=date<p.from||date>p.to;
    const ok=patch({members:[...p.members,member],...(expand?{from:date<p.from?date:p.from,to:date>p.to?date:p.to,period:"自定义"}:{})});
    if(ok){setReveal({id:m.id});notify(expand?"已加入，并扩展日期范围":"已加入当前编排")}
    return ok;
  }
  function link(id:string,offset?:number) {
    const event=scoped.find(e=>e.id===id);
    if(!event||!valid(event.date)||preview)return;
    const existing=p.members.find(m=>m.id===id);
    if(existing){
      const expand=event.date<p.from||event.date>p.to;
      if((offset!==undefined||expand) && !patch({
        members:p.members.map(m=>m.id===id && offset!==undefined ? place(m,p,{offset}):m),
        ...(expand?{from:event.date<p.from?event.date:p.from,to:event.date>p.to?event.date:p.to,period:"自定义"}:{})
      }))return;
      setReveal({id});notify("已定位现有引用 · 原日期不变");return;
    }
    if(add({id,positions:{}},event.date,offset)) setPanel(null);
  }
  function update(member:Member) {
    return patch({members:p.members.map(m=>m.id===member.id?member:m)});
  }
  function remove(member:Member) {
    if(!preview && window.confirm(member.note?"删除本项目中的这张便签？":"移出当前编排？资料库和总时间线中的原件会保留。") &&
      patch({members:p.members.filter(m=>m.id!==member.id)})){
      select("");setPanel(null);notify(member.note?"已删除本项目便签":"已移出编排，原件仍在时间线和资料库中");
    }
  }
  function create(note:boolean,date=p.from) {
    setDraft(undefined);select("");setRecordDate(date);setPanel(note?"note":"record");
  }
  function remember(t:CardTemplateDefinition){
    if(t.id.startsWith("identity:"))return;
    writeIds("recent",[t.id,...savedIds("recent").filter(id=>id!==t.id)].slice(0,40));
  }
  function useMaterial(item:Material,spot:Spot){
    if(preview || busy || panel || snapshot.error)return;
    if("event" in item){link(item.event.id,spot.offset);return}
    if("item" in item){
      const note={title:"共享素材",date:spot.date,description:"",materialIds:[item.item.id]};
      if(add({id:createId("note"),note,positions:{},minute:spot.minute},spot.date,spot.offset))
        notify("已引用 "+item.item.name+" · 仅本项目");
      return;
    }
    const {template,local}=item;
    const glyph=template.create.specialConfig?.glyph;
    if(local && glyph){
      const note={glyph,title:template.name,date:spot.date,description:""};
      if(add({id:createId("note"),note,positions:{},minute:spot.minute},spot.date,spot.offset)){
        remember(template);notify("已放置图形便签 · 点卡片可编辑");
      }
      return;
    }
    create(false,spot.date);setDraft({template,spot});
  }
  async function record(title:string,date:string,description:string,files:File[]) {
    if(preview)return;
    if(snapshot.error || localStorage.getItem(key)!==snapshot.raw)throw Error("本机编排不可写或已变更，请刷新后重试。");
    if(panel==="note") {
      const note={...row?.member.note,title,date,description};
      const ok=row?.member.note ? update({...row.member,note}) : add({id:createId("note"),note,positions:{}},date);
      if(!ok)throw Error("便签未保存，请检查本机存储。");
    } else {
      const store=useAppStore.getState();
      if(store.activeCollectionId!==collection || store.activeWorkspaceId!==workspace)throw Error("当前栏目已切换。");
      const t=draft?.template;
      const input=t?.create;
      const config=input?.specialConfig;
      const specialConfig=t?.id==="holiday"?{...config,endDate:iso(day(date)+2)}:
        t?.id==="deadline"?{...config,completed:false}:config;
      if(t?.id==="holiday" && !validEventDate(specialConfig!.endDate!))throw Error("三天假期超出可用日期范围，请调整开始日期。");
      if(t?.id==="image" && !files.some(f=>f.type.startsWith("image/")))throw Error("请先选择照片。");
      const event=await store.createEvent({...input,title,date,description,files,
        mockImage:t?.id.startsWith("market:")&&!files.length?input?.mockImage:undefined,
        contentType:files.length && input?.contentType==="text"?"mixed":input?.contentType,
        specialConfig,category:t?t.categoryName??"未分类":store.eventCategories[0]?.name||"生活",
        tags:t && config?.glyph?[t.hint]:[]});
      if(t)remember(t);
      if(!add({id:event.id,positions:{},minute:draft?.spot.minute},event.date,draft?.spot.offset)) notify("事件已存入资料库，编排未保存。请刷新后引用已有事件，勿重复新建。");
    }
    setPanel(null);setDraft(undefined);
  }

  async function commit({source,member,date}:Change) {
    if(preview || busy || snapshot.error)return;
    const event=source.event;
    if(!date || date===source.date) {update(member);return}
    if(!valid(date))return notify("超出可用日期范围。");
    if(member.note) { update({...member,note:{...member.note,date}});return }
    if(!event || (event.eventType && event.eventType!=="normal")) return notify("特殊事件请在原件编辑器中调整日期。");
    const count=book.projects.filter(pr=>pr.members.some(m=>m.id===event.id)).length;
    if(!validEventDate(date))return notify("日期已超出总时间线的可用范围。");
    if(!window.confirm("将「"+event.title+"」从 "+source.date+" 改到 "+date+"？\n资料库、总时间线及本机 "+count+" 个编排将一起更新。"))return;
    setBusy(true);
    try {
      if(!await changeLinkedDate(event,date,collection,key,snapshot.raw))
        return notify("原件或编排已变更，请刷新后再试。");
      await useAppStore.getState().refreshMarket();
      if(member!==source.member&&!update(member))notify("原件日期已更新，本机编排未保存，请刷新核对。");
      setPanel(null);
    } catch {notify("改期未能确认，请刷新核对原件。")}
    finally {setBusy(false)}
  }
  function open(r:Row) { (preview?selectPreview:select)(r.member.id);setPanel("detail") }
  function edit(r:Row){
    if(preview||busy)return;
    if(r.member.note){setRecordDate(r.date);setPanel("note")}
    else {setPanel(null);useAppStore.getState().openEditEvent(r.member.id)}
  }
  const actions=row&&!preview&&<div className="ar-row ar-actions">
    <button data-arr-edit disabled={busy} className="ar-primary" onClick={()=>edit(row)}><Pencil size={15}/>{row.member.note?"编辑便签":"编辑共享原件"}</button>
    <button data-arr-remove disabled={busy} onClick={()=>remove(row.member)}>{row.member.note?<><Trash2 size={15}/>删除便签</>:<><Unlink size={15}/>移出编排</>}</button>
    {!overlaps(row,p) && <button onClick={()=>{changeRange(extent(rows));setPanel(null)}}>定位</button>}
  </div>;
  const sources=<Sources {...{p,rows,open,create,remove}} events={scoped} add={link} projects={book.projects}
    saveTemplate={()=>{setPanel(null);setSavingRecipe(true)}} workflow={()=>{setPanel(null);setWorkflow("pick")}} newProject={()=>editProject("new")} rename={()=>editProject("rename")}
    switchTo={id=>{if(save({...book,active:id})){select("");setPanel(null)}}}/>;
  const toggleBox=<button data-toggle-toolbox aria-pressed={box} onClick={()=>setBox(!box)}><LayoutGrid size={16}/>素材箱</button>;
  const v=p.vertical;
  const rangeLabel=p.from===p.to?p.from:p.from+" – "+(p.from.slice(0,4)===p.to.slice(0,4)?p.to.slice(5):p.to);
  const outside=eligible.length-visible.length;
  return <section className="ar-work" data-arrangement={preview?"showcase":"edit"} aria-label="时间编排工作台" aria-busy={busy}>
    {!preview&&savingRecipe&&<SaveWorkflow name={p.name} onClose={()=>setSavingRecipe(false)}
      hint="将整个项目的步骤、文字、日期与图形保存为时间轴模板，不复制原件、照片、画布位置和视角。"
      build={()=>{
        if(!rows.length||rows.length!==p.members.length)throw Error("请先添加步骤或处理失效的引用。");
        const cards=rows.map(r=>({id:createId("leaf"),title:r.member.note?.title||r.title,date:r.date,
          icon:cardSymbols([r])[0]||"📌",note:r.description,materialIds:r.member.note?.materialIds,x:0,y:0,size:1}));
        return {name:p.name,mode:"时间轴",style:skin(3),cards:layout(cards,"时间轴")};
      }} onSaved={()=>notify("已保存到人生素材箱 · 创作工作流")}/>}
    {!preview&&workflow&&<WorkflowBuilder destination="arrangement" recipes={recipes} initialId={workflow==="pick"?undefined:workflow} onClose={()=>setWorkflow("")} onGenerate={async draft=>{
      const members=workflowMembers(draft,()=>createId("note"));
      const next={...project(draft.title,p.vertical),members,...extent(resolveRows(members,[]))};
      if(!save({...book,active:next.id,projects:[...book.projects,next]}))throw Error("保存编排失败，请检查本机存储或刷新重试。");
      setBox(false);setPanel(null);select("");setReveal(undefined);notify("已生成独立编排 · 未新增时间线事件");
    }}/>}
    <header className="ar-row">
      <button onClick={()=>navigate(preview?"mode":"back")} title={preview?"返回编辑":"返回创作空间"} data-arrange-back><ArrowLeft size={18}/></button>
      <strong className="ar-wide">时间编排工作台</strong>
      <button className="ar-narrow ar-title" disabled={preview} onClick={()=>setPanel("sources")}>{p.name}{!preview && <ChevronDown size={15}/>}</button>
      <span className="ar-grow"/>
      <small className="ar-wide">{preview?"预览中 · 临时调整不保存":snapshot.raw?"已自动保存到本机":"首次编辑后保存到本机"}</small>
      {!preview && <div className="ar-wide">{toggleBox}</div>}
      <button data-arrange-looks aria-label="展示方案" onClick={()=>setPanel("looks")}><Palette size={16}/><span className="ar-wide">展示方案</span></button>
      <button data-arrange-preview className="ar-primary" disabled={busy} onClick={()=>navigate("mode")}>{preview?<><Pencil size={15}/>返回编辑</>:<><Eye size={16}/>预览草稿</>}</button>
    </header>
    <div className="ar-body">
      {!preview && (box ? <ArrangementToolbox key={p.id} p={p} events={scoped} target={target} notice={notice}
        workflow={()=>setWorkflow("pick")} useItem={useMaterial} close={()=>setBox(false)}/> : <aside>{sources}</aside>)}
      <main>
        <div className="ar-tools ar-row">
          <div className="ar-row ar-dates">
            <button aria-label="上一段" onClick={()=>changeRange(rangeOf(p.from,p.period,-1,p.to))}><ChevronLeft size={17}/></button>
            <button data-arrange-range onClick={()=>editProject("dates")}>{rangeLabel}<ChevronDown size={14}/></button>
            <button aria-label="下一段" onClick={()=>changeRange(rangeOf(p.from,p.period,1,p.to))}><ChevronRight size={17}/></button>
            <select aria-label="卡片分布" value={p.side} onChange={e=>patch({side:Number(e.target.value) as Side})}>
              <option value={0}>两侧分布</option><option value={-1}>{v?"全部靠左":"全部在上"}</option><option value={1}>{v?"全部靠右":"全部在下"}</option>
            </select>
          </div>
          <div className="ar-row ar-layout">
            <span className="ar-axis-label"><Ruler className="ar-wide" size={15}/>{layouts.long}</span>
            <button data-arrange-direction title="切换方向" onClick={()=>patch({vertical:!v})}>{v?<ArrowUpDown size={15}/>:<ArrowLeftRight size={15}/>}{v?"纵向":"横向"}</button>
            <label className="ar-gap">间距<input aria-label="长轴卡片间距" type="range" min={10} max={80} step={2} value={p.spacing??24} onChange={e=>patch({spacing:Number(e.target.value)})}/></label>
          </div>
        </div>
        <ArrangementCanvas key={[p.id,p.from,p.to,p.mode,p.vertical,p.side,preview].join("/")} p={p} rows={visible}
          target={preview?undefined:target} reveal={preview?undefined:reveal}
          legacyFree={current.mode==="free"} actions={preview?undefined:r=>{select(r.member.id);setPanel("actions")}}
          appearance={appearance} readOnly={preview||busy} open={open} link={link} create={date=>create(false,date)} commit={commit}/>
        <footer className="ar-row">
          <small>{visible.length} 项 · {v?"从新到旧":"从左向右"}{!preview&&" · 长按卡片操作"}</small>
          {outside>0 && <button onClick={()=>changeRange(extent(eligible))}>{outside} 项在范围外 · 查看全部</button>}
          <span className="ar-grow"/>
          <small className="ar-wide">{preview?"拖动浏览 · 点击查看原件":"沿轴浏览 · 跨轴拖动排版 · 点按查看详情"}　滚轮或双指缩放</small>
        </footer>
        {!preview && <div className="ar-mobilebar ar-row">
          <button onClick={()=>setPanel("sources")}><Layers size={16}/>引用</button>
          {toggleBox}
          <button className="ar-primary" onClick={()=>create(false)}><Plus size={16}/>新建事件</button>
          <button onClick={()=>create(true)}><StickyNote size={16}/>便签</button>
        </div>}
      </main>
    </div>
    {((notice&&!box)||snapshot.error||missingLook) && <div role="status">{notice||snapshot.error||"所选方案不可用，暂用当前时间轴方案"}</div>}
    {!preview && panel==="sources" && <Sheet title="编排项目" hint="项目仅保存在当前浏览器" close={()=>setPanel(null)}>{sources}</Sheet>}
    {(panel==="dates" || panel==="new" || panel==="rename") && <Sheet title={panel==="dates"?"时间范围":panel==="new"?"新建编排项目":"重命名项目"}
      hint="范围只改变当前视野，范围以外的引用会保留。" close={()=>setPanel(null)}>
      <form onSubmit={e=>{
        e.preventDefault();
        if(panel==="new") {
          const next={...project(name.trim(),p.vertical),...range};
          if(!save({...book,active:next.id,projects:[...book.projects,next]}))return;
        } else if(panel==="rename") patch({name:name.trim()});
        else changeRange(range);
        setPanel(null);
      }}>
        {panel!=="dates" && <label>项目名称<input name="name" required autoFocus value={name} maxLength={48} onChange={e=>setName(e.target.value)}/></label>}
        {panel!=="rename" && <DateFields range={range} set={setRange}/>}
        {range.to<range.from && <small>结束日期应晚于或等于开始日期</small>}
        <button className="ar-primary" disabled={range.to<range.from || (panel!=="dates" && !name.trim())}>确定</button>
      </form>
    </Sheet>}
    {panel==="looks" && <Sheet title="组件与展示方案" hint={preview?"临时预览，返回编辑后还原。":"引用当前栏目方案，保留本项目的日期、方向和卡片摆放。"} close={()=>setPanel(null)}>
      <label>展示方案与艺术轴<select aria-label="选择编排展示方案" value={p.look} onChange={e=>patch({look:e.target.value})}>
        {missingLook && <option value={p.look}>原方案不可用</option>}
        <option value="current">跟随总时间轴 · {fallback.name}</option>
        <optgroup label="展示方案">{available.map(a=><option key={a.id} value={"scheme:"+a.id}>{a.name}</option>)}</optgroup>
        <optgroup label="艺术轴">{themes.map(([icon,label],i)=><option key={i} value={"art:"+i}>{icon} {label}</option>)}</optgroup>
        {!!saved.length && <optgroup label="我的艺术轴">{saved.map(a=><option key={a.refId} value={"saved:"+a.refId}>{a.name}</option>)}</optgroup>}
      </select></label>
      {library.error && <p>读取艺术轴库失败，请稍后重试。</p>}
      <label>连接线<select aria-label="连接线" value={p.lines} onChange={e=>patch({lines:e.target.value as Project["lines"]})}>
        <option value="solid">实线</option><option value="dashed">虚线</option><option value="none">隐藏</option>
      </select></label>
      <p>复用方案的背景、字体、卡片、色带与节点。时间位置按编排计算，长轴保持笔直。请在总时间轴的方案管理器中编辑共享样式。</p>
      <button className="ar-primary" onClick={()=>setPanel(null)}><Check size={16}/>完成</button>
    </Sheet>}
    {!preview && (panel==="record" || panel==="note") && <RecordForm date={recordDate} note={panel==="note"} template={draft?.template} initial={row?.member} save={record} close={()=>{setPanel(null);setDraft(undefined)}}/>}
    {panel==="actions" && !preview && <Sheet quick title={row?.title||"引用已失效"} close={()=>{if(!busy)setPanel(null)}}
      hint={!row?"原件已不存在或不属于当前栏目。":row.member.note?"项目便签 · 删除只影响当前编排":"编辑会更新共享原件，移出仅解除当前编排的关联。"}>
      {actions}
      {row?.event && <div className="ar-delete-source">
        <span>从所有时间线删除此事件<br/><small>保留资料库中的照片和附件</small></span>
        <DeleteRecordButton record={row.event} disabled={busy} onBusyChange={setBusy} onDeleted={()=>{
          if(patch({members:p.members.filter(m=>m.id!==row.member.id)}))notify("已删除事件，资料库原件保留");
          select("");setPanel(null);
        }}/>
      </div>}
      <button disabled={busy} className="ar-cancel" onClick={()=>setPanel(null)}>取消</button>
    </Sheet>}
    {panel==="detail" && <Sheet title={row?.title||"引用已失效"} close={()=>setPanel(null)}
      hint={row ? (preview && !rules.showDate?"":row.date+(row.end>row.start?" 至 "+iso((row.end-1)/DAY):""))+(row.member.note?" · 项目便签":" · 共享原件"):"原件已不存在或不属于当前栏目。"}>
      {actions}
      {row && (!preview || rules.showImages) && <Symbols row={row}/>}
      {media?.imageUrl && <img className="max-h-[48dvh] w-full object-contain" src={media.imageUrl} alt={row?.title}/>}
      {media?.videoUrl && <video className="max-h-[48dvh] w-full" src={media.videoUrl} controls playsInline/>}
      {row?.member.note?.materialIds?.map(id=>{
        const file=(!preview||rules.showImages)&&cover(id);
        return <div key={id}>
          {file&&(file.video?<video controls playsInline src={file.url} className="max-h-[38dvh] w-full"/>:
            <img src={file.url} alt={index.get(id)?.name} className="max-h-[38dvh] w-full object-contain"/>)}
          {(!preview||rules.showDescription)&&<small>{index.get(id)?.description}</small>}
        </div>;
      })}
      <p className="whitespace-pre-wrap">{(!preview || rules.showDescription) && row?.description}</p>
      {row && !preview && <>
        {row.event&&(!row.event.eventType||row.event.eventType==="normal")&&
          <form className="ar-reschedule" onSubmit={e=>{
            e.preventDefault();
            const date=String(new FormData(e.currentTarget).get("date"));
            if(date!==row.date)void commit({source:row,member:row.member,date});
          }}>
            <label>原件日期<input type="date" name="date" required defaultValue={row.date}/></label>
            <button data-arr-reschedule disabled={busy}>更改日期</button>
          </form>}
        {(!row.event?.eventType || row.event.eventType==="normal") && <Timing row={row} save={m=>{if(update(m))setPanel(null)}}/>}
      </>}
    </Sheet>}
  </section>;
}

function Symbols({row}:{row:Row}) {
  const symbols=cardSymbols([row]);
  return symbols.length?<div className="ar-symbol-detail">{symbols.map(g=><span key={g}>{g}</span>)}</div>:null;
}

// The Timeline owns the content and the selected scheme. This view accepts only
// already-filtered events and has no project storage or editing commands.
export function TimelineFreeCanvas({events,appearance,range,setRange,selected,select,quiet,setQuiet}:{
  quiet:boolean; setQuiet:(quiet:boolean)=>void;
  selected:string;select:(id:string)=>void;
  events:TimelineEvent[];appearance:PresentationRecord;range?:Range;setRange:(range?:Range)=>void;
}) {
  const [directory,setDirectory]=useState(false);
  const [direction,setDirection]=useState<boolean>();
  const vertical=direction ?? (appearance.display!.layout==="vertical");
  const [side,setSide]=useState<Side>(0);
  const [lines,setLines]=useState<Project["lines"]>("solid");
  const [draft,setDraft]=useState<Range>();
  const assets=useAppStore(s=>s.assets), urls=useAppStore(s=>s.assetUrls);
  const rules=appearance.display!.content;
  const rows=useMemo(()=>resolveRows(events.map(event=>({id:event.id,positions:{}})),events),[events]);
  const all=useMemo(()=>extent(rows),[rows]);
  const p:Project={...(range||all),id:"timeline",name:"自由画布",mode:"free",vertical,side,lines,snap:false,
    members:[],look:"scheme:"+appearance.id};
  const visible=useMemo(()=>rows.filter(row=>overlaps(row,p)),[rows,p.from,p.to]);
  const focus=visible.find(r=>r.member.id===selected);
  const media=focus?.event && rules.showImages ? resolveEventMedia(focus.event,assets,urls) : undefined;
  const active=p.from===p.to?p.from:p.from+" – "+p.to;
  const focusIndex=focus?visible.indexOf(focus):-1;
  async function fullscreen(){
    try {
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {setQuiet(true)}
  }
  return <section className="ar-showcase" data-quiet={quiet} data-free-showcase aria-label="自由画布展示">
    {quiet?<button className="ar-reveal" aria-label="显示控件" onClick={()=>setQuiet(false)}><Eye size={17}/></button>:
    <DockTools><div className="ar-row ar-free-tools">
      <button onClick={()=>setDraft({from:p.from,to:p.to,period:p.period})} aria-label="展示日期范围">{active}<ChevronDown size={14}/></button>
      {range && <button onClick={()=>setRange(undefined)}>全部日期</button>}
      <button title="目录" aria-label="目录" onClick={()=>setDirectory(true)}><BookOpen size={15}/>{visible.length} 项</button>
      <span className="ar-grow"/>
      <select aria-label="卡片分布" value={side} onChange={e=>setSide(Number(e.target.value) as Side)}>
        <option value={0}>两侧分布</option><option value={-1}>{vertical?"全部靠左":"全部在上"}</option>
        <option value={1}>{vertical?"全部靠右":"全部在下"}</option>
      </select>
      <button aria-label="切换画布方向" onClick={()=>setDirection(!vertical)}>
        {vertical?<ArrowUpDown size={15}/>:<ArrowLeftRight size={15}/>}{vertical?"纵向":"横向"}
      </button>
      <select aria-label="画布连线" value={lines} onChange={e=>setLines(e.target.value as Project["lines"])}>
        <option value="solid">实线</option><option value="dashed">虚线</option><option value="none">无连线</option>
      </select>
      <button title="全屏" aria-label="全屏" onClick={fullscreen}><Maximize size={15}/></button>
      <button title="隐藏控件" aria-label="隐藏控件" onClick={()=>setQuiet(true)}><EyeOff size={15}/></button>
    </div></DockTools>}
    {directory && <Sheet title="回忆目录" hint="当前日期范围内的记录" close={()=>setDirectory(false)}>
      <div className="ar-cluster">{visible.map(r=><button key={r.member.id} onClick={()=>{select(r.member.id);setDirectory(false)}}>
        {rules.showDate && <small>{r.date}</small>}{rules.showImages && cardSymbols([r]).slice(0,2).join("")} {r.title}
      </button>)}</div>
    </Sheet>}
    <ArrangementCanvas key={[p.from,p.to,vertical,side].join("/")} p={p} rows={visible} appearance={appearance}
      readOnly showPosition={!quiet} open={row=>select(row.member.id)} />
    {draft && <Sheet title="展示日期范围" hint="自动回忆和沉浸播放也会使用这段范围。离开自由画布后恢复。" close={()=>setDraft(undefined)}>
      <DateFields range={draft} set={setDraft}/>
      <button className="ar-primary" disabled={draft.from>draft.to} onClick={()=>{setRange(draft);setDraft(undefined)}}>确定</button>
    </Sheet>}
    {focus && <Sheet title={focus.title} hint={rules.showDate?focus.date:"时间轴记录"} close={()=>select("")}>
      {rules.showImages && <Symbols row={focus}/>}
      {media?.imageUrl && <img className="max-h-[58dvh] w-full object-contain" src={media.imageUrl} alt={focus.title}/>}
      {media?.videoUrl && <video className="max-h-[58dvh] w-full" src={media.videoUrl} controls playsInline/>}
      {rules.showDescription && <p className="whitespace-pre-wrap">{focus.description}</p>}
      <div className="ar-row">
        <button disabled={focusIndex<=0} onClick={()=>select(visible[focusIndex-1].member.id)}><ChevronLeft size={16}/>上一条</button>
        <span className="ar-grow"/>
        <button disabled={focusIndex===visible.length-1} onClick={()=>select(visible[focusIndex+1].member.id)}>下一条<ChevronRight size={16}/></button>
      </div>
    </Sheet>}
  </section>;
}
