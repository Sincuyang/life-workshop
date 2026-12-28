import { db, createId } from "../../db";
import type { EventAsset } from "./schema";
import type { AssetRecord } from "../../types";
import { directReference } from "./usage";
import { commitMedia, prepareMedia } from "./mediaRepository";

export function directAttachment(asset: AssetRecord, eventId: string, createdAt: string): EventAsset {
  return { id: createId("ref"), assetId: asset.id, eventId, role: asset.kind,
    directKey: [eventId, asset.id], createdAt };
}

// Caller owns the transaction containing events, both edge tables and their targets.
export async function detachMemoryEvents(ids: string[]) {
  const now = new Date().toISOString();
  const remove = (link: {revision:number;updatedAt:string;removedAt?:string}) => {
    if (!link.removedAt) {
      link.removedAt = link.updatedAt = now;
      link.revision += 1;
    }
  };
  await db.timelineEvents.where("eventId").anyOf(ids).modify(remove);
  await db.tagRelations.where("[targetType+targetId]").anyOf(ids.map(id => ["event",id])).modify(remove);
}

export async function deleteLineDefault(key: "defaultViewId" | "defaultPresentationId", id: string) {
  const table = key === "defaultViewId" ? db.timelineViews : db.presentations;
  await db.transaction("rw", [table, db.timelines], async () => {
    await db.timelines.filter(t => t[key] === id).modify(t => {
      delete t[key];
      t.revision++;
      t.updatedAt = new Date().toISOString();
    });
    await table.delete(id);
  });
}

export async function addTargetFile(type: "contentNode" | "libraryItem", targetId: string, file: File) {
  const prepared = await prepareMedia([file]);
  const asset = prepared[0].asset;
  await db.transaction("rw", [db.assets, db.blobs, db.assetRefs, db.eventContentNodes, db.contentLibraryItems], async () => {
    const owner = type === "contentNode" ? await db.eventContentNodes.get(targetId) : await db.contentLibraryItems.get(targetId);
    if (!owner) throw Error("关联对象已不存在。");
    await commitMedia(prepared);
    const exists = await db.assetRefs.where("assetId").equals(asset.id)
      .filter(r => r.targetId === targetId && r.targetType === type).first();
    if (!exists) await db.assetRefs.add({ id:createId("ref"), assetId:asset.id, role:asset.kind, targetId, targetType:type,
      eventId:"eventId" in owner ? owner.eventId : "", createdAt:new Date().toISOString() });
  });
}

export async function attachExisting(eventId: string, ids: string[]) {
  await db.transaction("rw", [db.events,db.assets,db.assetRefs,db.blobs], async () => {
    const event = await db.events.get(eventId);
    if (!event) throw Error("这条记录已不存在，请重新选择。");
    const unique = Array.from(new Set(ids));
    const assets = await db.assets.bulkGet(unique);
    const files = await db.blobs.bulkGet(unique);
    const existing = new Set((await db.assetRefs.where("eventId").equals(eventId).toArray())
      .filter(directReference).map(r => r.assetId));
    const now = new Date().toISOString();
    const refs: EventAsset[] = [];
    let first: AssetRecord | undefined;
    for (const [i, asset] of assets.entries()) {
      if (!asset || !files[i]) throw Error("有素材或原件已不可用，本次未关联。");
      if (existing.has(asset.id)) continue;
      if (!first && (asset.kind === "image" || asset.kind === "video")) first = asset;
      refs.push(directAttachment(asset,eventId,now));
    }
    if (!refs.length) return;
    await db.assetRefs.bulkAdd(refs);
    await db.events.update(eventId, { updatedAt:now, coverAssetId:event.coverAssetId ?? first?.id,
      mediaMode:event.mediaMode ?? (!event.coverAssetId && first?.kind === "video" ? "video" : undefined),
      mockImage:first && !event.coverAssetId ? undefined : event.mockImage });
  });
}
