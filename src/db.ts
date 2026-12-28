import { stores, type MemoryData, type MediaAsset, type EventAsset } from "./lib/memory/schema";
import Dexie, { type EntityTable } from "dexie";
import type { ActivityIntervalRecord, AssetRecord, BlobRecord, CollectionRecord, ContentBlock, ContentLibraryItemRecord, ContentRelation, EventCategoryRecord, EventContentNode, EventTemplateRecord, ExploreMembershipRecord, ExploreThemeRecord, ImportantEventRecord, PresentationRecord, SettingRecord, TemplateNodeRecord, TemplateVersionRecord, TimelineEvent, TimelineViewRecord, WorkspaceRecord } from "./types";
import { builtInPresentations } from "./presentations";
import { defaultContentEngine } from "./contentDefaults";
import { defaultImportantEvents } from "./importantEvents";

class LifeWorkshopDatabase extends Dexie {
  events!: EntityTable<TimelineEvent, "id">;
  assets!: EntityTable<MediaAsset, "id">;
  assetRefs!: EntityTable<EventAsset, "id">;
  presentations!: EntityTable<PresentationRecord, "id">;
  workspaces!: EntityTable<WorkspaceRecord, "id">;
  collections!: EntityTable<CollectionRecord, "id">;
  contentRelations!: EntityTable<ContentRelation, "id">;
  eventCategories!: EntityTable<EventCategoryRecord, "id">;
  contentBlocks!: EntityTable<ContentBlock, "id">;
  eventTemplates!: EntityTable<EventTemplateRecord, "id">;
  templateVersions!: EntityTable<TemplateVersionRecord, "id">;
  templateNodes!: EntityTable<TemplateNodeRecord, "id">;
  contentLibraryItems!: EntityTable<ContentLibraryItemRecord, "id">;
  eventContentNodes!: EntityTable<EventContentNode, "id">;
  importantEvents!: EntityTable<ImportantEventRecord, "id">;
  timelineViews!: EntityTable<TimelineViewRecord, "id">;
  // Normal records are the typed contract. Explicit permanent deletion stores
  // redacted tombstones through validated casts in exploreRepository.
  exploreThemes!: EntityTable<ExploreThemeRecord, "id">;
  exploreMemberships!: EntityTable<ExploreMembershipRecord, "id">;
  activityIntervals!: EntityTable<ActivityIntervalRecord, "id">;
  blobs!: EntityTable<BlobRecord, "id">;
  settings!: EntityTable<SettingRecord, "key">;

  albums!: EntityTable<MemoryData["albums"][number], "id">;
  albumAssets!: EntityTable<MemoryData["albumAssets"][number], "id">;
  timelines!: EntityTable<MemoryData["timelines"][number], "id">;
  timelineEvents!: EntityTable<MemoryData["timelineEvents"][number], "id">;
  timelineAlbums!: EntityTable<MemoryData["timelineAlbums"][number], "id">;
  tags!: EntityTable<MemoryData["tags"][number], "id">;
  tagRelations!: EntityTable<MemoryData["tagRelations"][number], "id">;

