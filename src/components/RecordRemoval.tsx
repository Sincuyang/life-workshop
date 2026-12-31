import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { TimelineEvent } from "../types";
import { reviewPhotoRemoval, type PhotoRemovalPlan } from "../lib/memory/photoRemoval";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "./ui/dialog";

export function DeleteRecordButton({ record, disabled, onDeleted, onBusyChange, className }: {
  record: TimelineEvent; disabled?: boolean; onDeleted?: () => void; className?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const remove = useAppStore(s => s.deleteEvent);
  async function confirmDelete() {
    if (busy || !window.confirm(`永久删除「${record.title || "未命名记录"}」(${record.date})？\n所有时间线中的这条记录、正文和内容节点都会删除。照片和附件原件保留在资料库。此操作无法撤销。`)) return;
    setBusy(true);
    onBusyChange?.(true);
    try {
      await remove(record.id);
      onDeleted?.();
    } catch {
      window.alert("未能确认删除结果，请刷新后核对记录。");
    } finally { setBusy(false); onBusyChange?.(false); }
  }
  return <Button type="button" data-delete-record={record.id} className={className} variant="destructive"
    size="sm" disabled={disabled || busy} onClick={confirmDelete}><Trash2 className="h-3.5 w-3.5"/>删除</Button>;
}

export function ReviewPhotoButton({ assetId, onDeleted }: { assetId: string; onDeleted: () => void }) {
  const [plan, setPlan] = useState<PhotoRemovalPlan>();
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const workspace = useAppStore(s => s.activeWorkspaceId);
  const remove = useAppStore(s => s.deleteReviewedPhoto);
  async function review() {
    setError("");
    setBusy(true);
    setIds([]);
    try { setPlan(await reviewPhotoRemoval(assetId, workspace)); }
    catch (e) { setError(e instanceof Error ? e.message : "无法核对关联，请刷新后重试。"); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (!plan || busy) return;
    const titles = plan.cards.filter(c => ids.includes(c.id)).map(c => c.date + " " + (c.title || "未命名记录"));
    if (!window.confirm(`永久删除照片「${plan.name}」？\n保留 ${plan.cards.length - ids.length} 条记录并解除照片关联。\n整条删除 ${ids.length} 条记录（含正文及内容节点）：\n${titles.join("\n")}\n其他照片原件保留。此操作无法撤销。`)) return;
    setBusy(true);
    try {
      await remove(plan, ids);
      onDeleted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除失败，请刷新后重新核对。");
    } finally { setBusy(false); setPlan(undefined); }
  }
  return <>
    <Button type="button" data-review-photo variant="destructive" className="w-full" disabled={busy} onClick={review}>
      <Trash2 className="h-4 w-4"/>删除照片并管理关联卡片
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Dialog open={!!plan} onOpenChange={open => { if (!open && !busy) setPlan(undefined); }}>
      {plan && <DialogContent data-photo-review className="flex max-h-[85dvh] flex-col gap-3 p-4">
        <DialogTitle className="truncate pr-9">删除照片 · {plan.name}</DialogTitle>
        <DialogDescription>照片原件将永久删除。默认保留全部记录，只移除这张照片。勾选的记录将从所有时间线删除，包括文字和内容节点，其他素材原件保留。</DialogDescription>
        <div className="min-h-0 overflow-auto">
          {plan.cards.map(card => <label key={card.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b py-2">
            <input type="checkbox" className="h-5 w-5 shrink-0" disabled={busy} checked={ids.includes(card.id)}
              onChange={e => setIds(e.target.checked ? [...ids, card.id] : ids.filter(id => id !== card.id))}/>
            <span className="min-w-0 break-words text-sm">{card.title || "未命名记录"}
              <small className="block text-muted-foreground">{card.date} · {card.collection || "未分栏"}</small></span>
            <span className="ml-auto shrink-0 text-xs">{ids.includes(card.id) ? "整条删除" : "保留记录"}</span>
          </label>)}
        </div>
        <DialogFooter className="flex-wrap px-0 pb-0">
          <Button variant="secondary" disabled={busy} onClick={() => setPlan(undefined)}>取消</Button>
          <Button variant="destructive" data-confirm-photo disabled={busy} onClick={submit}>
            {ids.length ? `删除照片和 ${ids.length} 条记录` : "仅删除照片"}
          </Button>
        </DialogFooter>
      </DialogContent>}
    </Dialog>
  </>;
}
