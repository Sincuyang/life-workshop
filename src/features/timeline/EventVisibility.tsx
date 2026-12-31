import { useMemo, useState } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { eventPolicy } from "../../lib/eventPolicy";
import { useTodayKey } from "../../lib/useTodayKey";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";

const tabs = { all: "全部事件", pending: "过期待确认", hidden: "已隐藏", legacy: "旧记录" };
export type ManagerTab = keyof typeof tabs;
const states = { occurred: "已发生", notOccurred: "未发生", cancelled: "已取消", pending: "待确认" };
const archive = { memory: "回忆型", ordinary: "普通型", hidden: "隐藏型" };
const pageSize = 30;
const field = "h-10 min-w-0 rounded-xl border bg-background px-2 text-sm";

interface Props {
  aggregate?: boolean;
  events: TimelineEvent[];
  initial?: ManagerTab;
  close: () => void;
  edit: (event: TimelineEvent) => Promise<void>;
  line?: { name: string; remove: (event: TimelineEvent) => Promise<void> };
}

// A temporary list keeps unplaceable and offscreen records reachable without ever
// passing management results to the canvas, its camera, or a playback session.
export function EventVisibility({ events, initial = "all", close, edit, line, aggregate }: Props) {
  const today = useTodayKey();
  const { collections, activeCollectionId, activeWorkspaceId, setEventPolicy } = useAppStore();
  const [column, setColumn] = useState(aggregate ? "" : activeCollectionId);
  const [tab, setTab] = useState<ManagerTab>(initial);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selection, select] = useState<Set<string>>(new Set());
  const [decision, decide] = useState<keyof typeof states>("occurred");
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState("");
  const [undo, setUndo] = useState<() => Promise<void>>();
  const columns = useMemo(()=>collections.filter(c => c.workspaceId === activeWorkspaceId),[collections,activeWorkspaceId]);
  const canSelect = !line && columns.some(c => c.id === column);
  const rows = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const allowed = new Set(columns.map(c=>c.id));
    return events.flatMap(event => {
      if (!line && (!allowed.has(event.collectionId ?? "") ||
          (event.workspaceId && event.workspaceId !== activeWorkspaceId) ||
          (column && event.collectionId !== column))) return [];
      const policy = eventPolicy(event, today);
      if (tab === "pending" && !policy.review || tab === "hidden" && !policy.hidden ||
          tab === "legacy" && !policy.legacy) return [];
      if (keyword && ![event.title, event.description, event.date, ...event.tags]
        .join(" ").toLowerCase().includes(keyword)) return [];
      return [{ event, policy }];
    }).sort((a,b) => (b.event.date || "").localeCompare(a.event.date || "") || a.event.id.localeCompare(b.event.id));
  }, [events, line, column, columns, activeWorkspaceId, today, tab, query]);
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const index = Math.min(lastPage, page);
  const visible = rows.slice(index * pageSize, (index + 1) * pageSize);
  const selected = rows.filter(r => selection.has(r.event.id));
  const blocked = (decision === "occurred" || decision === "notOccurred") &&
    selected.some(r => r.policy.phase === "invalid" || r.policy.phase === "future");

  function reset() { setPage(0); select(new Set()); }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    notify("");
    try { await action(); }
    catch (error) { notify(error instanceof Error ? error.message : "操作失败，请重试"); }
    finally { setBusy(false); }
  }
  function apply() {
    if (blocked || !canSelect || !selected.length) return;
    const preview = selected.slice(0, 3).map(r => r.event.title || "未命名").join("、");
    const count = selected.length;
    if (!window.confirm("将「" + preview + (count > 3 ? "…" : "") + "」共 " + count +
      " 条记录标为“" + states[decision] + "”？\n原有归档策略与安排偏好保持不变。")) return;
    void run(async () => {
      const revert = await setEventPolicy(selected.map(r => r.event.id), { occurrenceStatus: decision });
      setUndo(() => revert);
      select(new Set());
      notify("已将 " + count + " 条记录标为“" + states[decision] + "”。");
    });
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent data-event-manager className="z-[90] flex max-h-[calc(100dvh-24px)] w-[min(680px,calc(100vw-20px))] flex-col overflow-y-auto">
      <DialogHeader className="shrink-0 px-4 pb-3 pr-14 pt-4">
        <DialogTitle>事件管理{line && " · " + line.name}</DialogTitle>
        <DialogDescription className="text-xs leading-5">
          {line ? "查看本线全部成员，包括未展示的事件。移除仅解除本线关联。" :
            "临时查看栏目全部记录，包含隐藏及未标注的旧记录。退出后沿用原有筛选与视野。"}
        </DialogDescription>
      </DialogHeader>
      <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-col">
        <div className="shrink-0 space-y-2 border-b p-3">
          <div className="flex gap-2">
            {!line && <select className={field + " max-w-[42%]"} aria-label="管理栏目" value={column}
              onChange={e => { setColumn(e.target.value); reset(); }}>
              <option value="">全部栏目</option>
              {columns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>}
            <input type="search" aria-label="搜索管理列表" className={field + " flex-1"} placeholder="标题、日期或标签"
              value={query} onChange={e => { setQuery(e.target.value); reset(); }}/>
          </div>
          <div className="flex gap-1 rounded-xl bg-secondary p-1">
            {(Object.keys(tabs) as ManagerTab[]).map(key => <button key={key} data-manager-tab={key}
              aria-pressed={key === tab} className="min-h-9 flex-1 rounded-lg px-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              onClick={() => { setTab(key); reset(); }}>{tabs[key]}</button>)}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{rows.length} 条{tab === "legacy" && " · 未标注，不会自动回忆"}</span>
            <button className="min-h-8 text-primary" onClick={() => { setTab("all"); setQuery(""); reset(); }}>清空筛选，查看全部</button>
          </div>
        </div>
        <div key={[tab, column, query, index].join("/")} className="min-h-28 flex-1 divide-y overflow-y-auto overscroll-contain px-3">
          {!rows.length && <p className="py-9 text-center text-sm text-muted-foreground">没有符合条件的事件</p>}
          {visible.map(({ event, policy }) => <div data-manager-row={event.id} key={event.id} className="flex items-center gap-1 py-2">
            <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2">
              {canSelect && <input type="checkbox" aria-label={"选择 " + event.title} className="size-5 shrink-0 accent-primary"
                checked={selection.has(event.id)} onChange={e => {
                  const next = new Set(selection);
                  if (e.target.checked) next.add(event.id); else next.delete(event.id);
                  select(next);
                }}/>}
              <span className="min-w-0 break-words text-sm">
                {event.title || "未命名事件"}
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {!line && !column && <strong>{columns.find(c=>c.id===event.collectionId)?.name} · </strong>}
                  {event.date || "日期缺失"} · {event.occurrenceStatus ? states[event.occurrenceStatus] : "旧记录 · 未标注"} · {archive[event.archivePolicy ?? "memory"]}
                  {policy.phase === "invalid" || policy.conflict ? " · 需修正" : policy.review ? " · 已过期" : null}
                </span>
              </span>
            </label>
            <div className="flex shrink-0 flex-col sm:flex-row">
              <Button variant="ghost" size="sm" data-manager-edit onClick={() => void run(() => edit(event))}>
                {line || column !== activeCollectionId ? "回原栏目编辑" : "编辑"}
              </Button>
              {line && <Button size="sm" variant="ghost" className="text-destructive" data-manager-remove
                onClick={() => {
                  if (window.confirm("仅从此线移除「" + event.title + "」？原事件与素材仍保留。"))
                    void run(async () => { await line.remove(event); notify("已从本线移除，原事件与素材仍保留。"); });
                }}>仅从此线移除</Button>}
            </div>
          </div>)}
        </div>
        <div className="shrink-0 space-y-2 border-t bg-card p-3 text-xs">
          {lastPage > 0 && <div className="flex items-center justify-center gap-2">
            <Button variant="ghost" size="sm" disabled={!index} onClick={() => setPage(index-1)}>上一页</Button>
            {index+1} / {lastPage+1}
            <Button variant="ghost" size="sm" disabled={index===lastPage} onClick={() => setPage(index+1)}>下一页</Button>
          </div>}
          {(notice || undo) && <div role="status" className="flex items-center gap-2">
            <span className="flex-1">{notice}</span>
            {undo && <Button data-manager-undo size="sm" variant="secondary" onClick={() => void run(async () => {
              await undo(); setUndo(undefined); select(new Set()); notify("已撤销上次标注。");
            })}><Undo2 size={14}/>撤销上次</Button>}
          </div>}
          {canSelect && selected.length > 0 && <>
            {blocked && <p className="text-destructive">所选事件含未来或无效日期，请调整选择或状态。</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button className="mr-auto min-h-9 text-primary" onClick={() => select(new Set())}>取消选择 ({selected.length})</button>
              <select value={decision} className={field} aria-label="批量标注实际状态"
                onChange={e => decide(e.target.value as keyof typeof states)}>
                {Object.entries(states).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <Button data-manager-apply disabled={blocked} onClick={apply}>确认标注</Button>
            </div>
          </>}
          <Button variant="secondary" className="w-full" onClick={close}>退出管理</Button>
        </div>
      </fieldset>
    </DialogContent>
  </Dialog>;
}