  constructor() {
    super("life-workshop");
    this.version(1).stores({
      events: "id, date, updatedAt",
      assets: "id, eventId",
      blobs: "id",
      settings: "key",
    });
    this.version(2).stores({
      events: "id, date, updatedAt",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId",
      blobs: "id",
      settings: "key",
    }).upgrade(async (tx) => {
      const assets = await tx.table("assets").toArray() as AssetRecord[];
      const refs = assets.filter((asset) => asset.eventId).map((asset) => ({
        id: createId("ref"),
        assetId: asset.id,
        eventId: asset.eventId!,
        role: asset.kind || (asset.type.startsWith("image/") ? "image" : asset.type.startsWith("video/") ? "video" : "attachment"),
        createdAt: asset.createdAt,
      }));
      if (refs.length) await tx.table("assetRefs").bulkPut(refs);
      await tx.table("assets").toCollection().modify((asset: AssetRecord) => {
        asset.category = asset.category || "未分类";
        asset.tags = asset.tags || [];
        if (asset.kind === "document" && asset.category === "未分类") asset.category = "文档";
      });
    });
    this.version(3).stores({
      events: "id, date, updatedAt",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId",
      presentations: "id, builtIn, updatedAt",
      blobs: "id",
      settings: "key",
    }).upgrade(async (tx) => {
      const presets = await tx.table("presentations").toArray();
      if (!presets.length) await tx.table("presentations").bulkPut(builtInPresentations(new Date().toISOString()));
    });
    this.version(4).stores({
      events: "id, date, updatedAt, workspaceId, collectionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      blobs: "id",
      settings: "key",
    }).upgrade(async (tx) => {
      const now = new Date().toISOString();
      await tx.table("workspaces").put({ id: DEFAULT_WORKSPACE_ID, name: "个人生活", description: "记录经历、计划与重要时刻", color: "#3568c9", createdAt: now, updatedAt: now });
      await tx.table("collections").put({ id: DEFAULT_COLLECTION_ID, workspaceId: DEFAULT_WORKSPACE_ID, name: "人生经历", type: "life", createdAt: now, updatedAt: now });
      await tx.table("events").toCollection().modify((event: TimelineEvent) => {
        event.workspaceId = event.workspaceId || DEFAULT_WORKSPACE_ID;
        event.collectionId = event.collectionId || DEFAULT_COLLECTION_ID;
      });
      await tx.table("settings").bulkPut([
        { key: "activeWorkspaceId", value: DEFAULT_WORKSPACE_ID },
        { key: "activeCollectionId", value: DEFAULT_COLLECTION_ID },
      ]);
    });
    this.version(5).stores({
      events: "id, date, updatedAt, workspaceId, collectionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      blobs: "id",
      settings: "key",
    });
    this.version(6).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      blobs: "id",
      settings: "key",
    }).upgrade(async (tx) => {
      const now = new Date().toISOString();
      const events = await tx.table("events").toArray() as TimelineEvent[];
      const categories = defaultEventCategories(now);
      const byName = new Map(categories.map((item) => [item.name, item]));
      for (const event of events) {
        let category = byName.get(event.category);
        if (!category) {
          category = { id: createId("cat"), name: event.category || "未分类", color: "#6b7280", sortOrder: categories.length, builtIn: false, createdAt: now, updatedAt: now };
          categories.push(category); byName.set(category.name, category);
        }
        event.categoryId = category.id;
      }
      await tx.table("eventCategories").bulkPut(categories);
      if (events.length) await tx.table("events").bulkPut(events);
      const blocks: ContentBlock[] = events.filter((event) => event.description?.trim()).map((event) => ({ id: createId("blk"), eventId: event.id, type: "text", schemaVersion: 1, order: 0, content: { text: event.description }, createdAt: now, updatedAt: now }));
      if (blocks.length) await tx.table("contentBlocks").bulkPut(blocks);
    });
    this.version(7).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      blobs: "id",
      settings: "key",
    }).upgrade(async (tx) => {
      const blocks = await tx.table("contentBlocks").toArray() as ContentBlock[];
      if (!blocks.length) return;
      const now = new Date().toISOString();
      const kindMap: Record<ContentBlock["type"], EventContentNode["kind"]> = {
        text: "text",
        location: "text",
        people: "text",
        checklist: "text",
        expense: "number",
        rating: "rating",
        link: "link",
      };
      const titleMap: Record<ContentBlock["type"], string> = {
        text: "文字记录",
        location: "地点",
        people: "参与者",
        checklist: "清单 / 步骤",
        expense: "消费记录",
        rating: "评分",
        link: "外部链接",
      };
      const nodes: EventContentNode[] = blocks.filter((block) => !block.migratedNodeId).map((block) => {
        const nodeId = createId("node");
        block.migratedNodeId = nodeId;
        const content = block.content;
        let values: Record<string, unknown> = {};
        if (block.type === "text") values = { value: String(content.text ?? "") };
        if (block.type === "location") values = { value: [content.name, content.address].filter(Boolean).join(" · ") };
        if (block.type === "people") values = { value: String(content.names ?? "") };
        if (block.type === "checklist") values = { value: (Array.isArray(content.items) ? content.items : []).map((item) => typeof item === "string" ? item : String((item as { text?: unknown }).text ?? "")).filter(Boolean).join("\n") };
        if (block.type === "expense") values = { value: Number(content.amount ?? 0), currency: String(content.currency ?? "CNY"), note: String(content.note ?? "") };
        if (block.type === "rating") values = { value: Number(content.score ?? 5), note: String(content.note ?? "") };
        if (block.type === "link") values = { value: String(content.url ?? ""), label: String(content.title ?? "") };
        return {
          id: nodeId,
          eventId: block.eventId,
          parentId: null,
          title: titleMap[block.type],
          kind: kindMap[block.type],
          order: block.order,
          origin: "custom",
          config: {},
          fields: [],
          values,
          selections: [],
          createdAt: block.createdAt,
          updatedAt: now,
        };
      });
      if (nodes.length) {
        await tx.table("eventContentNodes").bulkPut(nodes);
        await tx.table("contentBlocks").bulkPut(blocks);
      }
    });
    this.version(8).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      importantEvents: "id, startDate, endDate, kind, priority, updatedAt",
      blobs: "id",
      settings: "key",
    });
    this.version(9).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      importantEvents: "id, startDate, endDate, kind, priority, updatedAt",
      timelineViews: "id, builtIn, sortOrder, updatedAt",
      blobs: "id",
      settings: "key",
    });
    this.version(10).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      importantEvents: "id, startDate, endDate, kind, priority, updatedAt",
      timelineViews: "id, builtIn, sortOrder, updatedAt",
      activityIntervals: "id, eventId, startTime, endTime, updatedAt",
      blobs: "id",
      settings: "key",
    });
    // K38: additive local-only persistence. Existing rows are not rewritten and
    // no starter themes are seeded here. Backup format and sync allowlists stay unchanged.
    this.version(11).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      importantEvents: "id, startDate, endDate, kind, priority, updatedAt",
      timelineViews: "id, builtIn, sortOrder, updatedAt",
      activityIntervals: "id, eventId, startTime, endTime, updatedAt",
      exploreThemes: "id, workspaceId, updatedAt, archivedAt, deletedAt, sortKey",
      exploreMemberships: "id, &relationKey, themeId, workspaceId, targetType, targetId, updatedAt, removedAt, [themeId+sortKey]",
      blobs: "id",
      settings: "key",
    });
    // Index additions only. No byte processing or inferred memberships on upgrade.
    this.version(12).stores({
      ...stores,
      assets: "id, kind, category, [kind+captureDay], [captureDay+id], [createdAt+id], [contentHash+size], [timeSource+id]",
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId, [collectionId+date+id], [workspaceId+date+id]",
      assetRefs: "id, assetId, eventId, targetType, targetId, &directKey, [eventId+sortKey]",
    });
  }
}

