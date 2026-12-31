import { useEffect, useMemo, useRef, useState } from "react";
import { Check, File, Film, ImageIcon, Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { useAppStore } from "../../store";
import { ensureThumbnail } from "../../lib/memory/import/thumbnail";
import type { MediaAsset } from "../../lib/memory/schema";
import type { TimelineEvent } from "../../types";
import { field } from "./AlbumEditor";
import { useAlbumPages } from "./AlbumPages";

export function Thumb({asset}: {asset?: MediaAsset}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [url,setUrl] = useState("");
  const [bad,setBad] = useState(false);
  const id = asset?.id, version = asset?.byteRevision, kind = asset?.kind;
  const original = useAppStore(s => id && s.assetUrls[id]);
  useEffect(() => {
    setUrl(""); setBad(false);
    if (!id || kind !== "image" || !ref.current) return;
    const controller = new AbortController();
    let local = "";
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e=>e.isIntersecting)) return;
      observer.disconnect();
      void ensureThumbnail(id,320,controller.signal).then(blob => {
        if (blob && !controller.signal.aborted) {
          local = URL.createObjectURL(blob);
          setUrl(local);
        }
      }).catch(()=>{ /* A supported original may still be available. */ });
    }, {rootMargin:"200px"});
    observer.observe(ref.current);
    return () => { observer.disconnect(); controller.abort(); if (local) URL.revokeObjectURL(local); };
  }, [id,kind,version]);
  const Icon = !asset || kind === "image" ? ImageIcon : kind === "video" ? Film : File;
  return <span ref={ref} className="grid h-full w-full place-items-center overflow-hidden bg-secondary text-muted-foreground">
    {kind === "image" && !bad && (url || original)
      ? <img loading="lazy" className="h-full w-full object-cover" src={url || original || undefined} alt="" onError={()=>setBad(true)}/>
      : <Icon size={32} strokeWidth={1.4} aria-hidden/>}
  </span>;
}
export function AlbumPicker({items, type, initial, close, save, fixed}: {
  items:(MediaAsset|TimelineEvent)[]; type:"assets"|"events"; initial:string[]; fixed?:boolean;
  close:()=>void; save:(ids:string[])=>Promise<void>;
}) {
  const [query,setQuery] = useState(""), [ids,setIds] = useState(()=>new Set(initial));
  const [error,setError] = useState(""), [busy,setBusy] = useState(false);
  const hits = useMemo(()=>{
    const keyword=query.trim().toLowerCase();
    return keyword ? items.filter(row=>("name" in row ? row.name : row.title + " " + row.date)
      .toLowerCase().includes(keyword)) : items;
  },[query,items]);
  const available = useMemo(()=>new Set(items.map(item=>item.id)),[items]);
  const selected = [...ids].filter(id=>available.has(id));
  const photos = type==="assets";
  const page = useAlbumPages(hits,photos?"选择素材":"选择事件",60);
  return <Dialog open onOpenChange={open=>{ if(!open && !busy) close(); }}>
    <DialogContent className="flex max-h-[90dvh] w-[min(720px,calc(100vw-24px))] flex-col">
      <DialogHeader><DialogTitle>{photos?"从资料库选择素材":"选择已有事件"}</DialogTitle>
        <DialogDescription>{fixed?"手动加入的素材会固定保留，不受自动收录条件限制。":photos?"已加入的素材不会重复列出。":"可选本工作空间的不同栏目，按选择顺序加入。"}</DialogDescription>
      </DialogHeader>
      <label className="relative mx-4 mt-3"><Search size={16} className="absolute left-3 top-3.5 text-muted-foreground"/>
        <input className={field+" pl-10"} type="search" aria-label="搜索" value={query} placeholder={photos?"搜索文件名":"搜索标题或日期"} onChange={e=>{setQuery(e.target.value);page.setPage(0);page.start.current?.parentElement?.scrollTo(0,0);}}/>
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div ref={page.start}/>
        {!hits.length && <p className="py-8 text-center text-sm text-muted-foreground">{query?"没有匹配的内容":photos?"没有更多可加入的素材":"没有更多可加入的事件"}</p>}
        <div className={photos?"grid grid-cols-2 gap-2 sm:grid-cols-4":"grid gap-2"}>
          {page.rows.map(row=>{
            const asset = "name" in row;
            return <button type="button" key={row.id} aria-pressed={ids.has(row.id)}
              data-pick-asset={asset ? row.id : undefined} data-pick-event={asset ? undefined : row.id}
              className="relative min-w-0 rounded-xl border p-2 text-left text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-accent"
              onClick={()=>setIds(prev=>{const next=new Set(prev); if(next.has(row.id))next.delete(row.id);else next.add(row.id);return next;})}>
              {asset ? <div className="mb-2 aspect-[4/3] overflow-hidden rounded-lg"><Thumb asset={row}/></div> :
                <span className="text-xs text-muted-foreground">{row.date} · {row.category}</span>}
              <span className="block truncate pr-5">{asset?row.name:row.title}</span>
              {ids.has(row.id)&&<Check className="absolute right-2 top-2 rounded-full bg-primary p-1 text-primary-foreground" size={22}/>}
            </button>;
          })}
        </div>
        {page.nav}
      </div>
      <footer className="border-t p-4">{error&&<p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
        <div className="flex items-center justify-between gap-2"><span className="text-sm">已选 {selected.length} 项</span>
          <Button data-picker-confirm className="h-11" disabled={!selected.length || busy} onClick={async()=>{
            setBusy(true);
            try { await save(selected); close(); } catch(err) {setBusy(false);setError(err instanceof Error?err.message:"加入失败，请重试。");}
          }}>{busy?"正在加入…":"加入"+(photos?"相册":"时间线")}</Button>
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}
