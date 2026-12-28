import { useEffect, useState } from "react";
import { Clock3, Undo2 } from "lucide-react";
import { db } from "../../db";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { previewCorrections, saveCorrections, type CaptureAsset, type CaptureEdit } from "../../lib/memory/import/correction";
import type { CaptureReading } from "../../lib/memory/import/metadata";

const sources = { unknown: "未知", exif: "EXIF 拍摄", digitized: "数字化", video: "视频容器创建", manual: "手动修正" };
const input = "h-11 w-full min-w-0 max-w-full rounded-xl border bg-background px-3 text-base";
function describe(r: CaptureReading) {
  if (!r.captureDay) return "拍摄日期未知";
  return [r.captureDay, r.captureTime, r.captureOffset ? "UTC" + r.captureOffset : "无时区偏移",
    "·", sources[r.timeSource ?? "unknown"]].filter(Boolean).join(" ");
}
function message(error: unknown) {
  return error instanceof Error ? error.message : "无法读取或保存拍摄时间，请重试";
}

export function CaptureEditor({ assetIds, onClose, onChanged }: {
  assetIds: string[]; onClose: () => void; onChanged: () => Promise<void>;
}) {
  const selection = JSON.stringify([...new Set(assetIds)]);
  const [loaded, setLoaded] = useState<{ selection: string; assets: CaptureAsset[] }>();
  const [mode, setMode] = useState<CaptureEdit["mode"]>("set");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [offset, setOffset] = useState("");
  const [minutes, setMinutes] = useState("");
  const [clearOffset, setClearOffset] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [limit, setLimit] = useState(12);

  useEffect(() => {
    let alive = true;
    setError("");
    db.assets.bulkGet(JSON.parse(selection) as string[]).then(rows => {
      if (!alive) return;
      if (!rows.length || rows.some(r => !r)) { setError("所选素材已变化，请重新选择"); return; }
      setLoaded({ selection, assets: rows.filter((r): r is NonNullable<typeof r> => !!r) });
    }).catch(e => { if (alive) setError(message(e)); });
    return () => { alive = false; };
  }, [selection]);

  const assets = loaded?.selection === selection ? loaded.assets : [];
  const edit: CaptureEdit = mode === "undo" ? { mode } : mode === "shift"
    ? { mode, minutes: Number(minutes) }
    : { mode, day: day || undefined, time: time || undefined, offset: clearOffset ? null : offset.trim() || undefined,
      missingOnly: assets.length > 1 && missingOnly };
  let preview: ReturnType<typeof previewCorrections> | undefined;
  let invalid = "";
  try { preview = previewCorrections(assets, edit); }
  catch (e) { invalid = message(e); }

  async function save() {
    if (busy || !preview?.count || committed) return;
    setError("");
    setBusy(true);
    try {
      await saveCorrections(assets, edit);
      setCommitted(true);
      try { await onChanged(); }
      catch { setError("拍摄时间已保存，请刷新资料库查看。"); return; }
      onClose();
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent data-capture-editor className="flex max-h-[calc(100dvh-32px)] flex-col">
      <DialogHeader className="shrink-0 px-4 py-3 pr-14 sm:px-6">
        <DialogTitle className="flex items-center gap-2"><Clock3 size={18}/>修正拍摄时间</DialogTitle>
        <DialogDescription>仅调整资料库时间和建议分组，保留原件及事件日期。</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:px-6">
        <fieldset disabled={busy || committed} className="min-w-0 space-y-3 text-sm">
          <label className="grid gap-1">修正方式
            <select data-capture-mode value={mode} className={input} onChange={e => { setMode(e.target.value as CaptureEdit["mode"]); setError(""); }}>
              <option value="set">指定日期、时间或时区</option>
              <option value="shift">按分钟平移</option>
              <option value="undo">撤销上次修正</option>
            </select>
          </label>
          {mode === "set" && <>
            <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
              <label className="col-span-2 grid min-w-0 gap-1 sm:col-span-1">当地日期
                <input type="date" data-capture-day value={day} className={input} onChange={e => setDay(e.target.value)}/>
              </label>
              <label className="grid min-w-0 gap-1">当地时间
                <input type="time" data-capture-time value={time} className={input} onChange={e => setTime(e.target.value)}/>
              </label>
              <label className="grid min-w-0 gap-1">时区偏移
                <input data-capture-offset placeholder="+08:00" value={offset} maxLength={6} disabled={clearOffset}
                  className={input} onChange={e => setOffset(e.target.value)}/>
              </label>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">留空保留原值。设置偏移不会移动当地时间，未填写日期的素材需先补日期。</p>
            <div className="flex flex-wrap gap-x-5">
              <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={clearOffset}
                onChange={e => setClearOffset(e.target.checked)}/>清除时区偏移</label>
              {assets.length > 1 && <label className="flex min-h-10 items-center gap-2"><input type="checkbox" data-capture-missing
                checked={missingOnly} onChange={e => setMissingOnly(e.target.checked)}/>仅补缺失日期</label>}
            </div>
          </>}
          {mode === "shift" && <>
            <label className="grid gap-1">平移分钟数
              <input data-capture-minutes type="number" step="1" placeholder="例：向前 1 小时填 -60" className={input}
                value={minutes} onChange={e => setMinutes(e.target.value)}/>
            </label>
            <p className="text-xs leading-5 text-muted-foreground">按当地时钟平移，保留时区偏移。只有日期时可按整天调整，每天 1440 分钟。</p>
          </>}
          {mode === "undo" && <p>将每项恢复到各自上次修正前的时间。没有修正记录的项目会跳过。</p>}
        </fieldset>
        <section data-capture-preview className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="text-sm font-semibold">变更预览</h3>
            {mode !== "undo" && assets.some(a => a.capturePrevious) &&
              <Button variant="ghost" data-capture-undo disabled={busy || committed}
                onClick={() => { setMode("undo"); setError(""); }}><Undo2 size={14}/>撤销上次修正</Button>}
          </div>
          {!assets.length && !error && <p role="status">读取中…</p>}
          {!!assets.length && preview && <>
            <p role="status" className="text-sm text-primary">修改 {preview.count} 项 · 跨日 {preview.crossed} 项 · 跳过 {assets.length - preview.count} 项</p>
            <ul className="space-y-2">{preview.rows.slice(0, limit).map(({ asset, next, skip }) =>
              <li key={asset.id} className="space-y-1 break-words rounded-xl bg-muted/60 p-3 text-xs leading-5">
                <strong className="block break-all text-sm">{asset.name}</strong>
                {asset.capturePrevious && asset.captureOriginal && <div className="text-muted-foreground">原始 · {describe(asset.captureOriginal)}</div>}
                <div>当前 · {describe(asset)}</div>
                {next ? <div className="text-primary">修改后 · {describe(next)}</div> :
                  <div className="text-muted-foreground">{skip}</div>}
              </li>)}</ul>
            {assets.length > limit && <Button variant="ghost" onClick={() => setLimit(n => n + 24)}>查看更多预览</Button>}
          </>}
        </section>
      </div>
      {(invalid || error) && <p role="alert" className="px-4 pb-2 text-sm text-destructive">{invalid || error}</p>}
      <DialogFooter className="shrink-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="secondary" className="h-11" disabled={busy} onClick={onClose}>{committed ? "关闭" : "取消"}</Button>
        <Button data-capture-save className="h-11" disabled={busy || !preview?.count || committed} onClick={() => void save()}>
          {busy ? "保存中…" : mode === "undo" ? "确认撤销" : "保存修正"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
