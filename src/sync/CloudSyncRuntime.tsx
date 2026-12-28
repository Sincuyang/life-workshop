import { autoSyncDue } from "./schedule";
import { restorePaused } from "../lib/portableWorkspace";
import { useEffect } from "react";
import { loadCloudflareSyncConfig, loadLastCloudflareSyncResult, syncCloudflare } from "./cloudflare";

export function CloudSyncRuntime({ ready }: { ready: boolean }) {
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    let busy = false;
    const run = () => {
      if (disposed || busy || document.visibilityState !== "visible" || !navigator.onLine || !autoSyncDue() ||
          !loadCloudflareSyncConfig() || restorePaused() || loadLastCloudflareSyncResult()?.status === "conflict") return;
      busy = true;
      void syncCloudflare().catch(() => undefined).finally(() => { busy = false; });
    };
    const initial = window.setTimeout(run, 3500);
    const timer = window.setInterval(run, 60_000);
    const onOnline = () => run();
    const onVisibility = () => { if (document.visibilityState === "visible") run(); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ready]);
  return null;
}
