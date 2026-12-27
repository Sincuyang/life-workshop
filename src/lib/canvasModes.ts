/** Shared interaction contract for every spatial canvas. Modes never own or copy content. */
export type CanvasViewMode = "edit" | "overview" | "presentation";
export const CANVAS_MODE_META: Record<CanvasViewMode, { label: string; purpose: string; readOnly: boolean }> = {
  edit: { label: "编辑", purpose: "创建、修改、组织与保存", readOnly: false },
  overview: { label: "全览", purpose: "收起干扰，查看并调整整个画布", readOnly: false },
  presentation: { label: "演示", purpose: "完整呈现，默认只读", readOnly: true },
};
export interface ContentBounds { left: number; top: number; right: number; bottom: number }
export interface FitInsets { top: number; right: number; bottom: number; left: number }
export const FIT_INSETS: FitInsets = { top: 64, right: 24, bottom: 24, left: 24 };

export function boundsWidth(bounds: ContentBounds) { return Math.max(0, bounds.right - bounds.left); }
export function boundsHeight(bounds: ContentBounds) { return Math.max(0, bounds.bottom - bounds.top); }
export function unionBounds(list: Array<ContentBounds | null | undefined>): ContentBounds | null {
  const valid = list.filter((bounds): bounds is ContentBounds => !!bounds && [bounds.left, bounds.top, bounds.right, bounds.bottom].every(Number.isFinite));
  if (!valid.length) return null;
  return {
    left: Math.min(...valid.map(bounds => bounds.left)),
    top: Math.min(...valid.map(bounds => bounds.top)),
    right: Math.max(...valid.map(bounds => bounds.right)),
    bottom: Math.max(...valid.map(bounds => bounds.bottom)),
  };
}

export interface CameraTarget { zoom: number; panX: number; panY: number }
/**
 * Fit actual world-space bounds to the usable viewport with symmetric breathing room.
 * If the natural fit would be below minZoom, keep the readable minimum and center the
 * content (fullyVisible=false) instead of shrinking into illegible pixels.
 */
export function fitContentToViewport(bounds: ContentBounds | null, viewport: { width: number; height: number }, options?: { insets?: Partial<FitInsets>; minZoom?: number; maxZoom?: number }) {
  const insets = { ...FIT_INSETS, ...(options?.insets ?? {}) };
  const minZoom = options?.minZoom ?? 0.08;
  const maxZoom = options?.maxZoom ?? 1.1;
  const availableWidth = Math.max(1, viewport.width - insets.left - insets.right);
  const availableHeight = Math.max(1, viewport.height - insets.top - insets.bottom);
  if (!bounds) return { zoom: 1, panX: insets.left, panY: insets.top, fullyVisible: true };
  const width = Math.max(1, bounds.right - bounds.left), height = Math.max(1, bounds.bottom - bounds.top);
  const natural = Math.min(availableWidth / width, availableHeight / height);
  const zoom = Math.max(minZoom, Math.min(maxZoom, natural));
  return {
    zoom,
    panX: insets.left + availableWidth / 2 - (bounds.left + bounds.right) * zoom / 2,
    panY: insets.top + availableHeight / 2 - (bounds.top + bounds.bottom) * zoom / 2,
    fullyVisible: natural >= minZoom - 1e-6,
  };
}

export function contentBoundsFromClientRects(rects: Array<{ left: number; top: number; right: number; bottom: number }>, origin: { left: number; top: number }, camera: CameraTarget): ContentBounds | null {
  return unionBounds(rects.map(rect => ({
    left: (rect.left - origin.left - camera.panX) / camera.zoom,
    top: (rect.top - origin.top - camera.panY) / camera.zoom,
    right: (rect.right - origin.left - camera.panX) / camera.zoom,
    bottom: (rect.bottom - origin.top - camera.panY) / camera.zoom,
  })));
}
