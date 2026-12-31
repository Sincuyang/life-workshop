import type { MemoryData } from "./schema";
import { db } from "../../db";
import type { AssetReference, AssetRecord, TimelineEvent, ContentLibraryItemRecord, EventContentNode } from "../../types";
import { findExploreAssetUsage, findSettingsAssetUsage, type AssetUsage } from "../assetUsage";

export function directReference(ref: AssetReference) {
  return (!ref.targetType || ref.targetType === "event") && (!ref.targetId || ref.targetId === ref.eventId);
}

export type UsageIndex = Map<string, AssetUsage[]>;
type Sources = Pick<MemoryData, "albums" | "albumAssets" | "tags" | "tagRelations"> & {
  assets: AssetRecord[];
  events: TimelineEvent[];
  refs: AssetReference[];
  nodes: EventContentNode[];
  options: ContentLibraryItemRecord[];
  settings: Parameters<typeof findSettingsAssetUsage>[0];
  schemes: Parameters<typeof findSettingsAssetUsage>[1];
  themes: Parameters<typeof findExploreAssetUsage>[0];
  members: Parameters<typeof findExploreAssetUsage>[1];
};

// Count distinct owners. An event attachment used as its cover is one owner.
// Indirect views of that same owner (e.g. an event in a theme) do not own the file.
export function indexAssetUsage(rows: Sources, viewer?: string): UsageIndex {
  const result = findSettingsAssetUsage(rows.settings, rows.schemes, true);
  for (const [id, usage] of findExploreAssetUsage(rows.themes, rows.members, true))
    result.set(id, [...(result.get(id) ?? []), ...usage]);

  const events = new Map(rows.events.map(row => [row.id, row]));
  const nodes = new Map(rows.nodes.map(row => [row.id, row]));
  const options = new Map(rows.options.map(row => [row.id, row]));
  const byKey = new Map<string, AssetUsage>();
  function add(id: string, usage: AssetUsage) {
    if (!id || typeof id !== "string") throw Error("素材引用缺少编号");
    const key = JSON.stringify([id, usage.key]);
    const existing = byKey.get(key);
    if (existing) {
      if (usage.cover) existing.cover = true;
      if (usage.attached) existing.attached = true;
      return;
    }
    byKey.set(key, usage);
    const list = result.get(id) ?? [];
    list.push(usage);
    result.set(id, list);
  }
  // Include recycled owners and unresolved edges. Neither permits permanent file removal.
  const space = rows.settings.find(row => row.key === "activeWorkspaceId")?.value;
  const albums = new Map(rows.albums.map(row => [row.id, row]));
  const tags = new Map(rows.tags.map(row => [row.id, row.displayName]));
  function albumUse(asset: string, id: string, cover: boolean) {
    const owner = albums.get(id);
    if (!owner || !viewer || owner.workspaceId !== viewer || viewer !== space) {
      // Collapse hidden owners to a single blocking reference. No titles, counts or IDs escape.
      add(asset, { key:"album:restricted", kind:"album", cover, attached:!cover, label:"受保护的相册引用" });
      return;
    }
    add(asset, { key:"album:" + id, objectId:id, kind:"album", cover, attached:!cover,
      label:(owner.deletedAt ? "已回收相册 · " : "相册 · ") + owner.name });
  }
  for (const a of rows.albums) if (a.coverAssetId) albumUse(a.coverAssetId, a.id, true);
  for (const link of rows.albumAssets) if (!link.removedAt && !link.purgedAt) albumUse(link.assetId, link.albumId, false);
  for (const link of rows.tagRelations) if (link.targetType === "asset" && !link.removedAt && !link.purgedAt)
    add(link.targetId, { key: "tag:" + link.tagId, objectId: link.tagId, kind: "tag",
      label: "标签 · " + (tags.get(link.tagId) || "失效关联 " + link.tagId) });
  function eventUse(assetId: string, eventId: string, cover: boolean) {
    const event = events.get(eventId);
    add(assetId, { key: "event:" + eventId, kind: "event", objectId: eventId,
      label: event?.title || "失效事件 · " + eventId, cover, attached: !cover });
  }
  for (const event of rows.events) if (event.coverAssetId) eventUse(event.coverAssetId, event.id, true);
  for (const a of rows.assets) if (a.eventId && events.has(a.eventId)) eventUse(a.id, a.eventId, false);
  for (const ref of rows.refs) {
    const target = ref.targetId;
    if (ref.eventId && directReference(ref)) {
      eventUse(ref.assetId, ref.eventId, false);
    } else if (ref.targetType === "contentNode" && target) {
      const node = nodes.get(target);
      const owner = events.get(node?.eventId || ref.eventId);
      if (!node || node.eventId !== ref.eventId) {
        add(ref.assetId, { key: "unresolved:" + ref.id, objectId: target, kind: "invalid", label: "节点归属待核对" });
        continue;
      }
      add(ref.assetId, { key: "node:" + target, objectId: target, kind: "contentNode",
        label: "事件「" + (owner?.title || "来源失效") + "」· 内容节点「" + (node?.title || target) + "」" });
    } else if (ref.targetType === "libraryItem" && target) {
      const option = options.get(target);
      add(ref.assetId, { key: "option:" + target, kind: "libraryItem", objectId: target,
        label: "人生素材箱 · " + (option?.name || "失效选项 " + target) + (option?.archived ? "（已停用）" : "") });
    } else {
      add(ref.assetId, { key: "invalid:" + ref.id, objectId: ref.id, kind: "invalid", label: "引用信息不完整 · " + ref.id });
    }
  }
  return result;
}

