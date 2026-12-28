import { db } from "../../../db";
import type { AssetRecord } from "../../../types";
import { reading, replaceCapture, type CaptureMetadata, type CaptureReading } from "./metadata";

export type CaptureAsset = AssetRecord & CaptureMetadata & {
  byteRevision?: number; contentHash?: string; deletedAt?: string; purgedAt?: string;
};
export type CaptureEdit =
  | { mode: "set"; day?: string; time?: string | null; offset?: string | null; missingOnly?: boolean }
  | { mode: "shift"; minutes: number }
  | { mode: "undo" };

function current(asset: CaptureReading): CaptureReading {
  const { captureDay, captureTime, captureOffset, capturePrecision, captureInstant, timeSource } = asset;
  return { captureDay, captureTime, captureOffset, capturePrecision, captureInstant, timeSource };
}

function previewOne(asset: CaptureAsset, edit: CaptureEdit): { next?: CaptureMetadata; skip?: string } {
  if (asset.deletedAt || asset.purgedAt) return { skip: "已移除" };
  if (asset.kind !== "image" && asset.kind !== "video") return { skip: "非照片或视频" };
  const prior = current(asset);
  const retained = {
    orientation: asset.orientation,
    captureRaw: asset.captureRaw,
    captureOriginal: asset.captureOriginal ?? prior,
    captureRevision: (asset.captureRevision ?? 0) + 1,
  };
  if (edit.mode === "undo") {
    if (!asset.capturePrevious) return { skip: "无可撤销修正" };
    return { next: { ...retained, ...current(asset.capturePrevious) } };
  }
  let day = prior.captureDay, time = prior.captureTime, offset = prior.captureOffset;
  if (edit.mode === "set") {
    if (edit.missingOnly && day) return { skip: "已有拍摄日期" };
    day = edit.day || day;
    if (edit.time !== undefined) time = edit.time ?? undefined;
    if (edit.offset !== undefined) offset = edit.offset ?? undefined;
  } else {
    if (!day) return { skip: "请先补充日期" };
    if (!Number.isSafeInteger(edit.minutes)) throw Error("请填写整数分钟");
    if (!time && edit.minutes % 1440 !== 0) return { skip: "缺少具体时间" };
    // Shift the local clock, preserving the recorded offset and fractional digits across DST.
    reading(day, time, offset, "manual");
    const clock = time?.slice(0, 5) ?? "00:00";
    const shifted = new Date(Date.parse(day + "T" + clock + "Z") + edit.minutes * 60000);
    if (!Number.isFinite(shifted.getTime()) || shifted.getUTCFullYear() < 1 || shifted.getUTCFullYear() > 9999)
      throw Error("修正后的日期超出范围");
    const iso = shifted.toISOString();
    day = iso.slice(0, 10);
    if (time) time = iso.slice(11, 16) + time.slice(5);
  }
  if (!day) return { skip: "请先补充日期" };
  if (day === prior.captureDay && time === prior.captureTime && offset === prior.captureOffset)
    return { skip: "时间未变" };
  return { next: { ...retained, ...reading(day, time, offset, "manual"), capturePrevious: prior } };
}

export function previewCorrections(assets: CaptureAsset[], edit: CaptureEdit) {
  const rows = assets.map(asset => ({ asset, ...previewOne(asset, edit) }));
  const changed = rows.filter(r => r.next);
  const crossed = changed.filter(r => r.asset.captureDay && r.next!.captureDay && r.next!.captureDay !== r.asset.captureDay);
  return { rows, count: changed.length, crossed: crossed.length };
}

function version(a: CaptureAsset) {
  return JSON.stringify([a.kind, a.name, a.createdAt, a.updatedAt, a.byteRevision, a.contentHash,
    a.deletedAt, a.purgedAt, a.captureRevision, current(a), a.captureOriginal, a.capturePrevious, a.orientation, a.captureRaw]);
}

export async function saveCorrections(assets: CaptureAsset[], edit: CaptureEdit) {
  const change = { ...edit };
  const expected = new Map(assets.map(a => [a.id, version(a)]));
  return db.transaction("rw", db.assets, async () => {
    const rows = await db.assets.bulkGet([...expected.keys()]);
    const fresh = rows.map(a => {
      if (!a || expected.get(a.id) !== version(a)) throw Error("所选素材已变化，请关闭后重新预览");
      return a;
    });
    const preview = previewCorrections(fresh, change);
    if (!preview.count) throw Error("没有需要修改的拍摄时间");
    const updatedAt = new Date().toISOString();
    const updates = preview.rows.flatMap(({ asset, next }) =>
      next ? [{ ...replaceCapture(asset, next), updatedAt }] : []);
    await db.assets.bulkPut(updates);
    return updates.length;
  });
}
