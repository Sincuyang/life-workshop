import { useEffect } from "react";
import { loadCloudflareSyncConfig, syncCloudflare } from "./cloudflare";

export function CloudSyncRuntime({ ready }: { ready: boolean }) {
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    let busy = false;
    const run = () => {
      if (disposed || busy || !navigator.onLine || !loadCloudflareSyncConfig()) return;
      busy = true;
      void syncCloudflare().catch(() => undefined).finally(() => { busy = false; });
    };
    const initial = window.setTimeout(run, 3500);
    const timer = window.setInterval(run, 60_000);
    const onOnline = () => run();
    const onVisibility = () => { if (document.visibilityState === "visible") run(); };
    const onConfigChanged = () => { window.setTimeout(run, 500); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("life-workshop:sync-config-changed", onConfigChanged);
    return () => {
      disposed = true;
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("life-workshop:sync-config-changed", onConfigChanged);
    };
  }, [ready]);
  return null;
}
