import { useState } from "react";
import { Trash2 } from "lucide-react";
import { reviewLibraryRemoval, type LibraryRemovalPlan } from "../lib/memory/photoRemoval";
import { useAppStore } from "../store";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

export function LibraryBatchDelete({keys,disabled,finish}:{
  keys:string[];disabled:boolean;finish:(message:string)=>void;
}) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [plan,setPlan]=useState<LibraryRemovalPlan>();
  const [extra,setExtra]=useState<string[]>([]);
  const [error,setError]=useState("");
  const records=(plan?.events.length??0)+extra.length;
  const originals=plan?.files.length??0;
  const skipped=plan?.skipped.length??0;
  const retained=(plan?.optional.length??0)-extra.length;
  const liveKeys=new Set(keys);
  const changed=!!plan && (plan.keys.length!==liveKeys.size || plan.keys.some(key=>!liveKeys.has(key)));
  const summary=`${records} 条记录、${originals} 个原件`;
  async function review() {
    if(busy || !keys.length)return;
    setOpen(true);setPlan(undefined);setError("");setExtra([]);setBusy(true);
    try {
      const state=useAppStore.getState();
      setPlan(await reviewLibraryRemoval(keys,state.activeWorkspaceId,state.activeCollectionId));
    } catch {setError("无法核对所选内容和引用，未删除。请刷新后重试。");}
    finally {setBusy(false);}
  }
  async function submit() {
    if(!plan || busy || changed || (!records && !originals))return;
    if(!window.confirm("永久删除 "+summary+"？"+(retained?"保留 "+retained+" 张关联卡片。":"")+(skipped?"另有 "+skipped+" 项将保留。":"")+"此操作无法撤销。"))return;
    setBusy(true);
    try {
      await useAppStore.getState().deleteLibrarySelection(plan,extra);
      setOpen(false);
      finish("已删除 "+summary+(skipped?"，跳过 "+skipped+" 项":""));
    } catch (e) {
      setPlan(undefined);
      setError(e instanceof Error && e.name==="Error"?e.message:"未能确认删除结果，请刷新后核对。");
    } finally {setBusy(false);}
  }
  return <>
    <Button type="button" variant="destructive" className="min-h-11 gap-1 px-2 sm:px-3" data-batch-delete
      disabled={disabled||busy||!keys.length} onClick={review}><Trash2 size={16}/>删除</Button>
    <Dialog open={open} onOpenChange={next=>{if(!busy)setOpen(next);}}>
      <DialogContent data-batch-review className="flex max-h-[88dvh] flex-col gap-3 p-4">
        <DialogTitle className="pr-10">批量删除 · 已选 {plan?.keys.length??keys.length}</DialogTitle>
        <DialogDescription className="text-xs">删除记录会从所有时间线移除该记录及正文。只有下方列出的原件会从资料库永久删除，未选中的原件仍在资料库。</DialogDescription>
        <div className="min-h-0 space-y-3 overflow-y-auto break-words text-sm">
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {!plan && busy && <p role="status">正在核对关联…</p>}
          {plan && <>
            {!!plan.events.length && <section><strong>删除已选记录（{plan.events.length}）</strong>
              {plan.events.map(e=><p key={e.id}>{e.date} · {e.title||"未命名记录"}</p>)}</section>}
            {!!originals && <section><strong>删除原件（{originals}）</strong>
              {plan.files.map(f=><p key={f.id}>{f.name}</p>)}</section>}
            {!!plan.optional.length && <section className="rounded-xl bg-muted/50 p-3">
              <strong>关联卡片 · 默认保留</strong>
              <p className="text-xs text-muted-foreground">以下卡片不在原选择中，可能来自其他栏目。默认只移除照片，勾选后整条删除，包括正文和内容节点。</p>
              {plan.optional.map(card=><label className="flex min-h-11 items-center gap-2 border-b" key={card.id}>
                <input type="checkbox" className="size-5 shrink-0" data-batch-card={card.id} checked={extra.includes(card.id)}
                  disabled={busy} onChange={e=>setExtra(e.target.checked?[...extra,card.id]:extra.filter(id=>id!==card.id))}/>
                <span className="min-w-0 flex-1">{card.title||"未命名记录"} · {card.date} {card.collection}</span>
                <span className={extra.includes(card.id)?"shrink-0 text-destructive":"shrink-0 text-muted-foreground"}>
                  {extra.includes(card.id)?"整条删除":"保留卡片"}
                </span>
              </label>)}
            </section>}
            {!!skipped && <section data-batch-skipped><strong>跳过并保留（{skipped}）</strong>
              {plan.skipped.map((row,i)=><p key={i}>{row.name} · {row.reason}</p>)}</section>}
          </>}
        </div>
        {changed ? <p role="alert">选择范围已变化，请取消后重新核对。</p>
          : plan && <p role="status" data-batch-summary className="text-xs">
            {!!retained && <>保留 {retained} 张关联卡片。</>}{!!skipped && <>跳过 {skipped} 项。</>}
            {records || originals ? <>将永久删除 {summary}，无法撤销。</> : "本次没有可删除的内容。"}
          </p>}
        <div className="flex shrink-0 justify-end gap-2">
          <Button className="h-11" variant="secondary" disabled={busy} onClick={()=>setOpen(false)}>取消</Button>
          <Button className="h-11" variant="destructive" data-batch-confirm disabled={busy||changed||!plan||(!records&&!originals)}
            onClick={submit}>{busy&&plan?"删除中…":"确认删除"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
