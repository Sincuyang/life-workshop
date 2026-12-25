import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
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

export function ImportantEventsLayer({
  events,
  camera,
  viewport,
  onOpen,
  showMarkers = true,
}: {
  events: ImportantEventRecord[];
  camera: CameraState;
  viewport: { width: number; height: number };
  onOpen: (id: string) => void;
  showMarkers?: boolean;
}) {
  const today = useTodayKey();
  const [collapsed, setCollapsed] = useState(false);
  if (!events.length) return null;
  const axisY = camera.panY + AXIS.y * camera.zoom;
  const sorted = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.priority.localeCompare(b.priority));

  return (
    <div data-important-layer className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-label="悬浮在时间线之上的重要事件">
      {showMarkers && <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        {sorted.map((event) => {
          const x = camera.panX + dateToAxisX(event.startDate) * camera.zoom;
          if (x < 8 || x > viewport.width - 8) return null;
          const color = importantPriorityLabels[event.priority].color;
          return <g key={`marker-${event.id}`} data-important-marker={event.id}>
            <line x1={x} y1={axisY - 8} x2={x} y2={axisY + 8} stroke={color} strokeWidth="1.5" strokeOpacity=".55" />
            <circle cx={x} cy={axisY} r="5" fill="hsl(var(--card))" stroke={color} strokeWidth="2" />
            <circle cx={x} cy={axisY} r="1.8" fill={color} />
          </g>;
        })}
      </svg>}

      <section className="pointer-events-auto absolute inset-x-3 top-3 overflow-hidden rounded-xl border bg-card/95 shadow-[0_5px_18px_rgba(21,31,46,.09)] backdrop-blur-sm">
        <div className="flex h-9 items-center gap-2 px-3">
          <strong className="text-[11px] font-semibold">关键倒计时</strong>
          <span className="hidden text-[9px] text-muted-foreground sm:inline">{events.length} 个重要事件 · 根据本机日期自动刷新</span>
          <span className="ml-auto hidden items-center gap-1 text-[9px] text-muted-foreground lg:flex"><i className="h-1.5 w-1.5 rounded-full bg-destructive" />P0 硬截止 / 最重要</span>
          <button type="button" data-toggle-important-rail onClick={(event) => { event.stopPropagation(); setCollapsed((value) => !value); }} className="ml-1 grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-secondary" title={collapsed ? "展开重要事件" : "收起重要事件"}>{collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}</button>
        </div>
        {!collapsed && <div className="scrollbar-thin flex gap-2 overflow-x-auto px-3 pb-3" data-important-rail>
          {sorted.map((event) => {
            const countdown = countdownFor(event, today);
            const priority = importantPriorityLabels[event.priority];
            const critical = event.priority === "P0";
            const dateRange = event.endDate && event.endDate !== event.startDate ? `${event.startDate} → ${event.endDate}` : event.startDate;
            return <button
              key={event.id}
              type="button"
              data-important-card={event.id}
              data-important-kind={event.kind}
              data-important-priority={event.priority}
              data-important-phase={countdown.phase}
              onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
              onClick={() => onOpen(event.id)}
              className="grid h-[108px] w-[206px] shrink-0 cursor-pointer grid-rows-[auto_1fr_auto] overflow-hidden rounded-[10px] border bg-card px-3 py-2 text-left shadow-sm outline-none transition hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(21,31,46,.12)] focus-visible:ring-2 focus-visible:ring-ring"
              style={{ borderColor: critical ? `${priority.color}70` : "hsl(var(--border))", boxShadow: critical ? "inset 3px 0 0 #b54747" : undefined }}
              title={`${event.title} · ${priority.hint} · ${dateRange}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <strong className="min-w-0 flex-1 truncate text-[12px] font-semibold">{event.title}</strong>
                <span className="rounded px-1.5 py-0.5 text-[8px] font-semibold" style={{ color: priority.color, backgroundColor: `${priority.color}16` }}>{priority.label}</span>
              </div>
              <div className="flex items-end gap-1.5 py-0.5" style={{ color: priority.color }}>
                <span className="pb-0.5 text-[10px] font-medium">{countdown.state}</span>
                <strong className="text-[22px] leading-none tracking-tight">{countdown.number}</strong>
                <span className="pb-0.5 text-[9px] text-muted-foreground">{countdown.unit}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[9px] text-muted-foreground">
                <span className="truncate tabular-nums">{dateRange}</span>
                <span className="shrink-0">{importantKindLabels[event.kind]}</span>
              </div>
            </button>;
          })}
        </div>}
      </section>
    </div>
  );
}
