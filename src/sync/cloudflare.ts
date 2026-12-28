import { policyKeys, validPolicy } from "../lib/eventPolicy";
import { Dexie } from "dexie";
import { capturePortable, portableTables, preparePortable, transferPrefix, restorePaused, resumeAfterRestore, withTransferLock } from "../lib/portableWorkspace";
import { deferAutoSync, pauseOnLimit } from "./schedule";
import { memoryNames } from "../lib/memory/schema";
import { createId, db } from "../db";
import { useAppStore } from "../store";
import type { BlobRecord, SettingRecord } from "../types";
import { SYNC_RECORD_CHAR_LIMIT, stableStringify } from "./payload";

export const CLOUDFLARE_SYNC_CONFIG_KEY = "lifeWorkshop.cloudflareSync.config.v1";
export const CLOUDFLARE_SYNC_BASELINE_KEY = "lifeWorkshop.cloudflareSync.baseline.v1";
export const CLOUDFLARE_SYNC_LAST_KEY = "lifeWorkshop.cloudflareSync.last.v1";

const SYNC_COLLECTIONS = [
  "workspaces",
  "collections",
  "events",
  "assets",
  "assetRefs",
  "presentations",
  "contentRelations",
  "eventCategories",
  "contentBlocks",
  "eventTemplates",
  "templateVersions",
  "templateNodes",
  "contentLibraryItems",
  "eventContentNodes",
  "importantEvents",
  "timelineViews",
  "activityIntervals",
  "settings",
] as const;

type SyncCollection = typeof SYNC_COLLECTIONS[number];

const DEVICE_LOCAL_SETTINGS = new Set([
  "timelineCameraV3",
  "timelineOrientation",
  "verticalTimelineScrollTop",
  "activeWorkspaceId",
  "activeCollectionId",
  "recentVisits",
  "favorites",
  "lastBackupAt",
  "lastBackupSize",
]);

export interface CloudflareSyncConfig {
  workerUrl: string;
  token: string;
  deviceId: string;
  /** Local consent for a specific Worker and credential. Never sent to the Worker. */
  portableScope?: string;
}

interface BlobSignature {
  signature: string;
  sha256: string;
}

export interface CloudflareSyncBaseline {
  portableScope?: string;
  cursor: number;
  records: Record<string, string>;
  blobs: Record<string, string>;
  blobSignatures: Record<string, BlobSignature>;
  syncedAt: string;
}

export interface CloudflareSyncConflict {
  collection: string;
  id: string;
}

export interface CloudflareSyncResult {
  status: "synced" | "conflict";
  pushed: number;
  pulled: number;
  uploadedBlobs: number;
  downloadedBlobs: number;
  cursor: number;
  syncedAt: string;
  conflicts: CloudflareSyncConflict[];
  message: string;
}

interface LocalRecord {
  collection: SyncCollection;
  id: string;
  payload: string;
  hash: string;
  data: Record<string, unknown>;
}

interface RemoteChange {
  seq: number;
  collection: SyncCollection;
  id: string;
  payload: string | null;
  contentHash: string;
  deleted: boolean;
  updatedAt: string;
  blobHash: string | null;
}

interface LocalChange {
  collection: SyncCollection;
  id: string;
  payload: string | null;
  hash: string;
  deleted: boolean;
  baseHash: string | null;
  blobHash: string | null;
}

const LOCAL_TABLES = [
  db.workspaces, db.collections, db.events, db.assets, db.assetRefs, db.presentations,
  db.contentRelations, db.eventCategories, db.contentBlocks, db.eventTemplates,
  db.templateVersions, db.templateNodes, db.contentLibraryItems, db.eventContentNodes,
  db.importantEvents, db.timelineViews, db.settings, db.blobs,
  db.activityIntervals, ...portableTables,
];

let activeSync: Promise<CloudflareSyncResult> | null = null;

function normalizeWorkerUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}

