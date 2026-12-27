import {importedPhoto} from "./features/timeline/photoSize";
import { create } from "zustand";
import { createId, db, DEFAULT_CATEGORY_ID, DEFAULT_COLLECTION_ID, DEFAULT_WORKSPACE_ID, ensureSeeded } from "./db";
import type {
  ActivityIntervalRecord,
  AssetRecord,
  AssetReference,
  BlobRecord,
  CameraState,
  CollectionRecord,
  CollectionType,
  ContentBlock,
  ContentBlockType,
  ContentFieldDefinition,
  ContentFieldType,
  ContentLibraryItemRecord,
  ContentRelation,
  EventCategoryRecord,
  EventContentNode,
  EventInput,
  EventTemplateRecord,
  GlobalEntityType,
  ImportantEventInput,
  ImportantEventRecord,
  PresentationRecord,
  RecentVisit,
  RelationTargetType,
  RelationType,
  TemplateNodeConfig,
  TemplateNodeKind,
  TemplateNodeRecord,
  TemplateVersionRecord,
  TimelineEvent,
  TimelineViewInput,
  TimelineViewRecord,
  TimelineOrientation,
  WorkspaceRecord,
} from "./types";
import { AXIS, FIXED_CARD_SCREEN_SCALE, dateToAxisX } from "./features/timeline/coords";
import { randomCardTint } from "./features/timeline/cardTints";
import { buildDuplicateEvent, findStudioSummaryConflict, STUDIO_SUMMARY_CONFLICT_MESSAGE } from "./lib/studioLinks";
import { findExploreAssetUsage, findSettingsAssetUsage } from "./lib/assetUsage";
import { collectionSettingKeys } from "./lib/collectionSettings";

interface EventPatch {
  personId?:string;
  cardTint?: string;
  title: string;
  description: string;
  date: string;
  category: TimelineEvent["category"];
  categoryId?: string;
  tags: string[];
  contentType?: TimelineEvent["contentType"];
  eventType?: TimelineEvent["eventType"];
  specialConfig?: TimelineEvent["specialConfig"];
  typography?: TimelineEvent["typography"];
  mood?: TimelineEvent["mood"];
  mediaMode?: TimelineEvent["mediaMode"];
  focusScore?: TimelineEvent["focusScore"];
}

interface AppState {
  ready: boolean;
  error: string | null;
  events: TimelineEvent[];
  assets: AssetRecord[];
  assetRefs: AssetReference[];
  presentations: PresentationRecord[];
  activePresentationId: string;
  workspaces: WorkspaceRecord[];
  collections: CollectionRecord[];
  contentRelations: ContentRelation[];
  eventCategories: EventCategoryRecord[];
  contentBlocks: ContentBlock[];
  eventTemplates: EventTemplateRecord[];
  templateVersions: TemplateVersionRecord[];
  templateNodes: TemplateNodeRecord[];
  contentLibraryItems: ContentLibraryItemRecord[];
  eventContentNodes: EventContentNode[];
  importantEvents: ImportantEventRecord[];
  activityIntervals: ActivityIntervalRecord[];
  importantLayerVisibility: { rail: boolean; anchored: boolean };
  fixedCardZoom: boolean;
  timelineViews: TimelineViewRecord[];
  activeTimelineViewId: string;
  timelineOrientation: TimelineOrientation;
  verticalTimelineScrollTop: number;
  activeWorkspaceId: string;
  activeCollectionId: string;
  recentVisits: RecentVisit[];
  favorites: string[];
  assetUrls: Record<string, string>;
  theme: "light" | "dark";
  camera: CameraState;
  axisThickness: number;
  selectedEventId: string | null;
  editorOpen: boolean;
  draftPhotos: File[];
  draftDate?: string;
  draftType?: "life"|"memory"|"place"|"activity";
  draftPerson?:string;
  draftPosition?: EventInput["position"];
  openCreateOnDate: (date: string, type?: "life"|"memory"|"place"|"activity", position?: EventInput["position"],person?:string) => void;
  openPhotoEvent: (files: File[]) => void;
  editingEventId: string | null;
  refreshMarket: () => Promise<void>;
  initialize: () => Promise<void>;
  moveTravelPin: (event:TimelineEvent,travelPin?:[number,number])=>Promise<void>;
  saveStickers: (event:TimelineEvent, stickers:NonNullable<TimelineEvent["stickers"]>)=>Promise<void>;
  stampActivities: (items:{title:string;glyph:string;date:string;clock:string;group:string}[])=>Promise<TimelineEvent[]>;
  undoStamps: (rows:TimelineEvent[])=>Promise<void>;
  createEvent: (input: EventInput) => Promise<TimelineEvent>;
  linkStudioEvent: (eventId:string,boardId:string,detach?:boolean) => Promise<TimelineEvent>;
  editEvent: (id: string, input: EventPatch) => Promise<void>;
  addAssets: (eventId: string, files: File[], patch?: EventPatch) => Promise<void>;
  importAssets: (files: File[]) => Promise<void>;
  attachAsset: (eventId: string, assetId: string) => Promise<void>;
  removePhoto: (eventId: string, assetId: string) => Promise<void>;
  replaceAsset: (assetId: string, file: File) => Promise<void>;
  downloadAsset: (assetId: string) => Promise<void>;
  deleteAsset: (assetId: string) => Promise<boolean>;
  updateAssetMetadata: (assetId: string, patch: Pick<AssetRecord, "name" | "category" | "tags">) => Promise<void>;
  setCover: (eventId: string, assetId: string) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  duplicateEvent: (id: string) => Promise<TimelineEvent | null>;
  updateEventRect: (id: string, patch: Partial<Pick<TimelineEvent, "x" | "y" | "width" | "height">>) => void;
  persistEventRect: (id: string) => Promise<void>;
  reprojectEventRects: (from: CameraState, to: CameraState) => void;
  persistEventRects: () => Promise<void>;
  updateEventFields: (id: string, patch: Partial<Pick<TimelineEvent, "title" | "description" | "date" | "category" | "categoryId" | "tags" | "contentType" | "eventType" | "specialConfig" | "typography" | "mood" | "mediaMode" | "focusScore">>) => void;
  persistEventFields: (id: string) => Promise<void>;
  setCamera: (camera: CameraState) => void;
  persistCamera: () => Promise<void>;
  setAxisThickness: (thickness: number) => Promise<void>;
  selectPresentation: (id: string) => Promise<void>;
  updatePresentation: (patch: Partial<Omit<PresentationRecord, "id" | "builtIn" | "createdAt">>, id?: string) => Promise<void>;
  savePresentation: (name: string, sourceOverride?: PresentationRecord) => Promise<PresentationRecord>;
  deletePresentation: (id: string) => Promise<void>;
  presentationDefaults: Record<string, string>;
  setDefaultPresentation: (id: string) => Promise<void>;
  setActiveWorkspace: (id: string) => Promise<void>;
  setActiveCollection: (id: string) => Promise<void>;
  createWorkspace: (name: string, description: string, color: string) => Promise<WorkspaceRecord>;
  updateWorkspace: (id: string, patch: Pick<WorkspaceRecord, "name" | "description" | "color">) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<boolean>;
  createCollection: (workspaceId: string, name: string, type: CollectionType) => Promise<CollectionRecord>;
  updateCollection: (id: string, patch: Pick<CollectionRecord, "name" | "type">) => Promise<void>;
  deleteCollection: (id: string) => Promise<boolean>;
  recordVisit: (type: GlobalEntityType, id: string) => Promise<void>;
  setFavorites: (keys: string[], enabled: boolean) => Promise<void>;
  toggleFavorite: (type: GlobalEntityType, id: string) => Promise<void>;
  addRelation: (sourceEventId: string, targetType: RelationTargetType, targetId: string, relationType: RelationType, note: string) => Promise<void>;
  deleteRelation: (id: string) => Promise<void>;
  createCategory: (name: string, color: string) => Promise<void>;
  updateCategory: (id: string, patch: Pick<EventCategoryRecord, "name" | "color">) => Promise<void>;
  deleteCategory: (id: string) => Promise<boolean>;
  moveCategory: (id: string, direction: -1 | 1) => Promise<void>;
  addBlock: (eventId: string, type: ContentBlockType) => Promise<void>;
  updateBlock: (id: string, content: Record<string, unknown>) => Promise<void>;
  deleteBlock: (id: string) => Promise<void>;
  moveBlock: (id: string, direction: -1 | 1) => Promise<void>;
  createTemplate: (name: string, description: string, categoryId?: string) => Promise<EventTemplateRecord>;
  updateTemplate: (id: string, patch: Partial<Pick<EventTemplateRecord, "name" | "description" | "categoryId">>) => Promise<void>;
  archiveTemplate: (id: string) => Promise<void>;
  saveEventStructure: (id:string,name:string)=>Promise<string>;
  cloneTemplate: (id: string) => Promise<EventTemplateRecord | null>;
  createTemplateDraft: (templateId: string) => Promise<TemplateVersionRecord | null>;
  publishTemplate: (templateId: string) => Promise<boolean>;
  addTemplateNode: (templateId: string, parentId: string | null, kind: TemplateNodeKind, title?: string) => Promise<TemplateNodeRecord | null>;
  updateTemplateNode: (id: string, patch: Partial<Pick<TemplateNodeRecord, "title" | "kind" | "config" | "values">>) => Promise<void>;
  deleteTemplateNode: (id: string) => Promise<void>;
  moveTemplateNode: (id: string, direction: -1 | 1) => Promise<void>;
  reorderTemplateNode: (id: string, targetId: string, position?: "before" | "after") => Promise<void>;
  addTemplateField: (nodeId: string, label: string, type: ContentFieldType) => Promise<void>;
  deleteTemplateField: (nodeId: string, fieldId: string) => Promise<void>;
  createLibraryItem: (parentId: string | null, kind: ContentLibraryItemRecord["kind"], name: string) => Promise<ContentLibraryItemRecord>;
  updateLibraryItem: (id: string, patch: Partial<Pick<ContentLibraryItemRecord, "name" | "description" | "archived">>) => Promise<void>;
  deleteLibraryItem: (id: string) => Promise<boolean>;
  moveLibraryItem: (id: string, direction: -1 | 1) => Promise<void>;
  addLibraryField: (itemId: string, label: string, type: ContentFieldType) => Promise<void>;
  deleteLibraryField: (itemId: string, fieldId: string) => Promise<void>;
  setLibraryValue: (itemId: string, fieldId: string, value: unknown) => Promise<void>;
  addEventNode: (eventId: string, parentId: string | null, kind: TemplateNodeKind, title?: string) => Promise<EventContentNode | null>;
  updateEventNode: (id: string, patch: Partial<Pick<EventContentNode, "title" | "config" | "values">>) => Promise<void>;
  setEventNodeValue: (id: string, key: string, value: unknown) => Promise<void>;
  deleteEventNode: (id: string) => Promise<void>;
  moveEventNode: (id: string, direction: -1 | 1) => Promise<void>;
  reorderEventNode: (id: string, targetId: string, position?: "before" | "after") => Promise<void>;
  addEventField: (nodeId: string, label: string, type: ContentFieldType) => Promise<void>;
  deleteEventField: (nodeId: string, fieldId: string) => Promise<void>;
  addEventSelection: (nodeId: string, libraryItemId?: string, customLabel?: string) => Promise<void>;
  setEventSelectionValue: (nodeId: string, selectionId: string, fieldId: string, value: unknown) => Promise<void>;
  deleteEventSelection: (nodeId: string, selectionId: string) => Promise<void>;
  attachAssetToContentNode: (nodeId: string, assetId: string) => Promise<void>;
  uploadAssetToContentNode: (nodeId: string, file: File) => Promise<void>;
  attachAssetToLibraryItem: (itemId: string, assetId: string) => Promise<void>;
  uploadAssetToLibraryItem: (itemId: string, file: File) => Promise<void>;
  removeContentAssetReference: (refId: string) => Promise<void>;
  createImportantEvent: (input: ImportantEventInput) => Promise<ImportantEventRecord>;
  updateImportantEvent: (id: string, patch: Partial<ImportantEventInput>) => Promise<void>;
  deleteImportantEvent: (id: string) => Promise<void>;
  setCountdownMode: (mode: "rail" | "anchored" | "off") => Promise<void>;
  setImportantLayerVisibility: (layer: "rail" | "anchored", visible: boolean) => Promise<void>;
  setFixedCardZoom: (enabled: boolean) => Promise<void>;
  createTimelineView: (input: TimelineViewInput) => Promise<TimelineViewRecord>;
  updateTimelineView: (id: string, input: TimelineViewInput) => Promise<void>;
  deleteTimelineView: (id: string) => Promise<boolean>;
  selectTimelineView: (id: string) => Promise<void>;
  setTimelineOrientation: (orientation: TimelineOrientation) => Promise<void>;
  setVerticalTimelineScrollTop: (scrollTop: number) => Promise<void>;
  addActivityInterval: (eventId: string, startTime: string, endTime: string) => Promise<ActivityIntervalRecord | null>;
  deleteActivityInterval: (id: string) => Promise<void>;
  selectEvent: (id: string | null) => void;
  setTheme: (theme: "light" | "dark") => Promise<void>;
  openCreateEvent: () => void;
  openEditEvent: (id: string) => void;
  closeEditor: () => void;
}

