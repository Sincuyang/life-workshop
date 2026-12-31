import { DeleteRecordButton, ReviewPhotoButton } from "../components/RecordRemoval";
import { LibraryBatchDelete } from "../components/LibraryBatchDelete";
import { useTodayKey } from "../lib/useTodayKey";
import { openTimelineRecord } from "../lib/openTimelineRecord";
import { hiddenEvent,eventPolicy } from "../lib/eventPolicy";
import { ContentRelations } from "../components/ContentRelations";
import { type ReactNode, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useNavigate, useSearchParams } from "react-router-dom";
import { liveQuery } from "dexie";
import { Check, ListChecks, Star, X, Download, FileText, Film, Image as ImageIcon, Link2, Paperclip, RefreshCw, Search, Trash2, Unlink, Upload } from "lucide-react";
import { useAppStore } from "../store";
import type { AssetRecord, TimelineEvent } from "../types";
import { localRemovalAllowed, readAssetUsage, type UsageIndex } from "../lib/memory/usage";
import { formatBytes, formatShortDate } from "../lib/utils";
import { Button } from "../components/ui/button";

import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { fileEntry, recordEntry, libraryTabs, type LibraryTab, type LibraryEntry } from "../lib/libraryEntries";
import "./home.css";
import "./library.css";
import { BatchOrganize } from "../features/media/BatchOrganize";
import { assetCategories as categories, splitAssetTags } from "../lib/memory/batchOrganize";

const kindLabels = libraryTabs;

function parseTags(value: string) {
  return splitAssetTags(value).slice(0,12);
}

function useAssetUsage() {
  const [usage, setUsage] = useState<UsageIndex | "failed" | null>(null);
  useEffect(() => {
    const sub = liveQuery(readAssetUsage).subscribe({
      next: rows => setUsage(rows),
      error: () => setUsage("failed"),
    });
    return () => sub.unsubscribe();
  }, []);
  return usage;
}

function AssetIcon({ kind, className = "h-5 w-5" }: { kind: AssetRecord["kind"]; className?: string }) {
  if (kind === "image") return <ImageIcon className={className} />;
  if (kind === "video") return <Film className={className} />;
  if (kind === "document") return <FileText className={className} />;
  return <Paperclip className={className} />;
}

