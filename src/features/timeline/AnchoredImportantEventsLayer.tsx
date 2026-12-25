import { useEffect, useState } from "react";
import type { CameraState, ImportantEventRecord } from "../../types";
import { AXIS, dateToAxisX } from "./coords";
import { countdownFor, importantKindLabels, importantPriorityLabels, localDateKey } from "../../importantEvents";

const CARD_WIDTH = 188;
const CARD_HEIGHT = 84;
const GAP = 8;
const MARGIN = 12;

function useTodayKey() {
  const [today, setToday] = useState(() => localDateKey());
  useEffect(() => {
    const refresh = () => setToday(localDateKey());
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return today;
}

interface Placement {
  event: ImportantEventRecord;
  anchorX: number;
  left: number;
  top: number;
  side: "above" | "below";
  offscreen: "left" | "right" | null;
  docked: boolean;
}

function layoutAnchoredCards(events: ImportantEventRecord[], camera: CameraState, viewport: { width: number; height: number }, topInset: number) {
  const axisY = camera.panY + AXIS.y * camera.zoom;
  const attachedSlots: Array<{ top: number; side: Placement["side"]; right: number }> = [];
  for (let lane = 0; lane < 8; lane += 1) {
    const top = axisY - 30 - CARD_HEIGHT - lane * (CARD_HEIGHT + GAP);
    if (top < topInset) break;
    if (top + CARD_HEIGHT <= viewport.height - MARGIN) attachedSlots.push({ top, side: "above", right: Number.NEGATIVE_INFINITY });
  }
  for (let lane = 0; lane < 8; lane += 1) {
    const top = axisY + 30 + lane * (CARD_HEIGHT + GAP);
    if (top + CARD_HEIGHT > viewport.height - MARGIN) break;
    if (top >= topInset) attachedSlots.push({ top, side: "below", right: Number.NEGATIVE_INFINITY });
  }
  const perRow = Math.max(1, Math.floor((viewport.width - MARGIN * 2 + GAP) / (CARD_WIDTH + GAP)));
  const axisVisible = axisY >= topInset - 8 && axisY <= viewport.height - MARGIN + 8;
  const useDockMode = !axisVisible || attachedSlots.length * perRow < events.length;
  const slots = attachedSlots;
  if (useDockMode) {
    slots.length = 0;
    for (let lane = 0; lane < 12; lane += 1) {
      const top = topInset + lane * (CARD_HEIGHT + GAP);
      if (top + CARD_HEIGHT > viewport.height - MARGIN) break;
      slots.push({ top, side: "above", right: Number.NEGATIVE_INFINITY });
    }
    if (!slots.length) slots.push({ top: Math.max(MARGIN, Math.min(viewport.height - CARD_HEIGHT - MARGIN, topInset)), side: "above", right: Number.NEGATIVE_INFINITY });
  }

  const placements: Placement[] = [];
  let hidden = 0;
  const candidates = events.map((event) => {
    const anchorX = camera.panX + dateToAxisX(event.startDate) * camera.zoom;
    return {
      event,
      anchorX,
      offscreen: anchorX < 8 ? "left" as const : anchorX > viewport.width - 8 ? "right" as const : null,
    };
  }).sort((a, b) => a.anchorX - b.anchorX || a.event.startDate.localeCompare(b.event.startDate) || a.event.title.localeCompare(b.event.title));

  for (const candidate of candidates) {
    const maxDesired = Math.max(MARGIN, viewport.width - CARD_WIDTH - MARGIN);
    const visualAnchorX = candidate.offscreen === "left" ? MARGIN : candidate.offscreen === "right" ? viewport.width - MARGIN : candidate.anchorX;
    const desired = Math.max(MARGIN, Math.min(maxDesired, visualAnchorX - CARD_WIDTH / 2));
    let chosen: { slot: typeof slots[number]; left: number } | null = null;
    for (const slot of slots) {
      const nextLeft = Math.max(desired, slot.right + GAP);
      if (nextLeft + CARD_WIDTH > viewport.width - MARGIN) continue;
      if (!chosen || nextLeft < chosen.left) chosen = { slot, left: nextLeft };
    }
    if (!chosen) {
      hidden += 1;
      continue;
    }
    chosen.slot.right = chosen.left + CARD_WIDTH;
    placements.push({
      ...candidate,
      left: chosen.left,
      top: chosen.slot.top,
      side: chosen.slot.side,
      docked: useDockMode,
    });
  }
  return { placements, hidden, axisY, docked: useDockMode };
}

export function AnchoredImportantEventsLayer({
  events,
  camera,
  viewport,
  topInset,
  onOpen,
}: {
  events: ImportantEventRecord[];
  camera: CameraState;
  viewport: { width: number; height: number };
  topInset: number;
  onOpen: (id: string) => void;
}) {
  const today = useTodayKey();
  const { placements, hidden, axisY, docked } = layoutAnchoredCards(events, camera, viewport, topInset);
  if (!placements.length) return null;

  return (
    <div data-anchored-important-layer data-anchored-mode={docked ? "dock" : "attached"} className="pointer-events-none absolute inset-0 z-[19] overflow-hidden" aria-label="按真实日期悬挂在原时间轴上的重要事件">
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        {placements.filter((placement) => !placement.offscreen && !placement.docked).map((placement) => {
          const { event } = placement;
          const color = importantPriorityLabels[event.priority].color;
          const attachX = Math.max(placement.left + 18, Math.min(placement.left + CARD_WIDTH - 18, placement.anchorX));
          const attachY = placement.side === "above" ? placement.top + CARD_HEIGHT : placement.top;
          const controlY = placement.side === "above" ? attachY + 20 : attachY - 20;
          return <g key={`anchor-${event.id}`} data-anchored-marker={event.id}>
            <path d={`M ${placement.anchorX} ${axisY} C ${placement.anchorX} ${placement.side === "above" ? axisY - 18 : axisY + 18}, ${attachX} ${controlY}, ${attachX} ${attachY}`} fill="none" stroke={color} strokeWidth="1.25" strokeOpacity=".42" strokeLinecap="round" />
            <circle cx={placement.anchorX} cy={axisY} r="6" fill="hsl(var(--card))" stroke={color} strokeWidth="2.4" />
            <circle cx={placement.anchorX} cy={axisY} r="2.1" fill={color} />
          </g>;
        })}
      </svg>

      {placements.map((placement) => {
        const { event } = placement;
        const countdown = countdownFor(event, today);
        const priority = importantPriorityLabels[event.priority];
        const critical = event.priority === "P0";
        const dateRange = event.endDate && event.endDate !== event.startDate ? `${event.startDate} → ${event.endDate}` : event.startDate;
        return <button
          key={event.id}
          type="button"
          data-anchored-important-card={event.id}
          data-important-kind={event.kind}
          data-important-priority={event.priority}
          data-anchor-side={placement.side}
          data-anchor-offscreen={placement.offscreen ?? (placement.docked ? "docked" : "visible")}
          onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
          onClick={() => onOpen(event.id)}
          className="pointer-events-auto absolute grid w-[188px] cursor-pointer grid-rows-[auto_1fr_auto] overflow-hidden rounded-[9px] border bg-card px-2.5 py-1.5 text-left shadow-[0_4px_13px_rgba(21,31,46,.1)] outline-none transition hover:-translate-y-0.5 hover:shadow-[0_7px_18px_rgba(21,31,46,.15)] focus-visible:ring-2 focus-visible:ring-ring"
          style={{ left: placement.left, top: placement.top, height: CARD_HEIGHT, borderColor: critical ? `${priority.color}75` : "hsl(var(--border))", boxShadow: critical ? "inset 3px 0 0 #b54747, 0 4px 13px rgba(21,31,46,.1)" : undefined }}
          title={`${event.title} · 锚点日期 ${event.startDate}${placement.offscreen === "left" ? " · 日期在当前视野左侧" : placement.offscreen === "right" ? " · 日期在当前视野右侧" : placement.docked ? " · 原时间轴不在当前视野，卡片已停靠" : ""} · ${priority.hint}`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <strong className="min-w-0 flex-1 truncate text-[11px] font-semibold">{event.title}</strong>
            <span className="rounded px-1 py-0.5 text-[7px] font-semibold" style={{ color: priority.color, backgroundColor: `${priority.color}16` }}>{priority.label}</span>
          </div>
          <div className="flex items-end gap-1" style={{ color: priority.color }}>
            <span className="pb-0.5 text-[9px] font-medium">{countdown.state}</span>
            <strong className="text-[17px] leading-none tracking-tight">{countdown.number}</strong>
            <span className="pb-0.5 text-[8px] text-muted-foreground">{countdown.unit}</span>
          </div>
          <div className="flex items-center justify-between gap-1 text-[8px] text-muted-foreground">
            <span className="truncate tabular-nums">{placement.offscreen === "left" && "‹ "}{dateRange}{placement.offscreen === "right" && " ›"}</span>
            <span className="shrink-0">{importantKindLabels[event.kind]}</span>
          </div>
        </button>;
      })}
      {hidden > 0 && <div className="absolute bottom-10 right-3 rounded-md border bg-card/95 px-2 py-1 text-[10px] text-muted-foreground shadow-sm">另有 {hidden} 个重要事件，请放大或平移查看</div>}
    </div>
  );
}