function assetKind(file: Pick<File, "type" | "name">): AssetRecord["kind"] {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type === "application/pdf" || /\.(docx?|xlsx?|pptx?|txt|md|csv)$/i.test(file.name)) return "document";
  return "attachment";
}

function isVisualAssetKind(kind: AssetRecord["kind"]): kind is "image" | "video" {
  return kind === "image" || kind === "video";
}

function revokeUrls(urls: Record<string, string>) {
  Object.values(urls).forEach(URL.revokeObjectURL);
}

const nodeKindLabels: Record<TemplateNodeKind, string> = {
  section: "分组",
  text: "文本",
  number: "数字",
  rating: "评分",
  link: "链接",
  choice: "可复用选项",
  assets: "素材集合",
};

function initialNodeValues(kind: TemplateNodeKind) {
  if (kind === "text") return { value: "" };
  if (kind === "number") return { value: 0 };
  if (kind === "rating") return { value: 5 };
  if (kind === "link") return { value: "", label: "" };
  return {};
}

function makeField(label: string, type: ContentFieldType): ContentFieldDefinition {
  return { id: createId("field"), label: label.trim(), type, required: false };
}

function addCalendarDays(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function buildTemplateInstanceNodes(
  versionId: string | undefined,
  eventId: string,
  selectedRootIds: string[] | undefined,
  allNodes: TemplateNodeRecord[],
  now: string,
) {
  if (!versionId) return [];
  const source = allNodes.filter((node) => node.templateVersionId === versionId);
  if (!source.length) return [];
  const byParent = new Map<string | null, TemplateNodeRecord[]>();
  source.forEach((node) => byParent.set(node.parentId, [...(byParent.get(node.parentId) ?? []), node]));
  byParent.forEach((items) => items.sort((a, b) => a.order - b.order));
  const allowedRoots = selectedRootIds === undefined ? null : new Set(selectedRootIds);
  const result: EventContentNode[] = [];
  const copyBranch = (item: TemplateNodeRecord, parentId: string | null) => {
    const id = createId("node");
    result.push({
      id,
      eventId,
      templateVersionId: versionId,
      templateNodeId: item.id,
      parentId,
      title: item.title,
      kind: item.kind,
      order: result.filter((node) => node.parentId === parentId).length,
      origin: "template",
      config: { ...item.config },
      fields: item.fields.map((field) => ({ ...field })),
      values: { ...initialNodeValues(item.kind), ...item.values },
      selections: [],
      createdAt: now,
      updatedAt: now,
    });
    for (const child of byParent.get(item.id) ?? []) copyBranch(child, id);
  };
  for (const root of byParent.get(null) ?? []) {
    if (!allowedRoots || allowedRoots.has(root.id)) copyBranch(root, null);
  }
  return result;
}

function descendantIds(nodes: Array<{ id: string; parentId: string | null }>, rootId: string) {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
        ids.add(node.id);
        changed = true;
      }
    }
  }
  return ids;
}

