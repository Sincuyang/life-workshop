import { db } from "../../../db";
import type { MediaAsset } from "../schema";

type Variant = 320 | 960;
const cache = new Map<string,Blob>();
const budget = 16 * 1024 * 1024;
let used = 0;

function token(asset: MediaAsset, edge: Variant) {
  // Verified originals use content identity. The timestamp covers old assets
  // without a digest until the first managed replacement.
  return JSON.stringify([asset.id,asset.byteRevision ?? 0,asset.contentHash ?? asset.updatedAt ?? asset.createdAt,
    asset.size,asset.kind,asset.orientation,edge,"browser-1"]);
}

function remember(key: string, blob: Blob) {
  const prev = cache.get(key);
  if (prev) { used -= prev.size; cache.delete(key); }
  if (!blob.size || blob.size > budget) return;
  cache.set(key,blob);
  used += blob.size;
  while (used > budget || cache.size > 128) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    used -= cache.get(oldest)!.size;
    cache.delete(oldest);
  }
}

function draw(blob: Blob, video: boolean, edge: Variant, signal?: AbortSignal) {
  return new Promise<Blob | undefined>(resolve => {
    const element = video ? document.createElement("video") : document.createElement("img");
    const url = URL.createObjectURL(blob);
    const ready = video ? "loadeddata" : "load";
    let done = false;
    const cancel = () => finish();
    const timer = setTimeout(cancel,6000);
    function finish(result?: Blob) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort",cancel);
      element.removeEventListener("error",cancel);
      element.removeEventListener(ready,render);
      element.removeAttribute("src");
      URL.revokeObjectURL(url);
      if ("videoWidth" in element) element.load();
      resolve(result);
    }
    function render() {
      try {
        const w = "videoWidth" in element ? element.videoWidth : element.naturalWidth;
        const h = "videoHeight" in element ? element.videoHeight : element.naturalHeight;
        if (!w || !h || w*h > 64_000_000 || signal?.aborted) return cancel();
        const scale = Math.min(1,edge/Math.max(w,h));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1,Math.round(w*scale));
        canvas.height = Math.max(1,Math.round(h*scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return cancel();
        ctx.drawImage(element,0,0,canvas.width,canvas.height);
        canvas.toBlob(result => finish(result?.size ? result : undefined),"image/webp",0.82);
      } catch { cancel(); }
    }
    try {
      if ("videoWidth" in element) {
        element.muted = true;
        element.preload = "auto";
        element.playsInline = true;
      }
      signal?.addEventListener("abort",cancel,{once:true});
      element.addEventListener("error",cancel,{once:true});
      element.addEventListener(ready,render,{once:true});
      element.src = url;
    } catch { cancel(); }
  });
}

/** Rebuildable device-local cache only. No blob URLs live past the decoder. */
export async function ensureThumbnail(assetId: string, variant: Variant = 320, signal?: AbortSignal): Promise<Blob | undefined> {
  if (typeof document === "undefined" || signal?.aborted) return;
  try {
    const asset = await db.assets.get(assetId);
    if (!asset || (asset.kind !== "image" && asset.kind !== "video") || signal?.aborted) return;
    const key = token(asset,variant);
    const cached = cache.get(key);
    if (cached) { remember(key,cached); return cached; }
    const original = await db.blobs.get(assetId);
    if (!original?.blob || signal?.aborted) return;
    const thumb = await draw(original.blob,asset.kind === "video",variant,signal);
    if (!thumb || signal?.aborted) return;
    const latest = await db.assets.get(assetId);
    if (!latest || key !== token(latest,variant) || signal?.aborted) return;
    remember(key,thumb);
    return thumb;
  } catch {
    // Callers can retry or open the original even on unsupported decoders.
    return;
  }
}
