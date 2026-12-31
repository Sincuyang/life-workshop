import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Images, Route, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useAppStore } from "../../store";
import { useCoarsePointer } from "../../lib/useCoarsePointer";
import { addAssets, readShelf } from "../../lib/memory/albumRepository";
import type { ImportResult } from "../../lib/memory/import/queue";

type Batch = {
  ids: string[];
  added: number;
  reused: number;
  unfinished: number;
  problem?: string;
  warning?: string;
  error?: string;
};

function summarize(rows: ImportResult[], skipped: number): Batch {
  const ids = new Set<string>();
  let added = 0, reused = 0;
  for (const row of rows) {
    if (!row.assetId || (row.status !== "added" && row.status !== "reused")) continue;
    ids.add(row.assetId);
    if (row.status === "added") added++;
    else reused++;
  }
  return { ids: [...ids], added, reused, unfinished: skipped + rows.length - added - reused,
    problem: rows.find(row => row.error)?.error || (skipped ? "请选择图片文件。" : undefined) };
}

function Progress() {
  const rows = useAppStore(s => s.importProgress);
  const cancel = useAppStore(s => s.cancelImport);
  const count = rows.filter(r => r.status !== "pending").length;
  return <div role="status" className="mt-2 flex min-h-11 items-center gap-2 text-sm">
    <progress aria-label="照片导入进度" className="min-w-0 flex-1 accent-primary" value={count} max={rows.length || 1}/>
    {count} / {rows.length}
    <Button variant="ghost" className="h-11 px-2" onClick={cancel}>停止导入</Button>
  </div>;
}

// Some gallery providers omit the MIME type. Check a short signature instead
// of guessing from the filename. The original bytes and timestamp stay intact.
async function identifyPhoto(file: File) {
  if (file.type && file.type!=="application/octet-stream") return;
  const bytes = await file.slice(0,12).arrayBuffer().catch(()=>null);
  if (!bytes) return;
  const header = String.fromCharCode(...new Uint8Array(bytes));
  const type = header.startsWith("\xff\xd8\xff") ? "image/jpeg" :
    header.startsWith("\x89PNG\r\n\x1a\n") ? "image/png" :
    /^GIF8[79]a/.test(header) ? "image/gif" :
    header.startsWith("RIFF") && header.slice(8)==="WEBP" ? "image/webp" :
    /^ftyp(heic|heix|hevc|hevx)$/.test(header.slice(4)) ? "image/heic" :
    /^ftyp(avis|avif)$/.test(header.slice(4)) ? "image/avif" : "";
  if (type) return new File([file],file.name,{type,lastModified:file.lastModified});
}

async function storePhotos(files: File[]) {
  const photos: File[] = [];
  for (const file of files) {
    const photo = file.type.startsWith("image/") ? file : await identifyPhoto(file);
    if (photo) photos.push(photo);
  }
  if (!photos.length) return summarize([],files.length);
  const app = useAppStore.getState();
  let results: ImportResult[];
  let warning: string|undefined;
  try {
    results = await app.importAssets(photos);
  } catch (err) {
    // The store writes final per-file results before refreshing its snapshot.
    // Recover only this operation's progress, never a previous batch.
    const rows = useAppStore.getState().importProgress;
    if (rows === app.importProgress || rows.length !== photos.length ||
        !rows.every((row,i)=>row.name===photos[i].name && row.size===photos[i].size) ||
        !rows.some(row=>row.assetId)) throw err;
    results = rows;
    warning = "原件已保存，列表刷新失败。请重新打开应用。";
  }
  return {...summarize(results,files.length-photos.length),warning};
}

