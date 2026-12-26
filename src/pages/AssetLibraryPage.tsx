import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { liveQuery } from "dexie";
import { Download, FileText, Film, Image as ImageIcon, Link2, Paperclip, RefreshCw, Search, Trash2, Unlink, Upload } from "lucide-react";
import { db } from "../db";
import { useAppStore } from "../store";
import type { AssetRecord } from "../types";
import { findSettingsAssetUsage, type AssetUsage } from "../lib/assetUsage";
import { formatBytes, formatShortDate } from "../lib/utils";
import { Button } from "../components/ui/button";

const kindLabels: Record<AssetRecord["kind"], string> = { image: "图片", video: "视频", document: "文档", attachment: "附件" };
const categories = ["未分类", "人物", "风景", "旅行", "学习", "项目", "文档", "其他"];

function parseTags(value: string) {
  return [...new Set(value.split(/[,，、#\s]+/).map((tag) => tag.trim()).filter(Boolean))].slice(0, 12);
}

function useSettingsAssetUsage() {
  const [usage, setUsage] = useState<Map<string, AssetUsage[]>>(() => new Map());
  useEffect(() => {
    const sub = liveQuery(() => db.settings.toArray()).subscribe((rows) => setUsage(findSettingsAssetUsage(rows)));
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

export function AssetLibraryPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { assets, assetRefs, assetUrls, events, importAssets, updateAssetMetadata, deleteAsset, attachAsset, removePhoto, replaceAsset, downloadAsset, selectEvent } = useAppStore();
  const uploadRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"all" | AssetRecord["kind"]>("all");
  const [category, setCategory] = useState("all");
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("asset") ?? assets[0]?.id ?? null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(Boolean(searchParams.get("asset")));
  const [name, setName] = useState("");
  const [editCategory, setEditCategory] = useState("未分类");
  const [tagsInput, setTagsInput] = useState("");
  const [error, setError] = useState("");
  const settingUsage = useSettingsAssetUsage();

  const selected = assets.find((asset) => asset.id === selectedId) ?? null;
  useEffect(() => {
    const requested = searchParams.get("asset");
    if (requested && assets.some((asset) => asset.id === requested)) { setSelectedId(requested); setMobileDetailOpen(true); }
  }, [searchParams, assets]);
  useEffect(() => {
    if (!selected && assets.length) setSelectedId(assets[0].id);
    setName(selected?.name ?? "");
    setEditCategory(selected?.category ?? "未分类");
    setTagsInput(selected?.tags?.join(", ") ?? "");
    setError("");
  }, [selectedId, selected, assets]);

  const referenceCount = (assetId: string) => new Set(assetRefs.filter((ref) => ref.assetId === assetId && ref.eventId).map((ref) => ref.eventId)).size;
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assets.filter((asset) => {
      if (kind !== "all" && asset.kind !== kind) return false;
      if (category !== "all" && asset.category !== category) return false;
      if (unusedOnly && (assetRefs.some((ref) => ref.assetId === asset.id) || settingUsage.has(asset.id))) return false;
      if (!query) return true;
      return [asset.name, asset.category, ...(asset.tags ?? [])].some((value) => value?.toLowerCase().includes(query));
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [assets, assetRefs, search, kind, category, unusedOnly]);

  const selectedRefs = selected ? assetRefs.filter((ref) => ref.assetId === selected.id) : [];
  const selectedSettingRefs = selected ? settingUsage.get(selected.id) ?? [] : [];
  const selectedInUse = selectedRefs.length > 0 || selectedSettingRefs.length > 0;
  const selectedEvents = [...new Set(selectedRefs.map((ref) => ref.eventId).filter(Boolean))].map((eventId) => events.find((event) => event.id === eventId)).filter(Boolean);
  const availableEvents = events.filter((event) => !selectedRefs.some((ref) => ref.eventId === event.id));
  const availableCategories = [...new Set([...categories, ...assets.map((asset) => asset.category).filter(Boolean)])];
  function usageLabel(assetId: string) {
    const eventCount = referenceCount(assetId);
    const settingCount = settingUsage.get(assetId)?.length ?? 0;
    if (eventCount && settingCount) return `被 ${eventCount} 个事件、${settingCount} 处创作引用`;
    if (eventCount) return `被 ${eventCount} 个事件使用`;
    if (settingCount) return `被 ${settingCount} 处创作引用`;
    return "未使用";
  }

  async function upload(files: File[]) {
    const valid = files.filter((file) => file.size <= 25 * 1024 * 1024);
    if (valid.length !== files.length) setError("已跳过超过 25 MB 的文件。");
    if (valid.length) await importAssets(valid);
  }

  return (
    <div className="flex h-full min-h-0">
      <main className="scrollbar-thin min-w-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1080px] px-4 py-5 lg:px-8">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div><h2 className="text-lg font-semibold">我的素材</h2><p className="mt-1 text-sm text-muted-foreground">图片、视频、文档和附件只需保存一份，可被多个事件重复使用。</p></div>
            <Button onClick={() => uploadRef.current?.click()}><Upload className="h-4 w-4" />上传素材</Button>
            <input ref={uploadRef} data-asset-upload type="file" accept="image/*,video/*,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.zip" multiple className="hidden" onChange={(e) => { void upload(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </div>
          {error && <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 basis-full lg:min-w-48 lg:flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input type="search" aria-label="搜索素材" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索名称、分类或标签" className="h-9 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring" /></label>
            <div className="flex w-full max-w-full overflow-x-auto rounded-xl bg-secondary p-1 sm:w-auto">{(["all", "image", "video", "document", "attachment"] as const).map((value) => <button key={value} aria-pressed={kind === value} data-kind-filter={value} onClick={() => setKind(value)} className={`h-9 shrink-0 rounded-lg px-2 text-xs sm:px-2.5 font-medium ${kind === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:bg-secondary"}`}>{value === "all" ? "全部" : kindLabels[value]}</button>)}</div>
            <select aria-label="按素材分类筛选" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 min-w-0 max-w-[55%] flex-1 rounded-lg border bg-card px-2.5 text-xs outline-none sm:flex-none"><option value="all">全部分类</option>{availableCategories.map((item) => <option key={item}>{item}</option>)}</select>
            <label className="flex h-10 cursor-pointer items-center gap-2 px-2 text-xs"><input data-unused-filter className="h-4 w-4" type="checkbox" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} />仅未使用</label>
          </div>
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span>显示 {filtered.length} / {assets.length} 个素材</span><span>{assetRefs.length} 条事件引用 · {settingUsage.size} 个素材被创作引用</span></div>
      {filtered.length > 0 ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{filtered.map((asset) => { const usage = usageLabel(asset.id); const active = selectedId === asset.id; return <button key={asset.id} data-asset-id={asset.id} onClick={() => { setSelectedId(asset.id); setMobileDetailOpen(true); }} className={`overflow-hidden rounded-xl border bg-card text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel ${active ? "border-primary ring-2 ring-primary/15" : ""}`}><div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-muted">{asset.kind === "image" ? <img src={assetUrls[asset.id]} alt={asset.name} className="h-full w-full object-cover" /> : asset.kind === "video" ? <video src={assetUrls[asset.id]} muted preload="metadata" className="h-full w-full object-cover" /> : <AssetIcon kind={asset.kind} className="h-9 w-9 text-muted-foreground" />}<span className="absolute left-2 top-2 rounded bg-slate-900/70 px-1.5 py-0.5 text-xs text-white">{kindLabels[asset.kind]}</span></div><div className="p-2.5"><strong className="block truncate text-xs font-semibold">{asset.name}</strong><div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground"><span>{formatBytes(asset.size)}</span><span>{usage}</span></div>{asset.tags?.length > 0 && <div className="mt-2 flex gap-1 overflow-hidden">{asset.tags.slice(0, 3).map((tag) => <span key={tag} className="rounded bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">#{tag}</span>)}</div>}</div></button>; })}</div> : <div className="grid min-h-64 place-items-center rounded-2xl bg-card px-4 text-center"><div><AssetIcon kind="image" className="mx-auto mb-3 h-9 w-9 text-muted-foreground" /><h3 className="text-sm font-semibold">没有符合条件的素材</h3><p className="mt-1 text-xs text-muted-foreground">调整搜索筛选，或上传新的资料。</p></div></div>}
        </div>
      </main>
      {mobileDetailOpen && <div className="fixed inset-0 z-30 bg-slate-950/35 xl:hidden" onClick={() => setMobileDetailOpen(false)} />}
      <aside data-asset-detail className={`${mobileDetailOpen ? "fixed inset-x-0 bottom-0 z-40 flex max-h-[86vh] rounded-t-2xl border-t shadow-2xl" : "hidden xl:flex"} w-full shrink-0 flex-col border-l bg-card xl:static xl:inset-auto xl:z-auto xl:max-h-none xl:w-[330px] xl:rounded-none xl:border-t-0 xl:shadow-none`}>
        {selected ? <>
          <div className="flex items-start justify-between gap-2 border-b px-4 py-3"><div className="min-w-0"><span className="text-xs font-medium text-muted-foreground">素材详情</span><h2 className="mt-0.5 truncate text-base font-semibold">{selected.name}</h2></div><button data-close-asset-detail onClick={() => setMobileDetailOpen(false)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary xl:hidden">×</button></div>
          <div className="scrollbar-thin flex-1 space-y-4 overflow-auto p-4">
            <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border bg-muted">{selected.kind === "image" ? <img src={assetUrls[selected.id]} alt="" className="h-full w-full object-contain" /> : selected.kind === "video" ? <video src={assetUrls[selected.id]} controls className="h-full w-full object-contain" /> : <AssetIcon kind={selected.kind} className="h-12 w-12 text-muted-foreground" />}</div>
            <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg border bg-background p-2.5"><span className="block text-xs text-muted-foreground">类型</span><strong className="mt-0.5 block font-medium">{kindLabels[selected.kind]}</strong></div><div className="rounded-lg border bg-background p-2.5"><span className="block text-xs text-muted-foreground">大小</span><strong className="mt-0.5 block font-medium">{formatBytes(selected.size)}</strong></div></div>
            <label className="grid gap-1.5 text-xs font-medium">素材名称<input data-asset-name value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim()) void updateAssetMetadata(selected.id, { name: name.trim(), category: editCategory, tags: parseTags(tagsInput) }); }} className="h-9 rounded-lg border bg-background px-2.5 text-xs font-normal outline-none focus:ring-2 focus:ring-ring" /></label>
            <div className="grid grid-cols-2 gap-2"><label className="grid gap-1.5 text-xs font-medium">分类<select data-asset-category value={editCategory} onChange={(e) => { setEditCategory(e.target.value); void updateAssetMetadata(selected.id, { name: name.trim() || selected.name, category: e.target.value, tags: parseTags(tagsInput) }); }} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none">{availableCategories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="grid gap-1.5 text-xs font-medium">标签<input data-asset-tags value={tagsInput} onChange={(e) => { const value = e.target.value; setTagsInput(value); void updateAssetMetadata(selected.id, { name: name.trim() || selected.name, category: editCategory, tags: parseTags(value) }); }} placeholder="逗号分隔" className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none" /></label></div>
            <div className="grid grid-cols-2 gap-2"><Button size="sm" variant="secondary" onClick={() => replaceRef.current?.click()}><RefreshCw className="h-3.5 w-3.5" />替换文件</Button><Button size="sm" variant="secondary" onClick={() => void downloadAsset(selected.id)}><Download className="h-3.5 w-3.5" />下载</Button></div>
            <input ref={replaceRef} type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) { if (file.size > 25 * 1024 * 1024) setError("单个文件不能超过 25 MB。"); else void replaceAsset(selected.id, file); } }} />
            <section><div className="mb-2 flex items-center justify-between text-xs font-medium"><span>被哪些事件引用</span><span className="font-normal text-muted-foreground">{selectedEvents.length} 个</span></div>{selectedEvents.length ? <div className="space-y-1.5">{selectedEvents.map((event) => event && <div key={event.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><button onClick={() => { selectEvent(event.id); navigate("/timeline"); }} className="min-w-0 flex-1 text-left"><strong className="block truncate text-xs font-medium">{event.title}</strong><span className="text-xs text-muted-foreground">{event.date}</span></button><button data-unlink-event={event.id} title="解除关联" onClick={() => void removePhoto(event.id, selected.id)} className="rounded p-1 text-destructive hover:bg-destructive/10"><Unlink className="h-3.5 w-3.5" /></button></div>)}</div> : <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">未关联任何事件，可从下方添加到事件。</p>}</section>
            {selectedSettingRefs.length > 0 && <section data-asset-setting-refs><div className="mb-2 flex items-center justify-between text-xs font-medium"><span>还被哪些创作引用</span><span className="font-normal text-muted-foreground">{selectedSettingRefs.length} 处</span></div><div className="space-y-1.5">{selectedSettingRefs.map((ref) => <div key={`${ref.key}:${ref.kind}:${ref.label}`} className="rounded-lg border bg-background px-2.5 py-2 text-xs">{ref.label}</div>)}</div><p className="mt-2 text-xs text-muted-foreground">请先在对应画布或时间轴设计中移除引用，再删除素材。</p></section>}
            {availableEvents.length > 0 && <section><div className="mb-2 text-xs font-medium">关联到其他事件</div><div className="space-y-1.5">{availableEvents.map((event) => <div key={event.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium">{event.title}</strong><span className="text-xs text-muted-foreground">{event.date}</span></span><Button data-attach-event={event.id} size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => void attachAsset(event.id, selected.id)}><Link2 className="h-3 w-3" />关联</Button></div>)}</div></section>}
            <Button data-delete-asset size="sm" variant="destructive" className="w-full" disabled={selectedInUse} title={selectedInUse ? "仍有事件或创作引用，先解除或移除引用后才能删除" : "删除未使用素材"} onClick={() => { if (window.confirm(`永久删除“${selected.name}”？`)) void deleteAsset(selected.id); }}><Trash2 className="h-3.5 w-3.5" />{selectedInUse ? "仍有引用，无法删除" : "删除素材"}</Button>
            <p className="text-xs text-muted-foreground">更新时间：{formatShortDate(selected.updatedAt ?? selected.createdAt)}</p>
          </div>
        </> : <div className="grid flex-1 place-items-center p-6 text-center text-sm text-muted-foreground">选择一个素材查看详情</div>}
      </aside>
    </div>
  );
}