export function loadCloudflareSyncConfig(): CloudflareSyncConfig | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUDFLARE_SYNC_CONFIG_KEY) || "null") as Partial<CloudflareSyncConfig> | null;
    if (!parsed?.workerUrl || !parsed.token) return null;
    return {
      workerUrl: normalizeWorkerUrl(parsed.workerUrl),
      token: parsed.token,
      deviceId: parsed.deviceId || createId("device"),
      portableScope: typeof parsed.portableScope === "string" ? parsed.portableScope : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCloudflareSyncConfig(workerUrl: string, token: string, enablePortable?: boolean) {
  const normalized = normalizeWorkerUrl(workerUrl);
  if (!/^https?:\/\//i.test(normalized)) throw new Error("Worker 地址必须以 https:// 或 http:// 开头。");
  if (!token.trim()) throw new Error("请填写同步密钥。");
  const existing = loadCloudflareSyncConfig();
  const sameTarget = existing?.workerUrl === normalized && existing.token === token.trim();
  const previous = sameTarget ? existing.portableScope : undefined;
  const portableScope = enablePortable === false ? undefined : previous || (enablePortable ? createId("scope") : undefined);
  const config: CloudflareSyncConfig = { workerUrl: normalized, token: token.trim(), deviceId: existing?.deviceId ?? createId("device"), portableScope };
  if (activeSync && (!sameTarget || previous !== portableScope)) throw Error("正在同步，请稍后更改同步配置。");
  // A cursor or CAS token from another destination must never drive a write.
  if (!sameTarget) localStorage.removeItem(CLOUDFLARE_SYNC_BASELINE_KEY);
  if (!sameTarget || portableScope !== previous) localStorage.removeItem(CLOUDFLARE_SYNC_LAST_KEY);
  localStorage.setItem(CLOUDFLARE_SYNC_CONFIG_KEY, JSON.stringify(config));
  if (typeof window !== "undefined") window.dispatchEvent(new Event("life-workshop:sync-config-changed"));
  return config;
}

export function clearCloudflareSyncConfig() {
  localStorage.removeItem(CLOUDFLARE_SYNC_CONFIG_KEY);
  localStorage.removeItem(CLOUDFLARE_SYNC_BASELINE_KEY);
  localStorage.removeItem(CLOUDFLARE_SYNC_LAST_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("life-workshop:sync-config-changed"));
}

export function loadCloudflareSyncBaseline(): CloudflareSyncBaseline {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUDFLARE_SYNC_BASELINE_KEY) || "null") as Partial<CloudflareSyncBaseline> | null;
    return {
      portableScope: typeof parsed?.portableScope === "string" ? parsed.portableScope : undefined,
      cursor: Number(parsed?.cursor ?? 0),
      records: parsed?.records ?? {},
      blobs: parsed?.blobs ?? {},
      blobSignatures: parsed?.blobSignatures ?? {},
      syncedAt: parsed?.syncedAt ?? "",
    };
  } catch {
    return { cursor: 0, records: {}, blobs: {}, blobSignatures: {}, syncedAt: "" };
  }
}

export function loadLastCloudflareSyncResult(): CloudflareSyncResult | null {
  try { return JSON.parse(localStorage.getItem(CLOUDFLARE_SYNC_LAST_KEY) || "null") as CloudflareSyncResult | null; } catch { return null; }
}

function saveBaseline(baseline: CloudflareSyncBaseline) {
  localStorage.setItem(CLOUDFLARE_SYNC_BASELINE_KEY, JSON.stringify(baseline));
}

function saveLastResult(result: CloudflareSyncResult) {
  localStorage.setItem(CLOUDFLARE_SYNC_LAST_KEY, JSON.stringify(result));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("life-workshop:sync-status", { detail: result }));
}

async function sha256Hex(input: string | ArrayBuffer) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

function recordId(collection: SyncCollection, record: Record<string, unknown>) {
  return String(collection === "settings" ? record.key : record.id);
}

function recordKey(collection: SyncCollection, id: string) {
  return `${collection}:${id}`;
}

const extension = (item: {collection: string; id: string}) => item.collection === "settings" && item.id.startsWith(transferPrefix);

