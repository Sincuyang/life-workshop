import Dexie, { type ObservabilitySet } from "dexie";
import { createId, db } from "../../db";
import { digestBytes } from "./archive";
import { readCapture, replaceCapture, type CaptureMetadata } from "./import/metadata";
import type { MediaAsset } from "./schema";

export const MEDIA_LIMIT = 25 * 1024 * 1024;
export function assetKind(file: Pick<File, "type" | "name">): MediaAsset["kind"] {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type === "application/pdf" || /\.(docx?|xlsx?|pptx?|txt|md|csv)$/i.test(file.name)) return "document";
  return "attachment";
}

export interface PreparedMedia {
  asset: MediaAsset;
  file: File;
  reused: boolean;
  /** Original positions. A caller should attach this ID only once. */
  indices: number[];
  hash: string;
  warning?: string;
}

export class MediaConflict extends Error {
  constructor() { super("其他页面已更改素材，请重新核对并重试。"); }
}

interface Source {
  file: File;
  blob: Blob;
  hash: string;
  indices: number[];
}
type Guard = {
  source: Source;
  replacement?: string;
  fingerprint: string;
  reused: boolean;
  count: number;
  witnesses: MediaAsset[];
  indexed: string[];
};
const guards = new WeakMap<PreparedMedia,Guard>();
const fingerprint = (row: MediaAsset) => JSON.stringify(row);
const same = (left: Uint8Array, right: Uint8Array) =>
  left.length === right.length && left.every((byte,i) => byte === right[i]);

async function read(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length !== blob.size) throw Error("文件读取不完整，请重新选择原文件。");
  return bytes;
}

async function parseSources(files: File[]) {
  const unique = new Map<string,Source>();
  for (const [index,file] of files.entries()) {
    if (!file.size) throw Error("文件为空，未导入。");
    if (file.size > MEDIA_LIMIT) throw Error("单个文件不能超过 25 MiB。");
    const bytes = await read(file);
    const hash = await digestBytes(bytes);
    const prior = unique.get(hash);
    if (prior) {
      if (!same(bytes,await read(prior.blob))) throw Error("文件摘要相同但字节不一致，请核对原件。");
      prior.indices.push(index);
    } else {
      // Preserve exactly the bytes we read even if the OS file handle expires.
      unique.set(hash,{ file, hash, indices:[index], blob:new Blob([bytes],{type:file.type}) });
    }
  }
  return [...unique.values()];
}

function available(asset: MediaAsset) {
  const row = asset as MediaAsset & { deletedAt?: string; purgedAt?: string };
  if (row.deletedAt || row.purgedAt) throw Error("相同原件已回收，请先恢复原件或跳过。");
}

function candidate(row: MediaAsset, src: Source) {
  return row.contentHash === src.hash || ((!row.contentHash || !row.byteRevision) &&
    (row.size === src.file.size || !Number.isSafeInteger(row.size)));
}

async function verify(row: MediaAsset, src: Source) {
  const record = await db.blobs.get(row.id);
  if (!record?.blob || (row.size !== undefined && record.blob.size !== row.size))
    throw Error("已有素材缺少原件或大小不符，请先核对并修复原件。");
  if (record.blob.size !== src.file.size && !row.contentHash) return false;
  const bytes = await read(record.blob);
  const hash = await digestBytes(bytes);
  if (row.contentHash && hash !== row.contentHash)
    throw Error("已有素材摘要与原件不符，请先核对原件。");
  if (hash !== src.hash) return false;
  if (!same(bytes,await read(src.blob))) throw Error("现有原件摘要相同但字节不一致，未替换。");
  return true;
}

