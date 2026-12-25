import type { PointerEvent as ReactPointerEvent } from "react";
import type { PresentationRecord, TimelineEvent } from "../../types";
import { buildAdaptiveScale } from "./adaptiveScale";
import { AXIS, WORLD, cardVisualScale, connectorPath, dateToAxisX } from "./coords";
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

export function TimelineSvg({ events, selectedId, zoom, thickness, timeAdjustMode, viewStartX, viewEndX, presentation, fixedScreenCards, onNodePointerDown }: Props) {
  const u = 1 / zoom;
  const scale = buildAdaptiveScale(zoom, viewStartX, viewEndX);

  return (
    <svg data-scale-mode={scale.mode} data-presentation-theme={presentation.theme} width={WORLD.width} height={WORLD.height} viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} className="pointer-events-none absolute left-0 top-0 z-[1] overflow-visible">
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
      {events.map((event) => {
        const { path, anchor } = connectorPath(event, cardVisualScale(zoom, fixedScreenCards));
        const selected = event.id === selectedId;
        const nx = dateToAxisX(event.date);
        return (
          <g key={event.id}>
            <path data-event-connector={event.id} d={path} fill="none" stroke={selected ? "#5f8fe8" : "#8293b2"} strokeWidth={(selected ? 1.8 : 1) / zoom} strokeOpacity={selected ? 0.82 : 0.4} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={anchor.x} cy={anchor.y} r={(selected ? 3.1 : 2.3) * u} fill={selected ? "#5f8fe8" : "#8293b2"} opacity={selected ? 0.95 : 0.65} />
            <EventNode event={event} nx={nx} u={u} selected={selected} />
            {timeAdjustMode && <circle data-time-node={event.id} cx={nx} cy={AXIS.y} r={15 * u} fill="transparent" pointerEvents="all" style={{ cursor: "ew-resize" }} onPointerDown={(pointerEvent) => onNodePointerDown(event.id, pointerEvent)} />}
          </g>
        );
      })}
      <line data-axis-thickness-reference x1={AXIS.startX} y1={AXIS.y} x2={AXIS.endX} y2={AXIS.y} stroke="url(#timeline-gradient)" strokeWidth={thickness} opacity="0" pointerEvents="none" aria-hidden="true" />
      {scale.ticks.map((tick) => <line key={tick.key} data-tick={tick.key.split("-")[0]} x1={tick.x} y1={AXIS.y - tick.length * u} x2={tick.x} y2={AXIS.y + tick.length * u} stroke="hsl(var(--muted-foreground))" strokeWidth={tick.width * u} strokeOpacity={tick.opacity} />)}
      {scale.labels.map((label) => <text key={label.key} data-scale-label={label.key.split("-")[0]} x={label.x} y={AXIS.y + label.offsetY * u} textAnchor="middle" fill={label.tone === "accent" ? "hsl(var(--primary))" : label.tone === "foreground" ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))"} fontSize={label.fontSize * u} fontWeight={label.weight} opacity={label.opacity}>{label.text}</text>)}
      <text x={AXIS.startX} y={AXIS.y - 72 * u} fill="hsl(var(--muted-foreground))" fontSize={11 * u}>真实时间 · 2000 — 2100 · 自动彩虹渐变</text>
      <text x={AXIS.endX} y={AXIS.y + 58 * u} textAnchor="end" fill="hsl(var(--muted-foreground))" fontSize={9 * u}>范围可扩展</text>
    </svg>
  );
}

function EventNode({ event, nx, u, selected }: { event: TimelineEvent; nx: number; u: number; selected: boolean }) {
  const type = event.eventType ?? "normal";
  if (type === "milestone") return <polygon data-event-node-type="milestone" points={`${nx},${AXIS.y - 9 * u} ${nx + 9 * u},${AXIS.y} ${nx},${AXIS.y + 9 * u} ${nx - 9 * u},${AXIS.y}`} fill="#3d315f" stroke="#d1a954" strokeWidth={2.5 * u} />;
  if (type === "holiday") return <rect data-event-node-type="holiday" x={nx - 8 * u} y={AXIS.y - 6 * u} width={16 * u} height={12 * u} rx={6 * u} fill="#2f9d77" stroke="#d8f6e9" strokeWidth={2 * u} />;
  if (type === "deadline") return <polygon data-event-node-type="deadline" points={`${nx},${AXIS.y - 8 * u} ${nx + 8 * u},${AXIS.y} ${nx},${AXIS.y + 8 * u} ${nx - 8 * u},${AXIS.y}`} fill="#d35432" stroke="hsl(var(--card))" strokeWidth={2 * u} />;
  if (type === "countdown") return <g data-event-node-type="countdown"><circle cx={nx} cy={AXIS.y} r={8 * u} fill="#3568de" stroke="#bfdbfe" strokeWidth={2 * u}/><circle cx={nx} cy={AXIS.y} r={3 * u} fill="#fff"/></g>;
  if (type === "anniversary") return <circle data-event-node-type="anniversary" cx={nx} cy={AXIS.y} r={(selected ? 8 : 6.8) * u} fill="#d7a64b" stroke="#fff2cf" strokeWidth={2.5 * u} />;
  return <circle data-event-node-type="normal" cx={nx} cy={AXIS.y} r={(selected ? 6.5 : 5.2) * u} fill={selected ? "#5f8fe8" : "hsl(var(--card))"} stroke="#5f83df" strokeWidth={(selected ? 3 : 2.2) * u} />;
}