function MediaViewer({ entries, initial, close }: { entries: LibraryEntry[]; initial: string; close: () => void }) {
  const [key, setKey] = useState(initial);
  const [failed, setFailed] = useState("");
  const index = entries.findIndex(entry => entry.key === key);
  const current = entries[index];
  const move = (step: number) => setKey(entries[(index + step + entries.length) % entries.length].key);
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="home-surface library-viewer" onKeyDown={event => {
      if (event.target instanceof HTMLVideoElement || entries.length < 2) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
      <DialogTitle className="truncate pr-10">{current?.title ?? "内容已变化"}</DialogTitle>
      <DialogDescription>{current ? current.date + " · " + (index + 1) + " / " + entries.length : "请关闭后重新选择"}</DialogDescription>
      {current && (failed === current.key ? <p role="alert">无法预览此文件，请下载后查看。</p> :
        current.image ? <img src={current.image} alt={current.title} onError={() => setFailed(current.key)}/> :
        <video controls playsInline key={current.key} src={current.video} onError={() => setFailed(current.key)}/>)}
      {entries.length > 1 && <div className="flex justify-between">
        <Button variant="secondary" className="h-11" onClick={() => move(-1)}>上一项</Button>
        <Button variant="secondary" className="h-11" onClick={() => move(1)}>下一项</Button>
      </div>}
    </DialogContent>
  </Dialog>;
}

function LibraryDetail({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width:1280px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width:1280px)");
    const resize = () => setWide(query.matches);
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  if (wide) return <aside data-asset-detail className="library-detail w-[340px] shrink-0 border-l bg-card">
    <div className="flex items-center gap-2 border-b p-4">
      <h2 className="min-w-0 flex-1 truncate font-semibold">{title}</h2>
      <Button data-close-asset-detail variant="ghost" size="icon" aria-label="关闭详情" onClick={close}><X size={18}/></Button>
    </div>
    {children}
  </aside>;
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent data-asset-detail className="home-surface library-detail library-sheet">
      <DialogTitle className="truncate border-b p-4 pr-16">{title}</DialogTitle>
      <DialogDescription className="sr-only">内容详情和关联信息</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>;
}

const LibraryTile = memo(function LibraryTile({ entry, batch, checked, starred, pending, activate, favorite, usageLabel }: {
  entry: LibraryEntry; batch: boolean; checked: boolean; starred: boolean; pending: boolean;
  activate: (entry: LibraryEntry) => void; favorite: (keys: string[], enabled: boolean) => void;
  usageLabel: (id: string) => string;
}) {
  return <article data-library-kind={entry.kind} className="library-card" data-selected={checked}>
    <button className="library-open" aria-pressed={checked} disabled={pending}
      data-asset-id={entry.asset?.id} data-library-event={entry.event?.id} onClick={() => activate(entry)}>
      <span className="library-preview">
        {entry.image ? <img loading="lazy" decoding="async" src={entry.image} alt=""/> :
          entry.video ? <video src={entry.video} muted playsInline preload="metadata"/> :
          entry.event ? <span className="library-quote">{entry.event.description || entry.event.title}</span> :
          <AssetIcon kind={entry.asset.kind} className="h-10 w-10"/>}
        <span className="library-label">{entry.kind === "diary" ? "日记" : entry.label}</span>
        {batch && <span className="library-check">{checked && <Check size={18}/>}</span>}
      </span>
      <span className="block p-3">
        <strong className="block truncate">{entry.title}</strong>
        <span className="mt-1 block truncate text-xs text-muted-foreground">{entry.date} · {entry.category}</span>
        <span className="mt-1 block truncate text-xs text-muted-foreground">
          {entry.asset ? usageLabel(entry.asset.id) : entry.event.description || entry.label}
        </span>
        {!!entry.tags.length && <span className="mt-2 block truncate text-xs text-primary">{entry.tags.map(tag => "#" + tag).join("  ")}</span>}
      </span>
    </button>
    {!batch && <button className="library-star" aria-label={(starred ? "取消收藏 " : "收藏 ") + entry.title}
      disabled={pending} aria-pressed={starred} onClick={() => void favorite([entry.key], !starred)}>
      <Star size={17} fill={starred ? "currentColor" : "none"}/>
    </button>}
  </article>;
});

function buildLibraryEntries(events: TimelineEvent[], collection: string, assets: AssetRecord[], urls: Record<string,string>) {
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  return [
    ...assets.map(asset => fileEntry(asset, urls)),
    ...events.filter(event => event.collectionId === collection).map(event => {
      // recordEntry resolves only the cover; keep its video, text and fallback semantics.
      const cover = event.coverAssetId ? byId.get(event.coverAssetId) : undefined;
      return recordEntry(event, cover ? [cover] : [], urls);
    }),
  ];
}

export function confirmClearLibrarySelection(count: number, action: string) {
  return !count || window.confirm(`${action}将清除已选的 ${count} 项。原件和记录都会保留，继续吗？`);
}

export function AssetLibraryPage({ onSelectionChange }: { onSelectionChange?: (count: number) => void }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { assets, assetRefs, assetUrls, events:allEvents, importAssets, updateAssetMetadata, deleteAsset, attachAsset,
    removePhoto, replaceAsset, downloadAsset, setActiveCollection, activeCollectionId, collections, favorites, setFavorites,
    contentRelations } = useAppStore(useShallow(s => ({
      assets:s.assets, assetRefs:s.assetRefs, assetUrls:s.assetUrls, events:s.events, importAssets:s.importAssets,
      updateAssetMetadata:s.updateAssetMetadata, deleteAsset:s.deleteAsset, attachAsset:s.attachAsset, removePhoto:s.removePhoto,
      replaceAsset:s.replaceAsset, downloadAsset:s.downloadAsset, setActiveCollection:s.setActiveCollection,
      activeCollectionId:s.activeCollectionId, collections:s.collections, favorites:s.favorites, setFavorites:s.setFavorites,
      contentRelations:s.contentRelations,
    })));
  const today = useTodayKey();
  const events = useMemo(()=>allEvents.filter(e=>!hiddenEvent(e)),[allEvents]);
  const uploadRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<LibraryTab>("all");
  const [category, setCategory] = useState("all");
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sort, setSort] = useState("recent");
  const [preview, setPreview] = useState("");
  const [batch, setBatch] = useState(false);
  const [organizing, setOrganizing] = useState<string[]>();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const requested = searchParams.get("asset");
  const [selectedKey, setSelectedKey] = useState(requested ? "asset:" + requested : "");
  const [name, setName] = useState("");
  const [editCategory, setEditCategory] = useState("未分类");
  const [tagsInput, setTagsInput] = useState("");
  const [error, setError] = useState("");
  const usage = useAssetUsage();
  const index = usage instanceof Map ? usage : null;
  const warning = usage === "failed" ? "无法核对素材引用，已暂停删除。请刷新重试。" : !index ? "正在核对素材引用…" : "";
  const favoriteKeys = useMemo(() => new Set(favorites), [favorites]);
  const collection = collections.find(c => c.id === activeCollectionId);
  const entries = useMemo(() => buildLibraryEntries(events, activeCollectionId, assets, assetUrls),
    [events, activeCollectionId, assets, assetUrls]);
  const sorted = useMemo(() => [...entries].sort((a,b) => sort === "title" ? a.title.localeCompare(b.title, "zh-CN")
    : sort === "date" ? b.date.localeCompare(a.date) : b.created.localeCompare(a.created)), [entries, sort]);
  const query = search.trim().toLowerCase();
  const searching = !!query;
  const searchText = useMemo(() => searching ? new Map(entries.map(entry => [entry,
    [entry.title, entry.event?.description, entry.category, entry.date, entry.label, ...entry.tags].join(" ").toLowerCase(),
  ])) : null, [entries, searching]);
  const onlyKeys = favoriteOnly ? favoriteKeys : null;
  const unusedIndex = unusedOnly ? index : null;
  const filtered = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    return sorted.filter(entry => {
      if (kind === "event" ? !entry.event : kind !== "all" && entry.kind !== kind) return false;
      if (category !== "all" && entry.category !== category) return false;
      if (onlyKeys && !onlyKeys.has(entry.key)) return false;
      if (unusedOnly && (!entry.asset || !unusedIndex || unusedIndex.has(entry.asset.id))) return false;
      if (!searchText) return true;
      const haystack = searchText.get(entry)!;
      return words.every(word => haystack.includes(word));
    });
  }, [sorted, kind, category, query, searchText, onlyKeys, unusedOnly, unusedIndex]);

  const media = useMemo(() => {
    const visible = filtered.filter(entry => entry.asset && (entry.image || entry.video));
    if (preview && !visible.some(entry => entry.key === preview)) {
      const original = entries.find(entry => entry.key === preview);
      if (original) visible.unshift(original);
    }
    return visible;
  }, [filtered, preview, entries]);
  const selectedEntry = selectedKey ? entries.find(entry => entry.key === selectedKey) : undefined;
  const selected = selectedEntry?.asset;
  const record = selectedEntry?.event;
  const chosen = useMemo(() => picked.size ? filtered.filter(entry => picked.has(entry.key)).map(entry => entry.key) : [],
    [filtered, picked]);
  const selectedFiles = useMemo(() => picked.size ? filtered.flatMap(entry =>
    entry.asset && picked.has(entry.key) ? [entry.asset.id] : []) : [], [filtered,picked]);

  useEffect(() => {
    setPreview("");
    setSelectedKey(requested ? "asset:" + requested : "");
    setPicked(new Set());
    setBatch(false);
  }, [requested, activeCollectionId]);

  useEffect(() => {
    setName(selected?.name ?? "");
    setEditCategory(selected?.category ?? "未分类");
    setTagsInput(selected?.tags?.join(", ") ?? "");
  }, [selected]);

  useEffect(() => {
    onSelectionChange?.(chosen.length);
  }, [chosen.length, onSelectionChange]);

  function changeFilter() {
    if (pending || !confirmClearLibrarySelection(chosen.length, "更改筛选")) return false;
    resetSelection();
    return true;
  }

  const resetSelection = useCallback(() => {
    setPicked(new Set());
    setSelectedKey("");
    setNotice("");
  }, []);

  const activate = useCallback((entry: LibraryEntry) => {
    if (!batch) {
      setSelectedKey(entry.key);
      return;
    }
    setPicked(previous => {
      const next = new Set(previous);
      if (next.has(entry.key)) next.delete(entry.key);
      else next.add(entry.key);
      return next;
    });
  }, [batch]);

  const favorite = useCallback(async (keys: string[], enabled: boolean) => {
    if (pending || !keys.length) return;
    setPending(true);
    setError("");
    try {
      await setFavorites(keys, enabled);
      if (batch) { setBatch(false); resetSelection(); }
      setNotice(enabled ? "已收藏到本机" : "已取消收藏");
    } catch {
      setError("收藏保存失败，请重试。");
    } finally {
      setPending(false);
    }
  }, [batch, pending, setFavorites, resetSelection]);

  async function locate(event: TimelineEvent) {
    if (event.collectionId && event.collectionId !== activeCollectionId) await setActiveCollection(event.collectionId);
    openTimelineRecord(event.id,navigate);
  }

  const relatedFiles = useMemo(() => {
    if (!record) return [];
    const ids = new Set(assetRefs.filter(ref => ref.eventId === record.id).map(ref => ref.assetId));
    return assets.filter(asset => asset.id === record.coverAssetId || ids.has(asset.id));
  }, [record, assetRefs, assets]);
  const relatedEvents = useMemo(() => {
    if (!record) return [];
    const ids = new Set<string>();
    for (const relation of contentRelations) {
      if (relation.targetType !== "event") continue;
      if (relation.sourceEventId === record.id) ids.add(relation.targetId);
      if (relation.targetId === record.id) ids.add(relation.sourceEventId);
    }
    return events.filter(event => ids.has(event.id));
  }, [record, contentRelations, events]);
  // Keep the complete usage index for deletion checks. Mask protected owners only in the panel.
  const blocked = useMemo(() => new Set(allEvents.filter(hiddenEvent).map(e=>e.id)), [allEvents]);
  const privateNodes = useMemo(() => new Set(assetRefs.filter(r=>r.targetType==="contentNode" && blocked.has(r.eventId))
    .map(r=>r.targetId)), [assetRefs, blocked]);
  const visibleUsage = useCallback((id:string) => {
    const raw=index?.get(id) ?? [];
    return raw.filter(r=>!(r.kind==="event" && r.objectId && blocked.has(r.objectId)) &&
      !(r.kind==="contentNode" && privateNodes.has(r.objectId)));
  }, [index, blocked, privateNodes]);
  const { sourceCount, coverIds, selectedSettingRefs, selectedEvents, availableEvents } = useMemo(() => {
    if (!selected) return {sourceCount:0, coverIds:new Set<string>(), selectedSettingRefs:[], selectedEvents:[], availableEvents:[]};
    const sources = visibleUsage(selected.id);
    const named = new Map(events.map(event => [event.id, event]));
    const direct = sources.filter(ref => ref.kind === "event" && ref.objectId && named.has(ref.objectId));
    const attached = new Set(direct.filter(ref => ref.attached).map(ref => ref.objectId));
    return {
      sourceCount: sources.length,
      coverIds: new Set(direct.filter(ref => ref.cover).map(ref => ref.objectId)),
      selectedSettingRefs: sources.filter(ref => ref.kind !== "event" || !ref.objectId || !named.has(ref.objectId)),
      selectedEvents: direct.map(ref => named.get(ref.objectId!)!),
      availableEvents: events.filter(event => !attached.has(event.id)),
    };
  }, [events, selected, visibleUsage]);
  const hasReferences = !!selected && !!index?.get(selected.id)?.length;
  const deletionReason = warning || (hasReferences ? "仍有引用，无法删除" :
    !localRemovalAllowed() ? "无法核对其他设备的引用，暂不允许永久删除" : "");
  async function confirmRemoval(asset: AssetRecord) {
    if (deletionReason || !window.confirm(`永久删除“${asset.name}”及原始文件？此操作无法撤销。`)) return;
    try {
      if (!await deleteAsset(asset.id)) setError("素材引用或同步状态已变化，未删除。请刷新后核对。");
    } catch {
      setError("删除未完成，请刷新后核对素材及引用状态。");
    }
  }
  const availableCategories = useMemo(() => [...new Set([...categories, ...entries.map(entry => entry.category).filter(Boolean)])], [entries]);
  const usageLabel = useCallback((assetId: string) => {
    if (!index) return warning;
    const uses = visibleUsage(assetId);
    if (uses.length !== index.get(assetId)?.length && index.has(assetId)) return "含受保护的引用";
    const eventCount = uses.filter(ref => ref.kind === "event").length;
    const settingCount = uses.length - eventCount;
    if (eventCount && settingCount) return `被 ${eventCount} 个事件、${settingCount} 处其他引用`;
    if (eventCount) return `被 ${eventCount} 个事件使用`;
    if (settingCount) return `被 ${settingCount} 处引用`;
    return "未使用";
  }, [index, warning, visibleUsage]);

  async function upload(files: File[]) {
    setError("");
    setNotice("");
    const valid = files.filter((file) => file.size <= 25 * 1024 * 1024);
    if (valid.length !== files.length) setError("已跳过超过 25 MB 的文件。");
    if (!valid.length || pending || !confirmClearLibrarySelection(chosen.length, "转到导入整理")) return;
    if (batch) {
      resetSelection();
      setBatch(false);
      // importAssets sets the shared busy flag synchronously, before React runs effects.
      onSelectionChange?.(0);
    }
    try {
      await importAssets(valid);
      setNotice("已导入 " + valid.length + " 份素材");
    } catch {
      setError("导入失败，请检查存储空间。");
    }
  }

  return (
    <div className="home-surface library-page">
      {organizing && <BatchOrganize ids={organizing} close={()=>setOrganizing(undefined)} done={message=>{
        setOrganizing(undefined);
        resetSelection();
        setBatch(false);
        setNotice(message);
        setError("");
        void useAppStore.getState().refreshMarket().catch(()=>setError("整理已保存，请刷新资料库。"));
      }}/>}
      <main className="scrollbar-thin min-w-0 flex-1 overflow-auto">
        <div className="library-content">
          <div className="library-controls contents">
          <div className="library-heading">
            <div className="min-w-0">
              <p className="truncate text-sm text-muted-foreground">全部素材 · {collection?.name} 的记录</p>
              <h2 className="mt-1 text-2xl font-semibold sm:text-3xl">我的收藏空间</h2>
            </div>
            <div className="flex gap-2">
              <Button data-library-multi variant="secondary" aria-pressed={batch} disabled={pending} onClick={() => { resetSelection(); setBatch(!batch); }}>
                <ListChecks size={18}/>{batch ? "取消多选" : "多选"}
              </Button>
              <Button disabled={pending} onClick={() => uploadRef.current?.click()}><Upload size={17}/>上传素材</Button>
              <input ref={uploadRef} data-asset-upload type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" multiple hidden
                onChange={e => { void upload(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
            </div>
          </div>
          <div className="library-search">
            <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 text-muted-foreground" size={18}/>
              <input type="search" aria-label="搜索素材和记录" value={search} onChange={e => {if (changeFilter()) setSearch(e.target.value);}}
                placeholder="搜索名称、日期、标签或正文" className="h-11 w-full rounded-xl border bg-card pl-10 pr-2 text-sm"/>
            </label>
            <button className="library-filter" aria-pressed={favoriteOnly} onClick={() => {if (changeFilter()) setFavoriteOnly(!favoriteOnly);}}>
              <Star size={17} fill={favoriteOnly ? "currentColor" : "none"}/>收藏
            </button>
          </div>
          <div className="library-tabs" role="group" aria-label="内容类型">
            {(Object.keys(libraryTabs) as LibraryTab[]).map(value =>
              <button key={value} aria-pressed={kind === value} data-kind-filter={value} onClick={() => {
                if (kind === value || !changeFilter()) return;
                setKind(value);
                if (value === "diary" || value === "event") setUnusedOnly(false);
              }}>{libraryTabs[value]}</button>)}
          </div>
          <div className="library-filters">
            <select aria-label="按素材分类筛选" value={category} onChange={e => {if (changeFilter()) setCategory(e.target.value);}}>
              <option value="all">全部分类</option>{availableCategories.map(item => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="排序" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="recent">最近加入</option><option value="date">记录或导入日期</option><option value="title">按名称</option>
            </select>
            {kind !== "diary" && kind !== "event" && <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input data-unused-filter className="h-4 w-4" type="checkbox" checked={unusedOnly} onChange={e => {if (changeFilter()) setUnusedOnly(e.target.checked);}}/>仅未使用素材
            </label>}
            <span className="ml-auto text-muted-foreground">{filtered.length} 项</span>
            {!!media.length && !batch && <Button variant="secondary" onClick={() => setPreview(media[0].key)}><ImageIcon size={16}/>浏览影像</Button>}
          </div>
          </div>
          <div className="library-results contents">
          {kind === "diary" && <p className="mb-3 text-sm text-muted-foreground">日记展示记录日历中的普通记录。</p>}
          {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="mb-3 text-sm text-primary">{notice}</p>}
          {warning && <p role="status" className="mb-3 text-sm text-muted-foreground">{warning}</p>}
          {filtered.length ? <div className="library-grid">
            {filtered.map(entry => <LibraryTile key={entry.key} entry={entry} batch={batch} pending={pending}
              checked={batch ? picked.has(entry.key) : selectedKey === entry.key} starred={favoriteKeys.has(entry.key)}
              activate={activate} favorite={favorite} usageLabel={usageLabel}/>)}
          </div> : <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed bg-card p-6 text-center">
            <div><ImageIcon className="mx-auto mb-3 text-muted-foreground"/><h3 className="mb-3 font-semibold">{favoriteOnly ? "没有匹配的收藏" : "没有符合条件的内容"}</h3>
              <Button variant="secondary" onClick={() => {if (!changeFilter()) return; setCategory("all"); setKind("all"); setSearch(""); setUnusedOnly(false); setFavoriteOnly(false);}}>清除筛选</Button>
            </div>
          </div>}
          </div>
          {batch && <div className="library-batch" role="group" aria-label="批量操作">
            <span className="text-sm">已选 {chosen.length}</span>
            <Button variant="ghost" className="min-h-11 px-1 sm:px-3" disabled={!filtered.length || pending} onClick={() => setPicked(new Set(chosen.length === filtered.length ? [] : filtered.map(e => e.key)))}>
              {chosen.length && chosen.length === filtered.length ? "取消全选" : "全选"}
            </Button>
            {!!selectedFiles.length && <Button variant="secondary" className="min-h-11 px-2" data-open-batch-organize
              disabled={pending} onClick={()=>setOrganizing(selectedFiles)}>
              {selectedFiles.length===chosen.length ? "整理" : "整理 "+selectedFiles.length+" 份素材"}
            </Button>}
            <Button className="ml-auto min-h-11 px-2 sm:px-3" disabled={pending || !chosen.length} onClick={() => void favorite(chosen,!favoriteOnly)}>
              {favoriteOnly ? "取消收藏" : "批量收藏"}
            </Button>
            <LibraryBatchDelete keys={chosen} disabled={pending} finish={message=>{
              resetSelection(); setBatch(false); setError(""); setNotice(message);
            }}/>
          </div>}
        </div>
      </main>
      {preview && <MediaViewer entries={media} initial={preview} close={() => setPreview("")}/>}
      {selectedEntry && <LibraryDetail title={selectedEntry.title} close={() => setSelectedKey("")}>
        <div className="px-4 pt-3"><ContentRelations target={selectedEntry.key}/></div>
        {error && <p role="alert" className="px-4 pt-3 text-sm text-destructive">{error}</p>}
        {record && <div className="space-y-4 p-4 text-sm">
          {selectedEntry.image && <img className="max-h-72 w-full rounded-xl object-contain" src={selectedEntry.image} alt={record.title}/>}
          {selectedEntry.video && <video controls playsInline className="max-h-72 w-full" src={selectedEntry.video}/>}
          <p className="text-muted-foreground">{selectedEntry.label} · {record.date} · {record.category}</p>
          <p className="whitespace-pre-wrap break-words">{record.description}</p>
          <p className="break-words text-primary">{record.tags?.map(tag => "#" + tag).join(" ")}</p>
          <DeleteRecordButton record={record} className="mr-2" onDeleted={() => setSelectedKey("")}/>
          <Button onClick={() => void locate(record)}>{eventPolicy(record,today).daily?"在时间线定位":"查看事件详情"}</Button>
          {record.studioId && <Button className="ml-2" variant="secondary" onClick={() => navigate("/studio?board=" + encodeURIComponent(record.studioId!))}>关联作品</Button>}
          <h3 className="font-semibold">关联素材 · {relatedFiles.length}</h3>
          {relatedFiles.map(file => <button key={file.id} className="flex min-h-11 w-full items-center gap-2 rounded-xl border p-2" onClick={() => setSelectedKey("asset:" + file.id)}>
            <AssetIcon kind={file.kind}/><span className="truncate">{file.name}</span></button>)}
          <h3 className="font-semibold">关联事件 · {relatedEvents.length}</h3>
          {relatedEvents.map(event => <button key={event.id} className="block min-h-11 w-full truncate text-left text-primary" onClick={() => void locate(event)}>{event.date} · {event.title}</button>)}
        </div>}
        {selected && <>
          <div className="space-y-4 p-4">
            <div className="grid aspect-video grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-lg border bg-muted">{selected.kind === "image" ? <button className="h-full w-full min-h-0" aria-label="查看完整照片" onClick={() => {setSelectedKey("");setPreview("asset:" + selected.id);}}>
              <img src={assetUrls[selected.id]} alt={selected.name} className="h-full w-full object-contain"/>
            </button> : selected.kind === "video" ? <video src={assetUrls[selected.id]} playsInline controls className="h-full w-full object-contain" /> : <AssetIcon kind={selected.kind} className="h-12 w-12 text-muted-foreground" />}</div>
            <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg border bg-background p-2.5"><span className="block text-xs text-muted-foreground">类型</span><strong className="mt-0.5 block font-medium">{kindLabels[selected.kind]}</strong></div><div className="rounded-lg border bg-background p-2.5"><span className="block text-xs text-muted-foreground">大小</span><strong className="mt-0.5 block font-medium">{formatBytes(selected.size)}</strong></div></div>
            <label className="grid gap-1.5 text-xs font-medium">素材名称<input data-asset-name value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim()) void updateAssetMetadata(selected.id, { name: name.trim(), category: editCategory, tags: parseTags(tagsInput) }); }} className="h-9 rounded-lg border bg-background px-2.5 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
            <div className="grid grid-cols-2 gap-2"><label className="grid gap-1.5 text-xs font-medium">分类<select data-asset-category value={editCategory} onChange={(e) => { setEditCategory(e.target.value); void updateAssetMetadata(selected.id, { name: name.trim() || selected.name, category: e.target.value, tags: parseTags(tagsInput) }); }} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none">{availableCategories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="grid gap-1.5 text-xs font-medium">标签<input data-asset-tags value={tagsInput} onChange={(e) => { const value = e.target.value; setTagsInput(value); void updateAssetMetadata(selected.id, { name: name.trim() || selected.name, category: editCategory, tags: parseTags(value) }); }} placeholder="逗号分隔" className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none" /></label></div>
            <div className="grid grid-cols-2 gap-2"><Button size="sm" variant="secondary" onClick={() => replaceRef.current?.click()}><RefreshCw className="h-3.5 w-3.5" />替换文件</Button><Button size="sm" variant="secondary" onClick={() => void downloadAsset(selected.id)}><Download className="h-3.5 w-3.5" />下载</Button></div>
            <input ref={replaceRef} type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) { if (file.size > 25 * 1024 * 1024) setError("单个文件不能超过 25 MB。"); else void replaceAsset(selected.id, file).catch(() => setError("替换文件失败")); } }} />
            <p data-asset-usage-count className="text-xs text-muted-foreground">{warning || `全库共 ${sourceCount} 处引用`}</p>
            {index && <section><div className="mb-2 flex items-center justify-between text-xs font-medium"><span>被哪些事件引用</span><span className="font-normal text-muted-foreground">{selectedEvents.length} 个</span></div>{selectedEvents.length ? <div className="space-y-1.5">{selectedEvents.map((event) => event && <div key={event.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><button onClick={() => { void locate(event); }} className="min-w-0 flex-1 text-left"><strong className="block truncate text-xs font-medium">{event.title}</strong><span className="text-xs text-muted-foreground">{event.date}{coverIds.has(event.id) ? " · 封面" : " · 附件"}</span></button><button data-unlink-event={event.id} title="解除关联" onClick={() => void removePhoto(event.id, selected.id)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Unlink className="h-3.5 w-3.5" /></button></div>)}</div> : <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">未直接关联事件，可从下方添加到事件。</p>}</section>}
            {selectedSettingRefs.length > 0 && <section data-asset-setting-refs><div className="mb-2 flex items-center justify-between text-xs font-medium"><span>其他引用位置</span><span className="font-normal text-muted-foreground">{selectedSettingRefs.length} 处</span></div><div className="space-y-1.5">{selectedSettingRefs.map((ref) => <div key={`${ref.key}:${ref.kind}:${ref.label}`} className="rounded-lg border bg-background px-2.5 py-2 text-xs">{ref.label}</div>)}</div><p className="mt-2 text-xs text-muted-foreground">请在对应来源移除引用。解除关联会保留资料库原件。</p></section>}
            {availableEvents.length > 0 && <section><div className="mb-2 text-xs font-medium">关联到其他事件</div><div className="space-y-1.5">{availableEvents.map((event) => <div key={event.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium">{event.title}</strong><span className="text-xs text-muted-foreground">{event.date}</span></span><Button data-attach-event={event.id} size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => void attachAsset(event.id, selected.id)}><Link2 className="h-3 w-3" />关联</Button></div>)}</div></section>}
            {selected.kind === "image" && hasReferences && <ReviewPhotoButton key={selected.id} assetId={selected.id} onDeleted={() => { setSelectedKey(""); setNotice("照片和选定的记录已删除"); }}/> }
            <Button data-delete-asset size="sm" variant="destructive" className="w-full" disabled={!!deletionReason} title={deletionReason || "删除未使用素材"} onClick={() => void confirmRemoval(selected)}><Trash2 className="h-3.5 w-3.5" />{hasReferences && selected.kind === "image" ? "仍有引用，不能直接删除" : deletionReason || "删除素材"}</Button>
            <p className="text-xs text-muted-foreground">更新时间：{formatShortDate(selected.updatedAt ?? selected.createdAt)}</p>
          </div>
        </>}
      </LibraryDetail>}
    </div>
  );
}