export const db = new LifeWorkshopDatabase();
export const DEFAULT_WORKSPACE_ID = "ws_personal";
export const DEFAULT_COLLECTION_ID = "col_life_experience";
export const DEFAULT_CATEGORY_ID = "cat_uncategorized";

export function defaultEventCategories(now = new Date().toISOString()): EventCategoryRecord[] {
  return [
    { id: "cat_growth", name: "成长", color: "#527456", sortOrder: 0, builtIn: true, createdAt: now, updatedAt: now },
    { id: "cat_life", name: "生活", color: "#5b83a8", sortOrder: 1, builtIn: true, createdAt: now, updatedAt: now },
    { id: "cat_project", name: "项目", color: "#7b6a95", sortOrder: 2, builtIn: true, createdAt: now, updatedAt: now },
    { id: "cat_travel", name: "旅行", color: "#c27a58", sortOrder: 3, builtIn: true, createdAt: now, updatedAt: now },
    { id: "cat_relation", name: "关系", color: "#b56984", sortOrder: 4, builtIn: true, createdAt: now, updatedAt: now },
    { id: DEFAULT_CATEGORY_ID, name: "未分类", color: "#6b7280", sortOrder: 5, builtIn: true, createdAt: now, updatedAt: now },
  ];
}

export function defaultTimelineViews(now = new Date().toISOString()): TimelineViewRecord[] {
  return [
    { id: "view_all", name: "全部时间线", description: "汇总全部事件、特殊卡片与关键倒计时", builtIn: true, contentTypes: [], categoryIds: [], tags: [], sortOrder: 0, createdAt: now, updatedAt: now },
    { id: "view_life", name: "生活与旅行", description: "只查看生活、旅行相关普通事件", contentTypes: ["normal"], categoryIds: ["cat_life", "cat_travel"], tags: [], sortOrder: 1, createdAt: now, updatedAt: now },
    { id: "view_special", name: "特殊事件", description: "纪念日、假期、DDL、倒计时和里程碑", contentTypes: ["anniversary", "holiday", "deadline", "countdown", "milestone", "life", "memory"], categoryIds: [], tags: [], sortOrder: 2, createdAt: now, updatedAt: now },
    { id: "view_countdown", name: "倒计时", description: "目标倒计时与关键重要日期", contentTypes: ["countdown", "important"], categoryIds: [], tags: [], sortOrder: 3, createdAt: now, updatedAt: now },
  ];
}

