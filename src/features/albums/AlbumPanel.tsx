import { hiddenEvent } from "../../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import { liveQuery } from "dexie";
import { ArrowLeft, Images, ListOrdered, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useAppStore } from "../../store";
import { active } from "../../lib/memory/schema";
import { albumPhotos, createAlbum, editAlbum, readShelf, restoreAlbum, trashAlbum,
  type Container, type Shelf } from "../../lib/memory/albumRepository";
import { createTimeline, editTimeline, restoreTimeline, timelineItems, trashTimeline } from "../../lib/memory/timelineRepository";
import { labelsFor } from "../../lib/memory/tagRepository";
import { AlbumDetail } from "./AlbumDetail";
import { describeRule } from "./AlbumRules";
import { AlbumEditor, field, type Run } from "./AlbumEditor";
import { Thumb } from "./AlbumPicker";
import { Connections, TimelinePanel } from "./TimelinePanel";
import { TagEditor } from "./TagEditor";

type Props = {initialAssetIds:string[];onClose:()=>void};
const tabs = {albums:"我的相册", timelines:"独立时间线", trash:"已回收"};
type Tab = keyof typeof tabs;
export function AlbumPanel(props: Props) {
  const space = useAppStore(s=>s.activeWorkspaceId);
  return <WorkspaceShelf key={space} {...props} space={space}/>;
}