// The current Worker advertises no support for the new collections. Never
// flatten them into settings or infer deletions from an unsupported snapshot.
async function requireCompatibleStore() {
  const counts = await Promise.all(memoryNames.map(name => db.table(name).count()));
  if (counts.some(n => n !== 0))
    throw Error("云端尚不支持独立相册、时间线及标签关系。同步已暂停，请先导出 v7 完整备份。");
}
function requireCompatibleFields(collection: SyncCollection, row: Record<string, unknown>) {
  if (collection === "events" && (typeof row.id !== "string" || !row.id.trim() || !validPolicy(row))) {
    throw Error("事件策略无效或编号异常，已暂停同步。请核对近期安排和回忆归档。");
  }
  const fields = collection === "assets" ? ["contentHash","timeSource","captureDay","byteRevision","captureTime","captureOffset","captureInstant",
    "captureRevision","captureRaw","captureOriginal","capturePrevious","capturePrecision","orientation"]
    : collection === "assetRefs" ? ["directKey","sortKey"] : [];
  if (fields.some(k => k in row)) throw Error("云端尚不支持新版素材字段，已暂停同步。");
}
async function readLocalRecords(enabled: boolean) {
  const records = new Map<string, LocalRecord>();
  const legacy = new Map<string,string>();
  const { snapshot, storedBlobs } = await db.transaction("r", [...SYNC_COLLECTIONS, ...memoryNames, "blobs"], async () => {
    await requireCompatibleStore();
    const snapshot = await Promise.all(SYNC_COLLECTIONS.map(async collection => {
      const table = db.table(collection);
      const [rows, count] = await Promise.all([table.toArray() as Promise<Record<string, unknown>[]>, table.count()]);
      if (rows.length !== count) throw Error("本地集合未完整读取，已停止同步。");
      return { collection, rows };
    }));
    // A concurrent tab may replace an original between reads. Take the Blob
    // handles in the same snapshot and do the expensive hashing after it closes.
    return { snapshot, storedBlobs: await db.blobs.toArray() };
  });
  for (const { collection, rows } of snapshot) {
    for (const row of rows) {
      if (collection === "settings" && DEVICE_LOCAL_SETTINGS.has(String(row.key))) continue;
      const id = recordId(collection, row);
      if (!id || id === "undefined" || records.has(recordKey(collection, id))) throw Error("本地记录编号异常，已停止同步。");
      requireCompatibleFields(collection, row);
      if (extension({collection,id})) {
        // Quarantine earlier clients' cached settings. Never re-export these to
        // a different destination or treat their absence as a local deletion.
        if (enabled) legacy.set(id, stableStringify(row));
        continue;
      }
      const payload = stableStringify(row);
      records.set(recordKey(collection, id), { collection, id, payload, hash: await sha256Hex(payload), data: row });
    }
  }
  if (enabled) for (const row of await capturePortable()) {
    const payload = stableStringify(row);
    if (row.key.length > 512) throw Error("扩展记录标识超过 512 字符，已暂停同步。");
    records.set(recordKey("settings", row.key), {
      collection: "settings", id: row.key, payload, hash: await sha256Hex(payload), data: { ...row },
    });
  }
  return { records, legacy, storedBlobs };
}

function checkOriginalSize(row: Record<string, unknown>, size: number | undefined) {
  // Legacy entries may lack a size. Never accept a declared size that disagrees.
  if (row.size !== undefined && row.size !== size)
    throw Error("素材记录与原件大小不符，已暂停同步。");
}

async function prepareLocalBlobs(records: Map<string, LocalRecord>, baseline: CloudflareSyncBaseline, storedBlobs: BlobRecord[]) {
  const blobsById = new Map(storedBlobs.map((record) => [record.id, record.blob]));
  const sizes = new Map<string, number>();
  const hashes: Record<string, string> = {};
  const signatures: Record<string, BlobSignature> = {};
  const uploads = new Map<string, { sha256: string; blob: Blob }>();
  for (const record of records.values()) {
    if (record.collection !== "assets") continue;
    const blob = blobsById.get(record.id);
    if (!blob) throw Error("缺少本地素材原件，已暂停同步 · " + record.id);
    checkOriginalSize(record.data, blob.size);
    sizes.set(record.id, blob.size);
    const signature = `${String(record.data.updatedAt ?? record.data.createdAt ?? "")}|${blob.size}|${blob.type}`;
    // Legacy records have no byte revision. Size, MIME and timestamp cannot
    // prove that an original still matches the last acknowledged bytes.
    const sha256 = await sha256Hex(await blob.arrayBuffer());
    if (baseline.records[recordKey("assets", record.id)] === record.hash && baseline.blobs[record.id] !== sha256)
      throw Error("本机原件与同步基线不一致，已保留文件，请先核对备份。");
    hashes[record.id] = sha256;
    signatures[record.id] = { signature, sha256 };
    if (baseline.blobs[record.id] !== sha256) uploads.set(sha256, { sha256, blob });
  }
  return { hashes, signatures, uploads, sizes };
}

