import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronRight, Route } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { createId } from "../../db";
import { eventPolicy } from "../../lib/eventPolicy";
import { albumPhotos, valid as available, writeShelf, type Shelf } from "../../lib/memory/albumRepository";
import { attachExisting } from "../../lib/memory/lifecycle";
import type { Album, MediaAsset } from "../../lib/memory/schema";
import { directReference } from "../../lib/memory/usage";
import { openTimelineRecord } from "../../lib/openTimelineRecord";
import { useTodayKey } from "../../lib/useTodayKey";
import { useAppStore } from "../../store";
import { maxDay, minDay, pendingReason } from "../timeline/memoryGrouping";
import { field } from "./AlbumEditor";
import { useAlbumPages } from "./AlbumPages";
import { Thumb } from "./AlbumPicker";

export function AlbumTimeline({album, photos, events, close}:{
  album:Album; photos:MediaAsset[]; events:Shelf["events"]; close:()=>void;
}) {
  const navigate = useNavigate();
  const today = useTodayKey();
  const column = useAppStore(s => s.collections.find(c => c.id === s.activeCollectionId && c.workspaceId === album.workspaceId));
  const refs = useAppStore(s => s.assetRefs);
  const [selected, setSelected] = useState(() => new Set(photos.map(p=>p.id)));
  const [mode, setMode] = useState<"create"|"link">("create");
  const [title, setTitle] = useState(album.name);
  const [date, setDate] = useState<string>();
  const [target, setTarget] = useState("");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [requestId] = useState(() => createId("evt"));
  const grid = useAlbumPages(photos, "时间线选片", 10);
  const picked = useMemo(() => photos.filter(photo => selected.has(photo.id)), [photos,selected]);
  const ids = picked.map(p=>p.id);
  const records = useMemo(() => column ? events.filter(e=>e.collectionId===column.id && eventPolicy(e,today).daily)
    .sort((a,b)=>b.date.localeCompare(a.date)) : [],[events,column,today]);
  const existing = useMemo(()=>{
    if (!picked.length) return;
    const current = new Set(picked.map(p=>p.id));
    const matches = new Map<string,Set<string>>();
    function add(eventId:string, assetId:string) {
      if (!current.has(assetId)) return;
      const set = matches.get(eventId) ?? new Set<string>();
      set.add(assetId);
      matches.set(eventId,set);
    }
    for (const event of records) if (event.coverAssetId) add(event.id,event.coverAssetId);
    for (const p of picked) if (p.eventId) add(p.eventId,p.id);
    for (const ref of refs) {
      if (ref.eventId && directReference(ref)) add(ref.eventId,ref.assetId);
    }
    return records.find(e=>matches.get(e.id)?.size===picked.length);
  },[records,refs,picked]);
  const day = picked[0]?.captureDay;
  const common = day && picked.every(p=>p.captureDay===day && !pendingReason(p)) ? day : "";
  const when = date ?? common;
  const valid = ids.length > 0 && column && (mode==="link" ? records.some(e=>e.id===target) :
    title.trim() && when >= minDay && when <= maxDay);

  async function submit() {
    if (lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const app = useAppStore.getState();
      if (app.activeCollectionId !== column?.id || app.activeWorkspaceId !== album.workspaceId)
        throw Error("栏目已切换，请重新打开。");
      if (mode==="link") {
        // Check visibility and membership in the same transaction as the attachment.
        await writeShelf(album.workspaceId, async shelf=>{
          const current = shelf.albums.find(row=>row.id===album.id);
          const event = shelf.events.find(row=>row.id===target && row.collectionId===column.id);
          if (!event || !eventPolicy(event,today).daily) throw Error("记录已变更，请重新选择。");
          if (!available(current)) throw Error("相册已不可用。");
          const members = new Set(albumPhotos(shelf,current).map(p=>p.asset.id));
          if (!ids.every(id=>members.has(id))) throw Error("相册内容已变更，请重新选片。");
          await attachExisting(target,ids);
        });
        await app.refreshMarket().catch(()=>setError("已保存，列表刷新失败，请重新打开时间线。"));
        setSaved(target);
      } else {
        const event = await app.createEvent({requestId, title:title.trim(),date:when,description:"",category:"未分类",
          tags:[],files:[],existingAssetIds:ids,archivePolicy:"memory",occurrenceStatus:when<=today?"occurred":"pending"});
        setSaved(event.id);
      }
    } catch (err) { setError(err instanceof Error ? err.message : "暂时无法保存，请重试。"); }
    finally { lock.current = false;setBusy(false); }
  }

  return <Dialog open onOpenChange={open=>{if (!open && !lock.current) close();}}>
    <DialogContent data-album-timeline className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{saved ? "已加入时间线" : "显示在时间线"}</DialogTitle>
        <DialogDescription className="break-words">{column?.name ?? "栏目不可用"} · 已选 {picked.length} 张照片</DialogDescription>
      </DialogHeader>
      {saved ? <div className="flex flex-wrap gap-2 p-4">
        <Button className="h-11 flex-1" variant="secondary" onClick={close}>留在相册</Button>
        {error ? <p role="status" className="text-sm">{error}</p> :
          <Button className="h-11 flex-1" data-album-locate onClick={()=>openTimelineRecord(saved,navigate)}>查看时间线</Button>}
      </div> : <div className="grid min-w-0 gap-3 p-4">
        {photos.length>1 && <div ref={grid.start}>
          <div className="grid grid-cols-5 gap-1.5">{grid.rows.map(p=>
            <button key={p.id} type="button" aria-pressed={selected.has(p.id)} aria-label={p.name}
              data-timeline-photo={p.id} disabled={busy}
              className="relative aspect-square min-w-0 overflow-hidden rounded-lg border-2 border-transparent opacity-50 aria-pressed:border-primary aria-pressed:opacity-100"
              onClick={() => setSelected(prev=>{
                const next=new Set(prev);
                if (next.has(p.id)) next.delete(p.id); else next.add(p.id);
                return next;
              })}>
              <Thumb asset={p}/>
              {selected.has(p.id) && <Check size={18} className="absolute bottom-0 right-0 rounded-tl-md bg-primary p-0.5 text-primary-foreground"/>}
            </button>)}</div>
          {grid.nav}
        </div>}
        {existing && <button className="min-h-11 break-words rounded-xl bg-accent p-2 text-left text-sm text-primary"
          disabled={busy} data-album-existing onClick={()=>openTimelineRecord(existing.id,navigate)}>
          已在「{existing.title}」中，点击查看
        </button>}
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-11" aria-pressed={mode==="create"} disabled={busy} variant={mode==="create"?"default":"secondary"} onClick={()=>setMode("create")}>新建记录</Button>
          <Button className="h-11 px-1" data-album-link aria-pressed={mode==="link"} disabled={busy} variant={mode==="link"?"default":"secondary"} onClick={()=>setMode("link")}>关联已有记录</Button>
        </div>
        {mode==="create" ? <>
          <label className="grid min-w-0 gap-1 text-sm">记录标题<input data-album-title className={field} disabled={busy} value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/></label>
          <label className="grid min-w-0 gap-1 text-sm">记录日期<input data-album-date className={field} disabled={busy} type="date" min={minDay} max={maxDay} value={when} onChange={e=>setDate(e.target.value)}/></label>
          <p className="text-xs leading-5 text-muted-foreground">{!when ? "请指定记录日期，不会改动照片拍摄时间。" :
            when < minDay || when > maxDay ? "请选择时间线范围内的日期。" :
            when>today ? "未来记录将保存为待确认的计划。" : "所选照片将合成一条已发生的记录，原件仍在资料库。"}</p>
        </> : <select className={field} data-album-target aria-label="当前栏目中的记录" value={target} disabled={busy} onChange={e=>setTarget(e.target.value)}>
          <option value="">{records.length ? "选择时间线上可见的记录" : "当前栏目暂无可见记录"}</option>
          {records.map(e=><option key={e.id} value={e.id}>{e.date} · {e.title}</option>)}
        </select>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="h-11" data-album-event-save disabled={!valid || busy} onClick={()=>void submit()}>
          {busy ? "保存中…" : mode==="link" ? "确认关联" : when>today ? "添加为计划" : existing ? "另建一条已发生的记录" : "确认已发生并显示"}
        </Button>
        <button type="button" className="flex min-h-11 items-center gap-2 border-t pt-2 text-left text-sm text-primary disabled:opacity-50"
          disabled={!ids.length || busy} data-album-group onClick={()=>navigate("/timeline?memory=1",{state:{selection:ids}})}>
          <Route size={17}/>按拍摄日分组到独立时间线<ChevronRight size={16} className="ml-auto"/>
        </button>
      </div>}
    </DialogContent>
  </Dialog>;
}