export const usageTables = [db.assets, db.assetRefs, db.events, db.eventContentNodes, db.contentLibraryItems,
  db.settings, db.presentations, db.exploreThemes, db.exploreMemberships, db.albums, db.albumAssets, db.tags, db.tagRelations];
// The persisted active workspace is shared across tabs. Only reveal a title
// if it also belongs to the workspace actually open in this tab.
let workspaceInTab: (() => string | undefined) | undefined;
export function bindUsageWorkspace(reader: () => string | undefined) {
  workspaceInTab = reader;
}

async function snapshot() {
  const [assets, refs, events, nodes, options, settings, schemes, themes, members, albums, albumAssets, tags, tagRelations] = await Promise.all([
    db.assets.toArray(), db.assetRefs.toArray(), db.events.toArray(), db.eventContentNodes.toArray(),
    db.contentLibraryItems.toArray(), db.settings.toArray(), db.presentations.toArray(),
    db.exploreThemes.toArray(), db.exploreMemberships.toArray(),
    db.albums.toArray(), db.albumAssets.toArray(), db.tags.toArray(), db.tagRelations.toArray(),
  ]);
  return indexAssetUsage({ assets, refs, events, nodes, options, settings, schemes, themes, members, albums, albumAssets, tags, tagRelations }, workspaceInTab?.());
}

export function readAssetUsage() {
  return db.transaction("r", usageTables, snapshot);
}

// Run the replacement in the same write lock as the second usage check.
// A newly attached owner in another tab must invalidate the old confirmation.
export async function withConfirmedUsage(id: string, sources: AssetUsage[], write: () => Promise<void>) {
  return db.transaction("rw", [...usageTables, db.blobs], async () => {
    const current = (await snapshot()).get(id) ?? [];
    if (current.some(r => r.key === "album:restricted") || JSON.stringify(current) !== JSON.stringify(sources))
      throw Error("素材使用位置已变动，请重新核对后再替换。");
    await write();
  });
}

export async function queryAssetUsage(assetId: string) {
  const sources = (await readAssetUsage()).get(assetId) ?? [];
  return { assetId, count: sources.length, sources };
}

// A local snapshot cannot prove a synced original has no outstanding remote owners.
export function localRemovalAllowed() {
  try {
    return !localStorage.getItem("lifeWorkshop.cloudflareSync.config.v1") &&
      !localStorage.getItem("lifeWorkshop.cloudflareSync.baseline.v1");
  } catch { return false; }
}

export async function removeUnusedOriginal(assetId: string) {
  if (!localRemovalAllowed()) return false;
  return db.transaction("rw", [...usageTables, db.blobs], async () => {
    // Re-read after taking write locks. A stale tab or a failed query can never authorize deletion.
    const index = await snapshot();
    if (index.has(assetId) || !(await db.assets.get(assetId)) || !localRemovalAllowed()) return false;
    await db.assets.delete(assetId);
    await db.blobs.delete(assetId);
    return true;
  });
}

// Called after explicit batch review. Recheck the whole set in one snapshot.
export async function removeUnusedOriginals(ids: string[]) {
  if (!ids.length) return;
  await db.transaction("rw", [...usageTables, db.blobs], async () => {
    const index = await snapshot();
    const originals = await db.assets.bulkGet(ids);
    if (!localRemovalAllowed() || ids.some((id,i)=>!originals[i] || index.has(id)))
      throw Error("素材引用或同步状态已变化，已撤销本次删除。");
    await db.assets.bulkDelete(ids);
    await db.blobs.bulkDelete(ids);
    if (!localRemovalAllowed()) throw Error("同步状态已变化，已撤销本次删除。");
  });
}
