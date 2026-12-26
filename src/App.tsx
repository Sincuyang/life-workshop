import {Studio} from "./pages/Studio";
import { JournalPage } from "./pages/JournalPage";
import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { TimelinePage } from "./pages/TimelinePage";
import { AssetLibraryPage } from "./pages/AssetLibraryPage";
import { SearchPage } from "./pages/SearchPage";
import { BackupPage } from "./pages/BackupPage";
import { MaterialsPage } from "./pages/MaterialsPage";
import { ContentLibraryPage } from "./pages/ContentLibraryPage";
import { EventContentWorkspace } from "./pages/EventContentWorkspace";
import { DownloadPage } from "./pages/DownloadPage";
import { CloudSyncPage } from "./pages/CloudSyncPage";
import { InsightsPage } from "./pages/InsightsPage";
import { useAppStore } from "./store";
import { CloudSyncRuntime } from "./sync/CloudSyncRuntime";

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
        <Route index element={<DashboardPage />} />
        <Route path="journal" element={<JournalPage />} />
        <Route path="timeline" element={<TimelinePage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="library" element={<AssetLibraryPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="backup" element={<BackupPage />} />
        <Route path="sync" element={<CloudSyncPage />} />
        <Route path="studio" element={<Studio/>} />
        <Route path="materials" element={<MaterialsPage />} />
        <Route path="categories" element={<Navigate replace to="/materials?tab=categories" />} />
        <Route path="templates" element={<Navigate replace to="/materials?tab=templates" />} />
        <Route path="content-library" element={<ContentLibraryPage />} />
        <Route path="events/:eventId" element={<EventContentWorkspace />} />
        <Route path="download" element={<DownloadPage />} />
      </Route>
    </Routes>
    </>
  );
}
