import {TodayControl} from "./TodayControl";
import { AgeBook } from "./AgeBook";
import { useState } from "react";
import { CalendarRange, Clock3, Hand, Layers3, LayoutGrid, Minus, Palette, PencilLine, Plus, Repeat2, SlidersHorizontal, Star, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { importantKindLabels } from "../../importantEvents";
import type { EventCategoryRecord, ImportantEventKind, PresentationRecord, TimelineOrientation, TimelineViewRecord } from "../../types";

export type TimelineInteractionMode = "browse" | "edit";

interface Props {
  mode: TimelineInteractionMode;
  onModeChange: (mode: TimelineInteractionMode) => void;
  timelineViews: TimelineViewRecord[];
  activeViewId: string;
  onViewChange: (id: string) => void;
  orientation: TimelineOrientation;
  onOrientationChange: (orientation: TimelineOrientation) => void;
  categories: EventCategoryRecord[];
  categoryFilter: string;
  onCategoryFilterChange: (id: string) => void;
  eventScope: "all" | "regular" | "important";
  onEventScopeChange: (scope: "all" | "regular" | "important") => void;
  dateScope: "all" | "past" | "future";
  onDateScopeChange: (scope: "all" | "past" | "future") => void;
  onManageEvents: () => void;
  importantKind: "all" | ImportantEventKind;
  onImportantKindChange: (kind: "all" | ImportantEventKind) => void;
  importantVisibility: { rail: boolean; anchored: boolean };
  onImportantVisibilityChange: (layer: "rail" | "anchored", visible: boolean) => void;
  fixedCardZoom: boolean;
  onFixedCardZoomChange: (enabled: boolean) => void;
  presentations: PresentationRecord[];
  activePresentationId: string;
  onPresentationChange: (id: string) => void;
  timeAdjustMode: boolean;
  onTimeAdjustModeChange: (enabled: boolean) => void;
  continuousAdd: boolean;
  onContinuousAddChange: (enabled: boolean) => void;
  onAddEvent: () => void;
  onOpenCardLibrary: () => void;
  onLocateToday: (days:number) => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onOpenPresentation: () => void;
  onEnterShowcase: () => void;
  onEnterOverview: () => void;
  artButton: React.ReactNode;
  onOpenTimelineViews: () => void;
  onOpenImportantEvents: () => void;
}

export function MobileTimelineControls(props: Props) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const editing = props.mode === "edit";

  return <>
    <div data-mobile-timeline-toolbar className="mobile-timeline-toolbar relative z-40 flex h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b bg-card px-2">
      <div className="flex h-9 shrink-0 items-center rounded-lg border bg-background p-0.5" role="group" aria-label="时间线触控模式">
        <button type="button" data-mobile-mode="browse" aria-pressed={!editing} onClick={() => props.onModeChange("browse")} className={`flex h-8 items-center gap-1 rounded-md px-2 text-[10px] font-medium ${!editing ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}><Hand className="h-3.5 w-3.5"/>浏览</button>
        <button type="button" data-mobile-mode="edit" aria-pressed={editing} onClick={() => props.onModeChange("edit")} className={`flex h-8 items-center gap-1 rounded-md px-2 text-[10px] font-medium ${editing ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}><PencilLine className="h-3.5 w-3.5"/>编辑</button>
      </div>
      <AgeBook compact/><button type="button" data-mobile-tools-toggle onClick={() => setToolsOpen(true)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-[11px] font-medium text-muted-foreground"><SlidersHorizontal className="h-3.5 w-3.5"/>设置</button>
      {props.artButton}
      <button type="button" data-mobile-enter-overview className="flex h-9 shrink-0 items-center gap-1 rounded-lg border bg-background px-2.5 text-[11px] font-medium text-primary" onClick={props.onEnterOverview}><span aria-hidden="true">⤢</span>全览</button>
      <button type="button" data-mobile-enter-showcase className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-[11px] font-medium text-primary" onClick={props.onEnterShowcase}><Palette className="h-3.5 w-3.5"/>展示模式</button>
      <button type="button" className="h-10 shrink-0 rounded-lg bg-secondary px-3 text-xs font-medium" onClick={() => props.onOrientationChange("vertical")}>竖向</button>
      <Button data-mobile-add-event size="sm" onClick={props.onAddEvent} className="h-9 shrink-0 px-2.5"><Plus className="h-3.5 w-3.5"/>新增</Button>
      <Button data-mobile-open-card-library size="sm" variant="secondary" onClick={props.onOpenCardLibrary} className="h-9 shrink-0 px-2.5"><LayoutGrid className="h-3.5 w-3.5"/>素材箱</Button>
      <TodayControl locate={props.onLocateToday}/>
      <div className="flex h-9 shrink-0 items-center overflow-hidden rounded-lg border bg-background">
        <button type="button" className="grid h-8 w-8 place-items-center text-muted-foreground" onClick={props.onZoomOut} title="缩小" aria-label="缩小"><Minus className="h-3.5 w-3.5"/></button>
        <span className="h-5 w-px bg-border"/>
        <button type="button" className="grid h-8 w-8 place-items-center text-muted-foreground" onClick={props.onZoomIn} title="放大" aria-label="放大"><Plus className="h-3.5 w-3.5"/></button>
      </div>
      <select aria-label="切换时间线视图" value={props.activeViewId} onChange={(event) => props.onViewChange(event.target.value)} className="h-9 max-w-32 shrink-0 rounded-lg border bg-background px-2 text-[11px] outline-none">{props.timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
      <button type="button" data-mobile-date-scope={props.dateScope} onClick={() => props.onDateScopeChange(props.dateScope === "all" ? "past" : props.dateScope === "past" ? "future" : "all")} className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium ${props.dateScope === "all" ? "bg-background text-muted-foreground" : "border-primary bg-accent text-accent-foreground"}`} title="切换全部日期、只看过去或只看将来"><CalendarRange className="h-3.5 w-3.5"/>{props.dateScope === "all" ? "全部日期" : props.dateScope === "past" ? "只看过去" : "只看将来"}</button>
    </div>

    {toolsOpen && <>
      <div data-mobile-tools-backdrop className="absolute inset-0 top-12 z-[65] bg-slate-950/25" onPointerDown={() => setToolsOpen(false)} />
      <aside data-mobile-timeline-tools className="absolute inset-x-2 top-[54px] z-[70] max-h-[calc(100%-64px)] overflow-y-auto rounded-2xl border bg-card p-3 shadow-2xl" onPointerDown={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div><strong className="block text-sm font-semibold">时间线设置</strong><span className="text-[10px] text-muted-foreground">{editing ? "编辑模式：可移动卡片、调整尺寸和日期" : "浏览模式：拖动任意位置平移，双指缩放，轻点卡片查看"}</span></div>
          <button type="button" onClick={() => setToolsOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary" aria-label="关闭时间线设置"><X className="h-4 w-4"/></button>
        </div>

        <div className="grid gap-3">
          <button type="button" data-manage-events onClick={() => { setToolsOpen(false); props.onManageEvents(); }}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-secondary px-3 text-xs">
            <span>显示范围 · 日常</span><span className="font-medium text-primary">管理全部事件 ›</span>
          </button>
          <div className="flex items-center justify-between gap-3 rounded-xl border bg-background p-2.5">
            <span className="text-xs font-medium">排列方向</span>
            <div className="flex h-8 items-center rounded-md border bg-card p-0.5" role="group" aria-label="时间线布局方向">
              <button type="button" data-mobile-orientation="vertical" aria-pressed={props.orientation === "vertical"} onClick={() => props.onOrientationChange("vertical")} className={`h-7 rounded px-2 text-[10px] font-medium ${props.orientation === "vertical" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>竖向</button>
              <button type="button" data-mobile-orientation="horizontal" aria-pressed={props.orientation === "horizontal"} onClick={() => props.onOrientationChange("horizontal")} className={`h-7 rounded px-2 text-[10px] font-medium ${props.orientation === "horizontal" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>横向</button>
            </div>
          </div>

          <div className="rounded-xl border bg-background p-2.5">
            <div className="mb-2 flex items-center justify-between gap-3"><span className="text-xs font-medium">日期范围</span><span className="text-[9px] text-muted-foreground">今天与进行中的跨日事件会同时保留</span></div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border bg-card p-1">
              {([
                ["all", "全部日期"],
                ["past", "只看过去"],
                ["future", "只看将来"],
              ] as const).map(([value, label]) => <button key={value} type="button" data-mobile-date-scope-option={value} aria-pressed={props.dateScope === value} onClick={() => props.onDateScopeChange(value)} className={`h-8 rounded-md text-[10px] font-medium ${props.dateScope === value ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>{label}</button>)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">事件分类<select aria-label="按事件分类筛选" value={props.categoryFilter} onChange={(event) => props.onCategoryFilterChange(event.target.value)} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none"><option value="all">全部分类</option>{props.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">事件来源<select aria-label="时间线显示范围" value={props.eventScope} onChange={(event) => props.onEventScopeChange(event.target.value as Props["eventScope"])} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none"><option value="all">全部来源</option><option value="regular">仅事件与卡片</option><option value="important">仅关键倒计时</option></select></label>
            {props.eventScope !== "regular" && <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">重要事件类型<select aria-label="重要事件类型筛选" value={props.importantKind} onChange={(event) => props.onImportantKindChange(event.target.value as Props["importantKind"])} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none"><option value="all">全部类型</option>{(Object.entries(importantKindLabels) as Array<[ImportantEventKind, string]>).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
            <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">展示方案<select aria-label="展示方案" value={props.activePresentationId} onChange={(event) => props.onPresentationChange(event.target.value)} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none">{props.presentations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>

          <div className="rounded-xl border bg-background p-2.5">
            <div className="mb-2 flex items-center justify-between"><span className="text-xs font-medium">关键倒计时</span><span className="text-[9px] text-muted-foreground">手机端使用紧凑卡片</span></div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-mobile-important-layer="rail" aria-pressed={props.importantVisibility.rail} onClick={() => props.onImportantVisibilityChange("rail", !props.importantVisibility.rail)} className={`h-9 rounded-lg border text-[11px] font-medium ${props.importantVisibility.rail ? "border-primary bg-accent text-accent-foreground" : "bg-card text-muted-foreground"}`}>顶部倒计时</button>
              <button type="button" data-mobile-important-layer="anchored" aria-pressed={props.importantVisibility.anchored} onClick={() => props.onImportantVisibilityChange("anchored", !props.importantVisibility.anchored)} className={`h-9 rounded-lg border text-[11px] font-medium ${props.importantVisibility.anchored ? "border-primary bg-accent text-accent-foreground" : "bg-card text-muted-foreground"}`}>时间轴内显示</button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={props.fixedCardZoom} onClick={() => props.onFixedCardZoomChange(!props.fixedCardZoom)} className={`h-9 rounded-lg border px-3 text-[11px] font-medium ${props.fixedCardZoom ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}>固定卡片大小</button>
            <button type="button" disabled={!editing} onClick={() => props.onTimeAdjustModeChange(!props.timeAdjustMode)} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium disabled:opacity-40 ${props.timeAdjustMode ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Clock3 className="h-3.5 w-3.5"/>拖动节点改日期</button>
            <button type="button" disabled={!editing} onClick={() => props.onContinuousAddChange(!props.continuousAdd)} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium disabled:opacity-40 ${props.continuousAdd ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Repeat2 className="h-3.5 w-3.5"/>连续新增</button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant="secondary" onClick={props.onOpenTimelineViews}><Layers3 className="h-3.5 w-3.5"/>时间线</Button>
            <Button size="sm" variant="secondary" onClick={props.onOpenImportantEvents}><Star className="h-3.5 w-3.5"/>重要事件</Button>
            <Button size="sm" variant="secondary" onClick={props.onOpenPresentation}><Palette className="h-3.5 w-3.5"/>展示</Button>
          </div>
        </div>
      </aside>
    </>}
  </>;
}
