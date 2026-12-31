import { useTodayKey } from "../../lib/useTodayKey";
import { hiddenEvent } from "../../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Check, CirclePlus, Clock3, FileText, FolderPlus, ImagePlus, Search, Upload, X } from "lucide-react";
import { useAppStore } from "../../store";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { createId } from "../../db";
import { dismissPendingImports, readPendingImports, type ImportResult } from "../../lib/memory/import/queue";
import { ensureThumbnail } from "../../lib/memory/import/thumbnail";
import type { MediaAsset } from "../../lib/memory/schema";
import { CaptureEditor } from "./CaptureEditor";
import { ImportGroups, SelectionGrid } from "./ImportGroups";
import { BatchOrganize } from "./BatchOrganize";

const states = { added:"已新增", reused:"已复用", cancelled:"已取消", pending:"等待处理", failed:"未导入" };
const field = "h-11 w-full min-w-0 rounded-xl border bg-background px-3 text-base";
const visual = (a:MediaAsset) => a.kind==="image" || a.kind==="video";

function Tile({asset,selected,toggle}:{asset:MediaAsset;selected:boolean;toggle:(shift:boolean)=>void}) {
  const [url,setURL] = useState("");
  useEffect(()=>{
    if (!visual(asset)) return;
    const controller = new AbortController();
    let src = "";
    setURL("");
    void ensureThumbnail(asset.id,320,controller.signal).then(blob=>{
      if (!blob || controller.signal.aborted) return;
      src = URL.createObjectURL(blob);
      setURL(src);
    }).catch(()=>{ /* Originals remain downloadable in the Library. */ });
    return ()=>{controller.abort();if(src) URL.revokeObjectURL(src);};
  },[asset.id,asset.byteRevision,asset.kind,asset.updatedAt]);
  return <button type="button" data-organize-asset={asset.id} aria-pressed={selected} onClick={e=>toggle(e.shiftKey)}
    className={`group relative flex min-w-0 flex-col rounded-2xl border p-1 text-left transition-colors ${selected?"border-primary bg-accent ring-1 ring-primary":"border-border bg-card hover:border-primary"}`}>
    <span className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-xl bg-muted">
      {url ? <img alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" src={url}/> : <FileText className="text-muted-foreground" size={26}/>}
      <span className={`absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-white shadow-sm ${selected?"bg-primary text-primary-foreground":"bg-black/20"}`}>
        {selected && <Check size={15}/>}
      </span>
      {asset.kind==="video" && <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs text-white">视频</span>}
    </span>
    <span className="block w-full truncate px-2 pt-2 text-sm font-medium">{asset.name}</span>
    <span className="w-full truncate px-2 pb-2 pt-0.5 text-xs text-muted-foreground">{visual(asset)?asset.captureDay || "待补拍摄日期":asset.category}</span>
  </button>;
}

function RecordAction({ids,close,done}:{ids:string[];close:()=>void;done:(message:string)=>void}) {
  const {assets, events,activeCollectionId,collections,attachAssets,createEvent} = useAppStore();
  const today = useTodayKey();
  const [occurred,confirm] = useState(false);
  const [mode,setMode] = useState<"link"|"create">("link");
  const [target,setTarget] = useState("");
  const [title,setTitle] = useState("");
  const [date,setDate] = useState("");
  const [saving,setSaving] = useState(false);
  const lock = useRef(false);
  const [requestId] = useState(()=>createId("evt"));
  const [error,setError] = useState("");
  const column = collections.find(c=>c.id===activeCollectionId);
  const records = events.filter(e=>!hiddenEvent(e)&&e.collectionId===activeCollectionId).reverse();
  const picked = assets.filter(a=>ids.includes(a.id)) as MediaAsset[];
  const days = new Set(picked.map(a=>a.captureDay));
  const day = days.size===1 ? picked[0]?.captureDay : undefined;
  async function save(){
    if(lock.current) return;
    lock.current=true; setSaving(true); setError("");
    try{
      if(mode==="link"){
        if(!records.some(e=>e.id===target)) throw Error("请选择已有事件。");
        await attachAssets(target,ids);
      } else {
        if(!title.trim() || !date) throw Error("请输入标题和事件日期。");
        await createEvent({requestId,occurrenceStatus:occurred && date<=today?"occurred":"pending", title:title.trim(), date,description:"",category:"未分类",tags:[],files:[],existingAssetIds:ids});
      }
      done(mode==="link"?"已关联到所选事件":"已创建事件并关联素材");
    }catch(e){setError(e instanceof Error?e.message:"操作失败，请重试。");}
    finally{lock.current=false;setSaving(false);}
  }
  return <Dialog open onOpenChange={open=>{if(!open && !saving) close();}}>
    <DialogContent className="max-h-[88dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>整理到事件</DialogTitle>
        <DialogDescription>{ids.length} 份原件 · 当前栏目「{column?.name}」</DialogDescription></DialogHeader>
      <div className="grid grid-cols-2 gap-2">
        <Button variant={mode==="link"?"default":"secondary"} onClick={()=>setMode("link")}>关联已有事件</Button>
        <Button data-organize-new variant={mode==="create"?"default":"secondary"} onClick={()=>setMode("create")}>新建事件</Button>
      </div>
      {mode==="link"?<select data-organize-target className={field} aria-label="选择事件" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="">{records.length?"选择事件":"该栏目暂无事件，可以新建"}</option>
        {records.map(e=><option key={e.id} value={e.id}>{e.date} · {e.title}</option>)}
      </select>:<>
        <label className="text-sm">事件标题<input data-organize-title maxLength={120} className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label className="text-sm">事件日期<input data-organize-date type="date" className={field} value={date} onChange={e=>{confirm(false);setDate(e.target.value);}}/></label>
        {date && date<=today && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" data-organize-occurred checked={occurred} onChange={e=>confirm(e.target.checked)}/>确认这件事已发生</label>}
        <p className="text-xs text-muted-foreground">{date && date<=today && occurred ? "将作为回忆显示在时间轴。" : "保存为待确认。过期后可在近期安排中确认。"}</p>
        {day && <button className="text-left text-sm text-primary" onClick={()=>{confirm(false);setDate(day);}}>使用拍摄日期 {day}</button>}
      </>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button data-organize-confirm disabled={saving || (mode==="link"?!target:!date||!title.trim())} onClick={()=>void save()}>
        {saving?"保存中…":mode==="link"?"确认关联":"确认新建"}
      </Button>
    </DialogContent>
  </Dialog>;
}

function ImportSummary({items,busy}:{items:ImportResult[];busy:boolean}) {
  const [limit,more] = useState(24);
  const count = (s: ImportResult["status"]) => items.filter(r=>r.status===s).length;
  const waiting = items.length-count("added")-count("reused");
  return <details className="mt-4 rounded-xl border bg-card px-4 py-3 text-sm" open={!busy&&waiting>0}>
    <summary className="cursor-pointer font-medium" data-import-summary aria-live="polite">
      {busy ? "导入中" : "最近一次导入"}　新增 {count("added")} · 复用 {count("reused")} · 未完成 {waiting}
    </summary>
    <ul className="mt-2 max-h-48 divide-y overflow-auto">
      {items.slice(0,limit).map((r,i)=><li key={i} className="flex flex-wrap justify-between gap-1 py-2 text-xs">
        <span className="min-w-0 flex-1 truncate">{r.name}</span><span>{states[r.status]}</span>
        {(r.error||r.warning)&&<span className="w-full text-muted-foreground">{r.error||r.warning}</span>}
      </li>)}
      {items.length>limit && <li><button className="min-h-11 text-primary" onClick={()=>more(limit+50)}>查看更多结果</button></li>}
    </ul>
  </details>;
}

export function ImportPanel({onAlbum,onReminderChange}:{onAlbum:(ids:string[])=>void;onReminderChange:()=>void}){
  const navigate = useNavigate();
  const {assets,importAssets,importing,importProgress,cancelImport,refreshMarket} = useAppStore();
  const [q,setQ]=useState("");
  const [unknown,setUnknown]=useState(false);
  const [limit,setLimit]=useState(24);
  const [selected,setSelected]=useState<string[]>([]);
  const [dialog,setDialog]=useState<"time"|"event"|"organize"|null>(null);
  const [range,setRange]=useState(false);
  const [group,setGroup]=useState<Set<string>|null>(null);
  const gridStart=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(group) gridStart.current?.scrollIntoView({block:"start"});
  },[group]);
  const anchor=useRef("");
  const selectedSet=useMemo(()=>new Set(selected),[selected]);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const input=useRef<HTMLInputElement>(null);
  const [revision,refreshPending]=useState(0);
  const pending=useMemo(()=>importing?[]:readPendingImports(),[importing,importProgress,revision]);
  const [retry,setRetry]=useState<File[]>([]);
  const [storageWarn,setStorageWarn]=useState("");
  const picking=useRef(false);
  function dismiss(){
    if (!window.confirm("清除未完成的导入提醒？已保存的原件和正在导入的文件都会保留。")) return;
    dismissPendingImports();
    refreshPending(v=>v+1);setRetry([]);onReminderChange();
  }
  const recent=useMemo(()=>new Set(importProgress.flatMap(r=>r.assetId?[r.assetId]:[])),[importProgress]);
  const sorted=useMemo(()=>[...(assets as MediaAsset[])].sort((a,b)=>Number(recent.has(b.id))-Number(recent.has(a.id))
    || (recent.has(a.id) ? (b.captureDay||"").localeCompare(a.captureDay||"") : 0)
    || (b.createdAt||"").localeCompare(a.createdAt||"")),[assets,recent]);
  const filtered=useMemo(()=>{
    const term=q.trim().toLowerCase();
    return sorted.filter(a=>(!group || group.has(a.id)) && (!unknown || (visual(a)&&!a.captureDay)) &&
      (!term || [a.name,a.captureDay,a.category,...(Array.isArray(a.tags)?a.tags:[])].join(" ").toLowerCase().includes(term)));
  },[sorted,unknown,q,group]);
  const available = useMemo(()=>new Map(sorted.map(asset=>[asset.id,asset])),[sorted]);
  const picked = selected.flatMap(id=>available.get(id)??[]);
  const ids = picked.map(a=>a.id);
  const waiting=sorted.filter(a=>visual(a)&&!a.captureDay).length;
  function chooseBatch(batch:string[],focus=false){
    setGroup(focus?new Set(batch):null);
    setUnknown(false);setQ("");setLimit(24);setRange(false);anchor.current="";
    setSelected(batch);
    setNotice("");
  }
  function addSelection(batch:string[]){
    setSelected(prev=>[...new Set([...prev,...batch])]);
    setRange(false);setNotice("");anchor.current="";
  }
  function toggle(id:string,shift:boolean){
    const from=filtered.findIndex(a=>a.id===anchor.current);
    const to=filtered.findIndex(a=>a.id===id);
    if ((shift||range) && from>=0 && to>=0) {
      addSelection(filtered.slice(Math.min(from,to),Math.max(from,to)+1).map(a=>a.id));
    } else if (range) {
      anchor.current=id;
      setSelected(prev=>prev.includes(id)?[...prev]:[...prev,id]);
    } else {
      setSelected(prev=>prev.includes(id)?prev.filter(s=>s!==id):[...prev,id]);
      anchor.current=selectedSet.has(id)?"":id;
    }
    setNotice("");
  }
  async function upload(files:File[]){
    if(!files.length){setNotice("未选择文件");return;}
    if(importing||picking.current)return;
    picking.current=true;setNotice(""); setError(""); setStorageWarn("");setRetry([]);
    setGroup(null);setUnknown(false);setQ("");setRange(false);anchor.current="";
    try {
      const total=files.reduce((n,f)=>n+f.size,0);
      const estimate=await navigator.storage?.estimate?.().catch(()=>undefined);
      if (estimate?.quota && estimate.usage!==undefined && estimate.quota-estimate.usage<total)
        setStorageWarn("本机剩余空间可能不足。遇到空间不足时会停止后续写入，保留已成功的项目。");
      const result=await importAssets(files);
      setRetry(files.filter((f,i)=>f.size>0&&f.size<=25*1024*1024&&!result[i]?.assetId));
    }
    catch(e){setError(e instanceof Error?e.message:"导入中断，请重新选择。");}
    finally{picking.current=false;}
  }
  return <section data-import-panel className="flex h-full min-h-0 flex-col bg-background">
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
      <div className="mx-auto max-w-6xl px-4 py-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-2xl font-semibold tracking-tight">导入与整理</h2>
            <p className="mt-1 text-sm text-muted-foreground">只存入资料库，由你决定加入哪个相册或事件。</p></div>
          <input ref={input} data-import-input type="file" multiple hidden
            accept="image/*,video/*,.heic,.heif,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip"
            onChange={e=>{const files=Array.from(e.target.files??[]); e.target.value="";void upload(files);}}/>
          {importing ? <Button onClick={cancelImport} variant="secondary"><X size={16}/>停止后续导入</Button>
            : <Button data-import-files className={ids.length?"":"hidden sm:inline-flex"} onClick={()=>input.current?.click()}><Upload size={17}/>选择照片或文件</Button>}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">每份最多 25 MiB · 按原件内容去重 · 原件可能含定位信息。新版素材与相册仅在本机保存，云同步会暂停，请用 v7 备份。</p>
        {storageWarn&&<p role="status" className="mt-2 text-sm text-amber-700">{storageWarn}</p>}
        {importing && <progress className="mt-3 w-full accent-primary" aria-label="导入进度" max={importProgress.length || 1} value={importProgress.filter(item=>item.status!=="pending").length}/>}
        {importProgress.length>0 && <ImportSummary items={importProgress} busy={importing}/>}
        {!importing && <ImportGroups recent={recent} assets={available} choose={ids=>chooseBatch(ids,true)}/>}
        {pending.length>0 && <details className="mt-3 rounded-xl border border-amber-500/40 bg-card px-4 py-3 text-sm" open>
          <summary className="cursor-pointer">有 {pending.length} 项等待重选</summary>
          <p className="my-2 max-h-24 overflow-auto break-all text-xs text-muted-foreground">{pending.map(r=>r.name).join("、")}</p>
          <div className="flex flex-wrap items-center gap-2">
            {!!retry.length&&<Button size="sm" onClick={()=>void upload(retry)}>重试未完成项</Button>}
            <Button size="sm" variant="secondary" onClick={()=>input.current?.click()}>重新选择原文件</Button>
            <Button data-clear-reminders size="sm" variant="ghost" onClick={dismiss}>清除提醒</Button>
          </div>
        </details>}
        {error&&<p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
        {notice&&<p className="mt-3 text-sm text-primary" role="status">{notice}</p>}
        <div ref={gridStart} className="mt-4 flex scroll-mt-2 flex-wrap items-center gap-2">
          <label className="relative min-w-0 grow basis-52"><Search size={16} className="absolute left-3 top-3.5 text-muted-foreground"/>
            <input type="search" className={field+" pl-9"} value={q} onChange={e=>setQ(e.target.value)} placeholder="搜索名称、日期、标签" aria-label="搜索文件名、拍摄日期、标签或分类"/></label>
          {group && <Button data-clear-group variant="secondary" onClick={()=>setGroup(null)}>查看全部素材<X size={14}/></Button>}
          <Button variant={unknown?"default":"secondary"} data-capture-filter aria-pressed={unknown} onClick={()=>{setGroup(null);setUnknown(!unknown);}}><Clock3 size={15}/>待补日期 {waiting}</Button>
          {!!recent.size&&<Button disabled={importing} variant="secondary" data-pick-recent onClick={()=>chooseBatch([...recent].filter(id=>available.has(id)))}>选中本批</Button>}
        </div>
        {!!filtered.length&&<div className="mt-2 flex flex-wrap items-center gap-x-3 text-sm">
          <span className="text-muted-foreground">{filtered.length} 份</span>
          <button className="min-h-11 px-1 text-primary" data-select-filtered onClick={()=>addSelection(filtered.map(a=>a.id))}>全选结果</button>
          <button className="min-h-11 px-1 text-primary" aria-pressed={range} data-select-range onClick={()=>{
            anchor.current="";setRange(!range);
          }}>{range?"取消连选":"连续选择"}</button>
          <span className={range?"text-primary":"hidden text-xs text-muted-foreground md:inline"}>
            {range?(anchor.current?"再点最后一份":"点选第一份和最后一份"):"可拖动框选，或按住 Shift 连选"}</span>
        </div>}
        {!filtered.length?<div className="my-8 grid place-items-center gap-3 rounded-2xl border border-dashed py-16 text-muted-foreground">
          <ImagePlus size={32}/><p className="text-sm">{!assets.length?"选择第一批照片，开始整理":"没有符合条件的素材"}</p>
        </div>:<SelectionGrid onBox={addSelection}>
          {filtered.slice(0,limit).map(a=><Tile key={a.id} asset={a} selected={selectedSet.has(a.id)} toggle={shift=>toggle(a.id,shift)}/>)}
        </SelectionGrid>}
        {filtered.length>limit&&<Button className="mt-4 w-full" variant="secondary" onClick={()=>setLimit(limit+24)}>查看更多</Button>}
      </div>
    </div>
    {!ids.length&&<div className="border-t bg-card p-2 sm:hidden"><Button className="h-11 w-full" disabled={importing} onClick={()=>input.current?.click()}><ImagePlus size={18}/>从本机选择</Button></div>}
    {!!ids.length&&<div className="border-t bg-card px-3 pt-3" style={{paddingBottom:"max(12px, env(safe-area-inset-bottom))"}}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1">
        <button className="mr-auto flex min-h-11 items-center gap-1 text-sm" aria-label="取消选择" onClick={()=>{setSelected([]);setRange(false);setNotice("");anchor.current="";}}><X size={16}/>已选 {ids.length} 份</button>
        <Button data-open-batch-organize className="h-11 px-2 text-xs sm:text-sm" disabled={importing} onClick={()=>setDialog("organize")}>批量整理</Button>
        <Button data-organize-groups className="h-11 px-3 text-xs sm:text-sm" disabled={importing}
          onClick={()=>navigate("/timeline?memory=1",{state:{selection:ids}})}>按拍摄日分组</Button>
        <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
          <Button data-organize-time variant="secondary" className="min-h-11 flex-1 px-2 text-xs sm:text-sm" disabled={!picked.every(visual)} onClick={()=>setDialog("time")}><CalendarDays size={15}/>拍摄时间</Button>
          <Button data-organize-album className="min-h-11 flex-1 px-2 text-xs sm:text-sm" onClick={()=>onAlbum(ids)}><FolderPlus size={15}/>加入相册</Button>
          <Button data-organize-event variant="secondary" className="min-h-11 flex-1 px-2 text-xs sm:text-sm" onClick={()=>setDialog("event")}><CirclePlus size={15}/>关联事件</Button>
        </div>
      </div>
    </div>}
    {dialog==="organize"&&<BatchOrganize ids={ids} close={()=>setDialog(null)} done={message=>{
      setDialog(null);setNotice(message);setSelected([]);setGroup(null);setRange(false);anchor.current="";
      void refreshMarket().catch(()=>setError("整理已保存，请刷新资料库。"));
    }}/>}
    {dialog==="time"&&<CaptureEditor assetIds={ids} onClose={()=>setDialog(null)} onChanged={async()=>{await refreshMarket();setUnknown(false);setNotice("拍摄时间已更新，事件日期保持不变。");}}/>}
    {dialog==="event"&&<RecordAction ids={ids} close={()=>setDialog(null)} done={text=>{setDialog(null);setNotice(text);setSelected([]);}}/>}
  </section>;
}
