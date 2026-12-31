import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { AgeBook } from "./AgeBook";
import { TimelineFullscreen } from "./TimelineFocus";
import { useState } from "react";
import { Check, Clock3, Layers3, LayoutGrid, ZoomIn, ZoomOut, Palette, PencilLine, Plus, Repeat2, SlidersHorizontal, Star } from "lucide-react";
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
  countdownMode: "rail" | "anchored" | "off";
  onCountdownModeChange: (mode: "rail" | "anchored" | "off") => void;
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
  onZoomOut: () => void;
  onZoomIn: () => void;
  onOpenPresentation: () => void;
  onEnterShowcase: () => void;
  onOpenArt: () => void;
  onOpenTimelineViews: () => void;
  onOpenImportantEvents: () => void;
}

export function MobileTimelineControls(props: Props) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const editing = props.mode === "edit";

  const [section, setSection] = useState("筛选");
  const filtered = props.dateScope !== "all" || props.categoryFilter !== "all" || props.eventScope !== "all"
    || props.importantKind !== "all" || props.activeViewId !== "view_all";
  const open = (action: () => void) => { setToolsOpen(false); action(); };
  return <>
    <div data-mobile-timeline-toolbar className="mobile-timeline-toolbar relative z-40 shrink-0 border-b bg-card">
      <button data-mobile-mode="edit" aria-pressed={editing} onClick={() => props.onModeChange(editing ? "browse" : "edit")}>
        {editing ? <><Check/>完成</> : <><PencilLine/>编辑</>}
      </button>
      <button data-mobile-add-event onClick={props.onAddEvent}><Plus/>新增</button>
      <button data-mobile-open-card-library onClick={props.onOpenCardLibrary}><LayoutGrid/>素材箱</button>
      <button data-mobile-enter-showcase onClick={props.onEnterShowcase}><Palette/>展示</button>
      <TimelineFullscreen/>
      <button data-mobile-tools-toggle aria-label={filtered ? "时间线设置，已筛选" : "时间线设置"} data-filtered={filtered || undefined} onClick={() => { setSection("筛选"); setToolsOpen(true); }}><SlidersHorizontal/>{filtered ? "已筛选" : "设置"}</button>
    </div>
    <Dialog open={toolsOpen} onOpenChange={setToolsOpen}>
      <DialogContent data-mobile-timeline-tools className="timeline-sheet" aria-describedby={undefined}>
        <div className="flex items-center justify-between">
          <DialogTitle>时间线设置</DialogTitle>
          <button type="button" className="px-3 text-sm font-medium text-primary" aria-label="关闭时间线设置" onClick={() => setToolsOpen(false)}>完成</button>
        </div>
        <div className="timeline-settings-tabs grid grid-cols-3 rounded-xl bg-secondary p-1">
          {["筛选","外观","编辑与管理"].map(tab => <button type="button" key={tab} data-settings-section={tab} aria-pressed={section === tab}
            className="rounded-lg text-xs aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
            onClick={() => setSection(tab)}>{tab}</button>)}
        </div>
        <div key={section} className="timeline-settings-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain">
          {section === "筛选" && <>
          <div className="flex items-center justify-between gap-3 rounded-xl border bg-background p-2.5">
            <span className="text-xs font-medium">排列方向</span>
            <div className="flex h-8 items-center rounded-md border bg-card p-0.5" role="group" aria-label="时间线布局方向">
              <button type="button" data-mobile-orientation="vertical" aria-pressed={props.orientation === "vertical"} onClick={() => open(() => props.onOrientationChange("vertical"))} className={`h-7 rounded px-2 text-[10px] font-medium ${props.orientation === "vertical" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>竖向</button>
              <button type="button" data-mobile-orientation="horizontal" aria-pressed={props.orientation === "horizontal"} onClick={() => props.onOrientationChange("horizontal")} className={`h-7 rounded px-2 text-[10px] font-medium ${props.orientation === "horizontal" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>横向</button>
            </div>
          </div>
            <label className="grid gap-1 text-xs">时间线
              <select aria-label="切换时间线视图" value={props.activeViewId} onChange={(event) => props.onViewChange(event.target.value)} className="h-9 w-full shrink-0 rounded-lg border bg-background px-2 text-[11px] outline-none">{props.timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
            </label>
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
            <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">事件来源<select aria-label="时间线显示范围" value={props.eventScope} onChange={(event) => props.onEventScopeChange(event.target.value as Props["eventScope"])} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none"><option value="all">全部来源</option><option value="regular">仅事件与卡片</option><option value="important">仅重要事项</option></select></label>
            {props.eventScope !== "regular" && <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">重要事件类型<select aria-label="重要事件类型筛选" value={props.importantKind} onChange={(event) => props.onImportantKindChange(event.target.value as Props["importantKind"])} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none"><option value="all">全部类型</option>{(Object.entries(importantKindLabels) as Array<[ImportantEventKind, string]>).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
          </div>
          <button type="button" data-manage-events onClick={() => { setToolsOpen(false); props.onManageEvents(); }}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-secondary px-3 text-xs">
            <span>显示范围 · 日常</span><span className="font-medium text-primary">管理全部事件 ›</span>
          </button>
          </>}
          {section === "外观" && <>
            <div className="flex items-center gap-2 text-xs" role="group" aria-label="时间线缩放">
              <span className="mr-auto">画面缩放</span>
              <Button variant="secondary" data-mobile-zoom="out" title="缩小" onClick={props.onZoomOut}><ZoomOut size={17}/>缩小</Button>
              <Button variant="secondary" data-mobile-zoom="in" title="放大" onClick={props.onZoomIn}><ZoomIn size={17}/>放大</Button>
            </div>
            <label className="grid gap-1 text-[10px] font-medium text-muted-foreground">展示方案<select aria-label="展示方案" value={props.activePresentationId} onChange={(event) => props.onPresentationChange(event.target.value)} className="h-9 rounded-lg border bg-background px-2 text-[11px] font-normal text-foreground outline-none">{props.presentations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => open(props.onOpenPresentation)}><Palette size={16}/>展示方案</Button>
              <Button size="sm" variant="secondary" onClick={() => open(props.onOpenArt)}>艺术轴设计</Button>
            </div>
          <div className="rounded-xl border bg-background p-2.5">
            <div className="mb-2 text-xs font-medium">重要事项</div>
            <div role="group" aria-label="重要事项显示方式" className="grid grid-cols-3 gap-1">
              {(["rail", "anchored", "off"] as const).map((mode,i) =>
                <button type="button" key={mode} data-mobile-important-layer={mode}
                  aria-pressed={props.countdownMode===mode} onClick={() => props.onCountdownModeChange(mode)}
                  className="min-h-11 rounded-lg border bg-card text-xs text-muted-foreground aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground">
                  {["日期标记","沿轴卡片","隐藏"][i]}
                </button>)}
            </div>
          </div>
            <button type="button" aria-pressed={props.fixedCardZoom} onClick={() => props.onFixedCardZoomChange(!props.fixedCardZoom)} className={`h-9 rounded-lg border px-3 text-[11px] font-medium ${props.fixedCardZoom ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}>固定卡片大小</button>
          </>}
          {section === "编辑与管理" && <>
            {!editing && <p className="text-xs text-muted-foreground">切换到编辑模式即可调整节点日期或连续新增。</p>}
            <button type="button" disabled={!editing} onClick={() => props.onTimeAdjustModeChange(!props.timeAdjustMode)} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium disabled:opacity-40 ${props.timeAdjustMode ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Clock3 className="h-3.5 w-3.5"/>拖动节点改日期</button>
            <button type="button" disabled={!editing} onClick={() => props.onContinuousAddChange(!props.continuousAdd)} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium disabled:opacity-40 ${props.continuousAdd ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Repeat2 className="h-3.5 w-3.5"/>连续新增</button>
            <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => open(props.onOpenTimelineViews)}><Layers3 className="h-3.5 w-3.5"/>时间线</Button>
            <Button size="sm" variant="secondary" onClick={() => open(props.onOpenImportantEvents)}><Star className="h-3.5 w-3.5"/>重要事件</Button>
              <AgeBook compact/>
            </div>
          </>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
