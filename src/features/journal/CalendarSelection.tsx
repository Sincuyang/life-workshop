import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListChecks, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { reviewLibraryRemoval } from "../../lib/memory/photoRemoval";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";
import "./calendarSelection.css";

type Selection = Map<string, TimelineEvent>;
type Days = Map<string, TimelineEvent[]>;

// Keep a snapshot of the records themselves. A new entry on a selected day
// must never join a pending deletion, even if the calendar is refreshed.
function unchanged(a: TimelineEvent, b: TimelineEvent) {
  return a.id === b.id && a.date === b.date && a.updatedAt === b.updatedAt &&
    a.title === b.title && a.description === b.description && a.collectionId === b.collectionId;
}

export function useCalendarSelection(days: Days, images: Map<string,string[]>, notify: (message:string)=>void) {
  const [selected,setSelected] = useState<Selection>();
  const [review,setReview] = useState<string[]>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const submitting = useRef(false);
  const reviewPanel = useRef<HTMLDivElement>(null);
  const active = selected !== undefined;
  const cancel = useCallback(()=>{
    if (submitting.current) return;
    setSelected(undefined);
    setReview(undefined);
    setError("");
  },[]);

  useEffect(()=>{
    if (!active) return;
    function escape(event: KeyboardEvent) {
      if (event.key!=="Escape" || event.defaultPrevented ||
        document.querySelector('[role="dialog"][data-state="open"], [data-mobile-close]')) return;
      event.preventDefault();
      cancel();
    }
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[active,cancel]);

  const toggle = useCallback((rows:TimelineEvent[])=>{
    if (submitting.current || !rows.length) return;
    setError("");
    setSelected(previous=>{
      if (!previous) return previous;
      const next = new Map(previous);
      const remove = rows.every(row=>next.has(row.id));
      for(const row of rows) {
        if (remove) next.delete(row.id);
        else next.set(row.id,row);
      }
      return next;
    });
  },[]);
  const batch = useMemo(()=>selected && {selected,toggle},[selected,toggle]);
  const dates = useMemo(()=>selected ? [...new Set(Array.from(selected.values(),row=>row.date))].sort().reverse() : [],[selected]);
  const live = useMemo(()=>{
    if (!active) return;
    const map = new Map<string,TimelineEvent>();
    for (const group of days.values()) for (const event of group) map.set(event.id,event);
    return map;
  },[days,active]);
  useEffect(()=>{
    if (!live || !selected || busy) return;
    for (const row of selected.values()) {
      const current = live.get(row.id);
      if (!current || !unchanged(row,current)) {
        cancel();
        notify("所选记录已变化，请重新选择。");
        return;
      }
    }
  },[live,selected,busy,notify,cancel]);

  async function apply() {
    if (!selected?.size || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const {activeWorkspaceId, activeCollectionId, deleteLibrarySelection} = useAppStore.getState();
      // Only event keys are valid here. Never forward covers, linked assets or Studio previews.
      const keys = Array.from(selected.keys(),id=>"event:"+id);
      const plan = await reviewLibraryRemoval(keys,activeWorkspaceId,activeCollectionId);
      // The user may have left this page while the local database was busy.
      if (!reviewPanel.current?.isConnected || document.hidden) return;
      if (plan.events.length!==selected.size || plan.events.some(row=>{
        const prior=selected.get(row.id);
        return !prior || !unchanged(prior,row);
      })) throw Error("所选记录已变化，未删除。请刷新后重新选择。");
      if (!window.confirm("永久删除所选 "+dates.length+" 天的 "+selected.size+" 条记录？\n将从所有时间线删除这些记录及正文。资料库照片和附件原件保留。此操作无法撤销。")) return;
      await deleteLibrarySelection(plan,[]);
      setReview(undefined);
      setSelected(undefined);
      notify("已删除 "+selected.size+" 条记录，资料库原件已保留。");
    } catch (err) {
      setError(err instanceof Error && err.name==="Error" ? err.message : "无法确认删除结果，请刷新后核对。");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const entry = <Button type="button" data-calendar-multi variant="secondary" className="h-11 gap-1.5 px-3"
    onClick={()=>{notify("");setSelected(new Map())}}><ListChecks size={17}/>多选</Button>;
  if (!selected) return {entry};
  const header = <>
    <div className="min-w-0"><strong className="text-sm">选择记录</strong>
      <p className="text-xs text-muted-foreground">点日期选整天，核对时可逐条调整</p></div>
    <Button data-calendar-cancel variant="secondary" className="h-11" onClick={cancel}>取消</Button>
  </>;
  const actions = <>
    <span role="status" className="text-sm font-medium">已选 {dates.length} 天 · {selected.size} 条</span>
    <Button data-calendar-review className="h-11" disabled={!selected.size} onClick={()=>{setError("");setReview(dates)}}>
      <ListChecks size={17}/>批量删除
    </Button>
    <Dialog open={!!review} onOpenChange={open=>{if(!open && !submitting.current)setReview(undefined)}}>
      <DialogContent ref={reviewPanel} data-calendar-selection className="journal-delete-list">
        <DialogTitle className="pr-9 text-lg">核对记录</DialogTitle>
        <DialogDescription className="text-sm">仅删除勾选的记录。所有时间线中的对应内容及重复提醒会一起移除，资料库照片和附件保留。</DialogDescription>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {review?.map(date=><section key={date}>
            <h3 className="sticky top-0 bg-muted px-2 py-1.5 text-xs font-medium">{date}</h3>
            {days.get(date)?.map(row=>{
              const cover=images.get(row.id)?.[0];
              return <label key={row.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b px-2 py-2">
                <input type="checkbox" data-calendar-item={row.id} className="size-5 shrink-0 accent-primary"
                  checked={selected.has(row.id)} disabled={busy} onChange={()=>toggle([row])}/>
                {cover && <img loading="lazy" className="size-11 shrink-0 rounded-lg object-cover" src={cover} alt=""/>}
                <span className="min-w-0 break-words text-sm">
                  <span className="line-clamp-2 font-medium">{row.title||"未命名记录"}</span>
                  {row.description && <span className="line-clamp-1 text-xs text-muted-foreground">{row.description}</span>}
                </span>
              </label>;
            })}
          </section>)}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button data-calendar-close className="h-11" variant="secondary" disabled={busy} onClick={()=>setReview(undefined)}>返回多选</Button>
          <Button data-calendar-apply className="h-11" variant="destructive" disabled={busy||!selected.size} onClick={apply}>
            <Trash2 size={16}/>{busy?"处理中…":"删除 "+selected.size+" 条"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
  return {batch,header,actions};
}
