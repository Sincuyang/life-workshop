import { createId, db } from "../../db";
import { active, type Album, type AlbumAsset, type MediaAsset, type Timeline } from "./schema";

export type Container = Album | Timeline;
export type Info = { name: string; description?: string };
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
  db.timelines, db.albumAssets, db.timelineAlbums, db.timelineEvents, db.tags, db.tagRelations];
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
    members, entries, bindings, labels, tags: tags.filter(valid), workspaceName: workspace.name };
}
export type Shelf = Awaited<ReturnType<typeof scoped>>;
export const readShelf = (space: string) => db.transaction("r", tables, () => scoped(space));
export function writeShelf<T>(space: string, task: (data: Shelf) => Promise<T>, snapshot = false) {
  return db.transaction("rw", snapshot ? [...tables, db.assetRefs, db.eventContentNodes] : tables,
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

async function insertMembers(data: Shelf, album: Album, ids: string[]) {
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
    updates.push(old ? revise(old, { removedAt: undefined, sortKey })
      : { ...stamp("album_asset"), albumId: album.id, assetId, sortKey });
    sortKey = after([updates[updates.length - 1]]);
  }
  if (updates.length) await db.albumAssets.bulkPut(updates);
  return updates.length;
}
export async function insertAlbum(data: Shelf, info: Info, ids: string[], mode: Album["sortMode"] = "manual") {
  const album: Album = { ...stamp("album"), ...named(info), workspaceId: data.space,
    sortKey: after(data.albums), sortMode: mode };
  await db.albums.add(album);
  await insertMembers(data, album, ids);
  return album;
}
export const createAlbum = (space: string, info: Info, ids: string[] = [], mode?: Album["sortMode"]) =>
  writeShelf(space, data => insertAlbum(data, info, ids, mode));
export const editAlbum = (space: string, album: Album, info: Info, sortMode: Album["sortMode"]) =>
  writeShelf(space, async data => db.albums.put(revise(requireCurrent(data.albums, album), { ...named(info), sortMode })));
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
  if (!album) throw Error("相册不可用。");
  if (!valid(link)) return;
  await db.albumAssets.put(revise(link, {removedAt: new Date().toISOString()}));
  await db.albums.put(revise(album, album.coverAssetId === assetId ? {coverAssetId: undefined} : {}));
});
export const setCover = (space: string, album: Album, assetId: string) => writeShelf(space, async data => {
  const row = requireCurrent(data.albums, album);
  if (!albumPhotos(data,row).some(entry => entry.asset.id === assetId)) throw Error("请从有效成员中选择封面。");
  if (row.coverAssetId !== assetId) await db.albums.put(revise(row,{coverAssetId:assetId}));
});
export const moveAsset = (space: string, album: Album, linkId: string, delta: -1 | 1) => writeShelf(space, async data => {
  const row = requireCurrent(data.albums, album);
  if (row.sortMode !== "manual") throw Error("请先切换为手动排序。");
  await db.albumAssets.bulkPut(reorder(albumPhotos(data,row).map(item => item.link), linkId, delta));
  await db.albums.put(revise(row,{}));
});
export const trashAlbum = (space: string, album: Album) => writeShelf(space, async data => {
  await db.albums.put(revise(requireCurrent(data.albums, album), { deletedAt: new Date().toISOString() }));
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
