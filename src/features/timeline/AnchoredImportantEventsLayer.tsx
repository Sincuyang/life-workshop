import { useEffect, useState } from "react";
import type { CameraState, ImportantEventRecord } from "../../types";
import { AXIS, dateToAxisX } from "./coords";
import { countdownFor, importantKindLabels, importantPriorityLabels, localDateKey } from "../../importantEvents";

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

function layoutAnchoredCards(events: ImportantEventRecord[], camera: CameraState, viewport: { width: number; height: number }, topInset: number, compact: boolean) {
  const cardWidth = compact ? 138 : 188;
  const cardHeight = compact ? 60 : 84;
  const gap = compact ? 5 : 8;
  const margin = compact ? 7 : 12;
  const anchorGap = compact ? 18 : 30;
  const laneLimit = compact ? 2 : 8;
  const axisY = camera.panY + AXIS.y * camera.zoom;
  const attachedSlots: Array<{ top: number; side: Placement["side"]; right: number }> = [];
  for (let lane = 0; lane < laneLimit; lane += 1) {
    const top = axisY - anchorGap - cardHeight - lane * (cardHeight + gap);
    if (top < topInset) break;
    if (top + cardHeight <= viewport.height - margin) attachedSlots.push({ top, side: "above", right: Number.NEGATIVE_INFINITY });
  }
  for (let lane = 0; lane < laneLimit; lane += 1) {
    const top = axisY + anchorGap + lane * (cardHeight + gap);
    if (top + cardHeight > viewport.height - margin) break;
    if (top >= topInset) attachedSlots.push({ top, side: "below", right: Number.NEGATIVE_INFINITY });
  }
  const perRow = Math.max(1, Math.floor((viewport.width - margin * 2 + gap) / (cardWidth + gap)));
  const axisVisible = axisY >= topInset - 8 && axisY <= viewport.height - margin + 8;
  const useDockMode = !compact && (!axisVisible || attachedSlots.length * perRow < events.length);
  const slots = attachedSlots;
  if (useDockMode) {
    slots.length = 0;
    for (let lane = 0; lane < 12; lane += 1) {
      const top = topInset + lane * (cardHeight + gap);
      if (top + cardHeight > viewport.height - margin) break;
      slots.push({ top, side: "above", right: Number.NEGATIVE_INFINITY });
    }
    if (!slots.length) slots.push({ top: Math.max(margin, Math.min(viewport.height - cardHeight - margin, topInset)), side: "above", right: Number.NEGATIVE_INFINITY });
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
    const maxDesired = Math.max(margin, viewport.width - cardWidth - margin);
    const visualAnchorX = candidate.offscreen === "left" ? margin : candidate.offscreen === "right" ? viewport.width - margin : candidate.anchorX;
    const desired = Math.max(margin, Math.min(maxDesired, visualAnchorX - cardWidth / 2));
    let chosen: { slot: typeof slots[number]; left: number } | null = null;
    for (const slot of slots) {
      const nextLeft = Math.max(desired, slot.right + gap);
      if (nextLeft + cardWidth > viewport.width - margin) continue;
      if (!chosen || nextLeft < chosen.left) chosen = { slot, left: nextLeft };
    }
    if (!chosen) {
      hidden += 1;
      continue;
    }
    chosen.slot.right = chosen.left + cardWidth;
    placements.push({
      ...candidate,
      left: chosen.left,
      top: chosen.slot.top,
      side: chosen.slot.side,
      docked: useDockMode,
    });
  }
  return { placements, hidden, axisY, docked: useDockMode, cardWidth, cardHeight };
}

