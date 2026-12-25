import { createId, db } from "../db";
import { useAppStore } from "../store";
import type { BlobRecord } from "../types";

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
}

interface BlobSignature {
  signature: string;
  sha256: string;
}

export interface CloudflareSyncBaseline {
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
  db.activityIntervals,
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
    };
  } catch {
    return null;
  }
}

export function saveCloudflareSyncConfig(workerUrl: string, token: string) {
  const normalized = normalizeWorkerUrl(workerUrl);
  if (!/^https?:\/\//i.test(normalized)) throw new Error("Worker 地址必须以 https:// 或 http:// 开头。");
  if (!token.trim()) throw new Error("请填写同步密钥。");
  const existing = loadCloudflareSyncConfig();
  const config: CloudflareSyncConfig = { workerUrl: normalized, token: token.trim(), deviceId: existing?.deviceId ?? createId("device") };
  localStorage.setItem(CLOUDFLARE_SYNC_CONFIG_KEY, JSON.stringify(config));
  if (typeof window !== "undefined") window.dispatchEvent(new Event("life-workshop:sync-config-changed"));
  return config;
}

export function clearCloudflareSyncConfig() {
  localStorage.removeItem(CLOUDFLARE_SYNC_CONFIG_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("life-workshop:sync-config-changed"));
}

export function loadCloudflareSyncBaseline(): CloudflareSyncBaseline {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUDFLARE_SYNC_BASELINE_KEY) || "null") as Partial<CloudflareSyncBaseline> | null;
    return {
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

function stableStringify(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(",")}}`;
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

async function readLocalRecords() {
  const records = new Map<string, LocalRecord>();
  for (const collection of SYNC_COLLECTIONS) {
    const rows = await db.table(collection).toArray() as Array<Record<string, unknown>>;
    for (const row of rows) {
      if (collection === "settings" && DEVICE_LOCAL_SETTINGS.has(String(row.key))) continue;
      const id = recordId(collection, row);
      const payload = stableStringify(row);
      records.set(recordKey(collection, id), { collection, id, payload, hash: await sha256Hex(payload), data: row });
    }
  }
  return records;
}

async function prepareLocalBlobs(records: Map<string, LocalRecord>, baseline: CloudflareSyncBaseline) {
  const storedBlobs = await db.blobs.toArray();
  const blobsById = new Map(storedBlobs.map((record) => [record.id, record.blob]));
  const hashes: Record<string, string> = {};
  const signatures: Record<string, BlobSignature> = {};
  const uploads = new Map<string, { sha256: string; blob: Blob }>();
  for (const record of records.values()) {
    if (record.collection !== "assets") continue;
    const blob = blobsById.get(record.id);
    if (!blob) continue;
    const signature = `${String(record.data.updatedAt ?? record.data.createdAt ?? "")}|${blob.size}|${blob.type}`;
    const previous = baseline.blobSignatures[record.id];
    const sha256 = previous?.signature === signature && baseline.blobs[record.id] === previous.sha256
      ? previous.sha256
      : await sha256Hex(await blob.arrayBuffer());
    hashes[record.id] = sha256;
    signatures[record.id] = { signature, sha256 };
    if (baseline.blobs[record.id] !== sha256) uploads.set(sha256, { sha256, blob });
  }
  return { hashes, signatures, uploads };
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
  for (const [key, baseHash] of Object.entries(baseline.records)) {
    if (records.has(key)) continue;
    const separator = key.indexOf(":");
    const collection = key.slice(0, separator) as SyncCollection;
    const id = key.slice(separator + 1);
    changes.push({ collection, id, payload: null, hash: "deleted", deleted: true, baseHash, blobHash: null });
  }
  return changes;
}

async function workerFetch(config: CloudflareSyncConfig, path: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(`${config.workerUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.token}`, ...(init.headers || {}) },
    });
  } catch (error) {
    throw new Error(`无法连接 Cloudflare Worker：${error instanceof Error ? error.message : "网络错误"}`);
  }
  return response;
}

async function readError(response: Response) {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { error?: string; message?: string };
    return body.message || body.error || `HTTP ${response.status}`;
  } catch {
    return text || `HTTP ${response.status}`;
  }
}

export async function testCloudflareConnection(config: Pick<CloudflareSyncConfig, "workerUrl" | "token">) {
  const response = await workerFetch({ ...config, deviceId: "connection-test" }, "/v1/status");
  if (!response.ok) throw new Error(await readError(response));
  return await response.json() as { ok: boolean; cursor: number; records: number; blobs: number; serverTime: string };
}

async function fetchRemoteChanges(config: CloudflareSyncConfig, since: number) {
  const changes: RemoteChange[] = [];
  let cursor = since;
  for (let page = 0; page < 1000; page += 1) {
    const response = await workerFetch(config, `/v1/changes?since=${cursor}&limit=200`);
    if (!response.ok) throw new Error(await readError(response));
    const body = await response.json() as { changes: RemoteChange[]; cursor: number; hasMore: boolean };
    changes.push(...body.changes);
    cursor = body.cursor;
    if (!body.hasMore) break;
  }
  return { changes, cursor };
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

async function uploadBlob(config: CloudflareSyncConfig, sha256: string, blob: Blob) {
  const response = await workerFetch(config, `/v1/blob/${sha256}`, {
    method: "PUT",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });
  if (!response.ok) throw new Error(`上传素材失败：${await readError(response)}`);
}

async function downloadBlob(config: CloudflareSyncConfig, sha256: string, type: string) {
  const response = await workerFetch(config, `/v1/blob/${sha256}`);
  if (!response.ok) throw new Error(`下载素材失败：${await readError(response)}`);
  const buffer = await response.arrayBuffer();
  return new Blob([buffer], { type: response.headers.get("Content-Type") || type || "application/octet-stream" });
}

async function applyRemoteChanges(
  config: CloudflareSyncConfig,
  remote: Map<string, RemoteChange>,
  records: Map<string, LocalRecord>,
  localHashes: Record<string, string>,
  skipKeys = new Set<string>(),
) {
  const writes: Array<{ collection: SyncCollection; id: string; data: Record<string, unknown> | null }> = [];
  const downloaded: BlobRecord[] = [];
  let downloadedBlobs = 0;
  for (const [key, change] of remote) {
    if (skipKeys.has(key)) continue;
    if (!change.deleted && records.get(key)?.hash === change.contentHash) continue;
    if (change.deleted) {
      writes.push({ collection: change.collection, id: change.id, data: null });
      continue;
    }
    if (!change.payload) continue;
    const data = JSON.parse(change.payload) as Record<string, unknown>;
    if (change.collection === "assets" && change.blobHash && localHashes[change.id] !== change.blobHash) {
      downloaded.push({ id: change.id, blob: await downloadBlob(config, change.blobHash, String(data.type ?? "")) });
      downloadedBlobs += 1;
    }
    writes.push({ collection: change.collection, id: change.id, data });
  }
  if (writes.length || downloaded.length) {
    await db.transaction("rw", [...LOCAL_TABLES], async () => {
      for (const write of writes) {
        const table = db.table(write.collection);
        if (write.data) await table.put(write.data);
        else await table.delete(write.id);
      }
      if (downloaded.length) await db.blobs.bulkPut(downloaded);
    });
  }
  return { applied: writes.length, downloadedBlobs };
}

async function pushChanges(config: CloudflareSyncConfig, changes: LocalChange[]) {
  let pushed = 0;
  for (let offset = 0; offset < changes.length; offset += 100) {
    const batch = changes.slice(offset, offset + 100).map((change) => ({
      collection: change.collection,
      id: change.id,
      payload: change.payload,
      deleted: change.deleted,
      baseHash: change.baseHash,
      blobHash: change.blobHash,
    }));
    const response = await workerFetch(config, "/v1/changes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ changes: batch }),
    });
    if (response.status === 409) {
      const body = await response.json() as { conflicts?: Array<{ collection: string; id: string }> };
      throw new CloudflareConflictError(body.conflicts ?? []);
    }
    if (!response.ok) throw new Error(await readError(response));
    const body = await response.json() as { accepted: number };
    pushed += body.accepted;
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
  const baseline = loadCloudflareSyncBaseline();
  const localRecords = await readLocalRecords();
  const localBlobs = await prepareLocalBlobs(localRecords, baseline);
  const localChanges = createLocalChanges(localRecords, localBlobs.hashes, baseline);
  const remote = await fetchRemoteChanges(config, baseline.cursor);
  const remoteLatest = latestRemoteChanges(remote.changes);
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
  const applied = await applyRemoteChanges(config, remoteLatest, localRecords, localBlobs.hashes, skipRemote);

  if (resolution === "cloud") {
    for (const key of conflictKeys) {
      const remoteChange = remoteLatest.get(key);
      if (remoteChange) baseline.records[key] = remoteChange.deleted ? "" : remoteChange.contentHash;
    }
    const remainingLocal = await readLocalRecords();
    const remainingBlobs = await prepareLocalBlobs(remainingLocal, baseline);
    const remainingChanges = createLocalChanges(remainingLocal, remainingBlobs.hashes, baseline).filter((change) => !conflictKeys.has(recordKey(change.collection, change.id)));
    for (const change of remainingChanges) {
      if (!change.deleted && change.collection === "assets" && change.blobHash) {
        const blob = localBlobs.uploads.get(change.blobHash)?.blob;
        if (blob) await uploadBlob(config, change.blobHash, blob);
      }
    }
    let pushed = 0;
    try { pushed = await pushChanges(config, remainingChanges); } catch (error) {
      if (error instanceof CloudflareConflictError) return handleConflictResponse(config, error.conflicts, baseline);
      throw error;
    }
    return finalizeSync(config, baseline, pushed, applied.applied, 0, applied.downloadedBlobs, baseline.cursor);
  }

  for (const change of localChanges) {
    if (change.deleted || change.collection !== "assets" || !change.blobHash) continue;
    const upload = localBlobs.uploads.get(change.blobHash);
    if (upload) await uploadBlob(config, upload.sha256, upload.blob);
  }
  const changesToPush = localChanges.map((change) => {
    const key = recordKey(change.collection, change.id);
    const remoteConflict = resolution === "local" && conflictKeys.has(key) ? remoteLatest.get(key) : undefined;
    return remoteConflict ? { ...change, baseHash: remoteConflict.deleted ? null : remoteConflict.contentHash } : change;
  });
  let pushed = 0;
  try {
    pushed = await pushChanges(config, changesToPush);
  } catch (error) {
    if (error instanceof CloudflareConflictError) return handleConflictResponse(config, error.conflicts, baseline);
    throw error;
  }
  return finalizeSync(config, baseline, pushed, applied.applied, localBlobs.uploads.size, applied.downloadedBlobs, remote.cursor);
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
  config: CloudflareSyncConfig,
  baseline: CloudflareSyncBaseline,
  pushed: number,
  pulled: number,
  uploadedBlobs: number,
  downloadedBlobs: number,
  cursor: number,
) {
  await useAppStore.getState().initialize();
  const statusResponse = await workerFetch(config, "/v1/status");
  if (!statusResponse.ok) throw new Error(await readError(statusResponse));
  const remoteStatus = await statusResponse.json() as { cursor: number };
  const finalRecords = await readLocalRecords();
  const signatureBase: CloudflareSyncBaseline = { ...baseline, blobSignatures: baseline.blobSignatures };
  const finalBlobs = await prepareLocalBlobs(finalRecords, signatureBase);
  const nextBaseline: CloudflareSyncBaseline = {
    cursor: Math.max(cursor, remoteStatus.cursor),
    records: Object.fromEntries([...finalRecords].map(([key, record]) => [key, record.hash])),
    blobs: finalBlobs.hashes,
    blobSignatures: finalBlobs.signatures,
    syncedAt: new Date().toISOString(),
  };
  saveBaseline(nextBaseline);
  const result: CloudflareSyncResult = {
    status: "synced", pushed: Math.max(pushed, 0), pulled: Math.max(pulled, 0),
    uploadedBlobs, downloadedBlobs, cursor: nextBaseline.cursor, syncedAt: nextBaseline.syncedAt,
    conflicts: [], message: pushed || pulled || uploadedBlobs || downloadedBlobs ? "同步完成。" : "本机和云端已是最新状态。",
  };
  saveLastResult(result);
  return result;
}

export function syncCloudflare(resolution?: "local" | "cloud") {
  if (activeSync) return activeSync;
  const config = loadCloudflareSyncConfig();
  if (!config) return Promise.reject(new Error("请先配置 Cloudflare Worker 地址和同步密钥。"));
  activeSync = runSync(config, resolution).finally(() => { activeSync = null; });
  return activeSync;
}
