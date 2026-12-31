import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { liveQuery } from "dexie";
import { DeleteRecordButton } from "../../components/RecordRemoval";
import { ArrowLeft, CalendarDays, Check, ChevronRight, Filter, Images, Plus, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { createId } from "../../db";
import { useAppStore } from "../../store";
import { eventPolicy, hiddenEvent } from "../../lib/eventPolicy";
import { useTodayKey } from "../../lib/useTodayKey";
import { EventVisibility } from "./EventVisibility";
import type { CollectionRecord, TimelineEvent } from "../../types";
import { active, type Album, type MediaAsset, type Timeline } from "../../lib/memory/schema";
import { albumPhotos, type Shelf } from "../../lib/memory/albumRepository";
import { addEvents, boundAlbums, createTimeline, removeEvent, timelineItems } from "../../lib/memory/timelineRepository";
import { commitGrouping, readStoryShelf } from "../../lib/memory/groupingRepository";
import { filterPresentationEvents, normalizePresentation, presentationsForTimeline } from "../../lib/presentationSchemes";
import { AlbumEditor, field } from "../albums/AlbumEditor";
import { AlbumPicker, Thumb } from "../albums/AlbumPicker";
import { MemoryGroupingPanel } from "../media/MemoryGroupingPanel";
import type { GroupDecision } from "./memoryGrouping";
import { clearFilters, filterStory, storyItems, storyMedia, type StoryFilters } from "./storyScope";
import { LineReplay } from "./LineReplay";
import { Play } from "lucide-react";
import { StoryAxis } from "./StoryAxis";

type Data = Awaited<ReturnType<typeof readStoryShelf>>;
type Draft = {
  assets: MediaAsset[]; events: TimelineEvent[]; memberIds: Set<string>; timeline: Timeline;
  collection: CollectionRecord; album?: Album;
};
const small = "h-11 shrink-0 gap-1 px-2.5 text-xs sm:text-sm";
const scrollDialog = "max-h-[90dvh] overflow-y-auto";
const reason = (e:unknown) => e instanceof Error ? e.message : "暂时无法读取时间线。";

export default function MemoryLineWorkspace() {
  const space = useAppStore(s=>s.activeWorkspaceId);
  return <Workspace key={space} space={space}/>;
}

function Workspace({space}:{space:string}) {
  const [data,setData] = useState<Data>();
  const [failure,setFailure] = useState("");
  const [generation,reload] = useState(0);
  const [creating,setCreating] = useState(false);
  const [params,setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const selection: string[] = useMemo(()=>Array.isArray(location.state?.selection)
    ? location.state.selection.filter((id:unknown)=>typeof id==="string") : [],[location.state]);
  const activeId = params.get("line");
  const lines = data?.shelf.timelines.filter(active) ?? [];
  const line = activeId ? lines.find(row=>row.id===activeId) : lines[0];
  function choose(id:string) {
    setParams({memory:"1",line:id},{replace:true,state:location.state});
  }
  function back() {
    navigate(selection.length ? "/library?section=import" : "/library?section=albums");
  }
  useEffect(()=>{
    const sub = liveQuery(()=>readStoryShelf(space)).subscribe({
      next: value=>{setFailure("");setData(value);},
      error: err=>{setFailure(reason(err));setData(undefined);},
    });
    return ()=>sub.unsubscribe();
  },[space,generation]);

  return <section data-memory-lines className="flex h-full min-h-0 w-full min-w-0 flex-col bg-background">
    {line && data ? <Line key={line.id} data={data} line={line} lines={lines} choose={choose} create={()=>setCreating(true)}
      back={back} selection={selection} clearSelection={()=>setParams({memory:"1",line:line.id},{replace:true,state:null})}/> :
      <div className="m-auto max-h-full max-w-md overflow-y-auto px-6 py-4 text-center">
        <CalendarDays className="mx-auto mb-4 text-primary" size={38}/>
        <h2 className="text-xl font-semibold">{!data ? failure?"无法打开时间线":"正在读取时间线…" : activeId?"这条时间线已不可用":"创建第一条记忆时间线"}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{failure || (selection.length ? "已选中 "+selection.length+" 份素材。请选择或创建接收事件的时间线。" :
          "在一个工作空间里，跨栏目挑选事件，或按拍摄日期把照片整理成一段回忆。")}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={back}>返回资料库</Button>
          {failure && <Button onClick={()=>reload(n=>n+1)}>重新读取</Button>}
          {lines.length>0 && <Button onClick={()=>choose(lines[0].id)}>查看其他时间线</Button>}
          {data && <Button data-story-new onClick={()=>setCreating(true)}><Plus size={16}/>新建时间线</Button>}
        </div>
      </div>}
    {creating && <AlbumEditor kind="timeline" count={0} close={()=>setCreating(false)}
      save={async info=>choose((await createTimeline(space,info)).id)}/>}
  </section>;
}

function Line({data,line,lines,choose,create,back,selection,clearSelection}:{
  data:Data;line:Timeline;lines:Timeline[];choose:(id:string)=>void;create:()=>void;back:()=>void;
  selection:string[];clearSelection:()=>void;
}) {
  const {shelf,refs,people} = data;
  const {collections,activeCollectionId,assetUrls,timelineViews,eventCategories,presentations,refreshMarket} = useAppStore();
  const navigate = useNavigate();
  const [filters,filter] = useState<StoryFilters>(()=>({...clearFilters,view:line.defaultViewId??"",scheme:line.defaultPresentationId??""}));
  const [mode,setMode] = useState<"browse"|"pick"|"preview">(selection.length?"pick":"browse");
  const [draft,setDraft] = useState<Draft>();
  const [source,setSource] = useState(selection.length?"selection":"all");
  const [column,setColumn] = useState(activeCollectionId);
  const [picked,pick] = useState(()=>new Set(selection));
  const [dialog,setDialog] = useState<"filters"|"events"|"detail"|"manage">();
  const [inspecting,inspect] = useState("");
  const [notice,notify] = useState("");
  const attempt = useRef({key:"",id:""});

  const columns = useMemo(()=>collections.filter(c=>c.workspaceId===shelf.space),[collections,shelf.space]);
  const members = useMemo(()=>timelineItems(shelf,line),[shelf,line]);
  const today = useTodayKey();
  const allMembers = useMemo(()=>members.map(m=>m.event),[members]);
  const events = useMemo(()=>allMembers.filter(e=>eventPolicy(e,today).daily),[allMembers,today]);
  const ids = useMemo(()=>new Set(allMembers.map(e=>e.id)),[allMembers]);
  const total = shelf.entries.filter(m=>m.timelineId===line.id && active(m)).length;
  const linked = useMemo(()=>boundAlbums(shelf,line),[shelf,line]);
  const media = useMemo(()=>storyMedia(events,shelf.originals,refs),[events,shelf.originals,refs]);
  const view = timelineViews.find(v=>v.id===filters.view);
  const available = useMemo(()=>presentationsForTimeline(presentations,activeCollectionId,view?.id??"view_all"),
    [presentations,activeCollectionId,view]);
  const scheme = useMemo(()=>{
    const row = available.find(p=>p.id===filters.scheme);
    return row && normalizePresentation(row);
  },[available,filters.scheme]);
  const content = scheme?.display?.content;
  const showDate = content?.showDate !== false;
  const showImages = content?.showImages !== false;
  const showDescription = content?.showDescription !== false;
  const invalidDefault = (filters.scheme&&!scheme) || (filters.view&&!view);
  const filtered = Object.values(filters).some(Boolean);
  const items = useMemo(()=>storyItems(members,filterPresentationEvents(filterStory(events,filters,view),
    scheme?.display?.content),media,columns,assetUrls,scheme?.display?.content.showImages),
    [members,events,filters,view,scheme,media,columns,assetUrls]);
  const [replay,setReplay] = useState<{focus?:string}>();
  const current = events.find(e=>e.id===inspecting);
  const missing = total - allMembers.length;
  const count = "共 "+(events.length+missing)+" 件 · 显示 "+items.length+" · 不可用 "+missing;
  const personIds = [...new Set(events.flatMap(e=>e.personId?[e.personId]:[]))];
  const close = ()=>setDialog(undefined);

  function startPicking() {
    setSource(selection.length?"selection":linked[0]?.id??"all");
    pick(new Set(selection));setMode("pick");notify("");
  }
  async function accept(groups:GroupDecision[],confirmOccurred:boolean) {
    if(!draft) return;
    const key = JSON.stringify([groups,confirmOccurred]);
    if(attempt.current.key!==key) attempt.current={key,id:createId("group")};
    const {fixedCardZoom,camera} = useAppStore.getState();
    const result = await commitGrouping({space:shelf.space,collectionId:draft.collection.id,
      placement:{fixed:fixedCardZoom,zoom:camera.zoom},
      timeline:draft.timeline,assets:draft.assets,events:draft.events,album:draft.album,groups,confirmOccurred,requestId:attempt.current.id});
    const outside = groups.filter(g=>g.eventId && !draft.memberIds.has(g.eventId) && !g.addToLine).length;
    const message = "已整理 "+new Set(result).size+" 个事件"+(outside?"，其中 "+outside+" 组仅关联原事件，未加入本线。":"。");
    try { await refreshMarket(); notify(message); }
    catch { notify(message+"已保存，列表刷新失败，请刷新页面查看。"); }
    setDraft(undefined);pick(new Set());setMode("browse");clearSelection();
  }
  async function edit(event:TimelineEvent) {
    try {
      await refreshMarket();
      const store = useAppStore.getState();
      const latest=store.events.find(e=>e.id===event.id);
      if (!latest || !store.collections.some(c=>c.id===latest.collectionId && c.workspaceId===shelf.space))
        throw Error("事件或原栏目不可用。");
      if(latest.collectionId!==store.activeCollectionId) await store.setActiveCollection(latest.collectionId!);
      store.selectEvent(eventPolicy(latest,today).daily ? event.id : null);close();navigate("/timeline");store.openEditEvent(event.id);
    } catch (e) { close();notify(reason(e)); }
  }
  const bar = <div className="flex min-w-0 shrink-0 items-center gap-1 border-b bg-card px-2 py-1 sm:gap-2 sm:px-4">
    <Button className={small} title="返回资料库" aria-label="返回资料库" variant="ghost" onClick={back}><ArrowLeft size={18}/></Button>
    <div className="min-w-0 flex-1">
      <select aria-label="记忆时间线" data-story-line className="h-10 w-full max-w-64 truncate rounded-xl bg-secondary px-2 text-sm font-semibold" value={line.id} onChange={e=>choose(e.target.value)}>
        {lines.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </div>
    <Button className={small} variant="ghost" data-story-new aria-label="新建时间线" title="新建时间线" onClick={create}><Plus size={17}/></Button>
    {mode==="browse" && <>
      <Button data-story-play aria-label="自动回忆" title="播放当前时间线" className={small} variant="ghost" onClick={()=>setReplay({})}><Play size={16}/><span className="hidden md:inline">回忆</span></Button>
      <Button data-story-filter className={small} variant={filtered?"secondary":"ghost"} aria-label="筛选" onClick={()=>setDialog("filters")}><Filter size={16}/><span className="hidden md:inline">筛选</span></Button>
      <Button data-story-grouping className={small} onClick={startPicking}><CalendarDays size={16}/><span className="hidden sm:inline">按拍摄日</span>分组</Button>
    </>}
  </div>;
  if(mode==="preview" && draft) return <MemoryGroupingPanel assets={draft.assets} events={draft.events} memberIds={draft.memberIds}
    lineName={draft.timeline.name} collectionName={draft.collection.name} onBack={()=>setMode("pick")} onConfirm={accept}/>;
  if(mode==="pick") return <>{bar}<SourcePicker {...{shelf,linked,source,selection,picked,pick,columns,column,setColumn}}
    onSource={id=>{setSource(id);pick(new Set(id==="selection"?selection:[]));}}
    back={()=>{setMode("browse");clearSelection();}} proceed={(assets,collection,album)=>{
      setDraft({timeline:line,assets,events:shelf.events.filter(e=>!hiddenEvent(e)),memberIds:ids,collection,album});
      attempt.current={key:"",id:""};setMode("preview");
    }}/></>;

  return <>{bar}
    <div className="flex min-w-0 shrink-0 items-center gap-2 overflow-x-auto whitespace-nowrap border-b bg-card px-3 text-xs text-muted-foreground">
      <span data-story-count>{count}</span>
      <button className="min-h-10 text-primary" data-story-manage onClick={()=>setDialog("manage")}>管理全部事件</button>
      {filtered && <button className="flex min-h-10 items-center gap-1 text-primary" data-story-clear onClick={()=>filter(clearFilters)}>清除筛选<X size={13}/></button>}
      {invalidDefault && <span>原方案或视图不可用，已回退至兼容显示</span>}
      <button className="ml-auto flex min-h-10 items-center gap-1 text-primary" data-story-add onClick={()=>setDialog("events")}><Plus size={13}/>加入事件</button>
      {linked.map(a=><button className="flex min-h-10 max-w-52 items-center gap-1 text-primary" key={a.id} onClick={()=>{
        startPicking();setSource(a.id);pick(new Set());
      }}><Images size={14} className="shrink-0"/><span className="truncate">{a.name}</span> · {albumPhotos(shelf,a).length}</button>)}
    </div>
    {notice && <div role="status" className="flex shrink-0 items-center justify-between gap-2 bg-accent px-4 text-xs">{notice}
      <button aria-label="关闭提示" className="p-2" onClick={()=>notify("")}><X size={16}/></button></div>}
    <div className="min-h-0 min-w-0 flex-1">
      {items.length ? <StoryAxis items={items} showDescription={showDescription} showDate={showDate} accent={scheme?.display?.axis.color}
        onOpen={event=>{inspect(event.id);setDialog("detail");}}/> :
        <div data-story-empty className="flex h-full flex-col items-center overflow-auto px-5 text-center">
          <div className="my-auto max-w-sm py-4">
            <CalendarDays size={32} className="mx-auto mb-3 text-primary"/>
            <h2 className="font-semibold">{events.length?"没有符合筛选的事件":"从第一段经历开始"}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{events.length?"清除筛选即可查看时间线中的其他事件。":
              "挑选已有事件，或把同一天的照片整理成一张事件卡。关联相册不会自动加入事件。"}</p>
            <Button className="mt-4" onClick={()=>events.length?filter(clearFilters):startPicking()}>{events.length?"清除筛选":"选择素材"}</Button>
          </div>
        </div>}
    </div>
    {replay && <LineReplay data={data} line={line} visible={items.map(i=>i.event).filter(e=>eventPolicy(e,today).history)} scheme={scheme}
      focus={replay.focus} close={()=>setReplay(undefined)}/>}
    {dialog==="manage" && <EventVisibility events={allMembers} close={close} edit={edit}
      line={{name:line.name, remove:async e=>{await removeEvent(shelf.space,line.id,e.id);}}}/>}
    {dialog==="events" && <AlbumPicker type="events" initial={[]} items={shelf.events.filter(e=>!ids.has(e.id)&&!hiddenEvent(e))}
      close={close} save={async selected=>{await addEvents(shelf.space,line.id,selected);notify("已加入所选事件。");}}/>}
    {dialog==="filters" && <Dialog open onOpenChange={open=>!open && close()}>
      <DialogContent className={scrollDialog}>
        <DialogHeader><DialogTitle>筛选时间线</DialogTitle><DialogDescription>{count}。本次选择只影响浏览。</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3 p-5 text-sm">
          <label className="col-span-2">标题、文字或标签<input type="search" className={field} data-story-search value={filters.keyword} onChange={e=>filter({...filters,keyword:e.target.value})}/></label>
          <label className="min-w-0">时间线视图<select className={field} value={view?.id??""} onChange={e=>filter({...filters,view:e.target.value})}>
            <option value="">所有事件</option>{timelineViews.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
          </select></label>
          <label className="min-w-0">方案内容与轴色<select data-story-scheme className={field} value={scheme?.id??""} onChange={e=>filter({...filters,scheme:e.target.value})}>
            <option value="">默认</option>{available.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
          <label className="min-w-0">事件分类<select className={field} value={filters.category} onChange={e=>filter({...filters,category:e.target.value})}>
            <option value="">全部分类</option>{eventCategories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <label className="min-w-0">人物<select className={field} value={filters.person} onChange={e=>filter({...filters,person:e.target.value})}>
            <option value="">所有人物</option>{personIds.map((id,i)=><option key={id} value={id}>{people[id]||"未命名人物 "+(i+1)}</option>)}
          </select></label>
          <label className="min-w-0">开始日期<input className={field} type="date" value={filters.start} onChange={e=>filter({...filters,start:e.target.value})}/></label>
          <label className="min-w-0">结束日期<input className={field} type="date" value={filters.end} onChange={e=>filter({...filters,end:e.target.value})}/></label>
          {filters.end && filters.start>filters.end && <p className="col-span-2 text-destructive">结束日期早于开始日期。</p>}
          <Button variant="secondary" onClick={()=>filter(clearFilters)}>清除筛选</Button>
          <Button data-story-filter-done onClick={close}>查看 {items.length} 件</Button>
        </div>
      </DialogContent>
    </Dialog>}
    {dialog==="detail" && current && <Dialog open onOpenChange={open=>!open && close()}>
      <DialogContent className={scrollDialog} data-story-detail={current.id}>
        <DialogHeader><DialogTitle className="break-words pr-5">{current.title}</DialogTitle>
          <DialogDescription>{showDate && "事件日 "+current.date+" · "}{columns.find(c=>c.id===current.collectionId)?.name || "未指定栏目"}</DialogDescription></DialogHeader>
        <div className="grid gap-4 p-5">
          {showDescription&&current.description&&<p className="whitespace-pre-wrap break-words text-sm">{current.description}</p>}
          {showImages && (media.get(current.id)??[]).map(asset=><figure key={asset.id} className="min-w-0 overflow-hidden rounded-xl border">
            {assetUrls[asset.id] && asset.kind==="image" && <img className="max-h-[48dvh] w-full object-contain" loading="lazy" alt={asset.name} src={assetUrls[asset.id]}/>}
            {assetUrls[asset.id] && asset.kind==="video" && <video className="max-h-[48dvh] w-full" controls playsInline preload="metadata" src={assetUrls[asset.id]}/>}
            <figcaption className="break-all px-3 py-2 text-xs text-muted-foreground">{asset.name}{showDate && (asset.captureDay?" · 拍摄于 "+asset.captureDay:" · 拍摄日待补充")}</figcaption>
          </figure>)}
          <div className="flex flex-wrap gap-2">
            {eventPolicy(current,today).history && <Button data-story-play-here onClick={()=>{close();setReplay({focus:current.id});}}>从这里回忆</Button>}
            {eventPolicy(current,today).legacy && <span className="self-center text-xs text-muted-foreground">旧记录 · 尚未确认发生</span>}
            <Button data-story-edit onClick={()=>void edit(current)}>回原栏目编辑</Button>
            <Button data-story-remove variant="secondary" onClick={async()=>{
              if(!window.confirm("仅从这条时间线移出「"+current.title+"」？事件和素材仍然保留。"))return;
              close();
              try{await removeEvent(shelf.space,line.id,current.id);notify("已从本线移出，原事件与素材仍保留。");}
              catch(e){notify(reason(e));}
            }}>移出时间线</Button>
            <DeleteRecordButton record={current} className="min-h-11" onDeleted={close}/>
          </div>
        </div>
      </DialogContent>
    </Dialog>}
  </>;
}

function SourcePicker({shelf,linked,source,selection,picked,pick,onSource,columns,column,setColumn,back,proceed}:{
  shelf:Shelf;linked:Album[];source:string;selection:string[];picked:Set<string>;pick:(ids:Set<string>)=>void;
  onSource:(source:string)=>void;columns:CollectionRecord[];column:string;setColumn:(id:string)=>void;
  back:()=>void;proceed:(assets:MediaAsset[],collection:CollectionRecord,album?:Album)=>void;
}) {
  const [limit,setLimit] = useState(40);
  const [query,setQuery] = useState("");
  const selectedColumn = columns.find(c=>c.id===column);
  const album = shelf.albums.find(a=>active(a) && a.id===source);
  const albums = [...linked,...shelf.albums.filter(a=>active(a)&&!linked.includes(a))];
  const assets = useMemo(()=>{
    if(album) return albumPhotos(shelf,album).map(m=>m.asset);
    if(source==="all") return shelf.originals;
    if(source!=="selection") return [];
    const byId = new Map(shelf.originals.map(a=>[a.id,a]));
    return selection.flatMap(id=>byId.get(id)??[]);
  },[shelf,source,selection,album]);
  const shown = assets.filter(a=>[a.name,a.captureDay].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const byId = useMemo(()=>new Map(assets.map(asset=>[asset.id,asset])),[assets]);
  const selected = [...picked].flatMap(id=>byId.get(id)??[]);
  const all = shown.length>0 && shown.every(a=>picked.has(a.id));
  function toggle(ids:string[],add:boolean) {
    const next = new Set(picked);
    for(const id of ids) if(add) next.add(id);else next.delete(id);
    pick(next);
  }
  return <section data-story-pick className="flex min-h-0 flex-1 flex-col">
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <div><h2 className="text-lg font-semibold">选择要整理的素材</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">按拍摄日生成建议。确认前不会创建事件或修改相册。</p></div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="min-w-0 space-y-1"><span>素材来源</span><select data-story-source className={field} value={source}
            onChange={e=>{setQuery("");setLimit(40);onSource(e.target.value);}}>
            {!!selection.length && <option value="selection">资料库已选</option>}
            <option value="all">全部原件</option>
            {albums.map(a=><option key={a.id} value={a.id}>{linked.includes(a)?"已关联 · ":""}{a.name}</option>)}
            {source!=="all" && source!=="selection" && !album && <option value={source}>来源已失效</option>}
          </select></label>
          <label className="min-w-0 space-y-1"><span>新事件所属栏目</span><select data-story-column className={field} value={column} onChange={e=>setColumn(e.target.value)}>
            {columns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        </div>
        <div className="flex items-center gap-2">
          <input className={field} aria-label="筛选素材" placeholder="文件名或拍摄日期" type="search" value={query} onChange={e=>setQuery(e.target.value)}/>
          <Button data-story-select-all variant="secondary" className={small} disabled={!shown.length} onClick={()=>toggle(shown.map(a=>a.id),!all)}>{all?"取消全选":"全选"} · {shown.length}</Button>
        </div>
        {!shown.length&&<p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">没有可选素材，请更换来源或先到资料库导入。</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {shown.slice(0,limit).map(a=><button key={a.id} data-story-pick-id={a.id} aria-pressed={picked.has(a.id)}
            className={"min-w-0 overflow-hidden rounded-xl border p-1 text-left "+(picked.has(a.id)?"border-primary bg-accent ring-1 ring-primary":"bg-card")}
            onClick={()=>toggle([a.id],!picked.has(a.id))}>
            <span className="relative block aspect-[4/3] overflow-hidden rounded-lg"><Thumb asset={a}/>
              {picked.has(a.id)&&<Check size={22} className="absolute right-2 top-2 rounded-full bg-primary p-1 text-primary-foreground"/>}</span>
            <span className="block truncate px-2 pt-2 text-sm">{a.name}</span>
            <span className="block truncate px-2 py-1 text-xs text-muted-foreground">{a.captureDay??"待整理"}</span>
          </button>)}
        </div>
        {shown.length>limit&&<Button className="w-full" variant="secondary" onClick={()=>setLimit(limit+40)}>查看更多</Button>}
      </div>
    </div>
    <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-card p-3" style={{paddingBottom:"max(12px, env(safe-area-inset-bottom))"}}>
      <Button variant="ghost" className={small} onClick={back}>返回浏览</Button>
      <Button data-story-preview className={small} disabled={!selected.length || !selectedColumn}
        onClick={()=>selectedColumn && proceed(selected,selectedColumn,album)}>预览分组 · {selected.length}<ChevronRight size={16}/></Button>
    </div>
  </section>;
}
