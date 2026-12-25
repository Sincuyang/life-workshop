import { useState } from "react";
import { TimelineCanvas } from "../features/timeline/TimelineCanvas";
import { EventInspector } from "../features/timeline/EventInspector";

export function TimelinePage() {
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  return (
    <div className="flex h-full min-h-0" data-timeline-page>
      <TimelineCanvas onEventOpened={() => setMobileInspectorOpen(true)} />
      <EventInspector mobileOpen={mobileInspectorOpen} onClose={() => setMobileInspectorOpen(false)} />
    </div>
  );
}
