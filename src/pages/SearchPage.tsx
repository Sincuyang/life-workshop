import { openTimelineRecord } from "../lib/openTimelineRecord";
import { useBrowseEntry } from "../lib/useBrowseEntry";
import { hiddenEvent } from "../lib/eventPolicy";
import { ContentRelations } from "../components/ContentRelations";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Clock3, FileText, Folder, Image as ImageIcon, LayoutDashboard, Milestone, Search, Star, X } from "lucide-react";
import { useAppStore } from "../store";
import type { GlobalEntityType } from "../types";
import { formatBytes, formatShortDate } from "../lib/utils";
import { Button } from "../components/ui/button";

interface SearchItem {
  key: string;
  type: GlobalEntityType;
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  tags: string[];
  updatedAt: string;
  assetKind?: string;
}

const typeLabels: Record<GlobalEntityType, string> = { event: "事件", asset: "素材", collection: "栏目", workspace: "工作空间" };
const collectionTypes: Record<string, string> = { timeline: "时间线", life: "人生记录", study: "学习档案", project: "项目档案", travel: "旅行记录" };

function ItemIcon({ type, assetKind }: { type: GlobalEntityType; assetKind?: string }) {
  const className = "h-4 w-4";
  if (type === "event") return <Milestone className={className} />;
  if (type === "asset") return assetKind === "image" ? <ImageIcon className={className} /> : <FileText className={className} />;
  if (type === "collection") return <Folder className={className} />;
  return <LayoutDashboard className={className} />;
}

