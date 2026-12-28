import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import type { Album } from "../../lib/memory/schema";
import type { Container, Info } from "../../lib/memory/albumRepository";

export const field = "w-full min-w-0 rounded-xl border bg-background px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
export type Run = (action: () => Promise<unknown>, message: string) => Promise<void>;
export function AlbumEditor({ kind, item, count, close, save }: {
  kind: "album" | "timeline"; item?: Container; count: number; close: () => void;
  save: (info: Info, mode: Album["sortMode"]) => Promise<void>;
}) {
  const album = kind === "album";
  const [name,setName] = useState(item?.name ?? "");
  const [description,setDescription] = useState(item?.description ?? "");
  const [mode,setMode] = useState<Album["sortMode"]>(item && "sortMode" in item ? item.sortMode : "manual");
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{item ? "编辑" : "新建"}{album ? "相册" : "独立时间线"}</DialogTitle>
        <DialogDescription>{album ? count ? "将加入选中的 " + count + " 份素材，原件仍在资料库。" :
          "同一份素材可放进多个相册，顺序与封面分别保存。" : "手动选择本工作空间的事件，不会改变它们的日期或所属栏目。"}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4 p-5 text-sm" onSubmit={async e => {
        e.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        try { await save({name,description}, mode); close(); }
        catch (err) { setBusy(false); setError(err instanceof Error ? err.message : "保存失败，请重试。"); }
      }}>
        <label className="grid gap-2">名称<input data-album-name={album || undefined} data-timeline-name={!album || undefined}
          className={field} value={name} maxLength={80} placeholder={album ? "给相册起个名字" : "给时间线起个名字"}
          onChange={e=>setName(e.target.value)} required autoFocus/></label>
        <label className="grid gap-2">简介（可选）<textarea className={field} rows={3} value={description} maxLength={500}
          placeholder="为什么想把它们放在一起？" onChange={e=>setDescription(e.target.value)}/></label>
        {album && <label className="grid gap-2">素材顺序<select className={field} data-album-sort value={mode}
          onChange={e=>setMode(e.target.value as Album["sortMode"])}>
          <option value="manual">手动排序</option><option value="capture">按拍摄日期，未注明日期的放最后</option>
        </select></label>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" className="h-11" variant="ghost" disabled={busy} onClick={close}>取消</Button>
          <Button className="h-11" data-album-save={album || undefined} data-timeline-save={!album || undefined}
            disabled={!name.trim() || busy}>{busy ? "保存中…" : item ? "保存更改" : count ? "创建并加入素材" : "创建"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
