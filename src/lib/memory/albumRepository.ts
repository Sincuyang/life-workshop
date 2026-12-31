import { createId, db } from "../../db";
import { active, matchesAlbumRule, validAlbumRule, type Album, type AlbumAsset, type AlbumRule, type MediaAsset, type Timeline } from "./schema";
import { hiddenEvent } from "../eventPolicy";
import { directReference } from "./usage";
import type { TimelineEvent } from "../../types";

export type Container = Album | Timeline;
export type Info = { name: string; description?: string; rule?: AlbumRule };
type Stamped = Pick<Album, "id" | "revision" | "createdAt" | "updatedAt">;
type Status = { deletedAt?: string; purgedAt?: string; removedAt?: string };
export function stamp(prefix: string) {
  const now = new Date().toISOString();
  return { id: createId(prefix), revision: 1, createdAt: now, updatedAt: now };
}
export function revise<T extends Stamped>(row: T, patch: Partial<T>): T {
  return { ...row, ...patch, updatedAt: new Date().toISOString(), revision: row.revision + 1 };
}
export function valid<T>(row: T | undefined): row is T {
  return !!row && active(row as Status);
}
export function named(info: Info) {
  const name = info.name.trim(), description = info.description?.trim();
  if (!name || name.length > 80 || (description?.length ?? 0) > 500)
    throw Error("请输入 1–80 个字符的名称，简介最多 500 字。");
  return { name, description };
}
export function requireCurrent<T extends Stamped>(rows: T[], expected: T, includeTrash = false): T {
  const row = rows.find(item => item.id === expected.id);
  if (!row || (!includeTrash && !valid(row))) throw Error("该项目在当前工作空间中不可用。");
  if (row.revision !== expected.revision) throw Error("项目已更新，请核对后重试。");
  return row;
}
type Ordered = { sortKey: string; id: string };
const cmp = (a: string, b: string) => a === b ? 0 : a < b ? -1 : 1;
export const byOrder = (a: Ordered, b: Ordered) => cmp(a.sortKey, b.sortKey) || cmp(a.id, b.id);
const key = (n: number) => String(n).padStart(12, "0");
export function after(rows: Ordered[]) {
  const last = rows.reduce((max, row) => row.sortKey > max ? row.sortKey : max, "");
  const next = key(Number(last) + 1);
  return /^\d*$/.test(last) && next > last ? next : last + "~";
}
export function reorder<T extends Ordered & Stamped>(rows: T[], id: string, delta: -1 | 1) {
  const ordered = [...rows].sort(byOrder);
  const index = ordered.findIndex(row => row.id === id);
  if (index < 0 || !ordered[index + delta]) throw Error("当前顺序已变化，请重新选择。");
  ordered.splice(index + delta, 0, ...ordered.splice(index, 1));
  return ordered.flatMap((row, i) => row.sortKey === key(i + 1) ? [] : [revise(row, { sortKey: key(i + 1) } as Partial<T>)]);
}

// Reads and writes resolve the same endpoints. Only metadata and Blob primary keys
// are needed here. No file decoding, store updates or networking under the lock.
const tables = [db.workspaces, db.settings, db.collections, db.assets, db.blobs, db.events, db.albums,
  db.timelines, db.albumAssets, db.timelineAlbums, db.timelineEvents, db.tags, db.tagRelations,
  db.assetRefs, db.eventContentNodes];

// Snapshots and live albums share endpoint checks. Never follow a library option
// or an attachment whose content node belongs to a different event.
export async function mediaByEvent(events: TimelineEvent[], originals: MediaAsset[]) {
  const ids = events.map(e => e.id);
  const assigned = new Map(events.map(e => [e.id, new Set<string>()]));
  if (!ids.length) return assigned;
  const [refs, nodes] = await Promise.all([
    db.assetRefs.where("eventId").anyOf(ids).toArray(),
    db.eventContentNodes.where("eventId").anyOf(ids).toArray(),
  ]);
  const owners = new Map(nodes.filter(valid).map(n => [n.id,n.eventId]));
  for (const event of events) if (event.coverAssetId) assigned.get(event.id)?.add(event.coverAssetId);
  for (const ref of refs.filter(valid)) {
    if (directReference(ref) || (ref.targetType === "contentNode" && ref.targetId && owners.get(ref.targetId) === ref.eventId))
      assigned.get(ref.eventId)?.add(ref.assetId);
  }
  for (const asset of originals) if (asset.eventId) assigned.get(asset.eventId)?.add(asset.id);
  return assigned;
}

