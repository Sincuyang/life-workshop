import { db } from "../../db";
import { insertMembers, readShelf, requireCurrent, revise, valid, writeShelf, type Shelf } from "./albumRepository";
import type { Album, MediaAsset } from "./schema";

export const assetCategories = ["未分类", "人物", "风景", "旅行", "学习", "项目", "文档", "其他"];
export function splitAssetTags(value: string) {
  return [...new Set(value.split(/[,，、#\s]+/).map(tag => tag.trim()).filter(Boolean))];
}

export type BatchChanges = {
  albumIds: string[];
  addTags: string;
  removeTags: string[];
  category: string;
};

function selection(data: Shelf, ids: string[]) {
  const byId = new Map(data.originals.map(row => [row.id, row]));
  if (!ids.length) throw Error("请先选择素材。");
  return ids.map(id => {
    const asset = byId.get(id);
    if (!asset) throw Error("部分素材或原件已不可用，请重新选择。");
    if (asset.tags !== undefined && (!Array.isArray(asset.tags) || asset.tags.some(tag=>typeof tag!=="string")))
      throw Error("部分素材的历史标签格式异常，请先单独核对。未更改所选素材。");
    return asset;
  });
}

export async function readBatch(space: string, ids: string[]) {
  const data = await readShelf(space);
  const assets = selection(data, [...new Set(ids)]);
  const tagCounts = new Map<string, number>();
  for (const asset of assets) for (const tag of new Set(asset.tags ?? [])) {
    tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  return { space, assets, albums: data.albums.filter(valid), tagCounts };
}
export type BatchSelection = Awaited<ReturnType<typeof readBatch>>;

function planChanges(assets: MediaAsset[], changes: BatchChanges) {
  const added = splitAssetTags(changes.addTags);
  const removed = new Set(changes.removeTags);
  const category = changes.category;
  if (added.some(tag => removed.has(tag))) throw Error("同一个标签不能同时添加和移除。");
  if (category && !assetCategories.includes(category)) throw Error("请重新选择分类。");
  if (!category && !added.length && !removed.size && !changes.albumIds.length) throw Error("请至少选择一项整理操作。");

  const updatedAt = new Date().toISOString();
  const updates: MediaAsset[] = [];
  for (const row of assets) {
    // Keep legacy spellings, order and duplicates unless the user removed that exact label.
    const tags = row.tags ?? [];
    const kept = tags.filter(tag => !removed.has(tag));
    const extra = added.filter(tag => !kept.includes(tag));
    if (extra.length && kept.length + extra.length > 12) {
      throw Error("部分素材将超过 12 个标签，请先移除一些标签或减少新增标签。");
    }
    const retag = kept.length !== tags.length || extra.length > 0;
    if (!retag && (!category || row.category === category)) continue;
    updates.push({ ...row, ...(retag && { tags: [...kept, ...extra] }), ...(category && { category }), updatedAt });
  }
  return updates;
}

export function organizeBatch(snapshot: BatchSelection, changes: BatchChanges) {
  const ids = snapshot.assets.map(row => row.id);
  return writeShelf(snapshot.space, async data => {
    const current = selection(data, ids);
    // Compare metadata as well as timestamps: older writers need not advance updatedAt.
    if (current.some((row, i) => JSON.stringify(row) !== JSON.stringify(snapshot.assets[i])))
      throw Error("所选素材已变化，请关闭后重新核对。");
    const requested = new Map(snapshot.albums.map(row => [row.id, row]));
    const albums = [...new Set(changes.albumIds)].map(id => {
      const expected = requested.get(id);
      if (!expected) throw Error("请从当前工作空间重新选择相册。");
      return requireCurrent(data.albums, expected);
    });

    const updates = planChanges(current, changes);
    if (updates.length) await db.assets.bulkPut(updates);
    // Re-evaluate smart rules in this transaction. Automatically included items
    // must stay automatic even if their tags/category were just changed.
    const shelf = updates.length && albums.some(album => album.rule) ? await readShelf(snapshot.space) : data;
    let links = 0;
    let changedAlbums = 0;
    for (const album of albums) {
      const count = await insertMembers(shelf, album, ids);
      if (count) {
        links += count;
        changedAlbums++;
        await db.albums.put(revise<Album>(album, {}));
      }
    }
    return { updated: updates.length, links, changedAlbums };
  });
}