function createLocalChanges(records: Map<string, LocalRecord>, blobHashes: Record<string, string>, baseline: CloudflareSyncBaseline) {
  const changes: LocalChange[] = [];
  for (const [key, record] of records) {
    if (baseline.records[key] === record.hash) continue;
    changes.push({
      collection: record.collection,
      id: record.id,
      payload: record.payload,
      hash: record.hash,
      deleted: false,
      baseHash: baseline.records[key] ?? null,
      blobHash: record.collection === "assets" ? blobHashes[record.id] ?? null : null,
    });
  }
  const present = new Set(Array.from(records.values(), r => r.collection));
  const empty = new Set<SyncCollection>();
  for (const [key, baseHash] of Object.entries(baseline.records)) {
    const separator = key.indexOf(":");
    const collection = key.slice(0, separator) as SyncCollection;
    const id = key.slice(separator + 1);
    if (!SYNC_COLLECTIONS.includes(collection) || !id || (collection === "settings" && DEVICE_LOCAL_SETTINGS.has(id)))
      throw Error("同步基线包含未支持或未读取的集合，已阻止删除。");
    if (records.has(key) || baseHash === "deleted") continue;
    // An empty store can be an uninitialized client with a retained cursor.
    // Do not turn an entire multi-row collection into inferred tombstones.
    if (!present.has(collection)) {
      if (empty.has(collection)) throw Error("本地集合为空，已阻止整批删除。请核对本机数据和同步目标。");
      empty.add(collection);
    }
    if (collection === "assets") throw Error("本地素材缺失，已阻止向云端发送原件删除。");
    changes.push({ collection, id, payload: null, hash: "deleted", deleted: true, baseHash, blobHash: null });
  }
  return changes;
}

const incompatibleWorker = "云端未确认支持近期安排和回忆归档，已暂停同步。请升级至 v2 Worker 并停用旧接口。";
const missingPolicy = "覆盖会丢失事件策略，已暂停同步。请在新版核对近期安排和回忆归档，保留字段完整的一侧。";

async function workerFetch(config: CloudflareSyncConfig, path: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(`${config.workerUrl}${path}`, {
      ...init,
      cache: "no-store",
      redirect: "error",
      headers: { Authorization: `Bearer ${config.token}`, ...(init.headers || {}) },
    });
  } catch (error) {
    throw new Error(`无法连接 Cloudflare Worker：${error instanceof Error ? error.message : "网络错误"}`);
  }
  if ([404,405,426].includes(response.status) && (path === "/v2/status" || response.status === 426)) throw Error(incompatibleWorker);
  return response;
}

async function readError(response: Response) {
  const text = await response.text();
  const pause = pauseOnLimit(response.status, text, response.headers.get("Retry-After"));
  if (pause) return pause;
  try {
    const body = JSON.parse(text) as { error?: string; message?: string };
    if (body.error === "event_policy_required") return missingPolicy;
    return body.message || body.error || `HTTP ${response.status}`;
  } catch {
    return text || `HTTP ${response.status}`;
  }
}

export async function testCloudflareConnection(config: Pick<CloudflareSyncConfig, "workerUrl" | "token">) {
  const response = await workerFetch({ ...config, deviceId: "connection-test" }, "/v2/status");
  if (!response.ok) throw new Error(await readError(response));
  const status = await response.json().catch(() => null) as {
    ok: boolean; cursor: number; records: number; blobs: number; serverTime: string;
    protocolVersion: number; capabilities?: { eventPolicy: number; legacyBlocked: boolean };
  } | null;
  if (status?.ok !== true || status.protocolVersion !== 2 ||
      status.capabilities?.eventPolicy !== 1 || status.capabilities.legacyBlocked !== true)
    throw Error(incompatibleWorker);
  return status;
}

async function fetchRemoteChanges(config: CloudflareSyncConfig, since: number) {
  const changes: RemoteChange[] = [];
  let cursor = since;
  for (let page = 0; page < 1000; page += 1) {
    const response = await workerFetch(config, `/v2/changes?since=${cursor}&limit=200`);
    if (!response.ok) throw new Error(await readError(response));
    const body = await response.json() as { changes: RemoteChange[]; cursor: number; hasMore: boolean };
    changes.push(...body.changes);
    cursor = body.cursor;
    if (!body.hasMore) return { changes, cursor };
  }
  throw Error("云端记录超出单次核对范围，尚未完整拉取，已停止同步。");
}

function latestRemoteChanges(changes: RemoteChange[]) {
  const latest = new Map<string, RemoteChange>();
  for (const change of changes) latest.set(recordKey(change.collection, change.id), change);
  return latest;
}

function localChangeHash(change: LocalChange) {
  return change.deleted ? "deleted" : change.hash;
}

function remoteChangeHash(change: RemoteChange) {
  return change.deleted ? "deleted" : change.contentHash;
}

// An older Worker can reply 200 with a generic service banner after a
// successful v2 handshake. Only a matching receipt may reach finalizeSync.
const invalidReceipt = "云端上传回执异常，未更新本机同步进度。请确认 v2 服务正常后重试。";

