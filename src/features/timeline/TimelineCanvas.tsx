import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { CalendarClock, Clock3, Layers3, LocateFixed, Minus, Palette, Plus, Repeat2, Star, X } from "lucide-react";
import { useAppStore } from "../../store";
import type { CameraState } from "../../types";
import { AXIS, FIXED_CARD_SCREEN_SCALE, MAX_CARD, MIN_CARD, TIME_RANGE, WORLD, axisXToDate, cardVisualScale, dateToAxisX, keepAxisInView, screenToWorld } from "./coords";
import { EventCard } from "./EventCard";
import { TimelineSvg } from "./TimelineSvg";
import { Button } from "../../components/ui/button";
import { PresentationDialog } from "../../components/PresentationDialog";
import { canvasThemes } from "../../presentations";
import { ImportantEventsLayer } from "./ImportantEventsLayer";
import { ImportantEventsDialog } from "../../components/ImportantEventsDialog";
import { importantKindLabels, localDateKey } from "../../importantEvents";
import type { ImportantEventKind } from "../../types";
import { AnchoredImportantEventsLayer } from "./AnchoredImportantEventsLayer";
import { TimelineScaleOverlay } from "./TimelineScaleOverlay";
import { CardTemplateLibrary } from "./CardTemplateLibrary";
import { addDaysToDateKey, cardTemplates, type CardTemplateId } from "./cardTemplates";
import { TimelineViewsDialog } from "../../components/TimelineViewsDialog";
import { VerticalTimeline } from "./VerticalTimeline";
import { useCoarsePointer } from "../../lib/useCoarsePointer";
import { MobileTimelineControls, type TimelineInteractionMode } from "./MobileTimelineControls";
import { resolveEventMedia } from "./eventMedia";

function coverMedia(eventId: string) {
  const state = useAppStore.getState();
  const event = state.events.find((item) => item.id === eventId);
  return event ? resolveEventMedia(event, state.assets, state.assetUrls) : { imageUrl: "", videoUrl: "" };
}