export const useAppStore = create<AppState>((set, get) => {
  async function changeFavorites(keys: string[], enabled?: boolean) {
    const next = await db.transaction("rw", db.settings, async () => {
      const row = await db.settings.get("favorites");
      const values = new Set<string>(Array.isArray(row?.value) ? row.value : []);
      for (const key of keys) {
        if (enabled ?? !values.has(key)) values.add(key);
        else values.delete(key);
      }
      const favorites = [...values];
      await db.settings.put({ key: "favorites", value: favorites });
      return favorites;
    });
    set({ favorites: next });
  }

  async function refreshFromDb() {
    const [events, assets, assetRefs, presentations, workspaces, collections, contentRelations, eventCategories, contentBlocks, eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventContentNodes, importantEvents, timelineViews, activityIntervals, blobs] = await Promise.all([
      db.events.toArray(),
      db.assets.toArray(),
      db.assetRefs.toArray(),
      db.presentations.toArray(),
      db.workspaces.toArray(),
      db.collections.toArray(),
      db.contentRelations.toArray(),
      db.eventCategories.toArray(),
      db.contentBlocks.toArray(),
      db.eventTemplates.toArray(),
      db.templateVersions.toArray(),
      db.templateNodes.toArray(),
      db.contentLibraryItems.toArray(),
      db.eventContentNodes.toArray(),
      db.importantEvents.toArray(),
      db.timelineViews.toArray(),
      db.activityIntervals.toArray(),
      db.blobs.toArray(),
    ]);
    const blobMap = new Map(blobs.map((item) => [item.id, item.blob]));
    const nextUrls: Record<string, string> = {};
    assets.forEach((asset) => {
      const blob = blobMap.get(asset.id);
      if (blob) nextUrls[asset.id] = URL.createObjectURL(blob);
    });
    set((state) => {
      revokeUrls(state.assetUrls);
      return {
        events: events.sort((a, b) => a.date.localeCompare(b.date)),
        assets,
        assetRefs,
        presentations: presentations.sort((a, b) => Number(b.builtIn) - Number(a.builtIn) || a.createdAt.localeCompare(b.createdAt)),
        workspaces,
        collections,
        contentRelations,
        eventCategories: eventCategories.sort((a, b) => a.sortOrder - b.sortOrder),
        contentBlocks,
        eventTemplates,
        templateVersions,
        templateNodes,
        contentLibraryItems,
        eventContentNodes,
        importantEvents: importantEvents.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.priority.localeCompare(b.priority)),
        timelineViews: timelineViews.sort((a, b) => Number(Boolean(b.builtIn)) - Number(Boolean(a.builtIn)) || a.sortOrder - b.sortOrder),
        activityIntervals: activityIntervals.sort((a, b) => a.startTime.localeCompare(b.startTime)),
        assetUrls: nextUrls,
      };
    });
  }

  return {
    ready: false,
    error: null,
    events: [],
    assets: [],
    assetRefs: [],
    presentations: [],
    activePresentationId: "preset_rainbow",
    presentationDefaults: {},
    workspaces: [],
    collections: [],
    contentRelations: [],
    eventCategories: [],
    contentBlocks: [],
    eventTemplates: [],
    templateVersions: [],
    templateNodes: [],
    contentLibraryItems: [],
    eventContentNodes: [],
    importantEvents: [],
    activityIntervals: [],
    importantLayerVisibility: { rail: true, anchored: false },
    fixedCardZoom: true,
    timelineViews: [],
    activeTimelineViewId: "view_all",
    timelineOrientation: typeof window !== "undefined" && window.innerWidth < 768 ? "vertical" : "horizontal",
    verticalTimelineScrollTop: 0,
    activeWorkspaceId: DEFAULT_WORKSPACE_ID,
    activeCollectionId: DEFAULT_COLLECTION_ID,
    recentVisits: [],
    favorites: [],
    assetUrls: {},
    theme: "light",
    camera: { panX: -20, panY: 220, zoom: 0.27 },
    axisThickness: 6,
    selectedEventId: null,
    editorOpen: false,
    draftPhotos: [],
    editingEventId: null,

    refreshMarket: refreshFromDb,
    initialize: async () => {
      try {
        await ensureSeeded();
        const [theme, camera, thickness, activePresentation, activeWorkspace, activeCollection, recentVisits, favorites, importantLayers, importantLayersVersion, fixedCards, alignmentVersion, activeTimelineView, orientationSetting, verticalScroll, presentationDefaults] = await Promise.all([
          db.settings.get("theme"),
          db.settings.get("timelineCameraV3"),
          db.settings.get("axisThickness"),
          db.settings.get("activePresentationId"),
          db.settings.get("activeWorkspaceId"),
          db.settings.get("activeCollectionId"),
          db.settings.get("recentVisits"),
          db.settings.get("favorites"),
          db.settings.get("importantLayerVisibility"),
          db.settings.get("importantLayerVisibilityVersion"),
          db.settings.get("fixedCardZoom"),
          db.settings.get("fixedCardHorizontalAlignmentVersion"),
          db.settings.get("activeTimelineViewId"),
          db.settings.get("timelineOrientation"),
          db.settings.get("verticalTimelineScrollTop"),
          db.settings.get("timelinePresentationDefaults.v1"),
        ]);
        const cameraValue = (camera?.value as CameraState | undefined) ?? get().camera;
        if (!camera) await db.settings.put({ key: "timelineCameraV3", value: cameraValue });
        const thicknessValue = typeof thickness?.value === "number" ? Math.max(1, Math.min(24, thickness.value)) : 6;
        const fixedCardsEnabled = fixedCards?.value !== false;
        const storedImportantLayers = importantLayers?.value as Partial<{ rail: boolean; anchored: boolean }> | undefined;
        const migrateImportantLayerDefault = Number(importantLayersVersion?.value ?? 0) < 2;
        const nextImportantLayerVisibility = migrateImportantLayerDefault
          ? { rail: storedImportantLayers?.rail !== false, anchored: true }
          : { rail: storedImportantLayers?.rail !== false, anchored: storedImportantLayers?.anchored === true };
        set({
          theme: theme?.value === "dark" ? "dark" : "light",
          camera: cameraValue,
          axisThickness: thicknessValue,
          activePresentationId: typeof activePresentation?.value === "string" ? activePresentation.value : "preset_rainbow",
          presentationDefaults: presentationDefaults?.value && typeof presentationDefaults.value === "object" ? presentationDefaults.value as Record<string, string> : {},
          activeWorkspaceId: typeof activeWorkspace?.value === "string" ? activeWorkspace.value : DEFAULT_WORKSPACE_ID,
          activeCollectionId: typeof activeCollection?.value === "string" ? activeCollection.value : DEFAULT_COLLECTION_ID,
          recentVisits: Array.isArray(recentVisits?.value) ? recentVisits.value as RecentVisit[] : [],
          favorites: Array.isArray(favorites?.value) ? favorites.value as string[] : [],
          importantLayerVisibility: nextImportantLayerVisibility,
          fixedCardZoom: fixedCardsEnabled,
          activeTimelineViewId: typeof activeTimelineView?.value === "string" ? activeTimelineView.value : "view_all",
          timelineOrientation: orientationSetting?.value === "vertical" || orientationSetting?.value === "horizontal" ? orientationSetting.value : (typeof window !== "undefined" && window.innerWidth < 768 ? "vertical" : "horizontal"),
          verticalTimelineScrollTop: typeof verticalScroll?.value === "number" ? verticalScroll.value : 0,
        });
        if (migrateImportantLayerDefault) {
          await db.settings.bulkPut([
            { key: "importantLayerVisibility", value: nextImportantLayerVisibility },
            { key: "importantLayerVisibilityVersion", value: 2 },
          ]);
        }
        await refreshFromDb();
        if (fixedCardsEnabled) {
          const loadedEvents = get().events;
          const legacyProjection = loadedEvents.some((event) => {
            const dateX = dateToAxisX(event.date);
            return Math.abs((event.y - AXIS.y) * cameraValue.zoom) > 720 || Math.abs((event.x - dateX) * cameraValue.zoom) > 2400;
          });
          if (legacyProjection) {
            // Versions before the fixed-screen mode stored coordinates for the
            // default century camera. Convert them once using that reference
            // zoom so old browser data opens near its date nodes and axis.
            get().reprojectEventRects({ zoom: 0.27, panX: 0, panY: 0 }, cameraValue);
            await get().persistEventRects();
          }
          if (alignmentVersion?.value !== 2) {
            const cameraAtLoad = get().camera;
            set((state) => ({
              events: state.events.map((event) => ({
                ...event,
                x: dateToAxisX(event.date) - (event.width * FIXED_CARD_SCREEN_SCALE) / (2 * cameraAtLoad.zoom),
              })),
            }));
            await get().persistEventRects();
            await db.settings.put({ key: "fixedCardHorizontalAlignmentVersion", value: 2 });
          }
        }
        set((state) => ({ ready: true, selectedEventId: state.events[0]?.id ?? null }));
      } catch (error) {
        set({ error: error instanceof Error ? error.message : "无法初始化本地数据库" });
      }
    },

    moveTravelPin: async(event,travelPin)=>{
      await db.transaction("rw",db.events,async()=>{
        const live=await db.events.get(event.id);
        if(!live||live.updatedAt!==event.updatedAt||live.eventType!=="place")throw new Error("记录已变动");
        await db.events.update(event.id,{travelPin,updatedAt:new Date().toISOString()});
      });
      await refreshFromDb();
    },
    saveStickers: async (event,stickers)=>{
      await db.transaction("rw",db.events,async()=>{
        const live=await db.events.get(event.id);
        if(!live||live.updatedAt!==event.updatedAt||stickers.length>8)throw new Error("记录已变动，请重新选择卡片");
        await db.events.update(event.id,{stickers,updatedAt:new Date().toISOString()});
      });
      await refreshFromDb();
    },
    stampActivities: async items=>{
      if(!items.length||items.length>100)throw new Error("每批请添加 1 至 100 条活动");
      const {activeCollectionId:collectionId,collections,camera,events,activeWorkspaceId}=get();
      const workspaceId=collections.find(c=>c.id===collectionId)?.workspaceId??activeWorkspaceId;
      const now=new Date().toISOString();
      const perDay=new Map<string,number>();
      for(const e of events)if(e.collectionId===collectionId)perDay.set(e.date,(perDay.get(e.date)??0)+1);
      const rows=items.map(({title,glyph,date,clock,group}):TimelineEvent=>{
        const n=perDay.get(date)??0;
        perDay.set(date,n+1);
        const x=dateToAxisX(date)+(Math.floor(n/6)*60-25)/camera.zoom;
        const y=AXIS.y+(n%2===0?-87-Math.floor(n%6/2)*58:36+Math.floor(n%6/2)*58)/camera.zoom;
        return {id:createId("evt"),title,date,description:"",category:"未分类",categoryId:DEFAULT_CATEGORY_ID,tags:[group],
          workspaceId,collectionId,x,y,width:140,height:140,createdAt:now,updatedAt:now,contentType:"mixed",eventType:"activity",
          specialConfig:{glyph,display:"图文",clock}};
      });
      await db.transaction("rw",db.events,async()=>{
        const existing=await db.events.where("collectionId").equals(collectionId).toArray();
        const key=(e:TimelineEvent)=>JSON.stringify([e.date,e.title,e.specialConfig?.glyph,e.specialConfig?.clock??""]);
        const seen=new Set(existing.filter(e=>e.eventType==="activity").map(key));
        for(const row of rows){
          if(seen.has(key(row)))throw new Error(row.date+" "+row.title+" 已有同时间记录，请调整日期或时间");
          seen.add(key(row));
        }
        await db.events.bulkAdd(rows);
      });
      await refreshFromDb();
      return rows;
    },
    undoStamps: async rows=>{
      await db.transaction("rw",[db.events,db.assetRefs,db.contentBlocks,db.eventContentNodes,db.activityIntervals,db.contentRelations],async()=>{
        const ids=new Set(rows.map(r=>r.id));
        const live=await db.events.bulkGet([...ids]);
        const changed=live.some((e,i)=>!e||e.collectionId!==get().activeCollectionId||e.updatedAt!==rows[i].updatedAt)
          ||await db.assetRefs.filter(r=>ids.has(r.eventId)).first()
          ||await db.contentBlocks.filter(r=>ids.has(r.eventId)).first()
          ||await db.eventContentNodes.filter(r=>ids.has(r.eventId)).first()
          ||await db.activityIntervals.filter(r=>ids.has(r.eventId)).first()
          ||await db.contentRelations.filter(r=>ids.has(r.sourceEventId)||ids.has(r.targetId)).first();
        if(changed)throw new Error("这批记录已变动，已停止撤销");
        await db.events.bulkDelete([...ids]);
      });
      await refreshFromDb();
      if(rows.some(e=>e.id===get().selectedEventId))set({selectedEventId:null});
    },
    linkStudioEvent: async (eventId,boardId,detach=false) => {
      const collectionId=get().activeCollectionId;
      const event=await db.transaction("rw",db.events,db.settings,async()=>{
        const item=await db.events.get(eventId);
        const projects=(await db.settings.get("studio.v1."+collectionId))?.value;
        if(!item||item.collectionId!==collectionId||!Array.isArray(projects)||!projects.some(p=>p.id===boardId))throw Error("事件或作品已变更，请重新打开");
        if(detach?item.studioId!==boardId:!!item.studioId&&item.studioId!==boardId)throw Error("事件已关联其他作品");
        if(!detach){
          const siblings=await db.events.where("collectionId").equals(collectionId).toArray();
          if(findStudioSummaryConflict(siblings,eventId,boardId,collectionId))throw Error(STUDIO_SUMMARY_CONFLICT_MESSAGE);
        }
        const next={...item,studioId:detach?undefined:boardId,updatedAt:new Date().toISOString()};
        await db.events.put(next);
        return next;
      });
      await refreshFromDb();
      return event;
    },
    createEvent: async (input) => {
      const now = new Date().toISOString();
      const index = get().events.length;
      const id = createId("evt");
      const activeCollection = get().collections.find((item) => item.id === get().activeCollectionId) ?? get().collections[0];
      const workspaceId = activeCollection?.workspaceId ?? get().activeWorkspaceId;
      const collectionId = activeCollection?.id ?? get().activeCollectionId;
      const categoryId = input.categoryId ?? get().eventCategories.find((item) => item.name === input.category)?.id ?? DEFAULT_CATEGORY_ID;
      const assets: AssetRecord[] = input.files.map((file) => {
        const kind = assetKind(file);
        return {
        id: createId("asset"),
        kind,
        name: file.name,
        type: file.type,
        size: file.size,
        category: kind === "document" ? "文档" : "未分类",
        tags: [],
        createdAt: now,
      }});
      const visualAsset = assets.find((asset) => isVisualAssetKind(asset.kind));
      const refs: AssetReference[] = assets.map((asset) => ({ id: createId("ref"), assetId: asset.id, eventId: id, role: asset.kind, createdAt: now }));
      const templateVersionId = input.templateVersionId && get().templateVersions.some((version) => version.id === input.templateVersionId && version.state === "published") ? input.templateVersionId : undefined;
      const contentNodes = buildTemplateInstanceNodes(templateVersionId, id, input.templateRootIds, get().templateNodes, now);
      const contentType = input.contentType ?? (visualAsset ? "mixed" : "text");
      const existingEvents = get().events;
      const cardTint = input.cardTint ?? randomCardTint(existingEvents[existingEvents.length - 1]?.cardTint);
      const eventType = input.eventType ?? "normal";
      const defaultSize = eventType==="bond"?{width:390,height:260}:eventType==="identity"?{width:380,height:242}:eventType === "activity" ? {width:140,height:140} : eventType === "place" ? {width:390,height:270} : eventType === "life" || eventType === "memory" ? { width:390,height:260 } : eventType === "holiday" ? { width: 500, height: 280 } : eventType === "milestone" ? { width: 480, height: 330 } : eventType === "anniversary" ? { width: 390, height: 260 } : eventType === "deadline" || eventType === "countdown" ? { width: 380, height: 270 } : { width: 320, height: 200 };
      const initialWidth=input.position?.width??defaultSize.width,initialHeight=input.position?.height??defaultSize.height;
      const {width,height}=contentType==="image"&&visualAsset?.kind==="image"
        ? await importedPhoto(input.files[assets.indexOf(visualAsset)],initialWidth,initialHeight)
        : {width:initialWidth,height:initialHeight};
      let x = input.position?.x ?? 500 + (index % 4) * 390;
      let y = input.position?.y ?? (index % 2 === 0 ? 250 : 980);
      if (!input.position && get().fixedCardZoom) {
        const currentCamera = get().camera;
        const dateX = dateToAxisX(input.date);
        const cardScreenWidth = width * FIXED_CARD_SCREEN_SCALE;
        const cardScreenHeight = height * FIXED_CARD_SCREEN_SCALE;
        const nodeScreenX = currentCamera.panX + dateX * currentCamera.zoom;
        const axisScreenY = currentCamera.panY + AXIS.y * currentCamera.zoom;
        const screenLeft = nodeScreenX - cardScreenWidth / 2;
        const occupied = get().events.map((event) => ({
          left: currentCamera.panX + event.x * currentCamera.zoom,
          top: currentCamera.panY + event.y * currentCamera.zoom,
          right: currentCamera.panX + event.x * currentCamera.zoom + event.width * FIXED_CARD_SCREEN_SCALE,
          bottom: currentCamera.panY + event.y * currentCamera.zoom + event.height * FIXED_CARD_SCREEN_SCALE,
        }));
        const candidates: Array<{ left: number; top: number }> = [];
        for (let lane = 0; lane < 3; lane += 1) {
          const above = { left: screenLeft, top: axisScreenY - 28 - cardScreenHeight - lane * (cardScreenHeight + 12) };
          const below = { left: screenLeft, top: axisScreenY + 28 + lane * (cardScreenHeight + 12) };
          if (index % 2 === 0) candidates.push(above, below); else candidates.push(below, above);
          candidates.push({ ...above, left: screenLeft - cardScreenWidth - 10 }, { ...below, left: screenLeft + cardScreenWidth + 10 });
        }
        const free = candidates.find((candidate) => !occupied.some((rect) => {
          const gap = 8;
          return candidate.left < rect.right + gap && candidate.left + cardScreenWidth > rect.left - gap && candidate.top < rect.bottom + gap && candidate.top + cardScreenHeight > rect.top - gap;
        })) ?? { left: screenLeft, top: index % 2 === 0 ? axisScreenY - 28 - cardScreenHeight : axisScreenY + 28 };
        const screenTop = free.top;
        const finalScreenLeft = free.left;
        x = (finalScreenLeft - currentCamera.panX) / currentCamera.zoom;
        y = (screenTop - currentCamera.panY) / currentCamera.zoom;
      }
      const event: TimelineEvent = {
        id,
        title: input.title,
        description: input.description,
        date: input.date,
        category: input.category,
        categoryId,
        tags: input.tags,
        x,
        y,
        width,
        height,
        mockImage: input.mockImage,
        coverAssetId: visualAsset?.id,
        createdAt: now,
        updatedAt: now,
        workspaceId,
        collectionId,
        templateVersionId,
        contentType,
        cardTint,
        typography: input.typography,
        eventType,
        personId:input.personId,
        ...(input.studioId ? { studioId: input.studioId } : {}),
        specialConfig: input.specialConfig,
        mood: input.mood,
        focusScore: input.focusScore,
        mediaMode: input.mediaMode ?? (visualAsset?.kind === "video" ? "video" : undefined),
        cardLayout: input.cardLayout,
      };
      await db.transaction("rw", [db.events, db.assets, db.assetRefs, db.contentBlocks, db.eventContentNodes, db.blobs], async () => {
        await db.events.put(event);
        if (input.description.trim()) await db.contentBlocks.put({ id: createId("blk"), eventId: id, type: "text", schemaVersion: 1, order: 0, content: { text: input.description.trim() }, createdAt: now, updatedAt: now });
        if (contentNodes.length) await db.eventContentNodes.bulkPut(contentNodes);
        await db.assets.bulkPut(assets);
        await db.assetRefs.bulkPut(refs);
        await db.blobs.bulkPut(input.files.map((file, i): BlobRecord => ({ id: assets[i].id, blob: file })));
      });
      await refreshFromDb();
      set({ selectedEventId: id });
      return event;
    },

    editEvent: async (id, input) => {
      const updatedAt = new Date().toISOString();
      if (!await db.events.update(id, { ...input, updatedAt })) throw new Error("这条记录已不存在，请重新打开。");
      await refreshFromDb();
    },

    addAssets: async (eventId, files, patch) => {
      const now = new Date().toISOString();
      const assets: AssetRecord[] = files.map((file) => {
        const kind = assetKind(file);
        return { id: createId("asset"), kind, name: file.name, type: file.type, size: file.size, category: kind === "document" ? "文档" : "未分类", tags: [], createdAt: now };
      });
      const refs: AssetReference[] = assets.map((asset) => ({ id: createId("ref"), assetId: asset.id, eventId, role: asset.kind, createdAt: now }));
      const event = await db.events.get(eventId);
      if (!event) throw new Error("这条记录已不存在，请重新打开。");
      const existingVisualRef = get().assetRefs.some((ref) => {
        if (ref.eventId !== eventId) return false;
        const referencedAsset = get().assets.find((asset) => asset.id === ref.assetId);
        return referencedAsset ? isVisualAssetKind(referencedAsset.kind) : false;
      });
      const firstNewVisual = assets.find((asset) => isVisualAssetKind(asset.kind));
      await db.transaction("rw", db.events, db.assets, db.assetRefs, db.blobs, async () => {
        await db.assets.bulkPut(assets);
        await db.assetRefs.bulkPut(refs);
        await db.blobs.bulkPut(files.map((file, i) => ({ id: assets[i].id, blob: file })));
        await db.events.update(eventId, {
          ...patch,
          coverAssetId: event.coverAssetId ?? firstNewVisual?.id,
          mediaMode: patch?.mediaMode ?? event.mediaMode ?? (firstNewVisual?.kind === "video" ? "video" : undefined),
          mockImage: existingVisualRef || firstNewVisual ? undefined : event.mockImage,
          updatedAt: now,
        });
      });
      await refreshFromDb();
    },

    importAssets: async (files) => {
      const now = new Date().toISOString();
      const assets: AssetRecord[] = files.map((file) => {
        const kind = assetKind(file);
        return { id: createId("asset"), kind, name: file.name, type: file.type || "application/octet-stream", size: file.size, category: kind === "document" ? "文档" : "未分类", tags: [], createdAt: now };
      });
      await db.transaction("rw", db.assets, db.blobs, async () => {
        await db.assets.bulkPut(assets);
        await db.blobs.bulkPut(files.map((file, index) => ({ id: assets[index].id, blob: file })));
      });
      await refreshFromDb();
    },

    attachAsset: async (eventId, assetId) => {
      const asset = get().assets.find((item) => item.id === assetId);
      const event = get().events.find((item) => item.id === eventId);
      if (!asset || !event) return;
      if (get().assetRefs.some((ref) => ref.assetId === assetId && ref.eventId === eventId)) return;
      const now = new Date().toISOString();
      await db.transaction("rw", db.events, db.assetRefs, async () => {
        await db.assetRefs.put({ id: createId("ref"), assetId, eventId, role: asset.kind, createdAt: now });
        await db.events.update(eventId, {
          coverAssetId: event.coverAssetId ?? (isVisualAssetKind(asset.kind) ? assetId : undefined),
          mediaMode: event.mediaMode ?? (!event.coverAssetId && asset.kind === "video" ? "video" : undefined),
          mockImage: isVisualAssetKind(asset.kind) && !event.coverAssetId ? undefined : event.mockImage,
          updatedAt: now,
        });
      });
      await refreshFromDb();
    },

    removePhoto: async (eventId, assetId) => {
      const refs = get().assetRefs.filter((ref) => ref.eventId === eventId && ref.assetId === assetId);
      const event = get().events.find((item) => item.id === eventId);
      if (!event || !refs.length) return;
      const remainingRefs = get().assetRefs.filter((ref) => ref.eventId === eventId && ref.assetId !== assetId);
      const nextVisual = remainingRefs.map((ref) => get().assets.find((asset) => asset.id === ref.assetId)).find((asset) => asset ? isVisualAssetKind(asset.kind) : false);
      await db.transaction("rw", db.events, db.assetRefs, async () => {
        await db.assetRefs.bulkDelete(refs.map((ref) => ref.id));
        if (event.coverAssetId === assetId) {
          await db.events.update(eventId, {
            coverAssetId: nextVisual?.id,
            mediaMode: nextVisual?.kind === "video" ? (event.mediaMode ?? "video") : undefined,
            mockImage: undefined,
            updatedAt: new Date().toISOString(),
          });
        }
      });
      await refreshFromDb();
    },

    replaceAsset: async (assetId, file) => {
      const asset = get().assets.find((item) => item.id === assetId);
      if (!asset) return;
      const updatedAt = new Date().toISOString();
      const kind = assetKind(file);
      const affectedEventIds = [...new Set(get().assetRefs.filter((ref) => ref.assetId === assetId).map((ref) => ref.eventId))];
      await db.transaction("rw", db.events, db.assets, db.assetRefs, db.blobs, async () => {
        await db.assets.update(assetId, { kind, name: file.name, type: file.type || "application/octet-stream", size: file.size, updatedAt });
        await db.blobs.put({ id: assetId, blob: file });
        if (!isVisualAssetKind(kind)) {
          for (const eventId of affectedEventIds) {
            const event = get().events.find((item) => item.id === eventId);
            if (event?.coverAssetId !== assetId) continue;
            const nextCover = get().assetRefs.filter((ref) => ref.eventId === eventId && ref.assetId !== assetId).map((ref) => get().assets.find((item) => item.id === ref.assetId)).find((item) => item ? isVisualAssetKind(item.kind) : false);
            await db.events.update(eventId, {
              coverAssetId: nextCover?.id,
              mediaMode: nextCover?.kind === "video" ? (event.mediaMode ?? "video") : undefined,
              mockImage: undefined,
              updatedAt,
            });
          }
        } else if (kind === "video") {
          for (const eventId of affectedEventIds) {
            const event = get().events.find((item) => item.id === eventId);
            if (event?.coverAssetId === assetId && !event.mediaMode) await db.events.update(eventId, { mediaMode: "video", updatedAt });
          }
        }
      });
      await refreshFromDb();
    },

    downloadAsset: async (assetId) => {
      const asset = get().assets.find((item) => item.id === assetId);
      const blobRecord = await db.blobs.get(assetId);
      if (!asset || !blobRecord) return;
      const url = URL.createObjectURL(blobRecord.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = asset.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    deleteAsset: async (assetId) => {
      if (get().assetRefs.some((ref) => ref.assetId === assetId)) return false;
      let deleted = false;
      await db.transaction("rw", [db.assets, db.blobs, db.settings, db.presentations, db.exploreThemes, db.exploreMemberships], async () => {
        if (findSettingsAssetUsage(await db.settings.toArray(), await db.presentations.toArray()).has(assetId)) return;
        if (findExploreAssetUsage(await db.exploreThemes.toArray(), await db.exploreMemberships.where("targetId").equals(assetId).toArray()).has(assetId)) return;
        await db.assets.delete(assetId);
        await db.blobs.delete(assetId);
        deleted = true;
      });
      if (!deleted) return false;
      await refreshFromDb();
      return true;
    },

    updateAssetMetadata: async (assetId, patch) => {
      await db.assets.update(assetId, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    setCover: async (eventId, assetId) => {
      const asset = get().assets.find((item) => item.id === assetId);
      if (!asset || !isVisualAssetKind(asset.kind)) return;
      const now = new Date().toISOString();
      await db.transaction("rw", db.events, db.assetRefs, async () => {
        if (!get().assetRefs.some((ref) => ref.eventId === eventId && ref.assetId === assetId)) {
          await db.assetRefs.put({ id: createId("ref"), assetId, eventId, role: asset.kind, createdAt: now });
        }
        const event = get().events.find((item) => item.id === eventId);
        await db.events.update(eventId, {
          coverAssetId: assetId,
          mediaMode: asset.kind === "video" ? (event?.mediaMode ?? "video") : undefined,
          mockImage: undefined,
          updatedAt: now,
        });
      });
      await refreshFromDb();
    },

    deleteEvent: async (id) => {
      const eventRefs = get().assetRefs.filter((ref) => ref.eventId === id);
      const assetIds = [...new Set(eventRefs.map((ref) => ref.assetId))];
      const remainingAssetIds = new Set(get().assetRefs.filter((ref) => ref.eventId !== id).map((ref) => ref.assetId));
      const orphanIds = assetIds.filter((assetId) => !remainingAssetIds.has(assetId));
      const relationIds = get().contentRelations.filter((relation) => relation.sourceEventId === id || (relation.targetType === "event" && relation.targetId === id)).map((relation) => relation.id);
      const blockIds = get().contentBlocks.filter((block) => block.eventId === id).map((block) => block.id);
      const contentNodeIds = get().eventContentNodes.filter((node) => node.eventId === id).map((node) => node.id);
      const intervalIds = get().activityIntervals.filter((interval) => interval.eventId === id).map((interval) => interval.id);
      await db.transaction("rw", [db.events, db.assets, db.assetRefs, db.contentRelations, db.contentBlocks, db.eventContentNodes, db.activityIntervals, db.blobs, db.settings, db.presentations, db.exploreThemes, db.exploreMemberships], async () => {
        const referencedBySettings = findSettingsAssetUsage(await db.settings.toArray(), await db.presentations.toArray());
        const referencedByExplore = findExploreAssetUsage(await db.exploreThemes.toArray(), await db.exploreMemberships.toArray());
        const removableOrphans = orphanIds.filter((assetId) => !referencedBySettings.has(assetId) && !referencedByExplore.has(assetId));
        await db.events.delete(id);
        await db.assetRefs.bulkDelete(eventRefs.map((ref) => ref.id));
        await db.contentRelations.bulkDelete(relationIds);
        await db.contentBlocks.bulkDelete(blockIds);
        await db.eventContentNodes.bulkDelete(contentNodeIds);
        await db.activityIntervals.bulkDelete(intervalIds);
        await db.assets.bulkDelete(removableOrphans);
        await db.blobs.bulkDelete(removableOrphans);
      });
      await refreshFromDb();
      set((state) => ({ selectedEventId: state.selectedEventId === id ? (state.events[0]?.id ?? null) : state.selectedEventId }));
    },

    duplicateEvent: async (id) => {
      const source = get().events.find((item) => item.id === id);
      if (!source) return null;
      const now = new Date().toISOString();
      const copyId = createId("evt");
      const sourceRefs = get().assetRefs.filter((ref) => ref.eventId === id);
      const sourceNodes = get().eventContentNodes.filter((node) => node.eventId === id);
      const nodeMap = new Map(sourceNodes.map((node) => [node.id, createId("node")]));
      const copiedNodes: EventContentNode[] = sourceNodes.map((node) => ({
        ...node,
        id: nodeMap.get(node.id)!,
        eventId: copyId,
        parentId: node.parentId ? nodeMap.get(node.parentId) ?? null : null,
        fields: node.fields.map((field) => ({ ...field })),
        config: { ...node.config },
        values: { ...node.values },
        selections: node.selections.map((selection) => ({ ...selection, id: createId("selection"), overrides: { ...selection.overrides } })),
        createdAt: now,
        updatedAt: now,
      }));
      const copiedRefs = sourceRefs.map((ref) => ({
        ...ref,
        id: createId("ref"),
        eventId: copyId,
        targetId: ref.targetType === "contentNode" && ref.targetId ? nodeMap.get(ref.targetId) : ref.targetId,
        createdAt: now,
      }));
      const copiedBlocks = get().contentBlocks.filter((block) => block.eventId === id).map((block) => ({ ...block, id: createId("blk"), eventId: copyId, createdAt: now, updatedAt: now }));
      const copiedIntervals = get().activityIntervals.filter((interval) => interval.eventId === id).map((interval) => ({ ...interval, id: createId("interval"), eventId: copyId, createdAt: now, updatedAt: now }));
      const copy = buildDuplicateEvent(source, copyId, now);
      await db.transaction("rw", db.events, db.assetRefs, db.contentBlocks, db.eventContentNodes, db.activityIntervals, async () => {
        await db.events.put(copy);
        await db.assetRefs.bulkPut(copiedRefs);
        await db.contentBlocks.bulkPut(copiedBlocks);
        if (copiedNodes.length) await db.eventContentNodes.bulkPut(copiedNodes);
        if (copiedIntervals.length) await db.activityIntervals.bulkPut(copiedIntervals);
      });
      await refreshFromDb();
      set({ selectedEventId: copyId });
      return copy;
    },

    updateEventRect: (id, patch) => {
      set((state) => ({ events: state.events.map((event) => event.id === id ? { ...event, ...patch } : event) }));
    },

    persistEventRect: async (id) => {
      const event = get().events.find((item) => item.id === id);
      if (!event) return;
      await db.events.update(id, { x: event.x, y: event.y, width: event.width, height: event.height, updatedAt: new Date().toISOString() });
    },

    reprojectEventRects: (from, to) => {
      if (from.zoom === to.zoom && from.panX === to.panX && from.panY === to.panY) return;
      set((state) => ({
        events: state.events.map((event) => {
          const dateX = dateToAxisX(event.date);
          return {
            ...event,
            x: dateX + (event.x - dateX) * from.zoom / to.zoom,
            y: AXIS.y + (event.y - AXIS.y) * from.zoom / to.zoom,
          };
        }),
      }));
    },

    persistEventRects: async () => {
      // View changes must never overwrite event text, dates or deleted records.
      await db.events.bulkUpdate(get().events.map(({ id, x, y }) => ({ key: id, changes: { x, y } })));
    },

    updateEventFields: (id, patch) => {
      set((state) => ({ events: state.events.map((event) => {
        if (event.id !== id) return event;
        const next = { ...event, ...patch };
        if (patch.date && event.eventType === "holiday" && event.specialConfig?.endDate) {
          const duration = Math.max(0, Math.round((Date.parse(`${event.specialConfig.endDate}T00:00:00Z`) - Date.parse(`${event.date}T00:00:00Z`)) / 86_400_000));
          next.specialConfig = { ...event.specialConfig, endDate: addCalendarDays(patch.date, duration) };
        }
        return next;
      }) }));
    },

    persistEventFields: async (id) => {
      const event = get().events.find((item) => item.id === id);
      if (!event) return;
      const updatedAt = new Date().toISOString();
      await db.events.update(id, { title: event.title, description: event.description, date: event.date, category: event.category, categoryId: event.categoryId, tags: event.tags, contentType: event.contentType, eventType: event.eventType, specialConfig: event.specialConfig, typography: event.typography, mood: event.mood, mediaMode: event.mediaMode, focusScore: event.focusScore, updatedAt });
      set((state) => ({ events: state.events.map((item) => item.id === id ? { ...item, updatedAt } : item) }));
    },

    setCamera: (camera) => set({ camera }),

    persistCamera: async () => {
      await db.settings.put({ key: "timelineCameraV3", value: get().camera });
    },

    setAxisThickness: async (axisThickness) => {
      const bounded = Math.max(1, Math.min(24, Math.round(axisThickness)));
      set({ axisThickness: bounded });
      await db.settings.put({ key: "axisThickness", value: bounded });
    },

    selectPresentation: async (id) => {
      if (!get().presentations.some((item) => item.id === id)) return;
      set({ activePresentationId: id });
      await db.settings.put({ key: "activePresentationId", value: id });
    },

    updatePresentation: async (patch, id = get().activePresentationId) => {
      const target = get().presentations.find((item) => item.id === id);
      if (!target) return;
      await db.presentations.update(id, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    savePresentation: async (name, sourceOverride) => {
      const source = sourceOverride ?? get().presentations.find((item) => item.id === get().activePresentationId) ?? get().presentations[0];
      const now = new Date().toISOString();
      const created: PresentationRecord = {
        ...source,
        id: createId("preset"),
        name: name.trim(),
        builtIn: false,
        createdAt: now,
        updatedAt: now,
        collectionId: get().activeCollectionId,
        timelineViewId: get().activeTimelineViewId,
        display: source.display ? JSON.parse(JSON.stringify(source.display)) : undefined,
      };
      await db.presentations.put(created);
      await db.settings.put({ key: "activePresentationId", value: created.id });
      await refreshFromDb();
      set({ activePresentationId: created.id });
      return created;
    },

    deletePresentation: async (id) => {
      const target = get().presentations.find((item) => item.id === id);
      if (!target || target.builtIn) return;
      await db.presentations.delete(id);
      const defaults = { ...get().presentationDefaults };
      let defaultsChanged = false;
      for (const key of Object.keys(defaults)) {
        if (defaults[key] === id) { delete defaults[key]; defaultsChanged = true; }
      }
      if (defaultsChanged) {
        set({ presentationDefaults: defaults });
        await db.settings.put({ key: "timelinePresentationDefaults.v1", value: defaults });
      }
      if (get().activePresentationId === id) {
        set({ activePresentationId: "preset_rainbow" });
        await db.settings.put({ key: "activePresentationId", value: "preset_rainbow" });
      }
      await refreshFromDb();
    },

    setDefaultPresentation: async (id) => {
      if (!get().presentations.some((item) => item.id === id)) return;
      const presentationDefaults = { ...get().presentationDefaults, [get().activeCollectionId]: id };
      set({ presentationDefaults });
      await db.settings.put({ key: "timelinePresentationDefaults.v1", value: presentationDefaults });
    },

    setActiveWorkspace: async (id) => {
      const workspace = get().workspaces.find((item) => item.id === id);
      if (!workspace) return;
      const collection = get().collections.find((item) => item.workspaceId === id);
      if (!collection) return;
      set({ activeWorkspaceId: id, activeCollectionId: collection.id, selectedEventId: get().events.find((event) => event.collectionId === collection.id)?.id ?? null });
      await db.settings.bulkPut([{ key: "activeWorkspaceId", value: id }, { key: "activeCollectionId", value: collection.id }]);
    },

    setActiveCollection: async (id) => {
      const collection = get().collections.find((item) => item.id === id);
      if (!collection) return;
      set({ activeCollectionId: id, activeWorkspaceId: collection.workspaceId, selectedEventId: get().events.find((event) => event.collectionId === id)?.id ?? null });
      await db.settings.bulkPut([{ key: "activeWorkspaceId", value: collection.workspaceId }, { key: "activeCollectionId", value: id }]);
    },

    createWorkspace: async (name, description, color) => {
      const now = new Date().toISOString();
      const workspace: WorkspaceRecord = { id: createId("ws"), name: name.trim(), description: description.trim(), color, createdAt: now, updatedAt: now };
      const collection: CollectionRecord = { id: createId("col"), workspaceId: workspace.id, name: "时间线", type: "timeline", createdAt: now, updatedAt: now };
      await db.transaction("rw", db.workspaces, db.collections, async () => { await db.workspaces.put(workspace); await db.collections.put(collection); });
      await db.settings.bulkPut([{ key: "activeWorkspaceId", value: workspace.id }, { key: "activeCollectionId", value: collection.id }]);
      await refreshFromDb();
      set({ activeWorkspaceId: workspace.id, activeCollectionId: collection.id, selectedEventId: null });
      return workspace;
    },

    updateWorkspace: async (id, patch) => {
      await db.workspaces.update(id, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteWorkspace: async (id) => {
      if (get().workspaces.length <= 1) return false;
      const eventIds = get().events.filter((event) => event.workspaceId === id).map((event) => event.id);
      for (const eventId of eventIds) await get().deleteEvent(eventId);
      const collectionIds = get().collections.filter((item) => item.workspaceId === id).map((item) => item.id);
      const relationIds = get().contentRelations.filter((relation) => relation.targetType === "collection" && collectionIds.includes(relation.targetId)).map((relation) => relation.id);
      await db.transaction("rw", db.workspaces, db.collections, db.contentRelations, db.settings, async () => {
        await db.collections.bulkDelete(collectionIds);
        await db.contentRelations.bulkDelete(relationIds);
        await db.settings.bulkDelete(collectionIds.flatMap(collectionSettingKeys));
        await db.workspaces.delete(id);
      });
      const next = get().workspaces.find((item) => item.id !== id)!;
      const nextCollection = get().collections.find((item) => item.workspaceId === next.id)!;
      await db.settings.bulkPut([{ key: "activeWorkspaceId", value: next.id }, { key: "activeCollectionId", value: nextCollection.id }]);
      await refreshFromDb();
      set({ activeWorkspaceId: next.id, activeCollectionId: nextCollection.id, selectedEventId: get().events.find((event) => event.collectionId === nextCollection.id)?.id ?? null });
      return true;
    },

    createCollection: async (workspaceId, name, type) => {
      const now = new Date().toISOString();
      const collection: CollectionRecord = { id: createId("col"), workspaceId, name: name.trim(), type, createdAt: now, updatedAt: now };
      await db.collections.put(collection);
      await refreshFromDb();
      set({ activeWorkspaceId: workspaceId, activeCollectionId: collection.id, selectedEventId: null });
      await db.settings.bulkPut([{ key: "activeWorkspaceId", value: workspaceId }, { key: "activeCollectionId", value: collection.id }]);
      return collection;
    },

    updateCollection: async (id, patch) => {
      await db.collections.update(id, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteCollection: async (id) => {
      const target = get().collections.find((item) => item.id === id);
      if (!target || get().collections.filter((item) => item.workspaceId === target.workspaceId).length <= 1) return false;
      const eventIds = get().events.filter((event) => event.collectionId === id).map((event) => event.id);
      for (const eventId of eventIds) await get().deleteEvent(eventId);
      const relationIds = get().contentRelations.filter((relation) => relation.targetType === "collection" && relation.targetId === id).map((relation) => relation.id);
      await db.transaction("rw", db.collections, db.contentRelations, db.settings, async () => {
        await db.collections.delete(id);
        await db.contentRelations.bulkDelete(relationIds);
        await db.settings.bulkDelete(collectionSettingKeys(id));
      });
      const next = get().collections.find((item) => item.workspaceId === target.workspaceId && item.id !== id)!;
      await db.settings.put({ key: "activeCollectionId", value: next.id });
      await refreshFromDb();
      set({ activeCollectionId: next.id, selectedEventId: get().events.find((event) => event.collectionId === next.id)?.id ?? null });
      return true;
    },

    recordVisit: async (type, id) => {
      const key = `${type}:${id}`;
      const next: RecentVisit[] = [{ key, type, id, visitedAt: new Date().toISOString() }, ...get().recentVisits.filter((item) => item.key !== key)].slice(0, 12);
      set({ recentVisits: next });
      await db.settings.put({ key: "recentVisits", value: next });
    },

    setFavorites: (keys, enabled) => changeFavorites(keys, enabled),
    toggleFavorite: (type, id) => changeFavorites([type + ":" + id]),

    addRelation: async (sourceEventId, targetType, targetId, relationType, note) => {
      if (targetType === "event" && sourceEventId === targetId) return;
      const exists = get().contentRelations.some((item) => item.sourceEventId === sourceEventId && item.targetType === targetType && item.targetId === targetId && item.relationType === relationType);
      if (exists) return;
      const now = new Date().toISOString();
      const relation: ContentRelation = { id: createId("rel"), sourceEventId, targetType, targetId, relationType, note: note.trim(), createdAt: now, updatedAt: now };
      await db.contentRelations.put(relation);
      await refreshFromDb();
    },

    deleteRelation: async (id) => {
      await db.contentRelations.delete(id);
      await refreshFromDb();
    },

    createCategory: async (name, color) => {
      const max = get().eventCategories.reduce((value, item) => Math.max(value, item.sortOrder), -1);
      const now = new Date().toISOString();
      await db.eventCategories.put({ id: createId("cat"), name: name.trim(), color, sortOrder: max + 1, builtIn: false, createdAt: now, updatedAt: now });
      await refreshFromDb();
    },

    updateCategory: async (id, patch) => {
      const previous = get().eventCategories.find((item) => item.id === id);
      if (!previous) return;
      await db.transaction("rw", db.eventCategories, db.events, async () => {
        await db.eventCategories.update(id, { ...patch, updatedAt: new Date().toISOString() });
        if (patch.name !== previous.name) {
          const affected = get().events.filter((event) => event.categoryId === id);
          if (affected.length) await db.events.bulkPut(affected.map((event) => ({ ...event, category: patch.name })));
        }
      });
      await refreshFromDb();
    },

    deleteCategory: async (id) => {
      const target = get().eventCategories.find((item) => item.id === id);
      if (!target || target.id === DEFAULT_CATEGORY_ID || target.name === "未分类") return false;
      const affected = get().events.filter((event) => event.categoryId === id);
      await db.transaction("rw", db.eventCategories, db.events, async () => {
        if (affected.length) await db.events.bulkPut(affected.map((event) => ({ ...event, categoryId: DEFAULT_CATEGORY_ID, category: "未分类" })));
        await db.eventCategories.delete(id);
      });
      await refreshFromDb();
      return true;
    },

    moveCategory: async (id, direction) => {
      const ordered = [...get().eventCategories].sort((a, b) => a.sortOrder - b.sortOrder);
      const index = ordered.findIndex((item) => item.id === id);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= ordered.length) return;
      [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
      await db.eventCategories.bulkPut(ordered.map((item, order) => ({ ...item, sortOrder: order })));
      await refreshFromDb();
    },

    addBlock: async (eventId, type) => {
      const order = get().contentBlocks.filter((block) => block.eventId === eventId).length;
      const defaults: Record<ContentBlockType, Record<string, unknown>> = {
        text: { text: "" }, location: { name: "", address: "" }, people: { names: "" }, checklist: { items: [] }, expense: { amount: 0, currency: "CNY", note: "" }, rating: { score: 5, note: "" }, link: { title: "", url: "" },
      };
      const now = new Date().toISOString();
      await db.contentBlocks.put({ id: createId("blk"), eventId, type, schemaVersion: 1, order, content: defaults[type], createdAt: now, updatedAt: now });
      await refreshFromDb();
    },

    updateBlock: async (id, content) => {
      await db.contentBlocks.update(id, { content, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteBlock: async (id) => {
      await db.contentBlocks.delete(id);
      await refreshFromDb();
    },

    moveBlock: async (id, direction) => {
      const target = get().contentBlocks.find((block) => block.id === id);
      if (!target) return;
      const ordered = get().contentBlocks.filter((block) => block.eventId === target.eventId).sort((a, b) => a.order - b.order);
      const index = ordered.findIndex((block) => block.id === id);
      const swap = index + direction;
      if (swap < 0 || swap >= ordered.length) return;
      [ordered[index], ordered[swap]] = [ordered[swap], ordered[index]];
      await db.contentBlocks.bulkPut(ordered.map((block, order) => ({ ...block, order })));
      await refreshFromDb();
    },

    createTemplate: async (name, description, categoryId) => {
      const now = new Date().toISOString();
      const id = createId("tpl");
      const versionId = createId("tplv");
      const template: EventTemplateRecord = {
        id,
        name: name.trim(),
        description: description.trim(),
        categoryId: categoryId || undefined,
        status: "active",
        draftVersionId: versionId,
        createdAt: now,
        updatedAt: now,
      };
      const version: TemplateVersionRecord = { id: versionId, templateId: id, version: 1, state: "draft", createdAt: now, updatedAt: now };
      const root: TemplateNodeRecord = {
        id: createId("tn"),
        templateVersionId: versionId,
        parentId: null,
        title: "新模块",
        kind: "section",
        order: 0,
        config: {},
        fields: [],
        values: {},
        createdAt: now,
        updatedAt: now,
      };
      await db.transaction("rw", db.eventTemplates, db.templateVersions, db.templateNodes, async () => {
        await db.eventTemplates.put(template);
        await db.templateVersions.put(version);
        await db.templateNodes.put(root);
      });
      await refreshFromDb();
      return template;
    },

    updateTemplate: async (id, patch) => {
      await db.eventTemplates.update(id, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    archiveTemplate: async (id) => {
      await db.eventTemplates.update(id, { status: "archived", updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    saveEventStructure: async (eventId,name)=>{
      const source=get().events.find(e=>e.id===eventId);
      const rows=get().eventContentNodes.filter(n=>n.eventId===eventId);
      if(!source||!rows.length||!name.trim())throw new Error("需要模板名称和至少一个内容模块");
      const now=new Date().toISOString();
      const id=createId("tpl"),versionId=createId("tplv");
      const ids=new Map(rows.map(n=>[n.id,createId("tn")]));
      const nodes:TemplateNodeRecord[]=rows.map(n=>({
        id:ids.get(n.id)!,templateVersionId:versionId,parentId:n.parentId?ids.get(n.parentId)??null:null,
        title:n.title,kind:n.kind,order:n.order,config:{...n.config},
        fields:n.fields.map(f=>({...f,id:createId("field")})),values:{},createdAt:now,updatedAt:now
      }));
      await db.transaction("rw",db.eventTemplates,db.templateVersions,db.templateNodes,async()=>{
        await db.eventTemplates.add({id,name:name.trim().slice(0,50),categoryId:source.categoryId,description:"",status:"active",draftVersionId:versionId,createdAt:now,updatedAt:now});
        await db.templateVersions.add({id:versionId,templateId:id,version:1,state:"draft",createdAt:now,updatedAt:now});
        await db.templateNodes.bulkAdd(nodes);
      });
      await refreshFromDb();
      return id;
    },
    cloneTemplate: async (id) => {
      const source = get().eventTemplates.find((template) => template.id === id);
      if (!source) return null;
      const sourceVersionId = source.publishedVersionId ?? source.draftVersionId;
      const now = new Date().toISOString();
      const templateId = createId("tpl");
      const versionId = createId("tplv");
      const created: EventTemplateRecord = {
        ...source,
        id: templateId,
        name: `${source.name.slice(0, 44)} · 副本`,
        draftVersionId: versionId,
        publishedVersionId: undefined,
        builtIn: false,
        createdAt: now,
        updatedAt: now,
      };
      const version: TemplateVersionRecord = { id: versionId, templateId, version: 1, state: "draft", createdAt: now, updatedAt: now };
      const sourceNodes = get().templateNodes.filter((node) => node.templateVersionId === sourceVersionId);
      const nodeMap = new Map(sourceNodes.map((node) => [node.id, createId("tn")]));
      const nodes: TemplateNodeRecord[] = sourceNodes.map((node) => ({
        ...node,
        id: nodeMap.get(node.id)!,
        templateVersionId: versionId,
        parentId: node.parentId ? nodeMap.get(node.parentId) ?? null : null,
        fields: node.fields.map((field) => ({ ...field, id: createId("field") })),
        config: { ...node.config },
        values: { ...node.values },
        createdAt: now,
        updatedAt: now,
      }));
      await db.transaction("rw", db.eventTemplates, db.templateVersions, db.templateNodes, async () => {
        await db.eventTemplates.put(created);
        await db.templateVersions.put(version);
        if (nodes.length) await db.templateNodes.bulkPut(nodes);
      });
      await refreshFromDb();
      return created;
    },

    createTemplateDraft: async (templateId) => {
      const template = get().eventTemplates.find((item) => item.id === templateId);
      if (!template) return null;
      const currentDraft = get().templateVersions.find((version) => version.id === template.draftVersionId);
      if (currentDraft?.state === "draft") return currentDraft;
      const sourceVersionId = template.publishedVersionId ?? template.draftVersionId;
      const versions = get().templateVersions.filter((version) => version.templateId === templateId);
      const now = new Date().toISOString();
      const version: TemplateVersionRecord = {
        id: createId("tplv"),
        templateId,
        version: Math.max(0, ...versions.map((item) => item.version)) + 1,
        state: "draft",
        createdAt: now,
        updatedAt: now,
      };
      const sourceNodes = get().templateNodes.filter((node) => node.templateVersionId === sourceVersionId);
      const nodeMap = new Map(sourceNodes.map((node) => [node.id, createId("tn")]));
      const nodes: TemplateNodeRecord[] = sourceNodes.map((node) => ({
        ...node,
        id: nodeMap.get(node.id)!,
        templateVersionId: version.id,
        parentId: node.parentId ? nodeMap.get(node.parentId) ?? null : null,
        fields: node.fields.map((field) => ({ ...field })),
        config: { ...node.config },
        values: { ...node.values },
        createdAt: now,
        updatedAt: now,
      }));
      await db.transaction("rw", db.eventTemplates, db.templateVersions, db.templateNodes, async () => {
        await db.templateVersions.put(version);
        if (nodes.length) await db.templateNodes.bulkPut(nodes);
        await db.eventTemplates.update(templateId, { draftVersionId: version.id, updatedAt: now });
      });
      await refreshFromDb();
      return version;
    },

    publishTemplate: async (templateId) => {
      const template = get().eventTemplates.find((item) => item.id === templateId);
      const draft = get().templateVersions.find((version) => version.id === template?.draftVersionId);
      if (!template || !draft || draft.state !== "draft") return false;
      if (!get().templateNodes.some((node) => node.templateVersionId === draft.id)) return false;
      const now = new Date().toISOString();
      await db.transaction("rw", db.eventTemplates, db.templateVersions, async () => {
        if (template.publishedVersionId) await db.templateVersions.update(template.publishedVersionId, { state: "superseded", updatedAt: now });
        await db.templateVersions.update(draft.id, { state: "published", publishedAt: now, updatedAt: now });
        await db.eventTemplates.update(templateId, { publishedVersionId: draft.id, updatedAt: now });
      });
      await refreshFromDb();
      return true;
    },

    addTemplateNode: async (templateId, parentId, kind, title) => {
      const template = get().eventTemplates.find((item) => item.id === templateId);
      const version = get().templateVersions.find((item) => item.id === template?.draftVersionId);
      if (!template || !version || version.state !== "draft") return null;
      if (parentId && !get().templateNodes.some((node) => node.id === parentId && node.templateVersionId === version.id)) return null;
      const now = new Date().toISOString();
      const order = get().templateNodes.filter((node) => node.templateVersionId === version.id && node.parentId === parentId).length;
      const node: TemplateNodeRecord = {
        id: createId("tn"),
        templateVersionId: version.id,
        parentId,
        title: title?.trim() || nodeKindLabels[kind],
        kind,
        order,
        config: {},
        fields: [],
        values: {},
        createdAt: now,
        updatedAt: now,
      };
      await db.templateNodes.put(node);
      await refreshFromDb();
      return node;
    },

    updateTemplateNode: async (id, patch) => {
      const node = get().templateNodes.find((item) => item.id === id);
      const version = get().templateVersions.find((item) => item.id === node?.templateVersionId);
      if (!node || version?.state !== "draft") return;
      await db.templateNodes.update(id, { ...patch, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteTemplateNode: async (id) => {
      const node = get().templateNodes.find((item) => item.id === id);
      const version = get().templateVersions.find((item) => item.id === node?.templateVersionId);
      if (!node || version?.state !== "draft") return;
      const versionNodes = get().templateNodes.filter((item) => item.templateVersionId === node.templateVersionId);
      const ids = descendantIds(versionNodes, id);
      await db.templateNodes.bulkDelete([...ids]);
      await refreshFromDb();
    },

    moveTemplateNode: async (id, direction) => {
      const node = get().templateNodes.find((item) => item.id === id);
      if (!node) return;
      const version = get().templateVersions.find((item) => item.id === node.templateVersionId);
      if (version?.state !== "draft") return;
      const siblings = get().templateNodes.filter((item) => item.templateVersionId === node.templateVersionId && item.parentId === node.parentId).sort((a, b) => a.order - b.order);
      const index = siblings.findIndex((item) => item.id === id);
      const swap = index + direction;
      if (index < 0 || swap < 0 || swap >= siblings.length) return;
      [siblings[index], siblings[swap]] = [siblings[swap], siblings[index]];
      await db.templateNodes.bulkPut(siblings.map((item, order) => ({ ...item, order })));
      await refreshFromDb();
    },

    reorderTemplateNode: async (id, targetId, position = "after") => {
      if (id === targetId) return;
      const node = get().templateNodes.find((item) => item.id === id);
      const target = get().templateNodes.find((item) => item.id === targetId);
      if (!node || !target || node.templateVersionId !== target.templateVersionId || node.parentId !== target.parentId) return;
      const version = get().templateVersions.find((item) => item.id === node.templateVersionId);
      if (version?.state !== "draft") return;
      const siblings = get().templateNodes.filter((item) => item.templateVersionId === node.templateVersionId && item.parentId === node.parentId).sort((a, b) => a.order - b.order).filter((item) => item.id !== id);
      const targetIndex = siblings.findIndex((item) => item.id === targetId);
      siblings.splice(targetIndex + (position === "after" ? 1 : 0), 0, node);
      await db.templateNodes.bulkPut(siblings.map((item, order) => ({ ...item, order })));
      await refreshFromDb();
    },

    addTemplateField: async (nodeId, label, type) => {
      const node = get().templateNodes.find((item) => item.id === nodeId);
      if (!node || !label.trim()) return;
      const version = get().templateVersions.find((item) => item.id === node.templateVersionId);
      if (version?.state !== "draft") return;
      await db.templateNodes.update(nodeId, { fields: [...node.fields, makeField(label, type)], updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteTemplateField: async (nodeId, fieldId) => {
      const node = get().templateNodes.find((item) => item.id === nodeId);
      if (!node) return;
      const values = { ...node.values };
      delete values[fieldId];
      await db.templateNodes.update(nodeId, { fields: node.fields.filter((field) => field.id !== fieldId), values, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    createLibraryItem: async (parentId, kind, name) => {
      const now = new Date().toISOString();
      const siblings = get().contentLibraryItems.filter((item) => item.parentId === parentId);
      const item: ContentLibraryItemRecord = {
        id: createId("lib"),
        parentId,
        kind,
        name: name.trim() || (kind === "group" ? "新建分组" : "新选项"),
        description: "",
        fields: [],
        values: {},
        sortOrder: Math.max(-1, ...siblings.map((sibling) => sibling.sortOrder)) + 1,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.contentLibraryItems.put(item);
      await refreshFromDb();
      return item;
    },

    updateLibraryItem: async (id, patch) => {
      const previous = get().contentLibraryItems.find((item) => item.id === id);
      const now = new Date().toISOString();
      const affectedNodes = patch.name && previous && patch.name !== previous.name
        ? get().eventContentNodes.filter((node) => node.selections.some((selection) => selection.libraryItemId === id)).map((node) => ({
          ...node,
          selections: node.selections.map((selection) => selection.libraryItemId === id ? { ...selection, label: patch.name! } : selection),
          updatedAt: now,
        }))
        : [];
      await db.transaction("rw", db.contentLibraryItems, db.eventContentNodes, async () => {
        await db.contentLibraryItems.update(id, { ...patch, updatedAt: now });
        if (affectedNodes.length) await db.eventContentNodes.bulkPut(affectedNodes);
      });
      await refreshFromDb();
    },

    deleteLibraryItem: async (id) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === id);
      if (!item) return false;
      const children = get().contentLibraryItems.filter((entry) => entry.parentId === id);
      const referenced = get().eventContentNodes.some((node) => node.selections.some((selection) => selection.libraryItemId === id));
      if (referenced || children.length) {
        const ids = descendantIds(get().contentLibraryItems, id);
        const affected = get().contentLibraryItems.filter((entry) => ids.has(entry.id));
        await db.contentLibraryItems.bulkPut(affected.map((entry) => ({ ...entry, archived: true, updatedAt: new Date().toISOString() })));
        await refreshFromDb();
        return false;
      }
      const refs = get().assetRefs.filter((ref) => ref.targetType === "libraryItem" && ref.targetId === id);
      await db.transaction("rw", db.contentLibraryItems, db.assetRefs, async () => {
        await db.assetRefs.bulkDelete(refs.map((ref) => ref.id));
        await db.contentLibraryItems.delete(id);
      });
      await refreshFromDb();
      return true;
    },

    moveLibraryItem: async (id, direction) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === id);
      if (!item) return;
      const siblings = get().contentLibraryItems.filter((entry) => entry.parentId === item.parentId).sort((a, b) => a.sortOrder - b.sortOrder);
      const index = siblings.findIndex((entry) => entry.id === id);
      const swap = index + direction;
      if (index < 0 || swap < 0 || swap >= siblings.length) return;
      [siblings[index], siblings[swap]] = [siblings[swap], siblings[index]];
      await db.contentLibraryItems.bulkPut(siblings.map((entry, order) => ({ ...entry, sortOrder: order })));
      await refreshFromDb();
    },

    addLibraryField: async (itemId, label, type) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === itemId);
      if (!item || !label.trim()) return;
      await db.contentLibraryItems.update(itemId, { fields: [...item.fields, makeField(label, type)], updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteLibraryField: async (itemId, fieldId) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === itemId);
      if (!item) return;
      const values = { ...item.values };
      delete values[fieldId];
      await db.contentLibraryItems.update(itemId, { fields: item.fields.filter((field) => field.id !== fieldId), values, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    setLibraryValue: async (itemId, fieldId, value) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === itemId);
      if (!item) return;
      await db.contentLibraryItems.update(itemId, { values: { ...item.values, [fieldId]: value }, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    addEventNode: async (eventId, parentId, kind, title) => {
      const event = get().events.find((item) => item.id === eventId);
      if (!event) return null;
      if (parentId && !get().eventContentNodes.some((node) => node.id === parentId && node.eventId === eventId)) return null;
      const now = new Date().toISOString();
      const order = get().eventContentNodes.filter((node) => node.eventId === eventId && node.parentId === parentId).length;
      const node: EventContentNode = {
        id: createId("node"),
        eventId,
        parentId,
        title: title?.trim() || nodeKindLabels[kind],
        kind,
        order,
        origin: "custom",
        config: {},
        fields: [],
        values: initialNodeValues(kind),
        selections: [],
        createdAt: now,
        updatedAt: now,
      };
      await db.transaction("rw", db.eventContentNodes, db.events, async () => {
        await db.eventContentNodes.put(node);
        await db.events.update(eventId, { updatedAt: now });
      });
      await refreshFromDb();
      return node;
    },

    updateEventNode: async (id, patch) => {
      const node = get().eventContentNodes.find((item) => item.id === id);
      if (!node) return;
      const now = new Date().toISOString();
      await db.transaction("rw", db.eventContentNodes, db.events, async () => {
        await db.eventContentNodes.update(id, { ...patch, updatedAt: now });
        await db.events.update(node.eventId, { updatedAt: now });
      });
      await refreshFromDb();
    },

    setEventNodeValue: async (id, key, value) => {
      const node = get().eventContentNodes.find((item) => item.id === id);
      if (!node) return;
      const now = new Date().toISOString();
      await db.transaction("rw", db.eventContentNodes, db.events, async () => {
        await db.eventContentNodes.update(id, { values: { ...node.values, [key]: value }, updatedAt: now });
        await db.events.update(node.eventId, { updatedAt: now });
      });
      await refreshFromDb();
    },

    deleteEventNode: async (id) => {
      const node = get().eventContentNodes.find((item) => item.id === id);
      if (!node) return;
      const ids = descendantIds(get().eventContentNodes.filter((item) => item.eventId === node.eventId), id);
      const refs = get().assetRefs.filter((ref) => ref.targetType === "contentNode" && ref.targetId && ids.has(ref.targetId));
      await db.transaction("rw", db.eventContentNodes, db.assetRefs, db.events, async () => {
        await db.eventContentNodes.bulkDelete([...ids]);
        await db.assetRefs.bulkDelete(refs.map((ref) => ref.id));
        await db.events.update(node.eventId, { updatedAt: new Date().toISOString() });
      });
      await refreshFromDb();
    },

    moveEventNode: async (id, direction) => {
      const node = get().eventContentNodes.find((item) => item.id === id);
      if (!node) return;
      const siblings = get().eventContentNodes.filter((item) => item.eventId === node.eventId && item.parentId === node.parentId).sort((a, b) => a.order - b.order);
      const index = siblings.findIndex((item) => item.id === id);
      const swap = index + direction;
      if (index < 0 || swap < 0 || swap >= siblings.length) return;
      [siblings[index], siblings[swap]] = [siblings[swap], siblings[index]];
      await db.eventContentNodes.bulkPut(siblings.map((item, order) => ({ ...item, order })));
      await refreshFromDb();
    },

    reorderEventNode: async (id, targetId, position = "after") => {
      if (id === targetId) return;
      const node = get().eventContentNodes.find((item) => item.id === id);
      const target = get().eventContentNodes.find((item) => item.id === targetId);
      if (!node || !target || node.eventId !== target.eventId || node.parentId !== target.parentId) return;
      const siblings = get().eventContentNodes.filter((item) => item.eventId === node.eventId && item.parentId === node.parentId).sort((a, b) => a.order - b.order).filter((item) => item.id !== id);
      const targetIndex = siblings.findIndex((item) => item.id === targetId);
      if (targetIndex < 0) return;
      siblings.splice(targetIndex + (position === "after" ? 1 : 0), 0, node);
      await db.eventContentNodes.bulkPut(siblings.map((item, order) => ({ ...item, order })));
      await refreshFromDb();
    },

    addEventField: async (nodeId, label, type) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node || !label.trim()) return;
      await db.eventContentNodes.update(nodeId, { fields: [...node.fields, makeField(label, type)], updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteEventField: async (nodeId, fieldId) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node) return;
      const values = { ...node.values };
      delete values[fieldId];
      await db.eventContentNodes.update(nodeId, { fields: node.fields.filter((field) => field.id !== fieldId), values, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    addEventSelection: async (nodeId, libraryItemId, customLabel) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node || node.kind !== "choice") return;
      const item = libraryItemId ? get().contentLibraryItems.find((entry) => entry.id === libraryItemId && entry.kind === "option" && !entry.archived) : undefined;
      if (libraryItemId && !item) return;
      const label = item?.name ?? customLabel?.trim() ?? "";
      if (!label || (!item && !node.config.allowCustom)) return;
      if (node.selections.some((selection) => libraryItemId ? selection.libraryItemId === libraryItemId : !selection.libraryItemId && selection.label === label)) return;
      const now = new Date().toISOString();
      const selection = { id: createId("selection"), libraryItemId: item?.id, label, overrides: {} };
      const selections = node.config.multiple ? [...node.selections, selection] : [selection];
      await db.eventContentNodes.update(nodeId, { selections, updatedAt: now });
      await refreshFromDb();
    },

    setEventSelectionValue: async (nodeId, selectionId, fieldId, value) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node) return;
      const selections = node.selections.map((selection) => selection.id === selectionId ? { ...selection, overrides: { ...selection.overrides, [fieldId]: value } } : selection);
      await db.eventContentNodes.update(nodeId, { selections, updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteEventSelection: async (nodeId, selectionId) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node) return;
      await db.eventContentNodes.update(nodeId, { selections: node.selections.filter((selection) => selection.id !== selectionId), updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    attachAssetToContentNode: async (nodeId, assetId) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      const asset = get().assets.find((item) => item.id === assetId);
      if (!node || !asset || get().assetRefs.some((ref) => ref.assetId === assetId && ref.targetType === "contentNode" && ref.targetId === nodeId)) return;
      await db.assetRefs.put({ id: createId("ref"), assetId, eventId: node.eventId, role: asset.kind, targetType: "contentNode", targetId: nodeId, createdAt: new Date().toISOString() });
      await refreshFromDb();
    },

    uploadAssetToContentNode: async (nodeId, file) => {
      const node = get().eventContentNodes.find((item) => item.id === nodeId);
      if (!node) return;
      const now = new Date().toISOString();
      const kind = assetKind(file);
      const asset: AssetRecord = { id: createId("asset"), kind, name: file.name, type: file.type || "application/octet-stream", size: file.size, category: kind === "document" ? "文档" : "未分类", tags: [], createdAt: now };
      const ref: AssetReference = { id: createId("ref"), assetId: asset.id, eventId: node.eventId, role: kind, targetType: "contentNode", targetId: nodeId, createdAt: now };
      await db.transaction("rw", db.assets, db.blobs, db.assetRefs, async () => {
        await db.assets.put(asset);
        await db.blobs.put({ id: asset.id, blob: file });
        await db.assetRefs.put(ref);
      });
      await refreshFromDb();
    },

    attachAssetToLibraryItem: async (itemId, assetId) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === itemId);
      const asset = get().assets.find((entry) => entry.id === assetId);
      if (!item || !asset || get().assetRefs.some((ref) => ref.assetId === assetId && ref.targetType === "libraryItem" && ref.targetId === itemId)) return;
      await db.assetRefs.put({ id: createId("ref"), assetId, eventId: "", role: asset.kind, targetType: "libraryItem", targetId: itemId, createdAt: new Date().toISOString() });
      await refreshFromDb();
    },

    uploadAssetToLibraryItem: async (itemId, file) => {
      const item = get().contentLibraryItems.find((entry) => entry.id === itemId);
      if (!item) return;
      const now = new Date().toISOString();
      const kind = assetKind(file);
      const asset: AssetRecord = { id: createId("asset"), kind, name: file.name, type: file.type || "application/octet-stream", size: file.size, category: kind === "document" ? "文档" : "未分类", tags: [], createdAt: now };
      const ref: AssetReference = { id: createId("ref"), assetId: asset.id, eventId: "", role: kind, targetType: "libraryItem", targetId: itemId, createdAt: now };
      await db.transaction("rw", db.assets, db.blobs, db.assetRefs, async () => {
        await db.assets.put(asset);
        await db.blobs.put({ id: asset.id, blob: file });
        await db.assetRefs.put(ref);
      });
      await refreshFromDb();
    },

    removeContentAssetReference: async (refId) => {
      await db.assetRefs.delete(refId);
      await refreshFromDb();
    },

    createImportantEvent: async (input) => {
      const now = new Date().toISOString();
      const endDate = input.endDate && input.endDate !== input.startDate && input.endDate >= input.startDate ? input.endDate : undefined;
      const record: ImportantEventRecord = {
        id: createId("important"),
        title: input.title.trim(),
        description: input.description.trim(),
        kind: input.kind,
        priority: input.priority,
        startDate: input.startDate,
        endDate,
        builtIn: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.importantEvents.put(record);
      await refreshFromDb();
      return record;
    },

    updateImportantEvent: async (id, patch) => {
      const current = get().importantEvents.find((event) => event.id === id);
      if (!current) return;
      const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
      if (!next.title.trim() || !next.startDate) return;
      if (next.endDate && next.endDate < next.startDate) next.endDate = next.startDate;
      if (next.endDate === next.startDate) next.endDate = undefined;
      next.title = next.title.trim();
      next.description = next.description.trim();
      await db.importantEvents.put(next);
      await refreshFromDb();
    },

    deleteImportantEvent: async (id) => {
      await db.importantEvents.delete(id);
      await refreshFromDb();
    },

    setCountdownMode: async (mode) => {
      const value = { rail: mode === "rail", anchored: mode === "anchored" };
      set({ importantLayerVisibility: value });
      await db.settings.bulkPut([
        { key: "importantLayerVisibility", value },
        { key: "importantLayerVisibilityVersion", value: 2 },
      ]);
    },
    setImportantLayerVisibility: async (layer, visible) => {
      const next = { ...get().importantLayerVisibility, [layer]: visible };
      set({ importantLayerVisibility: next });
      await db.settings.bulkPut([
        { key: "importantLayerVisibility", value: next },
        { key: "importantLayerVisibilityVersion", value: 2 },
      ]);
    },

    setFixedCardZoom: async (fixedCardZoom) => {
      set({ fixedCardZoom });
      await db.settings.put({ key: "fixedCardZoom", value: fixedCardZoom });
      if (fixedCardZoom) {
        const alignment = await db.settings.get("fixedCardHorizontalAlignmentVersion");
        if (alignment?.value !== 2) {
          const currentCamera = get().camera;
          set((state) => ({
            events: state.events.map((event) => ({
              ...event,
              x: dateToAxisX(event.date) - (event.width * FIXED_CARD_SCREEN_SCALE) / (2 * currentCamera.zoom),
            })),
          }));
          await get().persistEventRects();
          await db.settings.put({ key: "fixedCardHorizontalAlignmentVersion", value: 2 });
        }
      }
    },

    createTimelineView: async (input) => {
      const now = new Date().toISOString();
      const maxOrder = get().timelineViews.reduce((max, view) => Math.max(max, view.sortOrder), -1);
      const created: TimelineViewRecord = {
        id: createId("view"),
        name: input.name.trim(),
        description: input.description.trim(),
        contentTypes: [...input.contentTypes],
        categoryIds: [...input.categoryIds],
        tags: [...input.tags],
        sortOrder: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };
      await db.timelineViews.put(created);
      await refreshFromDb();
      return created;
    },

    updateTimelineView: async (id, input) => {
      const current = get().timelineViews.find((view) => view.id === id);
      if (!current) return;
      await db.timelineViews.put({ ...current, ...input, name: input.name.trim(), description: input.description.trim(), contentTypes: [...input.contentTypes], categoryIds: [...input.categoryIds], tags: [...input.tags], updatedAt: new Date().toISOString() });
      await refreshFromDb();
    },

    deleteTimelineView: async (id) => {
      const target = get().timelineViews.find((view) => view.id === id);
      if (!target || target.builtIn) return false;
      await db.timelineViews.delete(id);
      if (get().activeTimelineViewId === id) {
        set({ activeTimelineViewId: "view_all" });
        await db.settings.put({ key: "activeTimelineViewId", value: "view_all" });
      }
      await refreshFromDb();
      return true;
    },

    selectTimelineView: async (id) => {
      if (!get().timelineViews.some((view) => view.id === id)) return;
      set({ activeTimelineViewId: id });
      await db.settings.put({ key: "activeTimelineViewId", value: id });
    },

    setTimelineOrientation: async (timelineOrientation) => {
      set({ timelineOrientation });
      await db.settings.put({ key: "timelineOrientation", value: timelineOrientation });
    },

    setVerticalTimelineScrollTop: async (verticalTimelineScrollTop) => {
      set({ verticalTimelineScrollTop });
      await db.settings.put({ key: "verticalTimelineScrollTop", value: verticalTimelineScrollTop });
    },

    addActivityInterval: async (eventId, startTime, endTime) => {
      if (!get().events.some((event) => event.id === eventId)) return null;
      const start = new Date(startTime);
      const end = new Date(endTime);
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) throw new Error("结束时间必须晚于开始时间。");
      if (end.getTime() - start.getTime() > 31 * 24 * 60 * 60 * 1000) throw new Error("单个时间区间不能超过 31 天。");
      const now = new Date().toISOString();
      const record: ActivityIntervalRecord = {
        id: createId("interval"),
        eventId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        createdAt: now,
        updatedAt: now,
      };
      await db.activityIntervals.put(record);
      await refreshFromDb();
      return record;
    },

    deleteActivityInterval: async (id) => {
      await db.activityIntervals.delete(id);
      await refreshFromDb();
    },

    selectEvent: (id) => set({ selectedEventId: id }),

    setTheme: async (theme) => {
      set({ theme });
      await db.settings.put({ key: "theme", value: theme });
    },

    openCreateOnDate: (draftDate,draftType,draftPosition,draftPerson) => set({ draftDate,draftType,draftPosition,draftPerson, draftPhotos: [], editorOpen: true, editingEventId: null }),
    openPhotoEvent: (draftPhotos) => set({ editorOpen: true, editingEventId: null, draftPhotos }),
    openCreateEvent: () => set({ editorOpen: true, draftPhotos: [], editingEventId: null }),
    openEditEvent: (id) => set({ editorOpen: true, draftPhotos: [], editingEventId: id }),
    closeEditor: () => set({ editorOpen: false, draftDate: undefined,draftType:undefined,draftPosition:undefined,draftPerson:undefined, draftPhotos: [], editingEventId: null }),
  };
});