// Index only IDs, not the original bytes or the whole library. Rows without a
// trusted hash/revision still need the legacy size fallback, including unknown sizes.
function batchIndex(rows: MediaAsset[]) {
  const buckets = new Map<string | number, string[]>();
  const unknown: string[] = [];
  let count = 0;
  function put(key: string | number, id: string) {
    const bucket = buckets.get(key);
    if (bucket) bucket.push(id);
    else buckets.set(key,[id]);
  }
  function add(row: MediaAsset) {
    count++;
    if (row.contentHash) put(row.contentHash,row.id);
    if (!row.contentHash || !row.byteRevision) {
      if (Number.isSafeInteger(row.size)) put(row.size!,row.id);
      else unknown.push(row.id);
    }
  }
  rows.forEach(add);
  return {
    add,
    async select(src: Source) {
      // Match the primary-key order of toArray when historical duplicates exist.
      const ids = [...new Set([...(buckets.get(src.hash) ?? []), ...(buckets.get(src.file.size) ?? []), ...unknown])].sort();
      const current = ids.length ? await db.assets.bulkGet(ids) : [];
      const witnesses = current.map(row => {
        if (!row || !candidate(row,src)) throw new MediaConflict();
        return row;
      });
      return { rows:witnesses, count };
    },
  };
}

/** One serial import only. Invalidate the hint on other tabs' edits (including
 * same-count legacy replacements). The normal transaction guards remain authoritative. */
export function openMediaBatch() {
  const events = Dexie.on?.storagemutated;
  const key = "idb://" + db.name + "/assets/";
  let index: ReturnType<typeof batchIndex> | undefined;
  let inserting: string | undefined;
  let revision = 0;
  function invalidate() { index = undefined; revision++; }
  function changed(parts: ObservabilitySet) {
    for (const range of [parts[key],parts[key+":dels"]]) {
      if (range?.d && !(inserting && range.d === 1 && range.from === inserting && range.to === inserting)) {
        invalidate();
        break;
      }
    }
  }
  events?.subscribe(changed);
  return {
    async prepare(file: File) {
      const [src] = await parseSources([file]);
      const before = revision;
      const lookup = index ?? batchIndex(await db.assets.toArray());
      const {rows,count} = await lookup.select(src);
      const [item] = await planSources([src],rows,count);
      if (before !== revision) throw new MediaConflict();
      index = lookup;
      return item;
    },
    async commit(item: PreparedMedia) {
      if (!index) throw new MediaConflict();
      inserting = item.reused ? undefined : item.asset.id;
      try {
        await db.transaction("rw",db.assets,db.blobs,()=>commitMedia([item]));
        if (!item.reused) index?.add(item.asset);
      } finally {
        inserting = undefined;
      }
    },
    invalidate,
    close() { events?.unsubscribe(changed); },
  };
}

async function plan(files: File[], replacement?: string): Promise<PreparedMedia[]> {
  if (!files.length) return [];
  const sources = await parseSources(files);
  // One metadata snapshot per selection. Legacy assets have no hash index entry.
  // Read only candidate blobs and compute all digests outside the write lock.
  const rows = await db.assets.toArray();
  return planSources(sources,rows,rows.length,replacement);
}

async function planSources(sources: Source[], rows: MediaAsset[], count: number, replacement?: string) {
  const target = replacement ? rows.find(row => row.id === replacement) : undefined;
  if (replacement && !target) throw Error("要替换的素材已不存在。");
  if (target) {
    available(target);
    if (target.byteRevision !== undefined && (!Number.isSafeInteger(target.byteRevision)
      || target.byteRevision < 0 || target.byteRevision >= Number.MAX_SAFE_INTEGER)) throw Error("原件版本异常，请先核对。");
  }
  const result: PreparedMedia[] = [];
  for (const src of sources) {
    const witnesses = rows.filter(row => row === target || candidate(row,src));
    const matches: MediaAsset[] = [];
    for (const row of witnesses) if (await verify(row,src)) matches.push(row);
    // Keep pre-existing duplicate IDs intact. Prefer the exact replacement target.
    const existing = target && matches.includes(target) ? target : matches[0];
    if (existing) available(existing);
    if (target && existing && target !== existing)
      throw Error("新文件已在资料库中，请直接关联已有素材，未替换原件。");
    const {file,indices,hash} = src;
    let asset = existing;
    let warning: string | undefined;
    if (matches.length > 1) warning = "资料库中已有多个相同原件，保留各自的引用。";
    if (!asset) {
      let parsed: CaptureMetadata;
      try { parsed = await readCapture(src.blob); }
      catch { parsed = {timeSource:"unknown"}; warning = "拍摄信息暂不可读，已保留原件。"; }
      const kind = assetKind(file);
      const now = new Date().toISOString();
      const base = target ? replaceCapture(target,parsed) : {
        id:createId("asset"),category:kind === "document" ? "文档" : "未分类",tags:[],createdAt:now,...parsed,
      };
      asset = {
        ...base, kind, name:file.name.split(/[\\/]/).pop() || "未命名文件", size:file.size, type:file.type || "application/octet-stream",
        updatedAt:now, contentHash:hash, byteRevision:(target?.byteRevision ?? 0)+1,
      };
    }
    const item = {asset:structuredClone(asset),file,reused:Boolean(existing),indices,hash,warning};
    const indexed = witnesses.filter(row => row.contentHash === hash && row.size === file.size).map(row=>row.id).sort();
    guards.set(item,{source:src,replacement,count,witnesses,indexed,reused:item.reused,fingerprint:fingerprint(item.asset)});
    result.push(item);
  }
  return result;
}

