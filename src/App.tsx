import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { useAppStore } from "./store";
import { CloudSyncRuntime } from "./sync/CloudSyncRuntime";
import { APP_MODULES } from "./modules/registry";

export default function App() {
  const { initialize, ready, error, theme } = useAppStore();
  useEffect(() => { void initialize(); }, [initialize]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  if (error) return <div className="grid h-full place-items-center p-8 text-center"><div><h1 className="text-lg font-semibold">无法打开本地工作空间</h1><p className="mt-2 text-sm text-destructive">{error}</p></div></div>;
  if (!ready) return <div className="grid h-full place-items-center text-sm text-muted-foreground">正在读取本地工作空间…</div>;
  return (
    <>
    <CloudSyncRuntime ready={ready} />
    <Routes>
      <Route element={<AppShell />}>
        {APP_MODULES.map((module) => {
          const Page = module.component;
          return module.route === "/"
            ? <Route index key={module.id} element={<Page />} />
            : <Route path={module.route} key={module.id} element={<Page />} />;
        })}
        <Route path="categories" element={<Navigate replace to="/materials?tab=categories" />} />
        <Route path="templates" element={<Navigate replace to="/materials?tab=templates" />} />
      </Route>
    </Routes>
    </>
  );
}
