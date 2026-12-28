import { db } from "../../db";
import { active } from "./schema";
import { digestBytes } from "./archive";
import { directReference } from "./usage";

type Selection = { kind: "collection" | "timeline"; id: string };

// A column-wide legacy view and an explicit timeline never infer one another.
export function readTimelineEvents(selection: Selection) {
  return db.transaction("r", db.events, db.timelines, db.timelineEvents, db.collections, async () => {
    if (selection.kind === "collection")
      return db.events.where("collectionId").equals(selection.id).sortBy("date");
    const timeline = await db.timelines.get(selection.id);
    if (!timeline || !active(timeline)) return [];
    const members = (await db.timelineEvents.where("timelineId").equals(selection.id).sortBy("sortKey")).filter(active);
    const rows = await db.events.bulkGet(members.map(m => m.eventId));
    const columns = new Map((await db.collections.toArray()).map(c => [c.id, c.workspaceId]));
    return rows.filter(row => row !== undefined && (row.workspaceId ?? columns.get(row.collectionId ?? "")) === timeline.workspaceId);
  });
}

// This opt-in audit never backfills timestamps or writes hashes. Blob handles
// come from one read snapshot. Decode one candidate at a time outside the lock.
export async function inspectOriginals() {
  const [assets, events, refs, files, nodes, options] = await db.transaction("r",
    [db.assets, db.events, db.assetRefs, db.blobs, db.eventContentNodes, db.contentLibraryItems], () => Promise.all([
      db.assets.toArray(), db.events.toArray(), db.assetRefs.toArray(), db.blobs.toArray(),
      db.eventContentNodes.toArray(), db.contentLibraryItems.toArray(),
    ]));
  const assetIds = new Set(assets.map(a => a.id)), eventIds = new Set(events.map(e => e.id));
  const fileIds = new Set(files.map(f => f.id)), nodeOwners = new Map(nodes.map(n => [n.id,n.eventId]));
  const optionIds = new Set(options.map(o => o.id));
  const unresolved: string[] = [], repeated: string[] = [];
  const direct = new Set<string>();
  function attachment(source: string, eventId: string, assetId: string) {
    const key = JSON.stringify([eventId,assetId]);
    if (!eventIds.has(eventId) || !assetIds.has(assetId)) unresolved.push(source);
    else if (direct.has(key)) repeated.push(source);
    else direct.add(key);
  }
  for (const a of assets) if (a.eventId) attachment("asset:" + a.id, a.eventId, a.id);
  for (const e of events) if (e.coverAssetId && !assetIds.has(e.coverAssetId)) unresolved.push("cover:" + e.id);
  for (const r of refs) {
    if (directReference(r)) attachment("ref:" + r.id, r.eventId, r.assetId);
    else if (!assetIds.has(r.assetId) || !r.targetId || !(r.targetType === "contentNode"
      ? eventIds.has(r.eventId) && nodeOwners.get(r.targetId) === r.eventId
      : r.targetType === "libraryItem" && optionIds.has(r.targetId))) unresolved.push("ref:" + r.id);
  }
  const lengths = new Map<number, number>();
  for (const {blob} of files) lengths.set(blob.size, (lengths.get(blob.size) ?? 0) + 1);
  const groups = new Map<string,string[]>();
  for (const file of files) {
    if (lengths.get(file.blob.size) === 1) continue;
    const hash = await digestBytes(new Uint8Array(await file.blob.arrayBuffer()));
    const group = groups.get(hash) ?? [];
    group.push(file.id);
    groups.set(hash, group);
  }
  return {
    missing: [...assetIds].filter(id => !fileIds.has(id)),
    orphaned: [...fileIds].filter(id => !assetIds.has(id)),
    unresolved, repeated, duplicates: [...groups.values()].filter(g => g.length > 1),
    unknownTime: assets.filter(a => !a.captureDay || a.timeSource === "unknown").length,
  };
}
