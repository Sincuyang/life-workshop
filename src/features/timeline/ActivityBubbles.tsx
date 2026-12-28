import { useLayoutEffect, useRef, useState } from "react";
import type { TimelineEvent, CameraState } from "../../types";
import { AXIS } from "./coords";
import { useAppStore } from "../../store";
import { Dialog, DialogTitle, DialogContent, DialogDescription } from "../../components/ui/dialog";
import { resolvePresentationForTimeline } from "../../lib/presentationSchemes";
import { resolveEventMedia } from "./eventMedia";
import { STACK_WIDTH, stackLayout, type activityGroups } from "./activityGroups";

type Props = {
  groups: ReturnType<typeof activityGroups>["groups"];
  camera: CameraState;
  width: number;
  expand: () => void;
};

function rangeOf(items: TimelineEvent[]) {
  const first = items[0].date, last = items[items.length-1].date;
  if (first === last) return first;
  if (first.slice(0,7) === last.slice(0,7)) return first + " – " + last.slice(8);
  if (first.slice(0,4) === last.slice(0,4)) return first.slice(5) + " – " + last.slice(5);
  return first.slice(0,4) + " – " + last.slice(0,4);
}

export function ActivityBubbles({groups, camera, width, expand}: Props) {
  const [list, setList] = useState<TimelineEvent[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const assets = useAppStore(s => s.assets);
  const urls = useAppStore(s => s.assetUrls);
  const showImages = useAppStore(s => resolvePresentationForTimeline(s.presentations, s.activePresentationId,
    s.presentationDefaults, s.activeCollectionId, s.activeTimelineViewId)?.display?.content.showImages !== false);
  const selected = useAppStore(s => s.selectedEventId);
  const imageOf = (e: TimelineEvent) => showImages ? resolveEventMedia(e,assets,urls).imageUrl : "";
  const grouped = groups.length > 0;
  useLayoutEffect(() => {
    if (!grouped) return;
    const el = layer.current!;
    const controls = el.closest("[data-timeline-viewport]")?.parentElement?.querySelector("[data-floating-zoom]");
    // 同一排共用可用高度，横向平移经过工具栏时不重新分组。
    const read = () => {
      const bounds = el.getBoundingClientRect();
      const toolbar = controls?.getBoundingClientRect();
      const bottom = toolbar?.height ? Math.min(toolbar.top, bounds.bottom) : bounds.bottom;
      setHeight(Math.max(0, bottom - bounds.top));
    };
    const observer = new ResizeObserver(read);
    observer.observe(el);
    if (controls) observer.observe(controls);
    read();
    return () => observer.disconnect();
  }, [grouped, width]);

  const y = camera.panY + camera.zoom * AXIS.y;
  const rows = stackLayout(groups, camera.zoom, y, height);
  return <>
    <div ref={layer} className="pointer-events-none absolute inset-0 z-[24]">
      {rows.map(({key,x,items,up,clearance,room:space}) => {
        const left = camera.panX + x;
        if (left < -STACK_WIDTH/2 || left > width + STACK_WIDTH/2) return null;
        const active = items.find(e => e.id === selected);
        const cover = active && imageOf(active) ? active : items.find(e => imageOf(e));
        const primary = cover ?? active ?? items[0];
        const image = cover && imageOf(cover);
        const activities = items.every(e => e.eventType === "activity");
        const size = Math.max(36, Math.min(space, image ? 138 : activities ? 54 : 66));
        const top = up ? y - clearance - size : y + clearance;
        const date = rangeOf(items);
        const glyphs = [...new Set(items.map(e => e.specialConfig?.glyph || "⭐"))].slice(0,3);
        return <div key={key}>
          <span aria-hidden className="absolute w-px bg-foreground/40" style={{left,top:up ? y-clearance : y,height:clearance}}/>
          <span aria-hidden className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary" style={{left,top:y,zIndex:1}}/>
          <button type="button" data-activity-bubble data-stack-count={items.length}
            aria-label={date+"，"+items.length+" 条记录，"+primary.title}
            className={"pointer-events-auto absolute flex -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-card p-1 text-left text-card-foreground shadow-sm hover:border-primary focus-visible:ring-2 focus-visible:ring-primary "+(active?"border-primary":"border-border")}
            style={{left,top,height:size,width:STACK_WIDTH}}
            onPointerDown={e=>e.stopPropagation()} onClick={()=>setList(items)}>
            {image && size>=74 && <img alt="" className="min-h-0 w-full flex-1 rounded-lg bg-muted object-contain" draggable={false} src={image}/>}
            <span className="flex w-full items-center gap-1 px-1 py-0.5">
              <span className="min-w-0 flex-1 truncate text-xs font-semibold">{activities ? glyphs.join(" ") : primary.title || "照片"}</span>
              {items.length>1 && <b className="shrink-0 rounded-md bg-primary px-1.5 text-[11px] text-primary-foreground">{items.length}</b>}
            </span>
            {size>=48 && <span className="w-full truncate px-1 text-[11px] tabular-nums text-muted-foreground">{date}</span>}
          </button>
        </div>;
      })}
    </div>
    <Dialog open={!!list.length} onOpenChange={open=>{if(!open)setList([])}}>
      <DialogContent className="max-h-[80dvh] overflow-y-auto p-5" onPointerDown={e=>e.stopPropagation()}>
        <DialogTitle>{list.every(e=>e.eventType==="activity")?"日常活动":"时间线记录"} · {list.length} 条</DialogTitle>
        <DialogDescription>{list[0]?.date} 至 {list[list.length-1]?.date}</DialogDescription>
        {list.map(e=><button type="button" key={e.id} className="flex w-full items-center gap-2 rounded-xl bg-muted p-3 text-left text-sm"
          onClick={()=>{setList([]);useAppStore.getState().openEditEvent(e.id)}}>
          {imageOf(e) ? <img src={imageOf(e)} className="h-12 w-14 rounded-md object-contain" alt=""/> : e.specialConfig?.glyph}
          <span className="min-w-0 flex-1 break-words">{e.title}</span>
          <small className="shrink-0">{e.date} {e.specialConfig?.clock}</small>
        </button>)}
        <button type="button" className="mt-2 rounded-lg bg-secondary py-2 text-sm" onClick={()=>{setList([]);expand()}}>展开时间轴上的全部图形</button>
      </DialogContent>
    </Dialog>
  </>;
}
