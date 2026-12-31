import { hiddenEvent } from "../lib/eventPolicy";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArtDesk } from "./ArtDesk";
import { ArtScene } from "./ArtScene";
import { ArtLibrary, portableArt, useArtLibrary } from "./ArtLibrary";
import { themes as artThemes, preset as artPreset, type Art } from "../lib/axisArt";
import { MemorySettings, memoryModes } from "../features/timeline/MemorySettings";
import type { MemoryLayout, TimelineEvent, ImportantEventRecord } from "../types";
import { Check, Copy, Palette, Plus, Save, Star, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { PresentationRecord, PresentationTheme } from "../types";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import "./panelLandscape.css";
import {
  memoryLayout, PRESENTATION_PRESETS, applyAxisArt, applyPresentationPreset, blankPresentation, isHexColor, normalizePresentation,
  presentationSwatch, presentationsForTimeline, resolvePresentationForTimeline,
} from "../lib/presentationSchemes";

interface Props {
  open: boolean;
  artShortcut?: boolean;
  memoryOverride?: MemoryLayout | null;
  onSaved: () => void;
  showSavedArt: (id:string) => void;
  openItem: (id:string,source?:"event"|"important") => void;
  visibleEvents: TimelineEvent[];
  important: ImportantEventRecord[];
  onOpenChange: (open: boolean) => void;
  /** Receives a cloned, normalized draft for live canvas preview; never mutates a saved scheme. */
  onPreview?: (draft: PresentationRecord | null) => void;
}

const themes: Array<[PresentationTheme, string]> = [["rainbow", "自动彩虹"], ["ocean", "海洋蓝"], ["forest", "森林绿"], ["sunset", "暮色暖橙"], ["mono", "中性灰"]];
const field = "h-9 w-full rounded-lg border bg-background px-2 text-xs font-normal outline-none focus:ring-2 focus:ring-ring";
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function PresentationDialog({ open, onOpenChange, onPreview, artShortcut, visibleEvents, important, memoryOverride, onSaved, showSavedArt, openItem }: Props) {
  const [panel, setPanel] = useState<"design" | "import" | "legacy" | null>(null);
  const library = useArtLibrary(open && panel === "import");
  const store = useAppStore();
  const { presentations, activePresentationId, selectPresentation, updatePresentation, savePresentation, deletePresentation, theme: appTheme, presentationDefaults, setDefaultPresentation, activeCollectionId, activeTimelineViewId, activeWorkspaceId, timelineOrientation, events, eventCategories, assets } = store;
  const available = useMemo(() => presentationsForTimeline(presentations, activeCollectionId, activeTimelineViewId), [presentations, activeCollectionId, activeTimelineViewId]);
  const active = resolvePresentationForTimeline(presentations, activePresentationId, presentationDefaults, activeCollectionId, activeTimelineViewId);
  const fallbackLayout = active?.display?.layout ?? timelineOrientation;
  const [draft, setDraft] = useState<PresentationRecord | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saveAsName, setSaveAsName] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;

  useEffect(() => {
    if (!open) { setPanel(null); setDraft(null); setIsNew(false); setSaveAsName(""); setNotice(""); return; }
    if (!active) return;
    const normalized = normalizePresentation(clone(active), timelineOrientation);
    if (!draft && memoryOverride !== undefined) normalized.display!.memory = memoryOverride ?? undefined;
    const startArt = artShortcut && !draft && !normalized.display?.art;
    setDraft(startArt ? applyPresentationPreset(normalized, "art", timelineOrientation) : normalized); setIsNew(false); setNotice(""); setSaveAsName("");
    if (active.id !== activePresentationId) void selectPresentation(active.id);
    // activePresentationId is the explicit scheme-switch trigger; other store updates must not reset typed drafts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activePresentationId, activeCollectionId, activeTimelineViewId]);

  useEffect(() => {
    previewRef.current?.(open ? draft : null);
    return () => { if (open) previewRef.current?.(null); };
  }, [open, draft]);

  if (!active) return null;
  const saved = draft && !isNew ? presentations.find(item => item.id === draft.id) : null;
  const savedNormalized = saved ? normalizePresentation(saved, timelineOrientation) : null;
  const dirty = !!draft && (isNew || !savedNormalized || draft.name !== savedNormalized.name || JSON.stringify(draft.display) !== JSON.stringify(savedNormalized.display) || draft.theme !== savedNormalized.theme || draft.cardStyle !== savedNormalized.cardStyle || draft.fontFamily !== savedNormalized.fontFamily || draft.accentColor !== savedNormalized.accentColor);
  const collectionEvents = events.filter(event => !hiddenEvent(event) && event.collectionId === activeCollectionId);
  const defaultId = presentationDefaults[activeCollectionId];

  const art = draft?.display?.art;
  function applyArt(value: Art) {
    if (!draft) return;
    const next = applyAxisArt(draft, value, timelineOrientation);
    if (art && value.bg === art.bg && value.photo === art.photo) next.display!.background = draft.display!.background;
    setDraft(next);
    setPanel(null);
    setNotice("");
  }
  function updateDraft(mutator: (next: PresentationRecord) => void) {
    setDraft(prev => { if (!prev) return prev; const next = clone(prev); mutator(next);
      const display = next.display;
      if (display?.art) {
        display.preset = "art";
        display.art.width = display.axis.thickness;
        if (display.background.type === "solid") display.art.bg = display.background.color;
        display.art.photo = display.background.type === "image" ? display.background.imageAssetId : "";
      }
      return next; });
    setNotice("");
  }
  function setDisplay(mutator: (next: PresentationRecord) => void) { updateDraft(next => { next.display = next.display ?? normalizePresentation(next, timelineOrientation).display!; mutator(next); }); }
  function switchScheme(id: string) {
    if (id === active.id) {
      setDraft(normalizePresentation(clone(active), timelineOrientation));
      setIsNew(false); setNotice(""); setSaveAsName(""); return;
    }
    void selectPresentation(id);
  }
  function newScheme() {
    setDraft(blankPresentation("我的展示方案", timelineOrientation, activeCollectionId, activeTimelineViewId));
    setIsNew(true); setSaveAsName(""); setNotice("新方案尚未保存，调整后可保存或另存。");
  }
  const pendingArt = dirty && !!art;
  const memory = draft?.display?.memory;
  const pendingMemory = dirty && !!(memory || savedNormalized?.display?.memory);
  const pendingApply = pendingMemory || pendingArt;
  const copyOnApply = pendingApply && !isNew && (draft?.builtIn || (art && !savedNormalized?.display?.art) || (memory && !savedNormalized?.display?.memory));
  async function persistCurrent(apply = false) {
    if (!draft || busy) return;
    const copy = apply && copyOnApply;
    const name = copy && (art || memory)
      ? saveAsName.trim() || (draft.name.trim() !== saved?.name ? draft.name.trim() : memory ? memoryModes[memory.mode] : artThemes[art!.theme][1])
      : draft.name.trim();
    if (!name) { setNotice("请先填写方案名称。"); return; }
    setBusy(true);
    try {
      if (isNew || copy) {
        const created = await savePresentation(name, { ...draft, name });
        setNotice(`已创建「${created.name}」，后续修改请点“保存当前方案”。`);
      } else if (draft.builtIn) {
        setNotice("内置方案不可覆盖，请使用“另存为新方案”保留独立副本。");
        return;
      } else {
        const { id: _id, builtIn: _builtIn, createdAt: _createdAt, ...patch } = { ...draft, name };
        await updatePresentation(patch, draft.id);
        setNotice(`已保存当前方案「${name}」。`);
      }
      onSaved();
      if (apply) {
        if (memory) showSavedArt(useAppStore.getState().activePresentationId);
        onOpenChange(false);
      }
    } catch {
      setNotice("保存未成功，草稿已保留。请检查本机存储后重试。");
    } finally { setBusy(false); }
  }
  async function saveAs() {
    if (!draft || busy) return;
    const name = saveAsName.trim() || `${draft.name.trim() || "展示方案"} · 副本`;
    setBusy(true);
    try {
      const created = await savePresentation(name, { ...draft, name });
      setSaveAsName("");
      setNotice(`已另存为新方案「${created.name}」，原方案未被修改。`);
    } finally { setBusy(false); }
  }
  async function duplicate() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const created = await savePresentation(`${draft.name.trim() || "展示方案"} 副本`, draft);
      setNotice(`已复制为「${created.name}」。`);
    } finally { setBusy(false); }
  }
  async function remove() {
    if (!draft || draft.builtIn || isNew || busy) return;
    setBusy(true);
    try { await deletePresentation(draft.id); setNotice("已删除方案，原始事件、图片与时间轴数据未被删除。"); }
    finally { setBusy(false); }
  }
  async function makeDefault() {
    if (!draft || isNew || busy) return;
    setBusy(true);
    try { await setDefaultPresentation(draft.id); setNotice(`已将「${draft.name}」设为当前时间轴的默认展示方案。`); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}>
      <DialogContent className="flex max-h-[calc(100dvh-32px)] w-[min(1080px,calc(100vw-20px))] flex-col" data-presentation-studio>
        <DialogHeader className="presentation-heading shrink-0 max-sm:px-4 max-sm:py-3 max-sm:pr-14">
          <DialogTitle className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" />组件与展示方案</DialogTitle>
          <DialogDescription className="max-sm:hidden">一套时间轴、多个独立展示方案。这里只编辑视觉与展示筛选，不改事件、真实日期、图片文件或方案之外的数据；保存前只在当前画布预览。</DialogDescription>
        </DialogHeader>
        {draft && <select aria-label="快速跳转展示设置" data-design-jump defaultValue=""
          className="mx-4 my-2 min-h-11 shrink-0 rounded-xl border bg-background px-3 text-sm"
          onChange={e => {
            const select = e.currentTarget;
            select.closest("[data-presentation-studio]")?.querySelector('[data-design-anchor="' + select.value + '"], [data-presentation-group="' + select.value + '"]')
              ?.scrollIntoView({ block: "start" });
            select.value = "";
          }}>
          <option value="" disabled>快速跳转到设置…</option>
          <option value="library">我的方案</option>
          <option value="save">另存为新方案</option>
          <option value="manage">命名、保存与默认方案</option>
          <option value="theme">风格与艺术轴</option>
          <option value="layout">展示布局与排列</option>
          <option value="background">背景</option>
          <option value="axis">轴线与刻度</option>
          <option value="card">卡片与文字</option>
          <option value="image">图片</option>
          <option value="content">内容筛选</option>
        </select>}
        {draft && <div className="presentation-panes grid max-h-[72dvh] min-h-0 grid-cols-1 overflow-auto sm:grid-cols-[230px_minmax(0,1fr)] sm:overflow-hidden">
          <aside className="scrollbar-thin sm:overflow-auto border-b bg-muted/35 p-3 sm:border-b-0 sm:border-r">
            <div className="mb-2 flex items-center justify-between px-1"><p data-design-anchor="library" className="text-[10px] font-semibold text-muted-foreground">当前时间轴的展示方案</p><button type="button" data-new-scheme onClick={newScheme} className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-accent"><Plus className="h-3 w-3" />新建</button></div>
            <div className="space-y-1.5">{available.map(item => <div key={item.id} data-scheme-card={item.id} className={`rounded-xl border p-2 transition-colors ${draft.id === item.id && !isNew ? "border-primary bg-accent" : "bg-card hover:bg-secondary/60"}`}>
              <button type="button" data-preset-id={item.id} className="flex w-full items-center gap-2 text-left" onClick={() => switchScheme(item.id)}>
                <span className="h-9 w-12 shrink-0 rounded-md border shadow-inner" style={presentationSwatch(normalizePresentation(item, timelineOrientation))} />
                <span className="min-w-0 flex-1"><strong className="block truncate text-xs">{item.name}</strong><span className="text-[10px] text-muted-foreground">{item.builtIn ? "内置" : defaultId === item.id ? "默认 · 自定义" : "自定义"} · {item.display ? PRESENTATION_PRESETS.find(preset => preset.id === item.display?.preset)?.label ?? "自定义" : "经典"}</span></span>
                {draft.id === item.id && !isNew && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
              {!item.builtIn && <div className="mt-1 flex items-center justify-between"> <button type="button" data-delete-preset={item.id} disabled={busy} onClick={() => void deletePresentation(item.id)} className="flex items-center gap-1 text-[10px] text-destructive"><Trash2 className="h-3 w-3" />删除</button><span className="text-[9px] text-muted-foreground">仅此时间轴</span></div>}
            </div>)}</div>
            {isNew && <div className="mt-2 rounded-lg border border-dashed border-primary/50 bg-accent/60 p-2 text-[10px] text-primary">新方案草稿 · 尚未保存</div>}
            <div data-design-anchor="save" className="mt-4 border-t pt-3">
              <label className="grid gap-1.5 text-[10px] font-semibold text-muted-foreground">另存为新方案的名称<input data-preset-name data-save-as-name value={saveAsName} onChange={event => setSaveAsName(event.target.value)} placeholder="留空则自动加“副本”" className={`${field} mt-1`} /></label>
              <Button data-save-as-presentation data-save-preset size="sm" variant="secondary" className="mt-2 w-full" disabled={busy} onClick={() => void saveAs()}><Copy className="h-3.5 w-3.5" />另存为新方案</Button>
              <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">另存会新建独立方案并切换过去，不会覆盖正在调整的原方案。</p>
            </div>
          </aside>
          <div className="scrollbar-thin space-y-4 sm:overflow-auto p-4 sm:p-5">
            <div data-design-anchor="manage" className="flex flex-wrap items-start gap-2">
              <div className="min-w-[170px] flex-1"><label className="grid gap-1.5 text-xs font-medium">方案名称<input data-presentation-name value={draft.name} maxLength={60} onChange={event => updateDraft(next => { next.name = event.target.value; })} className={field} /></label>
                <p className="mt-1.5 text-[10px] text-muted-foreground">{isNew ? "新方案" : draft.builtIn ? "内置方案 · 不可覆盖，可另存副本" : `自定义方案 · ${dirty ? "有未保存修改" : "已保存"}`} {!isNew && defaultId === draft.id && <span data-default-badge className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">默认</span>}</p></div>
              <div className="flex flex-wrap gap-1.5 pt-5">
                <Button data-save-presentation size="sm" disabled={busy || (!isNew && draft.builtIn)} onClick={() => void persistCurrent()}><Save className="h-3.5 w-3.5" />{isNew ? "创建并保存" : "保存当前方案"}</Button>
                <Button data-duplicate-presentation size="sm" variant="secondary" disabled={busy} onClick={() => void duplicate()}><Copy className="h-3.5 w-3.5" />复制</Button>
                <Button data-default-presentation size="sm" variant="secondary" disabled={busy || isNew || pendingMemory || defaultId === draft.id} onClick={() => void makeDefault()}><Star className="h-3.5 w-3.5" />{defaultId === draft.id ? "当前默认" : "设为默认"}</Button>
                {!draft.builtIn && !isNew && <Button data-delete-presentation size="sm" variant="ghost" disabled={busy} onClick={() => void remove()} className="text-destructive"><Trash2 className="h-3.5 w-3.5" />删除</Button>}
              </div>
            </div>
            {notice && <p data-presentation-notice role="status" className="rounded-lg border bg-secondary/60 px-3 py-2 text-xs">{notice}</p>}

            <section data-presentation-group="theme" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">风格模板与视觉主题</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{PRESENTATION_PRESETS.map(preset => <button type="button" key={preset.id} data-preset-style={preset.id} title={preset.description} onClick={() => { setDraft(applyPresentationPreset(draft, preset.id, timelineOrientation)); setNotice(""); }} className={`rounded-lg border p-2 text-left text-[11px] ${draft.display?.preset === preset.id ? "border-primary bg-accent text-accent-foreground" : "bg-background hover:bg-secondary"}`}><strong>{preset.label}</strong><span className="mt-0.5 block text-[9px] leading-relaxed opacity-70">{preset.description}</span></button>)}</div>
              {art && <div className="mt-3 grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-2">
                <div className="pointer-events-none self-center overflow-hidden rounded-lg" aria-hidden="true" aria-label="艺术轴效果示例">
                  <ArtScene art={art} items={[]} selected="" select={()=>{}} edit={false} change={()=>{}} assets={draft.display?.content.showImages===false?{}:store.assetUrls} sample={[]}/>
                </div>
                <div className="grid content-center gap-2 text-xs">
                  <label>艺术风格<select className={field} data-art-theme value={art.theme} onChange={e=>applyArt(artPreset(Number(e.target.value)))}>
                    {artThemes.map(([icon,label],i)=><option key={label} value={i}>{icon} {label}</option>)}
                  </select></label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" data-art-design onClick={()=>setPanel("design")}>调整艺术轴</Button>
                    <Button size="sm" variant="secondary" data-art-import onClick={()=>setPanel("import")}>从方案库导入</Button>
                    <Button size="sm" variant="ghost" data-legacy-art onClick={()=>setPanel("legacy")}>管理旧版艺术轴</Button>
                  </div>
                  <p className="leading-relaxed text-muted-foreground">示例展示沉浸效果。时间轴保留日期位置，应用线条材质、渐变和节点。自绘路径等形状在沉浸播放中呈现。</p>
                </div>
              </div>}
              <div className="mt-3 grid grid-cols-5 gap-2">{themes.map(([value, label]) => <button type="button" data-theme-option={value} key={value} onClick={() => updateDraft(next => { next.theme = value;
                if (next.display?.art) {
                  delete next.display.art;
                  next.display.background = { type: "theme" };
                  next.display.axis = normalizePresentation({ ...next, display: undefined }).display!.axis;
                }
                if (next.display) next.display.preset = "custom"; })} className={`rounded-lg border p-2 text-[10px] ${!art && draft.theme === value ? "border-primary bg-accent text-accent-foreground" : "bg-background hover:bg-secondary"}`}><span className={`mx-auto mb-1.5 block h-2 rounded-full theme-swatch-${value}`} />{label}</button>)}</div>
              <div className="mt-3 grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">卡片样式<select data-pres-card value={draft.cardStyle} onChange={event => updateDraft(next => { next.cardStyle = event.target.value as PresentationRecord["cardStyle"]; next.display && (next.display.preset = "custom"); })} className={field}><option value="elevated">悬浮卡片</option><option value="outline">轻盈描边</option><option value="editorial">画报竖排</option></select></label><label className="grid gap-1.5 text-xs font-medium">字体<select data-pres-font value={draft.fontFamily} onChange={event => updateDraft(next => { next.fontFamily = event.target.value as PresentationRecord["fontFamily"]; next.display && (next.display.preset = "custom"); })} className={field}><option value="sans">现代无衬线</option><option value="editorial">书刊衬线</option><option value="rounded">圆润人文</option></select></label></div>
              <div data-design-anchor="layout" className="mt-3 grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">强调色<div className="flex gap-2"><input data-pres-color type="color" value={draft.accentColor} onChange={event => updateDraft(next => { next.accentColor = event.target.value; next.display && (next.display.preset = "custom"); })} className="h-9 w-12 cursor-pointer rounded-md border bg-background p-1" /><input value={draft.accentColor} onChange={event => { if (isHexColor(event.target.value)) updateDraft(next => { next.accentColor = event.target.value; next.display && (next.display.preset = "custom"); }); }} className={`${field} min-w-0 flex-1`} /></div></label><label className="grid gap-1.5 text-xs font-medium">展示布局<select data-display-layout value={memory?.mode ?? draft.display?.layout ?? timelineOrientation} onChange={event => {
                const mode = event.target.value;
                setDisplay(next => {
                  if (mode === "horizontal" || mode === "vertical") {
                    delete next.display!.memory;
                    next.display!.layout = mode;
                  } else next.display!.memory = memoryLayout(mode as MemoryLayout["mode"],next.display!.memory);
                });
              }} className={field}><option value="horizontal">横向时间轴</option><option value="vertical">纵向时间轴</option>
                {Object.entries(memoryModes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
              </select></label></div>
              {memory && <MemorySettings value={memory} change={value=>setDisplay(next=>{next.display!.memory=value;})}/>}
            </section>

            <section data-presentation-group="background" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">背景</h3>
              <label className="grid gap-1.5 text-xs font-medium">背景样式<select data-display-background value={draft.display?.background.type ?? "theme"} onChange={event => setDisplay(next => { const kind = event.target.value; if (kind === "solid") next.display!.background = { type: "solid", color: "#f3eee3" }; else if (kind === "gradient") next.display!.background = { type: "gradient", from: "#fff8f0", to: "#f4d9c7", angle: 135 }; else if (kind === "image") next.display!.background = { type: "image", imageAssetId: assets.find(asset => asset.kind === "image")?.id ?? "", overlay: 0.25 }; else next.display!.background = { type: "theme" }; })} className={field}><option value="theme">跟随视觉主题</option><option value="solid">纯色背景</option><option value="gradient">渐变背景</option><option value="image">自定义背景图片</option></select></label>
              {draft.display?.background.type === "solid" && <label className="mt-3 flex items-center gap-2 text-xs">底色<input data-bg-color type="color" value={draft.display.background.color} onChange={event => setDisplay(next => { if (next.display!.background.type === "solid") next.display!.background.color = event.target.value; })} className="h-8 w-14 rounded border bg-background p-1" /></label>}
              {draft.display?.background.type === "gradient" && <div className="mt-3 flex flex-wrap items-end gap-3"><label className="text-xs">起始色<input data-bg-from type="color" value={draft.display.background.from} onChange={event => setDisplay(next => { if (next.display!.background.type === "gradient") next.display!.background.from = event.target.value; })} className="ml-1 h-8 w-10 rounded border bg-background p-1" /></label><label className="text-xs">结束色<input data-bg-to type="color" value={draft.display.background.to} onChange={event => setDisplay(next => { if (next.display!.background.type === "gradient") next.display!.background.to = event.target.value; })} className="ml-1 h-8 w-10 rounded border bg-background p-1" /></label><label className="text-xs">角度<input data-bg-angle type="number" min="0" max="360" value={draft.display.background.angle} onChange={event => setDisplay(next => { if (next.display!.background.type === "gradient") next.display!.background.angle = Math.max(0, Math.min(360, Number(event.target.value) || 0)); })} className={`${field} ml-1 w-16`} /></label></div>}
              {draft.display?.background.type === "image" && <div className="mt-3 grid gap-2"><label className="grid gap-1 text-xs">图片素材<select data-bg-image value={draft.display.background.imageAssetId} onChange={event => setDisplay(next => { if (next.display!.background.type === "image") next.display!.background.imageAssetId = event.target.value; })} className={field}><option value="">请选择已上传的图片</option>{assets.filter(asset => asset.kind === "image").map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label><label className="flex items-center gap-2 text-xs">遮罩强度<input data-bg-overlay type="range" min="0" max="0.8" step="0.05" value={draft.display.background.overlay} onChange={event => setDisplay(next => { if (next.display!.background.type === "image") next.display!.background.overlay = Number(event.target.value); })} className="flex-1 accent-[hsl(var(--primary))]" /></label>{!assets.some(asset => asset.kind === "image") && <p className="text-[10px] text-muted-foreground">当前还没有可用图片素材，可先回到编辑模式为事件添加图片。</p>}</div>}
            </section>

            <section data-presentation-group="axis" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">时间轴线条与日期标记</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="grid gap-1 text-xs">轴颜色<input data-axis-color type="color" value={draft.display?.axis.color || art?.stops[0].color || draft.accentColor} onChange={event => setDisplay(next => { next.display!.axis.color = event.target.value;
                  if (next.display!.art) {
                    next.display!.art.palette = 0;
                    next.display!.art.stops[0].color = event.target.value;
                  } })} className="h-9 w-full rounded-md border bg-background p-1" /></label>
                <label className="grid gap-1 text-xs">线条粗细 <span className="text-muted-foreground">{draft.display?.axis.thickness}px</span><input data-axis-thickness type="range" min="1" max={art ? 36 : 24} value={draft.display?.axis.thickness} onChange={event => setDisplay(next => { next.display!.axis.thickness = Number(event.target.value); })} className="h-9 accent-[hsl(var(--primary))]" /></label>
                <label className="grid gap-1 text-xs">节点样式<select data-axis-node value={draft.display?.axis.nodeStyle} onChange={event => setDisplay(next => { if (next.display!.art) next.display!.art.node.marker = event.target.value === "diamond" ? 1 : 0;
                  next.display!.axis.nodeStyle = event.target.value as "circle" | "ring" | "diamond"; })} className={field}><option value="circle">圆点</option><option value="ring">空心环</option><option value="diamond">菱形</option></select></label>
                <label className="grid gap-1 text-xs">刻度样式<select data-axis-tick value={draft.display?.axis.tickStyle} onChange={event => setDisplay(next => { next.display!.axis.tickStyle = event.target.value as "full" | "short" | "minimal"; })} className={field}><option value="full">完整</option><option value="short">短刻度</option><option value="minimal">极简</option></select></label>
                <label className="grid gap-1 text-xs sm:col-span-2">今天标记<select data-axis-today value={draft.display?.axis.todayStyle} onChange={event => setDisplay(next => { next.display!.axis.todayStyle = event.target.value as "pill" | "line" | "hidden"; })} className={field}><option value="pill">日期胶囊 + 细线</option><option value="line">仅细线 / 行线</option><option value="hidden">此次展示隐藏</option></select></label>
              </div>
            </section>

            <section data-presentation-group="card" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">事件卡片</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="grid gap-1 text-xs">卡片底色<input data-card-background type="color" value={draft.display?.card.background || "#ffffff"} onChange={event => setDisplay(next => { next.display!.card.background = event.target.value; })} className="h-9 rounded-md border bg-background p-1" /></label>
                <label className="grid gap-1 text-xs">圆角 <span className="text-muted-foreground">{draft.display?.card.radius}px</span><input data-pres-radius data-card-radius type="range" min="0" max="32" value={draft.display?.card.radius ?? draft.radius} onChange={event => setDisplay(next => { next.display!.card.radius = Number(event.target.value); next.radius = next.display!.card.radius; })} className="h-9 accent-[hsl(var(--primary))]" /></label>
                <label className="grid gap-1 text-xs">阴影<select data-pres-shadow data-card-shadow value={draft.display?.card.shadow ?? draft.shadow} onChange={event => setDisplay(next => { next.display!.card.shadow = event.target.value as PresentationRecord["shadow"]; next.shadow = next.display!.card.shadow; })} className={field}><option value="none">无阴影</option><option value="soft">轻柔</option><option value="strong">明显</option></select></label>
                <label className="grid gap-1 text-xs">边框<select data-card-border value={draft.display?.card.border} onChange={event => setDisplay(next => { next.display!.card.border = event.target.value as "none" | "subtle" | "strong"; })} className={field}><option value="none">无边框</option><option value="subtle">轻盈细边</option><option value="strong">强调边框</option></select></label>
                <label className="grid gap-1 text-xs">展示密度<select data-pres-density data-card-density value={draft.display?.card.density ?? draft.density} onChange={event => setDisplay(next => { next.display!.card.density = event.target.value as PresentationRecord["density"]; next.density = next.display!.card.density; })} className={field}><option value="compact">紧凑</option><option value="balanced">均衡</option><option value="airy">舒展</option></select></label>
                <label className="grid gap-1 text-xs sm:col-span-2">纵向卡片间距 <span className="text-muted-foreground">{draft.display?.card.gap}px</span><input data-card-gap type="range" min="4" max="40" value={draft.display?.card.gap} onChange={event => setDisplay(next => { next.display!.card.gap = Number(event.target.value); })} className="h-9 accent-[hsl(var(--primary))]" /></label>
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">横向保留每张卡片已保存的位置；间距密集度通过卡片内边距体现，纵向同时应用以上间距。</p>
            </section>

            <section data-presentation-group="image" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">图片展示</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <label className="grid gap-1 text-xs">图片比例<select data-image-ratio value={draft.display?.image.ratio} onChange={event => setDisplay(next => { next.display!.image.ratio = event.target.value as "auto" | "square" | "landscape" | "portrait"; })} className={field}><option value="auto">跟随原图</option><option value="square">方形 1:1</option><option value="landscape">横幅 16:10</option><option value="portrait">竖幅 3:4</option></select></label>
                <label className="grid gap-1 text-xs">图片尺寸<select data-image-size value={draft.display?.image.size} onChange={event => setDisplay(next => { next.display!.image.size = event.target.value as "small" | "medium" | "large"; })} className={field}><option value="small">小</option><option value="medium">中</option><option value="large">大</option></select></label>
                <label className="grid gap-1 text-xs">排列方式<select data-image-fit value={draft.display?.image.fit} onChange={event => setDisplay(next => { next.display!.image.fit = event.target.value as "auto" | "cover" | "contain"; })} className={field}><option value="auto">跟随原布局</option><option value="cover">满幅裁切</option><option value="contain">完整适应</option></select></label>
                <label className="grid gap-1 text-xs">图片密度<select data-image-density value={draft.display?.image.density} onChange={event => setDisplay(next => { next.display!.image.density = event.target.value as PresentationRecord["density"]; })} className={field}><option value="compact">紧凑</option><option value="balanced">均衡</option><option value="airy">留白</option></select></label>
                <label className="grid gap-1 text-xs">图片圆角 <span className="text-muted-foreground">{draft.display?.image.radius}px</span><input data-image-radius type="range" min="0" max="48" value={draft.display?.image.radius} onChange={event => setDisplay(next => { next.display!.image.radius = Number(event.target.value); })} className="h-9 accent-[hsl(var(--primary))]" /></label>
              </div>
            </section>

            <section data-presentation-group="content" className="rounded-xl border bg-muted/20 p-3">
              <h3 className="mb-2 text-xs font-semibold">内容筛选 <span className="font-normal text-muted-foreground">· 只影响此展示方案的呈现</span></h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="grid gap-1 text-xs">按分类<select data-content-category-mode value={draft.display?.content.categoryMode} onChange={event => setDisplay(next => { next.display!.content.categoryMode = event.target.value as "all" | "include" | "exclude"; if (next.display!.content.categoryMode === "all") next.display!.content.categoryIds = []; })} className={field}><option value="all">全部分类</option><option value="include">只展示勾选分类</option><option value="exclude">隐藏勾选分类</option></select></label>{draft.display?.content.categoryMode !== "all" && <div className="mt-2 flex flex-wrap gap-1.5">{eventCategories.map(category => { const checked = draft.display?.content.categoryIds.includes(category.id); return <button type="button" key={category.id} data-category-option={category.id} aria-pressed={checked} onClick={() => setDisplay(next => { const list = next.display!.content.categoryIds; next.display!.content.categoryIds = list.includes(category.id) ? list.filter(id => id !== category.id) : [...list, category.id]; })} className={`rounded-full border px-2 py-1 text-[10px] ${checked ? "border-primary bg-primary/10 text-primary" : "bg-background"}`}>{checked ? "✓ " : ""}{category.name}</button>; })}</div>}</div>
                <div><label className="grid gap-1 text-xs">按事件<select data-content-event-mode value={draft.display?.content.eventMode} onChange={event => setDisplay(next => { next.display!.content.eventMode = event.target.value as "all" | "include" | "exclude"; if (next.display!.content.eventMode === "all") next.display!.content.eventIds = []; })} className={field}><option value="all">全部事件</option><option value="include">只展示勾选事件</option><option value="exclude">隐藏勾选事件</option></select></label>{draft.display?.content.eventMode !== "all" && <div className="scrollbar-thin mt-2 max-h-28 space-y-1 overflow-auto rounded-lg border bg-background p-1.5">{collectionEvents.map(event => { const checked = draft.display?.content.eventIds.includes(event.id); return <label key={event.id} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[10px] hover:bg-secondary"><input type="checkbox" data-event-option={event.id} checked={checked} onChange={() => setDisplay(next => { const list = next.display!.content.eventIds; next.display!.content.eventIds = list.includes(event.id) ? list.filter(id => id !== event.id) : [...list, event.id]; })} /><span className="truncate">{event.title}</span></label>; })}</div>}</div>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs"><label className="flex items-center gap-1.5"><input data-show-description type="checkbox" checked={draft.display?.content.showDescription ?? true} onChange={event => setDisplay(next => { next.display!.content.showDescription = event.target.checked; })} />展示事件描述</label><label className="flex items-center gap-1.5"><input data-show-date type="checkbox" checked={draft.display?.content.showDate ?? true} onChange={event => setDisplay(next => { next.display!.content.showDate = event.target.checked; })} />展示日期</label><label className="flex items-center gap-1.5"><input data-show-images type="checkbox" checked={draft.display?.content.showImages ?? true} onChange={event => setDisplay(next => { next.display!.content.showImages = event.target.checked; })} />展示图片</label></div>
            </section>
          </div>
        </div>}
        <DialogFooter className="presentation-actions shrink-0 max-sm:px-3 max-sm:py-3">
          {pendingApply ? <>
            <span className="mr-auto text-xs text-muted-foreground max-sm:hidden">
              {copyOnApply ? "将创建独立展示方案，原方案保持不变。" : isNew ? "将创建并应用新方案。" : "将更新当前展示方案。"}
            </span>
            <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>取消</Button>
            <Button data-apply-art={pendingArt || undefined} data-apply-memory={pendingMemory || undefined} disabled={busy} onClick={() => void persistCurrent(true)}>
              {busy ? "正在保存…" : copyOnApply ? "另存并应用到时间轴" : "保存并应用到时间轴"}
            </Button>
          </> : <>
            <span className="mr-auto text-[10px] text-muted-foreground max-sm:hidden">关闭时仅保留已保存的修改。当前应用外观：{appTheme === "dark" ? "深色" : "浅色"} · {activeWorkspaceId ? "已关联当前工作区的时间轴" : ""}</span><Button onClick={() => onOpenChange(false)}>完成并返回画布</Button>
          </>}
        </DialogFooter>
      </DialogContent>
      {art && panel === "design" && <ArtDesk initialArt={art} onApply={applyArt} events={visibleEvents} important={important} content={draft?.display?.content} close={()=>setPanel(null)} openItem={openItem}/>}
      {panel === "legacy" && draft && <ArtDesk events={visibleEvents} important={important} content={draft.display?.content} close={()=>setPanel(null)}
        openItem={(id,source)=>{onOpenChange(false); openItem(id,source);}}
        onShow={async entry=>{
          const saved = await savePresentation(entry.name, applyAxisArt(draft, entry.art, timelineOrientation));
          onOpenChange(false);
          showSavedArt(saved.id);
        }}/>}
      {panel === "import" && <ArtLibrary {...library} close={()=>setPanel(null)} select={entry=>{
        applyArt(entry.source === activeCollectionId ? entry.art : portableArt(entry.art));
        setNotice("已导入独立样式，原艺术轴保持不变。");
      }}/>}
    </Dialog>
  );
}
