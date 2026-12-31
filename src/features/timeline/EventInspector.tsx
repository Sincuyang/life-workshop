import { useShallow } from "zustand/react/shallow";
import { DeleteRecordButton } from "../../components/RecordRemoval";
import { ArtPicker } from "./CardArt";
import { localDateValue } from "../../lib/localDate";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Camera, Copy, Download, Edit3, Eye, FileText, ImagePlus, MapPin, PanelRightClose, PanelRightOpen, RefreshCw, Trash2, Video, X } from "lucide-react";
import { useAppStore } from "../../store";
import type { AssetRecord, EventCategory, EventContentType } from "../../types";
import { formatBytes } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { EventPolicySummary } from "../../components/EventPolicyFields";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { EventRelations } from "./EventRelations";
import { EventContentBlocks } from "./EventContentBlocks";
import { EventMoodPicker } from "../../components/EventMoodPicker";
import { EventFocusPicker } from "../../components/EventFocusPicker";

const categories: EventCategory[] = ["成长", "生活", "项目", "旅行", "关系", "未分类"];

function parseTags(value: string) {
  return [...new Set(value.split(/[,，、#\s]+/).map((tag) => tag.trim()).filter(Boolean))].slice(0, 8);
}

function kindOf(asset: AssetRecord): AssetRecord["kind"] {
  if (asset.kind) return asset.kind;
  if (asset.type.startsWith("image/")) return "image";
  if (asset.type.startsWith("video/")) return "video";
  if (asset.type === "application/pdf" || /\.(docx?|xlsx?|txt|md|csv)$/i.test(asset.name)) return "document";
  return "attachment";
}

export function EventInspector({ mobileOpen = false, onClose }: { mobileOpen?: boolean; onClose?: () => void }) {
  const navigate = useNavigate();
  const [
    events, assets, assetRefs, eventCategories, eventContentNodes, activityIntervals, assetUrls,
    selectedEventId, openEditEvent, duplicateEvent, addAssets, removePhoto, replaceAsset,
    downloadAsset, setCover, setCamera, persistCamera, updateEventFields, persistEventFields,
    addActivityInterval, deleteActivityInterval,
  ] = useAppStore(useShallow(s => [
    s.events, s.assets, s.assetRefs, s.eventCategories, s.eventContentNodes, s.activityIntervals,
    s.assetUrls, s.selectedEventId, s.openEditEvent, s.duplicateEvent, s.addAssets, s.removePhoto,
    s.replaceAsset, s.downloadAsset, s.setCover, s.setCamera, s.persistCamera,
    s.updateEventFields, s.persistEventFields, s.addActivityInterval, s.deleteActivityInterval,
  ] as const));
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<AssetRecord | null>(null);
  const event = events.find((item) => item.id === selectedEventId);
  const [tagsInput, setTagsInput] = useState("");
  const [intervalStart, setIntervalStart] = useState("");
  const [intervalEnd, setIntervalEnd] = useState("");
  const [intervalError, setIntervalError] = useState("");
  const [previewAsset, setPreviewAsset] = useState<AssetRecord | null>(null);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => localStorage.getItem("lifeWorkshop.eventInspectorCollapsed") !== "false");
  const toggleDesktopInspector = () => {
    const next = mobileOpen || !desktopCollapsed;
    onClose?.();
    setDesktopCollapsed(next);
    localStorage.setItem("lifeWorkshop.eventInspectorCollapsed", String(next));
  };

  useEffect(() => {
    setTagsInput(event?.tags.join(", ") ?? "");
    setPreviewAsset(null);
    const baseDate = event?.date ?? localDateValue();
    setIntervalStart(`${baseDate}T09:00`);
    setIntervalEnd(`${baseDate}T10:00`);
    setIntervalError("");
  }, [event?.id, event?.tags, event?.date]);

  if (desktopCollapsed && !mobileOpen) {
    return <aside data-event-inspector data-collapsed="true" className="hidden w-11 shrink-0 flex-col items-center border-l bg-card py-3 lg:flex"><button type="button" data-toggle-event-inspector onClick={toggleDesktopInspector} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title="展开事件编辑面板" aria-label="展开事件编辑面板"><PanelRightOpen className="h-4 w-4"/></button><span className="mt-2 text-[9px] text-muted-foreground" style={{ writingMode: "vertical-rl" }}>事件编辑</span></aside>;
  }

  if (!event) {
    return <aside className="hidden w-[310px] shrink-0 flex-col border-l bg-card p-6 text-center lg:flex"><button className="self-end" onClick={toggleDesktopInspector} aria-label="收起编辑面板"><PanelRightClose className="h-4 w-4"/></button><div className="m-auto max-w-48"><div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground"><MapPin className="h-5 w-5" /></div><h3 className="text-sm font-semibold">选择一个事件</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">点击画布卡片后直接编辑内容、日期、图片和附件；点击时间轴空白处可直接新增事件。</p></div></aside>;
  }
  const eventAssets = [...new Set(assetRefs.filter((ref) => ref.eventId === event.id && (!ref.targetType || ref.targetType === "event")).map((ref) => ref.assetId))].map((assetId) => assets.find((asset) => asset.id === assetId)).filter((asset): asset is AssetRecord => Boolean(asset));
  const visualAssets = eventAssets.filter((asset) => ["image", "video"].includes(kindOf(asset)));
  const videoAssets = visualAssets.filter((asset) => kindOf(asset) === "video");
  const attachments = eventAssets.filter((asset) => !["image", "video"].includes(kindOf(asset)));
  const resolvedContentType = event.contentType ?? (event.coverAssetId || event.mockImage ? "mixed" : "text");
  const isNormalEvent = (event.eventType ?? "normal") === "normal";
  const cover = resolvedContentType === "text" ? "" : (event.coverAssetId && assetUrls[event.coverAssetId]) || event.mockImage || "";
  const coverAsset = event.coverAssetId ? eventAssets.find((asset) => asset.id === event.coverAssetId) : undefined;
  const coverKind = coverAsset ? kindOf(coverAsset) : "image";
  const previewUrl = previewAsset ? assetUrls[previewAsset.id] : "";
  const previewKind = previewAsset ? kindOf(previewAsset) : "image";
  const structuredCount = eventContentNodes.filter((node) => node.eventId === event.id).length;
  const eventIntervals = activityIntervals.filter((interval) => interval.eventId === event.id);

  function focusSelected() {
    const rect = document.querySelector("[data-timeline-viewport]")?.getBoundingClientRect();
    const width = rect?.width ?? window.innerWidth - 540;
    const height = rect?.height ?? window.innerHeight - 112;
    const camera = useAppStore.getState().camera;
    setCamera({ ...camera, panX: width / 2 - (event!.x + event!.width / 2) * camera.zoom, panY: height / 2 - (event!.y + event!.height / 2) * camera.zoom });
    void persistCamera();
  }

  function chooseReplacement(asset: AssetRecord) {
    replaceTarget.current = asset;
    replaceRef.current?.click();
  }

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden" onClick={onClose} />}
      <aside data-event-inspector data-collapsed="false" className={`${mobileOpen ? "fixed inset-x-0 bottom-0 z-50 flex max-h-[84vh] rounded-t-2xl border-t shadow-2xl" : "hidden lg:flex"} w-full shrink-0 flex-col border-l bg-card lg:static lg:inset-auto lg:z-auto lg:max-h-none lg:w-[310px] lg:rounded-none lg:border-t-0 lg:shadow-none`}>
        <div className="flex items-start justify-between gap-2 border-b px-4 py-3"><div className="min-w-0"><span className="text-[10px] font-medium text-muted-foreground">事件详情</span><h2 className="mt-0.5 truncate text-base font-semibold">{event.title || "未命名事件"}</h2></div><div className="flex shrink-0 items-center gap-1"><button type="button" data-toggle-event-inspector onClick={toggleDesktopInspector} className="hidden h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary lg:grid" title="收起事件编辑面板" aria-label="收起事件编辑面板"><PanelRightClose className="h-4 w-4"/></button><button onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary lg:hidden" data-close-event-inspector><X className="h-4 w-4" /></button></div></div>
        <div className="scrollbar-thin flex-1 space-y-4 overflow-auto p-4">
          <div className="overflow-hidden rounded-lg border bg-muted">{cover ? coverKind === "video" ? <video src={cover} muted playsInline loop={event.mediaMode === "live"} autoPlay preload="metadata" className="h-28 w-full object-cover"/> : <img src={cover} alt="" className="h-28 w-full object-cover" /> : <div className="grid h-24 place-items-center bg-card px-3 text-center"><div><FileText className="mx-auto mb-1.5 h-5 w-5 text-muted-foreground" /><span className="text-[11px] font-medium">纯文字卡片</span><p className="mt-0.5 text-[9px] text-muted-foreground">{event.date} · {event.category}</p></div></div>}<div className="flex items-center justify-between bg-card px-2.5 py-2 text-[10px] text-muted-foreground"><span className="truncate font-medium text-foreground">{eventAssets.length ? `${eventAssets.length} 个关联素材` : resolvedContentType === "text" ? "文字内容模式" : "媒体内容模式"}</span><span>{resolvedContentType === "text" ? "纯文字" : resolvedContentType === "image" ? "媒体主导" : "图文混合"}</span></div></div>
          <label className="grid gap-1.5 text-xs font-medium">事件标题<input className="h-9 rounded-lg border bg-background px-2.5 text-sm font-normal outline-none focus:ring-2 focus:ring-ring" value={event.title} onChange={(e) => updateEventFields(event.id, { title: e.target.value })} onBlur={() => void persistEventFields(event.id)} maxLength={60} /></label>
          <EventMoodPicker value={event.mood} onChange={(mood) => { updateEventFields(event.id, { mood }); void persistEventFields(event.id); }} />
          <EventFocusPicker value={event.focusScore} onChange={(focusScore) => { updateEventFields(event.id, { focusScore }); void persistEventFields(event.id); }} />
          <label className="grid gap-1.5 text-xs font-medium">描述<textarea className="min-h-20 resize-y rounded-lg border bg-background px-2.5 py-2 text-xs font-normal leading-5 outline-none focus:ring-2 focus:ring-ring" value={event.description} onChange={(e) => updateEventFields(event.id, { description: e.target.value })} onBlur={() => void persistEventFields(event.id)} maxLength={300} placeholder="补充这件事的细节…" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1.5 text-xs font-medium">真实日期<input type="date" min="2000-01-01" max="2100-12-31" className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" value={event.date} onChange={(e) => { updateEventFields(event.id, { date: e.target.value }); void persistEventFields(event.id); }} /></label>
            <label className="grid gap-1.5 text-xs font-medium">分类<select data-event-category className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" value={event.category} onChange={(e) => { const category = e.target.value as EventCategory; updateEventFields(event.id, { category, categoryId: eventCategories.find((item) => item.name === category)?.id }); void persistEventFields(event.id); }}>{(eventCategories.length ? eventCategories.map((item) => item.name) : categories).map((category) => <option key={category}>{category}</option>)}</select></label>
          </div>
          <label className="grid gap-1.5 text-xs font-medium">标签<input className="h-9 rounded-lg border bg-background px-2.5 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} onBlur={() => { const tags = parseTags(tagsInput); setTagsInput(tags.join(", ")); updateEventFields(event.id, { tags }); void persistEventFields(event.id); }} placeholder="逗号分隔" /></label>
          <EventPolicySummary event={event} onEdit={() => openEditEvent(event.id)}/>
          <section data-activity-intervals className="grid gap-2 rounded-lg border bg-background p-2.5">
            <div className="flex items-center justify-between gap-2"><div><span className="text-xs font-medium">时间区间</span><span className="ml-1.5 text-[9px] text-muted-foreground">用于时长、碎片化和时段分析</span></div><span className="text-[10px] text-muted-foreground">{eventIntervals.length} 段</span></div>
            {eventIntervals.length > 0 && <div className="grid gap-1.5">{eventIntervals.map((interval) => {
              const minutes = Math.max(1, Math.round((Date.parse(interval.endTime) - Date.parse(interval.startTime)) / 60_000));
              const duration = minutes >= 60 ? `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)} 小时` : `${minutes} 分钟`;
              return <div key={interval.id} data-activity-interval={interval.id} className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-[10px]"><div className="min-w-0 flex-1"><strong className="block truncate font-medium">{new Date(interval.startTime).toLocaleString([], { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} → {new Date(interval.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><span className="text-muted-foreground">{duration}</span></div><button type="button" onClick={() => void deleteActivityInterval(interval.id)} className="grid h-7 w-7 shrink-0 place-items-center rounded text-destructive hover:bg-destructive/10" title="删除时间区间"><Trash2 className="h-3 w-3"/></button></div>;
            })}</div>}
            <div className="grid grid-cols-2 gap-1.5"><label className="grid gap-1 text-[9px] text-muted-foreground">开始<input data-interval-start type="datetime-local" value={intervalStart} onChange={(event) => setIntervalStart(event.target.value)} className="h-8 rounded-md border bg-card px-1.5 text-[10px] text-foreground outline-none"/></label><label className="grid gap-1 text-[9px] text-muted-foreground">结束<input data-interval-end type="datetime-local" value={intervalEnd} onChange={(event) => setIntervalEnd(event.target.value)} className="h-8 rounded-md border bg-card px-1.5 text-[10px] text-foreground outline-none"/></label></div>
            {intervalError && <p className="text-[10px] text-destructive">{intervalError}</p>}
            <Button type="button" size="sm" variant="secondary" className="h-8 text-[10px]" data-add-activity-interval onClick={() => { setIntervalError(""); void addActivityInterval(event.id, new Date(intervalStart).toISOString(), new Date(intervalEnd).toISOString()).catch((cause) => setIntervalError(cause instanceof Error ? cause.message : "无法添加时间区间")); }}>添加时间区间</Button>
          </section>
          <div className="grid gap-1.5"><span className="text-xs font-medium">卡片形式</span><div className="grid grid-cols-3 rounded-lg border bg-background p-0.5" data-inspector-content-type>{([["text", "纯文字"], ["image", "媒体"], ["mixed", "混合"]] as Array<[EventContentType, string]>).map(([value, label]) => <button key={value} type="button" data-content-type-option={value} onClick={() => { updateEventFields(event.id, { contentType: value }); void persistEventFields(event.id); }} className={`h-7 rounded-md px-1 text-[10px] font-medium ${resolvedContentType === value ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{label}</button>)}</div></div>
          {isNormalEvent && <div className="grid gap-2"><span className="text-xs font-medium">卡片风格</span>
            <ArtPicker value={event.typography?.art} onChange={art=>{
              updateEventFields(event.id, { typography: { ...event.typography, art } });
              void persistEventFields(event.id);
            }}/></div>}
          {isNormalEvent && resolvedContentType !== "image" && <div className="grid gap-2 rounded-lg border bg-background p-2.5" data-typography-controls><div className="flex items-center justify-between"><span className="text-xs font-medium">智能文字排版</span><span className="text-[9px] text-muted-foreground">默认根据尺寸与内容自动计算</span></div><div className="grid grid-cols-2 gap-1.5"><select aria-label="排版模式" value={event.typography?.mode ?? "auto"} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, mode: change.target.value as NonNullable<typeof event.typography>["mode"] } }); void persistEventFields(event.id); }} className="h-8 rounded-md border bg-background px-1.5 text-[10px] outline-none"><option value="auto">自动模式</option><option value="center">居中</option><option value="left">左对齐</option><option value="balanced">视觉平衡</option><option value="typography">极简大字</option></select><select aria-label="字体大小" value={event.typography?.fontSize ?? "auto"} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, fontSize: change.target.value as NonNullable<typeof event.typography>["fontSize"] } }); void persistEventFields(event.id); }} className="h-8 rounded-md border bg-background px-1.5 text-[10px] outline-none"><option value="auto">自动字号</option><option value="small">小号</option><option value="medium">中号</option><option value="large">大号</option></select><select aria-label="文字水平对齐" value={event.typography?.horizontalAlign ?? "auto"} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, horizontalAlign: change.target.value as NonNullable<typeof event.typography>["horizontalAlign"] } }); void persistEventFields(event.id); }} className="h-8 rounded-md border bg-background px-1.5 text-[10px] outline-none"><option value="auto">自动水平</option><option value="left">水平靠左</option><option value="center">水平居中</option></select><select aria-label="文字垂直对齐" value={event.typography?.verticalAlign ?? "auto"} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, verticalAlign: change.target.value as NonNullable<typeof event.typography>["verticalAlign"] } }); void persistEventFields(event.id); }} className="h-8 rounded-md border bg-background px-1.5 text-[10px] outline-none"><option value="auto">自动垂直</option><option value="top">靠上</option><option value="center">垂直居中</option><option value="bottom">靠下</option></select></div><div className="flex gap-3 text-[10px] text-muted-foreground"><label className="flex items-center gap-1"><input type="checkbox" checked={event.typography?.showDescription !== false} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, showDescription: change.target.checked } }); void persistEventFields(event.id); }} />显示描述</label><label className="flex items-center gap-1"><input type="checkbox" checked={event.typography?.showDate !== false} onChange={(change) => { updateEventFields(event.id, { typography: { ...event.typography, showDate: change.target.checked } }); void persistEventFields(event.id); }} />显示日期</label></div></div>}
          <Button data-open-content-workspace size="sm" variant="secondary" className="w-full justify-between" onClick={() => navigate(`/events/${event.id}`)}><span className="flex items-center gap-2"><FileText className="h-3.5 w-3.5 text-primary" />结构化内容编辑器</span><span className="text-[10px] font-normal text-muted-foreground">{structuredCount} 个节点 →</span></Button>
          <EventRelations eventId={event.id} />
          <EventContentBlocks eventId={event.id} />
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium"><span>图片与视频</span><span className="font-normal text-muted-foreground">{visualAssets.length} 个</span></div>
            {visualAssets.length > 0 && <div className="mb-2 grid grid-cols-2 gap-2">{visualAssets.map((asset) => { const isCover = event.coverAssetId === asset.id; const kind = kindOf(asset); return <div key={asset.id} className={`overflow-hidden rounded-lg border bg-background ${isCover ? "border-primary" : ""}`}><button type="button" onClick={() => setPreviewAsset(asset)} className="group relative block h-20 w-full overflow-hidden bg-muted">{kind === "video" ? <video src={assetUrls[asset.id]} muted preload="metadata" className="h-full w-full object-cover" /> : <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" />}{kind === "video" && <span className="absolute bottom-1 right-1 rounded bg-slate-900/70 px-1 py-0.5 text-[9px] text-white">视频</span>}{isCover && <span className="absolute left-1 top-1 rounded bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">封面</span>}</button><div className="p-1.5"><p className="truncate text-[10px] font-medium" title={asset.name}>{asset.name}</p><div className="mt-1 flex items-center gap-1 text-[10px]"><button type="button" onClick={() => setPreviewAsset(asset)} className="rounded px-1 py-0.5 text-muted-foreground hover:bg-secondary" title="预览"><Eye className="h-3 w-3" /></button><button type="button" onClick={() => chooseReplacement(asset)} className="rounded px-1 py-0.5 text-muted-foreground hover:bg-secondary" title="原位替换"><RefreshCw className="h-3 w-3" /></button>{(kind === "image" || kind === "video") && !isCover && <button type="button" onClick={() => void setCover(event.id, asset.id)} className="rounded px-1 py-0.5 text-[9px] text-muted-foreground hover:bg-secondary">封面</button>}<button type="button" onClick={() => { if (window.confirm(`移除“${asset.name}”？`)) void removePhoto(event.id, asset.id); }} className="ml-auto rounded px-1 py-0.5 text-destructive hover:bg-destructive/10" title="移除"><Trash2 className="h-3 w-3" /></button></div></div></div>; })}</div>}
            {videoAssets.length > 0 && <div data-inspector-media-mode className="mb-2 grid gap-2 rounded-lg border bg-background p-2.5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium">视频卡片模式</span><span className="text-[9px] text-muted-foreground">将视频设为封面后生效</span></div><div className="grid grid-cols-2 gap-1.5">{[["video", "视频卡片"], ["live", "实况卡片"]].map(([value, label]) => <button key={value} type="button" data-inspector-media-mode-option={value} aria-pressed={(event.mediaMode ?? "video") === value} onClick={() => { updateEventFields(event.id, { mediaMode: value as "video" | "live" }); void persistEventFields(event.id); }} className={`h-8 rounded-md border text-[10px] font-medium ${(event.mediaMode ?? "video") === value ? "border-primary bg-accent text-accent-foreground" : "bg-card text-muted-foreground"}`}>{label}</button>)}</div><p className="text-[9px] leading-4 text-muted-foreground">视频卡片播放一遍；实况卡片静音循环，并显示 LIVE 标记。</p></div>}
            <Button size="sm" variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}><ImagePlus className="h-3.5 w-3.5" />添加图片、视频或附件</Button>
            <input ref={fileRef} type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" multiple className="hidden" onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) void addAssets(event.id, files).catch(error => window.alert(error instanceof Error ? error.message : "素材添加失败，请重试。")); e.target.value = ""; }} />
            <input ref={replaceRef} type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; const target = replaceTarget.current; e.target.value = ""; if (file && target) { if (file.size > 25 * 1024 * 1024) { window.alert("单个文件不能超过 25 MB。"); return; } void replaceAsset(target.id, file).then(() => setPreviewAsset(null)).catch(error => window.alert(error instanceof Error ? error.message : "替换失败，已保留原件。")); } }} />
          </div>
          {attachments.length > 0 && <div><div className="mb-1.5 flex items-center justify-between text-xs font-medium"><span>文档与附件</span><span className="font-normal text-muted-foreground">{attachments.length} 个</span></div><div className="space-y-1.5">{attachments.map((asset) => <div key={asset.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><button type="button" onClick={() => setPreviewAsset(asset)} className="min-w-0 flex-1 text-left"><span className="block truncate text-[11px] font-medium">{asset.name}</span><span className="text-[9px] text-muted-foreground">{formatBytes(asset.size)}</span></button><button type="button" onClick={() => chooseReplacement(asset)} className="rounded p-1 text-muted-foreground hover:bg-secondary" title="原位替换"><RefreshCw className="h-3 w-3" /></button><button type="button" onClick={() => void downloadAsset(asset.id)} className="rounded p-1 text-muted-foreground hover:bg-secondary" title="下载"><Download className="h-3 w-3" /></button><button type="button" onClick={() => { if (window.confirm(`移除“${asset.name}”？`)) void removePhoto(event.id, asset.id); }} className="rounded p-1 text-destructive hover:bg-destructive/10" title="移除"><Trash2 className="h-3 w-3" /></button></div>)}</div></div>}
          <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg border bg-background p-2.5"><CalendarDays className="mb-1 h-3.5 w-3.5 text-muted-foreground" /><span className="block text-[10px] text-muted-foreground">画布位置</span><strong className="mt-0.5 block font-medium">{Math.round(event.x)}, {Math.round(event.y)}</strong></div><div className="rounded-lg border bg-background p-2.5"><MapPin className="mb-1 h-3.5 w-3.5 text-muted-foreground" /><span className="block text-[10px] text-muted-foreground">卡片尺寸</span><strong className="mt-0.5 block font-medium">{Math.round(event.width)} × {Math.round(event.height)}</strong></div></div>
          <Button size="sm" variant="secondary" className="w-full" onClick={focusSelected}><Camera className="h-3.5 w-3.5" />定位到卡片</Button>
        </div>
        <div className="grid shrink-0 grid-cols-3 gap-1.5 border-t bg-muted/40 p-3 pb-[max(12px,env(safe-area-inset-bottom))]"><Button size="sm" variant="secondary" className="px-2" onClick={() => openEditEvent(event.id)}><Edit3 className="h-3.5 w-3.5" />编辑</Button><Button size="sm" variant="secondary" className="px-2" onClick={() => void duplicateEvent(event.id)}><Copy className="h-3.5 w-3.5" />复制</Button><DeleteRecordButton record={event} className="px-2" onDeleted={onClose}/></div>
      </aside>
      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogContent className="w-[min(880px,calc(100vw-32px))]">
          {previewAsset && <>
            <DialogHeader><DialogTitle className="pr-8 truncate">{previewAsset.name}</DialogTitle><DialogDescription>{formatBytes(previewAsset.size)} · {previewAsset.type || "未知类型"} · 原位替换会保留素材 ID 和事件关联</DialogDescription></DialogHeader>
            <div className="grid max-h-[65vh] min-h-56 place-items-center overflow-auto bg-slate-950/95 p-4">
              {previewKind === "image" && <img src={previewUrl} alt={previewAsset.name} className="max-h-[60vh] max-w-full rounded object-contain" />}
              {previewKind === "video" && <video src={previewUrl} controls autoPlay className="max-h-[60vh] max-w-full rounded" />}
              {previewKind !== "image" && previewKind !== "video" && (previewAsset.type === "application/pdf" || previewAsset.type.startsWith("text/") || /\.(txt|md|csv)$/i.test(previewAsset.name)) ? <iframe src={previewUrl} title={previewAsset.name} className="h-[58vh] w-full rounded bg-white" /> : <div className="text-center text-slate-300"><FileText className="mx-auto mb-3 h-12 w-12" /><p className="text-sm">此格式暂不支持浏览器内预览，可下载后使用本机应用打开。</p></div>}
            </div>
            <DialogFooter><Button variant="secondary" onClick={() => chooseReplacement(previewAsset)}><RefreshCw className="h-4 w-4" />替换文件</Button><Button variant="secondary" onClick={() => void downloadAsset(previewAsset.id)}><Download className="h-4 w-4" />下载</Button><Button onClick={() => setPreviewAsset(null)}>关闭</Button></DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
    </>
  );
}
