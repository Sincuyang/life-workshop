import { resolveRows, overlaps, type Range as FreeRange } from "../arrangement/arrangement";
import { TimelineFreeCanvas } from "../arrangement/ArrangementPage";
import {CardLinks} from "./CardLinks";
import {TimelineQuickRemoval} from "./TimelineQuickRemoval";

import { safeArtPresentation } from "../../components/artPlayback";
import {ArtDesk} from "../../components/ArtDesk";
import { TimelinePosition } from "./TimelinePosition";
import "./phoneLandscape.css";
import "./timelineFocus.css";
import { ContentOnly, TimelineFullscreen } from "./TimelineFocus";
import { TimelineMore } from "./TimelineMore";
import { DockTools, useRailButtons } from "./TimelineDock";
import { useViewChange } from "../../components/useViewChange";
import {TodayControl,TodayMarkerHorizontal} from "./TodayControl";
import {resizePhoto} from "./photoSize";
import {usePeople} from "../../components/BondBook";
import {bondGroups} from "../../lib/bonds";
import {ProfilePanel} from "../../components/ProfilePanel";
import { createTouchGlide } from "../../lib/touchGlide";
import {activityGroups} from "./activityGroups";
import { viewportCards } from "./viewportCards";
import {ActivityBubbles} from "./ActivityBubbles";
import {useCatalog} from "./useCatalog";
import { AgeBook } from "./AgeBook";
import { localDateValue } from "../../lib/localDate";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Maximize2, Minimize2, Search, ListFilter, SlidersHorizontal, Clock3, Layers3, Minus, Palette, Plus, Repeat2, Star, X } from "lucide-react";
import { useAppStore } from "../../store";
import type { CameraState, PresentationRecord } from "../../types";
import { AXIS, FIXED_CARD_SCREEN_SCALE, MAX_CARD, MIN_CARD, limitHorizontalPan, nearAxis, yearView, zoomAround, WORLD, axisXToDate, cardVisualScale, dateToAxisX, keepAxisInView, screenToWorld } from "./coords";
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
import { addDaysToDateKey, type CardTemplateId } from "./cardTemplates";
import { TimelineViewsDialog } from "../../components/TimelineViewsDialog";
import { VerticalTimeline } from "./VerticalTimeline";
import { useCoarsePointer } from "../../lib/useCoarsePointer";
import { MobileTimelineControls, type TimelineInteractionMode } from "./MobileTimelineControls";
import { resolveEventMedia } from "./eventMedia";
import { useTodayKey } from "../../lib/useTodayKey";
import { eventPolicy } from "../../lib/eventPolicy";
import { EventVisibility, type ManagerTab } from "./EventVisibility";
import { TimelineNavigator } from "./TimelineNavigator";
import { horizontalCameraForOffset, horizontalNavigationMetrics } from "./timelineNavigation";
import { CanvasModeBar } from "../../components/CanvasModeBar";
import { deriveTimelineOverviewProjection, fitTimelineOverview as fitTimelineProjection, timelineCardScreenScale } from "./timelineOverview";
import { Clapperboard, ArrowDownUp, ArrowLeftRight } from "lucide-react";
import { MemoryPlayer } from "./MemoryPlayer";
import { MemoryTimeline } from "./MemoryTimeline";
import { memoryModes } from "./MemorySettings";
import type { MemoryLayout } from "../../types";
import { memoryLayout, filterPresentationEvents, normalizePresentation, presentationBackgroundStyle, presentationsForTimeline, resolvePresentationForTimeline } from "../../lib/presentationSchemes";

function coverMedia(eventId: string) {
  const state = useAppStore.getState();
  const event = state.events.find((item) => item.id === eventId);
  return event ? resolveEventMedia(event, state.assets, state.assetUrls) : { imageUrl: "", videoUrl: "" };
}