async function projectMembers(albums: Album[], timelines: Timeline[], entries: import("./schema").TimelineEventLink[],
  originals: MediaAsset[], events: TimelineEvent[], saved: AlbumAsset[]) {
  const dynamic = albums.filter(a => active(a) && a.rule && validAlbumRule(a.rule));
  if (!dynamic.length) return saved;
  const live = new Set(timelines.filter(valid).map(t => t.id));
  const lines = new Set(dynamic.flatMap(a => a.rule?.timelineId && live.has(a.rule.timelineId) ? [a.rule.timelineId] : []));
  const links = entries.filter(m => active(m) && lines.has(m.timelineId));
  const wanted = new Set(links.map(m => m.eventId));
  const files = await mediaByEvent(events.filter(e => wanted.has(e.id) && !hiddenEvent(e)), originals);
  const byLine = new Map<string,Set<string>>();
  for (const link of links) {
    let assets = byLine.get(link.timelineId);
    if (!assets) byLine.set(link.timelineId, assets = new Set());
    files.get(link.eventId)?.forEach(id => assets.add(id));
  }
  const rows = [...saved];
  const positions = new Map<string,Map<string,number>>();
  saved.forEach((m,i) => {
    let index = positions.get(m.albumId);
    if (!index) positions.set(m.albumId, index = new Map());
    index.set(m.assetId,i);
  });
  for (const album of dynamic) {
    const rule = album.rule!;
    const line = rule.timelineId ? byLine.get(rule.timelineId) : undefined;
    for (const asset of originals) {
      if (rule.kind === "timeline" ? !line?.has(asset.id) : !matchesAlbumRule(asset,rule)) continue;
      const i = positions.get(album.id)?.get(asset.id);
      const prior = i === undefined ? undefined : saved[i];
      if (prior && (active(prior) || prior.excluded || prior.deletedAt || prior.purgedAt)) continue;
      // A prior removed manual link still owns the unique pair. Reuse its primary
      // key when the user next pins/excludes the photo, never write a virtual ID.
      const projected: AlbumAsset = { id: prior?.id ?? JSON.stringify([album.id,asset.id]), ruleOnly:prior?.ruleOnly,
        albumId:album.id, assetId:asset.id, revision:prior?.revision ?? 0, automatic:true,
        createdAt:prior?.createdAt ?? album.createdAt, updatedAt:album.updatedAt, sortKey:prior?.sortKey ?? "0" };
      if (i === undefined) rows.push(projected);
      else rows[i] = projected;
    }
  }
  return rows;
}
async function scoped(space: string) {
  const [workspace, current] = await Promise.all([db.workspaces.get(space), db.settings.get("activeWorkspaceId")]);
  if (!valid(workspace) || (current?.value && current.value !== space))
    throw Error("工作空间已切换，请重新打开相册。");
  const [columns, allEvents, assets, files, albums, timelines, tags] = await Promise.all([
    db.collections.where("workspaceId").equals(space).toArray(), db.events.toArray(),
    db.assets.toArray(), db.blobs.toCollection().primaryKeys(),
    db.albums.where("[workspaceId+sortKey]").between([space, ""], [space, []]).toArray(),
    db.timelines.where("[workspaceId+sortKey]").between([space, ""], [space, []]).toArray(),
    db.tags.toArray(),
  ]);
  const columnIds = new Set(columns.filter(valid).map(row => row.id));
  const events = allEvents.filter(row => valid(row) && (!row.workspaceId || row.workspaceId === space)
    && (row.collectionId ? columnIds.has(row.collectionId) : row.workspaceId === space));
  const fileIds = new Set(files);
  const originals = assets.filter(asset => valid(asset) && fileIds.has(asset.id));
  const currentAlbums = albums.filter(a => !a.purgedAt).sort(byOrder);
  const currentLines = timelines.filter(t => !t.purgedAt).sort(byOrder);
  const albumIds = currentAlbums.map(a => a.id), lineIds = currentLines.map(t => t.id);
  const [members, entries, bindings, labels] = await Promise.all([
    db.albumAssets.where("[albumId+sortKey]").inAnyRange(albumIds.map(id => [[id, ""], [id, []]])).toArray(),
    db.timelineEvents.where("[timelineId+sortKey]").inAnyRange(lineIds.map(id => [[id, ""], [id, []]])).toArray(),
    db.timelineAlbums.where("[timelineId+sortKey]").inAnyRange(lineIds.map(id => [[id, ""], [id, []]])).toArray(),
    db.tagRelations.where("[targetType+targetId]").anyOf([
      ...albumIds.map(id => ["album", id]), ...lineIds.map(id => ["timeline", id]),
    ]).toArray(),
  ]);
  return { space, albums: currentAlbums, timelines: currentLines, originals, events,
    members: await projectMembers(currentAlbums,currentLines,entries,originals,events,members),
    entries, bindings, labels, tags: tags.filter(valid), workspaceName: workspace.name };
}
export type Shelf = Awaited<ReturnType<typeof scoped>>;
export const readShelf = (space: string) => db.transaction("r", tables, () => scoped(space));
// Legacy callers can still request an attachment snapshot. All rule-aware reads
// now require the same owner/attachment transaction, even for a metadata edit.
export function writeShelf<T>(space: string, task: (data: Shelf) => Promise<T>, _snapshot = false) {
  return db.transaction("rw", tables,
    async () => task(await scoped(space)));
}
export function albumPhotos(data: Shelf, album: Album) {
  const byId = new Map(data.originals.map(a => [a.id, a]));
  const photos = data.members.filter(m => m.albumId === album.id && active(m) && valid(album))
    .sort(byOrder).flatMap(link => {
      const asset = byId.get(link.assetId);
      return asset ? [{link, asset}] : [];
    });
  if (album.sortMode === "capture") photos.sort((a,b) => cmp(a.asset.captureDay || "~", b.asset.captureDay || "~") || byOrder(a.link,b.link));
  return photos;
}
export function coverOf(data: Shelf, album: Album): MediaAsset | undefined {
  const photos = albumPhotos(data, album);
  return (photos.find(p => p.asset.id === album.coverAssetId) ?? photos[0])?.asset;
}