async function uploadBlob(config: CloudflareSyncConfig, sha256: string, blob: Blob) {
  const response = await workerFetch(config, `/v2/blob/${sha256}`, {
    method: "PUT",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });
  if (!response.ok) throw new Error(`上传素材失败：${await readError(response)}`);
  const receipt = await response.json().catch(() => null) as { ok: boolean; sha256: string; size: number } | null;
  if (receipt?.ok !== true || receipt.sha256 !== sha256 || receipt.size !== blob.size)
    throw Error(invalidReceipt);
}

async function downloadBlob(config: CloudflareSyncConfig, sha256: string, type: string) {
  const response = await workerFetch(config, `/v2/blob/${sha256}`);
  if (!response.ok) throw new Error(`下载素材失败：${await readError(response)}`);
  const buffer = await response.arrayBuffer();
  if (await sha256Hex(buffer) !== sha256) throw Error("下载原件校验失败，未覆盖本机素材。");
  return new Blob([buffer], { type: response.headers.get("Content-Type") || type || "application/octet-stream" });
}

function readRemoteRecord(change: RemoteChange) {
  if (!SYNC_COLLECTIONS.includes(change.collection) || !change.payload) throw Error("云端记录缺失或格式不支持。");
  const data = JSON.parse(change.payload) as Record<string, unknown>;
  if (!data || recordId(change.collection, data) !== change.id)
    throw Error("云端记录编号与内容不一致，已停止应用。");
  requireCompatibleFields(change.collection, data);
  return data;
}

async function applyRemoteChanges(
  config: CloudflareSyncConfig,
  remote: Map<string, RemoteChange>,
  records: Map<string, LocalRecord>,
  localHashes: Record<string, string>,
  consumedCache: Map<string,string>,
  checkConfig: () => void,
  skipKeys = new Set<string>(),
) {
  const writes: Array<{ collection: SyncCollection; id: string; data: Record<string, unknown> | null }> = [];
  const downloaded: BlobRecord[] = [];
  let downloadedBlobs = 0;
  for (const [key, change] of remote) {
    if (skipKeys.has(key) || (change.deleted && !records.has(key))) continue;
    if (!change.deleted && records.get(key)?.hash === change.contentHash) continue;
    if (change.deleted) {
      if (change.collection === "assets") throw Error("云端删除与本机原件冲突，已保留本地素材，请核对备份。");
      writes.push({ collection: change.collection, id: change.id, data: null });
      continue;
    }
    const data = readRemoteRecord(change);
    if (change.collection === "settings" && change.id.startsWith(transferPrefix)
        && (!change.payload || stableStringify(data) !== change.payload || await sha256Hex(change.payload) !== change.contentHash || data.value == null))
      throw Error("云端扩展记录校验未通过。");
    if (change.collection === "assets" && change.blobHash && localHashes[change.id] !== change.blobHash) {
      const blob = await downloadBlob(config, change.blobHash, String(data.type ?? ""));
      checkOriginalSize(data, blob.size);
      downloaded.push({ id: change.id, blob });
      downloadedBlobs += 1;
    }
    writes.push({ collection: change.collection, id: change.id, data });
  }
  if (writes.length || downloaded.length || consumedCache.size) {
    const extra = writes.filter(extension).map(w => ({ key: w.id, value: w.data?.value ?? null }));
    const before = [...records.values()].filter(extension).map(w => ({ key: w.id, value: w.data.value }));
    const transaction = await preparePortable(extra, before, "sync");
    await transaction(apply => db.transaction("rw", [...LOCAL_TABLES, ...memoryNames], async () => {
      await requireCompatibleStore();
      for (const write of writes) {
        if (extension(write)) continue;
        const table = db.table(write.collection);
        const current = await table.get(write.id);
        const snapshot = records.get(recordKey(write.collection, write.id));
        if ((current === undefined ? undefined : stableStringify(current)) !== snapshot?.payload) {
          throw new Error("同步期间本地记录发生变化，已暂停覆盖，请重新同步。");
        }
        if (write.collection === "assets") {
          // A second tab can change only the Blob while the download is in
          // flight. Check under the same write lock, including absent rows.
          const stored = await db.blobs.get(write.id);
          const digest = stored && await Dexie.waitFor(stored.blob.arrayBuffer().then(sha256Hex));
          if (digest !== localHashes[write.id])
            throw Error("同步期间本机原件发生变化，已暂停覆盖，请重新同步。");
        }
        if (write.data) await table.put(write.data);
        else await table.delete(write.id);
      }
      if (downloaded.length) await db.blobs.bulkPut(downloaded);
      // Remove a legacy envelope only in the same transaction that materializes
      // its corresponding Worker history. A changed cache forces a fresh pull.
      for (const [key, payload] of consumedCache) {
        const current: SettingRecord | undefined = await db.settings.get(key);
        if (!current || stableStringify(current) !== payload) throw Error("同步缓存已变化，请重新同步。");
        await db.settings.delete(key);
      }
      checkConfig();
      await apply();
      checkConfig();
    }));
  }
  return { applied: writes.length, downloadedBlobs };
}