export function AnchoredImportantEventsLayer({
  events,
  camera,
  viewport,
  topInset,
  onOpen,
  compact = false,
  allowCanvasPan = false,
  interactive = true,
}: {
  events: ImportantEventRecord[];
  camera: CameraState;
  viewport: { width: number; height: number };
  topInset: number;
  onOpen: (id: string) => void;
  compact?: boolean;
  allowCanvasPan?: boolean;
  interactive?: boolean;
}) {
  const today = useTodayKey();
  const { placements, hidden, axisY, docked, cardWidth, cardHeight } = layoutAnchoredCards(events, camera, viewport, topInset, compact);
  if (!placements.length && hidden === 0) return null;

  return (
    <div data-anchored-important-layer data-anchored-mode={docked ? "dock" : compact ? "compact" : "attached"} className="pointer-events-none absolute inset-0 z-[19] overflow-hidden" aria-label="按真实日期悬挂在原时间轴上的重要事件">
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        {placements.filter((placement) => !placement.offscreen && !placement.docked).map((placement) => {
          const { event } = placement;
          const color = importantPriorityLabels[event.priority].color;
          const attachX = Math.max(placement.left + 14, Math.min(placement.left + cardWidth - 14, placement.anchorX));
          const attachY = placement.side === "above" ? placement.top + cardHeight : placement.top;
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
          onPointerDown={(pointerEvent) => { if (!allowCanvasPan) pointerEvent.stopPropagation(); }}
          onClick={() => onOpen(event.id)}
          className={`${interactive ? "pointer-events-auto cursor-pointer" : "pointer-events-none opacity-90"} absolute grid grid-rows-[auto_1fr_auto] overflow-hidden border bg-card text-left shadow-[0_4px_13px_rgba(21,31,46,.1)] outline-none transition focus-visible:ring-2 focus-visible:ring-ring ${compact ? "rounded-lg px-2 py-1" : "w-[188px] rounded-[9px] px-2.5 py-1.5 hover:-translate-y-0.5 hover:shadow-[0_7px_18px_rgba(21,31,46,.15)]"}`}
          style={{ left: placement.left, top: placement.top, width: cardWidth, height: cardHeight, borderColor: critical ? `${priority.color}75` : "hsl(var(--border))", boxShadow: critical ? "inset 3px 0 0 #b54747, 0 4px 13px rgba(21,31,46,.1)" : undefined }}
          title={`${event.title} · 锚点日期 ${event.startDate}${placement.offscreen === "left" ? " · 日期在当前视野左侧" : placement.offscreen === "right" ? " · 日期在当前视野右侧" : placement.docked ? " · 原时间轴不在当前视野，卡片已停靠" : ""} · ${priority.hint}`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <strong className={`min-w-0 flex-1 truncate font-semibold ${compact ? "text-[9px]" : "text-[11px]"}`}>{event.title}</strong>
            <span className={`rounded px-1 py-0.5 font-semibold ${compact ? "text-[6px]" : "text-[7px]"}`} style={{ color: priority.color, backgroundColor: `${priority.color}16` }}>{priority.label}</span>
          </div>
          <div className="flex items-end gap-1" style={{ color: priority.color }}>
            <span className={`pb-0.5 font-medium ${compact ? "text-[7px]" : "text-[9px]"}`}>{countdown.state}</span>
            <strong className={`leading-none tracking-tight ${compact ? "text-[14px]" : "text-[17px]"}`}>{countdown.number}</strong>
            <span className={`pb-0.5 text-muted-foreground ${compact ? "text-[6px]" : "text-[8px]"}`}>{countdown.unit}</span>
          </div>
          <div className={`flex items-center justify-between gap-1 text-muted-foreground ${compact ? "text-[6px]" : "text-[8px]"}`}>
            <span className="truncate tabular-nums">{placement.offscreen === "left" && "‹ "}{dateRange}{placement.offscreen === "right" && " ›"}</span>
            <span className="shrink-0">{importantKindLabels[event.kind]}</span>
          </div>
        </button>;
      })}
      {hidden > 0 && <div className={`pointer-events-none absolute rounded-md border bg-card/95 px-2 py-1 text-muted-foreground shadow-sm ${compact ? "bottom-2 right-2 text-[8px]" : "bottom-10 right-3 text-[10px]"}`}>另有 {hidden} 个重要事件，请放大或平移查看</div>}
    </div>
  );
}
