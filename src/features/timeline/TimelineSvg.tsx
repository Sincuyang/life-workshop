import type { PointerEvent as ReactPointerEvent } from "react";
import type { PresentationRecord, TimelineEvent } from "../../types";
import { AXIS, WORLD, dateToAxisX } from "./coords";
import { presentationGradients } from "../../presentations";

interface Props {
  events: TimelineEvent[];
  selectedId: string | null;
  zoom: number;
  thickness: number;
  timeAdjustMode: boolean;
  viewStartX: number;
  viewEndX: number;
  presentation: PresentationRecord;
  fixedScreenCards: boolean;
  onNodePointerDown: (eventId: string, event: ReactPointerEvent<SVGCircleElement>) => void;
}

export function TimelineSvg({ events, zoom, thickness, timeAdjustMode, presentation, onNodePointerDown }: Props) {
  const u = 1 / zoom;


  return (
    <svg data-presentation-theme={presentation.theme} width={WORLD.width} height={WORLD.height} viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} className="pointer-events-none absolute left-0 top-0 z-[1] overflow-visible">
      <defs>
        <linearGradient id="timeline-gradient" gradientUnits="userSpaceOnUse" x1={AXIS.startX} y1={AXIS.y} x2={AXIS.endX} y2={AXIS.y}>
          {presentationGradients[presentation.theme].map((color, index, colors) => <stop key={`${presentation.theme}-${index}`} offset={colors.length === 1 ? 0 : index / (colors.length - 1)} stopColor={color} />)}
        </linearGradient>
      </defs>
      {events.filter((event) => event.eventType === "holiday" && event.specialConfig?.endDate).map((event) => {
        const startX = dateToAxisX(event.date);
        const endX = Math.max(startX + 4, dateToAxisX(event.specialConfig!.endDate!));
        return <line key={`range-${event.id}`} data-holiday-range={event.id} x1={startX} y1={AXIS.y} x2={endX} y2={AXIS.y} stroke="#38b989" strokeWidth={(thickness + 12) / zoom} strokeOpacity=".26" strokeLinecap="round" />;
      })}
      {timeAdjustMode && events.map(event=><circle key={event.id} data-time-node={event.id} cx={dateToAxisX(event.date)} cy={AXIS.y} r={15 * u} fill="transparent" pointerEvents="all" style={{cursor:"ew-resize"}} onPointerDown={e=>onNodePointerDown(event.id,e)}/>)}
      <line data-axis-thickness-reference x1={AXIS.startX} y1={AXIS.y} x2={AXIS.endX} y2={AXIS.y} stroke="url(#timeline-gradient)" strokeWidth={thickness} opacity="0" pointerEvents="none" aria-hidden="true" />
      <text x={AXIS.startX} y={AXIS.y - 72 * u} fill="hsl(var(--muted-foreground))" fontSize={11 * u}>真实时间 · 2000 — 2100 · 自动彩虹渐变</text>
      <text x={AXIS.endX} y={AXIS.y + 58 * u} textAnchor="end" fill="hsl(var(--muted-foreground))" fontSize={9 * u}>范围可扩展</text>
    </svg>
  );
}

export function EventNode({ event, nx, u, selected, nodeStyle = "circle" }: { event: TimelineEvent; nx: number; u: number; selected: boolean; nodeStyle?: "circle" | "ring" | "diamond" }) {
  const type = event.eventType ?? "normal";
  if (type === "milestone") return <polygon data-event-node-type="milestone" points={`${nx},${AXIS.y - 9 * u} ${nx + 9 * u},${AXIS.y} ${nx},${AXIS.y + 9 * u} ${nx - 9 * u},${AXIS.y}`} fill="#3d315f" stroke="#d1a954" strokeWidth={2.5 * u} />;
  if (type === "holiday") return <rect data-event-node-type="holiday" x={nx - 8 * u} y={AXIS.y - 6 * u} width={16 * u} height={12 * u} rx={6 * u} fill="#2f9d77" stroke="#d8f6e9" strokeWidth={2 * u} />;
  if (type === "deadline") return <polygon data-event-node-type="deadline" points={`${nx},${AXIS.y - 8 * u} ${nx + 8 * u},${AXIS.y} ${nx},${AXIS.y + 8 * u} ${nx - 8 * u},${AXIS.y}`} fill="#d35432" stroke="hsl(var(--card))" strokeWidth={2 * u} />;
  if (type === "countdown") return <g data-event-node-type="countdown"><circle cx={nx} cy={AXIS.y} r={8 * u} fill="#3568de" stroke="#bfdbfe" strokeWidth={2 * u}/><circle cx={nx} cy={AXIS.y} r={3 * u} fill="#fff"/></g>;
  if (type === "anniversary") return <circle data-event-node-type="anniversary" cx={nx} cy={AXIS.y} r={(selected ? 8 : 6.8) * u} fill="#d7a64b" stroke="#fff2cf" strokeWidth={2.5 * u} />;
  if (nodeStyle === "ring") return <g data-event-node-type="normal" data-node-style="ring"><circle cx={nx} cy={AXIS.y} r={(selected ? 7.4 : 6.4) * u} fill="hsl(var(--card))" stroke={selected ? "#5f8fe8" : "#5f83df"} strokeWidth={2.4 * u}/><circle cx={nx} cy={AXIS.y} r={2.1 * u} fill="#5f8fe8"/></g>;
  if (nodeStyle === "diamond") return <polygon data-event-node-type="normal" data-node-style="diamond" points={`${nx},${AXIS.y - 7.5 * u} ${nx + 7.5 * u},${AXIS.y} ${nx},${AXIS.y + 7.5 * u} ${nx - 7.5 * u},${AXIS.y}`} fill={selected ? "#5f8fe8" : "hsl(var(--card))"} stroke="#5f83df" strokeWidth={2.2 * u}/>;
  return <circle data-event-node-type="normal" data-node-style="circle" cx={nx} cy={AXIS.y} r={(selected ? 6.5 : 5.2) * u} fill={selected ? "#5f8fe8" : "hsl(var(--card))"} stroke="#5f83df" strokeWidth={(selected ? 3 : 2.2) * u} />;
}
