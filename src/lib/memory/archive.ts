import type { BackupPayload } from "../../backup";
import { createId, db } from "../../db";
import { active, memoryNames, normalizeTag, validAlbumRule, type MemoryData } from "./schema";

export const memoryTables = memoryNames.map(name => db[name]);

export async function readMemory(): Promise<MemoryData> {
  const entries = await Promise.all(memoryNames.map(async name => [name, await db[name].toArray()] as const));
  return Object.fromEntries(entries) as unknown as MemoryData;
}

export async function memoryCounts() {
  const entries = await Promise.all(memoryNames.map(async name => [name, await db[name].count()] as const));
  const counts = Object.fromEntries(entries);
  return { albums: counts.albums, timelines: counts.timelines, tags: counts.tags,
    total: entries.reduce((sum, [, count]) => sum + count, 0) };
}

export async function digestBytes(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

function check(value: unknown, field: string): asserts value {
  if (!value) throw Error("记忆备份校验未通过 · " + field);
}
const text = (x: unknown): x is string => typeof x === "string" && !!x.trim();
function index<T extends { id: string }>(rows: T[], field: string) {
  check(Array.isArray(rows), field);
  const entries = new Map<string, T>();
  for (const row of rows) {
    check(text(row?.id) && !entries.has(row.id), field + " 编号缺失或重复");
    entries.set(row.id, row);
  }
  return entries;
}

export function validateMemory(p: BackupPayload) {
  const m = p.memory;
  check(m && Object.keys(m).length === memoryNames.length, "缺少记忆表或包含未知表");
  for (const name of memoryNames) {
    const rows: MemoryData[keyof MemoryData][number][] = m[name];
    index(rows, name);
    for (const row of rows) {
      check(Number.isSafeInteger(row.revision) && row.revision > 0
        && text(row.createdAt) && Number.isFinite(Date.parse(row.createdAt))
        && text(row.updatedAt) && Number.isFinite(Date.parse(row.updatedAt)), name + " 版本或时间");
      for (const key of ["deletedAt", "purgedAt", "removedAt"] as const) {
        const value = Reflect.get(row, key);
        check(value === undefined || (text(value) && Number.isFinite(Date.parse(value))), name + " 状态");
      }
      if (name !== "tags" && name !== "tagRelations")
        check("sortKey" in row && text(row.sortKey), name + " 顺序");
    }
  }
  for (const name of ["contentRelations", "eventCategories", "contentBlocks", "eventTemplates", "templateVersions", "templateNodes",
    "contentLibraryItems", "eventContentNodes", "importantEvents", "activityIntervals"] as const)
    index<{ id: string }>(p[name], name);
  check(new Set(p.settings.map(r => r.key)).size === p.settings.length, "设置键重复");
  const spaces = index(p.workspaces, "工作空间"), assets = index(p.assets, "素材");
  const columns = index(p.collections, "栏目");
  const events = index(p.events, "事件"), views = index(p.timelineViews, "视图");
  const schemes = index(p.presentations, "方案");
  const albums = index(m.albums, "相册"), timelines = index(m.timelines, "时间线"), tags = index(m.tags, "标签");
  const pair = (...ids: string[]) => JSON.stringify(ids);
  const keys = new Set<string>();
  function unique(...ids: string[]) {
    const key = pair(...ids);
    check(ids.every(text) && !keys.has(key), ids[0] + " 关系重复或编号无效");
    keys.add(key);
  }
  for (const row of [...m.albums, ...m.timelines])
    check(text(row.name) && spaces.has(row.workspaceId), "名称或所属空间");
  for (const row of m.tags) {
    check(row.scopeKey === "global" && text(row.displayName) && normalizeTag(row.displayName) === row.normalizedName, "标签名称");
    unique("tag", row.scopeKey, row.normalizedName);
  }
  const members = new Set<string>();
  for (const row of m.albumAssets) {
    unique("album", row.albumId, row.assetId);
    check(row.automatic === undefined && (row.excluded === undefined || (row.excluded === true && !!row.removedAt)), "相册排除状态");
    check(row.ruleOnly === undefined || (row.ruleOnly === true && !!row.removedAt), "相册规则记录");
    if (!active(row)) continue;
    check(albums.has(row.albumId) && assets.has(row.assetId), "相册成员");
    members.add(pair(row.albumId, row.assetId));
  }
  for (const row of m.albums) {
    check(["manual", "capture"].includes(row.sortMode), "相册排序");
    if (row.rule !== undefined) {
      check(validAlbumRule(row.rule) && row.sortMode === "capture", "相册自动收录条件");
      if (row.rule.kind === "timeline")
        check(timelines.get(row.rule.timelineId!)?.workspaceId === row.workspaceId, "相册来源时间线");
    }
    if (row.coverAssetId !== undefined && active(row)) check(members.has(pair(row.id, row.coverAssetId)), "相册封面必须是有效成员");
  }
  for (const row of m.timelines) {
    if (row.defaultViewId !== undefined) check(views.has(row.defaultViewId), "时间线视图");
    if (row.defaultPresentationId !== undefined) check(schemes.has(row.defaultPresentationId), "时间线方案");
  }
  for (const row of m.timelineEvents) {
    unique("event", row.timelineId, row.eventId);
    const line = timelines.get(row.timelineId), event = events.get(row.eventId);
    if (!active(row)) continue;
    const column = event?.collectionId ? columns.get(event.collectionId) : undefined;
    check(line && event && (event.workspaceId ?? column?.workspaceId) === line.workspaceId
      && (!event.collectionId || column?.workspaceId === line.workspaceId), "时间线事件或所属空间");
  }
  for (const row of m.timelineAlbums) {
    unique("timeline", row.timelineId, row.albumId);
    const line = timelines.get(row.timelineId), album = albums.get(row.albumId);
    if (active(row)) check(line && album && line.workspaceId === album.workspaceId, "时间线相册或所属空间");
  }
  const targets = { asset: assets, event: events, album: albums, timeline: timelines };
  for (const row of m.tagRelations) {
    unique("label", row.tagId, row.targetType, row.targetId);
    check(Object.prototype.hasOwnProperty.call(targets, row.targetType), "标签类型");
    if (active(row)) check(tags.has(row.tagId) && targets[row.targetType].has(row.targetId), "标签目标");
  }
  for (const row of index(p.assetRefs, "素材关系").values()) {
    if (!("directKey" in row)) continue;
    check(JSON.stringify(row.directKey) === pair(row.eventId, row.assetId) && (!row.targetType || row.targetType === "event")
      && (!row.targetId || row.targetId === row.eventId) && events.has(row.eventId) && assets.has(row.assetId), "直接素材键");
    unique("direct", row.eventId, row.assetId);
  }
  const blobs = index(p.blobs, "原件");
  for (const [id, asset] of assets) {
    const blob = blobs.get(id);
    check(blob && (asset.size === undefined || asset.size === blob.size), "缺少原件或大小不符 " + id);
    if ("contentHash" in asset) check(asset.contentHash === blob.sha256, "原件摘要不符 " + id);
  }
}

type Mappings = Record<"spaces" | "events" | "assets" | "views" | "schemes", Map<string, string>>;
function remap(m: MemoryData, maps: Mappings, existing: MemoryData["tags"]) {
  const ids = (rows: {id:string}[], prefix: string) => new Map(rows.map(row => [row.id, createId(prefix)]));
  const albums = ids(m.albums, "album"), timelines = ids(m.timelines, "timeline"), tags = ids(m.tags, "tag");
  // Missing endpoints on tombstones get stable, isolated IDs, never a local namesake.
  const missing = new Map<Map<string, string>, Map<string, string>>();
  function lookup(map: Map<string, string>, id: string) {
    if (map.has(id)) return map.get(id)!;
    const prior = missing.get(map) ?? new Map<string, string>();
    missing.set(map, prior);
    if (!prior.has(id)) prior.set(id, createId("missing"));
    return prior.get(id)!;
  }
  const names = new Set(existing.map(t => t.normalizedName));
  const targets = { asset: maps.assets, event: maps.events, timeline: timelines, album: albums };
  return {
    albums: m.albums.map(a => ({ ...a, id: albums.get(a.id)!, workspaceId: maps.spaces.get(a.workspaceId)!,
      rule: a.rule?.kind === "timeline" ? {...a.rule, timelineId: lookup(timelines,a.rule.timelineId!)} : a.rule,
      coverAssetId: a.coverAssetId ? lookup(maps.assets, a.coverAssetId) : undefined })),
    timelines: m.timelines.map(t => ({ ...t, id: timelines.get(t.id)!, workspaceId: maps.spaces.get(t.workspaceId)!,
      defaultViewId: t.defaultViewId ? maps.views.get(t.defaultViewId) : undefined,
      defaultPresentationId: t.defaultPresentationId ? maps.schemes.get(t.defaultPresentationId) : undefined })),
    tags: m.tags.map(t => {
      let displayName = t.displayName;
      for (let n = 1; names.has(normalizeTag(displayName)); n++) displayName = t.displayName + " · 恢复 " + n;
      const normalizedName = normalizeTag(displayName);
      names.add(normalizedName);
      return { ...t, id: tags.get(t.id)!, displayName, normalizedName };
    }),
    albumAssets: m.albumAssets.map(r => ({ ...r, id: createId("member"), albumId: lookup(albums,r.albumId), assetId: lookup(maps.assets,r.assetId) })),
    timelineEvents: m.timelineEvents.map(r => ({ ...r, id: createId("member"), timelineId: lookup(timelines,r.timelineId), eventId: lookup(maps.events,r.eventId) })),
    timelineAlbums: m.timelineAlbums.map(r => ({ ...r, id: createId("member"), timelineId: lookup(timelines,r.timelineId), albumId: lookup(albums,r.albumId) })),
    tagRelations: m.tagRelations.map(r => ({ ...r, id: createId("label"), tagId: lookup(tags,r.tagId), targetId: lookup(targets[r.targetType],r.targetId) })),
  } satisfies MemoryData;
}

// Called inside the same write transaction as the original files and K69.
export async function restoreMemory(memory?: MemoryData, maps?: Mappings) {
  if (!maps) {
    if (!memory && (await memoryCounts()).total) throw Error("旧版备份缺少记忆表，本机已有相册、时间线或关联，请改用追加恢复。");
    if (memory) await Promise.all(memoryTables.map(t => t.clear()));
  }
  if (!memory) return;
  const data = maps ? remap(memory, maps, await db.tags.toArray()) : memory;
  for (const name of memoryNames) if (data[name].length) await db.table(name).bulkAdd(data[name]);
}
