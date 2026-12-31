import { db, DEFAULT_WORKSPACE_ID, DEFAULT_COLLECTION_ID } from "../../db";
import type { AssetRecord, TimelineEvent } from "../../types";
import type { AssetUsage } from "../assetUsage";
import { hiddenEvent } from "../eventPolicy";
import { localRemovalAllowed, queryAssetUsage, readAssetUsage, usageTables } from "./usage";

class ProtectedOwner extends Error {}

export type PhotoRemovalPlan = Awaited<ReturnType<typeof reviewPhotoRemoval>>;

// Resolve owners from persisted references, never from a filtered list of cards.
export function reviewPhotoRemoval(assetId: string, workspaceId: string) {
  return db.transaction("r", [...usageTables, db.collections], async () => {
    if (!localRemovalAllowed()) throw Error("无法核对其他设备的引用，暂不允许永久删除。");
    const asset = await db.assets.get(assetId);
    if (!asset || asset.kind !== "image") throw Error("照片已变化，请重新打开资料库。");
    const active = (await db.settings.get("activeWorkspaceId"))?.value ?? DEFAULT_WORKSPACE_ID;
    if (workspaceId !== active) throw Error("工作空间已切换，请刷新。");
    const { sources } = await queryAssetUsage(assetId);
    return reviewOwners(asset, sources, workspaceId);
  });
}

async function reviewOwners(asset: AssetRecord, sources: AssetUsage[], workspaceId: string) {
    const assetId = asset.id;
    const owners = new Set<string>();
    for (const source of sources) {
      if (source.kind === "event" && source.objectId) owners.add(source.objectId);
      else if (source.kind === "contentNode" && source.objectId) {
        const node = await db.eventContentNodes.get(source.objectId);
        if (!node) throw new ProtectedOwner("内容节点引用已失效，请先核对。");
        owners.add(node.eventId);
      } else {
        throw new ProtectedOwner("还有事件以外的引用。请先在使用位置解除关联，再删除照片。");
      }
    }
    const records = await db.events.bulkGet([...owners].sort());
    const cards = [];
    for (const event of records) {
      if (!event || hiddenEvent(event)) throw new ProtectedOwner("存在受保护或失效的关联，请先核对，未删除。");
      const collection = event.collectionId ? await db.collections.get(event.collectionId) : undefined;
      if ((event.collectionId && !collection) || (collection && collection.workspaceId !== workspaceId) ||
          (event.workspaceId ?? collection?.workspaceId ?? DEFAULT_WORKSPACE_ID) !== workspaceId)
        throw new ProtectedOwner("存在其他工作空间或失效的关联，请先核对。");
      cards.push({ id: event.id, date: event.date, title: event.title, collection: collection?.name });
    }
    const refs = await db.assetRefs.where("assetId").equals(assetId).toArray();
    return { assetId, name: asset.name, cards, fingerprint: JSON.stringify([workspaceId, asset, sources, refs, records]) };
}

export type LibraryRemovalPlan = Awaited<ReturnType<typeof reviewLibraryRemoval>>;

export function reviewLibraryRemoval(keys:string[], workspace:string, column:string) {
  return db.transaction("r", [...usageTables, db.collections, db.contentBlocks, db.activityIntervals,
    db.contentRelations, db.timelineEvents], async () => {
    const changed = "所选内容或栏目已变化，请刷新后重新选择。";
    const active = (await db.settings.get("activeWorkspaceId"))?.value ?? DEFAULT_WORKSPACE_ID;
    const current = (await db.settings.get("activeCollectionId"))?.value ?? DEFAULT_COLLECTION_ID;
    if (workspace!==active || column!==current || (await db.collections.get(column))?.workspaceId!==workspace)
      throw Error(changed);
    const unique = [...new Set(keys)];
    const ids = (prefix:string) => unique.filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
    const events:TimelineEvent[] = [];
    for(const row of await db.events.bulkGet(ids("event:"))) {
      if(!row || hiddenEvent(row) || row.collectionId!==column || (row.workspaceId && row.workspaceId!==workspace))
        throw Error(changed);
      events.push(row);
    }
    const assets = await db.assets.bulkGet(ids("asset:"));
    if(!unique.length || unique.length!==assets.length+events.length) throw Error(changed);
    const files:AssetRecord[] = [];
    const links:PhotoRemovalPlan[] = [];
    const skipped:{name:string;reason:string}[]=[];
    const allowed=localRemovalAllowed();
    const usage=assets.length && allowed ? await readAssetUsage() : null;
    for(const asset of assets) {
      if(!asset) throw Error(changed);
      if(!usage) {
        skipped.push({name:asset.name,reason:"无法核对其他设备的引用"});
        continue;
      }
      const sources=usage.get(asset.id)??[];
      if(sources.length) {
        if(asset.kind!=="image") {
          skipped.push({name:asset.name,reason:"仍有引用，请先解除关联"});
          continue;
        }
        try { links.push(await reviewOwners(asset,sources,workspace)); }
        catch(error) {
          if(!(error instanceof ProtectedOwner)) throw error;
          skipped.push({name:asset.name,reason:error.message});
          continue;
        }
      }
      files.push(asset);
    }
    const cards=new Map(links.flatMap(link=>link.cards.map(card=>[card.id,card] as const)));
    for(const event of events) cards.delete(event.id);
    // Changes to child records and incoming relations don't always touch the parent timestamp.
    const owners=[...cards.keys(),...events.map(e=>e.id)];
    const dependents=owners.length ? await Promise.all([
      db.contentBlocks.where("eventId").anyOf(owners).toArray(),
      db.eventContentNodes.where("eventId").anyOf(owners).toArray(),
      db.activityIntervals.where("eventId").anyOf(owners).toArray(),
      db.timelineEvents.where("eventId").anyOf(owners).toArray(),
      db.contentRelations.where("sourceEventId").anyOf(owners).toArray(),
      db.contentRelations.where("targetId").anyOf(owners).filter(r=>r.targetType==="event").toArray(),
      db.tagRelations.where("[targetType+targetId]").anyOf(owners.map(id=>["event",id])).toArray(),
      db.assetRefs.where("eventId").anyOf(owners).toArray(),
    ]) : [];
    return {keys:unique,events,files,links,skipped,optional:[...cards.values()],
      fingerprint:JSON.stringify([workspace,column,events,assets,links,skipped,dependents])};
  });
}