function explicit(link: AlbumAsset) {
  const {automatic, ...row} = link;
  return automatic && !link.revision ? {...row, ...stamp("album_asset")} : row;
}
function albumSettings(data: Shelf, info: Info, mode: Album["sortMode"]) {
  const rule = info.rule;
  if (rule !== undefined && !validAlbumRule(rule)) throw Error("请检查相册条件及起止日期。");
  if (rule?.kind === "timeline" && !data.timelines.some(t => t.id === rule.timelineId && active(t)))
    throw Error("请在当前工作空间选择有效的时间线。");
  return { ...named(info), rule, sortMode:rule ? "capture" as const : mode };
}
export async function insertMembers(data: Shelf, album: Album, ids: string[]) {
  const available = new Set(data.originals.map(a => a.id));
  const rows = data.members.filter(m => m.albumId === album.id);
  const previous = new Map(rows.map(m => [m.assetId, m]));
  const updates: AlbumAsset[] = [];
  let sortKey = after(rows);
  for (const assetId of new Set(ids)) {
    if (!available.has(assetId)) throw Error("所选素材不可用，请检查后重试。");
    const old = previous.get(assetId);
    if (old && active(old)) continue;
    if (old?.purgedAt || old?.deletedAt) throw Error("该项目已失效。");
    updates.push(old ? revise(old, { removedAt: undefined, excluded:undefined, ruleOnly:undefined, sortKey })
      : { ...stamp("album_asset"), albumId: album.id, assetId, sortKey });
    sortKey = after([updates[updates.length - 1]]);
  }
  if (updates.length) await db.albumAssets.bulkPut(updates);
  return updates.length;
}
export async function insertAlbum(data: Shelf, info: Info, ids: string[], mode: Album["sortMode"] = "manual") {
  const album: Album = { ...stamp("album"), ...albumSettings(data,info,mode), workspaceId: data.space,
    sortKey: after(data.albums) };
  await db.albums.add(album);
  await insertMembers(data, album, ids);
  return album;
}
export const createAlbum = (space: string, info: Info, ids: string[] = [], mode?: Album["sortMode"]) =>
  writeShelf(space, data => insertAlbum(data, info, ids, mode));
export const editAlbum = (space: string, album: Album, info: Info, sortMode: Album["sortMode"]) =>
  writeShelf(space, async data => db.albums.put(revise(requireCurrent(data.albums, album), albumSettings(data,info,sortMode))));
