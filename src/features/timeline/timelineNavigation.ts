import { AXIS } from "./coords";
import type { CameraState } from "../../types";

export interface TimelineNavigationMetrics {
  visible: boolean;
  contentSize: number;
  viewportSize: number;
  offset: number;
  maxOffset: number;
  progress: number;
  viewportRatio: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Converts a real scrollable range into normalized overview-navigation values.
 * contentSize and viewportSize use the same units (world units for the camera,
 * CSS pixels for the vertical DOM scroller).
 */
export function timelineNavigationMetrics(contentSize: number, viewportSize: number, offset: number): TimelineNavigationMetrics {
  const safeContent = Number.isFinite(contentSize) && contentSize > 0 ? contentSize : 0;
  const safeViewport = Number.isFinite(viewportSize) && viewportSize > 0 ? viewportSize : 0;
  const maxOffset = Math.max(0, safeContent - safeViewport);
  if (!safeContent || !safeViewport || maxOffset <= 0.5) {
    return { visible: false, contentSize: safeContent, viewportSize: safeViewport, offset: 0, maxOffset: 0, progress: 0, viewportRatio: safeContent ? clamp(safeViewport / safeContent, 0, 1) : 0 };
  }
  const boundedOffset = clamp(Number.isFinite(offset) ? offset : 0, 0, maxOffset);
  return {
    visible: true,
    contentSize: safeContent,
    viewportSize: safeViewport,
    offset: boundedOffset,
    maxOffset,
    progress: boundedOffset / maxOffset,
    viewportRatio: clamp(safeViewport / safeContent, 0, 1),
  };
}

/** The overview represents the real time axis (2000–2100), not the zoom factor. */
export function horizontalNavigationMetrics(camera: CameraState, viewportWidth: number): TimelineNavigationMetrics {
  if (!Number.isFinite(camera?.zoom) || camera.zoom <= 0 || !Number.isFinite(viewportWidth) || viewportWidth <= 0) return timelineNavigationMetrics(0, 0, 0);
  const contentSize = AXIS.endX - AXIS.startX;
  const viewportSize = viewportWidth / camera.zoom;
  const viewStart = -camera.panX / camera.zoom;
  return timelineNavigationMetrics(contentSize, viewportSize, viewStart - AXIS.startX);
}

export function horizontalCameraForOffset(camera: CameraState, viewportWidth: number, offset: number): CameraState {
  const metrics = horizontalNavigationMetrics(camera, viewportWidth);
  const bounded = clamp(Number.isFinite(offset) ? offset : 0, 0, metrics.maxOffset);
  return { ...camera, panX: -(AXIS.startX + bounded) * camera.zoom };
}

export function navigationStep(metrics: TimelineNavigationMetrics, direction: -1 | 1, multiplier = 1) {
  return clamp(metrics.offset + direction * metrics.viewportSize * 0.12 * multiplier, 0, metrics.maxOffset);
}