export function prepareMedia(files: File[]) { return plan(files); }
export async function prepareReplacement(assetId: string, file: File): Promise<PreparedMedia> {
  if (!assetId) throw Error("请选择要替换的素材。");
  return (await plan([file],assetId))[0];
}

function requireWriter() {
  const tx = Dexie.currentTransaction;
  if (!tx || tx.db !== db || tx.mode !== "readwrite" || !["assets","blobs"].every(name=>tx.storeNames.includes(name)))
    throw Error("请在素材与原件的同一写入事务中提交。");
}

async function check(item: PreparedMedia, count: number, replacement?: string) {
  const guard = guards.get(item);
  if (!guard || guard.replacement !== replacement || guard.count !== count || item.reused !== guard.reused
      || guard.fingerprint !== fingerprint(item.asset) || guard.source.file !== item.file
      || item.hash !== guard.source.hash) throw new MediaConflict();
  // Count guards against newly imported non-indexed legacy rows. Equal counts
  // alone cannot prove a match, so check both the hash bucket and revisions.
  const keys = await db.assets.where("[contentHash+size]").equals([item.hash,item.file.size]).primaryKeys();
  if (JSON.stringify(keys.sort()) !== JSON.stringify(guard.indexed)) throw new MediaConflict();
  const ids = guard.witnesses.map(row=>row.id);
  if (ids.length) {
    const [now,files] = await Promise.all([db.assets.bulkGet(ids),db.blobs.bulkGet(ids)]);
    for (const [i,old] of guard.witnesses.entries()) {
      if (!now[i] || fingerprint(now[i]!) !== fingerprint(old) || !files[i]?.blob
          || (old.size !== undefined && files[i]?.blob.size !== old.size)) throw new MediaConflict();
    }
  }
  return guard.source.blob;
}

export async function commitMedia(prepared: PreparedMedia[]): Promise<void> {
  if (!prepared.length) return;
  requireWriter();
  const count = await db.assets.count();
  const hashes = new Set<string>();
  const inserts: {asset: MediaAsset; blob: Blob}[] = [];
  for (const item of prepared) {
    if (hashes.has(item.hash)) throw new MediaConflict();
    hashes.add(item.hash);
    const blob = await check(item,count);
    if (!item.reused) inserts.push({asset:item.asset,blob});
  }
  if (inserts.length) {
    await db.assets.bulkAdd(inserts.map(r=>r.asset));
    await db.blobs.bulkAdd(inserts.map(({asset,blob})=>({id:asset.id,blob})));
  }
}

export async function replaceMedia(assetId: string, file: File, prepared: PreparedMedia): Promise<MediaAsset> {
  requireWriter();
  if (prepared.asset.id !== assetId || prepared.file !== file) throw new MediaConflict();
  const blob = await check(prepared,await db.assets.count(),assetId);
  if (!prepared.reused) {
    await db.assets.put(prepared.asset);
    await db.blobs.put({id:assetId,blob});
  }
  return prepared.asset;
}
