import { createId, db } from "./db";
import { buildMergedSettings } from "./lib/mergeSettings";
import type { ActivityIntervalRecord, AssetRecord, AssetReference, BlobRecord, CollectionRecord, ContentBlock, ContentLibraryItemRecord, ContentRelation, EventCategoryRecord, EventContentNode, EventTemplateRecord, ImportantEventRecord, PresentationRecord, SettingRecord, TemplateNodeRecord, TemplateVersionRecord, TimelineEvent, TimelineViewRecord, WorkspaceRecord } from "./types";

export const BACKUP_FORMAT = "life-workshop.full-backup";
export const BACKUP_VERSION = 5;

interface BackupBlob {
  id: string;
  type: string;
  size: number;
  base64: string;
}

export interface BackupPayload {
  workspaces: WorkspaceRecord[];
  collections: CollectionRecord[];
  events: TimelineEvent[];
  assets: AssetRecord[];
  assetRefs: AssetReference[];
  presentations: PresentationRecord[];
  contentRelations: ContentRelation[];
  eventCategories: EventCategoryRecord[];
  contentBlocks: ContentBlock[];
  eventTemplates: EventTemplateRecord[];
  templateVersions: TemplateVersionRecord[];
  templateNodes: TemplateNodeRecord[];
  contentLibraryItems: ContentLibraryItemRecord[];
  eventContentNodes: EventContentNode[];
  importantEvents: ImportantEventRecord[];
  timelineViews: TimelineViewRecord[];
  activityIntervals: ActivityIntervalRecord[];
  blobs: BackupBlob[];
  settings: SettingRecord[];
}

export interface BackupPackage {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  appVersion: string;
  exportedAt: string;
  checksumAlgorithm: "SHA-256";
  checksum: string;
  stats: BackupStats;
  payload: BackupPayload;
}

export interface BackupStats {
  workspaces: number;
  collections: number;
  events: number;
  assets: number;
  presentations: number;
  relations: number;
  categories: number;
  blocks: number;
  templates: number;
  templateVersions: number;
  templateNodes: number;
  libraryItems: number;
  contentNodes: number;
  importantEvents: number;
  timelineViews: number;
  intervals: number;
  attachments: number;
  attachmentBytes: number;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function statsOf(payload: BackupPayload): BackupStats {
  return {
    workspaces: payload.workspaces.length,
    collections: payload.collections.length,
    events: payload.events.length,
    assets: payload.assets.length,
    presentations: payload.presentations.length,
    relations: payload.contentRelations.length,
    categories: payload.eventCategories.length,
    blocks: payload.contentBlocks.length,
    templates: payload.eventTemplates.length,
    templateVersions: payload.templateVersions.length,
    templateNodes: payload.templateNodes.length,
    libraryItems: payload.contentLibraryItems.length,
    contentNodes: payload.eventContentNodes.length,
    importantEvents: payload.importantEvents.length,
    timelineViews: payload.timelineViews.length,
    intervals: payload.activityIntervals.length,
    attachments: payload.blobs.length,
    attachmentBytes: payload.blobs.reduce((sum, item) => sum + item.size, 0),
  };
}

export async function createBackup(): Promise<{ backup: BackupPackage; text: string }> {
  const [workspaces, collections, events, assets, assetRefs, presentations, contentRelations, eventCategories, contentBlocks, eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventContentNodes, importantEvents, timelineViews, activityIntervals, blobRecords, settings] = await Promise.all([
    db.workspaces.toArray(), db.collections.toArray(), db.events.toArray(), db.assets.toArray(), db.assetRefs.toArray(), db.presentations.toArray(), db.contentRelations.toArray(), db.eventCategories.toArray(), db.contentBlocks.toArray(), db.eventTemplates.toArray(), db.templateVersions.toArray(), db.templateNodes.toArray(), db.contentLibraryItems.toArray(), db.eventContentNodes.toArray(), db.importantEvents.toArray(), db.timelineViews.toArray(), db.activityIntervals.toArray(), db.blobs.toArray(), db.settings.toArray(),
  ]);
  const blobs: BackupBlob[] = [];
  for (const record of blobRecords) {
    const bytes = new Uint8Array(await record.blob.arrayBuffer());
    blobs.push({ id: record.id, type: record.blob.type, size: record.blob.size, base64: bytesToBase64(bytes) });
  }
  const payload: BackupPayload = { workspaces, collections, events, assets, assetRefs, presentations, contentRelations, eventCategories, contentBlocks, eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventContentNodes, importantEvents, timelineViews, activityIntervals, blobs, settings };
  const checksum = await sha256(JSON.stringify(payload));
  const backup: BackupPackage = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    appVersion: "0.2.0",
    exportedAt: new Date().toISOString(),
    checksumAlgorithm: "SHA-256",
    checksum,
    stats: statsOf(payload),
    payload,
  };
  return { backup, text: JSON.stringify(backup, null, 2) };
}

