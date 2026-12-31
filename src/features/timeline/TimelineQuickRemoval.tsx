import { useCallback, useState, type RefObject } from "react";
import { Trash2 } from "lucide-react";
import { useAppStore } from "../../store";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { useTimelineHold } from "./timelineHold";

const cards = [
  "[data-timeline-viewport] [data-event-card]", "[data-vertical-event]", "[data-activity-bubble]",
  "[data-important-card]", "[data-anchored-important-card]", "[data-vertical-important-card]"
].map(s => '[data-timeline-page] [data-canvas-mode="edit"] '+s).concat("[data-activity-member]").join(",");

type Target = {id:string; important:boolean};
export function TimelineQuickRemoval({dragEnd}: {dragEnd:RefObject<((cancelled?:boolean)=>void)|null>}) {
  const [target,show] = useState<Target>();
  const hold = useCallback((card:HTMLElement) => {
    const d = card.dataset;
    const important = d.importantCard ?? d.anchoredImportantCard ?? d.verticalImportantCard;
    const id = important ?? d.eventCard ?? d.verticalEvent ?? d.activitySingle ?? d.activityMember;
    if (!id) {
      // A pile has no unambiguous delete target. Open the member picker.
      if (d.activityBubble !== undefined) card.click();
      return;
    }
    dragEnd.current?.(true);
    show({id,important:!!important});
  }, [dragEnd]);
  useTimelineHold(cards,hold);
  return target ? <ConfirmRecord target={target} dismiss={()=>show(undefined)}/> : null;
}

function ConfirmRecord({target,dismiss}:{target:Target;dismiss:()=>void}) {
  const {important,id}=target;
  const item=useAppStore(s=>important ? s.importantEvents.find(e=>e.id===id) : s.events.find(e=>e.id===id));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const date=item && ("startDate" in item ? item.startDate : item.date);
  async function remove() {
    if (!item || busy) return;
    const state=useAppStore.getState();
    if (item !== (important ? state.importantEvents : state.events).find(e=>e.id===id)) {
      setError("记录有变化，请重新长按确认。");
      return;
    }
    setBusy(true);
    try {
      if (important) await state.deleteImportantEvent(id);
      else await state.deleteEvent(id);
      dismiss();
    } catch {
      setError("未能确认删除结果，请刷新后核对。");
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)dismiss()}}>
    <DialogContent data-quick-delete={id} className="max-h-[85dvh] max-w-sm overflow-y-auto p-5">
      <DialogTitle className="pr-8 text-lg font-semibold">{important?"删除全局重要事项？":"删除这条记录？"}</DialogTitle>
      <p className="my-3 break-words font-medium">{item ? item.title || "未命名记录" : "记录已不存在"}</p>
      <DialogDescription>{date} {important
        ? "删除后，所有栏目都不再显示此事项，重复提醒也会停止。"
        : "将从所有时间线删除此记录、正文和内容节点。资料库中的照片和附件原件保留。"}此操作无法撤销。</DialogDescription>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-5 flex justify-end gap-3">
        <Button variant="secondary" className="min-h-11" disabled={busy} onClick={dismiss}>取消</Button>
        <Button data-confirm-quick-delete variant="destructive" className="min-h-11" disabled={!item||busy||!!error} onClick={remove}>
          <Trash2 size={16}/>{busy?"删除中…":"确认删除"}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
