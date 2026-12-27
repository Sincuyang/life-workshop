import { Eye, Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import type { CanvasViewMode } from "../lib/canvasModes";

/** Shared compact controls for the two non-edit canvas modes. */
export function CanvasModeBar({ mode, onFit, onZoomIn, onZoomOut, onExit, scale, notice }: {
  mode: Exclude<CanvasViewMode, "edit">;
  onFit: () => void; onZoomIn: () => void; onZoomOut: () => void; onExit: () => void; scale?: number; notice?: string;
}) {
  const presentation = mode === "presentation";
  const Icon = presentation ? Eye : Maximize2;
  return <div data-canvas-mode-bar={mode} role="toolbar" aria-label={presentation ? "演示模式控制" : "全览模式控制"} className="canvas-mode-bar">
    <span className="canvas-mode-label"><Icon size={15}/>{presentation ? "演示模式" : "全览模式"}</span>
    <span className="canvas-mode-divider"/>
    <button type="button" data-mode-fit title="重新适配全部画布内容" onClick={onFit}><RotateCcw size={14}/>适配全部</button>
    <button type="button" data-mode-zoom-out title="缩小（保留可读下限）" aria-label="缩小画布" onClick={onZoomOut}><Minus size={14}/></button>
    {typeof scale === "number" && <span data-mode-scale className="canvas-mode-scale">{Math.round(scale * 100)}%</span>}
    <button type="button" data-mode-zoom-in title="放大" aria-label="放大画布" onClick={onZoomIn}><Plus size={14}/></button>
    {notice && <span data-mode-notice className="canvas-mode-notice">{notice}</span>}
    <button type="button" data-mode-exit title={presentation ? "退出演示，恢复编辑状态" : "退出全览，恢复进入前的位置与面板"} onClick={onExit} className="canvas-mode-exit"><X size={14}/>{presentation ? "退出演示" : "退出全览"}</button>
  </div>;
}