async function pushChanges(config: CloudflareSyncConfig, changes: LocalChange[], checkConfig: () => void, pullCursor: number) {
  let pushed = 0;
  // The reply cursor is only a consistency check. It may include other
  // devices' changes, which the next pull still needs to see.
  let lastReceiptCursor = pullCursor;
  for (let offset = 0; offset < changes.length; offset += 100) {
    const batch = changes.slice(offset, offset + 100).map((change) => ({
      collection: change.collection,
      id: change.id,
      payload: change.payload,
      deleted: change.deleted,
      baseHash: change.baseHash,
      blobHash: change.blobHash,
    }));
    checkConfig();
    const response = await workerFetch(config, "/v2/changes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ changes: batch }),
    });
    if (response.status === 409) {
      const body = await response.json() as { conflicts?: Array<{ collection: string; id: string }> };
      throw new CloudflareConflictError(body.conflicts ?? []);
    }
    if (!response.ok) throw new Error(await readError(response));
    const receipt = await response.json().catch(() => null) as { accepted: number; cursor: number } | null;
    // Idempotent retries can legitimately insert zero rows.
    if (!receipt || !Number.isSafeInteger(receipt.accepted) || receipt.accepted < 0 || receipt.accepted > batch.length ||
        !Number.isSafeInteger(receipt.cursor) || receipt.cursor < lastReceiptCursor + receipt.accepted)
      throw Error(invalidReceipt);
    lastReceiptCursor = receipt.cursor;
    pushed += receipt.accepted;
  }
  return pushed;
}

class CloudflareConflictError extends Error {
  conflicts: CloudflareSyncConflict[];
  constructor(conflicts: CloudflareSyncConflict[]) {
    super("云端记录已变化，需要重新同步。");
    this.conflicts = conflicts;
  }
}

