import { useMemo, useState } from "react";
import { DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { eventPolicy } from "../../lib/eventPolicy";
import type { CollectionRecord, ImportantEventRecord, TimelineEvent } from "../../types";
import { datePosition } from "./memoryProjection";

export type EventRange = { ids: Set<string>; future: boolean; scope: string; space: string };
const statuses = { occurred: "已发生", pending: "待确认", notOccurred: "未发生", cancelled: "已取消" };

export function eventStatus(event: TimelineEvent, today: string) {
  const state = event.occurrenceStatus ? statuses[event.occurrenceStatus] : "未设置";
  return event.date > today ? "未来计划 · " + state : state;
}

// Explicit opt-in only. The normal memory feed and album sessions stay strict.
export function canChooseEvent(event: TimelineEvent, today: string) {
  const policy = eventPolicy(event, today);
  return !policy.hidden && policy.phase !== "invalid" && datePosition(event.date) !== null;
}

export function EventRangePicker({ events, important, collections, space, today, current, apply }: {
  events: TimelineEvent[]; important: ImportantEventRecord[]; collections: CollectionRecord[];
  space: string; today: string; current?: EventRange; apply: (value?: EventRange) => void;
}) {
  const [scope, setScope] = useState(current?.scope ?? "space");
  const [future, setFuture] = useState(current?.future ?? false);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set(current?.ids));
  const [limit, setLimit] = useState(60);
  const items = useMemo(() => {
    const columns = new Map(collections.map(c => [c.id,c]));
    const rows = events.flatMap(e => {
      const column = columns.get(e.collectionId ?? "");
      if (scope === "space" && (column?.workspaceId ?? e.workspaceId) !== space) return [];
      if (scope !== "all" && scope !== "space" && e.collectionId !== scope) return [];
      return [{ key:"event:"+e.id, title:e.title || "未命名记录", date:e.date, status:eventStatus(e,today),
        category:e.category || "未分类", column:column?.name ?? "未分栏", archive:e.archivePolicy ?? "" }];
    });
    if (scope === "space" || scope === "all") for (const e of important) {
      if (datePosition(e.startDate) === null) continue;
      rows.push({key:"important:"+e.id, title:e.title, date:e.startDate, status:e.startDate>today?"未来计划":"重要事项",
        category:"重要事项",column:"全局",archive:""});
    }
    return rows.filter(e=>future || e.date<=today).sort((a,b)=>b.date.localeCompare(a.date));
  }, [events, important, collections, today, scope, space, future]);
  const visible = items.filter(e =>
    (!category || e.category===category) &&
    (!status || (status==="future" ? e.date>today : status==="ordinary" ? e.archive==="ordinary" :
      status==="memory" ? e.archive==="memory" : e.status.includes(status))) &&
    (e.date+" "+e.title+" "+e.column).toLowerCase().includes(query.trim().toLowerCase()));
  const checked = items.filter(e=>selected.has(e.key));
  function play(rows: typeof items) {
    apply({ ids:new Set(rows.map(e=>e.key)), future, scope, space });
  }
  return <div className="flex max-h-[74dvh] flex-col gap-3 text-sm" data-event-range>
    <DialogTitle>事件范围</DialogTitle>
    <DialogDescription>不必逐条设为回忆。包含普通、未设置、待确认、未发生及已取消记录，隐藏记录始终排除。仅更改本次播放。</DialogDescription>
    <div className="grid grid-cols-2 gap-2">
      <select className="col-span-2" aria-label="事件来源" value={scope} onChange={e=>{setScope(e.target.value);setSelected(new Set());setCategory("");}}>
        <option value="space">当前工作空间全部栏目＋全局事项</option>
        <option value="all">所有工作空间＋全局事项</option>
        {collections.filter(c=>c.workspaceId===space).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
      </select>
      <select aria-label="事件分类" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">全部分类</option>
        {[...new Set(items.map(e=>e.category))].map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="事件状态" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">全部状态</option>
        <option value="ordinary">普通型</option><option value="memory">回忆型</option>
        {[...Object.values(statuses),"未设置","重要事项"].map(s=><option key={s}>{s}</option>)}
        {future && <option value="future">仅未来计划</option>}
      </select>
      <input type="search" className="col-span-2" placeholder="搜索标题、日期或栏目" value={query} aria-label="搜索事件" onChange={e=>setQuery(e.target.value)}/>
    </div>
    <label className="flex items-center gap-2"><input type="checkbox" data-range-future checked={future}
      onChange={e=>{setFuture(e.target.checked);setCategory("");if(status==="future")setStatus("");}}/>包括未来计划</label>
    <div className="flex items-center justify-between gap-2">
      <button className="min-h-9 text-primary" onClick={()=>setSelected(new Set([...selected,...visible.map(e=>e.key)]))}>全选结果（{visible.length}）</button>
      <button className="min-h-9" onClick={()=>setSelected(new Set())}>清空已选</button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto border-y" style={{minHeight:"min(18dvh, 96px)"}}>
      {visible.slice(0,limit).map(e=><label key={e.key} className="flex min-h-14 items-center gap-3 border-b py-2">
        <input type="checkbox" data-range-item={e.key} checked={selected.has(e.key)} onChange={ev=>{
          const next = new Set(selected);
          if (ev.target.checked) next.add(e.key); else next.delete(e.key);
          setSelected(next);
        }}/>
        <span className="min-w-0"><strong className="block truncate">{e.title}</strong>
          <small className="text-muted-foreground">{e.date} · {e.status} · {e.column} · {e.category}</small></span>
      </label>)}
      {!visible.length && <p className="py-3 text-muted-foreground">没有符合条件的事件，请调整范围。</p>}
      {visible.length>limit && <button className="min-h-11 w-full" onClick={()=>setLimit(limit+60)}>显示更多</button>}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button className="flex-1" data-play-range disabled={!visible.length} onClick={()=>play(visible)}>
        {status || category || query.trim() ? "播放筛选结果" : "播放全部"} · {visible.length}
      </Button>
      <Button variant="secondary" data-play-checked disabled={!checked.length} onClick={()=>play(checked)}>播放已选 · {checked.length}</Button>
    </div>
    <button className="text-muted-foreground" onClick={()=>apply()}>恢复默认回忆范围</button>
  </div>;
}
