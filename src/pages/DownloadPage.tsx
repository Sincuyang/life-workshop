/// <reference types="vite/client" />
import { useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, Globe, HardDriveDownload, Laptop, Monitor, PackageOpen, Share2, Smartphone, Tablet, WifiOff } from "lucide-react";
import { canInstallPwa, isStandalonePwa, promptPwaInstall } from "../pwa";
import { Button } from "../components/ui/button";

// Only builds explicitly packaged for local acceptance carry this label.
const localPreview = import.meta.env.VITE_LW_ACCEPTANCE === "true";
const RELEASES_URL = "https://github.com/Sincuyang/life-workshop/releases/latest";
const SOURCE_ZIP_URL = "https://github.com/Sincuyang/life-workshop/archive/refs/heads/main.zip";
const OFFLINE_ZIP_URL = "https://github.com/Sincuyang/life-workshop/releases/latest/download/life-workshop-web.zip";
// All Android entry points must link to the same build, including the device shortcut.
const androidVersion = "0.4.3";
const ANDROID_APK_URL = `https://github.com/Sincuyang/life-workshop/releases/download/v${androidVersion}/LifeWorkshop-${androidVersion}-mobile-debug.apk`;

const platforms = [
  { id: "windows", name: "Windows", detail: "Windows 10 / 11 · Edge 或 Chrome", icon: Monitor, status: "PWA 可安装", native: "原生安装包尚未发布", install: "通过浏览器安装 PWA" },
  { id: "macos", name: "macOS", detail: "Safari、Chrome 或 Edge", icon: Laptop, status: "PWA 可安装", native: "原生安装包尚未发布", install: "添加到程序坞或安装 PWA" },
  { id: "linux", name: "Linux", detail: "Chrome、Chromium 或 Edge", icon: HardDriveDownload, status: "PWA 可安装", native: "原生安装包尚未发布", install: "通过浏览器安装 PWA" },
  { id: "android", name: "Android", detail: "Chrome / Edge · Android 6.0 及以上", icon: Smartphone, status: "GitHub 公开包", native: `v${androidVersion} · 调试签名版`, install: "下载 APK" },
  { id: "ios", name: "iPhone / iPad", detail: "Safari · iOS / iPadOS 15 及以上", icon: Tablet, status: "PWA 可安装", native: "App Store 版本尚未发布", install: "分享 → 添加到主屏幕" },
];

function detectPlatform() {
  const agent = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(agent)) return "ios";
  if (/android/.test(agent)) return "android";
  if (/macintosh|mac os x/.test(agent)) return "macos";
  if (/linux/.test(agent)) return "linux";
  return "windows";
}

