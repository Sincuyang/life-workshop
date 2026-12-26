import { useState } from "react";
import type { TimelineEvent, CameraState } from "../../types";
import { AXIS } from "./coords";
import { useAppStore } from "../../store";
import { Dialog,DialogTitle,DialogContent,DialogDescription } from "../../components/ui/dialog";
import type {activityGroups} from "./activityGroups";

export function ActivityBubbles({groups,camera,width,expand}:{groups:ReturnType<typeof activityGroups>["groups"];camera:CameraState;width:number;expand:()=>void}){
  const [list,setList]=useState<TimelineEvent[]>([]);
  const top=camera.panY+camera.zoom*AXIS.y+24;
  return <>
    {groups.map(({key,x,items})=>{
      const left=camera.panX+x;
      if(left< -44||left>width+44)return null;
      const glyphs=[...new Set(items.map(e=>e.specialConfig?.glyph||"⭐"))];
      return <button key={key} data-activity-bubble className="absolute z-[24] flex h-10 w-[86px] -translate-x-1/2 items-center justify-center gap-1 rounded-full border bg-card shadow-md" style={{left,top}} onPointerDown={e=>e.stopPropagation()} onClick={()=>setList(items)}>
        <span>{glyphs.slice(0,2).join("")}</span><b className="text-xs">{items.length}</b>
      </button>;
    })}
    <Dialog open={!!list.length} onOpenChange={v=>{if(!v)setList([])}}>
      <DialogContent className="overflow-y-auto p-5" onPointerDown={e=>e.stopPropagation()}>
        <DialogTitle>日常活动 · {list.length} 条</DialogTitle>
        <DialogDescription>{list[0]?.date} 至 {list[list.length-1]?.date}</DialogDescription>
        <button className="my-2 rounded-lg bg-secondary py-2 text-sm" onClick={()=>{setList([]);expand()}}>展开时间轴上的全部图形</button>
        {list.map(e=><button key={e.id} className="flex items-center gap-2 rounded-xl bg-muted p-3 text-left text-sm" onClick={()=>{setList([]);useAppStore.getState().openEditEvent(e.id)}}>
          {e.specialConfig?.glyph}<span className="flex-1 truncate">{e.title}</span><small>{e.date} {e.specialConfig?.clock}</small>
        </button>)}
      </DialogContent>
    </Dialog>
  </>;
}
