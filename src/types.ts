import type { EventPolicyFields } from "./lib/eventPolicy";
export type EventCategory = string;
export type TimelineOrientation = "vertical" | "horizontal";
export type EventContentType = "text" | "image" | "mixed";
export type TimelineEventType = "normal" | "anniversary" | "holiday" | "deadline" | "countdown" | "milestone" | "life" | "memory" | "place" | "activity" | "identity" | "bond";
export interface SpecialEventConfig {
  bond?:string;
  finish?:string;
  agenda?:{time:string;name:string}[];
  pack?:string;
  fields?: Record<string,string>;
  clock?: string;
  glyph?: string;
  display?: "图形" | "图文" | "标签" | "卡片";
  placeStatus?: string;
  landmark?: string;
  lifeKind?: import("./lib/life").LifeKind;
  endDate?: string;
  yearly?: boolean;
  holidayType?: "statutory" | "school" | "personal" | "other";
  dueTime?: string;
  reminderMinutes?: number;
  completed?: boolean;
  targetTime?: string;
  countdownTheme?: "blue" | "indigo" | "violet";
  keepAfterArrival?: boolean;
  stage?: string;
}
export type EventLayoutMode = "auto" | "center" | "left" | "balanced" | "typography";
export type EventFontSize = "auto" | "small" | "medium" | "large";
export interface EventTypographySettings {
  art?: import("./features/timeline/CardArt").CardArt;
  mode?: EventLayoutMode;
  fontSize?: EventFontSize;
  horizontalAlign?: "auto" | "left" | "center";
  verticalAlign?: "auto" | "top" | "center" | "bottom";
  showDescription?: boolean;
  showDate?: boolean;
}
export interface EventMood {
  id: string;
  emoji: string;
  label: string;
  valence?: number;
  energy?: number;
}
export type EventMediaMode = "video" | "live";
export type TimelineViewContentType = TimelineEventType | "important";
export interface TimelineViewRecord {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  contentTypes: TimelineViewContentType[];
  categoryIds: string[];
  tags: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
export type TimelineViewInput = Pick<TimelineViewRecord, "name" | "description" | "contentTypes" | "categoryIds" | "tags">;
export type ImportantEventKind = "exam" | "holiday" | "deadline" | "milestone" | "anniversary" | "custom";
export type ImportantEventPriority = "P0" | "P1" | "P2";

export interface ImportantEventRecord {
  id: string;
  title: string;
  description: string;
  kind: ImportantEventKind;
  priority: ImportantEventPriority;
  startDate: string;
  endDate?: string;
  builtIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ImportantEventInput = Pick<ImportantEventRecord, "title" | "description" | "kind" | "priority" | "startDate"> & {
  endDate?: string;
};

export interface TimelineEvent extends EventPolicyFields {
  studioId?: string;
  personId?:string;
  travelPin?: [number,number];
  stickers?: {glyph:string;name:string;x:number;y:number}[];
  id: string;
  title: string;
  description: string;
  date: string;
  category: EventCategory;
  tags: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  mockImage?: string;
  coverAssetId?: string;
  createdAt: string;
  updatedAt: string;
  workspaceId?: string;
  collectionId?: string;
  categoryId?: string;
  templateVersionId?: string;
  contentType?: EventContentType;
  cardTint?: string;
  eventType?: TimelineEventType;
  specialConfig?: SpecialEventConfig;
  typography?: EventTypographySettings;
  mood?: EventMood;
  mediaMode?: EventMediaMode;
  focusScore?: number;
  cardLayout?: "multi-image";
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export type CollectionType = "timeline" | "life" | "study" | "project" | "travel";

export interface CollectionRecord {
  id: string;
  workspaceId: string;
  name: string;
  type: CollectionType;
  createdAt: string;
  updatedAt: string;
}

export type GlobalEntityType = "event" | "asset" | "collection" | "workspace";

export interface RecentVisit {
  key: string;
  type: GlobalEntityType;
  id: string;
  visitedAt: string;
}

export type RelationTargetType = "event" | "collection";
export type RelationType = "related" | "participates" | "belongs" | "evidence" | "place" | "outcome";

export interface ContentRelation {
  id: string;
  sourceEventId: string;
  targetType: RelationTargetType;
  targetId: string;
  relationType: RelationType;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssetRecord {
  id: string;
  eventId?: string;
  kind: "image" | "video" | "document" | "attachment";
  name: string;
  type: string;
  size: number;
  category: string;
  tags: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface AssetReference {
  id: string;
  assetId: string;
  eventId: string;
  role: AssetRecord["kind"];
  targetType?: "event" | "contentNode" | "libraryItem";
  targetId?: string;
  createdAt: string;
}

export interface BlobRecord {
  id: string;
  blob: Blob;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
}

export type PresentationTheme = "rainbow" | "ocean" | "forest" | "sunset" | "mono";
export type CardStyle = "elevated" | "outline" | "editorial";
export type PresentationDensity = "compact" | "balanced" | "airy";
export type PresentationFont = "sans" | "editorial" | "rounded";
export type PresentationShadow = "none" | "soft" | "strong";
export type PresentationLayout = "horizontal" | "vertical";
export type PresentationPreset = "modern" | "magazine" | "album" | "journal" | "custom" | "art";
export type PresentationBackgroundStyle =
  | { type: "theme" }
  | { type: "solid"; color: string }
  | { type: "gradient"; from: string; to: string; angle: number }
  | { type: "image"; imageAssetId: string; overlay: number };
export type PresentationNodeStyle = "circle" | "ring" | "diamond";
export type PresentationTickStyle = "full" | "short" | "minimal";
export type PresentationTodayStyle = "pill" | "line" | "hidden";
/** Optional read-only projection. The editor's orientation and camera stay separate. */
export interface RopeStyle {
  color: string;
  weight: number;
  bend: number;
  opacity: number;
  clip: "wood" | "metal" | "simple" | "none";
  clipSize: number;
  clipColor: string;
}

export interface MemoryLayout {
  mode: "bottom" | "single" | "wall";
  rule: "strict" | "even";
  group: "year" | "type" | "sequence";
  linked: boolean;
  size: number;
  gap: number;
  tilt: number;
  rowGap: number;
  rim: number;
  links: "solid" | "dashed" | "none";
  years: boolean;
  highlight: boolean;
  includeImportant: boolean;
  includeUnplaced: boolean;
  rope: RopeStyle;
  rows: Record<string, Partial<RopeStyle>>;
}

export interface PresentationDisplayConfig {
  memory?: MemoryLayout;
  version: 1;
  preset: PresentationPreset;
  art?: import("./lib/axisArt").Art;
  layout: PresentationLayout;
  background: PresentationBackgroundStyle;
  axis: { color: string; thickness: number; nodeStyle: PresentationNodeStyle; tickStyle: PresentationTickStyle; todayStyle: PresentationTodayStyle };
  card: { background: string; border: "none" | "subtle" | "strong"; gap: number; density: PresentationDensity; radius: number; shadow: PresentationShadow };
  image: { ratio: "auto" | "square" | "landscape" | "portrait"; size: "small" | "medium" | "large"; fit: "auto" | "cover" | "contain"; radius: number; density: PresentationDensity };
  content: { categoryMode: "all" | "include" | "exclude"; categoryIds: string[]; eventMode: "all" | "include" | "exclude"; eventIds: string[]; showDescription: boolean; showDate: boolean; showImages: boolean };
}

export interface PresentationRecord {
  id: string;
  name: string;
  builtIn: boolean;
  theme: PresentationTheme;
  cardStyle: CardStyle;
  accentColor: string;
  fontFamily: PresentationFont;
  density: PresentationDensity;
  radius: number;
  shadow: PresentationShadow;
  createdAt: string;
  updatedAt: string;
  /** Optional versioned display-mode configuration; old records keep their original behavior. */
  display?: PresentationDisplayConfig;
  /** New schemes may be scoped to a stable workspace/collection and timeline view. */
  collectionId?: string;
  timelineViewId?: string;
}

export interface EventInput extends EventPolicyFields {
  studioId?: string;
  personId?:string;
  cardTint?: string;
  typography?: EventTypographySettings;
  title: string;
  description: string;
  date: string;
  category: EventCategory;
  categoryId?: string;
  tags: string[];
  files: File[];
  position?: Pick<TimelineEvent, "x" | "y" | "width" | "height">;
  templateVersionId?: string;
  templateRootIds?: string[];
  contentType?: EventContentType;
  eventType?: TimelineEventType;
  specialConfig?: SpecialEventConfig;
  mood?: EventMood;
  mediaMode?: EventMediaMode;
  focusScore?: number;
  mockImage?: string;
  cardLayout?: TimelineEvent["cardLayout"];
}

export interface EventCategoryRecord {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  builtIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityIntervalRecord {
  id: string;
  eventId: string;
  startTime: string;
  endTime: string;
  allDay?: boolean;
  timezone?: string;
  createdAt: string;
  updatedAt: string;
}

export type ContentBlockType = "text" | "location" | "people" | "checklist" | "expense" | "rating" | "link";

export interface ContentBlock {
  id: string;
  eventId: string;
  type: ContentBlockType;
  schemaVersion: number;
  order: number;
  content: Record<string, unknown>;
  migratedNodeId?: string;
  createdAt: string;
  updatedAt: string;
}

export type TemplateNodeKind = "section" | "text" | "number" | "rating" | "link" | "choice" | "assets";
export type ContentFieldType = "text" | "number" | "rating" | "link" | "boolean";

export interface ContentFieldDefinition {
  id: string;
  label: string;
  type: ContentFieldType;
  required: boolean;
  placeholder?: string;
}

export interface TemplateNodeConfig {
  description?: string;
  placeholder?: string;
  required?: boolean;
  multiple?: boolean;
  allowCustom?: boolean;
  libraryGroupId?: string;
}

export interface EventTemplateRecord {
  id: string;
  name: string;
  description: string;
  categoryId?: string;
  status: "active" | "archived";
  draftVersionId: string;
  publishedVersionId?: string;
  builtIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateVersionRecord {
  id: string;
  templateId: string;
  version: number;
  state: "draft" | "published" | "superseded";
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface TemplateNodeRecord {
  id: string;
  templateVersionId: string;
  parentId: string | null;
  title: string;
  kind: TemplateNodeKind;
  order: number;
  config: TemplateNodeConfig;
  fields: ContentFieldDefinition[];
  values: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ContentLibraryItemRecord {
  id: string;
  parentId: string | null;
  kind: "group" | "option";
  name: string;
  description: string;
  fields: ContentFieldDefinition[];
  values: Record<string, unknown>;
  sortOrder: number;
  archived: boolean;
  builtIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ContentSelection {
  id: string;
  libraryItemId?: string;
  label: string;
  overrides: Record<string, unknown>;
}

export interface EventContentNode {
  id: string;
  eventId: string;
  templateVersionId?: string;
  templateNodeId?: string;
  parentId: string | null;
  title: string;
  kind: TemplateNodeKind;
  order: number;
  origin: "template" | "custom";
  config: TemplateNodeConfig;
  fields: ContentFieldDefinition[];
  values: Record<string, unknown>;
  selections: ContentSelection[];
  createdAt: string;
  updatedAt: string;
}

/* K38: Explore local persistence. These records never embed or copy original content. */
export type ExploreTargetType = "event" | "asset" | "plan" | "work";
export type ExploreAccessScope = "workspace" | "global";
export interface ExploreTargetRef {
  targetType: ExploreTargetType;
  targetId: string;
  /** Only work references use this as part of their identity. */
  targetCollectionId?: string;
  /** Evidence captured at add time; never a read authorization. */
  accessScope: ExploreAccessScope;
  sourceWorkspaceId?: string;
}
export type ExploreMembershipOrigin = "picker" | "created_in_theme" | "created_in_work" | "backup_merge" | "migration";
export interface ExploreThemeRecord {
  schemaVersion: 1;
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  cover?: ExploreTargetRef;
  createdAt: string;
  updatedAt: string;
  sortKey: string;
  archivedAt?: string;
  deletedAt?: string;
  purgedAt?: string;
}
export interface ExploreMembershipRecord extends ExploreTargetRef {
  schemaVersion: 1;
  id: string;
  relationKey: string;
  themeId: string;
  workspaceId: string;
  sortKey: string;
  addedAt: string;
  updatedAt: string;
  origin: ExploreMembershipOrigin;
  removedAt?: string;
  removedReason?: "user" | "theme_purged";
  purgedAt?: string;
}
/** Synced/persisted only as a redacted marker after explicit permanent deletion. */
export interface ExploreThemeTombstone {
  schemaVersion: 1;
  id: string;
  workspaceId: string;
  purgedAt: string;
  updatedAt: string;
}
export interface ExploreMembershipTombstone {
  schemaVersion: 1;
  id: string;
  themeId: string;
  workspaceId: string;
  purgedAt: string;
  updatedAt: string;
}
export type ExploreThemeStoredRecord = ExploreThemeRecord | ExploreThemeTombstone;
export type ExploreMembershipStoredRecord = ExploreMembershipRecord | ExploreMembershipTombstone;
