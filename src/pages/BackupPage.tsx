import { validPolicy } from "../lib/eventPolicy";
import { useEffect, useRef, useState } from "react";
import { ArchiveRestore, CheckCircle2, DatabaseBackup, Download, FileJson, ShieldCheck, Upload } from "lucide-react";
import { BACKUP_VERSION, createBackup, inspectBackupText, restoreBackup, type BackupPackage } from "../backup";
import { inspectOriginals } from "../lib/memory/compatibility";
import { memoryCounts } from "../lib/memory/archive";
import { db } from "../db";
import { useAppStore } from "../store";
import { formatBytes, formatShortDate } from "../lib/utils";
import { Button } from "../components/ui/button";

export function BackupPage() {
  const { events, assets, workspaces, collections, presentations, initialize } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPackage | null>(null);
  const [counts, setCounts] = useState<Awaited<ReturnType<typeof memoryCounts>>>();
  const [audit, setAudit] = useState<Awaited<ReturnType<typeof inspectOriginals>>>();
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    void db.settings.get("lastBackupAt").then((record) => setLastBackupAt(typeof record?.value === "string" ? record.value : null));
  }, []);

  useEffect(() => {
    void memoryCounts().then(setCounts).catch(() => setCounts(undefined));
  }, [preview]);

  async function checkOriginals() {
    setBusy(true); setMessage(null); setAudit(undefined);
    try { setAudit(await inspectOriginals()); }
    catch { setMessage({ type: "error", text: "无法完成原件核查，请检查本机存储后重试。" }); }
    finally { setBusy(false); }
  }

  async function exportBackup() {
    setBusy(true); setMessage(null);
    try {
      const { backup, text } = await createBackup();
      const blob = new Blob([text], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `人生工坊-完整备份-${backup.exportedAt.slice(0, 10)}.lifeworkshop.json`;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      await db.settings.bulkPut([{ key: "lastBackupAt", value: backup.exportedAt }, { key: "lastBackupSize", value: blob.size }]);
      setLastBackupAt(backup.exportedAt);
      setMessage({ type: "success", text: `完整备份已生成：${backup.stats.events} 个事件、${backup.stats.assets} 个素材，SHA-256 校验已写入数据包。` });
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "导出备份失败。" });
    } finally { setBusy(false); }
  }

  async function inspect(file: File) {
    setBusy(true); setMessage(null); setPreview(null);
    try {
      if (file.size > 300 * 1024 * 1024) throw new Error("备份文件超过 300 MB 检查上限。");
      setPreview(await inspectBackupText(await file.text()));
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "备份检查失败。" });
    } finally { setBusy(false); }
  }

  async function restore() {
    if (!preview) return;
    if (mode === "replace" && !window.confirm("将覆盖当前工作空间、事件、素材、相册、时间线、标签、作品模板、时间编排、探索主题和设置。已配置的云同步会暂停，需手动确认后继续。确定覆盖吗？")) return;
    setBusy(true); setMessage(null);
    try {
      const result = await restoreBackup(preview, mode);
      setAudit(undefined);
      await initialize();
      setPreview(null);
      setMessage({ type: "success", text: mode === "merge" ? `已追加为恢复副本：${result.workspaces} 个工作空间、${result.events} 个事件、${result.attachments} 个附件。现有数据保持不变。` : `已完整覆盖恢复：${result.workspaces} 个工作空间、${result.events} 个事件、${result.attachments} 个附件。` });
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "恢复备份失败。" });
    } finally { setBusy(false); }
  }

  return (
    <div className="scrollbar-thin h-full overflow-auto">
      <div className="mx-auto grid w-full max-w-[1060px] gap-6 px-5 py-7 lg:px-8">
        <section className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-6 shadow-sm sm:flex-row sm:items-center">
          <div><div className="mb-1 flex items-center gap-2 text-xs font-medium text-primary"><ShieldCheck className="h-3.5 w-3.5" />独立于同步的完整备份</div><h2 className="text-xl font-semibold">数据备份与恢复</h2><p className="mt-1.5 max-w-xl text-sm leading-6 text-muted-foreground">备份包含记录、照片与附件、作品模板、时间编排、探索主题及关联、展示方案和个人设置。请妥善保管备份文件。</p></div>
          <Button size="default" onClick={() => void exportBackup()} disabled={busy} data-export-backup><Download className="h-4 w-4" />{busy ? "正在处理…" : "导出完整备份"}</Button>
        </section>

        {message && <div data-backup-message className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${message.type === "error" ? "border-destructive/35 bg-destructive/10 text-destructive" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"}`}>{message.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <ArchiveRestore className="mt-0.5 h-4 w-4 shrink-0" />}{message.text}</div>}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[["工作空间", workspaces.length], ["栏目", collections.length], ["事件", events.length], ["资料库素材", assets.length], ["展示方案", presentations.length]].map(([label, value]) => <div key={label} className="rounded-2xl border bg-card p-4"><span className="text-xs text-muted-foreground">{label}</span><strong className="mt-2 block text-xl font-semibold">{value}</strong></div>)}
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.72fr)]">
          <section className="rounded-xl border bg-card p-5">
            <div className="mb-4 flex items-center gap-2"><FileJson className="h-4 w-4 text-primary" /><h3 className="text-sm font-semibold">检查并恢复备份</h3></div>
            <button onClick={() => fileRef.current?.click()} className="grid w-full place-items-center rounded-xl border border-dashed px-5 py-10 text-center transition-colors hover:bg-secondary/50"><Upload className="mb-2 h-7 w-7 text-muted-foreground" /><strong className="text-sm">选择 `.lifeworkshop.json` 备份文件</strong><span className="mt-1 text-xs text-muted-foreground">导入前只读检查格式、数量、附件条目与 SHA-256，不会立刻修改数据。</span></button>
            <input ref={fileRef} data-backup-file type="file" accept=".json,.lifeworkshop.json,application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void inspect(file); }} />
            <div className="mt-5 grid grid-cols-3 gap-3 text-xs"><div className="rounded-lg border bg-background p-3"><strong className="block">v{BACKUP_VERSION} 格式</strong><span className="mt-0.5 block text-muted-foreground">可读取 v1–v6 旧备份</span></div><div className="rounded-lg border bg-background p-3"><strong className="block">SHA-256</strong><span className="mt-0.5 block text-muted-foreground">校验整包及 v7 原件</span></div><div className="rounded-lg border bg-background p-3"><strong className="block">资源内嵌</strong><span className="mt-0.5 block text-muted-foreground">图片视频和文档随包迁移</span></div></div>
          </section>
          <aside className="rounded-xl border bg-card p-5">
            <div className="mb-4 flex items-center gap-2"><DatabaseBackup className="h-4 w-4 text-primary" /><h3 className="text-sm font-semibold">备份策略</h3></div>
            <div className="space-y-4 text-xs leading-5 text-muted-foreground"><div><strong className="block text-foreground">独立保存</strong>将备份放在电脑、移动硬盘或其他可信位置，不只留在浏览器里。</div><div><strong className="block text-foreground">上次导出</strong>{lastBackupAt ? formatShortDate(lastBackupAt) : "尚未导出完整备份"}</div><div><strong className="block text-foreground">同步不替代备份</strong>云端同步会传播删除，只有独立备份可以可靠恢复整库。</div></div>
          </aside>
        </div>

        <section className="rounded-xl border bg-card p-5 text-sm" data-memory-inventory>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">本机记忆与原件</h3>
            <Button data-check-originals size="sm" variant="secondary" disabled={busy} onClick={() => void checkOriginals()}>核查原件</Button>
          </div>
          <p className="mt-2 text-muted-foreground">{counts ? `相册 ${counts.albums} · 时间线 ${counts.timelines} · 标签 ${counts.tags} · 含历史关系共 ${counts.total} 条` : "本机数量待核实"}。新增记录仅保存在本机，请用 v7 备份。核查会逐个读取同大小的文件，不会修改或合并原件。</p>
          {audit && <details open className="mt-3 break-all" data-memory-audit>
            <summary>未确定拍摄日期 {audit.unknownTime} · 缺少原件 {audit.missing.length} · 缺少素材记录 {audit.orphaned.length} · 失效引用 {audit.unresolved.length} · 重复关联 {audit.repeated.length} · 疑似重复文件 {audit.duplicates.length} 组</summary>
            {Object.entries({ 缺少原件: audit.missing, 缺少记录: audit.orphaned, 失效引用: audit.unresolved, 重复关联: audit.repeated, 重复候选: audit.duplicates.map(g => g.join(" / ")) }).map(([label, ids]) =>
              ids.length > 0 && <p key={label} className="mt-2 text-xs">{label} · {ids.join("，")}</p>)}
          </details>}
        </section>
        {preview && <section data-backup-preview className="rounded-xl border border-primary/35 bg-card p-5 shadow-panel">
          <div className="mb-4 flex items-start justify-between gap-4"><div><h3 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="h-4 w-4 text-emerald-600" />备份检查通过</h3><p className="mt-1 text-xs text-muted-foreground">导出于 {formatShortDate(preview.exportedAt)} · {preview.appVersion} · SHA-256 {preview.checksum.slice(0, 16)}…</p></div><Button size="sm" variant="ghost" onClick={() => setPreview(null)}>取消</Button></div>
          <div className="mb-5 grid grid-cols-3 gap-3 sm:grid-cols-6">{[["工作空间", preview.stats.workspaces], ["栏目", preview.stats.collections], ["事件", preview.stats.events], ["素材", preview.stats.assets], ["相册", preview.stats.albums], ["独立时间线", preview.stats.timelines], ["标签", preview.stats.tags], ["记忆关联", preview.stats.memoryLinks], ["附件", preview.stats.attachments], ["附件大小", formatBytes(preview.stats.attachmentBytes)], ["作品模板", preview.stats.recipes], ["时间编排", preview.stats.arrangements], ["探索主题", preview.stats.themes], ["主题关联", preview.stats.memberships]].map(([label, value]) => <div key={label} className="rounded-lg bg-secondary/60 p-3 text-center"><strong className="block text-sm">{value}</strong><span className="text-xs text-muted-foreground">{label}</span></div>)}</div>
          {preview.payload.events.some(e=>!validPolicy(e)) && <p role="alert" className="mb-3 text-destructive">备份含无法识别的安排或归档值。恢复后会保留原值并从日常视图隐藏，请在全部事件中核对。</p>}
          {preview.formatVersion < BACKUP_VERSION && <p className="mb-3 text-sm text-amber-700">此备份不含独立相册、时间线和标签。若本机有这些数据，只能追加恢复。v6 以前的备份也可能缺少作品模板、时间编排及探索主题。</p>}
          <div className="grid gap-3 sm:grid-cols-2"><label className={`cursor-pointer rounded-lg border p-3 ${mode === "merge" ? "border-primary bg-accent" : "bg-background"}`}><input data-restore-mode="merge" type="radio" name="restoreMode" checked={mode === "merge"} onChange={() => setMode("merge")} className="mr-2" /><strong className="text-sm">追加为恢复副本</strong><span className="mt-1 block pl-5 text-xs leading-5 text-muted-foreground">保留当前数据，把备份中的工作空间以新 ID 追加，推荐用于日常恢复。</span></label><label className={`cursor-pointer rounded-lg border p-3 ${mode === "replace" ? "border-destructive bg-destructive/5" : "bg-background"}`}><input data-restore-mode="replace" type="radio" name="restoreMode" checked={mode === "replace"} onChange={() => setMode("replace")} className="mr-2" /><strong className="text-sm text-destructive">覆盖当前全部数据</strong><span className="mt-1 block pl-5 text-xs leading-5 text-muted-foreground">覆盖本机数据，云端不会立即改变。请之后在云同步中心手动核对。</span></label></div>
          <div className="mt-4 flex justify-end"><Button variant={mode === "replace" ? "destructive" : "default"} onClick={() => void restore()} disabled={busy} data-restore-backup>{busy ? "正在恢复…" : mode === "replace" ? "确认覆盖恢复" : "追加恢复到资料库"}</Button></div>
        </section>}
      </div>
    </div>
  );
}
