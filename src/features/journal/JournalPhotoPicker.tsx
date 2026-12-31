import { memo, useCallback, useMemo, useRef, useState } from "react";
import { Check, ImageOff, Images, Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { valid } from "../../lib/memory/albumRepository";
import type { MediaAsset } from "../../lib/memory/schema";
import { useAppStore } from "../../store";
import { field } from "../albums/AlbumEditor";
import { Thumb } from "../albums/AlbumPicker";
import "./journalPhotoPicker.css";

interface PickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  excludedIds: ReadonlySet<string>;
  onConfirm: (ids: string[]) => void;
}

const PAGE = 48;
const isPhoto = (asset: MediaAsset) => asset.kind === "image" && valid(asset);

const PhotoOption = memo(function PhotoOption({ asset, url, failed, checked, toggle, markFailed }: {
  asset: MediaAsset;
  url?: string;
  failed: boolean;
  checked: boolean;
  toggle: (id: string) => void;
  markFailed: (id: string, url: string) => void;
}) {
  const unavailable = !url ? "原图缺失" : failed ? "无法预览" : "";
  return <button type="button" data-journal-photo-option={asset.id} aria-pressed={checked}
    disabled={!!unavailable} title={asset.name} onClick={() => toggle(asset.id)}
    className="min-w-0 rounded-xl border p-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-accent">
    <span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-secondary"
      onErrorCapture={() => { if (url) markFailed(asset.id, url); }}>
      {unavailable
        ? <span className="flex h-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
            <ImageOff size={18} aria-hidden/>{unavailable}
          </span>
        : <Thumb key={url} asset={asset}/>}
      {checked && <Check className="absolute right-1 top-1 rounded-full bg-primary p-1 text-primary-foreground shadow" size={24} aria-hidden/>}
    </span>
    <span className="block truncate px-1 pt-1 text-xs">{asset.name}</span>
  </button>;
});

export function JournalPhotoPicker({ open, ...props }: PickerProps) {
  // A closed picker has no subscriptions, pending thumbnails or retained draft selection.
  return open ? <PhotoSelection {...props}/> : null;
}

function PhotoSelection({ onOpenChange, excludedIds, onConfirm }: Omit<PickerProps, "open">) {
  const assets = useAppStore(state => state.assets);
  const urls = useAppStore(state => state.assetUrls);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState(() => new Set<string>());
  const [failed, setFailed] = useState(() => new Map<string, string>());
  const list = useRef<HTMLDivElement>(null);

  // Library originals are global. Never join to event titles or use event ownership to filter them.
  const photos = useMemo(() => {
    const images: MediaAsset[] = assets.filter(isPhoto);
    return images.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(asset => ({
      asset,
      search: [asset.name, asset.category, ...(asset.tags ?? []), asset.captureDay, asset.createdAt?.slice(0, 10)].join(" ").toLowerCase(),
    }));
  }, [assets]);
  const available = useMemo(() => photos.filter(({ asset }) => !excludedIds.has(asset.id)), [photos, excludedIds]);
  const usableIds = useMemo(() => new Set(available.filter(({ asset: { id } }) =>
    urls[id] && failed.get(id) !== urls[id]).map(({ asset }) => asset.id)), [available, urls, failed]);
  const needle = query.trim().toLowerCase();
  const hits = useMemo(() => needle ? available.filter(row => row.search.includes(needle)) : available, [available, needle]);
  const chosen = [...selected].filter(id => usableIds.has(id));
  const toggle = useCallback((id: string) => setSelected(previous => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }), []);
  const markFailed = useCallback((id: string, url: string) => {
    setFailed(previous => new Map(previous).set(id, url));
  }, []);

  function confirm() {
    if (!chosen.length) return;
    onConfirm(chosen);
    onOpenChange(false);
  }

  return <Dialog open onOpenChange={onOpenChange}>
    <DialogContent data-journal-photo-picker className="flex flex-col"
      onOpenAutoFocus={event => { if (window.matchMedia("(pointer: coarse)").matches) event.preventDefault(); }}>
      <header className="border-b p-3">
        <div className="pr-12">
          <DialogTitle className="text-base">从资料库选择照片</DialogTitle>
          <DialogDescription className="mt-1 text-xs leading-5">按选择顺序加入，保存记录后生效。</DialogDescription>
        </div>
        <label className="relative block min-w-0">
          <Search size={16} aria-hidden className="absolute left-3 top-3.5 text-muted-foreground"/>
          <input type="search" data-journal-photo-search className={field + " h-11 pl-10"} value={query}
            aria-label="搜索资料库照片" placeholder="搜索文件名、分类、标签或日期" onChange={event => {
              setQuery(event.target.value);
              setLimit(PAGE);
              if (list.current) list.current.scrollTop = 0;
            }}/>
        </label>
      </header>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {!hits.length && <p role="status" className="grid h-full place-content-center justify-items-center gap-2 text-sm text-muted-foreground">
          <Images size={24} aria-hidden/>
          {needle ? "没有匹配的照片" : photos.length ? "照片已全部加入" : "资料库中还没有照片"}
        </p>}
        <div className="journal-photo-options grid gap-2">
          {hits.slice(0, limit).map(({ asset }) => <PhotoOption key={asset.id} asset={asset} url={urls[asset.id]}
            checked={selected.has(asset.id) && usableIds.has(asset.id)} failed={failed.get(asset.id) === urls[asset.id]}
            toggle={toggle} markFailed={markFailed}/>)}
        </div>
        {hits.length > limit && <Button type="button" data-journal-photo-more className="mt-2 h-11 w-full" variant="ghost"
          onClick={() => setLimit(n => n + PAGE)}>查看更多照片</Button>}
      </div>
      <DialogFooter className="shrink-0 items-center px-3 py-2">
        <span aria-live="polite" className="mr-auto text-sm">已选 {chosen.length} 张</span>
        <Button type="button" data-journal-photo-cancel variant="secondary" className="h-11" onClick={() => onOpenChange(false)}>取消</Button>
        <Button type="button" data-journal-photo-confirm className="h-11" disabled={!chosen.length} onClick={confirm}>加入记录</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
