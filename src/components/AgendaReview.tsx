import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Plus, Undo2 } from "lucide-react";
import type { Plan } from "../lib/home";
import { useAppStore } from "../store";
import type { TimelineEvent } from "../types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { policyNames } from "./EventPolicyFields";
import { AgendaSwipe } from "./AgendaSwipe";

export type AgendaTab = "plans" | "review";
interface Props {
  tab: AgendaTab | null;
  onChange: (tab: AgendaTab | null) => void;
  today: string;
  name?: string;
  plans: Plan[];
  overdue: TimelineEvent[];
  renderPlan: (plan: Plan) => ReactNode;
  onEdit: (id: string) => void;
  onCreate: () => void;
}

const decisions = ["occurred", "notOccurred", "cancelled"] as const;
type Decision = typeof decisions[number];
type Feedback = { text: string; undo?: () => Promise<void> };

export function AgendaReview({ tab, onChange, today, name, plans, overdue, renderPlan, onEdit, onCreate }: Props) {
  const navigate = useNavigate();
  const setPolicy = useAppStore(state => state.setEventPolicy);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Feedback>();
  if (!tab) return null;

  const selected = overdue.filter(event => selection.has(event.id));
  const review = tab === "review";
  const later = plans.findIndex(plan => plan.startDate > today);
  const split = later < 0 ? plans.length : later;
  function change(next: AgendaTab | null) {
    if (busy) return;
    setSelection(new Set());
    setError("");
    onChange(next);
  }

  async function decide(items: TimelineEvent[], status: Decision, batch = false) {
    if (busy || !items.length) return;
    const count = items.length;
    const ordinary = items.filter(item => item.archivePolicy === "ordinary").length;
    const retained = status === "occurred" && ordinary ? `其中 ${ordinary} 项为普通型，仅保留记录。` : "";
    const label = policyNames.status[status];
    if (batch && !window.confirm(`将所选 ${count} 项标为「${label}」？${retained}不会修改归档策略、日期和素材。`)) return;
    setBusy(true);
    setError("");
    try {
      const undo = await setPolicy(items.map(item => item.id), { occurrenceStatus: status });
      setFeedback({ text: `${count} 项已标为「${label}」。${retained}`, undo });
      setSelection(new Set());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "确认失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (busy || !feedback?.undo) return;
    setBusy(true);
    setError("");
    try {
      await feedback.undo();
      setFeedback({ text: "已撤销上次确认。" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法撤销，请核对最新记录。");
    } finally {
      setBusy(false);
    }
  }

  function actions(items: TimelineEvent[], batch = false) {
    return <div className="flex gap-1.5" data-review-batch={batch || undefined}>
      {decisions.map(status => <button key={status} disabled={busy} data-review-status={status}
        className={`flex min-h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 text-sm font-medium disabled:opacity-50 ${status === "occurred" ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent"}`}
        onClick={() => void decide(items, status, batch)}>
        {status === "occurred" && <Check size={15}/>}{policyNames.status[status]}
      </button>)}
    </div>;
  }

  function section(title: string, items: Plan[]) {
    return items.length > 0 && <section className="mb-4">
      <h3 className="text-sm font-semibold text-primary">{title} · {items.length}</h3>
      <div className="home-plan-list divide-y">{items.map(renderPlan)}</div>
    </section>;
  }

  return <Dialog open onOpenChange={open => { if (!open) change(null); }}>
    <DialogContent data-agenda-dialog className="home-surface flex max-h-[90dvh] flex-col max-md:bottom-0 max-md:top-auto max-md:max-h-[94dvh] max-md:w-full max-md:translate-y-0 max-md:rounded-b-none"
      onCloseAutoFocus={e => {
        const source = document.querySelector<HTMLButtonElement>(review ? "[data-agenda-review]" : "[data-agenda-open]");
        if (source && !document.querySelector("[data-event-entry]")) { e.preventDefault(); source.focus({preventScroll:true}); }
      }}>
      <header className="shrink-0 border-b px-4 pb-3 pt-4 sm:px-6">
        <DialogTitle>近期安排</DialogTitle>
        <DialogDescription className="truncate">{name} · {review ? "按到期时间排列，确认后才会进入回忆" : "当前时间线和全局重要事项"}</DialogDescription>
        <div className="mt-3 grid grid-cols-2 rounded-xl bg-muted p-1">
          {(["plans","review"] as const).map(key => <button key={key} aria-pressed={tab === key}
            disabled={busy} onClick={() => change(key)} className="min-h-11 rounded-lg text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
            {key === "review" ? `过期待确认 · ${overdue.length}` : `全部安排 · ${plans.length}`}
          </button>)}
        </div>
      </header>
      <div key={tab} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
        {!review && <>
          {section("今天与进行中", plans.slice(0, split))}
          {section("将来", plans.slice(split))}
          {!plans.length && <p className="py-6 text-center text-sm text-muted-foreground">还没有待执行的安排</p>}
        </>}
        {review && (overdue.length ? <>
          <div className="flex items-center justify-between text-sm">
            <span>{selected.length ? `已选 ${selected.length} 项` : "逐项确认或勾选多项"}</span>
            <button className="min-h-11 px-2 text-primary" disabled={busy}
              onClick={() => setSelection(new Set(selected.length === overdue.length ? [] : overdue.map(row => row.id)))}>
              {selected.length === overdue.length ? "取消全选" : "全选"}
            </button>
          </div>
          <ul className="divide-y">
            {overdue.map(event => <li key={event.id} data-review-row={event.id} className="py-3">
              <AgendaSwipe event={event} disabled={busy || selected.length > 0} onBusyChange={setBusy}>
              <div className="agenda-review-head mb-2 flex items-center gap-1">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={selection.has(event.id)} disabled={busy}
                    className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" onChange={({target}) => {
                      const next = new Set(selection);
                      if (target.checked) next.add(event.id); else next.delete(event.id);
                      setSelection(next);
                    }}/>
                  <span className="min-w-0">
                    <strong className="block truncate text-sm font-medium">{event.title}</strong>
                    <span className="text-xs text-muted-foreground">
                      {event.date}{event.eventType === "holiday" && event.specialConfig?.endDate && ` 至 ${event.specialConfig.endDate}`} · {policyNames.archive[event.archivePolicy ?? "memory"]}
                    </span>
                  </span>
                </label>
                <button className="min-h-11 px-2 text-sm text-primary" disabled={busy} onClick={() => { change(null); onEdit(event.id); }}>改期 / 编辑</button>
              </div>
              {!selected.length && actions([event])}
              </AgendaSwipe>
            </li>)}
          </ul>
        </> : <p className="py-6 text-center text-sm text-muted-foreground">没有需要在此确认的过期安排</p>)}
      </div>
      <footer className="shrink-0 border-t px-4 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        {error && <p role="alert" className="py-2 text-sm text-destructive">{error}</p>}
        {feedback && <div role="status" className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-accent px-3 text-sm text-accent-foreground">
          <span>{feedback.text}</span>
          {feedback.undo && <button data-review-undo className="flex min-h-11 shrink-0 items-center gap-1 font-medium" disabled={busy} onClick={() => void undo()}><Undo2 size={16}/>撤销</button>}
        </div>}
        {review && selected.length > 0 && <div className="my-2">
          <p className="mb-2 text-sm font-medium">批量确认 {selected.length} 项</p>
          {actions(selected, true)}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-primary">
          <button className="min-h-11" disabled={busy} onClick={() => { change(null); navigate("/timeline?manage=" + (review ? "pending" : "all")); }}>
            {review ? "管理全部待确认" : "查看全部事件"}
          </button>
          {review ? <button disabled={busy} className="min-h-11" onClick={() => change(null)}>稍后处理</button> :
            <button className="flex min-h-11 items-center gap-1" onClick={() => { change(null); onCreate(); }}><Plus size={16}/>新建安排</button>}
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}