export const addAssets = (space: string, albumId: string, ids: string[]) => writeShelf(space, async data => {
  const album = data.albums.find(a => a.id === albumId);
  if (!valid(album)) throw Error("相册不可用。");
  const count = await insertMembers(data, album, ids);
  if (count) await db.albums.put(revise(album, {}));
  return count;
});
export const removeAsset = (space: string, albumId: string, assetId: string) => writeShelf(space, async data => {
  const album = data.albums.find(a => a.id === albumId);
  const link = data.members.find(m => m.albumId === albumId && m.assetId === assetId);
  if (!album || (album.rule && !active(album))) throw Error("相册不可用。");
  if (!valid(link)) return;
  await db.albumAssets.put(revise(explicit(link), {removedAt: new Date().toISOString(),
    excluded:album.rule ? true : undefined, ruleOnly:link.automatic && !link.revision ? true : link.ruleOnly}));
  await db.albums.put(revise(album, album.coverAssetId === assetId ? {coverAssetId: undefined} : {}));
});
export const setCover = (space: string, album: Album, assetId: string) => writeShelf(space, async data => {
  const row = requireCurrent(data.albums, album);
  const photo = albumPhotos(data,row).find(entry => entry.asset.id === assetId);
  if (!photo) throw Error("请从有效成员中选择封面。");
  if (photo.link.automatic) await db.albumAssets.put(revise(explicit(photo.link), {ruleOnly:undefined}));
  if (row.coverAssetId !== assetId) await db.albums.put(revise(row,{coverAssetId:assetId}));
});
export const moveAsset = (space: string, album: Album, linkId: string, delta: -1 | 1) => writeShelf(space, async data => {
  const row = requireCurrent(data.albums, album);
  if (row.rule || row.sortMode !== "manual") throw Error("请先切换为手动排序。");
  await db.albumAssets.bulkPut(reorder(albumPhotos(data,row).map(item => item.link), linkId, delta));
  await db.albums.put(revise(row,{}));
});
export const trashAlbum = (space: string, album: Album) => writeShelf(space, async data => {
  await db.albums.put(revise(requireCurrent(data.albums, album), { deletedAt: new Date().toISOString() }));
});
export function excludedPhotos(data:Shelf, album:Album) {
  const excluded = new Set(data.members.filter(link => link.albumId === album.id && link.excluded &&
    link.removedAt && !link.purgedAt && !link.deletedAt).map(link => link.assetId));
  return data.originals.filter(asset => excluded.has(asset.id));
}
export const restoreExcluded = (space:string, albumId:string, assetId:string) => writeShelf(space, async data => {
  const album = data.albums.find(a => a.id === albumId);
  const link = data.members.find(m => m.albumId === albumId && m.assetId === assetId);
  if (!valid(album) || !album.rule || !link?.removedAt || !link.excluded || link.purgedAt || link.deletedAt)
    throw Error("该排除记录已变化，请重新核对。");
  await db.albumAssets.put(revise(link,{excluded:undefined}));
  await db.albums.put(revise(album,{}));
});
// A temporarily recycled peer still owns its ID. Check storage, not the UI's
// active tag list, so restoring one endpoint cannot silently sever the other.
export async function retireMissingTags(data: Shelf, type: "album" | "timeline", id: string, removedAt: string) {
  const links = data.labels.filter(link => link.targetType === type && link.targetId === id && active(link));
  if (!links.length) return 0;
  const tags = await db.tags.bulkGet(links.map(link => link.tagId));
  const missing = links.filter((_,i) => !tags[i] || tags[i]?.purgedAt);
  if (missing.length) await db.tagRelations.bulkPut(missing.map(link => revise(link,{removedAt})));
  return missing.length;
}
export const restoreAlbum = (space: string, album: Album) => writeShelf(space, async data => {
  const row = requireCurrent(data.albums, album, true);
  if (!row.deletedAt) return;
  const available = new Set(data.originals.map(a => a.id));
  const removedAt = new Date().toISOString();
  const members = data.members.filter(link => link.albumId === row.id && active(link));
  const missing = members.filter(link => !available.has(link.assetId));
  if (missing.length) await db.albumAssets.bulkPut(missing.map(link => revise(link, {removedAt})));
  // The normal shelf lookup starts at visible workspace timeline IDs, so
  // orphaned or foreign timeline links are only discoverable from albumId.
  const lines = new Set(data.timelines.map(line => line.id));
  const links = await db.timelineAlbums.where("albumId").equals(row.id).toArray();
  const broken = links.filter(link => active(link) && !lines.has(link.timelineId));
  if (broken.length) await db.timelineAlbums.bulkPut(broken.map(link => revise(link,{removedAt})));
  const missingTags = await retireMissingTags(data,"album",row.id,removedAt);
  const cover = members.find(link => link.assetId === row.coverAssetId && available.has(link.assetId));
  await db.albums.put(revise(row, { deletedAt: undefined, coverAssetId: cover?.assetId }));
  return missing.length + broken.length + missingTags;
});
