import { createId } from "../../../db";
import { MediaConflict, openMediaBatch } from "../mediaRepository";
import { ensureThumbnail } from "./thumbnail";

export interface ImportResult {
  name: string;
  size: number;
  status: "pending" | "added" | "reused" | "failed" | "cancelled";
  assetId?: string;
  error?: string;
  warning?: string;
}
interface Pending {
  key: string;
  started: number;
  index: number;
  hash?: string;
  result: ImportResult;
}
const prefix = "lifeWorkshop.memory.import.v1.";
const livePrefix = prefix+"active.";
const running = new Set<string>();

// The in-memory set protects this page immediately. A short renewable marker
// lets a second tab distinguish a running batch from an interrupted selection.
function inProgress(key: string) {
  const job = key.slice(prefix.length,key.lastIndexOf("."));
  return running.has(job) || Number(localStorage.getItem(livePrefix+job)) > Date.now();
}

function pendingItems(): Pending[] {
  const rows: Pending[] = [];
  try {
    for (let i=0;i<localStorage.length;i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix) || key.startsWith(livePrefix)) continue;
      try {
        const row = JSON.parse(localStorage.getItem(key) ?? "null") as Pending;
        if (row?.key !== key || !["pending","failed","cancelled"].includes(row.result?.status)
          || typeof row.result.name !== "string" || !Number.isSafeInteger(row.result.size)) continue;
        rows.push(row);
      } catch { /* A damaged entry must not hide the rest of the queue. */ }
    }
  } catch { /* Local storage may be disabled. Already committed files stay in IndexedDB. */ }
  return rows.sort((a,b)=>a.started-b.started || a.index-b.index);
}

export function readPendingImports(): ImportResult[] {
  return pendingItems().map(({result}) => result.status === "pending" && !result.error
    ? {...result,error:"等待重新选择原文件以继续。"} : result);
}

export function dismissPendingImports(): void {
  for (const row of pendingItems()) {
    try {
      if (!inProgress(row.key) && localStorage.getItem(row.key) === JSON.stringify(row))
        localStorage.removeItem(row.key);
    } catch { /* Leave unavailable or concurrently changed progress untouched. */ }
  }
}
function warn(result: ImportResult, message: string) {
  if (!result.warning?.includes(message)) result.warning = [result.warning,message].filter(Boolean).join(" ");
}
function save(item: Pending) {
  try {
    if (item.result.status === "added" || item.result.status === "reused") localStorage.removeItem(item.key);
    else localStorage.setItem(item.key,JSON.stringify(item));
    return true;
  } catch { warn(item.result,"本机无法保存进度，刷新后请重新选择文件。"); return false; }
}
function outOfSpace(error: unknown) {
  const failure = error as {name?:string; inner?:{name?:string}};
  return [failure?.name,failure?.inner?.name].includes("QuotaExceededError");
}

export async function importBatch(
  files: File[], onChange?: (items:ImportResult[])=>void, signal?: AbortSignal,
): Promise<ImportResult[]> {
  if (!files.length) return [];
  const job = createId("import");
  running.add(job);
  const renew = () => {
    try { localStorage.setItem(livePrefix+job,String(Date.now()+120_000)); }
    catch { /* Per-file progress reports storage errors. */ }
  };
  const release = () => {
    try { localStorage.removeItem(livePrefix+job); } catch { /* Expires on its own. */ }
  };
  renew();
  const batch = openMediaBatch();
  const timer = setInterval(renew,30_000);
  if (typeof window !== "undefined") window.addEventListener("pagehide",release);
  try {
    return await runBatch(batch,job,files,onChange,signal);
  } finally {
    batch.close();
    clearInterval(timer);
    if (typeof window !== "undefined") window.removeEventListener("pagehide",release);
    running.delete(job);
    release();
  }
}

async function runBatch(
  batch: ReturnType<typeof openMediaBatch>, job: string, files: File[], onChange?: (items:ImportResult[])=>void, signal?: AbortSignal,
): Promise<ImportResult[]> {
  const prior = pendingItems();
  const started = Date.now();
  const items: Pending[] = files.map((file,index)=>({
    key:prefix+job+"."+index, started, index,
    result:{name:file.name.split(/[\\/]/).pop() || "未命名文件",size:file.size,status:"pending"},
  }));
  const snapshot = () => items.map(item=>({...item.result}));
  // Keep per-file durable markers independent of view refreshes. Notify on
  // the first result, then every 1% (at least 16 files) or 100 ms of work.
  const stride = Math.max(16,Math.ceil(items.length/100));
  let reported = 0, reportedAt = started;
  function report(completed?: number) {
    if (!onChange) return;
    if (completed !== undefined) {
      const now = Date.now();
      if (reported && completed-reported < stride && now-reportedAt < 100) return;
      reported = completed;
      reportedAt = now;
    }
    try { onChange?.(snapshot()); } catch { /* Rendering is not part of the file transaction. */ }
  }
  items.forEach(save);
  report();

  // Only retire an earlier marker after the replacement marker or the actual
  // bytes have committed. Filenames never decide whether media is reused.
  function retire(item: Pending) {
    const index = prior.findIndex(row=>row.result.size===item.result.size &&
      (row.hash ? row.hash===item.hash : row.result.name===item.result.name));
    if (index < 0) return;
    const [old] = prior.splice(index,1);
    try {
      if (!inProgress(old.key) && localStorage.getItem(old.key) === JSON.stringify(old)) localStorage.removeItem(old.key);
    } catch { warn(item.result,"先前进度尚未清除，重选会核对已入库的原件。"); }
  }

  // Single-file pipeline caps memory on phones. A completed commit is never
  // rolled back by a later cancellation, quota error or decoder failure.
  for (const item of items) {
    const result = item.result;
    if (signal?.aborted) break;
    try {
      for (let attempt=0;;attempt++) {
        let media;
        try {
          media = await batch.prepare(files[item.index]);
          item.hash = media.hash;
          save(item);
          if (signal?.aborted) break;
          await batch.commit(media);
        } catch (error) {
          // Re-read a winning concurrent writer once. Never silently use a stale ID.
          if (error instanceof MediaConflict) {
            batch.invalidate();
            if (!attempt && !signal?.aborted) continue;
          }
          throw error;
        }
        result.assetId = media.asset.id;
        result.status = media.reused ? "reused" : "added";
        if (media.warning) warn(result,media.warning);
        retire(item);
        save(item);
        report(item.index+1);
        if (media.asset.kind === "image" || media.asset.kind === "video") {
          const preview = await ensureThumbnail(media.asset.id,320,signal).catch(()=>undefined);
          if (!preview && !signal?.aborted) warn(result,"原件已保存，预览暂不可用，可稍后重试。");
        }
        break;
      }
    } catch (error) {
      if (signal?.aborted) break;
      result.status = "failed";
      if (outOfSpace(error)) {
        result.error = "本机空间不足，已暂停导入。请腾出空间后重新选择文件。";
        for (const later of items.slice(item.index+1)) {
          later.result.error = "空间不足，等待重新选择文件。";
          if (save(later)) retire(later);
        }
        if (save(item)) retire(item);
        break;
      }
      result.error = error instanceof Error && error.name === "Error" ? error.message : "无法读取或保存文件，请重新选择后重试。";
      if (save(item)) retire(item);
      report(item.index+1);
    }
  }
  if (signal?.aborted) {
    for (const item of items) if (item.result.status === "pending") {
      item.result.status = "cancelled";
      if (save(item)) retire(item);
    }
  }
  report();
  return snapshot();
}