const ResultRow = memo(function ResultRow({ item, starred, openItem, toggleFavorite }: {
  item: SearchItem; starred: boolean; openItem: (item: SearchItem) => void;
  toggleFavorite: (type: GlobalEntityType, id: string) => void;
}) {
  return <div data-search-key={item.key} className="group flex items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-border-strong hover:bg-secondary/35"><button type="button" data-open-result onClick={() => void openItem(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground"><ItemIcon type={item.type} assetKind={item.assetKind} /></span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><strong className="truncate text-sm font-semibold">{item.title}</strong><span className="rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">{typeLabels[item.type]}</span></span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.subtitle}</span></span><span className="hidden shrink-0 text-right text-xs text-muted-foreground sm:block">{item.meta}<br />{formatShortDate(item.updatedAt)}</span></button><ContentRelations compact target={item.key}/><button type="button" data-favorite-key={item.key} title={starred ? "取消收藏" : "收藏"} onClick={() => void toggleFavorite(item.type, item.id)} className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-secondary ${starred ? "text-amber-500" : "text-muted-foreground opacity-50 group-hover:opacity-100"}`}><Star className={`h-4 w-4 ${starred ? "fill-current" : ""}`} /></button><Button size="sm" variant="ghost" onClick={() => void openItem(item)}>打开</Button></div>;
});

function buildSearchIndex(items: SearchItem[]) {
  return items.map(item => ({
    item,
    title: item.title.toLowerCase(),
    text: `${item.title} ${item.subtitle} ${item.meta} ${item.tags.join(" ")}`.toLowerCase(),
  })).sort((a,b) => b.item.updatedAt.localeCompare(a.item.updatedAt));
}

// Stable partition keeps prefix matches first and the original order for tied dates.
function searchIndex(rows: ReturnType<typeof buildSearchIndex>, query: string, type: GlobalEntityType | "all",
  activeTag: string, favorites: Set<string> | null) {
  const tokens = query.split(/\s+/).filter(Boolean);
  const matches: SearchItem[] = [], other: SearchItem[] = [];
  for (const { item, title, text } of rows) {
    if (type !== "all" && item.type !== type) continue;
    if (activeTag && !item.tags.includes(activeTag)) continue;
    if (favorites && !favorites.has(item.key)) continue;
    if (!tokens.every(token => text.includes(token))) continue;
    (title.startsWith(query) ? matches : other).push(item);
  }
  return matches.concat(other);
}

export function SearchPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const { events:allEvents, assets, collections, workspaces, recentVisits, favorites, recordVisit, toggleFavorite,
    setActiveCollection, setActiveWorkspace } = useAppStore(useShallow(s => ({
      events:s.events, assets:s.assets, collections:s.collections, workspaces:s.workspaces, recentVisits:s.recentVisits,
      favorites:s.favorites, recordVisit:s.recordVisit, toggleFavorite:s.toggleFavorite,
      setActiveCollection:s.setActiveCollection, setActiveWorkspace:s.setActiveWorkspace,
    })));
  const events = useMemo(()=>allEvents.filter(e=>!hiddenEvent(e)),[allEvents]);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const deferredQuery = useDeferredValue(query);
  const [type, setType] = useState<"all" | GlobalEntityType>("all");
  const [activeTag, setActiveTag] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);

  const { scrollRef, returning } = useBrowseEntry("search", { query, type, activeTag, favoriteOnly }, saved => {
    setQuery(saved.query);
    setType(saved.type);
    setActiveTag(saved.activeTag);
    setFavoriteOnly(saved.favoriteOnly);
  });
  function startResults() {
    if (window.matchMedia("(orientation: landscape) and (max-height: 500px) and (max-width: 1000px)").matches) {
      scrollRef.current?.scrollTo(0, 0);
    }
  }
  useEffect(() => {
    if (returning || !params.get("focus")) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [params, returning]);

  const items = useMemo<SearchItem[]>(() => {
    const workspacesById = new Map(workspaces.map(item => [item.id,item]));
    const collectionCounts = new Map<string,number>(), eventCounts = new Map<string,number>();
    for (const item of collections) collectionCounts.set(item.workspaceId, (collectionCounts.get(item.workspaceId) ?? 0) + 1);
    for (const event of events) if (event.collectionId) eventCounts.set(event.collectionId, (eventCounts.get(event.collectionId) ?? 0) + 1);
    const eventItems: SearchItem[] = events.map((event) => ({ key: `event:${event.id}`, type: "event", id: event.id, title: event.title, subtitle: event.description || "暂无描述", meta: `${event.date} · ${event.category}`, tags: event.tags ?? [], updatedAt: event.updatedAt }));
    const assetItems: SearchItem[] = assets.map((asset) => ({ key: `asset:${asset.id}`, type: "asset", assetKind: asset.kind, id: asset.id, title: asset.name, subtitle: `${asset.kind === "image" ? "图片" : asset.kind === "video" ? "视频" : asset.kind === "document" ? "文档" : "附件"} · ${formatBytes(asset.size)}`, meta: asset.category || "未分类", tags: asset.tags ?? [], updatedAt: asset.updatedAt ?? asset.createdAt }));
    const collectionItems: SearchItem[] = collections.map((collection) => {
      const workspace = workspacesById.get(collection.workspaceId);
      return { key: `collection:${collection.id}`, type: "collection", id: collection.id, title: collection.name, subtitle: `${workspace?.name ?? "工作空间"} · ${collectionTypes[collection.type] ?? collection.type}`, meta: `${eventCounts.get(collection.id) ?? 0} 个事件`, tags: [collectionTypes[collection.type] ?? collection.type], updatedAt: collection.updatedAt };
    });
    const workspaceItems: SearchItem[] = workspaces.map((workspace) => ({ key: `workspace:${workspace.id}`, type: "workspace", id: workspace.id, title: workspace.name, subtitle: workspace.description || "工作空间", meta: `${collectionCounts.get(workspace.id) ?? 0} 个栏目`, tags: [], updatedAt: workspace.updatedAt }));
    return [...eventItems, ...assetItems, ...collectionItems, ...workspaceItems];
  }, [events, assets, collections, workspaces]);

  const allTags = useMemo(() => [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b, "zh-CN")), [items]);
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const showingBrowse = !normalizedQuery && !activeTag && type === "all" && !favoriteOnly;
  const favoriteKeys = useMemo(() => new Set(favorites), [favorites]);
  const onlyKeys = favoriteOnly ? favoriteKeys : null;
  const index = useMemo(() => showingBrowse ? [] : buildSearchIndex(items), [items, showingBrowse]);
  const filtered = useMemo(() => searchIndex(index, normalizedQuery, type, activeTag, onlyKeys),
    [index, normalizedQuery, type, activeTag, onlyKeys]);

  const itemByKey = useMemo(() => new Map(items.map(item => [item.key, item])), [items]);
  const recentItems = recentVisits.map(visit => itemByKey.get(visit.key)).filter((item): item is SearchItem => Boolean(item));
  const favoriteItems = useMemo(() => showingBrowse ? items.filter(item => favoriteKeys.has(item.key)) : [],
    [items, favoriteKeys, showingBrowse]);

  const openItem = useCallback(async (item: SearchItem) => {
    await recordVisit(item.type, item.id);
    if (item.type === "event") {
      const event = events.find((candidate) => candidate.id === item.id);
      if (event?.collectionId) await setActiveCollection(event.collectionId);
      openTimelineRecord(item.id,navigate);
    } else if (item.type === "asset") navigate(`/library?asset=${encodeURIComponent(item.id)}`);
    else if (item.type === "collection") { await setActiveCollection(item.id); navigate("/timeline"); }
    else { await setActiveWorkspace(item.id); navigate("/"); }
  }, [events, navigate, recordVisit, setActiveCollection, setActiveWorkspace]);

  const renderRow = (item: SearchItem) => <ResultRow key={item.key} item={item} starred={favoriteKeys.has(item.key)}
    openItem={openItem} toggleFavorite={toggleFavorite}/>;



  return (
    <div ref={scrollRef} className="find-page scrollbar-thin h-full overflow-auto">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-7 lg:px-8">
        <div className="find-controls" onChangeCapture={startResults}
          onClickCapture={e => { if ((e.target as Element).closest("button:not([data-content-relations])")) startResults(); }}>
        <div className="mb-5"><div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">全局搜索</h2><ContentRelations/></div><p className="mt-1 text-sm text-muted-foreground">跨工作空间与栏目查找事件、素材和项目档案；⌘ / Ctrl + K 可随时唤起。</p></div>
        <div className="rounded-xl border bg-card p-3 shadow-sm"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索标题、描述、标签、分类或栏目…" className="h-11 w-full rounded-lg border bg-background pl-10 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring" />{query && <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"><X className="h-4 w-4" /></button>}</div>
          <div className="mt-3 flex flex-wrap items-center gap-2"><div className="flex max-w-full flex-wrap rounded-lg border bg-background p-0.5">{(["all", "event", "asset", "collection", "workspace"] as const).map((value) => <button key={value} data-search-type={value} onClick={() => setType(value)} className={`h-8 rounded-md px-3 text-xs font-medium ${type === value ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{value === "all" ? "全部" : typeLabels[value]}</button>)}</div><button data-favorite-filter onClick={() => setFavoriteOnly((value) => !value)} className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs ${favoriteOnly ? "border-amber-400 bg-amber-50 text-amber-700" : "bg-background text-muted-foreground"}`}><Star className={`h-3.5 w-3.5 ${favoriteOnly ? "fill-current" : ""}`} />仅收藏</button><span className="ml-auto text-xs text-muted-foreground">{normalizedQuery ? `找到 ${filtered.length} 项` : "支持标题、标签、分类与栏目"}</span></div>
          <div className="mt-2 flex flex-wrap gap-1.5">{allTags.slice(0, 14).map((tag) => <button key={tag} data-search-tag={tag} onClick={() => setActiveTag(activeTag === tag ? "" : tag)} className={`rounded-full border px-2 py-0.5 text-xs ${activeTag === tag ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-secondary"}`}>#{tag}</button>)}</div>
        </div>

        </div>
        {showingBrowse ? <div className="mt-6 grid gap-7 lg:grid-cols-2">
          <section><div className="mb-3 flex items-center gap-2"><Clock3 className="h-4 w-4 text-muted-foreground" /><h3 className="text-sm font-semibold">最近访问</h3></div>{recentItems.length ? <div className="space-y-2">{recentItems.slice(0, 7).map(renderRow)}</div> : <div className="rounded-xl border border-dashed bg-card px-4 py-10 text-center text-xs text-muted-foreground">打开事件、素材或栏目后会出现在这里。</div>}</section>
          <section><div className="mb-3 flex items-center gap-2"><Star className="h-4 w-4 text-amber-500" /><h3 className="text-sm font-semibold">我的收藏</h3></div>{favoriteItems.length ? <div className="space-y-2">{favoriteItems.map(renderRow)}</div> : <div className="rounded-xl border border-dashed bg-card px-4 py-10 text-center text-xs text-muted-foreground">点击搜索结果右侧星标即可收藏常用内容。</div>}</section>
        </div> : <div className="mt-6"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">搜索结果</h3>{activeTag && <button onClick={() => setActiveTag("")} className="text-xs text-primary">清除标签 #{activeTag}</button>}</div>{filtered.length ? <div className="space-y-2">{filtered.slice(0, 80).map(renderRow)}</div> : <div className="grid min-h-64 place-items-center rounded-xl border border-dashed bg-card text-center"><div><Search className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h3 className="text-sm font-semibold">没有找到匹配内容</h3><p className="mt-1 text-xs text-muted-foreground">尝试缩短关键词或清除类型、标签与收藏筛选。</p></div></div>}</div>}
      </div>
    </div>
  );
}