function WorkspaceShelf({initialAssetIds,onClose,space}:Props & {space:string}) {
  const [data,setData]=useState<Shelf>();
  const [tab,setTab]=useState<Tab>("albums"), [id,setId]=useState("");
  const [editor,setEditor]=useState<{kind:"album"|"timeline"; item?:Container}>();
  const [failure,setFailure]=useState(""), [generation,retry]=useState(0);
  const [notice,setNotice]=useState(""), [busy,setBusy]=useState(false);
  const [pending,setPending]=useState(()=>[...new Set(initialAssetIds)]);
  const [query,setQuery]=useState("");
  const lock=useRef(false), scroller=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    setFailure("");
    const subscription=liveQuery(()=>readShelf(space)).subscribe({
      next: rows=>setData(rows),
      error: err=>{setData(undefined);setFailure(err instanceof Error?err.message:"暂时无法读取相册。");},
    });
    return ()=>subscription.unsubscribe();
  },[space,generation]);
  useEffect(()=>{scroller.current?.scrollTo(0,0);setNotice("");},[tab,id]);
  const run:Run=async(action,message)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice("");
    try {
      const result=await action();
      setNotice(typeof result==="number"&&result>0?message+"，"+result+" 项已失效，未恢复":message);
    } catch(err) {setNotice(err instanceof Error?err.message:"操作失败，请重试。");}
    finally {setBusy(false);lock.current=false;}
  };
  function open(page:Tab,next=""){setTab(page);setId(next);setQuery("");}
  const item=(tab==="albums"?data?.albums:data?.timelines)?.find(row=>row.id===id&&active(row));
  const initial=useMemo(()=>{
    if(!pending.length || !data)return [];
    const available=new Set(data.originals.map(a=>a.id));
    return pending.filter(id=>available.has(id));
  },[pending,data]);
  const summaries=useMemo(()=>{
    if(!data || tab!=="albums" || id)return;
    return new Map(data.albums.filter(active).map(album=>{
      const rows=albumPhotos(data,album);
      const cover=(rows.find(p=>p.asset.id===album.coverAssetId) ?? rows[0])?.asset;
      const source=album.rule && (album.rule.kind==="smart"?"智能相册 · ":"")+describeRule(album.rule,data);
      return [album.id,{cover,count:rows.length,source}];
    }));
  },[data,tab,id]);
  const list:Container[]=!data?[]:tab==="trash"?[...data.albums,...data.timelines].filter(r=>r.deletedAt):
    tab==="albums"?data.albums.filter(active):data.timelines.filter(active);
  const visible=list.filter(row=>{
    if(!query.trim() || !data)return true;
    const labels=labelsFor(data,{type:"sortMode" in row?"album":"timeline",id:row.id});
    return [row.name,row.description,summaries?.get(row.id)?.source,...labels.map(t=>t.displayName)].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  return <div data-album-panel ref={scroller} className="h-full min-h-0 min-w-0 flex-1 overflow-y-auto bg-background text-foreground">
    <div className="mx-auto max-w-[1360px] px-3 pt-3 sm:px-6 lg:px-8" style={{paddingBottom:"calc(96px + env(safe-area-inset-bottom))"}}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" className="h-11 px-2" data-album-back onClick={()=>{if(id)open(tab);else onClose();}}>
          <ArrowLeft size={16}/>{id?tabs[tab]:"返回资料库"}</Button>
        <span className="max-w-full truncate text-sm text-muted-foreground">{data?.workspaceName}</span>
      </header>
      {!data ? <div className="p-10 text-center text-sm" role="status">{failure || "正在整理相册…"}
        {failure&&<Button className="ml-2" variant="secondary" onClick={()=>retry(n=>n+1)}>重试</Button>}</div> :
      <>
        {!id && <div className="mt-3 rounded-[20px] bg-accent p-5 text-accent-foreground sm:p-7">
          <div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto text-2xl font-semibold tracking-tight sm:text-3xl">相册与时间线</h1>
            {tab!=="trash"&&<Button className="h-11 rounded-xl" data-album-create={tab==="albums"||undefined} data-timeline-create={tab==="timelines"||undefined}
              onClick={()=>setEditor({kind:tab==="albums"?"album":"timeline"})}><Plus size={16}/>{tab==="albums"?"新建相册":"新建时间线"}</Button>}
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6">{tab==="trash"?"仅回收相册和时间线。恢复时只保留仍有效的关联。":
            tab==="albums"?"手动整理照片和视频，或按条件、时间线自动收录。同一份素材可以放进多个相册。":
              "跨栏目挑选事件，按自己的顺序讲述。这里的顺序不会改动原来的日期。"}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">仅保存在本机。新增后，当前版本会暂停云同步，请用完整备份保存。</p>
        </div>}
        {!id && <nav className="my-4 flex flex-wrap gap-1.5" aria-label="相册与时间线">
          {(Object.keys(tabs) as Tab[]).map(page=><Button data-album-tab={page} key={page} className="h-11 rounded-xl px-3"
            variant={tab===page?"secondary":"ghost"} aria-pressed={tab===page} onClick={()=>open(page)}>{tabs[page]}</Button>)}
        </nav>}
        {!!pending.length && tab==="albums" && !id && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border p-3 text-sm">
          <span className="mr-auto">已选 {initial.length} 份素材，打开相册后点“加入素材”，或直接新建相册。
            {pending.length>initial.length && <span className="text-destructive"> {pending.length-initial.length} 份不可用。</span>}</span>
          <Button variant="ghost" onClick={()=>setPending([])}>取消选择</Button></div>}
        {notice && <div role="status" className="sticky top-1 z-10 mb-3 flex items-center justify-between gap-2 rounded-xl border bg-card px-3 text-sm shadow-sm">
          <span className="min-w-0 break-words">{notice}</span><Button size="sm" variant="ghost" onClick={()=>setNotice("")}>知道了</Button></div>}
        {id && !item ? <p className="p-6 text-center text-sm text-muted-foreground">内容暂不可用，请返回列表。</p> : item ?
          <div key={item.id} data-memory-detail={item.id}>
            <div className="my-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 basis-44">
                <span className="text-xs text-muted-foreground">{tabs[tab]}</span>
                <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight">{item.name}</h1>
                {item.description&&<p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{item.description}</p>}
              </div>
              <div className="flex gap-2"><Button data-memory-edit className="h-11" variant="secondary"
                onClick={()=>setEditor({kind:"sortMode" in item?"album":"timeline",item})}><Pencil size={15}/>编辑</Button>
                <Button data-memory-trash disabled={busy} variant="ghost" className="h-11 text-destructive" onClick={()=>{
                  if(window.confirm("将「"+item.name+"」移至已回收？原件和事件都会保留，可以稍后恢复。"))
                    void run(async()=>{if("sortMode" in item)await trashAlbum(space,item);else await trashTimeline(space,item);open(tab);},"已回收");
                }}><Trash2 size={15}/>回收</Button></div>
            </div>
            <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
              {"sortMode" in item?<AlbumDetail shelf={data} item={item} run={run} initial={initial} consumed={()=>setPending([])}/>:
                <TimelinePanel shelf={data} item={item} run={run} open={open}/>}
              <aside className="grid min-w-0 gap-3 md:grid-cols-2 lg:grid-cols-1">
                <Connections shelf={data} item={item} open={open} run={run}/>
                <TagEditor shelf={data} target={{type:"sortMode" in item?"album":"timeline",id:item.id}} run={run}/>
              </aside>
            </div>
          </div> :
          <>
            {list.length>0 && <input className={field+" mb-4 max-w-md"} type="search" placeholder="按名称、简介或标签查找" aria-label="查找相册或时间线" value={query} onChange={e=>setQuery(e.target.value)}/>}
            {!visible.length ? <div className="rounded-2xl border border-dashed p-9 text-center text-sm text-muted-foreground">
              <Images className="mx-auto mb-3" size={32} strokeWidth={1.4}/>
              {query?"没有匹配的内容":tab==="trash"?"没有已回收的内容":tab==="albums"?"先建一个相册，也可以稍后再加入素材。":"新建一条时间线，再把已有事件加入其中。"}
            </div> :
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,236px),1fr))] gap-4">
                {visible.map(row=>{
                  const album="sortMode" in row;
                  const tags=labelsFor(data,{type:album?"album":"timeline",id:row.id});
                  if(row.deletedAt)return <article key={row.id} className="rounded-2xl border bg-card p-4">
                    <p className="text-xs text-muted-foreground">{album?"相册":"时间线"} · {row.deletedAt.slice(0,10)} 回收</p>
                    <h3 className="my-3 truncate font-semibold">{row.name}</h3>
                    <Button className="h-11" data-memory-restore={row.id} disabled={busy} variant="secondary"
                      onClick={()=>void run(()=>album?restoreAlbum(space,row):restoreTimeline(space,row),"已恢复")}>
                      <RotateCcw size={16}/>恢复</Button></article>;
                  const entries=album?[]:timelineItems(data,row).filter(r=>!hiddenEvent(r.event));
                  const summary=summaries?.get(row.id);
                  return <button key={row.id} type="button" className="min-w-0 overflow-hidden rounded-2xl border bg-card text-left transition-shadow hover:shadow-md"
                    data-open-album={album?row.id:undefined} data-open-timeline={album?undefined:row.id} onClick={()=>open(tab,row.id)}>
                    {album?<div className="aspect-[16/10]"><Thumb asset={summary?.cover}/></div> :
                      <div className="grid min-h-28 content-start gap-2 bg-secondary p-4"><ListOrdered size={19} className="text-primary"/>
                        {entries.slice(0,2).map(({event})=><span key={event.id} className="truncate text-sm">{event.date} · {event.title}</span>)}</div>}
                    <div className="grid gap-1 p-4"><h3 className="truncate font-semibold">{row.name}</h3>
                      {summary?.source && <p className="truncate text-xs font-medium text-primary" title={summary.source}>{summary.source}</p>}
                      <p className="truncate text-sm text-muted-foreground">{album?summary?.count+" 份素材":entries.length+" 条事件"}{tags.map(tag=>" · #"+tag.displayName)}</p></div>
                  </button>;
                })}
              </div>}
          </>}
        {editor && <AlbumEditor shelf={data} kind={editor.kind} item={editor.item} count={!editor.item&&editor.kind==="album"?initial.length:0}
          close={()=>setEditor(undefined)} save={async(info,mode)=>{
            if(editor.item) {
              if("sortMode" in editor.item)await editAlbum(space,editor.item,info,mode);
              else await editTimeline(space,editor.item,info);
            } else if(editor.kind==="album"){
              const album=await createAlbum(space,info,initial,mode);
              setPending([]);open("albums",album.id);
            } else {
              const line=await createTimeline(space,info);
              open("timelines",line.id);
            }
          }}/>}
      </>}
    </div>
  </div>;
}