function validArray(value: unknown) {
  return Array.isArray(value);
}

export async function inspectBackupText(text: string): Promise<BackupPackage> {
  let candidate: BackupPackage;
  try {
    candidate = JSON.parse(text) as BackupPackage;
  } catch {
    throw new Error("文件不是有效的 JSON 备份。");
  }
  if (!candidate || candidate.format !== BACKUP_FORMAT) throw new Error("这不是人生工坊完整备份文件。");
  if (![1, 2, 3, 4, BACKUP_VERSION].includes(candidate.formatVersion)) throw new Error(`当前版本不支持备份格式 v${candidate.formatVersion}。`);
  const rawPayload = candidate.payload;
  if (!rawPayload || !validArray(rawPayload.workspaces) || !validArray(rawPayload.collections) || !validArray(rawPayload.events) || !validArray(rawPayload.assets) || !validArray(rawPayload.assetRefs) || !validArray(rawPayload.presentations) || !validArray(rawPayload.contentRelations) || !validArray(rawPayload.eventCategories) || !validArray(rawPayload.contentBlocks) || !validArray(rawPayload.blobs) || !validArray(rawPayload.settings)) {
    throw new Error("备份数据结构不完整。");
  }
  if (!rawPayload.workspaces.length || !rawPayload.collections.length) throw new Error("备份中没有可恢复的工作空间或栏目。");
  if (rawPayload.blobs.some((blob) => typeof blob.base64 !== "string" || typeof blob.size !== "number")) throw new Error("备份中的附件条目无效。");
  const checksum = await sha256(JSON.stringify(rawPayload));
  if (checksum !== candidate.checksum) throw new Error("备份校验和不匹配，文件可能已损坏或被修改。");
  const payload: BackupPayload = {
    ...rawPayload as BackupPayload,
    eventTemplates: Array.isArray(rawPayload.eventTemplates) ? rawPayload.eventTemplates : [],
    templateVersions: Array.isArray(rawPayload.templateVersions) ? rawPayload.templateVersions : [],
    templateNodes: Array.isArray(rawPayload.templateNodes) ? rawPayload.templateNodes : [],
    contentLibraryItems: Array.isArray(rawPayload.contentLibraryItems) ? rawPayload.contentLibraryItems : [],
    eventContentNodes: Array.isArray(rawPayload.eventContentNodes) ? rawPayload.eventContentNodes : [],
    importantEvents: Array.isArray(rawPayload.importantEvents) ? rawPayload.importantEvents : [],
    timelineViews: Array.isArray(rawPayload.timelineViews) ? rawPayload.timelineViews : [],
    activityIntervals: Array.isArray(rawPayload.activityIntervals) ? rawPayload.activityIntervals : [],
  };
  candidate.payload = payload;
  candidate.stats = statsOf(payload);
  return candidate;
}

