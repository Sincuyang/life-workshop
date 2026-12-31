import { useShallow } from "zustand/react/shallow";
import { useEffect, useState, type FormEvent } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { ImportantEventInput, ImportantEventKind, ImportantEventPriority } from "../types";
import { countdownFor, importantKindLabels, importantPriorityLabels, localDateKey } from "../importantEvents";
import { Button } from "./ui/button";
import { ImportantAssistant } from "./ImportantAssistant";
import { ReminderField, useReminderDraft } from "../features/reminders/ReminderField";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

const inputClass = "h-10 min-w-0 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

const emptyInput: ImportantEventInput = {
  title: "",
  description: "",
  kind: "custom",
  priority: "P1",
  startDate: localDateKey(),
  endDate: undefined,
};

export function ImportantEventsDialog({
  open,
  onOpenChange,
  initialEventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEventId?: string | null;
}) {
  const [
    importantEvents, createImportantEvent, updateImportantEvent, deleteImportantEvent,
  ] = useAppStore(useShallow(s => [
    s.importantEvents, s.createImportantEvent, s.updateImportantEvent, s.deleteImportantEvent,
  ] as const));
  const [selectedId, setSelectedId] = useState<string>("new");
  const [form, setForm] = useState<ImportantEventInput>(emptyInput);
  const [baseline, setBaseline] = useState(emptyInput);
  const reminder = useReminderDraft("important");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const sorted = [...importantEvents].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.priority.localeCompare(b.priority));
  const selected = importantEvents.find((event) => event.id === selectedId);
  const today = localDateKey();

  useEffect(() => {
    if (!open) return;
    const target = initialEventId === "new" ? "new" : initialEventId && importantEvents.some((event) => event.id === initialEventId) ? initialEventId : sorted[0]?.id ?? "new";
    setSelectedId(target);
    setError("");
  }, [open, initialEventId]);

  useEffect(() => {
    if (!open) return;
    const input = selected
      ? { title: selected.title, description: selected.description, kind: selected.kind, priority: selected.priority, startDate: selected.startDate, endDate: selected.endDate }
      : { ...emptyInput, startDate: localDateKey() };
    setForm(input);
    setBaseline(input);
    reminder.reset(selected);
    setError("");
  }, [open, selectedId, selected?.updatedAt]);

  function canLeave() {
    const dirty = reminder.dirty || (Object.keys(form) as (keyof ImportantEventInput)[]).some(key => form[key] !== baseline[key]);
    return !saving && (!dirty || window.confirm("有尚未保存的修改，确定放弃吗？"));
  }

  function choose(id: string) {
    if (id !== selectedId && canLeave()) setSelectedId(id);
  }

  function changeOpen(next: boolean) {
    if (next || canLeave()) onOpenChange(next);
  }

  function patch(patchValue: Partial<ImportantEventInput>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!form.title.trim()) return setError("请填写重要事件标题。");
    if (!form.startDate) return setError("请选择开始日期。");
    if (form.endDate && form.endDate < form.startDate) return setError("结束日期不能早于开始日期。");
    setSaving(true);
    try {
      if (selected) {
        await updateImportantEvent(selected.id, { ...form, title: form.title.trim(), description: form.description.trim(), endDate: form.endDate || undefined });
        reminder.commit(selected);
      } else {
        const created = await createImportantEvent({ ...form, title: form.title.trim(), description: form.description.trim(), endDate: form.endDate || undefined });
        reminder.commit(created);
        setSelectedId(created.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogContent className="flex h-[min(700px,calc(100dvh-16px))] max-h-[calc(100dvh-16px)] w-[min(900px,calc(100vw-16px))] flex-col">
      <DialogHeader className="shrink-0 py-4 pl-4">
        <div className="flex items-center gap-3">
          <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-primary" />重要事件</DialogTitle>
          <ImportantAssistant/>
        </div>
        <DialogDescription className="hidden md:block [@media(max-height:520px)]:!hidden">单独保存假期、考试、截止日期和纪念日。倒计时根据本机日期实时计算，重要卡片会悬浮在时间线上方。</DialogDescription>
      </DialogHeader>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[250px_minmax(0,1fr)] md:grid-rows-1">
        <div className="flex items-center gap-2 border-b bg-muted/25 px-3 py-2 md:hidden">
          <select data-important-picker aria-label="切换重要事件" className={inputClass} value={selectedId} disabled={saving} onChange={event => choose(event.target.value)}>
            <option value="new">新建重要事件</option>
            {sorted.map(event => <option key={event.id} value={event.id}>{event.title} · {event.startDate}</option>)}
          </select>
          <Button data-important-new variant="secondary" disabled={saving || !selected} onClick={() => choose("new")}><Plus className="h-4 w-4" />新建</Button>
        </div>
        <aside className="hidden md:block scrollbar-thin overflow-auto border-r bg-muted/25 p-2.5">
          <Button data-add-important-event size="sm" variant="secondary" className="mb-2 w-full justify-start" disabled={saving} onClick={() => choose("new")}><Plus className="h-3.5 w-3.5" />新建重要事件</Button>
          <div className="space-y-1.5">{sorted.map((event) => {
            const countdown = countdownFor(event, today);
            const priority = importantPriorityLabels[event.priority];
            return <button key={event.id} data-important-list-item={event.id} type="button" disabled={saving} onClick={() => choose(event.id)} className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${selectedId === event.id ? "border-primary bg-accent" : "border-transparent bg-card hover:bg-secondary/70"}`}>
              <div className="flex items-center gap-2"><strong className="min-w-0 flex-1 truncate text-[11px] font-medium">{event.title}</strong><span className="text-[8px] font-semibold" style={{ color: priority.color }}>{event.priority}</span></div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-muted-foreground"><span>{importantKindLabels[event.kind]} · {event.startDate}</span><span>{countdown.phase === "ongoing" ? "进行中" : `${countdown.state} ${countdown.number} 天`}</span></div>
            </button>;
          })}
          {!sorted.length && <div className="rounded-lg border border-dashed p-4 text-center text-[11px] leading-5 text-muted-foreground">还没有保存重要事件。新建考试、假期或截止日期后会显示在时间线上。</div>}
          </div>
        </aside>
        <form onSubmit={submit} className="flex min-h-0 min-w-0 flex-col">
          <fieldset disabled={saving} className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-auto px-3 py-3 md:px-5">
            <div className="mb-2 flex items-center justify-between"><div className="min-w-0"><span className="text-[10px] font-medium text-muted-foreground">{selected ? "编辑重要事件" : "新建重要事件"}</span><h3 className="mt-0.5 hidden truncate text-base md:block font-semibold">{form.title || "未命名重要事件"}</h3></div>{selected && <Button data-delete-important-event type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => { if (window.confirm(`删除“${selected.title}”？`)) { void deleteImportantEvent(selected.id); setSelectedId("new"); } }}><Trash2 className="h-3.5 w-3.5" />删除</Button>}</div>
            {error && <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>}
            <div className="grid gap-3">
              <label className="grid min-w-0 gap-1.5 text-xs font-medium">标题<input data-important-title value={form.title} onChange={(event) => patch({ title: event.target.value })} placeholder="例如：2027 考研初试、寒假、项目截止" className={inputClass} /></label>
              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">类型<select data-important-kind value={form.kind} onChange={(event) => patch({ kind: event.target.value as ImportantEventKind })} className={inputClass}>{(Object.entries(importantKindLabels) as Array<[ImportantEventKind, string]>).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">重要性<select data-important-priority value={form.priority} onChange={(event) => patch({ priority: event.target.value as ImportantEventPriority })} className={inputClass}>{(Object.entries(importantPriorityLabels) as Array<[ImportantEventPriority, { label: string; hint: string }]>).map(([value, meta]) => <option key={value} value={value}>{meta.label} · {meta.hint}</option>)}</select></label>
              </div>
              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">开始日期<input data-important-start type="date" min="2000-01-01" max="2100-12-31" value={form.startDate} onChange={(event) => patch({ startDate: event.target.value })} className={inputClass} /></label>
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">结束日期（可选）<input data-important-end type="date" min={form.startDate || "2000-01-01"} max="2100-12-31" value={form.endDate ?? ""} onChange={(event) => patch({ endDate: event.target.value || undefined })} className={inputClass} /></label>
              </div>
              <ReminderField reminder={reminder} day={form.startDate}/>
              <label className="grid min-w-0 gap-1.5 text-xs font-medium">说明<textarea value={form.description} onChange={(event) => patch({ description: event.target.value })} placeholder="记录提醒、准备事项或补充说明" className="min-h-24 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs leading-5 outline-none focus:ring-2 focus:ring-ring" /></label>
              {form.startDate && <div className="rounded-lg border bg-muted/35 px-3 py-2.5 text-xs"><span className="text-muted-foreground">实时显示效果：</span>{(() => { const value = countdownFor({ startDate: form.startDate, endDate: form.endDate }, today); return <strong className="ml-1 font-medium">{value.state} {value.number} {value.unit}</strong>; })()}</div>}
            </div>
          </fieldset>
          <DialogFooter className="shrink-0 px-3 py-3"><Button type="button" variant="secondary" disabled={saving} onClick={() => changeOpen(false)}>关闭</Button><Button data-save-important className="min-w-24" type="submit" disabled={saving}>{saving ? "正在保存…" : selected ? "保存修改" : "添加重要事件"}</Button></DialogFooter>
        </form>
      </div>
    </DialogContent>
  </Dialog>;
}
