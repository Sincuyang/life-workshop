import { useEffect, useState, type FormEvent } from "react";
import { Layers3, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { TimelineViewContentType } from "../types";
import { specialEventTypeMeta } from "../features/timeline/specialEvents";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

const contentTypeOptions: Array<{ value: TimelineViewContentType; label: string; hint: string }> = [
  { value: "normal", label: "普通事件", hint: "摄影、旅行、生活等普通内容卡片" },
  { value: "anniversary", label: "纪念日", hint: specialEventTypeMeta.anniversary.description },
  { value: "holiday", label: "假期", hint: specialEventTypeMeta.holiday.description },
  { value: "deadline", label: "DDL 截止事项", hint: specialEventTypeMeta.deadline.description },
  { value: "countdown", label: "倒计时事件", hint: specialEventTypeMeta.countdown.description },
  { value: "life", label: "人生大事件", hint: specialEventTypeMeta.life.description },
  { value:"place", label:"地点",hint:"想去与去过的地点" },
  { value:"bond", label:"情感卡片",hint:"聊天、约会、旅行与关系变化" },
  { value:"identity",label:"身份专属",hint:"课程、求职与项目记录" },
  { value:"activity",label:"日常活动",hint:"图形与活动记录" },
  { value: "memory", label: "重要瞬间", hint: specialEventTypeMeta.memory.description },
  { value: "milestone", label: "人生里程碑", hint: specialEventTypeMeta.milestone.description },
  { value: "important", label: "关键倒计时 / 重要日期", hint: "顶部关键倒计时与时间轴内同步卡片" },
];

const inputClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring";

export function TimelineViewsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { timelineViews, eventCategories, createTimelineView, updateTimelineView, deleteTimelineView } = useAppStore();
  const [selectedId, setSelectedId] = useState("new");
  const selected = timelineViews.find((view) => view.id === selectedId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contentTypes, setContentTypes] = useState<TimelineViewContentType[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (selected) {
      setName(selected.name);
      setDescription(selected.description);
      setContentTypes(selected.contentTypes);
      setCategoryIds(selected.categoryIds);
      setTags(selected.tags.join(", "));
    } else {
      setName(""); setDescription(""); setContentTypes([]); setCategoryIds([]); setTags("");
    }
    setError("");
  }, [open, selectedId, selected?.updatedAt]);

  function toggle<T>(values: T[], value: T) {
    return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("请填写时间线名称。");
    const payload = { name: name.trim(), description: description.trim(), contentTypes, categoryIds, tags: [...new Set(tags.split(/[,，、#\s]+/).map((tag) => tag.trim()).filter(Boolean))] };
    if (selected) await updateTimelineView(selected.id, payload);
    else {
      const created = await createTimelineView(payload);
      setSelectedId(created.id);
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="w-[min(920px,calc(100vw-28px))]">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Layers3 className="h-5 w-5 text-primary"/>多时间线视图</DialogTitle><DialogDescription>时间线只保存筛选规则；事件、特殊卡片和关键倒计时仍共享同一份本地数据，修改会同步到所有匹配的视图。</DialogDescription></DialogHeader>
      <div className="grid max-h-[68vh] min-h-[430px] grid-cols-[250px_minmax(0,1fr)] overflow-hidden">
        <aside className="scrollbar-thin overflow-auto border-r bg-muted/25 p-2.5"><Button data-add-timeline-view size="sm" variant="secondary" className="mb-2 w-full justify-start" onClick={() => setSelectedId("new")}><Plus className="h-3.5 w-3.5"/>新建时间线</Button><div className="space-y-1.5">{timelineViews.map((view) => <button key={view.id} data-timeline-view-item={view.id} type="button" onClick={() => setSelectedId(view.id)} className={`w-full rounded-lg border px-3 py-2 text-left ${selectedId === view.id ? "border-primary bg-accent" : "border-transparent bg-card hover:bg-secondary/70"}`}><strong className="flex items-center gap-2 text-[11px] font-medium">{view.name}{view.builtIn && <span className="rounded bg-secondary px-1 py-0.5 text-[8px] font-normal text-muted-foreground">系统</span>}</strong><span className="mt-0.5 block truncate text-[9px] text-muted-foreground">{view.description || "自定义专题时间线"}</span></button>)}</div></aside>
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="scrollbar-thin flex-1 overflow-auto space-y-4 p-5">
            <div className="flex items-center justify-between"><div><span className="text-[10px] text-muted-foreground">{selected?.builtIn ? "系统保留视图" : selected ? "编辑专题时间线" : "新建专题时间线"}</span><h3 className="mt-0.5 text-base font-semibold">{name || "未命名时间线"}</h3></div>{selected && !selected.builtIn && <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => { if (window.confirm(`删除时间线“${selected.name}”？事件数据不会被删除。`)) { void deleteTimelineView(selected.id); setSelectedId("view_all"); } }}><Trash2 className="h-3.5 w-3.5"/>删除视图</Button>}</div>
            {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
            {selected?.builtIn ? <div className="rounded-lg border bg-background p-4 text-xs leading-6 text-muted-foreground">全部时间线是系统保留的总入口，始终汇总当前工作空间中的全部内容。原有分类、内容类型、日期范围与重要事件类型筛选仍然可以继续叠加使用。要创建专题视图，请点击左侧“新建时间线”。</div> : <div className="space-y-4">
              <label className="grid gap-1.5 text-xs font-medium">时间线名称<input data-view-name value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：摄影时间线、考研时间线、旅行档案" className={inputClass}/></label>
              <label className="grid gap-1.5 text-xs font-medium">说明<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="说明这条时间线观察什么内容" className="min-h-16 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs outline-none"/></label>
              <fieldset><legend className="mb-2 text-xs font-medium">包含的内容类型 <span className="font-normal text-muted-foreground">（不选择表示全部）</span></legend><div className="grid grid-cols-2 gap-2">{contentTypeOptions.map((option) => <label key={option.value} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 ${contentTypes.includes(option.value) ? "border-primary bg-accent/60" : "bg-background"}`}><input data-view-content-type={option.value} type="checkbox" checked={contentTypes.includes(option.value)} onChange={() => setContentTypes((current) => toggle(current, option.value))}/><span><strong className="block text-[11px] font-medium">{option.label}</strong><span className="mt-0.5 block text-[9px] leading-4 text-muted-foreground">{option.hint}</span></span></label>)}</div></fieldset>
              <fieldset><legend className="mb-2 text-xs font-medium">限定事件分类 <span className="font-normal text-muted-foreground">（不选择表示不限）</span></legend><div className="flex flex-wrap gap-1.5">{eventCategories.map((category) => <label key={category.id} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] ${categoryIds.includes(category.id) ? "border-primary bg-accent" : "bg-background"}`}><input data-view-category={category.id} type="checkbox" checked={categoryIds.includes(category.id)} onChange={() => setCategoryIds((current) => toggle(current, category.id))}/>{category.name}</label>)}</div></fieldset>
              <label className="grid gap-1.5 text-xs font-medium">限定标签<input data-view-tags value={tags} onChange={(event) => setTags(event.target.value)} placeholder="摄影, 旅行（逗号分隔；留空表示不限）" className={inputClass}/><span className="text-[10px] font-normal text-muted-foreground">同时设置多种条件时，内容需要满足当前视图的类型、分类和标签规则。</span></label>
            </div>}
          </div>
          <DialogFooter><Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>关闭</Button>{!selected?.builtIn && <Button data-save-timeline-view type="submit">{selected ? "保存视图" : "创建时间线"}</Button>}</DialogFooter>
        </form>
      </div>
    </DialogContent>
  </Dialog>;
}