export async function restoreBackup(backup: BackupPackage, mode: "merge" | "replace") {
  const payload = backup.payload;
  if (mode === "replace") {
    await db.transaction("rw", [db.workspaces, db.collections, db.events, db.assets, db.assetRefs, db.presentations, db.contentRelations, db.eventCategories, db.contentBlocks, db.eventTemplates, db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes, db.importantEvents, db.timelineViews, db.activityIntervals, db.blobs, db.settings], async () => {
      await Promise.all([db.workspaces.clear(), db.collections.clear(), db.events.clear(), db.assets.clear(), db.assetRefs.clear(), db.presentations.clear(), db.contentRelations.clear(), db.eventCategories.clear(), db.contentBlocks.clear(), db.eventTemplates.clear(), db.templateVersions.clear(), db.templateNodes.clear(), db.contentLibraryItems.clear(), db.eventContentNodes.clear(), db.importantEvents.clear(), db.timelineViews.clear(), db.activityIntervals.clear(), db.blobs.clear(), db.settings.clear()]);
      await db.workspaces.bulkPut(payload.workspaces);
      await db.collections.bulkPut(payload.collections);
      await db.events.bulkPut(payload.events);
      await db.assets.bulkPut(payload.assets);
      await db.assetRefs.bulkPut(payload.assetRefs);
      await db.presentations.bulkPut(payload.presentations);
      await db.contentRelations.bulkPut(payload.contentRelations);
      await db.eventCategories.bulkPut(payload.eventCategories);
      await db.contentBlocks.bulkPut(payload.contentBlocks);
      await db.eventTemplates.bulkPut(payload.eventTemplates);
      await db.templateVersions.bulkPut(payload.templateVersions);
      await db.templateNodes.bulkPut(payload.templateNodes);
      await db.contentLibraryItems.bulkPut(payload.contentLibraryItems);
      await db.eventContentNodes.bulkPut(payload.eventContentNodes);
      await db.importantEvents.bulkPut(payload.importantEvents);
      await db.timelineViews.bulkPut(payload.timelineViews);
      await db.activityIntervals.bulkPut(payload.activityIntervals);
      await db.settings.bulkPut(payload.settings.some((item) => item.key === "seeded") ? payload.settings : [...payload.settings, { key: "seeded", value: true }]);
      await db.blobs.bulkPut(payload.blobs.map((blob): BlobRecord => ({ id: blob.id, blob: new Blob([base64ToBytes(blob.base64)], { type: blob.type }) })));
    });
    return backup.stats;
  }

  const workspaceMap = new Map<string, string>();
  const collectionMap = new Map<string, string>();
  const eventMap = new Map<string, string>();
  const assetMap = new Map<string, string>();
  const presentationMap = new Map<string, string>();
  const now = new Date().toISOString();
  const workspaces = payload.workspaces.map((item) => {
    const id = createId("ws"); workspaceMap.set(item.id, id);
    return { ...item, id, name: `${item.name} · 恢复副本`, createdAt: now, updatedAt: now };
  });
  const collections = payload.collections.map((item) => {
    const id = createId("col"); collectionMap.set(item.id, id);
    return { ...item, id, workspaceId: workspaceMap.get(item.workspaceId) ?? workspaces[0].id, name: item.name, createdAt: now, updatedAt: now };
  });
  const events = payload.events.map((item) => {
    const id = createId("evt"); eventMap.set(item.id, id);
    return { ...item, id, workspaceId: workspaceMap.get(item.workspaceId ?? "") ?? collections.find((c) => c.id === collectionMap.get(item.collectionId ?? ""))?.workspaceId ?? workspaces[0].id, collectionId: collectionMap.get(item.collectionId ?? "") ?? collections[0].id, createdAt: now, updatedAt: now };
  });
  const assets = payload.assets.map((item) => {
    const id = createId("asset"); assetMap.set(item.id, id);
    return { ...item, id, eventId: undefined, createdAt: now, updatedAt: now };
  });
  let assetRefs = payload.assetRefs.map((item) => {
    const assetId = assetMap.get(item.assetId);
    const eventId = eventMap.get(item.eventId);
    return assetId && eventId ? { ...item, id: createId("ref"), assetId, eventId, createdAt: now } : null;
  }).filter((item): item is AssetReference => Boolean(item));
  for (const event of events) if (event.coverAssetId) event.coverAssetId = assetMap.get(event.coverAssetId);
  const presentations = payload.presentations.map((item) => {
    const id = createId("preset"); presentationMap.set(item.id, id);
    return { ...item, id, name: `${item.name} · 恢复副本`, builtIn: false, createdAt: now, updatedAt: now };
  });
  const contentRelations = payload.contentRelations.map((item) => {
    const sourceEventId = eventMap.get(item.sourceEventId);
    const targetId = item.targetType === "event" ? eventMap.get(item.targetId) : collectionMap.get(item.targetId);
    return sourceEventId && targetId ? { ...item, id: createId("rel"), sourceEventId, targetId, createdAt: now, updatedAt: now } : null;
  }).filter((item): item is ContentRelation => Boolean(item));
  const categoryMap = new Map<string, string>();
  const eventCategories = payload.eventCategories.map((item) => { const id = createId("cat"); categoryMap.set(item.id, id); return { ...item, id, builtIn: false, createdAt: now, updatedAt: now }; });
  for (const event of events) event.categoryId = event.categoryId ? categoryMap.get(event.categoryId) ?? categoryMap.values().next().value : categoryMap.values().next().value;
  const contentBlocks = payload.contentBlocks.map((item) => { const eventId = eventMap.get(item.eventId); return eventId ? { ...item, id: createId("blk"), eventId, createdAt: now, updatedAt: now } : null; }).filter((item): item is ContentBlock => Boolean(item));
  const templateMap = new Map(payload.eventTemplates.map((item) => [item.id, createId("tpl")]));
  const versionMap = new Map(payload.templateVersions.map((item) => [item.id, createId("tplv")]));
  const templateNodeMap = new Map(payload.templateNodes.map((item) => [item.id, createId("tn")]));
  const libraryMap = new Map(payload.contentLibraryItems.map((item) => [item.id, createId("lib")]));
  const contentNodeMap = new Map(payload.eventContentNodes.map((item) => [item.id, createId("node")]));
  const eventTemplates: EventTemplateRecord[] = payload.eventTemplates.map((item) => ({
    ...item,
    id: templateMap.get(item.id)!,
    name: `${item.name} · 恢复副本`,
    builtIn: false,
    draftVersionId: versionMap.get(item.draftVersionId) ?? versionMap.values().next().value ?? "",
    publishedVersionId: item.publishedVersionId ? versionMap.get(item.publishedVersionId) : undefined,
    createdAt: now,
    updatedAt: now,
  }));
  const templateVersions: TemplateVersionRecord[] = payload.templateVersions.map((item) => ({
    ...item,
    id: versionMap.get(item.id)!,
    templateId: templateMap.get(item.templateId) ?? templateMap.values().next().value ?? "",
    createdAt: now,
    updatedAt: now,
  }));
  const templateNodes: TemplateNodeRecord[] = payload.templateNodes.map((item) => ({
    ...item,
    id: templateNodeMap.get(item.id)!,
    templateVersionId: versionMap.get(item.templateVersionId) ?? versionMap.values().next().value ?? "",
    parentId: item.parentId ? templateNodeMap.get(item.parentId) ?? null : null,
    fields: item.fields.map((field) => ({ ...field, id: createId("field") })),
    config: { ...item.config },
    values: { ...item.values },
    createdAt: now,
    updatedAt: now,
  }));
  const contentLibraryItems = payload.contentLibraryItems.map((item) => ({
    ...item,
    id: libraryMap.get(item.id)!,
    parentId: item.parentId ? libraryMap.get(item.parentId) ?? null : null,
    builtIn: false,
    fields: item.fields.map((field) => ({ ...field, id: createId("field") })),
    values: { ...item.values },
    createdAt: now,
    updatedAt: now,
  }));
  for (const event of events) if (event.templateVersionId) event.templateVersionId = versionMap.get(event.templateVersionId) ?? templateVersions[0]?.id;
  const eventContentNodes = payload.eventContentNodes.map((item): EventContentNode | null => {
    const eventId = eventMap.get(item.eventId);
    if (!eventId) return null;
    return {
      ...item,
      id: contentNodeMap.get(item.id)!,
      eventId,
      templateVersionId: item.templateVersionId ? versionMap.get(item.templateVersionId) : undefined,
      templateNodeId: item.templateNodeId ? templateNodeMap.get(item.templateNodeId) : undefined,
      parentId: item.parentId ? contentNodeMap.get(item.parentId) ?? null : null,
      fields: item.fields.map((field) => ({ ...field, id: createId("field") })),
      config: { ...item.config },
      values: { ...item.values },
      selections: item.selections.map((selection) => ({ ...selection, id: createId("selection"), libraryItemId: selection.libraryItemId ? libraryMap.get(selection.libraryItemId) : undefined, overrides: { ...selection.overrides } })),
      createdAt: now,
      updatedAt: now,
    };
  }).filter((item): item is EventContentNode => Boolean(item));
  assetRefs = assetRefs.map((ref) => {
    if (ref.targetType === "contentNode" && ref.targetId) return { ...ref, targetId: contentNodeMap.get(ref.targetId) ?? ref.targetId };
    if (ref.targetType === "libraryItem" && ref.targetId) return { ...ref, targetId: libraryMap.get(ref.targetId) ?? ref.targetId };
    return ref;
  });
  const importantMap = new Map(payload.importantEvents.map((item) => [item.id, createId("important")]));
  const importantEvents: ImportantEventRecord[] = payload.importantEvents.map((item) => ({
    ...item,
    id: importantMap.get(item.id)!,
    title: item.title,
    builtIn: false,
    createdAt: now,
    updatedAt: now,
  }));
  const timelineViews: TimelineViewRecord[] = payload.timelineViews.map((item) => ({
    ...item,
    id: createId("view"),
    name: `${item.name} · 恢复副本`,
    builtIn: false,
    categoryIds: item.categoryIds.map((id) => categoryMap.get(id) ?? id),
    createdAt: now,
    updatedAt: now,
  }));
  const activityIntervals: ActivityIntervalRecord[] = payload.activityIntervals
    .map((item) => ({ ...item, id: createId("interval"), eventId: eventMap.get(item.eventId) ?? "", createdAt: now, updatedAt: now }))
    .filter((item) => Boolean(item.eventId));
  const blobs = payload.blobs.map((blob) => ({ originalId: blob.id, record: { id: assetMap.get(blob.id) ?? createId("blob"), blob: new Blob([base64ToBytes(blob.base64)], { type: blob.type }) } }));
  const firstCollection = collections[0];
  const activePresentationId = presentationMap.values().next().value ?? "preset_rainbow";
  await db.transaction("rw", [db.workspaces, db.collections, db.events, db.assets, db.assetRefs, db.presentations, db.contentRelations, db.eventCategories, db.contentBlocks, db.eventTemplates, db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes, db.importantEvents, db.timelineViews, db.activityIntervals, db.blobs, db.settings], async () => {
    const existingMarket = (await db.settings.get("life.market.v1"))?.value;
    const existingBirthday = (await db.settings.get("lifeBirthday"))?.value;
    const merged = buildMergedSettings(payload.settings, {
      collections: collectionMap, events: eventMap, assets: assetMap, important: importantMap, categories: categoryMap, templates: templateMap,
    }, { market: existingMarket, lifeBirthday: existingBirthday }, now, createId);
    for (const event of events) {
      event.personId = event.personId ? merged.personIds.get(event.personId) : undefined;
      event.studioId = event.studioId && merged.boardIds.has(event.studioId) ? event.studioId : undefined;
    }
    await db.workspaces.bulkPut(workspaces);
    await db.collections.bulkPut(collections);
    await db.events.bulkPut(events);
    await db.assets.bulkPut(assets);
    await db.assetRefs.bulkPut(assetRefs);
    await db.presentations.bulkPut(presentations);
    await db.contentRelations.bulkPut(contentRelations);
    await db.eventCategories.bulkPut(eventCategories);
    await db.contentBlocks.bulkPut(contentBlocks);
    if (eventTemplates.length) await db.eventTemplates.bulkPut(eventTemplates);
    if (templateVersions.length) await db.templateVersions.bulkPut(templateVersions);
    if (templateNodes.length) await db.templateNodes.bulkPut(templateNodes);
    if (contentLibraryItems.length) await db.contentLibraryItems.bulkPut(contentLibraryItems);
    if (eventContentNodes.length) await db.eventContentNodes.bulkPut(eventContentNodes);
    if (importantEvents.length) await db.importantEvents.bulkPut(importantEvents);
    if (timelineViews.length) await db.timelineViews.bulkPut(timelineViews);
    if (activityIntervals.length) await db.activityIntervals.bulkPut(activityIntervals);
    await db.blobs.bulkPut(blobs.map((item) => item.record));
    await db.settings.bulkPut([
      { key: "activeWorkspaceId", value: firstCollection.workspaceId },
      { key: "activeCollectionId", value: firstCollection.id },
      { key: "activePresentationId", value: activePresentationId },
      ...merged.settings,
    ]);
  });
  return {
    workspaces: workspaces.length,
    collections: collections.length,
    events: events.length,
    assets: assets.length,
    presentations: presentations.length,
    relations: contentRelations.length,
    categories: eventCategories.length,
    blocks: contentBlocks.length,
    templates: eventTemplates.length,
    templateVersions: templateVersions.length,
    templateNodes: templateNodes.length,
    libraryItems: contentLibraryItems.length,
    contentNodes: eventContentNodes.length,
    importantEvents: importantEvents.length,
    timelineViews: timelineViews.length,
    intervals: activityIntervals.length,
    attachments: blobs.length,
    attachmentBytes: payload.blobs.reduce((sum, item) => sum + item.size, 0),
  };
}
