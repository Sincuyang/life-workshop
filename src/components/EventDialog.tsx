import { useShallow } from "zustand/react/shallow";
import { DeleteRecordButton } from "./RecordRemoval";
import {usePeople} from "./BondBook";
import {BondFields} from "../features/timeline/BondCard";
import {IdentityFields} from "../features/timeline/IdentityCard";
import { MapPin, SmilePlus } from "lucide-react";
import { lifeTypes, type LifeKind } from "../lib/life";
import { Flag, Star } from "lucide-react";
import { localDateValue } from "../lib/localDate";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { AlarmClock, Award, FileText, Heart, ImagePlus, Sun, Timer, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import { eventPolicy, newEventPolicy, policyKeys, type EventPolicyFields as Policy } from "../lib/eventPolicy";
import { reschedule } from "../lib/eventDecisions";
import { readShelf } from "../lib/memory/albumRepository";
import { active } from "../lib/memory/schema";
import { EventPolicyFields } from "./EventPolicyFields";
import { ReminderField, useReminderDraft } from "../features/reminders/ReminderField";
import { eventClock } from "../features/reminders/plan";
import type { EventCategory, EventContentType, EventMediaMode, EventMood, SpecialEventConfig, TimelineEventType } from "../types";
import { countdownThemeLabels, holidayTypeLabels, specialEventTypeMeta } from "../features/timeline/specialEvents";
import { Button } from "./ui/button";
import { EventMoodPicker } from "./EventMoodPicker";
import { EventFocusPicker } from "./EventFocusPicker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

const categories: EventCategory[] = ["成长", "生活", "项目", "旅行", "关系", "未分类"];

function parseTags(value: string) {
  return [...new Set(value.split(/[,，、#\s]+/).map((tag) => tag.trim()).filter(Boolean))].slice(0, 8);
}

function smallScreen() {
  return window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;
}

function PendingFile({ file, remove }: { file: File; remove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file.type.startsWith("image/")) { setUrl(""); return; }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  return <div className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary">
    {url ? <img src={url} alt={file.name} className="h-full w-full object-cover"/> : <span className="w-20 truncate text-xs">{file.name}</span>}
    <button type="button" onClick={remove} aria-label={"移除 " + file.name} className="absolute right-0 top-0 grid h-9 w-9 place-items-center rounded-bl-xl bg-black/60 text-white"><Trash2 size={16}/></button>
  </div>;
}

export function EventDialog() {
  const [
    editorOpen, draftPhotos, draftDate, draftType, draftPosition, draftPerson, editingEventId,
    events, assets, assetRefs, assetUrls, eventCategories, eventTemplates, templateVersions,
    templateNodes, closeEditor, createEvent, editEvent, addAssets, removePhoto, setCover,
  ] = useAppStore(useShallow(s => [
    s.editorOpen, s.draftPhotos, s.draftDate, s.draftType, s.draftPosition, s.draftPerson,
    s.editingEventId, s.events, s.assets, s.assetRefs, s.assetUrls, s.eventCategories,
    s.eventTemplates, s.templateVersions, s.templateNodes, s.closeEditor, s.createEvent,
    s.editEvent, s.addAssets, s.removePhoto, s.setCover,
  ] as const));
  const editing = events.find((event) => event.id === editingEventId);
  const eventAssets = editing ? [...new Set(assetRefs.filter((ref) => ref.eventId === editing.id && (!ref.targetType || ref.targetType === "event")).map((ref) => ref.assetId))].map((assetId) => assets.find((asset) => asset.id === assetId)).filter((asset): asset is NonNullable<typeof asset> => Boolean(asset)) : [];
  const visualAssets = eventAssets.filter((asset) => asset.kind === "image" || asset.kind === "video");
  const videoAssets = visualAssets.filter((asset) => asset.kind === "video");
  const attachments = eventAssets.filter((asset) => asset.kind !== "image" && asset.kind !== "video");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => localDateValue());
  const [category, setCategory] = useState<EventCategory>("未分类");
  const [tags, setTags] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [templateVersionId, setTemplateVersionId] = useState("");
  const [templateRootIds, setTemplateRootIds] = useState<string[]>([]);
  const [contentType, setContentType] = useState<EventContentType>("mixed");
  const [eventType, setEventType] = useState<TimelineEventType>("normal");
  const [specialConfig, setSpecialConfig] = useState<SpecialEventConfig>({});
  const [policyPatch, setPolicyPatch] = useState<Policy>({});
  const reminder = useReminderDraft("event");
  const basis = useRef(editing);
  const [mood, setMood] = useState<EventMood | undefined>();
  const [focusScore, setFocusScore] = useState<number | undefined>();
  const [mediaMode, setMediaMode] = useState<EventMediaMode>("video");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const {people}=usePeople();
  const [personId,setPersonId]=useState("");
  const [mobileQuick, setMobileQuick] = useState(false);
  const [quickAvailable, setQuickAvailable] = useState(false);

  useEffect(() => {
    if (!editorOpen) { setFiles([]); return; }
    basis.current = editing;
    reminder.reset(editing);
    setPolicyPatch(editingEventId ? {} : newEventPolicy());
    setTitle(editing?.title ?? "");
    setDescription(editing?.description ?? "");
    setDate(editing?.date ?? draftDate ?? localDateValue());
    setCategory(editing?.category ?? "未分类");
    setTags(editing?.tags.join(", ") ?? "");
    setFiles(draftPhotos);
    setTemplateVersionId("");
    setTemplateRootIds([]);
    setContentType(editing?.contentType ?? (editing && (editing.coverAssetId || editing.mockImage) ? "mixed" : editing ? "text" : "mixed"));
    setPersonId(editing?editing.personId??"":draftPerson??"");
    setEventType(editing?.eventType ?? draftType ?? "normal");
    setSpecialConfig(editing?.specialConfig ? { ...editing.specialConfig } : draftType==='life'?{lifeKind:'love'}:{});
    setMood(editing?.mood ? { ...editing.mood } : undefined);
    setFocusScore(editing?.focusScore);
    setMediaMode(editing?.mediaMode ?? "video");
    setQuickAvailable(!editing && !draftType && (smallScreen() || draftPhotos.length > 0));
    setMobileQuick(!editing && !draftType && (smallScreen() || draftPhotos.length > 0));
    setError("");
  }, [editorOpen, editingEventId, draftPhotos, draftDate,draftType,draftPerson]);

  const draftPolicy = {
    agendaPreference: editing?.agendaPreference,
    archivePolicy: editing?.archivePolicy,
    occurrenceStatus: editing?.occurrenceStatus,
    ...policyPatch, date, eventType, specialConfig,
  };

  const availableTemplates = eventTemplates.filter((template) => template.status === "active" && template.publishedVersionId);
  const templateRoots = templateVersionId ? templateNodes.filter((node) => node.templateVersionId === templateVersionId && node.parentId === null).sort((a, b) => a.order - b.order) : [];
  const dateLabel = eventType === "anniversary" ? "纪念日日期" : eventType === "holiday" ? "假期开始日期" : eventType === "deadline" ? "截止日期" : eventType === "countdown" ? "目标日期" : eventType === "milestone" ? "发生日期" : "真实日期";
  const compact = editorOpen && mobileQuick && !editing;
  const schedule = eventPolicy(draftPolicy, localDateValue());
  const typeOptions = [
    { value: "normal" as const, icon: FileText },
    { value: "anniversary" as const, icon: Heart },
    { value: "holiday" as const, icon: Sun },
    { value: "deadline" as const, icon: AlarmClock },
    { value: "countdown" as const, icon: Timer },
    { value: "milestone" as const, icon: Award },
    { value: "life" as const, icon: Flag },
    { value:"place" as const,icon:MapPin },
    { value:"bond" as const,icon:Star },
    { value:"identity" as const,icon:Flag },
    { value:"activity" as const,icon:SmilePlus },
    { value: "memory" as const, icon: Star },
  ];

  function chooseEventType(type: TimelineEventType) {
    setEventType(type);
    if (type === "deadline" && reminder.draft?.lead === 0) reminder.setDraft({ ...reminder.draft, lead: 60 });
    if(type==="bond")setSpecialConfig({glyph:"💬",bond:"微信聊天"});
    if(type==="identity")setSpecialConfig({pack:"大学生",glyph:"📚",fields:{}});
    if(type==="place") setSpecialConfig({placeStatus:"想去"});
    if(type==="activity") setSpecialConfig({glyph:"⭐",display:"图文"});
    if (type === "life") setSpecialConfig({lifeKind: specialConfig.lifeKind ?? "love"});
    if (type === "memory") setSpecialConfig({});
    if (type === "anniversary") setSpecialConfig((current) => ({ yearly: current.yearly ?? true }));
    if (type === "holiday") setSpecialConfig((current) => ({ holidayType: current.holidayType ?? "other", endDate: current.endDate && current.endDate >= date ? current.endDate : date }));
    if (type === "deadline") setSpecialConfig((current) => ({ dueTime: current.dueTime ?? "18:00", reminderMinutes: current.reminderMinutes ?? 60, completed: Boolean(current.completed) }));
    if (type === "countdown") setSpecialConfig((current) => ({ targetTime: current.targetTime ?? "00:00", countdownTheme: current.countdownTheme ?? "blue", keepAfterArrival: current.keepAfterArrival !== false }));
    if (type === "milestone") setSpecialConfig((current) => ({ stage: current.stage ?? "" }));
    if (type === "normal") setSpecialConfig({});
  }

  function addFiles(input: HTMLInputElement) {
    const added = Array.from(input.files ?? []);
    input.value = "";
    if (!added.length) return;
    const valid = added.filter(file => file.size <= 25 * 1024 * 1024);
    setError(valid.length === added.length ? "" : "超过 25 MB 的文件未添加。");
    setFiles(current => [...current, ...valid]);
  }

  const submitting = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (saving || submitting.current) return;
    if (editingEventId && (!editing || !basis.current || editing.id !== basis.current.id ||
      editing.title !== basis.current.title || editing.date !== basis.current.date ||
      editing.specialConfig?.endDate !== basis.current.specialConfig?.endDate ||
      policyKeys.some(key => editing[key] !== basis.current?.[key]))) {
      return setError("记录已变化，请重新打开并核对日期、标题和安排。");
    }
    const photoOnly = !editing && !title.trim() && eventType === "normal" && files.some(file => file.type.startsWith("image/"));
    const fallback = eventType==="bond"?specialConfig.bond||"共同回忆":eventType === "life" && specialConfig.lifeKind !== "custom" ? lifeTypes[specialConfig.lifeKind ?? "love"] :
      eventType === "memory" ? description.trim().slice(0,24) || "重要瞬间" : "";
    if (!title.trim() && !photoOnly && !fallback) return setError(compact ? "请写一句话或选择照片。" : "请填写事件标题。");
    if (!date) return setError("请选择真实日期。");
    if (files.some((file) => file.size > 25 * 1024 * 1024)) return setError("单个文件不能超过 25 MB。");
    if (eventType === "holiday" && specialConfig.endDate && specialConfig.endDate < date) return setError("假期结束日期不能早于开始日期。");
    submitting.current = true;
    setSaving(true);
    try {
      // Save only the fields intentionally changed. Editing an old title must not confirm a fact.
      const decision = { ...policyPatch };
      if (editing && date !== editing.date && !decision.occurrenceStatus) {
        const changes = reschedule(editing, date);
        if (!changes) {
          setDate(editing.date);
          if (eventType === "holiday") setSpecialConfig(config => ({ ...config, endDate: editing.specialConfig?.endDate }));
          return;
        }
        Object.assign(decision, changes);
      }
      if (eventPolicy({ ...draftPolicy, ...decision }, localDateValue()).conflict) {
        if (!window.confirm("未来日期不能标为已发生或未发生。改为待确认并重新计划吗？")) return;
        decision.occurrenceStatus = "pending";
      }
      if (editing?.occurrenceStatus === "occurred" &&
        (decision.occurrenceStatus === "notOccurred" || decision.occurrenceStatus === "cancelled")) {
        const shelf = await readShelf(useAppStore.getState().activeWorkspaceId);
        const timelines = new Set(shelf.timelines.filter(active).map(line => line.id));
        const count = shelf.entries.filter(link => active(link) && link.eventId === editing.id && timelines.has(link.timelineId)).length;
        if (!window.confirm(`确认更正「${editing.title}」的状态？它将退出所属栏目的普通时间轴和自动回忆，另有关联时间线 ${count} 条。记录和素材仍完整保留。`)) return;
        if (useAppStore.getState().events.find(row => row.id === editing.id)?.updatedAt !== editing.updatedAt) {
          return setError("确认期间记录已更新，请重新核对。");
        }
      }
      const deadlineLead = reminder.draft?.lead ?? (reminder.dirty ? 0 : specialConfig.reminderMinutes ?? 60);
      const normalizedSpecial: SpecialEventConfig | undefined = (eventType==="bond"||eventType==="identity")?specialConfig:eventType==="place" ? {landmark:specialConfig.landmark,placeStatus:specialConfig.placeStatus??"想去",glyph:specialConfig.glyph} : eventType==="activity" ? {clock:specialConfig.clock,glyph:specialConfig.glyph?.trim()||"⭐",display:specialConfig.display??"图文"} : eventType === "normal" ? undefined : eventType === "anniversary" ? { yearly: Boolean(specialConfig.yearly) } : eventType === "holiday" ? { endDate: specialConfig.endDate && specialConfig.endDate >= date ? specialConfig.endDate : date, holidayType: specialConfig.holidayType ?? "other" } : eventType === "deadline" ? { dueTime: specialConfig.dueTime || "18:00", reminderMinutes: deadlineLead, completed: Boolean(specialConfig.completed) } : eventType === "countdown" ? { targetTime: specialConfig.targetTime || "00:00", countdownTheme: specialConfig.countdownTheme ?? "blue", keepAfterArrival: specialConfig.keepAfterArrival !== false } : eventType === "life" ? {lifeKind:specialConfig.lifeKind ?? "love"} : eventType === "memory" ? {} : { stage: specialConfig.stage?.trim() || undefined };
      const input = {personId:personId||undefined, title: photoOnly ? date + " 的照片" : title.trim() || fallback, description: description.trim(), date, category, categoryId: eventCategories.find((item) => item.name === category)?.id, tags: parseTags(tags), files, templateVersionId: eventType === "normal" && templateVersionId ? templateVersionId : undefined, templateRootIds: eventType === "normal" && templateVersionId ? templateRootIds : undefined, contentType: photoOnly ? "image" as const : contentType, eventType, specialConfig: normalizedSpecial, mood, focusScore, mediaMode: videoAssets.length || files.some((file) => file.type.startsWith("video/")) ? mediaMode : undefined };
      if (editing) {
        const patch = {personId:input.personId, title: input.title, description: input.description, date: input.date, category: input.category, categoryId: input.categoryId, tags: input.tags, contentType, eventType, specialConfig: normalizedSpecial, mood, focusScore, mediaMode: input.mediaMode };
        if (files.length) await addAssets(editing.id, files, { ...patch, ...decision });
        else await editEvent(editing.id, { ...patch, ...decision });
        reminder.commit(editing);
      } else {
        const created = await createEvent({...input, ...newEventPolicy(decision), position:draftPosition});
        reminder.commit(created);
      }
      closeEditor();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试。");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open={editorOpen} onOpenChange={(open) => !open && !saving && closeEditor()}>
      <DialogContent data-event-entry onOpenAutoFocus={e => { if (smallScreen()) e.preventDefault(); }} className="max-md:bottom-0 max-md:top-auto max-md:w-full max-md:max-w-none max-md:translate-y-0 max-md:rounded-b-none">
        <form onSubmit={submit} className="event-entry-form">
          <DialogHeader>
            <DialogTitle>{editing ? "编辑事件" : compact ? "快速记录" : "新建时间轴事件"}</DialogTitle>
            <DialogDescription className={compact ? "sr-only" : ""}>选择日期，添加文字或照片，保存到当前时间线。</DialogDescription>
          </DialogHeader>
          <div className="scrollbar-thin min-h-0 grid grid-cols-1 max-h-[60vh] gap-4 overflow-auto px-6 py-5">
            {compact && <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-accent/50 text-sm font-medium text-primary">
              <ImagePlus size={20}/>{files.length ? "继续添加照片" : "从相册添加照片"}
              <input data-quick-photos type="file" accept="image/*" multiple className="sr-only" onChange={e => addFiles(e.currentTarget)}/>
            </label>}
            {files.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1" data-pending-files>
              {files.map((file, index) => <PendingFile key={index + file.name} file={file}
                remove={() => setFiles(current => current.filter((_, i) => i !== index))}/>)}
            </div>}
            <div className={`grid gap-2 ${compact ? "hidden" : ""}`}>
              <span className="text-sm font-medium">事件类型</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-event-type-selector>
                {typeOptions.map((option) => { const Icon = option.icon; const meta = specialEventTypeMeta[option.value]; return <button key={option.value} type="button" data-event-type-option={option.value} onClick={() => chooseEventType(option.value)} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${eventType === option.value ? "border-primary bg-accent text-accent-foreground" : "bg-background hover:bg-secondary"}`}><Icon className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0"><strong className="block text-xs font-medium">{meta.label}</strong><span className="mt-0.5 block truncate text-[9px] opacity-65">{meta.description}</span></span></button>; })}
              </div>
            </div>
            {eventType === "anniversary" && <div className="rounded-lg border bg-background p-3"><label className="flex items-center gap-2 text-sm"><input data-anniversary-yearly type="checkbox" checked={Boolean(specialConfig.yearly)} onChange={(event) => setSpecialConfig((current) => ({ ...current, yearly: event.target.checked }))} /><span>每年重复这个纪念日</span></label><p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">2 月 29 日在非闰年的倒计时按 2 月 28 日展示，近期安排会提醒下一个真实的 2 月 29 日。</p></div>}
            {eventType === "holiday" && <div className="grid grid-cols-2 gap-3 rounded-lg border bg-background p-3"><label className="grid gap-1.5 text-xs font-medium">结束日期<input data-holiday-end type="date" min={date} max="2100-12-31" value={specialConfig.endDate ?? date} onChange={(event) => setSpecialConfig((current) => ({ ...current, endDate: event.target.value }))} className="h-9 rounded-lg border bg-card px-2.5 text-xs outline-none" /></label><label className="grid gap-1.5 text-xs font-medium">假期类型<select data-holiday-type value={specialConfig.holidayType ?? "other"} onChange={(event) => setSpecialConfig((current) => ({ ...current, holidayType: event.target.value as SpecialEventConfig["holidayType"] }))} className="h-9 rounded-lg border bg-card px-2.5 text-xs outline-none">{Object.entries(holidayTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>}
            {eventType === "deadline" && <div className="grid gap-3 rounded-lg border bg-background p-3 sm:grid-cols-2"><label className="grid gap-1.5 text-xs font-medium">截止时间<input data-deadline-time type="time" value={specialConfig.dueTime ?? "18:00"} onChange={(event) => setSpecialConfig((current) => ({ ...current, dueTime: event.target.value }))} className="h-9 rounded-lg border bg-card px-2.5 text-xs outline-none" /></label><label className="flex items-end gap-2 pb-2 text-xs font-medium"><input type="checkbox" checked={Boolean(specialConfig.completed)} onChange={(event) => setSpecialConfig((current) => ({ ...current, completed: event.target.checked }))} />已完成</label></div>}
            {eventType === "countdown" && <div className="grid gap-3 rounded-lg border bg-background p-3 sm:grid-cols-2"><label className="grid gap-1.5 text-xs font-medium">目标时间<input data-countdown-time type="time" value={specialConfig.targetTime ?? "00:00"} onChange={(event) => setSpecialConfig((current) => ({ ...current, targetTime: event.target.value }))} className="h-9 rounded-lg border bg-card px-2.5 text-xs outline-none" /></label><label className="grid gap-1.5 text-xs font-medium">主题颜色<select data-countdown-theme value={specialConfig.countdownTheme ?? "blue"} onChange={(event) => setSpecialConfig((current) => ({ ...current, countdownTheme: event.target.value as SpecialEventConfig["countdownTheme"] }))} className="h-9 rounded-lg border bg-card px-2.5 text-xs outline-none">{Object.entries(countdownThemeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={specialConfig.keepAfterArrival !== false} onChange={(event) => setSpecialConfig((current) => ({ ...current, keepAfterArrival: event.target.checked }))} />目标日到达后继续保留到达状态卡片</label></div>}
            {eventType === "life" && <div className="grid grid-cols-3 gap-2" role="group" aria-label="人生大事件类型">
              {(Object.keys(lifeTypes) as LifeKind[]).map(kind=><button key={kind} type="button" data-life-kind={kind}
                aria-pressed={specialConfig.lifeKind===kind} className="min-h-10 rounded-xl border text-sm aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                onClick={()=>{setSpecialConfig({lifeKind:kind}); if(!title.trim() || Object.values(lifeTypes).some(v=>v===title) || title==="人生大事件")setTitle(kind==="custom"?"":lifeTypes[kind]);}}>{lifeTypes[kind]}</button>)}
            </div>}
            {(people.length>0||eventType==="bond")&&<label className="grid gap-1 text-xs">关联人物<select data-person-choice value={personId} className="h-10 rounded-lg bg-muted px-2" onChange={e=>setPersonId(e.target.value)}><option value="">未关联 · 可在素材箱「情感」创建人物</option>{people.map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind}</option>)}</select></label>}
            {eventType==="bond"&&<BondFields config={specialConfig} onChange={setSpecialConfig}/>}
            {eventType==="identity"&&<IdentityFields title={title} config={specialConfig} onChange={setSpecialConfig}/>}
            {eventType==="place" && <div className="grid gap-2">
              <label className="text-xs">填写地点名称，可在下方添加地标照片。</label>
              <input aria-label="地标" className="h-10 rounded-xl border bg-background px-3" placeholder="地标或地区（选填）" value={specialConfig.landmark??""} onChange={e=>setSpecialConfig({...specialConfig,landmark:e.target.value})}/>
              <div className="flex flex-wrap gap-1">{["想去","已计划","旅途中","已到访","想再去","曾经居住","特别重要","已取消"].map(s=><button key={s} data-place-status={s} type="button" aria-pressed={(specialConfig.placeStatus??"想去")===s} className="rounded-lg border px-3 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>setSpecialConfig({...specialConfig,placeStatus:s})}>{s}</button>)}</div>
            </div>}
            {eventType==="activity" && <div className="flex flex-wrap items-center gap-2">
              <input type="time" aria-label="活动时间" className="h-10 rounded-lg border bg-background px-2" value={specialConfig.clock??""} onChange={e=>setSpecialConfig({...specialConfig,clock:e.target.value})}/>
              <input aria-label="代表图形" maxLength={16} className="h-11 w-16 rounded-xl border bg-background text-center text-xl" value={specialConfig.glyph??"⭐"} onChange={e=>setSpecialConfig({...specialConfig,glyph:e.target.value})}/>
              {(["图形","图文","标签","卡片"] as const).map(s=><button type="button" key={s} aria-pressed={(specialConfig.display??"图文")===s} className="rounded-lg border px-2 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>setSpecialConfig({...specialConfig,display:s})}>{s}</button>)}
            </div>}
            {eventType === "memory" && <p className="text-sm text-muted-foreground">写下想记住的那一刻。可以配照片，也可以只写文字。</p>}
            {eventType === "milestone" && <label className="grid gap-1.5 text-xs font-medium">所属人生阶段<input data-milestone-stage value={specialConfig.stage ?? ""} onChange={(event) => setSpecialConfig((current) => ({ ...current, stage: event.target.value }))} placeholder="例如：大学阶段、职业起步、个人创作" className="h-9 rounded-lg border bg-background px-2.5 text-xs outline-none" /></label>}
            <label className="grid gap-1.5 text-sm font-medium">
              {eventType==="place"?"地点名称":compact ? "写一句话" : "事件标题"}
              <input className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} autoFocus={!compact} placeholder={eventType==="place"?"例如：长白山":compact ? "选照片后可留空" : "例如：完成第一次独立旅行"} />
            </label>
            {!compact && <EventMoodPicker value={mood} onChange={setMood} />}
            {!compact && <EventFocusPicker value={focusScore} onChange={setFocusScore} />}
            <div className={compact ? "grid" : "grid grid-cols-2 gap-3"}>
              <label className="grid gap-1.5 text-sm font-medium">
                {dateLabel}
                <input type="date" min="2000-01-01" max="2100-12-31" className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              {!compact && <label className="grid gap-1.5 text-sm font-medium">
                分类
                <select className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" value={category} onChange={(e) => setCategory(e.target.value as EventCategory)}>
                  {(eventCategories.length ? eventCategories.map((item) => item.name) : categories).map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>}
            </div>
            <EventPolicyFields value={draftPolicy} onChange={patch => setPolicyPatch(current => ({ ...current, ...patch }))}/>
            <ReminderField reminder={reminder} day={schedule.nextDate ?? date} paused={!schedule.agenda}
              clock={eventClock(draftPolicy) || (eventType === "deadline" ? "18:00" : eventType === "countdown" ? "00:00" : undefined)}
              deadline={eventType === "deadline"} defaultLead={specialConfig.reminderMinutes}/>
            <label className={`grid gap-1.5 text-sm font-medium ${compact ? "hidden" : ""}`}>
              描述
              <textarea className="min-h-24 resize-y rounded-lg border bg-background px-3 py-2 text-sm leading-6 outline-none focus:ring-2 focus:ring-ring" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="这件事发生了什么，为什么值得留下？" />
            </label>
            {!editing && !compact && eventType === "normal" && <div className="grid gap-2 rounded-lg border bg-background p-3">
              <label className="grid gap-1.5 text-xs font-medium">事件模板<select data-event-template-select className="h-9 rounded-lg border bg-card px-2.5 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" value={templateVersionId} onChange={(event) => { const value = event.target.value; setTemplateVersionId(value); setTemplateRootIds(value ? templateNodes.filter((node) => node.templateVersionId === value && node.parentId === null).map((node) => node.id) : []); }}><option value="">不使用模板，创建自由事件</option>{availableTemplates.map((template) => { const version = templateVersions.find((item) => item.id === template.publishedVersionId); return <option key={template.id} value={template.publishedVersionId}>{template.name} · v{version?.version ?? 1}</option>; })}</select></label>
              {templateRoots.length > 0 && <div><span className="mb-1.5 block text-[10px] text-muted-foreground">选择本次事件需要的初始模块，之后仍可自由增删和调整。</span><div className="grid grid-cols-2 gap-1.5">{templateRoots.map((node) => <label key={node.id} className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-[11px]"><input type="checkbox" checked={templateRootIds.includes(node.id)} onChange={(event) => setTemplateRootIds((current) => event.target.checked ? [...current, node.id] : current.filter((id) => id !== node.id))} />{node.title}</label>)}</div></div>}
            </div>}
            <label className={`grid gap-1.5 text-sm font-medium ${compact ? "hidden" : ""}`}>
              标签
              <input className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="成长, 旅行, 复盘（逗号分隔）" />
            </label>
            {!compact && eventType === "normal" && <div className="grid gap-2">
              <span className="text-sm font-medium">卡片内容形式</span>
              <div className="grid grid-cols-3 gap-2" data-card-content-picker>
                {([
                  { value: "text", label: "纯文字", hint: "标题、日期与文字记录" },
                  { value: "image", label: "媒体主导", hint: "图片或视频铺满并叠加标题" },
                  { value: "mixed", label: "图文混合", hint: "图片、视频与文字并排展示" },
                ] as Array<{ value: EventContentType; label: string; hint: string }>).map((option) => <button key={option.value} type="button" data-card-content-option={option.value} onClick={() => setContentType(option.value)} className={`rounded-lg border px-3 py-2 text-left transition-colors ${contentType === option.value ? "border-primary bg-accent text-accent-foreground" : "bg-background hover:bg-secondary"}`}><strong className="block text-xs font-medium">{option.label}</strong><span className="mt-0.5 block text-[10px] opacity-70">{option.hint}</span></button>)}
              </div>
              <p className="text-[11px] leading-5 text-muted-foreground">{contentType === "text" ? "只展示文字内容，即使事件附有图片或视频，卡片也不会使用媒体。" : contentType === "image" ? "上传或关联图片、视频后铺满卡片；未选择视觉素材时暂时按文字布局展示。" : "有图片或视频时图文并排，没有媒体时按纯文字布局展示。"}</p>
            </div>}
            {editing && visualAssets.length > 0 && (
              <div className="grid gap-2">
                <span className="text-sm font-medium">已关联图片与视频</span>
                <div className="grid grid-cols-3 gap-2">
                  {visualAssets.map((asset) => {
                    const cover = editing.coverAssetId === asset.id;
                    return (
                      <div key={asset.id} data-event-visual={asset.kind} className={`group relative aspect-[4/3] overflow-hidden rounded-lg border-2 bg-muted ${cover ? "border-primary" : "border-transparent"}`}>
                        {asset.kind === "video" ? <video src={assetUrls[asset.id]} muted playsInline preload="metadata" className="h-full w-full object-cover"/> : <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" />}
                        {asset.kind === "video" && <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-900/75 px-1.5 py-0.5 text-[9px] text-white">视频</span>}
                        {cover ? <span className="absolute left-1.5 top-1.5 rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">封面</span> : <button type="button" onClick={() => setCover(editing.id, asset.id)} className="absolute inset-x-1.5 bottom-1.5 rounded bg-slate-900/70 px-1 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100">设为封面</button>}
                        <button type="button" onClick={() => removePhoto(editing.id, asset.id)} className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-slate-900/70 text-white" title="移除素材"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {editing && videoAssets.length > 0 && <div data-media-mode-picker className="grid gap-2 rounded-lg border bg-background p-3">
              <div><span className="text-xs font-medium">视频卡片展示方式</span><p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">把视频设为封面后生效。视频卡片播完停在最后画面；实况卡片会静音循环，像动态照片一样持续播放。</p></div>
              <div className="grid grid-cols-2 gap-2">
                {([["video", "视频卡片", "播放一遍，可打开完整视频"], ["live", "实况卡片", "静音循环并显示 LIVE"]] as Array<[EventMediaMode, string, string]>).map(([value, label, hint]) => <button key={value} type="button" data-media-mode-option={value} aria-pressed={mediaMode === value} onClick={() => setMediaMode(value)} className={`rounded-lg border px-3 py-2 text-left ${mediaMode === value ? "border-primary bg-accent text-accent-foreground" : "bg-card hover:bg-secondary"}`}><strong className="block text-xs font-medium">{label}</strong><span className="mt-0.5 block text-[9px] opacity-70">{hint}</span></button>)}
              </div>
            </div>}
            {editing && attachments.length > 0 && <div className="grid gap-2"><span className="text-sm font-medium">已关联附件</span>{attachments.map((asset) => <div key={asset.id} className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"><span className="min-w-0 truncate">{asset.name}</span><button type="button" className="text-destructive" onClick={() => removePhoto(editing.id, asset.id)}>移除</button></div>)}</div>}
            {!compact && <>            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-3 text-sm hover:bg-secondary/60">
              <span><span className="flex items-center gap-2 font-medium"><ImagePlus className="h-4 w-4" />添加图片或附件</span><span className="mt-1 block text-xs text-muted-foreground">支持图片、视频、PDF、文档等，单文件不超过 25 MB，不上传云端</span></span>
              <span className="rounded-md border bg-card px-3 py-1.5 text-xs font-medium">{files.length ? `已选 ${files.length} 个` : "选择文件"}</span>
              <input type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" multiple className="hidden" onChange={(e) => addFiles(e.currentTarget)} />
            </label></>}


          </div>
          <DialogFooter className="flex-wrap">
            {editing && <DeleteRecordButton record={editing} className="mr-auto px-2" disabled={saving} onDeleted={closeEditor}/>}
            {error && <div role="alert" className="w-full text-sm text-destructive">{error}</div>}
            {!editing && quickAvailable && <button type="button" data-toggle-event-advanced className="mr-auto min-h-10 px-1 text-sm font-medium text-primary" onClick={() => setMobileQuick(value => !value)}>{compact ? "更多设置" : "快速记录"}</button>}
            <Button type="button" variant="secondary" disabled={saving} onClick={closeEditor}>取消</Button>
            <Button type="submit" disabled={saving}>{saving ? "正在保存…" : policyPatch.occurrenceStatus === "occurred" ? "保存为已发生" : editing ? "保存修改" : compact ? "保存" : "创建事件"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
