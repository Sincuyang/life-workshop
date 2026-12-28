import { useMemo, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Check, FileText, ImageOff, Undo2, Video, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { MediaAsset } from "../../lib/memory/schema";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";
import {
  editGroup, groupDecisions, maxDay, minDay, moveSelected, pendingReason, splitGroup, suggestGroups,
  type DraftGroup, type GroupDecision, type GroupingDraft,
} from "../timeline/memoryGrouping";

interface Props {
  assets: MediaAsset[];
  events: TimelineEvent[];
  memberIds: Set<string>;
  lineName: string;
  collectionName: string;
  onBack: () => void;
  onConfirm: (groups: GroupDecision[],confirmed:boolean) => Promise<void>;
}

const field = "h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-2 text-base text-foreground sm:text-sm";
const sources = {exif:"EXIF 拍摄",video:"视频创建",manual:"手动修正",digitized:"数字化",unknown:"日期未知"};

function Tile({asset,selected,pending,toggle}:{
  asset: MediaAsset; selected: boolean; pending: boolean; toggle: ()=>void;
}) {
  const url = useAppStore(state=>state.assetUrls[asset.id]);
  const [bad,setBad] = useState("");
  const visual = asset.kind === "image" || asset.kind === "video";
  const reason = pendingReason(asset);
  const caption = reason || (pending ? "已移出分组" :
    [asset.timeSource ? sources[asset.timeSource] : "已存日期",
      asset.capturePrecision==="day" || !asset.captureTime ? "时刻未定" : asset.captureTime].join(" · "));
  return <button type="button" data-group-asset={asset.id} aria-pressed={selected} onClick={toggle}
    title={[asset.name,asset.captureDay,asset.captureTime,asset.captureOffset,caption].filter(Boolean).join(" · ")}
    className={"min-w-0 overflow-hidden rounded-xl border p-1.5 text-left transition-colors hover:border-primary " +
      (selected ? "border-primary bg-accent ring-1 ring-primary" : "border-border bg-background")}>
    <span className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
      {visual && url && url!==bad ? asset.kind==="image"
        ? <img loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" alt="" src={url} onError={()=>setBad(url)}/>
        : <video muted playsInline preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover" src={url} onError={()=>setBad(url)}/>
        : visual ? <ImageOff size={25}/> : <FileText size={25}/>}
      <span className={"absolute right-2 top-2 grid size-6 place-items-center rounded-full border-2 border-white shadow-sm "+
        (selected ? "bg-primary text-primary-foreground" : "bg-black/25")}>{selected && <Check size={15}/>}</span>
      {asset.kind==="video" && <Video className="absolute bottom-2 left-2 rounded bg-black/60 p-1 text-white" size={24}/>}
    </span>
    <span className="mt-1.5 block truncate text-sm font-medium">{asset.name}</span>
    <span className="block truncate text-xs text-muted-foreground">{asset.captureDay || "未记录日期"}</span>
    <span className="block truncate text-xs text-muted-foreground">{caption}</span>
  </button>;
}

function scope(assets: MediaAsset[]) {
  return JSON.stringify(assets.map(a=>[a.id,a.byteRevision,a.captureRevision,a.captureDay,a.captureTime,a.captureOffset,a.timeSource]));
}

export function MemoryGroupingPanel({assets,events,memberIds,lineName,collectionName,onBack,onConfirm}: Props) {
  const [confirmed,setConfirmed] = useState(false);
  const [draft,setDraft] = useState(()=>suggestGroups(assets));
  const [originalScope] = useState(()=>scope(assets));
  const [undo,setUndo] = useState<GroupingDraft>();
  const [selection,select] = useState(new Set<string>());
  const [picker,setPicker] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [done,setDone] = useState(false);
  const lock = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const byId = useMemo(()=>new Map(assets.map(a=>[a.id,a])),[assets]);
  const byEvent = useMemo(()=>new Map(events.map(e=>[e.id,e])),[events]);
  const collections = useAppStore(state=>state.collections);
  const columns = useMemo(()=>new Map(collections.map(c=>[c.id,c.name])),[collections]);
  const stale = useMemo(()=>scope(assets)!==originalScope,[assets,originalScope]);
  const choices = useMemo(()=>[...events].sort((a,b)=>b.date.localeCompare(a.date)).map(e=>
    <option key={e.id} value={e.id}>{memberIds.has(e.id) ? "线内" : "线外"} · {e.date} · {e.title || "未命名事件"} · {columns.get(e.collectionId ?? "") || "原栏目"}</option>
  ),[events,memberIds,columns]);
  const count = draft.groups.reduce((n,g)=>n+g.assetIds.length,0);
  const newCount = draft.groups.filter(g=>!g.eventId).length;
  const selectedInGroup = draft.groups.some(g=>g.assetIds.some(id=>selection.has(id)));
  const disabled = busy || done || stale;

  function update(next: GroupingDraft, focus?: string) {
    if (next!==draft) setUndo(draft);
    setDraft(next);
    setError("");
    select(new Set());
    if (focus) requestAnimationFrame(()=>scroll.current?.querySelector(focus==="pending" ?
      "[data-group-pending]" : '[data-group-card="'+focus+'"]')?.scrollIntoView({block:"nearest"}));
  }
  function patch(group: DraftGroup, change: Partial<GroupDecision>) {
    setError("");
    setDraft(editGroup(draft,group.key,change));
    setUndo(undefined);
  }
  function move(ids: ReadonlySet<string>, target: string) {
    update(moveSelected(draft,ids,target),target==="new" ? "g"+draft.next : target);
  }
  function toggle(ids: string[]) {
    select(current=>{
      const next = new Set(current);
      const all = ids.every(id=>current.has(id));
      ids.forEach(id=>all ? next.delete(id) : next.add(id));
      return next;
    });
  }
  function tiles(ids: string[], pending=false) {
    return <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,118px),1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(144px,1fr))] sm:gap-3">
      {ids.map(id=>{
        const asset=byId.get(id);
        return asset && <Tile key={id} asset={asset} selected={selection.has(id)} pending={pending} toggle={()=>toggle([id])}/>;
      })}
    </div>;
  }
  function label(group: DraftGroup,index: number) {
    const event = group.eventId && byEvent.get(group.eventId);
    return (index+1)+" · "+(event ? event.title : group.title || group.date || "未命名");
  }
  function selectAll(ids: string[]) {
    return <Button type="button" size="sm" className="h-10 sm:h-8" variant="ghost" onClick={()=>toggle(ids)}>
      {ids.every(id=>selection.has(id)) ? "取消全选" : "全选"}</Button>;
  }
  async function confirm() {
    if (lock.current || disabled) return;
    lock.current=true;
    setError("");
    setBusy(true);
    try {
      await onConfirm(groupDecisions(draft,assets,events,memberIds),confirmed);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "未能保存分组，请检查后重试。");
    } finally { lock.current=false; setBusy(false); }
  }
  return <section data-group-panel className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
    <header className="flex shrink-0 items-center gap-2 border-b px-2 py-2 sm:px-5">
      <Button data-group-back type="button" variant="ghost" disabled={busy} onClick={onBack}><ArrowLeft size={17}/>返回</Button>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-semibold">按拍摄日分组</h2>
        <p className="truncate text-xs text-muted-foreground" title={lineName+" · "+collectionName}>{lineName} · 新事件存入「{collectionName}」</p>
      </div>
      {!!undo && <Button data-group-undo type="button" variant="secondary" disabled={disabled} onClick={()=>{
        update(undo); setUndo(undefined);
      }}><Undo2 size={15}/>撤销</Button>}
    </header>
    <div ref={scroll} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <fieldset disabled={disabled} className="mx-auto grid min-w-0 max-w-6xl gap-4 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-semibold">{draft.groups.length} 组 · {count} 份素材</h3>
          {!!draft.pending.length && <button type="button" className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            onClick={()=>scroll.current?.querySelector("[data-group-pending]")?.scrollIntoView({block:"start"})}>
            {draft.pending.length} 份待整理 ↓</button>}
          <p className="w-full text-sm text-muted-foreground">按拍摄地的日期排列。点选素材即可移动或另建一组，修改事件日期不会更改原件。</p>
        </div>
        {draft.groups.map((group,i)=>{
          const existing = group.eventId ? byEvent.get(group.eventId) : undefined;
          const enrolled = existing && memberIds.has(existing.id);
          // Avoid building a full event/target list for every day of a long selection.
          const showEvents = draft.groups.length*events.length<=3000 || picker==="event"+group.key;
          const showMerge = draft.groups.length<=55 || picker==="merge"+group.key;
          return <article key={group.key} data-group-card={group.key} className="grid min-w-0 gap-3 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-auto inline-flex items-center gap-1.5 text-sm font-semibold"><CalendarDays size={16} className="text-primary"/>第 {i+1} 组 · {group.assetIds.length} 份</span>
              {selectAll(group.assetIds)}
              {group.assetIds.length>1 && <Button size="sm" className="h-10 sm:h-8" type="button" variant="secondary" data-group-split={group.key}
                onClick={()=>update(splitGroup(draft,group.key))}>逐份拆分</Button>}
              {draft.groups.length>1 && <select aria-label={"合并第 "+(i+1)+" 组到其他组"} data-group-merge={group.key}
                className="h-10 min-w-0 max-w-28 rounded-lg border bg-background px-2 text-sm sm:h-9" value=""
                onPointerDown={()=>setPicker("merge"+group.key)} onFocus={()=>setPicker("merge"+group.key)}
                onChange={e=>{if (e.target.value) move(new Set(group.assetIds),e.target.value);}}>
                <option value="">合并到…</option>
                {showMerge && draft.groups.map((g,j)=>g.key!==group.key && <option key={g.key} value={g.key}>{label(g,j)}</option>)}
              </select>}
            </div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_10.5rem]">
              <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">保存方式
                <select data-group-event={group.key} className={field} value={group.eventId ?? ""}
                  onPointerDown={()=>setPicker("event"+group.key)} onFocus={()=>setPicker("event"+group.key)}
                  onChange={e=>patch(group,{eventId:e.target.value || undefined})}>
                  <option value="">新建事件</option>
                  {group.eventId && !existing && <option value={group.eventId} disabled>原事件不可用</option>}
                  {showEvents ? <optgroup label="关联已有事件">{choices}</optgroup> :
                    existing && <option value={existing.id}>{existing.date} · {existing.title}</option>}
                </select>
              </label>
              {group.eventId ? <div className="min-w-0 rounded-xl bg-muted px-3 py-2 sm:col-span-2">
                <p className="break-words text-sm font-medium">{existing ? existing.title || "未命名事件" : "请重新选择事件"}</p>
                {existing && <p className="break-words text-xs text-muted-foreground">{existing.date} · {columns.get(existing.collectionId ?? "") || "原栏目"} · 保留原标题和日期</p>}
              </div> : <>
                <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">事件标题
                  <input data-group-title={group.key} className={field} value={group.title} onChange={e=>patch(group,{title:e.target.value})}/>
                </label>
                <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">事件日期
                  <input data-group-date={group.key} className={field} type="date" min={minDay} max={maxDay} value={group.date}
                    onChange={e=>patch(group,{date:e.target.value})}/>
                </label>
              </>}
            </div>
            {existing && <div className="text-sm">
              {enrolled ? <span className="text-muted-foreground">已在此时间线中，仅关联素材。</span> : <label className="flex cursor-pointer flex-wrap items-center gap-2">
                <input data-group-add-line={group.key} type="checkbox" checked={!!group.addToLine}
                  className="size-5 accent-primary" onChange={e=>patch(group,{addToLine:e.target.checked})}/>
                同时加入此时间线
                {!group.addToLine && <span className="text-xs text-muted-foreground">当前仅关联素材，事件不会加入此线。</span>}
              </label>}
            </div>}
            {tiles(group.assetIds)}
          </article>;
        })}
        {!!draft.pending.length && <article data-group-pending
          className="grid min-w-0 gap-3 rounded-2xl border border-dashed bg-card p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">待整理 · {draft.pending.length} 份</h3>
            {selectAll(draft.pending)}
          </div>
          <p className="text-sm text-muted-foreground">暂不加入事件。选中后可移入已有分组，或另建一组补充事件日期。</p>
          {tiles(draft.pending,true)}
        </article>}
      </fieldset>
    </div>
    <footer className="max-h-[46%] shrink-0 overflow-y-auto border-t bg-card px-3 pt-2 sm:px-6"
      style={{paddingBottom:"max(0.75rem,env(safe-area-inset-bottom))"}}>
      <div className="mx-auto grid max-w-6xl gap-2">
        {(error || stale) && <p data-group-error role="alert" className="break-words text-sm text-destructive">
          {stale ? "选片范围或拍摄时间已变化，请返回重新预览。" : error}
        </p>}
        {selection.size>0 ? <div className="flex flex-wrap items-center gap-2">
          <Button type="button" data-group-clear variant="ghost" onClick={()=>select(new Set())}><X size={15}/>已选 {selection.size}</Button>
          <select data-group-move aria-label="移动已选素材到分组" value="" disabled={disabled || !draft.groups.length}
            className={field+" flex-1 basis-32 sm:max-w-64"} onChange={e=>{if(e.target.value) move(selection,e.target.value);}}>
            <option value="">移入分组…</option>
            {draft.groups.map((g,i)=><option key={g.key} value={g.key}>{label(g,i)}</option>)}
          </select>
          <Button type="button" data-group-remove variant="secondary" disabled={disabled || !selectedInGroup}
            onClick={()=>move(selection,"pending")}>移到待整理</Button>
          <Button type="button" data-group-create disabled={disabled} onClick={()=>move(selection,"new")}>另建一组</Button>
        </div> : <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-sm" aria-live="polite">
            <p>新建 {newCount} · 关联 {draft.groups.length-newCount}</p>
            {newCount>0 && <label className="flex items-center gap-1 text-xs"><input type="checkbox" disabled={disabled} data-group-occurred checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>确认今天及之前的新事件已发生</label>}
            {!!draft.pending.length && <p className="text-xs text-muted-foreground">{draft.pending.length} 份待整理不加入</p>}
          </div>
          <Button type="button" className="h-11" data-group-confirm disabled={disabled || count===0} onClick={()=>void confirm()}>
            <Check size={16}/>{done ? "已确认" : busy ? "正在保存…" : "接受分组"}
          </Button>
        </div>}
      </div>
    </footer>
  </section>;
}
