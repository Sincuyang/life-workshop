import { digestBytes, memoryTables, readMemory, restoreMemory, validateMemory } from "./lib/memory/archive";
import type { EventAsset, MemoryData } from "./lib/memory/schema";
import { capturePortable, samePortableData, portableStats, portableTables, preparePortable, remapPortable, transferPrefix, validatePortable, withTransferLock } from "./lib/portableWorkspace";
import { createId, db } from "./db";
import { buildMergedSettings } from "./lib/mergeSettings";
import type { ActivityIntervalRecord, AssetRecord, AssetReference, BlobRecord, CollectionRecord, ContentBlock, ContentLibraryItemRecord, ContentRelation, EventCategoryRecord, EventContentNode, EventTemplateRecord, ImportantEventRecord, PresentationRecord, SettingRecord, TemplateNodeRecord, TemplateVersionRecord, TimelineEvent, TimelineViewRecord, WorkspaceRecord } from "./types";

export const BACKUP_FORMAT = "life-workshop.full-backup";
export const BACKUP_VERSION = 7;

interface BackupBlob {
  id: string;
  type: string;
  size: number;
  base64: string;
  sha256?: string;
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
  memory?: MemoryData;
  portableWorkspace?: SettingRecord[];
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
  albums: number;
  timelines: number;
  tags: number;
  memoryLinks: number;
  recipes: number;
  arrangements: number;
  themes: number;
  memberships: number;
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
    albums: payload.memory?.albums.length ?? 0,
    timelines: payload.memory?.timelines.length ?? 0,
    tags: payload.memory?.tags.length ?? 0,
    memoryLinks: payload.memory ? payload.memory.albumAssets.length + payload.memory.timelineAlbums.length
      + payload.memory.timelineEvents.length + payload.memory.tagRelations.length : 0,
    ...portableStats(payload.portableWorkspace),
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
  return withTransferLock(createSnapshot);
}