export function TimelineCanvas({ onEventOpened }: { onEventOpened?: () => void }) {
  const { events, assetRefs, selectedEventId, selectEvent, camera: storedCamera, axisThickness, setAxisThickness, presentations, activePresentationId, selectPresentation, theme, activeCollectionId, eventCategories, importantEvents, importantLayerVisibility, fixedCardZoom, setFixedCardZoom, timelineViews, activeTimelineViewId, selectTimelineView, timelineOrientation, setTimelineOrientation, setCamera, persistCamera, updateEventRect, persistEventRect, reprojectEventRects, persistEventRects, updateEventFields, persistEventFields, createEvent, openCreateEvent, presentationDefaults, setCamera: saveCamera } = useAppStore();
  const assetUrls = useAppStore(state => state.assetUrls);
  const assets = useAppStore(state => state.assets);
  const mediaCounts = useMemo(() => {
    const counts = new Map<string,number>();
    for (const ref of assetRefs) counts.set(ref.eventId, (counts.get(ref.eventId) ?? 0) + 1);
    return counts;
  }, [assetRefs]);
  const covers = useMemo(() => new Map(assets.map(asset => [asset.id,asset])), [assets]);
  const {people}=usePeople();
  const [bondScope,setBondScope]=useState("");

  const touchUi = useCoarsePointer(true);
  const navigate = useNavigate();
  const route = useLocation();
  const [search,setSearch]=useSearchParams();
  const showcase=search.get("mode")==="showcase";
  const contentOnly = useContext(ContentOnly);
  const aggregate=search.get("columns")==="all";
  const workspace=useAppStore(s=>s.activeWorkspaceId);
  const collections=useAppStore(s=>s.collections);
  const columns=useMemo(()=>new Map(collections.filter(c=>c.workspaceId===workspace).map(c=>[c.id,c.name])),[collections,workspace]);
  const [management, manage] = useState<ManagerTab>();
  const [pendingNotice, setPendingNotice] = useState(false);
  const [movingDateId, moveDate] = useState<string>();
  const todayKey = useTodayKey();
  useEffect(() => { setPendingNotice(false); }, [activeCollectionId, showcase]);
  const daily = useMemo(() => new Set(events.flatMap(event => {
    if (aggregate ? !columns.has(event.collectionId ?? "") || (event.workspaceId && event.workspaceId!==workspace)
                  : event.collectionId !== activeCollectionId) return [];
    const policy = eventPolicy(event, todayKey);
    // Do not make a node vanish in the middle of a date drag.
    return policy.daily || (!showcase && !policy.hidden && event.id === movingDateId) ? [event.id] : [];
  })), [events, activeCollectionId, todayKey, showcase, movingDateId, aggregate, columns, workspace]);
  useEffect(() => {
    if (showcase) manage(undefined);
    const tab = search.get("manage");
    if (!tab) return;
    if (!showcase && (tab === "all" || tab === "pending" || tab === "legacy" || tab === "hidden")) manage(tab);
    const next = new URLSearchParams(search);
    next.delete("manage");
    setSearch(next, { replace: true });
  }, [search, setSearch, showcase]);
  const [presentationPreview,setPresentationPreview]=useState<PresentationRecord|null>(null);
  const [overviewNotice,setOverviewNotice]=useState("");
  const {resolveTemplate:lookup}=useCatalog();
  const [immersive, setImmersive] = useState(false);
  const [panel, setPanel] = useState<"filter" | "settings" | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const togglePanel = (name: "filter" | "settings") => setPanel(current => current === name ? null : name);
  // Older preferences may contain both flags. Keep the date marker without reviving the floating panel.
  const countdownMode = importantLayerVisibility.rail ? "rail" : importantLayerVisibility.anchored ? "anchored" : "off";
  const setCountdownMode = useAppStore(state => state.setCountdownMode);
  useEffect(() => { setPanel(null); }, [timelineOrientation, touchUi]);
  useLayoutEffect(() => { if (immersive) fitTimelineOverview(); }, [immersive, timelineOrientation, touchUi]);
  useEffect(() => {
    if (!panel && !immersive) return;
    const outside = (event: PointerEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node) && !(event.target as Element).closest('[data-age-book-dialog]')) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (contentOnly || event.key !== "Escape" || document.querySelector('[role="dialog"]')) return;
      event.stopImmediatePropagation();
      setPanel(null);
      setImmersive(false);
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [panel, immersive, contentOnly]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [timeAdjustMode, setTimeAdjustMode] = useState(false);
  const [continuousAdd, setContinuousAdd] = useState(false);
  const [interactionMode, setInteractionMode] = useState<TimelineInteractionMode>("browse");
  const [quickCreate, setQuickCreate] = useState<{ screenX: number; screenY: number; worldX: number; worldY: number; date: string } | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  // A manually placed card can be outside the allowed axis pan range.
  // Preview it without persisting an out-of-bounds camera or moving the card.
  const [recordFocus, setRecordFocus] = useState<{ id: string; base: CameraState; view: CameraState }>();
  const focused = recordFocus?.base === storedCamera ? recordFocus : undefined;
  const camera = focused?.view ?? storedCamera;
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 700 });
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [playMemories, setPlayMemories] = useState(false);
  const [playArt, setPlayArt] = useState(false);
  useEffect(() => { setPlayArt(false); setPlayMemories(false); }, [showcase, activeCollectionId, activeTimelineViewId, activePresentationId]);
  const [design,setDesign]=useState(false);
  function openArtItem(id: string, source?: "event"|"important") {
    setPlayArt(false);
    if (source!=="event" && visibleImportantEvents.some(e=>e.id===id)) {
      setImportantEditId(id); setImportantDialogOpen(true); return;
    }
    selectEvent(id); onEventOpened?.();
  }
  const artButton=<button data-axis-art aria-label="时间轴设计" title="时间轴设计" className="flex h-9 shrink-0 items-center gap-1 rounded-lg border bg-background px-2 text-xs" onClick={()=>{setPanel(null);setDesign(true);setPresentationOpen(true)}}><Palette size={15}/><span className="hidden lg:inline">美术</span></button>;
  useEffect(()=>{setBondScope("")},[activeCollectionId]);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [eventScope, setEventScope] = useState<"all" | "regular" | "important">("all");
  const [dateScope, setDateScope] = useState<"all" | "past" | "future">("all");
  const [importantKind, setImportantKind] = useState<"all" | ImportantEventKind>("all");
  const [importantDialogOpen, setImportantDialogOpen] = useState(false);
  const [importantEditId, setImportantEditId] = useState<string | null>(null);
  const [cardLibraryOpen, setCardLibraryOpen] = useState(() => search.has("box")||(!touchUi && localStorage.getItem("lifeWorkshop.cardLibraryOpen") === "true"));
  const [templateDrag, setTemplateDrag] = useState<{ id: CardTemplateId; screenX: number; screenY: number; date: string; valid: boolean } | null>(null);
  const [timelineViewsOpen, setTimelineViewsOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(selectedEventId ? [selectedEventId] : []));
  const selectionRef = useRef<Set<string>>(new Set(selectedEventId ? [selectedEventId] : []));
  const visibleIds = useRef<string[]>([]);
  useLayoutEffect(() => {
    if (selectedEventId && !daily.has(selectedEventId)) selectEvent(null);
    if ([...selectionRef.current].some(id => !daily.has(id))) {
      selectionRef.current = new Set([...selectionRef.current].filter(id => daily.has(id)));
      setSelectedIds(selectionRef.current);
    }
  }, [daily, selectedEventId, selectEvent]);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const touchPoints = useRef(new Map<number, { x: number; y: number }>());
  const skipSelectionSync = useRef(false);
  const activePresentation = useMemo(() => resolvePresentationForTimeline(presentations, activePresentationId, presentationDefaults, activeCollectionId, activeTimelineViewId),
    [presentations, activePresentationId, presentationDefaults, activeCollectionId, activeTimelineViewId]);
  const dragEndRef = useRef<((cancelled?: boolean) => void) | null>(null);
  const locateAnimationRef = useRef<number | null>(null);
  const verticalDateRef = useRef<string | null>(null);
  const pendingHorizontalDateRef = useRef<string | null>(null);
  const verticalAnchorDateRef = useRef<string | null>(null);
  const overviewReturn=useRef<{camera:CameraState;panel:"filter"|"settings"|null;quickCreate:typeof quickCreate;quickTitle:string;selectedEventId:string|null;selectedIds:Set<string>;viewport:{width:number;height:number}}|null>(null);
  const effectiveFixedCardZoom = fixedCardZoom && !immersive;
  const rawPresentation = useMemo(() => normalizePresentation(presentationPreview ?? activePresentation ?? presentations[0], timelineOrientation),
    [presentationPreview, activePresentation, presentations, timelineOrientation]);
  const effectivePresentation = useMemo(() => showcase ? safeArtPresentation(rawPresentation) : rawPresentation,
    [showcase, rawPresentation]);
  const sceneFocus = useRef<string>();
  const [startEntry,setStartEntry] = useState<string>();
  const [layoutOverride,setLayoutOverride] = useState<MemoryLayout | null>();
  const [quiet,setQuiet] = useState(false);
  useEffect(() => { setLayoutOverride(undefined); setQuiet(false); }, [showcase,activePresentationId,activeCollectionId,activeTimelineViewId]);
  const freeCanvas=showcase && search.get("layout")==="free";
  const [freeRange,setFreeRange]=useState<FreeRange>();
  const [freeFocus,setFreeFocus]=useState("");
  useEffect(()=>{setFreeRange(undefined);setFreeFocus("");setQuiet(false)},[freeCanvas,activeTimelineViewId,activeCollectionId]);
  const configuredScene = presentationPreview ? effectivePresentation.display?.memory :
    showcase ? (layoutOverride === undefined ? effectivePresentation.display?.memory : layoutOverride ?? undefined) : undefined;
  const scene=freeCanvas?undefined:configuredScene;
  const viewingMemory = !!scene || freeCanvas;
  const showToolbar = showcase && !(quiet && viewingMemory);
  const showcaseToolbar = useRailButtons(touchUi && showToolbar);
  const canvasMode = showcase ? "presentation" : immersive ? "overview" : "edit";
  const canvasSurface = useViewChange(canvasMode + ":" + (freeCanvas ? "free" : scene?.mode ?? timelineOrientation), "canvas");
  const art = effectivePresentation.display?.art;
  const extendedPresentation = showcase || presentationPreview !== null;
  const visualPresentation = extendedPresentation ? effectivePresentation : activePresentation;
  const availablePresentations = useMemo(() => presentationsForTimeline(presentations, activeCollectionId, activeTimelineViewId),
    [presentations, activeCollectionId, activeTimelineViewId]);
  const presentationAxisThickness = extendedPresentation ? effectivePresentation.display!.axis.thickness : axisThickness;
  const presentationLayout = effectivePresentation.display!.layout;
  const requestedShowcase = useRef<string>();
  const showcaseEntry = useRef(false);
  const wasShowcase = useRef(false);
  const editPreviewOriginOrientation = useRef<"horizontal" | "vertical" | null>(null);

  useEffect(() => {
    if (viewingMemory || !(showcase || presentationPreview)) return;
    if (timelineOrientation !== presentationLayout) void setTimelineOrientation(presentationLayout);
  }, [viewingMemory, showcase, presentationPreview, presentationLayout, timelineOrientation]);

  useEffect(() => {
    if (viewingMemory) return;
    if (presentationPreview && !showcase) {
      if (!editPreviewOriginOrientation.current) editPreviewOriginOrientation.current = timelineOrientation;
      return;
    }
    if (!presentationPreview && !showcase && editPreviewOriginOrientation.current) {
      const desired = activePresentation.display?.layout ?? editPreviewOriginOrientation.current;
      editPreviewOriginOrientation.current = null;
      if (timelineOrientation !== desired) void setTimelineOrientation(desired);
    }
  }, [viewingMemory, presentationPreview, showcase, activePresentation, timelineOrientation]);

  useEffect(() => {
    if (!showcase) { showcaseEntry.current = false; return; }
    if (showcaseEntry.current) return;
    showcaseEntry.current = true;
    const state = useAppStore.getState();
    const available = presentationsForTimeline(state.presentations, state.activeCollectionId, state.activeTimelineViewId);
    const target = available.find(item => item.id === requestedShowcase.current)
      ?? available.find(item => item.id === state.presentationDefaults[state.activeCollectionId]) ?? available.find(item => item.id === state.activePresentationId) ?? available[0];
    requestedShowcase.current = undefined;
    if (target && target.id !== state.activePresentationId) void state.selectPresentation(target.id);
    if (state.selectedEventId) state.selectEvent(null);
    setDesign(false); setPanel(null); setImmersive(false); setQuickCreate(null);
    selectionRef.current = new Set(); setSelectedIds(selectionRef.current);
  }, [showcase, activeCollectionId, activeTimelineViewId, presentationDefaults]);

  useEffect(() => {
    if (wasShowcase.current && !showcase) { setPresentationPreview(null); setPresentationOpen(false); }
    wasShowcase.current = showcase;
  }, [showcase]);

  /** Synchronous policy read for native listeners and pointer closures: Overview temporarily uses free-scale cards without changing saved preference. */
  function isFixedScaleActive(): boolean { return useAppStore.getState().fixedCardZoom && overviewReturn.current === null; }
  const [glide] = useState(createTouchGlide);
  // While zooming, event rectangles remain in their original coordinate
  // system. Derive visible geometry and materialize it only when settling.
  const projectionFrom = useRef<CameraState>();
  function previewZoom(next: CameraState) {
    const state = useAppStore.getState();
    if (isFixedScaleActive() && next.zoom !== state.camera.zoom) projectionFrom.current ??= state.camera;
    state.setCamera(next);
  }
  function settleZoom() {
    const from = projectionFrom.current;
    const state = useAppStore.getState();
    projectionFrom.current = undefined;
    if (from && from.zoom !== state.camera.zoom) {
      state.reprojectEventRects(from, state.camera);
      void state.persistEventRects();
    }
    if (!overviewReturn.current) void state.persistCamera();
  }

  function cancelLocateAnimation() {
    glide.stop();
    if (locateAnimationRef.current !== null) {
      cancelAnimationFrame(locateAnimationRef.current);
      locateAnimationRef.current = null;
      settleZoom();
    }
  }

  function safeCamera(cameraState: CameraState, viewportHeight: number) {
    if (overviewReturn.current) return cameraState;
    const width = viewportRef.current?.clientWidth ?? 0;
    return keepAxisInView(limitHorizontalPan(cameraState, width), viewportHeight, 104);
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let wheelTimer: number | undefined, wheelFrame: number | undefined;
    let queued: CameraState | undefined;
    const draw = () => {
      wheelFrame = undefined;
      if (queued) previewZoom(queued);
      queued = undefined;
    };
    const finishWheel = () => {
      if (wheelTimer === undefined) return;
      window.clearTimeout(wheelTimer);
      wheelTimer = undefined;
      if (wheelFrame !== undefined) cancelAnimationFrame(wheelFrame);
      draw();
      settleZoom();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (dragEndRef.current) return;
      cancelLocateAnimation();
      const rect = viewport.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const factor = Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.008 : 0.0015));
      // Compose all deltas at their original anchors before painting.
      queued = safeCamera(zoomAround(queued ?? useAppStore.getState().camera, factor, event.clientX - rect.left, event.clientY - rect.top), rect.height);
      if (wheelFrame === undefined) wheelFrame = requestAnimationFrame(draw);
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(finishWheel, 180);
    };
    const interrupt = () => { glide.stop(); finishWheel(); };
    const abort = () => { interrupt(); cancelLocateAnimation(); dragEndRef.current?.(true); };
    const bindings = new AbortController();
    const signal = bindings.signal;
    viewport.addEventListener("wheel", onWheel, { passive: false, signal });
    window.addEventListener("pointerdown", interrupt, {capture:true, signal});
    window.addEventListener("keydown", interrupt, {capture:true, signal});
    window.addEventListener("resize", abort, {signal});
    window.addEventListener("blur", abort, {signal});
    window.addEventListener("pagehide", abort, {signal});
    document.addEventListener("visibilitychange", abort, {signal});
    return () => { bindings.abort(); abort(); };
  }, [timelineOrientation, viewingMemory, showcase, activeCollectionId, glide]);

  const previousSize = useRef({ width: 0, height: 0 });
  useLayoutEffect(() => {
    // The modal owns its viewport. Reconcile a real orientation change once, on return.
    if (playMemories) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => {
      const width = viewport.clientWidth, height = viewport.clientHeight;
      if (!width || !height) return;
      const old = previousSize.current;
      // A return from the vertical list may carry a new date but the same viewport size.
      if (old.width === width && old.height === height && !pendingHorizontalDateRef.current) return;
      previousSize.current = { width, height };
      setViewportSize({ width, height });
      if (overviewReturn.current) { cancelLocateAnimation(); dragEndRef.current?.(true); return; }
      // The overview footer appears/disappears inside the same column this
      // observer measures. A height-only change must not abort a locate-today
      // animation; a real width/orientation resize still cancels it.
      if (!(old.width === width && old.height !== height && locateAnimationRef.current !== null)) cancelLocateAnimation();
      dragEndRef.current?.(true);
      const state = useAppStore.getState();
      const c = state.camera;
      // Opening a result has its own camera target. The default year fit would
      // otherwise reproject fixed-size cards before we can locate the result.
      const openingRecord = selectedEventId && route.state?.locateRecord === selectedEventId && daily.has(selectedEventId);
      const initial = !openingRecord && !old.width && c.zoom === 0.27 && c.panX === -20 && c.panY === 220;
      const resized = old.width ? { ...c, panX: c.panX + (width-old.width)/2, panY: c.panY + (height-old.height)/2 } : c;
      const anchoredDate = pendingHorizontalDateRef.current;
      if (anchoredDate) pendingHorizontalDateRef.current = null;
      const anchored = anchoredDate ? { ...c, panX: width / 2 - dateToAxisX(anchoredDate) * c.zoom } : null;
      const next = safeCamera(anchored ?? (initial ? yearView(width, height, localDateValue()) : resized), height);
      const project = isFixedScaleActive() && c.zoom !== next.zoom;
      state.setCamera(next, project);
      if (project) void state.persistEventRects();
      void state.persistCamera();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [timelineOrientation, viewingMemory, playMemories]);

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
      if (contentOnly || showcase || document.querySelector('[role="dialog"]')) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        const ids = visibleIds.current;
        selectionRef.current = new Set(ids);
        setSelectedIds(selectionRef.current);
        if (ids[0]) useAppStore.getState().selectEvent(ids[0]);
      } else if (event.key === "Escape") {
        dragEndRef.current?.(true);
        setQuickCreate(null);
        selectionRef.current = new Set();
        setSelectedIds(selectionRef.current);
        useAppStore.getState().selectEvent(null);
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [activeCollectionId, showcase, contentOnly]);

  useEffect(() => {
    return () => dragEndRef.current?.(true);
  }, []);

  function beginPan(event: Pick<ReactPointerEvent<HTMLDivElement>, "button" | "target" | "pointerId" | "pointerType" | "clientX" | "clientY" | "preventDefault">, resumed = false) {
    if (event.button !== 0 || (dragEndRef.current && !touchPoints.current.size)) return;
    const target = event.target as Element;
    if (target.closest("[data-quick-create], [data-mobile-tools-backdrop], [data-mobile-timeline-tools]")) return;
    const cardElement = target.closest<HTMLElement>("[data-event-card]");
    const importantCardElement = target.closest<HTMLElement>("[data-important-card], [data-anchored-important-card]");
    const importantEventId = importantCardElement?.dataset.importantCard ?? importantCardElement?.dataset.anchoredImportantCard;
    const browseMode = contentOnly || showcase || touchUi && interactionMode === "browse";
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
        const bounds = viewportRef.current!.getBoundingClientRect();
        const pinch = {
          distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          zoom: stateAtPinchStart.camera.zoom,
          worldMid: screenToWorld((first.x + second.x) / 2, (first.y + second.y) / 2, bounds, stateAtPinchStart.camera),
        };
        let frame: number | null = null;
        let pendingCamera: CameraState | null = null;
        const applyPinchCamera = () => {
          frame = null;
          if (!pendingCamera) return;
          const nextCamera = pendingCamera;
          pendingCamera = null;
          previewZoom(safeCamera(nextCamera, bounds.height));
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
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2;
          pendingCamera = { zoom: nextZoom, panX: midX - bounds.left - pinch.worldMid.x * nextZoom, panY: midY - bounds.top - pinch.worldMid.y * nextZoom };
          if (frame === null) frame = requestAnimationFrame(applyPinchCamera);
        };
        const end = (next?: PointerEvent | boolean) => {
          if (typeof next === "object" && !touchPoints.current.has(next.pointerId)) return;
          const lifted = typeof next === "object" && next.type === "pointerup";
          if (lifted) touchPoints.current.delete(next.pointerId);
          const remaining = lifted ? [...touchPoints.current.entries()][0] : undefined;
          touchPoints.current.clear();
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          window.removeEventListener("pointercancel", end);
          dragEndRef.current = null;
          flushPinchCamera();
          settleZoom();
          const target = viewportRef.current;
          if (remaining && target) {
            const [pointerId, point] = remaining;
            beginPan({button:0, target, pointerId, pointerType:"touch",
              clientX:point.x, clientY:point.y, preventDefault() {}}, true);
          }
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
    const onAxis = nearAxis(world.y, state.camera.zoom) && world.x >= AXIS.startX && world.x <= AXIS.endX;
    const start = { x: event.clientX, y: event.clientY, camera: { ...state.camera } };
    const canGlide = event.pointerType === "touch" && !overviewReturn.current;
    if (canGlide) glide.begin(start.x, start.y);
    const movedThreshold = event.pointerType === "touch" ? 8 : 4;
    let moved = false;
    let frame: number | null = null;
    let pendingCamera: CameraState | null = null;
    const applyPanCamera = () => {
      frame = null;
      if (!pendingCamera) return;
      const nextCamera = pendingCamera;
      pendingCamera = null;
      useAppStore.getState().setCamera(safeCamera(nextCamera, rect.height));
    };
    const flushPanCamera = () => {
      if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
      applyPanCamera();
    };
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      if (event.pointerType === "touch") touchPoints.current.set(next.pointerId, { x: next.clientX, y: next.clientY });
      if (!moved && Math.hypot(next.clientX - start.x, next.clientY - start.y) < movedThreshold) return;
      if (!moved) {
        moved = true;
        viewportRef.current?.classList.add("cursor-grabbing");
      }
      if (canGlide) glide.sample(next.clientX, next.clientY);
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
      if (cancelled || (resumed && !wasMoved)) {
        glide.stop();
        if (wasMoved && !overviewReturn.current) void useAppStore.getState().persistCamera();
        return;
      }
      if (canGlide && wasMoved) {
        let current = useAppStore.getState().camera;
        if (glide.release((dx, dy) => {
          const state = useAppStore.getState();
          if (state.camera !== current || !viewportRef.current) return false;
          const next = safeCamera({...current, panX:current.panX + dx, panY:current.panY + dy}, rect.height);
          if (next.panX === current.panX && next.panY === current.panY) return false;
          current = next;
          state.setCamera(next);
          return true;
        }, () => {
          const state = useAppStore.getState();
          if (state.camera === current && !overviewReturn.current) void state.persistCamera();
        })) return;
      }
      if (showcase || contentOnly) { if (wasMoved) void useAppStore.getState().persistCamera(); return; }
      if (!wasMoved && immersive) return;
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
          screenY: Math.max(8, Math.min(rect.height - 174, event.clientY - rect.top)),
          worldX: world.x,
          worldY: world.y,
          date: axisXToDate(world.x),
        });
      } else {
        if (!wasMoved) selectEvent(null);
        if (!overviewReturn.current) void useAppStore.getState().persistCamera();
      }
    };
    const finish = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(false); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(true); };
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    event.preventDefault();
  }

  function beginCardDrag(event: ReactPointerEvent<HTMLDivElement>, eventId: string) {
    if ((event.target as HTMLElement).closest("button")) return;
    event.stopPropagation();
    if (event.button !== 0 || dragEndRef.current) return;
    cancelLocateAnimation();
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
    const origins = stateAtStart.events.filter((candidate) => activeIds.includes(candidate.id) && daily.has(candidate.id));
    if (!origins.length) return;
    const start = { x: event.clientX, y: event.clientY, origins: origins.map((item) => ({ ...item })), moved: false };
    const dragThreshold = event.pointerType === "touch" ? 10 : 4;
    setDraggingId(eventId);
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      const screenDistance = Math.hypot(next.clientX - start.x, next.clientY - start.y);
      if (!start.moved && screenDistance < dragThreshold) return;
      start.moved = true;
      const state = useAppStore.getState();
      let dx = (next.clientX - start.x) / state.camera.zoom;
      let dy = (next.clientY - start.y) / state.camera.zoom;
      const scale = cardVisualScale(state.camera.zoom, isFixedScaleActive());
      const minDx = Math.max(...start.origins.map((item) => -item.x));
      const maxDx = Math.min(...start.origins.map((item) => WORLD.width - item.width * scale - item.x));
      const minDy = Math.max(...start.origins.map((item) => -item.y));
      const maxDy = Math.min(...start.origins.map((item) => WORLD.height - item.height * scale - item.y));
      dx = Math.max(minDx, Math.min(maxDx, dx));
      dy = Math.max(minDy, Math.min(maxDy, dy));
      const bounds = {
        left: Math.min(...start.origins.map((item) => item.x)) + dx,
        right: Math.max(...start.origins.map((item) => item.x + item.width * scale)) + dx,
        top: Math.min(...start.origins.map((item) => item.y)) + dy,
        bottom: Math.max(...start.origins.map((item) => item.y + item.height * scale)) + dy,
      };
      const staticEvents = state.events.filter((item) => daily.has(item.id) && !activeIds.includes(item.id));
      const threshold = 7 / state.camera.zoom;
      let guideX: number | null = null, guideY: number | null = null;
      let snapDx = 0, snapDy = 0;
      let bestXDiff = Infinity, bestYDiff = Infinity;
      for (const moving of [bounds.left, (bounds.left + bounds.right) / 2, bounds.right]) {
        for (const target of [...staticEvents.flatMap((item) => [item.x, item.x + item.width * scale / 2, item.x + item.width * scale]), WORLD.width / 2]) {
          const diff = target - moving;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < bestXDiff) { bestXDiff = Math.abs(diff); snapDx = diff; guideX = target; }
        }
      }
      for (const moving of [bounds.top, (bounds.top + bounds.bottom) / 2, bounds.bottom]) {
        for (const target of [...staticEvents.flatMap((item) => [item.y, item.y + item.height * scale / 2, item.y + item.height * scale]), WORLD.height / 2, AXIS.y]) {
          const diff = target - moving;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < bestYDiff) { bestYDiff = Math.abs(diff); snapDy = diff; guideY = target; }
        }
      }
      dx = Math.max(minDx, Math.min(maxDx, dx + snapDx));
      dy = Math.max(minDy, Math.min(maxDy, dy + snapDy));
      setGuides({ x: guideX, y: guideY });
      for (const origin of start.origins) {
        state.updateEventRect(origin.id, {
          x: Math.max(0, Math.min(WORLD.width - origin.width * scale, origin.x + dx)),
          y: Math.max(0, Math.min(WORLD.height - origin.height * scale, origin.y + dy)),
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
        if (start.moved) for (const origin of start.origins) useAppStore.getState().updateEventRect(origin.id, { x: origin.x, y: origin.y });
        return;
      }
      if (start.moved) for (const origin of start.origins) void useAppStore.getState().persistEventRect(origin.id);
      if (!start.moved) onEventOpened?.();
    };
    const finish = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(false); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(true); };
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    event.preventDefault();
  }

  function beginResize(event: ReactPointerEvent<HTMLButtonElement>, eventId: string, mode: "e" | "s" | "se") {
    event.stopPropagation();
    event.preventDefault();
    if (event.button !== 0 || dragEndRef.current) return;
    cancelLocateAnimation();
    const item = useAppStore.getState().events.find((candidate) => candidate.id === eventId);
    if (!item) return;
    const lockPhoto=item.contentType==="image" && !!coverMedia(item.id).imageUrl;
    const start = { x: event.clientX, y: event.clientY, item: { ...item } };
    selectEvent(eventId);
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      const state = useAppStore.getState();
      const scale = cardVisualScale(state.camera.zoom, isFixedScaleActive());
      const dx = (next.clientX - start.x) / (state.camera.zoom * scale);
      const dy = (next.clientY - start.y) / (state.camera.zoom * scale);
      useAppStore.getState().updateEventRect(eventId, lockPhoto ? resizePhoto(start.item.width,start.item.height,dx,dy,mode) : {
        width: mode.includes("e") ? Math.max(MIN_CARD.width, Math.min(MAX_CARD.width, start.item.width + dx)) : start.item.width,
        height: mode.includes("s") ? Math.max(MIN_CARD.height, Math.min(MAX_CARD.height, start.item.height + dy)) : start.item.height,
      });
    };
    const end = (cancelled = false) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      dragEndRef.current = null;
      const state = useAppStore.getState();
      if (cancelled) state.updateEventRect(eventId, { width: item.width, height: item.height });
      else {
        const current = state.events.find(e => e.id === eventId);
        if (current && (current.width !== item.width || current.height !== item.height)) void state.persistEventRect(eventId);
      }
    };
    const finish = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(false); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === event.pointerId) end(true); };
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
  }

  function beginNodeTimeDrag(eventId: string, pointerEvent: ReactPointerEvent<SVGCircleElement>) {
    if (immersive || !timeAdjustMode) return;
    pointerEvent.stopPropagation();
    pointerEvent.preventDefault();
    if (pointerEvent.button !== 0 || dragEndRef.current) return;
    cancelLocateAnimation();
    const item = useAppStore.getState().events.find((candidate) => candidate.id === eventId);
    if (!item) return;
    selectEvent(eventId);
    moveDate(eventId);
    const start = { clientX: pointerEvent.clientX, axisX: dateToAxisX(item.date) };
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerEvent.pointerId) return;
      const zoom = useAppStore.getState().camera.zoom;
      const nextAxisX = start.axisX + (next.clientX - start.clientX) / zoom;
      const date = Math.abs(next.clientX - start.clientX) < (pointerEvent.pointerType === "touch" ? 8 : 4)
        ? item.date : axisXToDate(nextAxisX);
      useAppStore.getState().updateEventFields(eventId, { date });
    };
    const end = (cancelled = false) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      dragEndRef.current = null;
      const state = useAppStore.getState();
      if (cancelled) state.updateEventFields(eventId, { date: item.date, specialConfig: item.specialConfig });
      else if (state.events.find(e => e.id === eventId)?.date !== item.date) {
        void state.persistEventFields(eventId)
          .catch(error => window.alert(error instanceof Error ? error.message : "日期保存失败"))
          .finally(() => moveDate(current => current === eventId ? undefined : current));
        return;
      }
      moveDate(undefined);
    };
    const finish = (e: PointerEvent) => { if (e.pointerId === pointerEvent.pointerId) end(false); };
    const cancel = (e: PointerEvent) => { if (e.pointerId === pointerEvent.pointerId) end(true); };
    dragEndRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
  }

  async function submitQuickCreate(event: FormEvent) {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title || !quickCreate) return;
    const width = 320;
    const height = 200;
    const fixedPosition = effectiveFixedCardZoom ? {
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
      occurrenceStatus: (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "occurred" &&
        quickCreate.date <= todayKey ? "occurred" : "pending",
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
    selectCreated(created);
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
    const next = safeCamera(zoomAround(current, factor, centerX, centerY), rect.height);
    state.setCamera(next, isFixedScaleActive());
    if (!overviewReturn.current) { void state.persistCamera(); if (isFixedScaleActive()) void state.persistEventRects(); }
  }

  function resetCamera() {
    cancelLocateAnimation();
    const element = viewportRef.current;
    if (!element) return;
    const state = useAppStore.getState();
    const current = state.camera;
    const zoom = Math.max(0.12, Math.min(30000, (element.clientWidth - 84) / (AXIS.endX - AXIS.startX)));
    const next = { zoom, panX: 42 - AXIS.startX * zoom, panY: element.clientHeight * 0.5 - AXIS.y * zoom };
    state.setCamera(next, isFixedScaleActive());
    if (!overviewReturn.current) { void state.persistCamera(); if (isFixedScaleActive()) void state.persistEventRects(); }
  }

  function jumpYear(year: string) {
    if (!year || !viewportRef.current) return;
    const x = dateToAxisX(`${year}-01-15`);
    saveCamera({ zoom: camera.zoom, panX: viewportRef.current.clientWidth * 0.2 - x * camera.zoom, panY: viewportRef.current.clientHeight * 0.5 - AXIS.y * camera.zoom });
    void persistCamera();
  }

  function locateToday(days: number, date = localDateValue()) {
    setRecordFocus(undefined);
    if (!viewportRef.current) return;
    cancelLocateAnimation();
    const viewport = viewportRef.current;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const target = safeCamera(yearView(width, height, date, days), height);
    const state = useAppStore.getState();
    const start = { ...state.camera };
    const startedAt = performance.now();
    const duration = 420;
    const step = (time: number) => {
      const progress = Math.max(0, Math.min(1, (time - startedAt) / duration));
      const eased = 1 - (1 - progress) ** 3;
      const next: CameraState = {
        zoom: start.zoom + (target.zoom - start.zoom) * eased,
        panX: start.panX + (target.panX - start.panX) * eased,
        panY: start.panY + (target.panY - start.panY) * eased,
      };
      previewZoom(next);
      if (progress < 1) {
        locateAnimationRef.current = requestAnimationFrame(step);
      } else {
        locateAnimationRef.current = null;
        settleZoom();
      }
    };
    locateAnimationRef.current = requestAnimationFrame(step);
  }

  function timelineHorizontalOverviewTarget() {
    const viewport = viewportRef.current;
    if (!viewport) return null;
    const width = viewport.clientWidth, height = viewport.clientHeight;
    const projection = deriveTimelineOverviewProjection(visibleEvents, false, 1);
    const result = fitTimelineProjection(projection, { width, height });
    return result ? { camera: { ...result.camera }, fullyVisible: result.fullyVisible, limiting: result.limiting } : null;
  }
  function fitTimelineOverview() {
    if (!overviewReturn.current || showcase) return;
    if (timelineOrientation !== "horizontal") { setOverviewNotice("纵向时间线可上下滑动浏览"); return; }
    const target = timelineHorizontalOverviewTarget(); if (!target) return;
    setOverviewNotice(target.fullyVisible ? "" : "内容较大，已保留可读比例");
    useAppStore.getState().setCamera(target.camera);
  }
  function enterOverview() {
    setRecordFocus(undefined);
    if (immersive || showcase) return;
    cancelLocateAnimation();
    dragEndRef.current?.(true);
    const state = useAppStore.getState();
    const viewport = viewportRef.current;
    overviewReturn.current = { camera: { ...state.camera }, panel, quickCreate, quickTitle, selectedEventId: state.selectedEventId, selectedIds: new Set(selectionRef.current), viewport: { width: previousSize.current.width || viewport?.clientWidth || viewportSize.width, height: previousSize.current.height || viewport?.clientHeight || viewportSize.height } };
    setPanel(null); setDesign(false); setQuickCreate(null); setQuickTitle("");
    setPresentationOpen(false); setPresentationPreview(null); setOverviewNotice("");
    setImmersive(true);
  }
  function exitOverview() {
    if (!overviewReturn.current) return;
    const saved = overviewReturn.current; overviewReturn.current = null;
    setImmersive(false); setOverviewNotice("");
    if (saved.viewport.width > 0 && saved.viewport.height > 0) {
      previousSize.current = { ...saved.viewport };
      setViewportSize({ ...saved.viewport });
    }
    setPanel(saved.panel); setQuickCreate(saved.quickCreate); setQuickTitle(saved.quickTitle);
    selectionRef.current = new Set(saved.selectedIds); setSelectedIds(selectionRef.current);
    const state = useAppStore.getState();
    state.selectEvent(saved.selectedEventId);
    state.setCamera(saved.camera);
    void state.persistCamera();
  }
  function moveHorizontalNavigator(offset: number) {
    const element = viewportRef.current;
    if (!element) return;
    cancelLocateAnimation();
    const state = useAppStore.getState();
    const next = safeCamera(horizontalCameraForOffset(state.camera, element.clientWidth, offset), element.clientHeight);
    state.setCamera(next, isFixedScaleActive());
  }

  function commitHorizontalNavigator() {
    if (!overviewReturn.current) void useAppStore.getState().persistCamera();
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
    if (orientation === timelineOrientation) return;
    cancelLocateAnimation();
    dragEndRef.current?.(true);
    setQuickCreate(null);
    setQuickTitle("");
    if (orientation === "vertical" && viewportRef.current) {
      const width = viewportRef.current.clientWidth;
      const current = useAppStore.getState().camera;
      const date = axisXToDate((width / 2 - current.panX) / current.zoom);
      verticalDateRef.current = date;
      verticalAnchorDateRef.current = date;
    } else if (orientation === "horizontal") {
      if (verticalDateRef.current) pendingHorizontalDateRef.current = verticalDateRef.current;
      verticalAnchorDateRef.current = null;
    }
    void setTimelineOrientation(orientation);
  }

  function templatePosition(templateId: CardTemplateId, clientX: number, clientY: number) {
    const viewport = viewportRef.current;
    if (!viewport||clientX<0||clientY<0) return null;
    const rect = viewport.getBoundingClientRect();
    const valid = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    const world = screenToWorld(clientX, clientY, rect, useAppStore.getState().camera);
    return { id: templateId, screenX: Math.max(0, Math.min(rect.width, clientX - rect.left)), screenY: Math.max(0, Math.min(rect.height, clientY - rect.top)), date: axisXToDate(world.x), valid };
  }

  function moveTemplateDrag(templateId: CardTemplateId, clientX: number, clientY: number) {
    setTemplateDrag(templatePosition(templateId, clientX, clientY));
  }

  async function dropTemplate(templateId: CardTemplateId, clientX: number, clientY: number,personId?:string) {
    const target = templatePosition(templateId, clientX, clientY);
    setTemplateDrag(null);
    if (!target?.valid) return;
    const template = lookup(templateId);
    if (!template) return;
    const state = useAppStore.getState();
    const width = template.previewEvent.width;
    const height = template.previewEvent.height;
    const date = target.date;
    const specialConfig = templateId === "holiday" ? { ...template.create.specialConfig, endDate: addDaysToDateKey(date, 2) } : templateId === "deadline" ? { ...template.create.specialConfig, completed: false } : template.create.specialConfig ? { ...template.create.specialConfig } : undefined;
    const position = isFixedScaleActive() ? {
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
    if(templateId==='life'||templateId==='memory'||templateId==='place'){setCardLibraryOpen(false);state.openCreateOnDate(date,templateId,position,personId);return;}
    const created = await state.createEvent({ ...template.create, personId, date, category: template.categoryName??"未分类", tags: template.create.specialConfig?.glyph?[template.hint]:[], files: [], specialConfig, position });
    selectCreated(created);
    if(template.create.specialConfig?.glyph||template.categoryName)return created;
    if (!eventPolicy(created, todayKey).daily) return;
    window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>("[data-event-inspector] input");
      input?.focus();
      input?.select();
    }, 90);
  }

  async function addTemplateAtView(templateId: CardTemplateId, chosenDate?:string,personId?:string) {
    const template = lookup(templateId);
    if (!template) return;
    let date = localDateKey();
    if (timelineOrientation === "horizontal" && viewportRef.current) {
      const rect = viewportRef.current.getBoundingClientRect();
      const world = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2, rect, useAppStore.getState().camera);
      date = axisXToDate(world.x);
    }
    if(chosenDate)date=chosenDate;
    const specialConfig = templateId === "holiday"
      ? { ...template.create.specialConfig, endDate: addDaysToDateKey(date, 2) }
      : templateId === "deadline"
        ? { ...template.create.specialConfig, completed: false }
        : template.create.specialConfig ? { ...template.create.specialConfig } : undefined;
    if(templateId==='life'||templateId==='memory'||templateId==='place'){setCardLibraryOpen(false);useAppStore.getState().openCreateOnDate(date,templateId,undefined,personId);return;}
    const created = await useAppStore.getState().createEvent({ ...template.create, personId, date, category: template.categoryName??"未分类", tags: template.create.specialConfig?.glyph?[template.hint]:[], files: [], specialConfig });
    selectCreated(created);
    if(template.create.specialConfig?.glyph||template.categoryName)return created;
    if (!eventPolicy(created, todayKey).daily) return;
    if (touchUi) {
      setCardLibraryOpen(false);
      localStorage.setItem("lifeWorkshop.cardLibraryOpen", "false");
      onEventOpened?.();
    }
  }

  function selectCreated(event: import("../../types").TimelineEvent) {
    const policy = eventPolicy(event, todayKey);
    if (policy.review) setPendingNotice(true);
    selectEvent(policy.daily ? event.id : null);
  }
  function locateMaterial(event:import("../../types").TimelineEvent){
    if (!eventPolicy(event, todayKey).daily) return;
    setBondScope("");setCategoryFilter("all");setEventScope("all");setDateScope("all");
    if(activeTimelineViewId!=="view_all")void selectTimelineView("view_all");
    if(event.eventType==="activity")setGrouping(false);
    selectEvent(event.id);
    if(timelineOrientation==="vertical"){
      requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-vertical-event="'+CSS.escape(event.id)+'"]')?.scrollIntoView({block:"center"})));
    }else if(viewportRef.current){
      const {clientWidth:w,clientHeight:h}=viewportRef.current;
      const z=camera.zoom,s=z*cardVisualScale(z,effectiveFixedCardZoom);
      const next=safeCamera({zoom:z,panX:w/2-event.x*z-event.width*s/2,panY:h/2-event.y*z-event.height*s/2},h);
      saveCamera(next);void persistCamera();
    }
  }
  const studioCard = search.get("studioCard");
  useEffect(() => {
    if (!studioCard) return;
    const frame = requestAnimationFrame(() => {
      const event = useAppStore.getState().events.find(e => e.id === studioCard && e.studioId && e.collectionId === activeCollectionId);
      if (event) locateMaterial(event);
    });
    return () => cancelAnimationFrame(frame);
  }, [studioCard, activeCollectionId]);
  const viewStartX = -camera.panX / camera.zoom;
  const viewEndX = (viewportSize.width - camera.panX) / camera.zoom;
  const horizontalNavigation = horizontalNavigationMetrics(camera, viewportSize.width);
  const cardScreenScale = timelineCardScreenScale(camera.zoom, effectiveFixedCardZoom);
  const activeView = timelineViews.find((view) => view.id === activeTimelineViewId) ?? timelineViews.find((view) => view.id === "view_all") ?? timelineViews[0];
  const viewTypes = activeView?.contentTypes ?? [];
  const matchesView = (event: (typeof events)[number]) => {
    const type = event.eventType ?? "normal";
    if (activeView?.categoryIds.length && (!event.categoryId || !activeView.categoryIds.includes(event.categoryId))) return false;
    if (activeView?.tags.length && !activeView.tags.some((tag) => event.tags.includes(tag))) return false;
    return !viewTypes.length || viewTypes.includes(type) || (activeView?.id==="view_special" && (type==="memory" || type==="life" || type==="place"));
  };
  const importantInView = !viewTypes.length || viewTypes.includes("important");
  const matchesDateScope = (date: string) => dateScope === "all" || (dateScope === "past" ? date <= todayKey : date >= todayKey);
  const matchesImportantDateScope = (event: (typeof importantEvents)[number]) => {
    if (dateScope === "all") return true;
    const endDate = event.endDate || event.startDate;
    return dateScope === "past" ? event.startDate <= todayKey : endDate >= todayKey;
  };
  const focusPerson=people.find(p=>p.id===bondScope);
  const matchesPerson=(e:import("../../types").TimelineEvent)=>{
    if(!bondScope)return true;
    if(bondScope==="hide")return !e.personId&&e.eventType!=="bond"&&!e.tags.some(tag=>Object.prototype.hasOwnProperty.call(bondGroups,tag));
    if(bondScope==="all")return !!e.personId||e.eventType==="bond"||e.tags.some(tag=>Object.prototype.hasOwnProperty.call(bondGroups,tag));
    if(bondScope.startsWith("kind:"))return people.some(p=>p.id===e.personId&&p.kind===bondScope.slice(5));
    return e.personId===bondScope;
  };
  const scopeLabel=bondScope==="hide"?"暂不显示情感与人物记录":bondScope==="all"?"情感与关系":focusPerson?.name??bondScope.slice(5);
  const baseVisibleEvents = useMemo(() => eventScope === "important" ? [] : events.filter((event) => daily.has(event.id) && matchesPerson(event) && matchesView(event) && matchesDateScope(event.date) && (categoryFilter === "all" || event.categoryId === categoryFilter)),
    [eventScope, events, daily, bondScope, people, activeView, dateScope, todayKey, categoryFilter]);
  const visibleEvents = useMemo(() => extendedPresentation ? filterPresentationEvents(baseVisibleEvents, effectivePresentation.display?.content) : baseVisibleEvents,
    [extendedPresentation, baseVisibleEvents, effectivePresentation]);
  useLayoutEffect(() => { visibleIds.current = visibleEvents.map(e => e.id); }, [visibleEvents]);
  const [grouping,setGrouping]=useState(true);
  const allowGrouping = grouping && !immersive && !showcase && !presentationPreview && !draggingId && !timeAdjustMode;
  const cardZoom = projectionFrom.current?.zoom ?? camera.zoom;
  const { singles, groups } = useMemo(() => activityGroups(visibleEvents, camera.zoom, allowGrouping, cardZoom),
    [visibleEvents, camera.zoom, camera.panY, viewportSize.height, effectiveFixedCardZoom, allowGrouping, cardZoom]);
  function locateRecord(event: (typeof events)[number]) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    cancelLocateAnimation();
    // An interrupted date animation can have committed a new projection since
    // the picker rendered. Center the latest record, not its old coordinates.
    const state = useAppStore.getState();
    const current = state.events.find(e => e.id === event.id);
    if (!current) return;
    if (!singles.some(e => e.id === current.id)) setGrouping(false);
    if (!showcase) selectEvent(event.id);
    const { clientWidth: w, clientHeight: h } = viewport;
    const { zoom } = state.camera;
    const scale = timelineCardScreenScale(zoom, effectiveFixedCardZoom);
    const target = {
      zoom,
      panX: w / 2 - current.x * zoom - current.width * scale / 2,
      panY: h / 2 - current.y * zoom - current.height * scale / 2,
    };
    const bounded = safeCamera(target, h);
    if (Math.abs(target.panX - bounded.panX) > w / 2 - 32 || Math.abs(target.panY - bounded.panY) > h / 2 - 32) {
      setRecordFocus({ id: event.id, base: state.camera, view: target });
      return;
    }
    setRecordFocus(undefined);
    saveCamera(bounded);
    void persistCamera();
  }
  // A result opens the exact record once. Ordinary selection, panning or resizing
  // must never pull the user back, and a hidden/non-daily card cannot be revealed.
  const locatedRoute = useRef<string>();
  useEffect(() => {
    if (locatedRoute.current === route.key || showcase || !selectedEventId ||
        route.state?.locateRecord !== selectedEventId || !daily.has(selectedEventId)) return;
    const event = visibleEvents.find(item => item.id === selectedEventId);
    // The mobile controls can take a layout pass to occupy their final height.
    // Resolve after ResizeObserver has updated the camera used as the focus base.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(focusResult); });
    function focusResult() {
      if (useAppStore.getState().camera !== storedCamera) return;
      locatedRoute.current = route.key;
      if (!event) {
        // Keep the user's view and its filters intact. A filtered-out record
        // can still be opened directly without changing the saved projection.
        useAppStore.getState().openEditEvent(route.state.locateRecord);
      } else if (timelineOrientation === "vertical") {
        document.querySelector<HTMLElement>('[data-vertical-event="' + CSS.escape(event.id) + '"]')
          ?.scrollIntoView({ block: "center" });
      } else locateRecord(event);
    }
    return () => cancelAnimationFrame(frame);
  }, [route.key, route.state, selectedEventId, showcase, daily, visibleEvents, timelineOrientation, storedCamera]);
  useLayoutEffect(() => {
    if (recordFocus && (!focused || !visibleIds.current.includes(recordFocus.id) ||
      timelineOrientation !== "horizontal" || viewingMemory || (!showcase && recordFocus.id !== selectedEventId))) {
      setRecordFocus(undefined);
    }
  }, [recordFocus, focused, visibleEvents, timelineOrientation, viewingMemory, showcase, selectedEventId]);
  const linkedEvents = useMemo(() => selectedEventId
    ? [...singles.filter(e => e.id !== selectedEventId), ...singles.filter(e => e.id === selectedEventId)]
    : singles, [singles, selectedEventId]);
  // Keep the full set for the date scale, art palette and record picker.
  const windowed = useMemo(() => viewportCards(singles, camera, viewportSize.width, cardScreenScale,
    selectedIds, selectedEventId, draggingId, cardZoom), [singles, camera, viewportSize.width, cardScreenScale, selectedIds, selectedEventId, draggingId, cardZoom]);
  const peopleById = useMemo(() => new Map(people.map(p => [p.id, p.name])), [people]);
  const visibleImportantEvents = (showcase && !scene?.includeImportant) || (bondScope&&bondScope!=="hide")||eventScope === "regular" || !importantInView ? [] : importantEvents.filter((event) => matchesImportantDateScope(event) && (importantKind === "all" || event.kind === importantKind));
  const playbackEvents=freeCanvas && freeRange && (playMemories || playArt)
    ? resolveRows(visibleEvents.map(e=>({id:e.id,positions:{}})),visibleEvents)
      .flatMap(r=>r.event && overlaps(r,freeRange)?[r.event]:[])
    : visibleEvents;
  const filterCount = [categoryFilter, eventScope, dateScope, importantKind].filter(value => value !== "all").length;
  function openManagement() { setPanel(null); setPendingNotice(false); manage("all"); }
  const managementControl = <button type="button" data-manage-events onClick={openManagement}
    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-secondary px-3 text-xs">
    <span>显示范围 · 日常</span><span className="font-medium text-primary">管理全部事件 ›</span>
  </button>;
  function enterShowcase() {
    setRecordFocus(undefined);
    setPanel(null); setDesign(false); setImmersive(false); setQuickCreate(null);
    setPresentationPreview(null);
    const next = new URLSearchParams(search);
    next.set("mode", "showcase");
    setSearch(next, { state: { fromTimeline: true } });
  }
  function exitShowcase() {
    setRecordFocus(undefined);
    setPresentationOpen(false); setPresentationPreview(null);
    const next = new URLSearchParams(search);
    next.delete("mode");
    if(freeCanvas) next.delete("layout");
    if (route.state?.fromTimeline && window.history.state?.idx > 0) navigate(-1);
    else setSearch(next, { replace: true });
  }
  const orientationControl = <div className="flex h-8 items-center rounded-md border bg-background p-0.5" role="group" aria-label="时间线布局方向" data-timeline-orientation-control><button type="button" aria-pressed={timelineOrientation === "vertical"} onClick={() => changeOrientation("vertical")} className={`h-7 rounded px-2 text-[10px] font-medium ${timelineOrientation === "vertical" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><ArrowDownUp data-rail-icon size={16}/>竖向<span data-axis-label>排列</span></button><button type="button" aria-pressed={timelineOrientation === "horizontal"} onClick={() => changeOrientation("horizontal")} className={`h-7 rounded px-2 text-[10px] font-medium ${timelineOrientation === "horizontal" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><ArrowLeftRight data-rail-icon size={16}/>横向<span data-axis-label>排列</span></button></div>;

  const schemePicker = showcase && (<select data-showcase-scheme aria-label="当前展示方案" value={activePresentation.id} onChange={event => void selectPresentation(event.target.value)} className="h-9 min-w-0 max-w-52 flex-1 rounded-lg border bg-background px-2 text-xs outline-none sm:flex-none">{availablePresentations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>);
  const presentationZoom = showcase && !viewingMemory && timelineOrientation === "horizontal" && <div data-display-zoom className="ml-auto flex items-center gap-2">{!touchUi && <TodayControl locate={locateToday}/>}<div className="flex h-9 items-center overflow-hidden rounded-lg border bg-background"><button type="button" data-showcase-zoom="out" onClick={() => zoomAtCenter(1 / 1.8)} title="缩小展示" className="grid h-9 w-9 place-items-center hover:bg-secondary"><Minus size={14}/></button><button type="button" data-showcase-zoom="reset" onClick={resetCamera} title="适配完整时间轴" className="h-9 border-x px-2 text-[10px] text-muted-foreground hover:bg-secondary">{camera.zoom < 1 ? `${(camera.zoom * 100).toFixed(camera.zoom < 0.1 ? 1 : 0)}%` : `${camera.zoom.toFixed(camera.zoom < 10 ? 1 : 0)}×`}</button><button type="button" data-showcase-zoom="in" onClick={() => zoomAtCenter(1.8)} title="放大展示" className="grid h-9 w-9 place-items-center hover:bg-secondary"><Plus size={14}/></button></div></div>;
  const artPlayback = (close?: () => void) => art && <button type="button" data-art-play className="rounded-lg border px-3 py-2 text-xs" onClick={() => { close?.(); setPlayArt(true); }}>沉浸播放</button>;

  return (
    <div ref={canvasSurface} data-rail-surface={touchUi && !immersive && (!showcase || showToolbar) || undefined} data-touch-timeline={touchUi || undefined} data-canvas-focus={immersive || showcase || undefined} data-canvas-mode={canvasMode} data-canvas-overview={immersive || undefined} data-horizontal-overflow={horizontalNavigation.visible || undefined} className="relative flex min-h-0 min-w-0 flex-1 flex-col transition-colors" data-showcase={showcase || undefined} data-presentation-id={effectivePresentation.id} style={extendedPresentation || art ? presentationBackgroundStyle(effectivePresentation, theme === "dark", assetUrls) : { background: canvasThemes[activePresentation?.theme ?? "rainbow"][theme] }}>
      {!contentOnly && !showcase && !immersive && !presentationPreview && !timeAdjustMode &&
        <TimelineQuickRemoval key={timelineOrientation+activeCollectionId} dragEnd={dragEndRef}/>}
      {!showcase && !immersive && pendingNotice && !management && <div role="status" data-pending-notice
        className="absolute inset-x-2 bottom-8 z-[70] mx-auto flex w-fit max-w-full items-center gap-2 rounded-xl border bg-card px-3 py-1 text-xs shadow-lg">
        <span>已保存为过期待确认，暂不显示在日常轴。</span>
        <button className="min-h-10 shrink-0 font-semibold text-primary" onClick={() => { setPendingNotice(false); manage("pending"); }}>去确认</button>
        <button aria-label="关闭提示" className="p-2" onClick={() => setPendingNotice(false)}><X size={14}/></button>
      </div>}
      {aggregate && !immersive && !quiet && <DockTools><div data-column-summary className="flex min-w-0 shrink-0 items-center gap-2 border-b bg-card px-3 text-xs">
        <strong className="shrink-0">全部栏目 · {visibleEvents.length} 条</strong>
        {!showcase && <span className="min-w-0 flex-1 truncate text-muted-foreground">新建至「{columns.get(activeCollectionId)}」</span>}
        {!showcase && <button className="min-h-10 shrink-0 text-primary" onClick={openManagement}>查看列表</button>}
        <button className="ml-auto min-h-10 shrink-0 text-primary" onClick={()=>{
          const next=new URLSearchParams(search);
          next.delete("columns");
          selectEvent(null);
          setSearch(next);
        }}>返回单栏</button>
      </div></DockTools>}
      {!showcase && management && <EventVisibility key={activeCollectionId} aggregate={aggregate} initial={management} events={events}
        close={() => manage(undefined)} edit={async event => {
          const store = useAppStore.getState();
          if (event.collectionId && event.collectionId !== store.activeCollectionId) await store.setActiveCollection(event.collectionId);
          manage(undefined);
          store.openEditEvent(event.id);
        }}/>}
      {showToolbar && <div ref={showcaseToolbar} data-showcase-bar data-touch-tools={touchUi || undefined} data-canvas-mode-bar="presentation" role="toolbar" aria-label="演示模式控制" className="relative z-40 flex shrink-0 flex-wrap items-center gap-2 border-b bg-card/95 px-3 py-2 shadow-sm backdrop-blur">
        <button type="button" data-exit-showcase aria-label="返回编辑" onClick={exitShowcase} className="flex h-9 items-center gap-1 rounded-lg border bg-background px-3 text-xs font-medium hover:bg-secondary"><Minimize2 size={14}/><span>返回编辑</span><span className="hidden" data-compact-label>返回</span></button>
        <span className="flex items-center gap-1.5 px-1 text-xs font-semibold text-primary"><Palette size={14}/>展示模式</span>
        <select data-memory-layout-select aria-label="展示布局" className="h-9 shrink-0 rounded-lg border bg-background px-2 text-xs" value={freeCanvas ? "free" : scene?.mode ?? ""}
          onChange={event => {
            const mode = event.target.value as MemoryLayout["mode"] | "free" | "";
            if(mode==="free" || freeCanvas) {
              const next=new URLSearchParams(search);
              if(mode==="free")next.set("layout","free");
              else next.delete("layout");
              setSearch(next, { replace: true, state: route.state });
            }
            if(mode==="free")return;
            setLayoutOverride(mode ? memoryLayout(mode, configuredScene) : null);
          }}>
          <option value="">经典时间轴</option>
          <option value="free">自由画布</option>
          {Object.entries(memoryModes).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span data-layout-glyph aria-hidden="true"><Layers3 size={17}/>布局</span>
        <TimelineFullscreen/>
        <button type="button" data-open-replay aria-label="自动回忆" onClick={() => {
          const id = freeCanvas ? freeFocus : selectedEventId;
          setStartEntry(scene ? sceneFocus.current : id ? "event:"+id : undefined);
          setPlayMemories(true);
        }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90">
          <Clapperboard size={15}/><span>自动回忆</span><span className="hidden" data-compact-label>回忆</span>
        </button>
        {!touchUi && <>{schemePicker}{artPlayback()}</>}
        <button type="button" data-open-presentation aria-label="展示方案" onClick={() => setPresentationOpen(true)} className="flex h-9 items-center gap-1 rounded-lg bg-secondary px-3 text-xs font-medium hover:bg-accent"><SlidersHorizontal size={14}/><span>{!freeCanvas && layoutOverride !== undefined ? "保存展示" : "展示"}</span>方案</button>
        {layoutOverride === undefined && presentationDefaults[activeCollectionId] === effectivePresentation.id && <span data-showcase-default className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-medium text-primary">默认方案</span>}
        {touchUi ? <TimelineMore area="showcase">{close => <>
          <label>切换方案{schemePicker}</label>
          {presentationZoom && <div className="grid gap-1.5 text-[13px]">画面缩放{presentationZoom}</div>}
          {artPlayback(close)}
        </>}</TimelineMore> : presentationZoom}
      </div>}
      {showcase && playMemories && <MemoryPlayer startId={startEntry} events={playbackEvents.filter(e => eventPolicy(e, todayKey).history)} important={visibleImportantEvents}
        scheme={effectivePresentation} rangeTitle={aggregate?"全部栏目":undefined} scene={scene} close={() => setPlayMemories(false)}/>}
      {showcase && art && playArt && <ArtDesk source={{ id: effectivePresentation.id, name: effectivePresentation.name, art, source: activeCollectionId, label: "", refId: effectivePresentation.id }}
        events={playbackEvents} content={effectivePresentation.display!.content} important={visibleImportantEvents} close={()=>setPlayArt(false)}
        openItem={freeCanvas ? id=>{setPlayArt(false);setFreeFocus(id)} : openArtItem}/>
      }
      {bondScope&&<button data-clear-person-filter className="shrink-0 bg-[#f9e6e5] px-2 py-1 text-xs text-[#803850]" onClick={()=>setBondScope("")}>{scopeLabel}　× 清除筛选</button>}
      {freeCanvas ? <TimelineFreeCanvas key={JSON.stringify([activeCollectionId,activeTimelineViewId])}
        events={visibleEvents} appearance={effectivePresentation} range={freeRange} setRange={setFreeRange} selected={freeFocus} select={setFreeFocus} quiet={quiet} setQuiet={setQuiet}/>
      : scene ? <MemoryTimeline anchor={sceneFocus} key={JSON.stringify([activeCollectionId,activeTimelineViewId,effectivePresentation.id])}
        events={visibleEvents} important={visibleImportantEvents} config={scene}
        scheme={effectivePresentation} change={setLayoutOverride} quiet={quiet} setQuiet={setQuiet} paused={presentationOpen || playArt || playMemories}/>
      : timelineOrientation === "vertical" ? <>
      <div ref={toolbarRef} data-vertical-tools className="relative z-30 shrink-0 border-b bg-card">
        <div className="flex items-center justify-between gap-1 px-2 py-2" data-vertical-toolbar>
        <select aria-label="切换时间线视图" value={activeView?.id ?? "view_all"} onChange={(event) => { void selectTimelineView(event.target.value); selectEvent(null); }} className="h-10 min-w-0 max-w-40 flex-1 rounded-md border bg-background px-2 text-xs outline-none">{timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
          {touchUi && <span data-view-glyph aria-hidden="true"><Layers3 size={17}/>视图</span>}
          <button className="flex h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium" data-vertical-filter aria-expanded={panel === "filter"} onClick={() => togglePanel("filter")}><ListFilter size={16}/>筛选{filterCount || ""}</button>
          {!showcase && <TimelineFullscreen/>}
          {!touchUi && artButton}
          {!showcase && <button data-mobile-enter-showcase={touchUi || undefined} data-enter-showcase={!touchUi || undefined} className="h-11 shrink-0 rounded-lg bg-accent px-2 text-xs text-accent-foreground" onClick={enterShowcase}><Palette data-rail-icon size={16}/>展示</button>}
          {orientationControl}
        </div>
        {panel === "filter" && <section className="canvas-menu vertical-filters"><AgeBook/>{touchUi && artButton}
          <h3>筛选记录<button onClick={() => { setCategoryFilter("all"); setEventScope("all"); setDateScope("all"); setImportantKind("all"); }}>重置</button></h3>
          {managementControl}
          <div className="canvas-options">
        <select aria-label="按事件分类筛选" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); selectEvent(null); }} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none"><option value="all">全部分类</option>{eventCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <select aria-label="时间线显示范围" value={eventScope} onChange={(event) => setEventScope(event.target.value as typeof eventScope)} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none"><option value="all">全部来源</option><option value="regular">仅事件与卡片</option><option value="important">仅重要事项</option></select>
        <select aria-label="按日期查看过去或将来" value={dateScope} onChange={(event) => { setDateScope(event.target.value as typeof dateScope); selectEvent(null); }} className="h-8 shrink-0 rounded-md border bg-background px-2 text-[11px] outline-none" title="今天与进行中的跨日事件会同时保留"><option value="all">全部日期</option><option value="past">只看过去</option><option value="future">只看将来</option></select>
          </div>
          <div className="flex flex-wrap gap-2">
        <Button data-manage-timeline-views size="sm" variant="secondary" className="h-8 shrink-0 px-2 text-[10px]" onClick={() => setTimelineViewsOpen(true)}><Layers3 className="h-3.5 w-3.5"/>时间线视图</Button>
        <Button size="sm" variant="secondary" className="h-8 shrink-0 px-2 text-[10px]" onClick={() => { setImportantEditId(null); setImportantDialogOpen(true); }}><Star className="h-3.5 w-3.5"/>重要事件</Button>
            <Button size="sm" onClick={() => setPanel(null)}>完成</Button>
          </div>
        </section>}
      </div>
      {!showcase&&<DockTools><ProfilePanel strip/></DockTools>}
      {eventScope === "important" ? <VerticalTimeline events={[]} importantEvents={visibleImportantEvents} selectedId={selectedEventId} onSelect={selectEvent} onOpen={() => onEventOpened?.()} onOpenCardLibrary={() => setCardLibraryOpen(true)} initialDate={verticalAnchorDateRef.current} presentation={visualPresentation} showcase={showcase} onVisibleDateChange={(date) => { verticalDateRef.current = date; }}/> : <VerticalTimeline events={visibleEvents} importantEvents={visibleImportantEvents} selectedId={selectedEventId} onSelect={selectEvent} onOpen={() => onEventOpened?.()} onOpenCardLibrary={() => setCardLibraryOpen(true)} initialDate={verticalAnchorDateRef.current} presentation={visualPresentation} showcase={showcase} onVisibleDateChange={(date) => { verticalDateRef.current = date; }}/>}
      </> : <>
      {touchUi && !immersive && !showcase && <MobileTimelineControls
        onManageEvents={openManagement}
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
        countdownMode={countdownMode}
        onCountdownModeChange={setCountdownMode}
        fixedCardZoom={fixedCardZoom}
        onFixedCardZoomChange={(enabled) => void setFixedCardZoom(enabled)}
        presentations={availablePresentations}
        activePresentationId={activePresentation.id}
        onPresentationChange={(id) => void selectPresentation(id)}
        timeAdjustMode={timeAdjustMode}
        onTimeAdjustModeChange={setTimeAdjustMode}
        continuousAdd={continuousAdd}
        onContinuousAddChange={setContinuousAdd}
        onAddEvent={openCreateEvent}
        onOpenCardLibrary={() => setCardLibraryOpen(true)}
        onZoomOut={() => zoomAtCenter(1 / 1.8)}
        onZoomIn={() => zoomAtCenter(1.8)}
        onOpenPresentation={() => setPresentationOpen(true)}
        onEnterShowcase={enterShowcase}
        onOpenArt={() => { setDesign(true); setPresentationOpen(true); }}
        onOpenTimelineViews={() => setTimelineViewsOpen(true)}
        onOpenImportantEvents={() => { setImportantEditId(null); setImportantDialogOpen(true); }}
      />}
      {!touchUi && !immersive && !showcase && <div ref={toolbarRef} className="canvas-bar" data-canvas-toolbar>
        <div className="canvas-actions">
          <TimelineFullscreen/>
          <span className="canvas-name">时间线</span><AgeBook/>
          <select aria-label="切换时间线视图" value={activeView?.id ?? "view_all"} onChange={(e) => { void selectTimelineView(e.target.value); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 max-w-36 rounded-md border bg-background px-2 text-xs outline-none" title="切换多时间线视图">{timelineViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}</select>
          <button className="canvas-tool" aria-expanded={panel === "filter"} onClick={() => togglePanel("filter")} title="筛选">
            <ListFilter size={16}/><span>筛选</span>{filterCount > 0 && <b>{filterCount}</b>}
          </button>
          <button className="canvas-tool" aria-expanded={panel === "settings"} onClick={() => togglePanel("settings")} title="画布设置">
            <SlidersHorizontal size={16}/><span>画布</span>{(timeAdjustMode || continuousAdd) && <i className="h-2 w-2 rounded-full bg-primary"/>}
          </button>
          <div className="ml-auto"/>
          {artButton}
          <button type="button" data-enter-showcase className="canvas-tool border border-primary/25 bg-primary/5 font-medium text-primary hover:bg-primary/10" onClick={enterShowcase} title="进入独立展示模式（浏览并个性化呈现）"><Maximize2 size={16}/><span>展示模式</span></button>
          <button className="canvas-tool" title="全局搜索" aria-label="全局搜索" onClick={() => navigate("/search?focus=1")}><Search size={16}/></button>
          <button className="canvas-tool" title="全览模式：收起干扰并自动适配整张画布" aria-label="全览模式" data-enter-overview onClick={enterOverview}><Maximize2 size={16}/><span>全览</span></button>
          <Button size="sm" className="h-9 rounded-xl px-3" onClick={openCreateEvent}><Plus size={16}/>新建事件</Button>
        </div>
        {panel === "filter" && <section className="canvas-menu" aria-label="筛选时间线">
          <h3>筛选时间线<button onClick={() => { setCategoryFilter("all"); setEventScope("all"); setDateScope("all"); setImportantKind("all"); }}>重置</button></h3>
          {managementControl}
          <div className="canvas-options">
          <select aria-label="时间线显示范围" value={eventScope} onChange={(e) => { setEventScope(e.target.value as "all" | "regular" | "important"); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-xs outline-none" title="事件来源：全部、普通事件或重要事件"><option value="all">全部来源</option><option value="regular">仅普通事件</option><option value="important">仅重要事件</option></select>
          <select aria-label="按日期查看过去或将来" value={dateScope} onChange={(e) => { setDateScope(e.target.value as typeof dateScope); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-xs outline-none" title="今天与进行中的跨日事件会同时保留"><option value="all">全部日期</option><option value="past">只看过去</option><option value="future">只看将来</option></select>
          {eventScope !== "regular" && <select aria-label="重要事件类型筛选" value={importantKind} onChange={(e) => setImportantKind(e.target.value as "all" | ImportantEventKind)} className="h-8 rounded-md border bg-background px-2 text-xs outline-none" title="筛选悬浮的重要事件类型"><option value="all">全部重要类型</option>{(Object.entries(importantKindLabels) as Array<[ImportantEventKind, string]>).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          {eventScope !== "important" && <select aria-label="按事件分类筛选" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); selectionRef.current = new Set(); setSelectedIds(selectionRef.current); selectEvent(null); }} className="h-8 rounded-md border bg-background px-2 text-xs outline-none" title="按事件分类筛选"><option value="all">全部分类</option>{eventCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
          </div>
          <div className="flex flex-wrap gap-2">
          <Button data-manage-timeline-views size="sm" variant="secondary" className="h-8 px-2 text-xs" onClick={() => setTimelineViewsOpen(true)} title="新建、编辑和删除专题时间线"><Layers3 className="h-3.5 w-3.5"/>时间线视图</Button>
          <Button data-open-important-events size="sm" variant="secondary" onClick={() => { setImportantEditId(null); setImportantDialogOpen(true); }} title="管理重要事件、假期、考试和截止日期"><Star className="h-3.5 w-3.5" />重要事件<span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] text-muted-foreground">{visibleImportantEvents.length}</span></Button>
          </div>
        </section>}
        {panel === "settings" && <section className="canvas-menu" aria-label="画布设置">
          <h3>布局与定位</h3>
          <div className="flex flex-wrap gap-2">
          {orientationControl}
          <select aria-label="定位年份" className="h-8 rounded-md border bg-background px-2 text-xs outline-none" defaultValue="" onChange={(e) => { jumpYear(e.target.value); e.target.value = ""; }}><option value="" disabled>定位年份</option>{[2000, 2010, 2020, 2025, 2026, 2030, 2050, 2075, 2100].map((year) => <option key={year} value={year}>{year}</option>)}</select>
          </div>
          <h3>重要事项</h3>
          <div className="canvas-segments">
            {(["rail", "anchored", "off"] as const).map((mode, i) =>
              <button key={mode} data-important-layer-toggle={mode} aria-pressed={countdownMode === mode}
                onClick={() => void setCountdownMode(mode)}>{["日期标记", "沿轴卡片", "隐藏"][i]}</button>)}
          </div>
          <h3>编辑方式</h3>
          <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTimeAdjustMode((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${timeAdjustMode ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title="开启后横向拖动时间节点修改真实日期"><Clock3 className="h-3.5 w-3.5" />调整事件时间</button>
          <button type="button" onClick={() => setContinuousAdd((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${continuousAdd ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title="按 Enter 创建后继续点击其他日期新增"><Repeat2 className="h-3.5 w-3.5" />连续新增</button>
          <button type="button" data-fixed-cards-toggle aria-pressed={fixedCardZoom} onClick={() => void setFixedCardZoom(!fixedCardZoom)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${fixedCardZoom ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`} title={fixedCardZoom ? "默认模式：缩放时卡片保持屏幕大小和上下位置，左右位置仍随时间轴移动" : "已关闭固定模式：卡片会随画布一起缩放和移动"}><span className={`h-1.5 w-1.5 rounded-full ${fixedCardZoom ? "bg-primary" : "bg-muted-foreground/45"}`} />固定卡片</button>
          </div>
          <h3>轴线粗细与外观</h3>
          <div className="flex flex-wrap gap-2">
          <div className="flex h-8 items-center rounded-md border bg-background p-0.5" role="group" aria-label="时间轴粗细">
            {([2, 6, 16] as const).map((value) => <button key={value} type="button" onClick={() => void setAxisThickness(value)} className={`h-7 rounded px-2 text-xs transition-colors ${axisThickness === value ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`} title={`时间轴粗细 ${value}px`}>{value}px</button>)}
            <input aria-label="自定义时间轴粗细" type="number" min="1" max="24" value={axisThickness} onChange={(e) => { if (e.target.value !== "") void setAxisThickness(Number(e.target.value)); }} title="自定义 1–24px，屏幕尺寸固定，不随缩放变化" className="h-7 w-10 border-l bg-transparent px-1 text-center text-xs font-semibold text-foreground outline-none" />
          </div>
          <select aria-label="展示方案" value={activePresentation.id} onChange={(e) => void selectPresentation(e.target.value)} className="h-8 max-w-32 rounded-md border bg-background px-2 text-xs outline-none" title="切换展示方案">{availablePresentations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <Button size="sm" variant="secondary" onClick={() => setPresentationOpen(true)} title="编辑组件与展示方案"><Palette className="h-3.5 w-3.5" />展示</Button>
            <button className="canvas-tool" onClick={() => void useAppStore.getState().setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "浅色模式" : "深色模式"}</button>
          </div>
        </section>}
      </div>}
      {!touchUi && !immersive && !showcase && <div className="canvas-zoom" data-floating-zoom>
          <div className="flex h-8 items-center overflow-hidden rounded-md border bg-background"><button className="grid h-8 w-8 place-items-center hover:bg-secondary" onClick={() => zoomAtCenter(1 / 1.8)} title="缩小"><Minus className="h-3.5 w-3.5" /></button><button className="h-8 min-w-14 border-x px-2 text-xs text-muted-foreground hover:bg-secondary" onClick={resetCamera} title="显示完整时间范围">{camera.zoom < 1 ? `${(camera.zoom * 100).toFixed(camera.zoom < 0.1 ? 1 : 0)}%` : `${camera.zoom.toFixed(1)}×`}</button><button className="grid h-8 w-8 place-items-center hover:bg-secondary" onClick={() => zoomAtCenter(1.8)} title="放大"><Plus className="h-3.5 w-3.5" /></button></div>
          <TodayControl locate={locateToday}/>
      </div>}
      {immersive&&<CanvasModeBar mode="overview" scale={camera.zoom} notice={overviewNotice} onFit={() => fitTimelineOverview()} onZoomIn={() => zoomAtCenter(1.25)} onZoomOut={() => zoomAtCenter(.8)} onExit={exitOverview}/>}
      {showcase && <span data-showcase-mode-badge className="sr-only">演示模式</span>}
      {!immersive&&!showcase&&<DockTools><ProfilePanel strip/></DockTools>}
      <div ref={viewportRef} data-timeline-viewport className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden outline-none" onPointerDown={beginPan}>
        <div className="absolute left-0 top-0 origin-top-left will-change-transform" style={{ width: WORLD.width, height: WORLD.height, transform: `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.zoom})` }}>
          <TimelineSvg events={singles} selectedId={selectedEventId} zoom={camera.zoom} thickness={presentationAxisThickness} timeAdjustMode={!immersive && timeAdjustMode} viewStartX={viewStartX} viewEndX={viewEndX} presentation={visualPresentation} fixedScreenCards={effectiveFixedCardZoom} onNodePointerDown={beginNodeTimeDrag} />
          {guides.x !== null && <div data-alignment-guide="x" className="pointer-events-none absolute bottom-0 top-0 z-[8] bg-primary/80" style={{ left: guides.x, width: 1/camera.zoom }} />}
          {guides.y !== null && <div data-alignment-guide="y" className="pointer-events-none absolute left-0 right-0 z-[8] bg-primary/80" style={{ top: guides.y, height: 1/camera.zoom }} />}
        </div>
        <CardLinks events={windowed.links} camera={camera} scale={cardScreenScale} selectedId={selectedEventId} dark={theme==="dark"}/>
        <div className="absolute inset-0 z-[4]">
          {windowed.cards.map((event) => {
            const media = resolveEventMedia(event, assets, assetUrls, covers);
            return <EventCard person={event.personId ? peopleById.get(event.personId) : undefined} key={event.id} event={event} left={camera.panX + event.x * camera.zoom} top={camera.panY + event.y * camera.zoom} presentation={visualPresentation} visualScale={cardScreenScale} imageUrl={effectivePresentation.display?.content.showImages===false?"":media.imageUrl} videoUrl={effectivePresentation.display?.content.showImages===false?"":media.videoUrl} selected={selectedIds.has(event.id)} photoCount={mediaCounts.get(event.id) ?? 0} dragging={draggingId === event.id} dark={theme === "dark"} onPointerDown={showcase || touchUi && interactionMode === "browse" ? undefined : (e) => beginCardDrag(e, event.id)} onResizePointerDown={(e, mode) => beginResize(e, event.id, mode)} showResizeHandles={!immersive && !showcase && (!touchUi || interactionMode === "edit")} onToggleDeadline={() => toggleDeadlineComplete(event.id)} />;
          })}
        </div>
        {!immersive && countdownMode === "rail" && <ImportantEventsLayer events={visibleImportantEvents} camera={camera} viewport={viewportSize} />}
        {!immersive && countdownMode === "anchored" && <AnchoredImportantEventsLayer events={visibleImportantEvents} camera={camera} viewport={viewportSize} topInset={touchUi ? 8 : 12} compact={touchUi} allowCanvasPan={touchUi && interactionMode === "browse"} interactive={!touchUi} onOpen={(id) => { setImportantEditId(id); setImportantDialogOpen(true); }} />}
        {focused && <button type="button" data-return-to-axis className="absolute bottom-2 left-1/2 z-30 min-h-11 -translate-x-1/2 rounded-xl border bg-card px-4 text-sm shadow"
          onPointerDown={e => e.stopPropagation()} onClick={() => setRecordFocus(undefined)}>回到轴线</button>}
        <ActivityBubbles groups={groups} camera={camera} width={viewportSize.width} expand={()=>setGrouping(false)}/>
        {!grouping&&!immersive&&<button onPointerDown={e=>e.stopPropagation()} onClick={()=>setGrouping(true)} className="absolute bottom-4 left-3 z-30 rounded-xl border bg-card p-2 text-xs shadow">恢复活动聚合</button>}
        {!immersive && <AgeBook camera={camera} width={viewportSize.width}/>}
        <TimelineScaleOverlay events={linkedEvents} selectedId={selectedEventId} camera={camera} viewport={viewportSize} presentation={visualPresentation} thickness={presentationAxisThickness} />
        <TodayMarkerHorizontal today={todayKey} variant={effectivePresentation.display?.axis.todayStyle} x={camera.panX + dateToAxisX(todayKey) * camera.zoom} width={viewportSize.width}/>
        {templateDrag?.valid && <div data-template-drop-indicator className="pointer-events-none absolute inset-0 z-[36]"><div className="absolute inset-y-0 w-px border-l border-dashed border-primary/70" style={{ left: camera.panX + dateToAxisX(templateDrag.date) * camera.zoom }}/><div className="absolute -translate-x-1/2 rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground shadow" style={{ left: camera.panX + dateToAxisX(templateDrag.date) * camera.zoom, top: 8 }}>{templateDrag.date}</div>{(() => { const template = lookup(templateDrag.id); if (!template) return null; return <div className="absolute rounded-xl border-2 border-dashed border-primary/70 bg-primary/10" style={{ left: templateDrag.screenX - template.previewEvent.width * FIXED_CARD_SCREEN_SCALE / 2, top: templateDrag.screenY - template.previewEvent.height * FIXED_CARD_SCREEN_SCALE / 2, width: template.previewEvent.width * FIXED_CARD_SCREEN_SCALE, height: template.previewEvent.height * FIXED_CARD_SCREEN_SCALE }}/>; })()}</div>}
        {!touchUi && !immersive && selectedIds.size > 1 && <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border bg-card/95 px-2 py-1 text-[10px] text-muted-foreground shadow-sm">{selectedIds.size > 1 ? `已选择 ${selectedIds.size} 个事件 · 拖动可批量移动` : selectedIds.size === 1 ? "已选择事件 · 右侧可编辑" : "未选择事件"}</div>}
        {quickCreate && (
          <form data-quick-create onSubmit={submitQuickCreate} className={`absolute z-30 -translate-x-1/2 rounded-xl border bg-card p-3 text-card-foreground shadow-2xl ${touchUi ? "w-[min(288px,calc(100%-24px))]" : "w-72"}`} style={{ left: quickCreate.screenX, top: quickCreate.screenY }}>
            <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-semibold text-primary">{quickCreate.date} · 直接新增</span><button type="button" onClick={() => { setQuickCreate(null); setQuickTitle(""); }} className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-secondary"><X className="h-3.5 w-3.5" /></button></div>
            <input autoFocus value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQuickCreate(null); setQuickTitle(""); } }} placeholder="输入事件标题，按 Enter 创建" className="h-9 w-full rounded-lg border bg-background px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
            <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground"><span>按 Enter 存为待确认</span><label className="flex cursor-pointer items-center gap-1"><input type="checkbox" checked={continuousAdd} onChange={(e) => setContinuousAdd(e.target.checked)} />连续新增</label></div>
            <div className="mt-2 flex gap-2">
              <Button type="submit" value="pending" size="sm" variant="secondary" className="flex-1" disabled={!quickTitle.trim()}>仅存待确认</Button>
              {quickCreate.date <= todayKey && <Button type="submit" value="occurred" size="sm" className="flex-1" disabled={!quickTitle.trim()}>记录已发生</Button>}
            </div>
          </form>
        )}
      </div>
      {!immersive && <DockTools><TimelineNavigator orientation="horizontal" contentSize={horizontalNavigation.contentSize} viewportSize={horizontalNavigation.viewportSize} offset={horizontalNavigation.offset} onOffsetChange={moveHorizontalNavigator} onCommit={commitHorizontalNavigator}/></DockTools>}
      {touchUi && !immersive && <TimelinePosition events={visibleEvents} selectedId={selectedEventId} today={todayKey}
        onToday={locateToday} onDate={date => locateToday(30, date)}
        onOverview={showcase ? resetCamera : enterOverview}
        onRecord={locateRecord}/>}
      </>}
      {presentationOpen && <PresentationDialog openItem={openArtItem} memoryOverride={showcase && !freeCanvas ? layoutOverride : undefined}
        onSaved={()=>setLayoutOverride(undefined)} showSavedArt={id=>{
        if (!showcase) { requestedShowcase.current = id; enterShowcase(); }
        else if (freeCanvas && useAppStore.getState().presentations.find(p=>p.id===id)?.display?.memory) {
          const next=new URLSearchParams(search);
          next.delete("layout");
          setLayoutOverride(undefined);
          setSearch(next, { replace: true, state: route.state });
        }
      }} open={presentationOpen} artShortcut={design} visibleEvents={visibleEvents} important={visibleImportantEvents}
        onOpenChange={open => {setPresentationOpen(open); if (!open) setDesign(false);}} onPreview={setPresentationPreview} />}
      <ImportantEventsDialog open={importantDialogOpen} onOpenChange={(open) => { setImportantDialogOpen(open); if (!open) setImportantEditId(null); }} initialEventId={importantEditId} />
      <TimelineViewsDialog open={timelineViewsOpen} onOpenChange={setTimelineViewsOpen}/>
      {!viewingMemory && !immersive && ((timelineOrientation === "horizontal" && !touchUi) || cardLibraryOpen) && <CardTemplateLibrary scope={bondScope} filterBy={(v)=>{setBondScope(v);selectEvent(null);setCardLibraryOpen(false);if(v&&v!=="hide"){setCategoryFilter("all");setEventScope("all");setDateScope("all");void selectTimelineView("view_all")}}} onLocate={locateMaterial} canDrag={true} open={cardLibraryOpen && !(showcase && touchUi)} onOpenChange={(open) => { setCardLibraryOpen(open); localStorage.setItem("lifeWorkshop.cardLibraryOpen", String(open)); }} dark={theme === "dark"} compact={touchUi} onDragMove={moveTemplateDrag} onDrop={dropTemplate} onTapTemplate={addTemplateAtView} />}
    </div>
  );
}