async function runSync(config: CloudflareSyncConfig, resolution?: "local" | "cloud"): Promise<CloudflareSyncResult> {
  const saved = localStorage.getItem(CLOUDFLARE_SYNC_CONFIG_KEY);
  const checkConfig = () => {
    if (localStorage.getItem(CLOUDFLARE_SYNC_CONFIG_KEY) !== saved)
      throw Error("同步目标或授权已更改，请重新同步。");
  };
  const baseline = loadCloudflareSyncBaseline();
  const enabled = Boolean(config.portableScope);
  const { records: localRecords, legacy, storedBlobs } = await readLocalRecords(enabled);
  const firstPortable = enabled && baseline.portableScope !== config.portableScope;
  if (!enabled || firstPortable) {
    // Old devices may have advanced the common cursor without materializing
    // virtual rows. Never infer missing local objects are remote deletions.
    for (const key of Object.keys(baseline.records))
      if (key.startsWith("settings:" + transferPrefix)) delete baseline.records[key];
  }
  const localBlobs = await prepareLocalBlobs(localRecords, baseline, storedBlobs);
  const localChanges = createLocalChanges(localRecords, localBlobs.hashes, baseline);
  const oversized = localChanges.filter(change => !change.deleted && change.payload !== null && change.payload.length > SYNC_RECORD_CHAR_LIMIT);
  if (oversized.length) {
   const names = oversized.slice(0, 3).map(change => `${change.collection}:${change.id}`).join("、");
   const more = oversized.length > 3 ? ` 等 ${oversized.length} 条` : "";
   throw new Error(`无法同步：本机记录 ${names}${more} 超过 ${SYNC_RECORD_CHAR_LIMIT.toLocaleString("en-US")} 字符上限。请先删除或压缩其中的照片或视频，再重试；本次未上传任何改动。`);
  }
  checkConfig();
  // Negotiate on every run, including retries and forced conflict resolution.
  // Keep the v1 baseline: the change log and CAS hashes have not changed.
  await testCloudflareConnection(config);
  checkConfig();
  const replay = firstPortable || legacy.size > 0;
  const remote = await fetchRemoteChanges(config, replay ? 0 : baseline.cursor);
  checkConfig();
  if (remote.changes.some(c => !SYNC_COLLECTIONS.includes(c.collection)))
    throw Error("云端含未支持的集合，已停止同步且未推进游标。");
  await requireCompatibleStore();
  const consumedCache = new Map<string,string>();
  // Re-read only the extended history when opting in. Previously acknowledged
  // ordinary records must not be reapplied on top of local edits.
  const remoteLatest = latestRemoteChanges(remote.changes.filter(change => {
    if (!extension(change)) return !replay || change.seq > baseline.cursor;
    if (!enabled) return false;
    if (change.payload && legacy.get(change.id) === change.payload)
      consumedCache.set(change.id, change.payload);
    return true;
  }));
  const eventRows = new Map<string, Record<string, unknown>>();
  // Ignore echoes of acknowledged uploads, even if the user has edited again.
  for (const [key, change] of remoteLatest) {
    if (change.collection === "events" && !change.deleted) {
      const data = readRemoteRecord(change);
      if (!change.payload || await sha256Hex(change.payload) !== change.contentHash)
        throw Error("云端事件摘要校验失败，已暂停同步。");
      eventRows.set(key, data);
    }
    // Check media before echo filtering and conflict resolution. Keeping local
    // changes must never overwrite fields an older client cannot represent.
    if (!change.deleted && (change.collection === "assets" || change.collection === "assetRefs")) {
      const data = readRemoteRecord(change);
      if (!change.payload || await sha256Hex(change.payload) !== change.contentHash)
        throw Error("云端素材或引用记录校验失败，已暂停同步。");
      if (change.collection === "assets" && localBlobs.hashes[change.id] === change.blobHash)
        checkOriginalSize(data, localBlobs.sizes.get(change.id));
    }
    if (change.collection === "assets" && !change.deleted) {
      if (!change.blobHash || !/^[a-f0-9]{64}$/.test(change.blobHash))
        throw Error("云端素材记录或原件摘要校验失败，已暂停同步。");
      // The Worker's CAS token represents metadata only. Equal rows with
      // different bytes cannot be treated as echoes, even on first sync.
      if ((baseline.records[key] === change.contentHash && baseline.blobs[change.id] !== change.blobHash)
        || (localRecords.get(key)?.hash === change.contentHash && localBlobs.hashes[change.id] !== change.blobHash))
        throw Error("云端与本机的素材记录相同但原件不一致，已暂停同步。");
    }
    if (baseline.records[key] === change.contentHash) {
      remoteLatest.delete(key);
    }
  }
  const localChangeByKey = new Map(localChanges.map((change) => [recordKey(change.collection, change.id), change]));
  const conflicts: CloudflareSyncConflict[] = [];
  for (const [key, localChange] of localChangeByKey) {
    const remoteChange = remoteLatest.get(key);
    if (remoteChange && localChangeHash(localChange) !== remoteChangeHash(remoteChange)) {
      conflicts.push({ collection: localChange.collection, id: localChange.id });
    }
  }
  if (conflicts.length && !resolution) {
    const result: CloudflareSyncResult = {
      status: "conflict", pushed: 0, pulled: 0, uploadedBlobs: 0, downloadedBlobs: 0,
      cursor: baseline.cursor, syncedAt: new Date().toISOString(), conflicts,
      message: `发现 ${conflicts.length} 条记录在两端同时变化，已暂停覆盖。`,
    };
    saveLastResult(result);
    return result;
  }

  const conflictKeys = new Set(conflicts.map((item) => recordKey(item.collection as SyncCollection, item.id)));
  const skipRemote = resolution === "local" ? conflictKeys : new Set<string>();
  checkConfig();
  // Never resolve a same-ID update by erasing a policy, even on an explicit
  // conflict choice. Historical rows with no policy remain valid as-is.
  for (const [key, cloud] of eventRows) {
    const local = localRecords.get(key)?.data;
    if (!local) continue;
    const pushing = skipRemote.has(key) || (!remoteLatest.has(key) && localChangeByKey.has(key));
    if (!pushing && !remoteLatest.has(key)) continue;
    const [before, after] = pushing ? [cloud, local] : [local, cloud];
    if (policyKeys.some(k => before[k] !== undefined && after[k] === undefined))
      throw Error(missingPolicy);
  }
  const applied = await applyRemoteChanges(config, remoteLatest, localRecords, localBlobs.hashes, consumedCache, checkConfig, skipRemote);

  const pending = localChanges.filter(change =>
    resolution !== "cloud" || !conflictKeys.has(recordKey(change.collection, change.id)));
  const uploaded = new Set<string>();
  for (const change of pending) {
    if (change.deleted || change.collection !== "assets" || !change.blobHash || uploaded.has(change.blobHash)) continue;
    const upload = localBlobs.uploads.get(change.blobHash);
    if (upload) {
      checkConfig();
      await uploadBlob(config, upload.sha256, upload.blob);
      uploaded.add(change.blobHash);
    }
  }
  const changesToPush = pending.map((change) => {
    const key = recordKey(change.collection, change.id);
    const remoteConflict = resolution === "local" && conflictKeys.has(key) ? remoteLatest.get(key) : undefined;
    return remoteConflict ? { ...change, baseHash: remoteConflict.contentHash } : change;
  });
  let pushed = 0;
  try {
    pushed = await pushChanges(config, changesToPush, checkConfig, remote.cursor);
    checkConfig();
  } catch (error) {
    checkConfig();
    if (error instanceof CloudflareConflictError) return handleConflictResponse(config, error.conflicts, baseline);
    throw error;
  }
  // A fresh status cursor or DB read could acknowledge unseen concurrent edits.
  const records = Object.fromEntries([...localRecords].map(([key, record]) => [key, record.hash]));
  // The Worker retains a deleted record with the literal hash "deleted".
  // Re-creating a template with the same ID must compare against that marker.
  for (const [key, hash] of Object.entries(baseline.records))
    if (hash === "deleted" && !localRecords.has(key)) records[key] = hash;
  for (const change of pending)
    if (change.deleted)
      records[recordKey(change.collection, change.id)] = "deleted";
  for (const [key, change] of remoteLatest) {
    if (skipRemote.has(key)) continue;
    if (change.deleted) records[key] = "deleted";
    else records[key] = change.contentHash;
    if (change.collection === "assets") {
      delete localBlobs.signatures[change.id];
      if (change.deleted || !change.blobHash) delete localBlobs.hashes[change.id];
      else localBlobs.hashes[change.id] = change.blobHash;
    }
  }
  return finalizeSync({
    portableScope: config.portableScope, cursor: remote.cursor, records, blobs: localBlobs.hashes,
    blobSignatures: localBlobs.signatures, syncedAt: new Date().toISOString(),
  }, pushed, applied.applied, uploaded.size, applied.downloadedBlobs);
}