export function AlbumImport({ space, albumId, chooseLibrary, timeline, initialCount, members }: {
  space:string; albumId:string; chooseLibrary:()=>void; timeline:(ids:string[])=>void; initialCount:number; members:Set<string>;
}) {
  const mobile = useCoarsePointer(true);
  const input = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const importing = useAppStore(s => s.importing);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<Batch>();
  const present = batch?.ids.filter(id=>members.has(id)) ?? [];

  // Import is already durable before album membership is attempted. A retry only writes links.
  async function link(result: Batch) {
    try {
      const assets = result.warning ? (await readShelf(space)).originals : useAppStore.getState().assets;
      const imageIds = new Set(assets.filter(a=>a.kind==="image").map(a=>a.id));
      const ids = result.ids.filter(id=>imageIds.has(id));
      if (ids.length) await addAssets(space, albumId, ids);
      setBatch({...result, ids, error:undefined, warning:ids.length===result.ids.length ? result.warning :
        "部分原件在资料库中不是可用的图片，未加入相册。"});
    } catch (err) {
      setBatch({...result, error:err instanceof Error ? err.message : "暂时无法加入相册。"});
    }
  }

  async function receive(selection: File[] | Batch) {
    if (locked.current || useAppStore.getState().importing) return;
    if (Array.isArray(selection) && !selection.length) return;
    locked.current = true;
    setBusy(true);
    setBatch(undefined);
    try {
      if (!Array.isArray(selection)) return await link(selection);
      await link(await storePhotos(selection));
    } catch (err) {
      setBatch({...summarize([], Array.isArray(selection) ? selection.length : 0), error:err instanceof Error ? err.message : "导入中断。"});
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  return <div className="mt-3">
    <input ref={input} hidden type="file" multiple accept="image/*" data-album-file
      onChange={e => {
        const files = Array.from(e.currentTarget.files ?? []);
        e.currentTarget.value = "";
        void receive(files);
      }}/>
    <div className="flex flex-wrap gap-2">
      <Button className="h-11 flex-1 rounded-xl px-2 sm:flex-none sm:px-4" data-album-import
        disabled={busy || importing} onClick={() => input.current?.click()}>
        <ImagePlus size={17}/>{mobile ? "从手机相册导入" : "从本机导入照片"}
      </Button>
      <Button className="h-11 flex-1 rounded-xl px-2 sm:flex-none sm:px-4" data-album-add
        variant="secondary" disabled={busy} onClick={chooseLibrary}>
        <Images size={17}/>{initialCount ? "加入已选素材" : "从资料库选"}
      </Button>
    </div>
    {busy ? importing ? <Progress/> : <p role="status" className="mt-2 text-sm">正在加入相册…</p> :
      !batch ? <p className="mt-2 text-xs leading-5 text-muted-foreground">照片同时存入资料库，重复照片共用原件。导入后可选是否显示在时间线。</p> :
      <div data-album-result className="mt-3 rounded-2xl border bg-card p-3 text-sm">
        <div className="flex items-center gap-2">
          {present.length > 0 && !batch.error && <CheckCircle2 size={17} className="shrink-0 text-primary"/>}
          <strong className="flex-1" role="status">{batch.error ? batch.ids.length ? "已入库，未加入相册" : "导入中断" :
            present.length ? present.length+" 张照片已在本相册" : "本批照片未在相册中"}</strong>
          <Button size="icon" variant="ghost" aria-label="收起导入结果" className="-my-2 h-11 w-11" onClick={() => setBatch(undefined)}><X size={16}/></Button>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">资料库新增 {batch.added} · 复用 {batch.reused}
          {batch.unfinished > 0 && " · 未完成 "+batch.unfinished}</p>
        {(batch.error || batch.unfinished > 0) && <p role="alert" className="mt-1 break-words text-xs leading-5 text-destructive">
          {batch.error || batch.problem}{batch.unfinished > 0 && "请重新选取未导入的照片。"}</p>}
        {batch.warning && <p className="mt-1 text-xs leading-5 text-muted-foreground">{batch.warning}</p>}
        {batch.ids.length > 0 && (batch.error ?
          <Button className="mt-2 h-11" data-album-retry variant="secondary" onClick={() => void receive(batch)} disabled={importing}>重试加入相册</Button> :
          present.length > 0 && <Button className="mt-2 h-11 w-full rounded-xl" variant="secondary" data-album-show-timeline
            onClick={() => timeline(present)}><Route size={16}/>显示在时间线</Button>)}
      </div>}
  </div>;
}