export function TimelineCanvas({ onEventOpened }: { onEventOpened?: () => void }) {
  const { events, assetRefs, selectedEventId, selectEvent, camera, axisThickness, setAxisThickness, presentations, activePresentationId, selectPresentation, theme, activeCollectionId, eventCategories, importantEvents, importantLayerVisibility, setImportantLayerVisibility, fixedCardZoom, setFixedCardZoom, timelineViews, activeTimelineViewId, selectTimelineView, timelineOrientation, setTimelineOrientation, setCamera, persistCamera, updateEventRect, persistEventRect, reprojectEventRects, persistEventRects, updateEventFields, persistEventFields, createEvent, openCreateEvent, setCamera: saveCamera } = useAppStore();
  const touchUi = useCoarsePointer();
  const viewportRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [timeAdjustMode, setTimeAdjustMode] = useState(false);
  const [continuousAdd, setContinuousAdd] = useState(false);
  const [interactionMode, setInteractionMode] = useState<TimelineInteractionMode>("browse");
  const [quickCreate, setQuickCreate] = useState<{ screenX: number; screenY: number; worldX: number; worldY: number; date: string } | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 700 });
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [eventScope, setEventScope] = useState<"all" | "regular" | "important">("all");
  const [dateScope, setDateScope] = useState<"all" | "past" | "future">("all");
  const [importantKind, setImportantKind] = useState<"all" | ImportantEventKind>("all");
  const [importantDialogOpen, setImportantDialogOpen] = useState(false);
  const [importantEditId, setImportantEditId] = useState<string | null>(null);
  const [cardLibraryOpen, setCardLibraryOpen] = useState(() => !touchUi && localStorage.getItem("lifeWorkshop.cardLibraryOpen") === "true");
  const [templateDrag, setTemplateDrag] = useState<{ id: CardTemplateId; screenX: number; screenY: number; date: string; valid: boolean } | null>(null);
  const [timelineViewsOpen, setTimelineViewsOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(selectedEventId ? [selectedEventId] : []));
  const selectionRef = useRef<Set<string>>(new Set(selectedEventId ? [selectedEventId] : []));
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const touchPoints = useRef(new Map<number, { x: number; y: number }>());
  const skipSelectionSync = useRef(false);
  const activePresentation = presentations.find((item) => item.id === activePresentationId) ?? presentations[0];
  const dragEndRef = useRef<((cancelled?: boolean) => void) | null>(null);
  const locateAnimationRef = useRef<number | null>(null);

  function cancelLocateAnimation() {
    if (locateAnimationRef.current !== null) {
      cancelAnimationFrame(locateAnimationRef.current);
      locateAnimationRef.current = null;
    }
  }

  function safeCamera(cameraState: CameraState, viewportHeight: number) {
    const railOpen = useAppStore.getState().importantLayerVisibility.rail;
    return keepAxisInView(cameraState, viewportHeight, railOpen ? 184 : 104);
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      cancelLocateAnimation();
      const state = useAppStore.getState();
      const rect = viewport.getBoundingClientRect();
      const before = screenToWorld(event.clientX, event.clientY, rect, state.camera);
      const nextZoom = Math.max(0.12, Math.min(30000, state.camera.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? 0.008 : 0.0015))));
      const next: CameraState = safeCamera({
        zoom: nextZoom,
        panX: event.clientX - rect.left - before.x * nextZoom,
        panY: event.clientY - rect.top - before.y * nextZoom,
      }, rect.height);
      if (state.fixedCardZoom) state.reprojectEventRects(state.camera, next);
      state.setCamera(next);
      window.clearTimeout((viewport as HTMLDivElement & { _zoomTimer?: number })._zoomTimer);
      (viewport as HTMLDivElement & { _zoomTimer?: number })._zoomTimer = window.setTimeout(() => {
        const current = useAppStore.getState();
        void current.persistCamera();
        if (current.fixedCardZoom) void current.persistEventRects();
      }, 180);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => {
      setViewportSize({ width: viewport.clientWidth, height: viewport.clientHeight });
      const state = useAppStore.getState();
      const safe = safeCamera(state.camera, viewport.clientHeight);
      if (safe.panY !== state.camera.panY) {
        state.setCamera(safe);
        void state.persistCamera();
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (skipSelectionSync.current) {
      skipSelectionSync.current = false;
      return;
    }
    setSelectedIds((current) => {
      if (!selectedEventId) { selectionRef.current = new Set(); return selectionRef.current; }
      if (current.has(selectedEventId)) return current;
      selectionRef.current = new Set([selectedEventId]);
      return selectionRef.current;
    });
  }, [selectedEventId]);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        const ids = useAppStore.getState().events.filter((item) => item.collectionId === activeCollectionId).map((item) => item.id);
        selectionRef.current = new Set(ids);
        setSelectedIds(selectionRef.current);
        if (ids[0]) useAppStore.getState().selectEvent(ids[0]);
      } else if (event.key === "Escape") {
        selectionRef.current = new Set();
        setSelectedIds(selectionRef.current);
        useAppStore.getState().selectEvent(null);
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [activeCollectionId]);

  useEffect(() => () => dragEndRef.current?.(true), []);

  function beginPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest("[data-quick-create], [data-mobile-tools-backdrop], [data-mobile-timeline-tools]")) return;
    const cardElement = target.closest<HTMLElement>("[data-event-card]");
    const importantCardElement = target.closest<HTMLElement>("[data-important-card], [data-anchored-important-card]");
    const importantEventId = importantCardElement?.dataset.importantCard ?? importantCardElement?.dataset.anchoredImportantCard;
    const browseMode = touchUi && interactionMode === "browse";
    if (cardElement && !browseMode) return;
    cancelLocateAnimation();
    if (event.pointerType === "touch") {
      if (touchPoints.current.size >= 2) {
        event.preventDefault();
        return;
      }
      touchPoints.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPoints.current.size === 2) {
        const entries = [...touchPoints.current.entries()];
        dragEndRef.current?.(true);
        touchPoints.current = new Map(entries);
        const [first, second] = entries.map(([, point]) => point);
        const stateAtPinchStart = useAppStore.getState();
        const pinch = {
          distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          zoom: stateAtPinchStart.camera.zoom,
          worldMid: screenToWorld((first.x + second.x) / 2, (first.y + second.y) / 2, viewportRef.current!.getBoundingClientRect(), stateAtPinchStart.camera),
        };
        let frame: number | null = null;
        let pendingCamera: CameraState | null = null;
        const applyPinchCamera = () => {
          frame = null;
          if (!pendingCamera) return;
          const nextCamera = pendingCamera;
          pendingCamera = null;
          const state = useAppStore.getState();
          if (state.fixedCardZoom) state.reprojectEventRects(state.camera, nextCamera);
          state.setCamera(nextCamera);
        };
        const flushPinchCamera = () => {
          if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
          applyPinchCamera();
        };
        const move = (next: PointerEvent) => {
          if (!touchPoints.current.has(next.pointerId)) return;
          touchPoints.current.set(next.pointerId, { x: next.clientX, y: next.clientY });
          const points = [...touchPoints.current.values()];
          if (points.length < 2) return;
          const [a, b] = points;
          const nextDistance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
          const nextZoom = Math.max(0.12, Math.min(30000, pinch.zoom * nextDistance / pinch.distance));
          const rect = viewportRef.current!.getBoundingClientRect();
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2;
          pendingCamera = safeCamera({ zoom: nextZoom, panX: midX - rect.left - pinch.worldMid.x * nextZoom, panY: midY - rect.top - pinch.worldMid.y * nextZoom }, rect.height);
          if (frame === null) frame = requestAnimationFrame(applyPinchCamera);
        };
        const end = (next?: PointerEvent | boolean) => {
          if (!next) {
            touchPoints.current.clear();
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", end);
            window.removeEventListener("pointercancel", end);
            dragEndRef.current = null;
            flushPinchCamera();
            return;
          }
          touchPoints.current.clear();
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          window.removeEventListener("pointercancel", end);
          dragEndRef.current = null;
          flushPinchCamera();
          const state = useAppStore.getState();
          void state.persistCamera();
          if (state.fixedCardZoom) void state.persistEventRects();
        };
        dragEndRef.current = end;
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
        event.preventDefault();
        return;
      }
    }
    const state = useAppStore.getState();
    const rect = viewportRef.current!.getBoundingClientRect();
    const world = screenToWorld(event.clientX, event.clientY, rect, state.camera);
    const onAxis = Math.abs(world.y - AXIS.y) <= 28 && world.x >= AXIS.startX && world.x <= AXIS.endX;
    const start = { x: event.clientX, y: event.clientY, camera: { ...state.camera } };
    const movedThreshold = event.pointerType === "touch" ? 8 : 4;
    let moved = false;
    let frame: number | null = null;
    let pendingCamera: CameraState | null = null;
    const applyPanCamera = () => {
      frame = null;
      if (!pendingCamera) return;
      const nextCamera = pendingCamera;
      pendingCamera = null;
      useAppStore.getState().setCamera(nextCamera);
    };
    const flushPanCamera = () => {
      if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
      applyPanCamera();
    };
    const move = (next: PointerEvent) => {
      if (!moved && Math.hypot(next.clientX - start.x, next.clientY - start.y) < movedThreshold) return;
      if (!moved) {
        moved = true;
        viewportRef.current?.classList.add("cursor-grabbing");
      }
      pendingCamera = { ...start.camera, panX: start.camera.panX + next.clientX - start.x, panY: start.camera.panY + next.clientY - start.y };
      if (frame === null) frame = requestAnimationFrame(applyPanCamera);
    };
    const end = (cancelled = false) => {
      viewportRef.current?.classList.remove("cursor-grabbing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      dragEndRef.current = null;
      touchPoints.current.delete(event.pointerId);
      const wasMoved = moved;
      flushPanCamera();
      if (cancelled) return;
      if (!wasMoved && browseMode) {
        const eventId = cardElement?.dataset.eventCard;
        if (eventId) {
          selectEvent(eventId);
          onEventOpened?.();
        } else if (importantEventId) {
          setImportantEditId(importantEventId);
          setImportantDialogOpen(true);
        } else {
          selectEvent(null);
        }
        return;
      }
      if (onAxis && !wasMoved && (!touchUi || interactionMode === "edit")) {
        selectEvent(null);
        setQuickTitle("");
        setQuickCreate({
          screenX: Math.max(180, Math.min(rect.width - 180, event.clientX - rect.left)),
          screenY: Math.max(128, Math.min(rect.height - 120, event.clientY - rect.top)),
          worldX: world.x,
          worldY: world.y,
          date: axisXToDate(world.x),
        });
      } else {
        if (!wasMoved) selectEvent(null);
        void useAppStore.getState().persistCamera();
      }
    };
    const finish = () => end(false);
    const cancel = () => end(true);
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    event.preventDefault();
  }

  function beginCardDrag(event: ReactPointerEvent<HTMLDivElement>, eventId: string) {
    if ((event.target as HTMLElement).closest("button")) return;
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      event.preventDefault();
      const next = new Set(selectionRef.current);
      if (next.has(eventId)) next.delete(eventId); else next.add(eventId);
      selectionRef.current = next;
      setSelectedIds(next);
      const nextPrimary = next.has(eventId) ? eventId : [...next][0] ?? null;
      if (nextPrimary !== selectedEventId) {
        skipSelectionSync.current = true;
        selectEvent(nextPrimary);
      }
      return;
    }
    let activeIds = selectionRef.current.has(eventId) ? [...selectionRef.current] : [eventId];
    if (!selectionRef.current.has(eventId)) {
      selectionRef.current = new Set([eventId]);
      setSelectedIds(selectionRef.current);
    }
    selectEvent(eventId);
    const stateAtStart = useAppStore.getState();
    const origins = stateAtStart.events.filter((candidate) => activeIds.includes(candidate.id) && candidate.collectionId === activeCollectionId);
    if (!origins.length) return;
    const start = { x: event.clientX, y: event.clientY, origins: origins.map((item) => ({ ...item })), moved: false };
    const dragThreshold = event.pointerType === "touch" ? 10 : 4;
    setDraggingId(eventId);
    const move = (next: PointerEvent) => {
      const screenDistance = Math.hypot(next.clientX - start.x, next.clientY - start.y);
      if (!start.moved && screenDistance < dragThreshold) return;
      start.moved = true;
      const state = useAppStore.getState();
      let dx = (next.clientX - start.x) / state.camera.zoom;
      let dy = (next.clientY - start.y) / state.camera.zoom;
      const minDx = Math.max(...start.origins.map((item) => -item.x));
      const maxDx = Math.min(...start.origins.map((item) => WORLD.width - item.width - item.x));
      const minDy = Math.max(...start.origins.map((item) => -item.y));
      const maxDy = Math.min(...start.origins.map((item) => WORLD.height - item.height - item.y));
      dx = Math.max(minDx, Math.min(maxDx, dx));
      dy = Math.max(minDy, Math.min(maxDy, dy));
      const bounds = {
        left: Math.min(...start.origins.map((item) => item.x)) + dx,
        right: Math.max(...start.origins.map((item) => item.x + item.width)) + dx,
        top: Math.min(...start.origins.map((item) => item.y)) + dy,
        bottom: Math.max(...start.origins.map((item) => item.y + item.height)) + dy,
      };
      const staticEvents = state.events.filter((item) => item.collectionId === activeCollectionId && !activeIds.includes(item.id));
      const threshold = 7 / state.camera.zoom;
      let guideX: number | null = null, guideY: number | null = null;
      let snapDx = 0, snapDy = 0;
      let bestXDiff = Infinity, bestYDiff = Infinity;
      for (const moving of [bounds.left, (bounds.left + bounds.right) / 2, bounds.right]) {
        for (const target of [...staticEvents.flatMap((item) => [item.x, item.x + item.width / 2, item.x + item.width]), WORLD.width / 2]) {
          const diff = target - moving;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < bestXDiff) { bestXDiff = Math.abs(diff); snapDx = diff; guideX = target; }
        }
      }
      for (const moving of [bounds.top, (bounds.top + bounds.bottom) / 2, bounds.bottom]) {
        for (const target of [...staticEvents.flatMap((item) => [item.y, item.y + item.height / 2, item.y + item.height]), WORLD.height / 2, AXIS.y]) {
          const diff = target - moving;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < bestYDiff) { bestYDiff = Math.abs(diff); snapDy = diff; guideY = target; }
        }
      }
      dx = Math.max(minDx, Math.min(maxDx, dx + snapDx));
      dy = Math.max(minDy, Math.min(maxDy, dy + snapDy));
      setGuides({ x: guideX, y: guideY });
      for (const origin of start.origins) {
        state.updateEventRect(origin.id, {
          x: Math.max(0, Math.min(WORLD.width - origin.width, origin.x + dx)),
          y: Math.max(0, Math.min(WORLD.height - origin.height, origin.y + dy)),
        });
      }
    };
    const end = (cancelled = false) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      dragEndRef.current = null;
      setDraggingId(null);
      setGuides({ x: null, y: null });
      if (cancelled) {
        for (const origin of start.origins) useAppStore.getState().updateEventRect(origin.id, { x: origin.x, y: origin.y });
        return;
      }
      for (const origin of start.origins) void useAppStore.getState().persistEventRect(origin.id);
      if (!start.moved && (touchUi || window.innerWidth < 1024)) onEventOpened?.();
    };
    const finish = () => end(false);
    const cancel = () => end(true);
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    event.preventDefault();
  }

  function beginResize(event: ReactPointerEvent<HTMLButtonElement>, eventId: string, mode: "e" | "s" | "se") {
    event.stopPropagation();
    event.preventDefault();
    const item = useAppStore.getState().events.find((candidate) => candidate.id === eventId);
    if (!item) return;
    const start = { x: event.clientX, y: event.clientY, item: { ...item } };
    selectEvent(eventId);
    const move = (next: PointerEvent) => {
      const state = useAppStore.getState();
      const scale = cardVisualScale(state.camera.zoom, state.fixedCardZoom);
      const dx = (next.clientX - start.x) / (state.camera.zoom * scale);
      const dy = (next.clientY - start.y) / (state.camera.zoom * scale);
      useAppStore.getState().updateEventRect(eventId, {
        width: mode.includes("e") ? Math.max(MIN_CARD.width, Math.min(MAX_CARD.width, start.item.width + dx)) : start.item.width,
        height: mode.includes("s") ? Math.max(MIN_CARD.height, Math.min(MAX_CARD.height, start.item.height + dy)) : start.item.height,
      });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      dragEndRef.current = null;
      void useAppStore.getState().persistEventRect(eventId);
    };
    const finish = () => end();
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function beginNodeTimeDrag(eventId: string, pointerEvent: ReactPointerEvent<SVGCircleElement>) {
    if (!timeAdjustMode) return;
    pointerEvent.stopPropagation();
    pointerEvent.preventDefault();
    const item = useAppStore.getState().events.find((candidate) => candidate.id === eventId);
    if (!item) return;
    selectEvent(eventId);
    const start = { clientX: pointerEvent.clientX, axisX: dateToAxisX(item.date) };
    const move = (next: PointerEvent) => {
      const zoom = useAppStore.getState().camera.zoom;
      const nextAxisX = start.axisX + (next.clientX - start.clientX) / zoom;
      useAppStore.getState().updateEventFields(eventId, { date: axisXToDate(nextAxisX) });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      dragEndRef.current = null;
      void useAppStore.getState().persistEventFields(eventId);
    };
    const finish = () => end();
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  async function submitQuickCreate(event: FormEvent) {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title || !quickCreate) return;
    const width = 320;
    const height = 200;
    const fixedPosition = fixedCardZoom ? {
      x: (quickCreate.screenX - width * FIXED_CARD_SCREEN_SCALE / 2 - camera.panX) / camera.zoom,
      y: (quickCreate.screenY - height * FIXED_CARD_SCREEN_SCALE - 22 - camera.panY) / camera.zoom,
    } : {
      x: Math.max(0, Math.min(WORLD.width - width, quickCreate.worldX - width / 2)),
      y: Math.max(0, Math.min(WORLD.height - height, quickCreate.worldY - 270)),
    };
    const created = await createEvent({
      title,
      description: "",
      date: quickCreate.date,
      category: "未分类",
      tags: [],
      files: [],
      contentType: "text",
      position: {
        ...fixedPosition,
        width,
        height,
      },
    });
    selectEvent(created.id);
    setQuickTitle("");
    if (!continuousAdd) setQuickCreate(null);
  }

  function zoomAtCenter(factor: number) {
    cancelLocateAnimation();
    const element = viewportRef.current;
    if (!element) return;
    const state = useAppStore.getState();
    const current = state.camera;
    const rect = element.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const scopedEvents = state.events.filter((item) => item.collectionId === activeCollectionId);
    const selectedEvent = scopedEvents.find((item) => item.id === state.selectedEventId);
    const focusEvents = selectedEvent ? [selectedEvent] : scopedEvents;
    const anchorWorldX = focusEvents.length
      ? focusEvents.reduce((sum, item) => sum + dateToAxisX(item.date), 0) / focusEvents.length
      : dateToAxisX(new Date().toISOString().slice(0, 10));
    const zoom = Math.max(0.12, Math.min(30000, current.zoom * factor));
    const next = { zoom, panX: centerX - anchorWorldX * zoom, panY: centerY - AXIS.y * zoom };
    if (state.fixedCardZoom) state.reprojectEventRects(current, next);
    state.setCamera(next);
    void state.persistCamera();
    if (state.fixedCardZoom) void state.persistEventRects();
  }

  function resetCamera() {
    cancelLocateAnimation();
    const element = viewportRef.current;
    if (!element) return;
    const state = useAppStore.getState();
    const current = state.camera;
    const zoom = Math.max(0.12, Math.min(30000, (element.clientWidth - 84) / (AXIS.endX - AXIS.startX)));
    const next = { zoom, panX: 42 - AXIS.startX * zoom, panY: element.clientHeight * 0.5 - AXIS.y * zoom };
    if (state.fixedCardZoom) state.reprojectEventRects(current, next);
    state.setCamera(next);
    void state.persistCamera();
    if (state.fixedCardZoom) void state.persistEventRects();
  }

  function jumpYear(year: string) {
    if (!year || !viewportRef.current) return;
    const x = dateToAxisX(`${year}-01-15`);
    saveCamera({ zoom: camera.zoom, panX: viewportRef.current.clientWidth * 0.2 - x * camera.zoom, panY: viewportRef.current.clientHeight * 0.5 - AXIS.y * camera.zoom });
    void persistCamera();
  }

  function locateToday() {
    if (!viewportRef.current) return;
    cancelLocateAnimation();
    const viewport = viewportRef.current;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const now = new Date();
    const max = new Date(TIME_RANGE.endYear, 11, 31);
    const min = new Date(TIME_RANGE.startYear, 0, 1);
    const date = now > max ? max : now < min ? min : now;
    const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const firstDay = new Date(TIME_RANGE.startYear, 0, 1);
    const finalDay = new Date(TIME_RANGE.endYear + 1, 0, 1);
    const totalDays = (finalDay.getTime() - firstDay.getTime()) / 86_400_000;
    const pixelsPerYear = ((AXIS.endX - AXIS.startX) * 365.2425) / totalDays;
    const targetZoom = Math.max(0.12, Math.min(30000, width / pixelsPerYear));
    const target: CameraState = {
      zoom: targetZoom,
      panX: width * 0.5 - dateToAxisX(today) * targetZoom,
      panY: height * 0.5 - AXIS.y * targetZoom,
    };
    const state = useAppStore.getState();
    const start = { ...state.camera };
    const startedAt = performance.now();
    const duration = 420;
    const step = (time: number) => {
      const progress = Math.max(0, Math.min(1, (time - startedAt) / duration));
      const eased = 1 - (1 - progress) ** 3;
      const current = useAppStore.getState();
      const next: CameraState = {
        zoom: start.zoom + (target.zoom - start.zoom) * eased,
        panX: start.panX + (target.panX - start.panX) * eased,
        panY: start.panY + (target.panY - start.panY) * eased,
      };
      if (current.fixedCardZoom) current.reprojectEventRects(current.camera, next);
      current.setCamera(next);
      if (progress < 1) {
        locateAnimationRef.current = requestAnimationFrame(step);
      } else {
        locateAnimationRef.current = null;
        void useAppStore.getState().persistCamera();
        if (useAppStore.getState().fixedCardZoom) void useAppStore.getState().persistEventRects();
      }
    };
    locateAnimationRef.current = requestAnimationFrame(step);
  }

  function toggleDeadlineComplete(eventId: string) {
    const current = useAppStore.getState().events.find((event) => event.id === eventId);
    if (!current) return;
    updateEventFields(eventId, { specialConfig: { ...current.specialConfig, completed: !current.specialConfig?.completed } });
    void persistEventFields(eventId);
  }

  function changeInteractionMode(mode: TimelineInteractionMode) {
    dragEndRef.current?.(true);
    setInteractionMode(mode);
    if (mode === "browse") {
      setQuickCreate(null);
      setQuickTitle("");
      setTimeAdjustMode(false);
    }
  }

  function changeOrientation(orientation: "vertical" | "horizontal") {
    dragEndRef.current?.(true);
    setQuickCreate(null);
    setQuickTitle("");
    void setTimelineOrientation(orientation);
  }

  function templatePosition(templateId: CardTemplateId, clientX: number, clientY: number) {
    const viewport = viewportRef.current;
    if (!viewport) return null;
    const rect = viewport.getBoundingClientRect();
    const valid = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    const world = screenToWorld(clientX, clientY, rect, useAppStore.getState().camera);
    return { id: templateId, screenX: Math.max(0, Math.min(rect.width, clientX - rect.left)), screenY: Math.max(0, Math.min(rect.height, clientY - rect.top)), date: axisXToDate(world.x), valid };
  }

  function moveTemplateDrag(templateId: CardTemplateId, clientX: number, clientY: number) {
    setTemplateDrag(templatePosition(templateId, clientX, clientY));
  }

  async function dropTemplate(templateId: CardTemplateId, clientX: number, clientY: number) {
    const target = templatePosition(templateId, clientX, clientY);
    setTemplateDrag(null);
    if (!target?.valid) return;
    const template = cardTemplates.find((item) => item.id === templateId);
    if (!template) return;
    const state = useAppStore.getState();
    const width = template.previewEvent.width;
    const height = template.previewEvent.height;
    const date = target.date;
    const specialConfig = templateId === "holiday" ? { ...template.create.specialConfig, endDate: addDaysToDateKey(date, 2) } : templateId === "deadline" ? { ...template.create.specialConfig, completed: false } : template.create.specialConfig ? { ...template.create.specialConfig } : undefined;
    const position = state.fixedCardZoom ? {
      x: (target.screenX - width * FIXED_CARD_SCREEN_SCALE / 2 - state.camera.panX) / state.camera.zoom,
      y: (target.screenY - height * FIXED_CARD_SCREEN_SCALE / 2 - state.camera.panY) / state.camera.zoom,
      width,
      height,
    } : {
      x: Math.max(0, Math.min(WORLD.width - width, (target.screenX - state.camera.panX) / state.camera.zoom - width / 2)),
      y: Math.max(0, Math.min(WORLD.height - height, (target.screenY - state.camera.panY) / state.camera.zoom - height / 2)),
      width,
      height,
    };
    const created = await state.createEvent({ ...template.create, date, category: "未分类", tags: [], files: [], specialConfig, position });
    selectEvent(created.id);
    window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>("[data-event-inspector] input");
      input?.focus();
      input?.select();
    }, 90);
  }

  async function addTemplateAtView(templateId: CardTemplateId) {
    const template = cardTemplates.find((item) => item.id === templateId);
    if (!template) return;
    let date = localDateKey();
    if (timelineOrientation === "horizontal" && viewportRef.current) {
      const rect = viewportRef.current.getBoundingClientRect();
      const world = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2, rect, useAppStore.getState().camera);
      date = axisXToDate(world.x);
    }
    const specialConfig = templateId === "holiday"
      ? { ...template.create.specialConfig, endDate: addDaysToDateKey(date, 2) }
      : templateId === "deadline"
        ? { ...template.create.specialConfig, completed: false }
        : template.create.specialConfig ? { ...template.create.specialConfig } : undefined;
    const created = await useAppStore.getState().createEvent({ ...template.create, date, category: "未分类", tags: [], files: [], specialConfig });
    selectEvent(created.id);
    if (touchUi) {
      setCardLibraryOpen(false);
      localStorage.setItem("lifeWorkshop.cardLibraryOpen", "false");
      onEventOpened?.();
    }
  }

  const viewStartX = -camera.panX / camera.zoom;
  const viewEndX = (viewportSize.width - camera.panX) / camera.zoom;
  const cardScreenScale = camera.zoom * cardVisualScale(camera.zoom, fixedCardZoom);
  const activeView = timelineViews.find((view) => view.id === activeTimelineViewId) ?? timelineViews.find((view) => view.id === "view_all") ?? timelineViews[0];
  const viewTypes = activeView?.contentTypes ?? [];
  const matchesView = (event: (typeof events)[number]) => {
    const type = event.eventType ?? "normal";
    if (activeView?.categoryIds.length && (!event.categoryId || !activeView.categoryIds.includes(event.categoryId))) return false;
    if (activeView?.tags.length && !activeView.tags.some((tag) => event.tags.includes(tag))) return false;
    return !viewTypes.length || viewTypes.includes(type);
  };
  const importantInView = !viewTypes.length || viewTypes.includes("important");
  const todayKey = localDateKey();
  const matchesDateScope = (date: string) => dateScope === "all" || (dateScope === "past" ? date <= todayKey : date >= todayKey);
  const matchesImportantDateScope = (event: (typeof importantEvents)[number]) => {
    if (dateScope === "all") return true;
    const endDate = event.endDate || event.startDate;
    return dateScope === "past" ? event.startDate <= todayKey : endDate >= todayKey;
  };
  const visibleEvents = eventScope === "important" ? [] : events.filter((event) => event.collectionId === activeCollectionId && matchesView(event) && matchesDateScope(event.date) && (categoryFilter === "all" || event.categoryId === categoryFilter));
  const visibleImportantEvents = eventScope === "regular" || !importantInView ? [] : importantEvents.filter((event) => matchesImportantDateScope(event) && (importantKind === "all" || event.kind === importantKind));
  const orientationControl = <div className="flex h-8 items-center rounded-md border bg-background p-0.5" role="group" aria-label="时间线布局方向" data-timeline-orientation-control><button type="button" aria-pressed={timelineOrientation === "vertical"} onClick={() => changeOrientation("vertical")} className={`h-7 rounded px-2 text-[10px] font-medium ${timelineOrientation === "vertical" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}>竖向排列</button><button type="button" aria-pressed={timelineOrientation === "horizontal"} onClick={() => changeOrientation("horizontal")} className={`h-7 rounded px-2 text-[10px] font-medium ${timelineOrientation === "horizontal" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}>横向排列</button></div>;

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col transition-colors" style={{ background: canvasThemes[activePresentation?.theme ?? "rainbow"][theme] }}>
      {timelineOrientation === "vertical" ? <>
      <div className="timeline-toolbar flex min-h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b bg-card px-3 py-1.5">
        <select aria-label="切换时间线视图" value={activeView?.id ?? "view_all"} onChange={(event) => { void selectTimelineView(event.target.value); selectEvent(null); }} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none">{timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
        <select aria-label="按事件分类筛选" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); selectEvent(null); }} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none"><option value="all">全部分类</option>{eventCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <select aria-label="时间线显示范围" value={eventScope} onChange={(event) => setEventScope(event.target.value as typeof eventScope)} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none"><option value="all">全部内容</option><option value="regular">仅事件与卡片</option><option value="important">仅关键倒计时</option></select>
        <select aria-label="按日期查看过去或将来" value={dateScope} onChange={(event) => { setDateScope(event.target.value as typeof dateScope); selectEvent(null); }} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none" title="今天与进行中的跨日事件会同时保留"><option value="all">全部日期</option><option value="past">只看过去</option><option value="future">只看将来</option></select>
        {orientationControl}
        <Button data-manage-timeline-views size="sm" variant="secondary" className="h-8 shrink-0 px-2 text-[10px]" onClick={() => setTimelineViewsOpen(true)}><Layers3 className="h-3.5 w-3.5"/>时间线视图</Button>
        <Button size="sm" variant="secondary" className="h-8 shrink-0 px-2 text-[10px]" onClick={() => { setImportantEditId(null); setImportantDialogOpen(true); }}><Star className="h-3.5 w-3.5"/>重要事件</Button>
      </div>
      {eventScope === "important" ? <VerticalTimeline events={[]} importantEvents={visibleImportantEvents} selectedId={selectedEventId} onSelect={selectEvent} onOpen={() => onEventOpened?.()} onOpenCardLibrary={() => setCardLibraryOpen(true)}/> : <VerticalTimeline events={visibleEvents} importantEvents={visibleImportantEvents} selectedId={selectedEventId} onSelect={selectEvent} onOpen={() => onEventOpened?.()} onOpenCardLibrary={() => setCardLibraryOpen(true)}/>}
      </> : <>
      {touchUi && <MobileTimelineControls
        mode={interactionMode}
        onModeChange={changeInteractionMode}
        timelineViews={timelineViews}
        activeViewId={activeView?.id ?? "view_all"}
        onViewChange={(id) => { void selectTimelineView(id); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }}
        orientation={timelineOrientation}
        onOrientationChange={changeOrientation}
        categories={eventCategories}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={(id) => { setCategoryFilter(id); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }}
        eventScope={eventScope}
        onEventScopeChange={(scope) => { setEventScope(scope); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }}
        dateScope={dateScope}
        onDateScopeChange={(scope) => { setDateScope(scope); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }}
        importantKind={importantKind}
        onImportantKindChange={setImportantKind}
        importantVisibility={importantLayerVisibility}
        onImportantVisibilityChange={(layer, visible) => void setImportantLayerVisibility(layer, visible)}
        fixedCardZoom={fixedCardZoom}
        onFixedCardZoomChange={(enabled) => void setFixedCardZoom(enabled)}
        presentations={presentations}
        activePresentationId={activePresentationId}
        onPresentationChange={(id) => void selectPresentation(id)}
        timeAdjustMode={timeAdjustMode}
        onTimeAdjustModeChange={setTimeAdjustMode}
        continuousAdd={continuousAdd}
        onContinuousAddChange={setContinuousAdd}
        onAddEvent={openCreateEvent}
        onOpenCardLibrary={() => setCardLibraryOpen(true)}
        onLocateToday={locateToday}
        onZoomOut={() => zoomAtCenter(0.55)}
        onZoomIn={() => zoomAtCenter(1.8)}
        onOpenPresentation={() => setPresentationOpen(true)}
        onOpenTimelineViews={() => setTimelineViewsOpen(true)}
        onOpenImportantEvents={() => { setImportantEditId(null); setImportantDialogOpen(true); }}
      />}
      {!touchUi && <div className="timeline-toolbar flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-card px-3 py-1.5">
        <div className="hidden items-center gap-2 text-xs text-muted-foreground 2xl:flex"><span className="font-medium text-foreground">点击时间轴空白处直接新增</span><span>·</span><span>拖动空白区域平移</span><span>·</span><span>滚轮缩放</span></div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          {orientationControl}
          <Button size="sm" onClick={openCreateEvent}><Plus className="h-3.5 w-3.5" />新增事件</Button>
          <button type="button" onClick={() => setTimeAdjustMode((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${timeAdjustMode ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title="开启后横向拖动时间节点修改真实日期"><Clock3 className="h-3.5 w-3.5" />调整事件时间</button>
          <button type="button" onClick={() => setContinuousAdd((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${continuousAdd ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title="按 Enter 创建后继续点击其他日期新增"><Repeat2 className="h-3.5 w-3.5" />连续新增</button>
          <div className="flex h-8 items-center rounded-md border bg-background p-0.5" role="group" aria-label="时间轴粗细">
            {([2, 6, 16] as const).map((value) => <button key={value} type="button" onClick={() => void setAxisThickness(value)} className={`h-7 rounded px-2 text-[10px] transition-colors ${axisThickness === value ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`} title={`时间轴粗细 ${value}px`}>{value}px</button>)}
            <input aria-label="自定义时间轴粗细" type="number" min="1" max="24" value={axisThickness} onChange={(e) => { if (e.target.value !== "") void setAxisThickness(Number(e.target.value)); }} title="自定义 1–24px，屏幕尺寸固定，不随缩放变化" className="h-7 w-10 border-l bg-transparent px-1 text-center text-[10px] font-semibold text-foreground outline-none" />
          </div>
          <select aria-label="展示方案" value={activePresentationId} onChange={(e) => void selectPresentation(e.target.value)} className="h-8 max-w-32 rounded-md border bg-background px-2 text-[11px] outline-none" title="切换展示方案">{presentations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select aria-label="切换时间线视图" value={activeView?.id ?? "view_all"} onChange={(e) => { void selectTimelineView(e.target.value); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 max-w-36 rounded-md border bg-background px-2 text-[11px] outline-none" title="切换多时间线视图">{timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
          <Button data-manage-timeline-views size="sm" variant="secondary" className="h-8 px-2 text-[10px]" onClick={() => setTimelineViewsOpen(true)} title="新建、编辑和删除专题时间线"><Layers3 className="h-3.5 w-3.5"/>时间线视图</Button>
          <select aria-label="时间线显示范围" value={eventScope} onChange={(e) => { setEventScope(e.target.value as "all" | "regular" | "important"); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-[11px] outline-none" title="选择显示全部、普通事件或重要事件"><option value="all">全部事件</option><option value="regular">仅普通事件</option><option value="important">仅重要事件</option></select>
          <select aria-label="按日期查看过去或将来" value={dateScope} onChange={(e) => { setDateScope(e.target.value as typeof dateScope); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-[11px] outline-none" title="今天与进行中的跨日事件会同时保留"><option value="all">全部日期</option><option value="past">只看过去</option><option value="future">只看将来</option></select>
          {eventScope !== "regular" && <select aria-label="重要事件类型筛选" value={importantKind} onChange={(e) => setImportantKind(e.target.value as "all" | ImportantEventKind)} className="h-8 rounded-md border bg-background px-2 text-[11px] outline-none" title="筛选悬浮的重要事件类型"><option value="all">全部重要类型</option>{(Object.entries(importantKindLabels) as Array<[ImportantEventKind, string]>).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          {eventScope !== "important" && <select aria-label="按事件分类筛选" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-[11px] outline-none" title="按事件分类筛选"><option value="all">全部分类</option>{eventCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
          <Button data-open-important-events size="sm" variant="secondary" onClick={() => { setImportantEditId(null); setImportantDialogOpen(true); }} title="管理重要事件、假期、考试和截止日期"><Star className="h-3.5 w-3.5" />重要事件<span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] text-muted-foreground">{visibleImportantEvents.length}</span></Button>
          <div className="flex h-8 items-center rounded-md border bg-background p-0.5" role="group" aria-label="重要事件显示方式">
            <button type="button" data-important-layer-toggle="rail" aria-pressed={importantLayerVisibility.rail} onClick={() => void setImportantLayerVisibility("rail", !importantLayerVisibility.rail)} className={`h-7 rounded px-2 text-[10px] font-medium transition-colors ${importantLayerVisibility.rail ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`} title="开启或关闭顶部关键倒计时栏">顶部倒计时</button>
            <button type="button" data-important-layer-toggle="anchored" aria-pressed={importantLayerVisibility.anchored} onClick={() => void setImportantLayerVisibility("anchored", !importantLayerVisibility.anchored)} className={`h-7 rounded px-2 text-[10px] font-medium transition-colors ${importantLayerVisibility.anchored ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`} title="开启或关闭时间轴内按真实日期刷新显示的关键倒计时">时间轴显示</button>
          </div>
          <button type="button" data-fixed-cards-toggle aria-pressed={fixedCardZoom} onClick={() => void setFixedCardZoom(!fixedCardZoom)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[10px] font-medium transition-colors ${fixedCardZoom ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title={fixedCardZoom ? "默认模式：缩放时卡片保持屏幕大小和上下位置，左右位置仍随时间轴移动" : "已关闭固定模式：卡片会随画布一起缩放和移动"}><span className={`h-1.5 w-1.5 rounded-full ${fixedCardZoom ? "bg-primary" : "bg-muted-foreground/45"}`} />固定卡片</button>
          <Button size="sm" variant="secondary" onClick={() => setPresentationOpen(true)} title="编辑组件与展示方案"><Palette className="h-3.5 w-3.5" />展示</Button>
          <select aria-label="定位年份" className="h-8 rounded-md border bg-background px-2 text-xs outline-none" defaultValue="" onChange={(e) => { jumpYear(e.target.value); e.target.value = ""; }}><option value="" disabled>定位年份</option>{[2000, 2010, 2020, 2025, 2026, 2030, 2050, 2075, 2100].map((year) => <option key={year} value={year}>{year}</option>)}</select>
          <Button size="sm" variant="secondary" onClick={locateToday} title="回到今天"><CalendarClock className="h-3.5 w-3.5" />回到今天</Button>
          <div className="flex h-8 items-center overflow-hidden rounded-md border bg-background"><button className="grid h-8 w-8 place-items-center hover:bg-secondary" onClick={() => zoomAtCenter(0.55)} title="缩小"><Minus className="h-3.5 w-3.5" /></button><button className="h-8 min-w-14 border-x px-2 text-[11px] text-muted-foreground hover:bg-secondary" onClick={resetCamera} title="显示完整时间范围">{camera.zoom < 1 ? `${(camera.zoom * 100).toFixed(camera.zoom < 0.1 ? 1 : 0)}%` : `${camera.zoom.toFixed(1)}×`}</button><button className="grid h-8 w-8 place-items-center hover:bg-secondary" onClick={() => zoomAtCenter(1.8)} title="放大"><Plus className="h-3.5 w-3.5" /></button></div>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={resetCamera} title="定位画布"><LocateFixed className="h-4 w-4" /></Button>
        </div>
      </div>}
      <div ref={viewportRef} data-timeline-viewport className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden outline-none" onPointerDown={beginPan}>
        <div className="absolute left-0 top-0 origin-top-left will-change-transform" style={{ width: WORLD.width, height: WORLD.height, transform: `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.zoom})` }}>
          <TimelineSvg events={visibleEvents} selectedId={selectedEventId} zoom={camera.zoom} thickness={axisThickness} timeAdjustMode={timeAdjustMode} viewStartX={viewStartX} viewEndX={viewEndX} presentation={activePresentation} fixedScreenCards={fixedCardZoom} onNodePointerDown={beginNodeTimeDrag} />
          {guides.x !== null && <div data-alignment-guide="x" className="pointer-events-none absolute bottom-0 top-0 z-[8] w-px bg-primary/80 shadow-[0_0_0_1px_rgba(53,104,201,.15)]" style={{ left: guides.x }} />}
          {guides.y !== null && <div data-alignment-guide="y" className="pointer-events-none absolute left-0 right-0 z-[8] h-px bg-primary/80 shadow-[0_0_0_1px_rgba(53,104,201,.15)]" style={{ top: guides.y }} />}
        </div>
        <div className="absolute inset-0 z-[4]">
          {visibleEvents.map((event) => {
            const media = coverMedia(event.id);
            return <EventCard key={event.id} event={event} left={camera.panX + event.x * camera.zoom} top={camera.panY + event.y * camera.zoom} presentation={activePresentation} visualScale={cardScreenScale} imageUrl={media.imageUrl} videoUrl={media.videoUrl} selected={selectedIds.has(event.id)} photoCount={assetRefs.filter((ref) => ref.eventId === event.id).length} dragging={draggingId === event.id} dark={theme === "dark"} onPointerDown={touchUi && interactionMode === "browse" ? undefined : (e) => beginCardDrag(e, event.id)} onResizePointerDown={(e, mode) => beginResize(e, event.id, mode)} showResizeHandles={!touchUi || interactionMode === "edit"} onToggleDeadline={() => toggleDeadlineComplete(event.id)} />;
          })}
        </div>
        {importantLayerVisibility.rail && <ImportantEventsLayer events={visibleImportantEvents} camera={camera} viewport={viewportSize} showMarkers={!importantLayerVisibility.anchored} compact={touchUi} allowCanvasPan={touchUi && interactionMode === "browse"} interactive={!(touchUi && interactionMode === "edit")} onOpen={(id) => { setImportantEditId(id); setImportantDialogOpen(true); }} />}
        {importantLayerVisibility.anchored && <AnchoredImportantEventsLayer events={visibleImportantEvents} camera={camera} viewport={viewportSize} topInset={importantLayerVisibility.rail ? (touchUi ? 116 : 174) : touchUi ? 8 : 12} compact={touchUi} allowCanvasPan={touchUi && interactionMode === "browse"} interactive={!touchUi} onOpen={(id) => { setImportantEditId(id); setImportantDialogOpen(true); }} />}
        <TimelineScaleOverlay camera={camera} viewport={viewportSize} presentation={activePresentation} thickness={axisThickness} />
        {templateDrag?.valid && <div data-template-drop-indicator className="pointer-events-none absolute inset-0 z-[36]"><div className="absolute inset-y-0 w-px border-l border-dashed border-primary/70" style={{ left: camera.panX + dateToAxisX(templateDrag.date) * camera.zoom }}/><div className="absolute -translate-x-1/2 rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground shadow" style={{ left: camera.panX + dateToAxisX(templateDrag.date) * camera.zoom, top: 8 }}>{templateDrag.date}</div>{(() => { const template = cardTemplates.find((item) => item.id === templateDrag.id); if (!template) return null; return <div className="absolute rounded-xl border-2 border-dashed border-primary/70 bg-primary/10" style={{ left: templateDrag.screenX - template.previewEvent.width * FIXED_CARD_SCREEN_SCALE / 2, top: templateDrag.screenY - template.previewEvent.height * FIXED_CARD_SCREEN_SCALE / 2, width: template.previewEvent.width * FIXED_CARD_SCREEN_SCALE, height: template.previewEvent.height * FIXED_CARD_SCREEN_SCALE }}/>; })()}</div>}
        {!touchUi && <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border bg-card/95 px-2 py-1 text-[10px] text-muted-foreground shadow-sm">{selectedIds.size > 1 ? `已选择 ${selectedIds.size} 个事件 · 拖动可批量移动` : selectedIds.size === 1 ? "已选择事件 · 右侧可编辑" : "未选择事件"}</div>}
        {quickCreate && (
          <form data-quick-create onSubmit={submitQuickCreate} className={`absolute z-30 -translate-x-1/2 rounded-xl border bg-card p-3 text-card-foreground shadow-2xl ${touchUi ? "w-[min(288px,calc(100%-24px))]" : "w-72"}`} style={{ left: quickCreate.screenX, top: quickCreate.screenY }}>
            <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-semibold text-primary">{quickCreate.date} · 直接新增</span><button type="button" onClick={() => { setQuickCreate(null); setQuickTitle(""); }} className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-secondary"><X className="h-3.5 w-3.5" /></button></div>
            <input autoFocus value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQuickCreate(null); setQuickTitle(""); } }} placeholder="输入事件标题，按 Enter 创建" className="h-9 w-full rounded-lg border bg-background px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground"><span>{touchUi ? "创建后可继续补充内容" : "创建后可在右侧继续编辑"}</span><label className="flex cursor-pointer items-center gap-1"><input type="checkbox" checked={continuousAdd} onChange={(e) => setContinuousAdd(e.target.checked)} />连续新增</label></div>
          </form>
        )}
      </div>
      </>}
      <PresentationDialog open={presentationOpen} onOpenChange={setPresentationOpen} />
      <ImportantEventsDialog open={importantDialogOpen} onOpenChange={(open) => { setImportantDialogOpen(open); if (!open) setImportantEditId(null); }} initialEventId={importantEditId} />
      <TimelineViewsDialog open={timelineViewsOpen} onOpenChange={setTimelineViewsOpen}/>
      <CardTemplateLibrary open={cardLibraryOpen} onOpenChange={(open) => { setCardLibraryOpen(open); localStorage.setItem("lifeWorkshop.cardLibraryOpen", String(open)); }} dark={theme === "dark"} compact={touchUi} onDragMove={moveTemplateDrag} onDrop={(templateId, clientX, clientY) => { void dropTemplate(templateId, clientX, clientY); if (touchUi) { setCardLibraryOpen(false); localStorage.setItem("lifeWorkshop.cardLibraryOpen", "false"); } }} onTapTemplate={(templateId) => void addTemplateAtView(templateId)} />
    </div>
  );
}