async function handleConflictResponse(config: CloudflareSyncConfig, conflicts: CloudflareSyncConflict[], baseline: CloudflareSyncBaseline): Promise<CloudflareSyncResult> {
  const result: CloudflareSyncResult = {
    status: "conflict", pushed: 0, pulled: 0, uploadedBlobs: 0, downloadedBlobs: 0,
    cursor: baseline.cursor, syncedAt: new Date().toISOString(), conflicts,
    message: "上传时云端记录已变化，请重新同步并选择保留版本。",
  };
  saveLastResult(result);
  return result;
}

async function finalizeSync(
  nextBaseline: CloudflareSyncBaseline,
  pushed: number,
  pulled: number,
  uploadedBlobs: number,
  downloadedBlobs: number,
) {
  saveBaseline(nextBaseline);
  if (pulled) await useAppStore.getState().initialize();
  const result: CloudflareSyncResult = {
    status: "synced", pushed: Math.max(pushed, 0), pulled: Math.max(pulled, 0),
    uploadedBlobs, downloadedBlobs, cursor: nextBaseline.cursor, syncedAt: nextBaseline.syncedAt,
    conflicts: [], message: pushed || pulled || uploadedBlobs || downloadedBlobs ? "同步完成。" : "本机和云端已是最新状态。",
  };
  saveLastResult(result);
  return result;
}

export function syncCloudflare(resolution?: "local" | "cloud", acknowledgeRestore = false) {
  if (activeSync) return activeSync;
  const config = loadCloudflareSyncConfig();
  if (!config) return Promise.reject(new Error("请先配置 Cloudflare Worker 地址和同步密钥。"));
  const saved = localStorage.getItem(CLOUDFLARE_SYNC_CONFIG_KEY);
  deferAutoSync();
  activeSync = withTransferLock(async () => {
    if (saved !== localStorage.getItem(CLOUDFLARE_SYNC_CONFIG_KEY)) throw Error("同步配置已更改，请重新同步。");
    if (restorePaused() && !acknowledgeRestore) throw Error("已覆盖恢复，请先在云同步中心确认重新同步。");
    const result = await runSync(config, resolution);
    if (acknowledgeRestore && result.status === "synced") resumeAfterRestore();
    return result;
  }).finally(() => { activeSync = null; });
  return activeSync;
}
