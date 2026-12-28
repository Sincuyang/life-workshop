import { hiddenEvent } from "../../lib/eventPolicy";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, Camera, ChevronRight, Link2, Plus, Unlink, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { addEvents, linkAlbum, moveEvent, removeEvent, snapshotAlbum, timelineItems } from "../../lib/memory/timelineRepository";
import type { Shelf } from "../../lib/memory/albumRepository";
import { active, type Album, type Timeline } from "../../lib/memory/schema";
import { AlbumPicker } from "./AlbumPicker";
import type { Run } from "./AlbumEditor";

export type Open = (page: "albums"|"timelines", id:string) => void;
export function Connections({shelf,item,open,run}: {shelf:Shelf;item:Album|Timeline;open:Open;run:Run}) {
  const album = "sortMode" in item;
  const related = album ? shelf.timelines : shelf.albums;
  const group = album?"时间线":"相册";
  const rows = related.map(other=>{
    const albumId = album ? item.id : other.id;
    const lineId = album ? other.id : item.id;
    const linked = shelf.bindings.some(link=>link.timelineId===lineId && link.albumId===albumId && active(link));
    return {other,albumId,lineId,linked};
  }).filter(row=>row.linked || active(row.other)).sort((a,b)=>Number(b.linked)-Number(a.linked));
  return <section className="grid gap-2 rounded-2xl border bg-card p-4">
    <h3 className="font-semibold">关联{group}</h3>
    <p className="text-xs leading-5 text-muted-foreground">只增加互相浏览的入口，不会新增事件或复制素材。</p>
    {!rows.length && <p className="py-2 text-sm text-muted-foreground">当前空间还没有可关联的{group}。</p>}
    <div className="max-h-80 overflow-y-auto">{rows.map(({other,albumId,lineId,linked})=>
      <div key={other.id} className="flex min-w-0 items-center justify-between gap-1 border-b py-1 last:border-0">
        {linked && active(other) ? <button type="button" className="flex min-h-11 min-w-0 items-center gap-1 text-sm text-primary"
          data-bound-target={other.id} onClick={()=>open(album?"timelines":"albums",other.id)}>
          <span className="truncate">{other.name}</span><ChevronRight size={15} className="shrink-0"/></button> :
          <span className="min-w-0 truncate text-sm">{active(other)?other.name:"已回收的"+group}</span>}
        <Button data-link-album={!album && !linked ? albumId : undefined} data-unlink-album={!album && linked ? albumId : undefined}
          data-link-timeline={album && !linked ? lineId : undefined} data-unlink-timeline={album && linked ? lineId : undefined}
          className="h-11 gap-1 px-2" variant="ghost" onClick={()=>void run(()=>linkAlbum(shelf.space,lineId,albumId,!linked), linked?"已解除关联":"已建立双向关联")}>
          {linked?<Unlink size={15}/>:<Link2 size={15}/>}{linked?"解绑":"关联"}</Button>
      </div>)}</div>
  </section>;
}

export function TimelinePanel({shelf,item,run,open}: {shelf:Shelf;item:Timeline;run:Run;open:Open}) {
  const navigate = useNavigate();
  const raw = timelineItems(shelf,item);
  const rows = raw.filter(row=>!hiddenEvent(row.event));
  const members = new Set(rows.map(row=>row.event.id));
  const [picking,setPicking] = useState(false);
  const missing = shelf.entries.filter(l=>l.timelineId===item.id && active(l)).length - raw.length;
  return <section className="min-w-0" data-timeline-detail={item.id}>
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="mr-auto font-semibold">事件 · {rows.length}</h3>
      <Button data-open-story className="h-11 px-3" onClick={()=>navigate("/timeline?memory=1&line="+encodeURIComponent(item.id))}>浏览时间线<ChevronRight size={16}/></Button>
      <Button variant="secondary" data-timeline-add className="h-11 px-3" onClick={()=>setPicking(true)}><Plus size={16}/>加入事件</Button>
      <Button data-timeline-snapshot className="h-11 px-3" variant="secondary" onClick={()=>{
        if(window.confirm("创建同名相册「"+item.name+"」？仅收录当前事件的有效素材，去重后按事件顺序加入。以后不会随时间线更新。"))
          void run(async()=>{const a=await snapshotAlbum(shelf.space,item);open("albums",a.id);},"已创建独立快照相册");
      }}><Camera size={16}/>生成快照相册</Button>
    </div>
    {missing>0 && <p className="mt-2 text-sm text-muted-foreground">{missing} 条事件已不可用</p>}
    {!rows.length && <p className="my-5 rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground">从不同栏目中挑选事件，在这里重新安排顺序。</p>}
    <ol className="mt-4 grid gap-3">{rows.map(({link,event},i)=>
      <li key={link.id} data-timeline-event={event.id} className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-sm text-accent-foreground">{i+1}</span>
        <div className="min-w-0 flex-1 basis-40"><p className="text-xs text-muted-foreground">{event.date} · {event.category}</p>
          <h4 className="mt-1 break-words font-medium">{event.title}</h4>
          {event.description && <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{event.description}</p>}</div>
        <div className="ml-auto flex">{([-1,1] as const).map(delta=><Button key={delta} size="icon" variant="ghost" className="h-11 w-11"
          disabled={!rows[i+delta]} data-move-event={delta} title={delta<0?"前移":"后移"} aria-label={delta<0?"前移":"后移"}
          onClick={()=>void run(()=>moveEvent(shelf.space,item,link.id,delta),"已调整本条时间线的顺序")}>{delta<0?<ArrowUp size={17}/>:<ArrowDown size={17}/>}</Button>)}
          <Button size="icon" variant="ghost" className="h-11 w-11" title="移出时间线" aria-label="移出时间线" data-remove-event={event.id}
            onClick={()=>void run(()=>removeEvent(shelf.space,item.id,event.id),"已移出时间线，原事件仍保留")}><X size={17}/></Button></div>
      </li>)}</ol>
    {picking&&<AlbumPicker type="events" initial={[]} close={()=>setPicking(false)}
      items={shelf.events.filter(e=>!hiddenEvent(e)&&!members.has(e.id)).sort((a,b)=>b.date.localeCompare(a.date))}
      save={async ids=>{await addEvents(shelf.space,item.id,ids);}}/>}
  </section>;
}
