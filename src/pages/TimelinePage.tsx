import { lazy, Suspense, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { db } from "../db";
import { useAppStore } from "../store";
import { TimelineCanvas } from "../features/timeline/TimelineCanvas";
import { EventInspector } from "../features/timeline/EventInspector";

const MemoryLineWorkspace = lazy(() => import("../features/timeline/MemoryLineWorkspace"));

export function TimelinePage() {
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const showcase = search.get("mode") === "showcase";
  // Keep K51 bookmarks usable after the workbench moved into Studio.
  if (search.get("arrange")==="1") return <Navigate replace to={"/studio?arrange=1"+(showcase?"&mode=showcase":"")}/>;
  if (search.get("memory")==="1") return (
    <Suspense fallback={<p className="p-5 text-sm" role="status">正在打开记忆时间线…</p>}><MemoryLineWorkspace/></Suspense>
  );
  async function openSelected() {
    const { events, selectedEventId, activeCollectionId } = useAppStore.getState();
    const board = events.find(event => event.id === selectedEventId && event.collectionId === activeCollectionId)?.studioId;
    if (board) {
      try {
        const row = await db.settings.get("studio.v1." + activeCollectionId);
        const latest = useAppStore.getState();
        if (latest.selectedEventId !== selectedEventId || latest.activeCollectionId !== activeCollectionId) return;
        if (Array.isArray(row?.value) && row.value.some(project => project.id === board)) {
          navigate("/studio?board=" + encodeURIComponent(board));
          return;
        }
        window.alert("当前栏目中找不到这幅画布，仍可查看时间线摘要。");
      } catch {
        window.alert("画布暂时无法读取，请稍后再试。");
      }
    }
    setMobileInspectorOpen(true);
  }
  return (
    <div className="flex h-full min-h-0" data-timeline-page>
      <TimelineCanvas key={search.get("columns")==="all"?"combined":"single"} onEventOpened={openSelected} />
      {!showcase && <EventInspector mobileOpen={mobileInspectorOpen} onClose={() => setMobileInspectorOpen(false)} />}
    </div>
  );
}
