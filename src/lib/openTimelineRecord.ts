import type { NavigateFunction } from "react-router-dom";
import { localDateKey } from "../importantEvents";
import { useAppStore } from "../store";
import { eventPolicy } from "./eventPolicy";

// An item outside the daily projection has no visible card to locate.
// Keep the existing camera and show the same record without changing any of its flags.
export function openTimelineRecord(id:string, navigate:NavigateFunction, studio=false) {
  const app=useAppStore.getState();
  const row=app.events.find(e=>e.id===id && e.collectionId===app.activeCollectionId);
  if (!row) return;
  const policy=eventPolicy(row,localDateKey());
  if (policy.hidden) return;
  if (!policy.daily) {
    app.selectEvent(null);
    navigate("/timeline");
    app.openEditEvent(id);
  } else if (studio) {
    navigate("/timeline?studioCard="+encodeURIComponent(id));
  } else {
    app.selectEvent(id);
    navigate("/timeline", { state: { locateRecord: id } });
  }
}
