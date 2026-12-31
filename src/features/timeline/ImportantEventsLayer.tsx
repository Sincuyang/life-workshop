import type { CameraState, ImportantEventRecord } from "../../types";
import { AXIS, dateToAxisX } from "./coords";
import { importantPriorityLabels } from "../../importantEvents";

// The timeline keeps the date reference. Home owns the countdown summary.
export function ImportantEventsLayer({ events, camera, viewport }: {
  events: ImportantEventRecord[];
  camera: CameraState;
  viewport: { width: number; height: number };
}) {
  if (!events.length) return null;
  const axisY = camera.panY + AXIS.y * camera.zoom;
  return (
    <svg data-important-layer className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true">
      {events.map((event) => {
        const x = camera.panX + dateToAxisX(event.startDate) * camera.zoom;
        if (x < 8 || x > viewport.width - 8) return null;
        const color = importantPriorityLabels[event.priority].color;
        return <g key={`marker-${event.id}`} data-important-marker={event.id}>
          <line x1={x} y1={axisY - 8} x2={x} y2={axisY + 8} stroke={color} strokeWidth="1.5" strokeOpacity=".55" />
          <circle cx={x} cy={axisY} r="5" fill="hsl(var(--card))" stroke={color} strokeWidth="2" />
          <circle cx={x} cy={axisY} r="1.8" fill={color} />
        </g>;
      })}
    </svg>
  );
}