export function createId(prefix: string) {
  const random = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random.slice(0, 20)}`;
}

function seedEvents(): TimelineEvent[] {
  const now = new Date().toISOString();
  return [
    { id: "evt_depart", title: "决定重新出发", description: "把模糊的愿望写成三个可以开始的小步骤。", date: "2025-10-18", category: "成长", tags: ["重新开始", "复盘"], x: 470, y: 245, width: 310, height: 192, mockImage: "/mock/morning.svg", createdAt: now, updatedAt: now, workspaceId: DEFAULT_WORKSPACE_ID, collectionId: DEFAULT_COLLECTION_ID },
    { id: "evt_desk", title: "布置第一张书桌", description: "给阅读、写作和长期项目留出一块安静的位置。", date: "2026-01-08", category: "项目", tags: ["工作台", "写作"], x: 790, y: 990, width: 324, height: 200, mockImage: "/mock/studio.svg", createdAt: now, updatedAt: now },
    { id: "evt_garden", title: "让阳台重新长出绿色", description: "从两盆容易照料的植物开始，记录每周的小变化。", date: "2026-03-22", category: "生活", tags: ["植物", "日常"], x: 1310, y: 255, width: 322, height: 204, mockImage: "/mock/garden.svg", createdAt: now, updatedAt: now },
    { id: "evt_coast", title: "第一次独自看海", description: "没有安排行程，只沿着海岸走到日落。", date: "2026-06-12", category: "旅行", tags: ["海岸", "独处"], x: 1770, y: 1010, width: 326, height: 202, mockImage: "/mock/coast.svg", createdAt: now, updatedAt: now },
    { id: "evt_works", title: "把日常整理成作品", description: "挑出真正想留下的片段，让记录拥有完整的形状。", date: "2026-09-05", category: "项目", tags: ["作品", "整理"], x: 2200, y: 300, width: 318, height: 198, mockImage: "/mock/studio.svg", createdAt: now, updatedAt: now },
    { id: "evt_note", title: "为这一年写下注脚", description: "不急着总结成败，先记住那些让人变得具体的时刻。", date: "2026-11-20", category: "成长", tags: ["年度", "记录"], x: 2620, y: 930, width: 312, height: 196, mockImage: "/mock/garden.svg", createdAt: now, updatedAt: now },
  ];
}

export async function ensureSeeded() {
  await db.transaction("rw", [db.events, db.presentations, db.workspaces, db.collections, db.eventCategories, db.contentBlocks, db.eventTemplates, db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes, db.importantEvents, db.timelineViews, db.settings], async () => {
    const seeded = await db.settings.get("seeded");
    if (!seeded) {
      const now = new Date().toISOString();
      const categories = defaultEventCategories(now);
      await db.eventCategories.bulkPut(categories);
      await db.events.bulkPut(seedEvents().map((event) => ({ ...event, workspaceId: DEFAULT_WORKSPACE_ID, collectionId: DEFAULT_COLLECTION_ID, categoryId: categories.find((item) => item.name === event.category)?.id ?? DEFAULT_CATEGORY_ID })));
      const seed = seedEvents();
      await db.contentBlocks.bulkPut(seed.filter((event) => event.description).map((event) => ({ id: `seed_block_${event.id}`, eventId: event.id, type: "text" as const, schemaVersion: 1, order: 0, content: { text: event.description }, createdAt: now, updatedAt: now })));
      await db.workspaces.put({ id: DEFAULT_WORKSPACE_ID, name: "个人生活", description: "记录经历、计划与重要时刻", color: "#3568c9", createdAt: now, updatedAt: now });
      await db.collections.put({ id: DEFAULT_COLLECTION_ID, workspaceId: DEFAULT_WORKSPACE_ID, name: "人生经历", type: "life", createdAt: now, updatedAt: now });
      await db.settings.bulkPut([
        { key: "seeded", value: true },
        { key: "theme", value: "light" },
        { key: "timelineCameraV3", value: { panX: -20, panY: 220, zoom: 0.27 } },
        { key: "axisThickness", value: 6 },
        { key: "activePresentationId", value: "preset_rainbow" },
        { key: "activeWorkspaceId", value: DEFAULT_WORKSPACE_ID },
        { key: "activeCollectionId", value: DEFAULT_COLLECTION_ID },
        { key: "workspace", value: { name: "个人生活", description: "记录经历、计划与重要时刻" } },
      ]);
    }
    if (!(await db.presentations.count())) await db.presentations.bulkPut(builtInPresentations(new Date().toISOString()));
    if (!(await db.eventCategories.count())) await db.eventCategories.bulkPut(defaultEventCategories());
    if (!(await db.eventTemplates.count())) {
      const content = defaultContentEngine(new Date().toISOString());
      await db.eventTemplates.bulkPut(content.templates);
      await db.templateVersions.bulkPut(content.templateVersions);
      await db.templateNodes.bulkPut(content.templateNodes);
      if (!(await db.contentLibraryItems.count())) await db.contentLibraryItems.bulkPut(content.libraryItems);
    }
    if (!(await db.timelineViews.count())) await db.timelineViews.bulkPut(defaultTimelineViews(new Date().toISOString()));
    const importantSeeded = await db.settings.get("importantEventsSeeded");
    if (!importantSeeded) {
      if (!(await db.importantEvents.count())) await db.importantEvents.bulkPut(defaultImportantEvents(new Date().toISOString()));
      await db.settings.put({ key: "importantEventsSeeded", value: true });
    }
    if (!(await db.workspaces.count())) {
      const now = new Date().toISOString();
      await db.workspaces.put({ id: DEFAULT_WORKSPACE_ID, name: "个人生活", description: "记录经历、计划与重要时刻", color: "#3568c9", createdAt: now, updatedAt: now });
      await db.collections.put({ id: DEFAULT_COLLECTION_ID, workspaceId: DEFAULT_WORKSPACE_ID, name: "人生经历", type: "life", createdAt: now, updatedAt: now });
    }
  });
}
