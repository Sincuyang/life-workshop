import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { LayoutGrid, X } from "lucide-react";
import { EventCard } from "./EventCard";
import { cardTemplateGroups, cardTemplates, type CardTemplateDefinition, type CardTemplateId } from "./cardTemplates";
import { builtInPresentations } from "../../presentations";

const presentation = builtInPresentations("2026-01-01T00:00:00.000Z")[0];
const previewScale = 0.46;
const compactPreviewScale = 0.3;

function TemplateCardPreview({ template, dark, scale = previewScale }: { template: CardTemplateDefinition; dark: boolean; scale?: number }) {
  const event = template.previewEvent;
  return <div className="relative overflow-hidden rounded-[10px]" style={{ width: event.width * scale, height: event.height * scale }}>
    <EventCard event={event} left={0} top={0} presentation={presentation} visualScale={scale} imageUrl={template.previewImage} selected={false} photoCount={template.id === "multi-image" ? 3 : 0} dragging={false} dark={dark} onPointerDown={() => undefined} onResizePointerDown={() => undefined} />
  </div>;
}

export function CardTemplateLibrary({
  open,
  onOpenChange,
  dark,
  onDragMove,
  onDrop,
  onTapTemplate,
  compact = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dark: boolean;
  onDragMove: (templateId: CardTemplateId, clientX: number, clientY: number) => void;
  onDrop: (templateId: CardTemplateId, clientX: number, clientY: number) => void;
  onTapTemplate?: (templateId: CardTemplateId) => void;
  compact?: boolean;
}) {
  const dragRef = useRef<{ id: CardTemplateId; startX: number; startY: number; moved: boolean; pointerId: number } | null>(null);
  const [dragging, setDragging] = useState<{ template: CardTemplateDefinition; x: number; y: number } | null>(null);

  function pointerDown(event: ReactPointerEvent<HTMLDivElement>, template: CardTemplateDefinition) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = { id: template.id, startX: event.clientX, startY: event.clientY, moved: false, pointerId: event.pointerId };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic and some touch pointers may not expose capture. */ }
  }

  function pointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
    drag.moved = true;
    const template = cardTemplates.find((item) => item.id === drag.id)!;
    setDragging({ template, x: event.clientX, y: event.clientY });
    onDragMove(drag.id, event.clientX, event.clientY);
  }

  function pointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(null);
    if (event.type === "pointercancel") {
      onDragMove(drag.id, -1, -1);
      return;
    }
    if (drag.moved) onDrop(drag.id, event.clientX, event.clientY);
    else {
      onDragMove(drag.id, -1, -1);
      onTapTemplate?.(drag.id);
    }
  }

  if (!open) return <button type="button" data-open-card-library onClick={() => onOpenChange(true)} className={`absolute right-0 z-40 flex -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-l-xl border border-r-0 bg-card/95 text-muted-foreground shadow-lg transition hover:bg-accent hover:text-accent-foreground ${compact ? "top-[42%] h-20 w-8" : "top-1/2 h-28 w-9 hover:w-10"}`} title="打开卡片素材库"><LayoutGrid className="h-4 w-4"/><span className="text-[9px] font-medium" style={{ writingMode: "vertical-rl" }}>卡片库</span></button>;

  return <>
    <aside data-card-template-library data-compact={compact ? "true" : "false"} className={`absolute z-40 flex flex-col overflow-hidden border bg-card/97 shadow-2xl backdrop-blur-sm ${compact ? "inset-x-2 bottom-2 max-h-[42%] rounded-2xl" : "bottom-3 right-3 top-3 w-[min(292px,calc(100%-24px))] rounded-xl"}`}>
      <div className={`flex shrink-0 items-center gap-2 border-b ${compact ? "h-10 px-2.5" : "h-11 px-3"}`}><LayoutGrid className="h-4 w-4 text-primary"/><div className="min-w-0 flex-1"><strong className="block text-xs font-semibold">卡片素材库</strong><span className="text-[9px] text-muted-foreground">{compact ? "轻点快速创建，横向模式也可拖到日期" : "拖动真实卡片预览到时间轴日期，或轻点快速创建"}</span></div><button type="button" data-close-card-library onClick={() => onOpenChange(false)} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><X className="h-3.5 w-3.5"/></button></div>
      <div className={`scrollbar-thin min-h-0 flex-1 overflow-y-auto ${compact ? "space-y-2.5 p-2" : "space-y-5 p-3"}`}>
        {(["basic", "special"] as const).map((group) => <section key={group}><div className={`flex items-center justify-between ${compact ? "mb-1.5" : "mb-2"}`}><h3 className="text-[11px] font-semibold">{cardTemplateGroups[group]}</h3><span className="text-[9px] text-muted-foreground">{group === "basic" ? "4 种" : "5 种"}</span></div><div className={compact ? "grid grid-cols-2 gap-1.5" : group === "special" ? "space-y-3" : "grid grid-cols-1 gap-3"}>
          {cardTemplates.filter((template) => template.group === group).map((template) => <div key={template.id} data-template-card={template.id} draggable={false} title={compact ? `${template.name} · ${template.hint}` : undefined} onPointerDown={(event) => pointerDown(event, template)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} className={`group cursor-grab touch-none select-none rounded-xl border bg-background/70 transition hover:border-primary/45 hover:bg-accent/35 active:cursor-grabbing ${compact ? "p-1.5" : "p-2"}`}><div className={`mx-auto w-fit origin-center transition-transform group-hover:scale-[1.015] ${compact ? "[&_[data-event-card]]:shadow-sm" : ""}`}><TemplateCardPreview template={template} dark={dark} scale={compact ? compactPreviewScale : previewScale}/></div><div className={`flex items-center justify-between gap-2 px-0.5 ${compact ? "mt-1" : "mt-2"}`}><span className={`font-medium ${compact ? "truncate text-[9px]" : "text-[11px]"}`}>{template.name}</span>{!compact && <span className="truncate text-[9px] text-muted-foreground">{template.hint}</span>}</div></div>)}
        </div></section>)}
        {!compact && <section className="rounded-lg border border-dashed p-3"><h3 className="text-[10px] font-medium text-muted-foreground">后续扩展</h3><p className="mt-1 text-[9px] leading-4 text-muted-foreground">旅行记录、预约事项、项目阶段、目标记录和自定义卡片将复用同一模板入口。</p></section>}
      </div>
    </aside>
    {dragging && <div data-template-drag-preview className="pointer-events-none fixed z-[90] opacity-80 drop-shadow-2xl" style={{ left: dragging.x + 14, top: dragging.y + 14 }}><TemplateCardPreview template={dragging.template} dark={dark} scale={0.34}/></div>}
  </>;
}
