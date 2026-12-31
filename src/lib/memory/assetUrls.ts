/// <reference types="vite/client" />
import Dexie, { RangeSet, type ObservabilitySet } from "dexie";
import { db } from "../../db";
import type { MediaAsset } from "./schema";

// A replacement can have the same id, file name, size and even timestamp.
// Track committed Blob keys, including other Dexie tabs and range deletes.
const key = "idb://" + db.name + "/blobs/";
let dirty = new RangeSet();
function changed(parts: ObservabilitySet) {
  if (parts[key]?.d) dirty.add(parts[key]);
  if (parts[key + ":dels"]?.d) dirty.add(parts[key + ":dels"]);
}
Dexie.on.storagemutated.subscribe(changed);
if (import.meta.hot) import.meta.hot.dispose(() => Dexie.on.storagemutated.unsubscribe(changed));

type Urls = Record<string, string>;
const batch = 256;

/** Read metadata and the corresponding bytes in the same snapshot. Call serially. */
export async function readAssetUrls(previous: { assets: MediaAsset[]; assetUrls: Urls }, reload: boolean) {
  const pending = dirty;
  dirty = new RangeSet();
  const created: string[] = [];
  try {
    return await db.transaction("r", db.assets, db.blobs, async () => {
      const assets = await db.assets.toArray();
      const old = new Map(previous.assets.map(a => [a.id, a]));
      const keep = new Set<string>();
      const load = new Set<string>();
      for (const a of assets) {
        const prior = old.get(a.id);
        if (reload || !prior || pending.d && pending.hasKey(a.id) ||
            prior.byteRevision !== a.byteRevision || prior.contentHash !== a.contentHash ||
            prior.createdAt !== a.createdAt || prior.size !== a.size || prior.type !== a.type) {
          load.add(a.id);
        } else keep.add(a.id);
      }
      if (!load.size && keep.size === old.size) return { assets, urls: previous.assetUrls };
      const urls: Urls = Object.create(null);
      for (const id of keep) if (previous.assetUrls[id]) urls[id] = previous.assetUrls[id];
      function attach(id: string, blob: Blob) {
        const url = URL.createObjectURL(blob);
        created.push(url);
        urls[id] = url;
      }
      if (load.size === assets.length && load.size > 0) {
        // Cold open / restore: bound the number of original Blobs in each result.
        let last: string | undefined;
        for (;;) {
          const rows = await (last === undefined ? db.blobs.orderBy("id") : db.blobs.where("id").above(last))
            .limit(batch).toArray();
          for (const row of rows) if (row.blob && load.has(row.id)) attach(row.id, row.blob);
          if (rows.length < batch) break;
          last = rows[rows.length-1].id;
        }
      } else {
        const ids = Array.from(load);
        for (let i=0; i<ids.length; i+=batch) {
          const rows = await db.blobs.bulkGet(ids.slice(i,i+batch));
          for (const row of rows) if (row?.blob) attach(row.id,row.blob);
        }
      }
      return { assets, urls };
    });
  } catch (error) {
    if (pending.d) dirty.add(pending);
    created.forEach(url => URL.revokeObjectURL(url));
    throw error;
  }
}

export function retireAssetUrls(old: Urls, next: Urls) {
  if (old === next) return;
  for (const id of Object.keys(old)) if (old[id] !== next[id]) URL.revokeObjectURL(old[id]);
}
