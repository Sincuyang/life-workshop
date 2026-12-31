import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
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

const PAGE_SIZE = 40;
type OpenStack = { items: TimelineEvent[]; activities: boolean; page: number };

function rangeOf(items: TimelineEvent[]) {
  const first = items[0].date, last = items[items.length-1].date;
  if (first === last) return first;
  if (first.slice(0,7) === last.slice(0,7)) return first + " – " + last.slice(8);
  if (first.slice(0,4) === last.slice(0,4)) return first.slice(5) + " – " + last.slice(5);
  return first.slice(0,4) + " – " + last.slice(0,4);
}

export function ActivityBubbles({groups, camera, width, expand}: Props) {
  const [list, setList] = useState<OpenStack>();
  const events = useAppStore(s=>s.events);
  useLayoutEffect(() => {
    if (!list) return;
    const live = new Map(events.map(e=>[e.id,e]));
    if (list.items.some(e=>!live.has(e.id))) setList(undefined);
    else if (list.items.some(e=>live.get(e.id)!==e)) setList({...list,items:list.items.map(e=>live.get(e.id)!)});
  },[events,list]);
  const layer = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const assets = useAppStore(s => s.assets);
  const urls = useAppStore(s => s.assetUrls);
  const showImages = useAppStore(s => resolvePresentationForTimeline(s.presentations, s.activePresentationId,
    s.presentationDefaults, s.activeCollectionId, s.activeTimelineViewId)?.display?.content.showImages !== false);
  const selected = useAppStore(s => s.selectedEventId);
  const covers = useMemo(() => new Map(assets.map(asset => [asset.id, asset])), [assets]);
  const imageOf = useCallback((e: TimelineEvent) =>
    showImages ? resolveEventMedia(e,assets,urls,covers).imageUrl : "", [showImages, assets, urls, covers]);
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
  const rows = useMemo(() => stackLayout(groups, camera.zoom, y, height), [groups, camera.zoom, y, height]);
  return <>
    <div ref={layer} className="pointer-events-none absolute inset-0 z-[24]">
      {rows.map(row => {
        const left = camera.panX + row.x;
        if (left < -STACK_WIDTH/2 || left > width + STACK_WIDTH/2) return null;
        return <StackBubble key={row.key} row={row} left={left} y={y} imageOf={imageOf} selected={selected} open={setList}/>;
      })}
    </div>
    <Dialog open={!!list} onOpenChange={open=>{if(!open)setList(undefined)}}>
      {list && <StackList list={list} imageOf={imageOf} change={setList} expand={expand}/>}
    </Dialog>
  </>;
}