async function createSnapshot() {
  const portableWorkspace = await capturePortable();
  const [workspaces, collections, events, assets, assetRefs, presentations, contentRelations, eventCategories, contentBlocks, eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventContentNodes, importantEvents, timelineViews, activityIntervals, blobRecords, settings, memory] = await db.transaction("r", db.tables, () => Promise.all([
    db.workspaces.toArray(), db.collections.toArray(), db.events.toArray(), db.assets.toArray(), db.assetRefs.toArray(), db.presentations.toArray(), db.contentRelations.toArray(), db.eventCategories.toArray(), db.contentBlocks.toArray(), db.eventTemplates.toArray(), db.templateVersions.toArray(), db.templateNodes.toArray(), db.contentLibraryItems.toArray(), db.eventContentNodes.toArray(), db.importantEvents.toArray(), db.timelineViews.toArray(), db.activityIntervals.toArray(), db.blobs.toArray(), db.settings.toArray(), readMemory(),
  ]));
  if (!samePortableData(portableWorkspace, await capturePortable())) throw Error("扩展数据已变化，请重新导出。");
  const blobs: BackupBlob[] = [];
  for (const record of blobRecords) {
    const bytes = new Uint8Array(await record.blob.arrayBuffer());
    blobs.push({ id: record.id, type: record.blob.type, size: record.blob.size, sha256: await digestBytes(bytes), base64: bytesToBase64(bytes) });
  }
  const payload: BackupPayload = { memory, portableWorkspace, workspaces, collections, events, assets, assetRefs, presentations, contentRelations, eventCategories, contentBlocks, eventTemplates, templateVersions, templateNodes, contentLibraryItems, eventContentNodes, importantEvents, timelineViews, activityIntervals, blobs, settings };
  await foldLegacySettings(payload);
  validateMemory(payload);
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

// Old clients stored incoming virtual rows in settings. Preserve them in the
// backup without altering the local DB or silently picking a conflicting copy.
async function foldLegacySettings(payload: BackupPayload) {
  if (payload.settings.some(s => typeof s?.key !== "string")) throw Error("备份包含异常设置键，请重新导出。");
  const legacy = payload.settings.filter(s => s.key.startsWith(transferPrefix));
  if (!legacy.length) return;
  await validatePortable(legacy);
  const grouped = new Map(payload.portableWorkspace?.map(row => [row.key, row]));
  for (const row of legacy) {
    const live = grouped.get(row.key);
    if (live && !samePortableData(live.value, row.value))
      throw Error("旧版同步缓存与本机工作流、编排或探索记录冲突。请在云同步中心连接原目标并启用扩展同步，核对两端版本后再导出。");
    grouped.set(row.key, row);
  }
  payload.settings = payload.settings.filter(s => !s.key.startsWith(transferPrefix));
  payload.portableWorkspace = [...grouped.values()];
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
  if (![1, 2, 3, 4, 5, 6, BACKUP_VERSION].includes(candidate.formatVersion)) throw new Error(`当前版本不支持备份格式 v${candidate.formatVersion}。`);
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
  if (payload.portableWorkspace !== undefined) await validatePortable(payload.portableWorkspace);
  if (candidate.formatVersion < 7) {
    const files = new Map(payload.blobs.map(b => [b.id, b]));
    if (files.size !== payload.blobs.length || payload.assets.some(a => !files.has(a.id))
      || payload.blobs.some(b => base64ToBytes(b.base64).length !== b.size))
      throw Error("旧版备份缺少原件或包含异常附件，请保留原文件并核对。");
  }
  if (candidate.formatVersion >= 6 && (!Array.isArray(payload.portableWorkspace)
    || payload.settings.some(s => typeof s?.key !== "string" || s.key.startsWith(transferPrefix))
    || [rawPayload.eventTemplates, rawPayload.templateVersions, rawPayload.templateNodes, rawPayload.contentLibraryItems,
      rawPayload.eventContentNodes, rawPayload.importantEvents, rawPayload.timelineViews, rawPayload.activityIntervals].some(v => !validArray(v))))
    throw Error("v" + candidate.formatVersion + " 备份缺少完整扩展数据或包含异常设置键。");
  if (candidate.formatVersion === BACKUP_VERSION) {
    if (candidate.checksumAlgorithm !== "SHA-256") throw Error("备份摘要算法不受支持。");
    validateMemory(payload);
    for (const blob of payload.blobs) {
      const bytes = base64ToBytes(blob.base64);
      if (typeof blob.type !== "string" || bytes.length !== blob.size || await digestBytes(bytes) !== blob.sha256)
        throw Error("备份原件校验不匹配 · " + blob.id);
    }
  } else if (payload.memory !== undefined) throw Error("旧版备份不得夹带记忆表。");
  await foldLegacySettings(payload);
  candidate.payload = payload;
  candidate.stats = statsOf(payload);
  return candidate;
}

export async function restoreBackup(backup: BackupPackage, mode: "merge" | "replace") {
  // Recheck the exact immutable v7 image used for the write, including per-file digests.
  const verified = backup.formatVersion === BACKUP_VERSION ? await inspectBackupText(JSON.stringify(backup)) : backup;
  if (verified.formatVersion !== BACKUP_VERSION && verified.payload.memory !== undefined) throw Error("备份版本与记忆表不一致。");
  return withTransferLock(() => applyBackup(verified, mode));
}

async function applyBackup(backup: BackupPackage, mode: "merge" | "replace") {
  const payload = backup.payload;
  if (backup.formatVersion >= 6 && !Array.isArray(payload.portableWorkspace))
    throw Error("备份缺少完整扩展数据。");
  if (payload.portableWorkspace !== undefined) await validatePortable(payload.portableWorkspace);
  if (mode === "replace") {
    const before = await capturePortable();
    const pending = (await db.settings.toArray()).filter(row => row.key.startsWith(transferPrefix));
    if (backup.formatVersion < 6 && (before.length || pending.length))
      throw Error("旧版备份没有工作流、时间编排及 Explore 数据。为保留本机内容，请改用追加恢复。");
    const transaction = await preparePortable(payload.portableWorkspace ?? [], before, mode);
    await transaction(apply => db.transaction("rw", [...memoryTables, ...portableTables, db.workspaces, db.collections, db.events, db.assets, db.assetRefs, db.presentations, db.contentRelations, db.eventCategories, db.contentBlocks, db.eventTemplates, db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes, db.importantEvents, db.timelineViews, db.activityIntervals, db.blobs, db.settings], async () => {
      await restoreMemory(payload.memory);
      const current = (await db.settings.toArray()).filter(row => row.key.startsWith(transferPrefix));
      if (!samePortableData(current, pending))
        throw Error("旧版同步缓存已变化，请重新检查备份。");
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
      await apply();
    }));
    return backup.stats;
  }

  const knownAssets = new Set(payload.assets.map(a => a.id));
  if (payload.blobs.some(b => !knownAssets.has(b.id))) throw Error("存在缺少素材记录的原件，无法安全换号。请保留原备份并核对。");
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
    const owner = workspaceMap.get(item.workspaceId ?? "");
    const column = collectionMap.get(item.collectionId ?? "");
    // Workspace-level legacy events have no column. Keep that scope when
    // assigning new IDs, even if the first column belongs to another workspace.
    return { ...item, id, workspaceId: owner ?? collections.find(c => c.id === column)?.workspaceId ?? workspaces[0].id,
      collectionId: owner && !item.collectionId ? undefined : column ?? collections[0].id, createdAt: now, updatedAt: now };
  });
  const assets = payload.assets.map((item) => {
    const id = createId("asset"); assetMap.set(item.id, id);
    return { ...item, id, eventId: item.eventId ? eventMap.get(item.eventId) : undefined, createdAt: now, updatedAt: now };
  });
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
  const fieldMap = new Map<string, string>();
  for (const row of [...payload.templateNodes, ...payload.contentLibraryItems, ...payload.eventContentNodes])
    for (const field of row.fields) if (!fieldMap.has(field.id)) fieldMap.set(field.id, createId("field"));
  const values = (input: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(input).map(([k, v]) => [fieldMap.get(k) ?? k, v]));
  const config = (input: TemplateNodeRecord["config"]) => input.libraryGroupId
    ? { ...input, libraryGroupId: libraryMap.get(input.libraryGroupId) ?? createId("missing") } : { ...input };
  const eventTemplates: EventTemplateRecord[] = payload.eventTemplates.map((item) => ({
    ...item,
    id: templateMap.get(item.id)!,
    categoryId: item.categoryId ? categoryMap.get(item.categoryId) : undefined,
    name: `${item.name} · 恢复副本`,
    builtIn: false,
    draftVersionId: versionMap.get(item.draftVersionId) ?? createId("missing"),
    publishedVersionId: item.publishedVersionId ? versionMap.get(item.publishedVersionId) : undefined,
    createdAt: now,
    updatedAt: now,
  }));
  const templateVersions: TemplateVersionRecord[] = payload.templateVersions.map((item) => ({
    ...item,
    id: versionMap.get(item.id)!,
    templateId: templateMap.get(item.templateId) ?? createId("missing"),
    createdAt: now,
    updatedAt: now,
  }));
  const templateNodes: TemplateNodeRecord[] = payload.templateNodes.map((item) => ({
    ...item,
    id: templateNodeMap.get(item.id)!,
    templateVersionId: versionMap.get(item.templateVersionId) ?? createId("missing"),
    parentId: item.parentId ? templateNodeMap.get(item.parentId) ?? null : null,
    fields: item.fields.map((field) => ({ ...field, id: fieldMap.get(field.id)! })),
    config: config(item.config),
    values: values(item.values),
    createdAt: now,
    updatedAt: now,
  }));
  const contentLibraryItems = payload.contentLibraryItems.map((item) => ({
    ...item,
    id: libraryMap.get(item.id)!,
    parentId: item.parentId ? libraryMap.get(item.parentId) ?? null : null,
    builtIn: false,
    fields: item.fields.map((field) => ({ ...field, id: fieldMap.get(field.id)! })),
    values: values(item.values),
    createdAt: now,
    updatedAt: now,
  }));
  for (const event of events) if (event.templateVersionId) event.templateVersionId = versionMap.get(event.templateVersionId);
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
      fields: item.fields.map((field) => ({ ...field, id: fieldMap.get(field.id)! })),
      config: config(item.config),
      values: values(item.values),
      selections: item.selections.map((selection) => ({ ...selection, id: createId("selection"), libraryItemId: selection.libraryItemId ? libraryMap.get(selection.libraryItemId) : undefined, overrides: values(selection.overrides) })),
      createdAt: now,
      updatedAt: now,
    };
  }).filter((item): item is EventContentNode => Boolean(item));
  const nodeEvents = new Map(eventContentNodes.map(node => [node.id, node.eventId]));
  const assetRefs = payload.assetRefs.map((ref: EventAsset): AssetReference | null => {
    const assetId = assetMap.get(ref.assetId);
    if (!assetId) return null;
    const copy = { ...ref, id: createId("ref"), assetId, createdAt: now };
    delete copy.directKey;
    if (ref.targetType === "libraryItem") {
      const targetId = libraryMap.get(ref.targetId ?? "");
      return targetId ? { ...copy, targetId, eventId: "" } : null;
    }
    const eventId = eventMap.get(ref.eventId);
    if (!eventId) return null;
    if (ref.targetType === "contentNode") {
      const targetId = contentNodeMap.get(ref.targetId ?? "");
      return targetId && nodeEvents.get(targetId) === eventId ? { ...copy, targetId, eventId } : null;
    }
    if ((ref.targetType && ref.targetType !== "event") || (ref.targetId && ref.targetId !== ref.eventId)) return null;
    if (ref.directKey) copy.directKey = [eventId, assetId];
    return { ...copy, eventId, ...(ref.targetId && { targetId: eventId }) };
  }).filter((item): item is AssetReference => Boolean(item));
  const importantMap = new Map(payload.importantEvents.map((item) => [item.id, createId("important")]));
  const importantEvents: ImportantEventRecord[] = payload.importantEvents.map((item) => ({
    ...item,
    id: importantMap.get(item.id)!,
    title: item.title,
    builtIn: false,
    createdAt: now,
    updatedAt: now,
  }));
  // A copied scheme must point only at IDs in the new workspace, including
  // filters and per-event art patches. Never mutate the imported package.
  for (const presentation of presentations) {
    if (!presentation.display) continue;
    const d = structuredClone(presentation.display);
    const remapEvent = (id: string) => eventMap.get(id) ?? importantMap.get(id);
    if (d.background?.type === "image") d.background.imageAssetId = assetMap.get(d.background.imageAssetId) ?? "";
    if (d.art) {
      d.art.photo = assetMap.get(d.art.photo) ?? "";
      if (d.art.node?.asset) d.art.node.asset = assetMap.get(d.art.node.asset);
      d.art.overrides = Object.fromEntries(Object.entries(d.art.overrides ?? {}).flatMap(([old, patch]) => {
        const key = remapEvent(old);
        if (patch.asset) patch.asset = assetMap.get(patch.asset);
        return key ? [[key, patch]] : [];
      }));
    }
    if (d.content) {
      d.content.categoryIds = d.content.categoryIds.map(id => categoryMap.get(id) ?? createId("missing"));
      d.content.eventIds = d.content.eventIds.map(id => remapEvent(id) ?? createId("missing"));
    }
    presentation.display = d;
  }
  const viewMap = new Map(payload.timelineViews.map(item => [item.id, createId("view")]));
  const timelineViews: TimelineViewRecord[] = payload.timelineViews.map((item) => ({
    ...item,
    id: viewMap.get(item.id)!,
    name: `${item.name} · 恢复副本`,
    builtIn: false,
    categoryIds: item.categoryIds.map((id) => categoryMap.get(id) ?? createId("missing")),
    createdAt: now,
    updatedAt: now,
  }));
  const activityIntervals: ActivityIntervalRecord[] = payload.activityIntervals
    .map((item) => ({ ...item, id: createId("interval"), eventId: eventMap.get(item.eventId) ?? "", createdAt: now, updatedAt: now }))
    .filter((item) => Boolean(item.eventId));
  const blobs = payload.blobs.map((blob) => ({ originalId: blob.id, record: { id: assetMap.get(blob.id)!, blob: new Blob([base64ToBytes(blob.base64)], { type: blob.type }) } }));
  const firstCollection = collections[0];
  const activePresentationId = presentationMap.values().next().value ?? "preset_rainbow";
  const extensions = await remapPortable(payload.portableWorkspace ?? [], {
    workspaces: new Map(workspaceMap), collections: new Map(collectionMap), library: new Map(libraryMap),
    events: new Map(eventMap), assets: new Map(assetMap), plans: new Map(importantMap), presentations: new Map(presentationMap),
  });
  const transaction = await preparePortable(extensions, [], mode);
  await transaction(apply => db.transaction("rw", [...memoryTables, ...portableTables, db.workspaces, db.collections, db.events, db.assets, db.assetRefs, db.presentations, db.contentRelations, db.eventCategories, db.contentBlocks, db.eventTemplates, db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes, db.importantEvents, db.timelineViews, db.activityIntervals, db.blobs, db.settings], async () => {
    const existingMarket = (await db.settings.get("life.market.v1"))?.value;
    const existingBirthday = (await db.settings.get("lifeBirthday"))?.value;
    const merged = buildMergedSettings(payload.settings, {
      collections: collectionMap, events: eventMap, assets: assetMap, important: importantMap, categories: categoryMap, templates: templateMap,
      libraryItems: libraryMap,
    }, { market: existingMarket, lifeBirthday: existingBirthday }, now, createId);
    for (const event of events) {
      event.personId = event.personId ? merged.personIds.get(event.personId) : undefined;
      event.studioId = event.studioId && merged.boardIds.has(event.studioId) ? event.studioId : undefined;
    }
    await restoreMemory(payload.memory, { spaces: workspaceMap, events: eventMap, assets: assetMap, views: viewMap, schemes: presentationMap });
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
    await apply();
  }));
  return {
    ...statsOf(payload),
    ...portableStats(extensions),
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