export function DownloadPage() {
  const [installable, setInstallable] = useState(canInstallPwa());
  const [standalone, setStandalone] = useState(isStandalonePwa());
  const [message, setMessage] = useState("");
  const current = detectPlatform();

  useEffect(() => {
    const refresh = () => { setInstallable(canInstallPwa()); setStandalone(isStandalonePwa()); };
    window.addEventListener("lw-install-prompt-ready", refresh);
    return () => window.removeEventListener("lw-install-prompt-ready", refresh);
  }, []);

  async function install(platformId: string) {
    if (platformId === "android") {
      if (localPreview && !window.confirm("即将下载 GitHub 公开包。它可能缺少本地验收版功能，确定继续下载？")) return;
      window.location.assign(ANDROID_APK_URL);
      setMessage("正在下载 Android APK。若浏览器没有开始下载，请使用下方“下载 Android APK”入口。");
      return;
    }
    if (canInstallPwa()) {
      const accepted = await promptPwaInstall();
      setMessage(accepted ? "应用已开始安装，可以从系统应用列表或主屏幕打开。" : "已取消安装，你可以随时再次点击安装。");
      setInstallable(canInstallPwa());
      return;
    }
    if (platformId === "ios") setMessage("在 Safari 中点击底部“分享”，再选择“添加到主屏幕”。");
    else setMessage("当前浏览器没有提供安装提示。请使用 Chrome / Edge，或在地址栏右侧选择“安装人生工坊”。");
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setMessage("应用地址已复制，可以在其他设备浏览器中打开并安装。");
    } catch {
      setMessage(`请复制当前地址：${window.location.origin}`);
    }
  }

  return <div className="scrollbar-thin h-full overflow-auto" data-download-page>
    <div className="mx-auto w-full max-w-[1040px] px-3 py-5 sm:px-5 sm:py-7 lg:px-8">
      {localPreview && <aside data-local-preview className="mb-5 rounded-xl border bg-accent px-4 py-3 text-sm leading-6 text-accent-foreground">
        <strong>当前为本地验收版</strong>
        <p>下方提供 GitHub 公开版本。验收包单独分发，安装公开包可能会失去正在试用的功能。</p>
      </aside>}
      <section className="mb-7 flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end">
        <div><span className="text-xs font-medium text-primary">下载与安装</span><h2 className="mt-1 text-xl font-semibold">在不同设备上使用人生工坊</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Web / PWA 可以安装到电脑桌面或手机主屏幕，Android 公开安装包来自 GitHub，版本为 v{androidVersion}。</p></div>
        <Button onClick={() => void install(current)} data-install-current className="h-10 shrink-0"><Download className="h-4 w-4"/>{current === "android" ? "下载公开版 APK" : installable ? "安装人生工坊" : "查看当前设备安装方式"}</Button>
      </section>

      {message && <div data-download-message className="mb-5 flex items-start gap-2 rounded-lg border border-primary/25 bg-accent/60 px-3 py-2.5 text-xs leading-5 text-accent-foreground"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0"/>{message}</div>}

      <section className="mb-7 overflow-hidden rounded-xl border bg-card">
        <div className="hidden sm:grid grid-cols-[minmax(0,1.4fr)_minmax(140px,.7fr)_auto] items-center gap-3 border-b bg-muted/45 px-4 py-2 text-xs font-medium text-muted-foreground"><span>平台与版本</span><span>当前可用方式</span><span className="text-right">操作</span></div>
        {platforms.map((platform) => { const Icon = platform.icon; const isCurrent = platform.id === current; return <div key={platform.id} data-platform-row={platform.id} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.4fr)_minmax(140px,.7fr)_auto] items-center gap-3 border-b px-4 py-3.5 last:border-b-0">
          <div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground"><Icon className="h-4 w-4"/></span><span className="min-w-0"><strong className="flex flex-wrap items-center gap-2 text-sm font-medium">{platform.name}{isCurrent && <span className="rounded bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">当前设备</span>}</strong><span className="mt-0.5 block break-words text-xs text-muted-foreground">{platform.detail}</span></span></div>
          <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-auto"><span className="block text-xs font-medium text-emerald-700 dark:text-emerald-400">{platform.status}</span><span className="mt-0.5 block text-xs text-muted-foreground">{platform.native}</span></div>
          <Button className="min-h-11 max-w-32 whitespace-normal px-2 sm:max-w-none" data-install-platform={platform.id} size="sm" variant="secondary" onClick={() => void install(platform.id)}><Download className="h-3.5 w-3.5"/>{platform.install}</Button>
        </div>; })}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(260px,.75fr)]">
        <section className="rounded-2xl border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><PackageOpen className="h-4 w-4 text-primary"/>下载与源代码</h3>
          <div className="mt-3 divide-y rounded-lg border">
            <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-3 py-3 hover:bg-secondary/60"><Globe className="h-4 w-4 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">GitHub Releases</strong><span className="text-xs text-muted-foreground">下载正式版本、离线 Web 包和后续原生安装包</span></span><ExternalLink className="h-3.5 w-3.5 text-muted-foreground"/></a>
            <a href={ANDROID_APK_URL} onClick={event => { if (localPreview) { event.preventDefault(); void install("android"); } }} className="flex items-center gap-3 px-3 py-3 hover:bg-secondary/60" data-download-android><Smartphone className="h-4 w-4 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">下载 Android APK</strong><span className="text-xs text-muted-foreground">GitHub 公开包 · v{androidVersion} 调试签名版</span></span><Download className="h-3.5 w-3.5 text-muted-foreground"/></a>
            <a href={OFFLINE_ZIP_URL} className="flex items-center gap-3 px-3 py-3 hover:bg-secondary/60" data-download-offline-web><PackageOpen className="h-4 w-4 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">下载离线 Web 包</strong><span className="text-xs text-muted-foreground">下载构建后的静态站点压缩包，可部署到任意静态服务器</span></span><Download className="h-3.5 w-3.5 text-muted-foreground"/></a>
            <a href={SOURCE_ZIP_URL} className="flex items-center gap-3 px-3 py-3 hover:bg-secondary/60"><HardDriveDownload className="h-4 w-4 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">下载源代码 ZIP</strong><span className="text-xs text-muted-foreground">包含 React、TypeScript、Dexie 与完整本地运行源码</span></span><Download className="h-3.5 w-3.5 text-muted-foreground"/></a>
            {!localPreview && <button type="button" onClick={() => void copyAddress()} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-secondary/60"><Share2 className="h-4 w-4 text-muted-foreground"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">复制应用地址</strong><span className="text-xs text-muted-foreground">在其他设备的浏览器中打开，即可安装同一 Web 应用</span></span></button>}
          </div>
        </section>
        <section className="rounded-2xl border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><WifiOff className="h-4 w-4 text-primary"/>安装后的特性</h3>
          <ul className="mt-3 space-y-2.5 text-xs leading-5 text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"/>独立窗口或主屏幕图标启动</li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"/>数据保存在当前设备的 IndexedDB</li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"/>首次加载后可离线打开核心界面</li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"/>不同设备之间请使用 JSON 备份迁移</li></ul>
          <p className="mt-3 border-t pt-3 text-xs leading-4 text-muted-foreground">{localPreview ? "当前版本仅供本地验收。" : standalone ? "当前正以独立应用模式运行。" : "当前在浏览器标签页中运行。"} PWA 与原生安装包共享同一业务源码和本地数据模型。</p>
        </section>
      </div>
    </div>
  </div>;
}