type ImageOf = (event: TimelineEvent) => string;
function StackBubble({row, left, y, imageOf, selected, open}: {
  row: ReturnType<typeof stackLayout>[number]; left:number; y:number; imageOf: ImageOf;
  selected: string | null; open: (list: OpenStack) => void;
}) {
  const {items, up, clearance, room:space} = row;
  // 横向平移仅改变坐标，复用当前组的选中封面和图形，离屏组不计算。
  const {active, primary, image, activities, glyphs} = useMemo(() => {
    const active = selected ? items.find(e => e.id === selected) : undefined;
    const cover = active && imageOf(active) ? active : items.find(e => imageOf(e));
    const activities = items.every(e => e.eventType === "activity");
    const icons = new Set<string>();
    if (activities) for (const event of items) {
      icons.add(event.specialConfig?.glyph || "⭐");
      if (icons.size === 3) break;
    }
    return { active, primary:cover ?? active ?? items[0], image:cover && imageOf(cover),
      activities, glyphs:Array.from(icons).join(" ") };
  }, [items, selected, imageOf]);
  const size = Math.max(36, Math.min(space, image ? 138 : activities ? 54 : 66));
  const top = up ? y - clearance - size : y + clearance;
  const date = rangeOf(items);
  return <div>
    <span aria-hidden className="absolute w-px bg-foreground/40" style={{left,top:up ? y-clearance : y,height:clearance}}/>
    <span aria-hidden className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary" style={{left,top:y,zIndex:1}}/>
    <button type="button" data-activity-bubble data-stack-count={items.length}
      data-activity-single={items.length===1?items[0].id:undefined}
      aria-label={date+"，"+items.length+" 条记录，"+primary.title}
      className={"pointer-events-auto absolute flex -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-card p-1 text-left text-card-foreground shadow-sm hover:border-primary focus-visible:ring-2 focus-visible:ring-primary "+(active?"border-primary":"border-border")}
      style={{left,top,height:size,width:STACK_WIDTH}}
      onPointerDown={e=>e.stopPropagation()} onClick={()=>open({items, activities, page:0})}>
      {image && size>=74 && <img alt="" className="min-h-0 w-full flex-1 rounded-lg bg-muted object-contain" draggable={false} src={image}/>}
      <span className="flex w-full items-center gap-1 px-1 py-0.5">
        <span className="min-w-0 flex-1 truncate text-xs font-semibold">{activities ? glyphs : primary.title || "照片"}</span>
        {items.length>1 && <b className="shrink-0 rounded-md bg-primary px-1.5 text-[11px] text-primary-foreground">{items.length}</b>}
      </span>
      {size>=48 && <span className="w-full truncate px-1 text-[11px] tabular-nums text-muted-foreground">{date}</span>}
    </button>
  </div>;
}

function StackList({ list, imageOf, change, expand }: {
  list: OpenStack; imageOf: ImageOf; change: (list?: OpenStack) => void; expand: () => void;
}) {
  const {items, page, activities} = list;
  const pages = Math.ceil(items.length / PAGE_SIZE);
  const go = (next: number) => change({...list, page:next});
  return <DialogContent className="flex max-h-[86dvh] flex-col p-4" onPointerDown={e=>e.stopPropagation()}>
    <DialogTitle className="shrink-0 pr-9">{activities?"日常活动":"时间线记录"} · {items.length} 条</DialogTitle>
    <DialogDescription className="mt-0 shrink-0">{items[0].date} 至 {items[items.length-1].date}</DialogDescription>
    <div key={page} className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
      {items.slice(page*PAGE_SIZE, (page+1)*PAGE_SIZE).map(e => {
        const image = imageOf(e);
        return <button type="button" key={e.id} data-activity-member={e.id} className="flex w-full items-center gap-2 rounded-xl bg-muted p-3 text-left text-sm"
          onClick={()=>{change();useAppStore.getState().openEditEvent(e.id)}}>
          {image ? <img loading="lazy" decoding="async" src={image} className="h-12 w-14 shrink-0 rounded-md object-contain" alt=""/> : e.specialConfig?.glyph}
          <span className="min-w-0 flex-1 break-words">{e.title}</span>
          <small className="shrink-0">{e.date} {e.specialConfig?.clock}</small>
        </button>;
      })}
    </div>
    <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1 text-sm">
      {pages>1 && <nav aria-label="记录分页" className="flex min-w-0 flex-auto items-center justify-between gap-1">
        <button type="button" className="min-h-11 px-2 disabled:opacity-40" disabled={!page} onClick={()=>go(page-1)}>上一页</button>
        <select data-activity-page aria-label="跳到记录页" className="min-h-11 min-w-0 rounded-lg border bg-card px-2 tabular-nums"
          value={page} onChange={e=>go(Number(e.target.value))}>
          {Array.from({length:pages}, (_,i)=><option key={i} value={i}>{i+1} / {pages} 页</option>)}
        </select>
        <button type="button" className="min-h-11 px-2 disabled:opacity-40" disabled={page===pages-1} onClick={()=>go(page+1)}>下一页</button>
      </nav>}
      <button type="button" className="min-h-11 grow rounded-lg bg-secondary px-3" onClick={()=>{change();expand()}}>展开时间轴上的全部图形</button>
    </div>
  </DialogContent>;
}
