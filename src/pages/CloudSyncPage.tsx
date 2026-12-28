import { manualOnly, setManualOnly } from "../sync/schedule";
import { restorePaused } from "../lib/portableWorkspace";
import { useEffect, useState } from "react";
import { CheckCircle2, Cloud, CloudDownload, CloudOff, CloudUpload, KeyRound, RefreshCw, Save, Server, ShieldCheck, TriangleAlert } from "lucide-react";
import { db } from "../db";
import { Button } from "../components/ui/button";
import {
  clearCloudflareSyncConfig,
  loadCloudflareSyncConfig,
  loadLastCloudflareSyncResult,
  saveCloudflareSyncConfig,
  syncCloudflare,
  testCloudflareConnection,
  type CloudflareSyncResult,
} from "../sync/cloudflare";
import { useAppStore } from "../store";

interface RemoteStatus {
  ok: boolean;
  cursor: number;
  records: number;
  blobs: number;
  serverTime: string;
}

const DEFAULT_CLOUDFLARE_WORKER_URL = "https://life-workshop-sync.sincuyang-life-workshop.workers.dev";

export function CloudSyncPage() {
  const { events, assets, workspaces, initialize } = useAppStore();
  const [manual, setManual] = useState(manualOnly);
  const existing = loadCloudflareSyncConfig();
  const [workerUrl, setWorkerUrl] = useState(existing?.workerUrl ?? DEFAULT_CLOUDFLARE_WORKER_URL);
  const [token, setToken] = useState(existing?.token ?? "");
  const sameTarget = workerUrl.trim().replace(/\/+$/, "") === existing?.workerUrl && token.trim() === existing?.token;
  const extended = sameTarget && Boolean(existing?.portableScope);
  const [remote, setRemote] = useState<RemoteStatus | null>(null);
  const [last, setLast] = useState<CloudflareSyncResult | null>(() => loadLastCloudflareSyncResult());
  const [blobCount, setBlobCount] = useState(0);
  const [busy, setBusy] = useState<"" | "test" | "sync" | "local" | "cloud">("");
  const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  useEffect(() => {
    void db.blobs.count().then(setBlobCount);
    const onStatus = (event: Event) => setLast((event as CustomEvent<CloudflareSyncResult>).detail);
    window.addEventListener("life-workshop:sync-status", onStatus);
    return () => window.removeEventListener("life-workshop:sync-status", onStatus);
  }, []);

  function persistConfig(enablePortable?: boolean) {
    const config = saveCloudflareSyncConfig(workerUrl, token, enablePortable);
    if (!sameTarget || enablePortable !== undefined) {
      setLast(null);
      setRemote(null);
    }
    setWorkerUrl(config.workerUrl);
    setToken(config.token);
    return config;
  }

  function togglePortable() {
    const action = extended ? "停止扩展同步" : "启用扩展同步";
    if (!window.confirm(extended
      ? "停止同步作品模板、编排和探索主题？本机与云端的这些数据都会保留。"
      : `确认向 ${workerUrl.trim()} 同步所有工作空间的作品模板（含内嵌照片和视频）、时间编排、探索主题及关联（含回收站和删除标记）？手动和自动同步均会包含这些数据。建议先导出完整备份，并将其他设备升级到支持 v6 备份的版本。`)) return;
    try {
      persistConfig(!extended);
      setMessage({ type: "success", text: `已${action}。下一次同步时生效。` });
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "配置保存失败。" });
    }
  }

  async function test() {
    setBusy("test"); setMessage(null); setRemote(null);
    try {
      const config = persistConfig();
      const status = await testCloudflareConnection(config);
      setRemote(status);
      setMessage({ type: "success", text: `连接成功，已确认 v2 事件保护。云端有 ${status.records} 条记录、${status.blobs} 个媒体对象，当前游标 #${status.cursor}。` });
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "连接测试失败。" });
    } finally { setBusy(""); }
  }

  async function runSync(resolution?: "local" | "cloud") {
    const resume = restorePaused();
    if (resume && !window.confirm("覆盖恢复后，首次同步会重新核对所有云端数据。云端独有的内容可能重新下载，双方不同的记录会提示冲突。继续吗？")) return;
    setBusy(resolution ?? "sync"); setMessage(null);
    try {
      const config = persistConfig();
      const result = await syncCloudflare(resolution, resume);
      setLast(result);
      if (result.status === "conflict") {
        setMessage({ type: "info", text: result.message });
      } else {
        setRemote(await testCloudflareConnection(config));
        await initialize();
        setBlobCount(await db.blobs.count());
        setMessage({ type: "success", text: `${result.message} 上传 ${result.pushed} 条、下载 ${result.pulled} 条，媒体上传 ${result.uploadedBlobs} 个、下载 ${result.downloadedBlobs} 个。` });
      }
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "同步失败。" });
    } finally { setBusy(""); }
  }

  function forget() {
    if (!window.confirm("清除本机保存的 Worker 地址和同步密钥？云端数据不会删除。")) return;
    clearCloudflareSyncConfig(); setWorkerUrl(""); setToken(""); setRemote(null); setLast(null);
    setMessage({ type: "info", text: "已清除本机同步配置。" });
  }

  return <div className="scrollbar-thin h-full overflow-auto">
    <div className="mx-auto grid w-full max-w-[1060px] gap-6 px-5 py-7 lg:px-8">
      {restorePaused() && <p role="status" className="rounded-xl border bg-card p-4 text-sm">已覆盖恢复，自动同步暂停。点击「立即同步」核对云端和本机，成功后恢复自动同步。</p>}
      <section className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-6 shadow-sm sm:flex-row sm:items-center">
        <div><div className="mb-1 flex items-center gap-2 text-xs font-medium text-primary"><Cloud className="h-3.5 w-3.5"/>Cloudflare Workers + D1 + KV</div><h2 className="mt-1 text-xl font-semibold">多设备云同步中心</h2><p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">记录、照片和附件按原设置同步。作品模板、时间编排和探索主题需单独开启。同步不会替代独立备份，删除操作也可能同步传播。</p></div>
        <Button onClick={() => void runSync()} disabled={Boolean(busy) || !workerUrl.trim() || !token.trim()} data-sync-now><RefreshCw className={`h-4 w-4 ${busy === "sync" ? "animate-spin" : ""}`}/>{busy === "sync" ? "正在同步…" : "立即同步"}</Button>
      </section>

      <section className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-5 sm:flex-row sm:items-center" data-sync-scope>
        <div>
          <p className="mb-2 text-sm leading-5" data-sync-policy>近期安排和回忆归档需要 v2 云同步服务。请先更新所有设备并停用旧接口。旧版将无法同步，已下载到旧设备的离线记录仍可能显示。</p>
          <p className="mb-2 text-xs text-muted-foreground">独立相册、时间线和标签暂只支持 v7 本机备份。检测到这类数据时会暂停云同步。</p>
          <h3 className="text-sm font-semibold">{extended ? "扩展同步已开启" : "扩展同步未开启"}</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">扩展范围包括所有工作空间的作品模板及内嵌照片、视频，时间编排，探索主题、回收站和关联。开启后手动和自动同步均生效，首次将核对云端历史。更换地址或密钥后需重新确认。</p>
        </div>
        <Button data-sync-portable variant={extended ? "secondary" : "default"} onClick={togglePortable} disabled={Boolean(busy) || !workerUrl.trim() || !token.trim()}>{extended ? "停止扩展同步" : "启用扩展同步"}</Button>
      </section>

      {message && <div data-sync-message className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${message.type === "error" ? "border-destructive/35 bg-destructive/10 text-destructive" : message.type === "info" ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"}`}>{message.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0"/> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0"/>}<span>{message.text}</span></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,.72fr)]">
        <section className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex items-center gap-2"><Server className="h-4 w-4 text-primary"/><h3 className="text-sm font-semibold">连接配置</h3></div>
          <div className="grid gap-4">
            <label className="grid gap-1.5 text-xs font-medium">Worker 地址<input data-sync-worker-url value={workerUrl} onChange={(event) => setWorkerUrl(event.target.value)} placeholder="https://life-workshop-sync.你的子域.workers.dev" className="h-10 rounded-lg border bg-background px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring"/></label>
            <label className="grid gap-1.5 text-xs font-medium">同步密钥<div className="relative"><KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input data-sync-token type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="与 Worker 的 SYNC_TOKEN 相同" className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring"/></div></label>
            <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void test()} disabled={Boolean(busy) || !workerUrl.trim() || !token.trim()} data-sync-test>{busy === "test" ? <RefreshCw className="h-4 w-4 animate-spin"/> : <ShieldCheck className="h-4 w-4"/>}测试连接</Button><Button variant="ghost" onClick={forget}>清除本机配置</Button></div>
          </div>
          <p className="mt-4 rounded-lg bg-secondary/55 px-3 py-2 text-xs leading-5 text-muted-foreground">同步密钥只保存在当前设备的本地存储中，不会写入完整备份。建议为人生工坊单独设置随机长密钥。</p>
        </section>

        <aside className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex items-center gap-2"><CloudDownload className="h-4 w-4 text-primary"/><h3 className="text-sm font-semibold">同步状态</h3></div>
          <div className="grid grid-cols-2 gap-3">
            {[["本机事件", events.length], ["本机素材", assets.length], ["媒体 Blob", blobCount], ["工作空间", workspaces.length], ["云端记录", remote?.records ?? "—"], ["云端媒体", remote?.blobs ?? "—"]].map(([label, value]) => <div key={label} className="rounded-lg bg-secondary/55 p-3"><span className="block text-xs text-muted-foreground">{label}</span><strong className="mt-1 block text-lg font-semibold">{value}</strong></div>)}
          </div>
          <div className="mt-4 space-y-1.5 border-t pt-3 text-xs text-muted-foreground"><div>云端游标：{remote ? `#${remote.cursor}` : "连接测试后显示"}</div><div>上次同步：{last?.syncedAt ? new Date(last.syncedAt).toLocaleString() : "尚未同步"}</div><label className="flex items-center gap-2 py-2 text-foreground">
            <input type="checkbox" checked={manual} onChange={event => {
              setManualOnly(event.target.checked);
              setManual(event.target.checked);
            }}/>仅手动同步（本机）
          </label>
          <div>{manual ? "已暂停自动同步。需要时点击上方同步按钮。" : "仅在前台联网时自动同步，间隔至少 30 分钟。限流时延后重试。"}</div></div>
        </aside>
      </div>

      {sameTarget && last?.status === "conflict" && <section data-sync-conflicts className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5">
        <div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"/><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">检测到同步冲突</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">以下记录在手机和电脑上都发生了不同修改。自动同步已经暂停，不会擅自覆盖任何一边。</p><div className="mt-3 flex flex-wrap gap-1.5">{last.conflicts.slice(0, 12).map((conflict) => <span key={`${conflict.collection}:${conflict.id}`} className="rounded bg-card px-2 py-1 font-mono text-xs">{conflict.collection} · {conflict.id}</span>)}</div><div className="mt-4 flex flex-wrap gap-2"><Button data-sync-resolve-local onClick={() => void runSync("local")} disabled={Boolean(busy)}><CloudUpload className="h-4 w-4"/>本机版本覆盖云端</Button><Button variant="secondary" data-sync-resolve-cloud onClick={() => void runSync("cloud")} disabled={Boolean(busy)}><CloudDownload className="h-4 w-4"/>采用云端版本</Button></div></div></div>
      </section>}

      <section className="rounded-xl border bg-card p-5">
        <div className="mb-4 flex items-center gap-2"><CloudOff className="h-4 w-4 text-primary"/><h3 className="text-sm font-semibold">首次部署 Cloudflare 免费资源</h3></div>
        <ol className="grid gap-3 text-xs leading-5 text-muted-foreground sm:grid-cols-2">
          <li className="rounded-lg bg-secondary/50 p-3"><strong className="block text-foreground">1. 登录并创建 D1</strong><code className="mt-1 block break-all font-mono text-xs">npx wrangler login</code><code className="block break-all font-mono text-xs">npx wrangler d1 create life-workshop-sync</code></li>
          <li className="rounded-lg bg-secondary/50 p-3"><strong className="block text-foreground">2. 创建 KV 命名空间</strong><code className="mt-1 block break-all font-mono text-xs">npx wrangler kv namespace create life-workshop-sync-blobs</code></li>
          <li className="rounded-lg bg-secondary/50 p-3"><strong className="block text-foreground">3. 填写 database_id 并初始化</strong><code className="mt-1 block break-all font-mono text-xs">npx wrangler d1 execute life-workshop-sync --remote --file schema.sql</code></li>
          <li className="rounded-lg bg-secondary/50 p-3"><strong className="block text-foreground">4. 设置密钥并部署</strong><code className="mt-1 block break-all font-mono text-xs">npx wrangler secret put SYNC_TOKEN</code><code className="block break-all font-mono text-xs">npx wrangler deploy</code></li>
        </ol>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">项目已包含 <code>cloudflare-sync/wrangler.toml</code>、<code>schema.sql</code> 和 Worker 源码。请在 <code>cloudflare-sync</code> 目录执行上述命令，把 D1 创建后返回的 ID 填入配置。</p>
      </section>
    </div>
  </div>;
}
