import { hiddenEvent } from "../lib/eventPolicy";
import { useBrowseEntry } from "../lib/useBrowseEntry";
import { ImportantEventsDialog } from "../components/ImportantEventsDialog";
import { BACKUP_VERSION } from "../backup";
import { loadCloudflareSyncBaseline, loadCloudflareSyncConfig, loadLastCloudflareSyncResult } from "../sync/cloudflare";
import { memo, useDeferredValue, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarClock, CalendarDays, Camera, Check,
  CheckCircle2, CirclePlus, Clock3, Compass, FileText, Film, FolderHeart, Image as ImageIcon,
  ImageOff, Images, LayoutGrid, ListChecks, Maximize2, Paperclip, Pencil, Plus, RotateCcw, Search, SearchX, Sparkles, Trash2, TriangleAlert, X,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../components/ui/dialog";
import { useAppStore } from "../store";
import type { AssetRecord, ImportantEventRecord, TimelineEvent } from "../types";
import { resolveEventMedia } from "../features/timeline/eventMedia";
import { countdownFor, importantKindLabels, localDateKey } from "../importantEvents";
import {
  EXPLORE_VIEWS, exploreMemberKey, exploreThemeCounts, exploreThemeMatches, sortExploreThemes, uniqueExploreMembers,
  type ExploreMember, type ExploreMemberKind, type ExploreSort, type ExploreTheme, type ExploreViewId,
} from "../lib/explore";
import {
  addExploreMembers, archiveExploreTheme, createExploreTheme, purgeExploreTheme, removeExploreMembership,
  restoreExploreTheme, softDeleteExploreTheme, unarchiveExploreTheme, updateExploreTheme,
} from "../lib/exploreRepository";
import { useExploreCatalog, useExploreStudioWorks } from "../features/explore/useExploreCatalog";
import "./home.css";
import "./explore.css";

type Visual = { src: string; video: boolean };
type PickerTab = "all" | ExploreMemberKind;
type PickerCandidate = { key: string; member: ExploreMember; title: string; subtitle: string; kindLabel: string; tab: ExploreMemberKind; visual: Visual | null; assetKind?: AssetRecord["kind"] };
type ExploreShelf = "active" | "archived" | "trash";
type MediaPreview = { src: string; video: boolean; title: string; member: ExploreMember };

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请稍后重试。";
}

function formatDate(value: string, style: "long" | "short" = "long") {
  if (!value) return "";
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (!Number.isFinite(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", style === "long" ? { year: "numeric", month: "long", day: "numeric" } : { month: "short", day: "numeric" }).format(parsed);
}

function toneFor(id: string) {
  let total = 0;
  for (let index = 0; index < id.length; index += 1) total = (total + id.charCodeAt(index)) % 4;
  return total;
}

function assetLabel(kind: AssetRecord["kind"]) {
  return kind === "image" ? "照片" : kind === "video" ? "视频" : kind === "document" ? "文档" : "附件";
}

function memberBadge(kind: ExploreMemberKind) {
  return kind === "event" ? "记录" : kind === "asset" ? "素材" : kind === "work" ? "作品" : "计划";
}

function assetKindIcon(kind: AssetRecord["kind"], size = 15): ReactNode {
  if (kind === "image") return <ImageIcon size={size}/>;
  if (kind === "video") return <Film size={size}/>;
  if (kind === "document") return <FileText size={size}/>;
  return <Paperclip size={size}/>;
}

function kindIcon(kind: ExploreMemberKind, size = 15, assetKind?: AssetRecord["kind"]): ReactNode {
  if (kind === "event") return <BookOpen size={size}/>;
  if (kind === "asset") return assetKind ? assetKindIcon(assetKind, size) : <ImageIcon size={size}/>;
  if (kind === "work") return <LayoutGrid size={size}/>;
  return <ListChecks size={size}/>;
}

function planStatus(start: string, end: string, today: string, completed = false): "upcoming" | "ongoing" | "past" | "done" {
  if (completed) return "done";
  if (today < start) return "upcoming";
  if (today <= end) return "ongoing";
  return "past";
}

function EmptyNote({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="explore-empty-note">
    <span className="explore-empty-icon">{icon}</span>
    <h3>{title}</h3>
    <p>{children}</p>
    {action}
  </div>;
}

/** Load an existing image without copying it. A failed source falls back instead of showing a broken glyph. */
function ExploreMediaImageInner({ src, alt = "", className = "", loading = "lazy", fallback, compact = false }: {
  src: string; alt?: string; className?: string; loading?: "lazy" | "eager"; fallback?: ReactNode; compact?: boolean;
}) {
  const [failed, setFailed] = useState(!src);
  useEffect(() => { setFailed(!src); }, [src]);
  if (failed) return fallback ? <>{fallback}</> : <span className={`explore-media-fallback ${className}`} role="img" aria-label={`${alt || "图片"}暂时无法显示`} data-media-failed="true"><ImageOff size={compact ? 16 : 28}/><small>{compact ? "无法显示" : "图片暂时无法显示"}</small></span>;
  return <img className={className} src={src} alt={alt} loading={loading} decoding="async" draggable={false} onError={() => setFailed(true)} data-media-failed="false"/>;
}
const ExploreMediaImage = memo(ExploreMediaImageInner, (previous, next) =>
  previous.src === next.src && previous.alt === next.alt && previous.className === next.className
  && previous.loading === next.loading && previous.compact === next.compact);

/** A read-only first-frame video preview with an explicit type label elsewhere in the card. */
function ExploreVideoThumbInner({ src, className = "", fallback, onLoadError }: {
  src: string; className?: string; fallback?: ReactNode; onLoadError?: () => void;
}) {
  const [failed, setFailed] = useState(!src);
  useEffect(() => { setFailed(!src); }, [src]);
  if (failed) return fallback ? <>{fallback}</> : <span className={`explore-media-fallback explore-video-failed ${className}`} role="img" aria-label="视频暂时无法预览" data-media-failed="true"><Film size={26}/><small>视频暂时无法预览</small></span>;
  return <video className={className} src={src} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} disablePictureInPicture onError={() => { setFailed(true); onLoadError?.(); }} data-media-failed="false"/>;
}
const ExploreVideoThumb = memo(ExploreVideoThumbInner, (previous, next) => previous.src === next.src && previous.className === next.className);

/** Keep fixed bottom sheets above the visible viewport when a soft keyboard shrinks visualViewport. */
function useExploreViewportVariables() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const inset = Math.max(0, Math.round(window.innerHeight - viewport.height - Math.max(0, viewport.offsetTop)));
        document.documentElement.style.setProperty("--explore-keyboard-inset", `${inset}px`);
        document.documentElement.style.setProperty("--explore-viewport-height", `${Math.round(viewport.height)}px`);
      });
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      document.documentElement.style.removeProperty("--explore-keyboard-inset");
      document.documentElement.style.removeProperty("--explore-viewport-height");
    };
  }, []);
}

function extensionStatus() {
  const scope = loadCloudflareSyncConfig()?.portableScope;
  if (!scope) return "扩展同步未开启。";
  const last = loadLastCloudflareSyncResult();
  if (last?.status === "conflict") return "扩展同步已开启，上次有冲突，云端状态未确认。";
  if (last?.status === "synced" && Number.isFinite(Date.parse(last.syncedAt))) {
    const baseline = loadCloudflareSyncBaseline();
    if (baseline.portableScope === scope && baseline.syncedAt === last.syncedAt) {
      return `扩展同步已开启，上次成功于 ${new Date(last.syncedAt).toLocaleString()}，后续更改需再同步。`;
    }
  }
  return "扩展同步已开启，服务支持与云端保存状态未确认。";
}

function ExploreStorageNote() {
  const [status, setStatus] = useState(extensionStatus);
  useEffect(() => {
    const refresh = () => setStatus(extensionStatus());
    window.addEventListener("storage", refresh);
    window.addEventListener("life-workshop:sync-status", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("life-workshop:sync-status", refresh);
    };
  }, []);
  return <>整库备份 v{BACKUP_VERSION} 包含主题和关联，v5 及更早版本不含。{status}</>;
}

const shortLandscape = () => window.matchMedia("(orientation: landscape) and (max-height: 500px) and (max-width: 1000px)").matches;

export function ExplorePage() {
  const workspaceId = useAppStore(state => state.activeWorkspaceId);
  return <ExploreWorkspace key={workspaceId} workspaceId={workspaceId}/>;
}

function ExploreWorkspace({ workspaceId }: { workspaceId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  useExploreViewportVariables();
  const [params, setParams] = useSearchParams();
  const events = useAppStore(state => state.events);
  const assets = useAppStore(state => state.assets);
  const assetUrls = useAppStore(state => state.assetUrls);
  const importantEvents = useAppStore(state => state.importantEvents);
  const collections = useAppStore(state => state.collections);
  const workspaces = useAppStore(state => state.workspaces);
  const activeCollectionId = useAppStore(state => state.activeCollectionId);
  const openEditEvent = useAppStore(state => state.openEditEvent);
  const setActiveCollection = useAppStore(state => state.setActiveCollection);
  const workspace = workspaces.find(item => item.id === workspaceId);
  const workspaceCollectionIds = useMemo(() => new Set(collections.filter(item => item.workspaceId === workspaceId).map(item => item.id)), [collections, workspaceId]);
  // Ownership is derived from collection -> workspace; events from another space are never candidates or resolvable members.
  const scopedEvents = useMemo(() => events.filter(event => !hiddenEvent(event) && Boolean(event.collectionId && workspaceCollectionIds.has(event.collectionId))), [events, workspaceCollectionIds]);
  const works = useExploreStudioWorks(workspaceId);
  const { themes: rawThemes, loading, error: loadError } = useExploreCatalog(workspaceId);
  const hiddenIds = useMemo(()=>new Set(events.filter(hiddenEvent).map(e=>e.id)),[events]);
  const themes = useMemo(()=>rawThemes.map(item=>({
    ...item,
    members:item.members.filter(m=>m.kind!=="event" || !hiddenIds.has(m.id)),
    cover:item.cover?.kind==="event" && hiddenIds.has(item.cover.id) ? undefined : item.cover,
  })),[rawThemes,hiddenIds]);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [sort, setSort] = useState<ExploreSort>("recent");
  const [view, setView] = useState<ExploreViewId>("overview");
  const [notice, setNotice] = useState("");
  const [shelf, setShelf] = useState<ExploreShelf>("active");
  const [planId, setPlanId] = useState<string | null>(null);
  const { scrollRef } = useBrowseEntry("explore:" + workspaceId, { query, sort, shelf, view }, saved => {
    setQuery(saved.query);
    setSort(saved.sort);
    setShelf(saved.shelf);
    setView(saved.view);
  }, !loading && !loadError);
  const [editor, setEditor] = useState<{ mode: "create" | "edit"; themeId?: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [purging, setPurging] = useState<string | null>(null);
  const [pickerThemeId, setPickerThemeId] = useState<string | null>(null);
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerTab, setPickerTab] = useState<PickerTab>("all");
  const [pickerError, setPickerError] = useState("");
  const [pickerBusy, setPickerBusy] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaPreview | null>(null);
  const selectedId = params.get("theme") ?? "";
  const theme = themes.find(item => item.id === selectedId);
  const activeThemes = themes.filter(item => !item.archivedAt && !item.deletedAt);
  const archivedThemes = themes.filter(item => Boolean(item.archivedAt) && !item.deletedAt);
  const trashedThemes = themes.filter(item => Boolean(item.deletedAt));
  const shelfThemes = shelf === "active" ? activeThemes : shelf === "archived" ? archivedThemes : trashedThemes;

  const eventById = useMemo(() => new Map(scopedEvents.map(event => [event.id, event])), [scopedEvents]);
  const assetById = useMemo(() => new Map(assets.map(asset => [asset.id, asset])), [assets]);
  const planById = useMemo(() => new Map(importantEvents.map(plan => [plan.id, plan])), [importantEvents]);
  const workById = useMemo(() => new Map(works.map(work => [work.id, work])), [works]);

  function visualFor(member: ExploreMember): Visual | null {
    if (member.kind === "event") {
      const event = eventById.get(member.id);
      if (!event) return null;
      const media = resolveEventMedia(event, assets, assetUrls);
      if (media.imageUrl) return { src: media.imageUrl, video: false };
      if (media.videoUrl) return { src: media.videoUrl, video: true };
      return null;
    }
    if (member.kind === "asset") {
      const asset = assetById.get(member.id);
      const src = asset ? assetUrls[asset.id] : "";
      return asset?.kind === "image" && src ? { src, video: false } : asset?.kind === "video" && src ? { src, video: true } : null;
    }
    if (member.kind === "work") {
      const work = workById.get(member.id);
      const photo = work?.cards.find(card => card.photo)?.photo;
      return photo ? { src: photo, video: false } : null;
    }
    return null;
  }

  function memberTitle(member: ExploreMember) {
    if (member.kind === "event") return eventById.get(member.id)?.title;
    if (member.kind === "asset") return assetById.get(member.id)?.name;
    if (member.kind === "work") return workById.get(member.id)?.name;
    return planById.get(member.id)?.title;
  }

  const memberTitles = useMemo(() => {
    const titles: Record<string, string> = {};
    for (const item of uniqueExploreMembers(themes.flatMap(entry => entry.members))) {
      const title = memberTitle(item);
      if (title) titles[exploreMemberKey(item)] = title;
    }
    return titles;
  }, [themes, eventById, assetById, workById, planById]);

  const filteredThemes = useMemo(() => sortExploreThemes(
    shelfThemes.filter(item => exploreThemeMatches(item, deferredQuery, memberTitles)), sort,
  ), [shelfThemes, deferredQuery, sort, memberTitles]);

  const coverChoices = useMemo(() => {
    const choices: Array<{ member: ExploreMember; title: string; visual: Visual }> = [];
    for (const event of scopedEvents) {
      const member: ExploreMember = { kind: "event", id: event.id };
      const visual = visualFor(member);
      if (visual) choices.push({ member, title: event.title, visual });
    }
    for (const asset of assets) {
      const member: ExploreMember = { kind: "asset", id: asset.id };
      const visual = visualFor(member);
      if (visual && !choices.some(choice => choice.visual.src === visual.src)) choices.push({ member, title: asset.name, visual });
    }
    return choices;
  }, [scopedEvents, assets, eventById, assetById, assetUrls]);

  // Every pool below is READ from existing store records. No originals are edited.
  const album = useMemo(() => {
    if (!theme) return [];
    const direct = new Set(theme.members.map(exploreMemberKey));
    const found = new Map<string, { key: string; title: string; date: string; url: string; video: boolean; sources: string[]; member: ExploreMember }>();
    for (const event of scopedEvents) {
      const member: ExploreMember = { kind: "event", id: event.id };
      if (!direct.has(exploreMemberKey(member))) continue;
      const media = resolveEventMedia(event, assets, assetUrls);
      const url = media.imageUrl || media.videoUrl;
      if (!url) continue;
      // Only an explicit shared asset identity is a duplicate. Two records may
      // legitimately use the same illustrative placeholder URL.
      const key = event.coverAssetId ? `asset:${event.coverAssetId}` : `event-visual:${event.id}`;
      const existing = found.get(key);
      if (existing) { if (!existing.sources.includes(`来自「${event.title}」`)) existing.sources.push(`来自「${event.title}」`); continue; }
      found.set(key, { key, title: event.title, date: event.date, url, video: Boolean(media.videoUrl), sources: [`来自「${event.title}」`], member });
    }
    for (const asset of assets) {
      const member: ExploreMember = { kind: "asset", id: asset.id };
      if (!direct.has(exploreMemberKey(member)) || (asset.kind !== "image" && asset.kind !== "video")) continue;
      const url = assetUrls[asset.id];
      if (!url) continue;
      const key = `asset:${asset.id}`;
      const existing = found.get(key);
      if (existing) {
        if (!existing.sources.includes("直接加入主题")) existing.sources.push("直接加入主题");
        continue;
      }
      found.set(key, { key, title: asset.name, date: asset.createdAt.slice(0, 10), url, video: asset.kind === "video", sources: ["直接加入主题"], member });
    }
    return [...found.values()].sort((left, right) => right.date.localeCompare(left.date));
  }, [theme, scopedEvents, assets, assetUrls]);

  const timeRows = useMemo(() => {
    if (!theme) return [];
    const direct = new Set(theme.members.map(exploreMemberKey));
    return scopedEvents.filter(event => direct.has(exploreMemberKey({ kind: "event", id: event.id })))
      .sort((left, right) => left.date.localeCompare(right.date));
  }, [theme, scopedEvents]);

  const contentRows = useMemo(() => {
    if (!theme) return [];
    const direct = new Set(theme.members.map(exploreMemberKey));
    const rows: Array<{ key: string; title: string; description: string; label: string; date: string; member: ExploreMember }> = [];
    for (const event of scopedEvents) {
      const member: ExploreMember = { kind: "event", id: event.id };
      if (!direct.has(exploreMemberKey(member))) continue;
      const special = Boolean(event.eventType && event.eventType !== "normal");
      rows.push({ key: exploreMemberKey(member), title: event.title, description: event.description || "这条记录没有附加文字。", label: special ? "事件" : "日记", date: event.date, member });
    }
    for (const asset of assets) {
      const member: ExploreMember = { kind: "asset", id: asset.id };
      if (!direct.has(exploreMemberKey(member)) || (asset.kind !== "document" && asset.kind !== "attachment")) continue;
      rows.push({ key: exploreMemberKey(member), title: asset.name, description: `${asset.type || "文件"} · ${Math.max(1, Math.round(asset.size / 1024))} KB`, label: assetLabel(asset.kind), date: asset.createdAt.slice(0, 10), member });
    }
    return rows.sort((left, right) => right.date.localeCompare(left.date));
  }, [theme, scopedEvents, assets]);

  const planRows = useMemo(() => {
    if (!theme) return [];
    const direct = new Set(theme.members.map(exploreMemberKey));
    const today = localDateKey();
    const rows: Array<{ key: string; title: string; description: string; label: string; start: string; end: string; status: ReturnType<typeof planStatus>; member: ExploreMember }> = [];
    for (const plan of importantEvents) {
      const member: ExploreMember = { kind: "plan", id: plan.id };
      if (!direct.has(exploreMemberKey(member))) continue;
      const phase = countdownFor(plan, today).phase;
      rows.push({ key: exploreMemberKey(member), title: plan.title, description: plan.description || `${formatDate(plan.startDate)} · ${plan.priority}`, label: importantKindLabels[plan.kind], start: plan.startDate, end: plan.endDate ?? plan.startDate, status: phase === "past" ? "past" : phase, member });
    }
    for (const event of scopedEvents) {
      const member: ExploreMember = { kind: "event", id: event.id };
      if (!direct.has(exploreMemberKey(member))) continue;
      const special = Boolean(event.eventType && event.eventType !== "normal");
      if (!special && event.date < today) continue;
      const end = event.specialConfig?.endDate || event.date;
      rows.push({ key: exploreMemberKey(member), title: event.title, description: event.description || "来自时间线的计划或重要事件。", label: special ? "时间线事件" : "未来事件", start: event.date, end, status: planStatus(event.date, end, today, Boolean(event.specialConfig?.completed)), member });
    }
    return rows.sort((left, right) => left.start.localeCompare(right.start));
  }, [theme, scopedEvents, importantEvents]);

  const workRows = useMemo(() => {
    if (!theme) return [];
    const direct = new Set(theme.members.map(exploreMemberKey));
    return works.filter(work => direct.has(exploreMemberKey({ kind: "work", id: work.id, collectionId: work.collectionId })));
  }, [theme, works]);

  const liveCounts = useMemo(() => {
    const counts: Record<ExploreMemberKind, number> = { event: 0, asset: 0, work: 0, plan: 0 };
    if (theme) for (const member of uniqueExploreMembers(theme.members)) if (memberTitle(member)) counts[member.kind] += 1;
    return { ...counts, total: counts.event + counts.asset + counts.work + counts.plan };
  }, [theme, eventById, assetById, workById, planById]);

  const pickerCandidates = useMemo<PickerCandidate[]>(() => {
    const rows: PickerCandidate[] = [];
    for (const event of scopedEvents) {
      const member: ExploreMember = { kind: "event", id: event.id };
      rows.push({ key: exploreMemberKey(member), member, title: event.title, subtitle: `${formatDate(event.date, "short")} · ${event.tags.slice(0, 2).map(tag => `#${tag}`).join(" ") || event.category}`, kindLabel: "记录", tab: "event", visual: visualFor(member) });
    }
    for (const asset of assets) {
      const member: ExploreMember = { kind: "asset", id: asset.id };
      rows.push({ key: exploreMemberKey(member), member, title: asset.name, subtitle: `全局素材 · ${assetLabel(asset.kind)} · ${formatDate(asset.createdAt.slice(0, 10), "short")}`, kindLabel: assetLabel(asset.kind), tab: "asset", visual: visualFor(member), assetKind: asset.kind });
    }
    for (const work of works) {
      const member: ExploreMember = { kind: "work", id: work.id, collectionId: work.collectionId };
      rows.push({ key: exploreMemberKey(member), member, title: work.name, subtitle: `${work.mode} · ${work.cards.length} 个元素 · 当前空间作品`, kindLabel: "作品", tab: "work", visual: visualFor(member) });
    }
    for (const plan of importantEvents) {
      const member: ExploreMember = { kind: "plan", id: plan.id };
      rows.push({ key: exploreMemberKey(member), member, title: plan.title, subtitle: `全局计划 · ${importantKindLabels[plan.kind]} · ${formatDate(plan.startDate, "short")}`, kindLabel: "计划", tab: "plan", visual: null });
    }
    return rows;
  }, [scopedEvents, assets, works, importantEvents, eventById, assetById, workById, planById, assetUrls]);

  const pickerTheme = themes.find(item => item.id === pickerThemeId);
  const currentPickKeys = new Set(pickerTheme?.members.map(exploreMemberKey) ?? []);
  const pickerWords = pickerQuery.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const visibleCandidates = pickerCandidates.filter(candidate => {
    if (pickerTab !== "all" && candidate.tab !== pickerTab) return false;
    if (pickerWords.length && !pickerWords.every(word => `${candidate.title} ${candidate.subtitle} ${candidate.kindLabel}`.toLocaleLowerCase().includes(word))) return false;
    return true;
  });

  function openTheme(id: string) {
    setParams(id ? { theme: id } : {}, {
      state: id && !selectedId ? { exploreOrigin: workspaceId, shelf } : null,
    });
    setView("overview");
    setNotice("");
    setPreviewMedia(null);
  }
  function startResults() {
    if (shortLandscape()) scrollRef.current?.scrollTo(0, 0);
  }
  function changeShelf(next: ExploreShelf) {
    startResults();
    setShelf(next);
    if (selectedId) setParams({});
    setView("overview"); setQuery(""); setSort("recent"); setNotice("");
    setEditor(null); setDeleting(null); setPurging(null); setPreviewMedia(null); closePicker();
  }
  function openPicker(id: string) {
    setPickerThemeId(id); setPicks(new Set()); setPickerQuery(""); setPickerTab("all"); setPickerError(""); setPickerBusy(false);
  }
  function closePicker() { setPickerThemeId(null); setPicks(new Set()); setPickerQuery(""); setPickerTab("all"); setPickerError(""); }
  function togglePick(key: string) {
    if (pickerBusy) return;
    setPickerError("");
    setPicks(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }
  async function submitPicks() {
    if (!pickerTheme || pickerBusy) return;
    const incoming = uniqueExploreMembers(pickerCandidates.filter(candidate => picks.has(candidate.key)).map(candidate => candidate.member));
    setPickerBusy(true); setPickerError("");
    try {
      const result = await addExploreMembers(workspaceId, pickerTheme.id, incoming, "picker");
      const changed = result.added + result.reactivated;
      setNotice(`${changed} 项内容已加入「${pickerTheme.name}」${result.reactivated > 0 ? `（其中 ${result.reactivated} 项为重新加入）` : ""}${result.skipped > 0 ? `，${result.skipped} 项已存在，未重复` : ""}。原件仍在原来的地方。`);
      closePicker();
    } catch (error) {
      setPickerError(messageOf(error));
    } finally {
      setPickerBusy(false);
    }
  }
  async function removeMember(member: ExploreMember) {
    if (!theme || !member.membershipId) return;
    try {
      await removeExploreMembership(workspaceId, theme.id, member.membershipId);
      setNotice(`已从「${theme.name}」移出 ${memberTitle(member) ?? "失效引用"}。只解除主题关联，原件、其他主题和作品不受影响。`);
    } catch (error) {
      setNotice(messageOf(error));
    }
  }
  async function saveTheme(input: { name: string; description: string; cover?: ExploreMember }) {
    if (!editor) return;
    if (editor.mode === "edit" && editor.themeId) {
      const previous = rawThemes.find(t=>t.id===editor.themeId)?.cover;
      const preserve = previous?.kind==="event" && hiddenIds.has(previous.id) && !input.cover;
      await updateExploreTheme(workspaceId, editor.themeId, preserve ? {...input,cover:previous} : input);
      setEditor(null);
      setNotice("主题信息已保存到本机。原始内容没有被改动。");
    } else {
      const id = await createExploreTheme(workspaceId, input);
      setEditor(null);
      setShelf("active");
      openTheme(id);
      setNotice("主题已保存到本机，可继续添加已有内容。原始内容没有被移动或复制。");
    }
  }
  async function deleteTheme() {
    if (!deleting) return;
    const target = themes.find(item => item.id === deleting);
    if (!target) throw new Error("这个主题已不存在。");
    await softDeleteExploreTheme(workspaceId, deleting);
    setDeleting(null);
    if (deleting === selectedId) openTheme("");
    setShelf("trash");
    setNotice(`主题「${target.name}」已移入回收站。原件、其他主题和作品没有被删除；成员关系随主题保留，可在回收站恢复。`);
  }
  async function archiveTheme() {
    if (!theme) return;
    try {
      if (theme.archivedAt) {
        await unarchiveExploreTheme(workspaceId, theme.id);
        setShelf("active");
        setNotice(`已取消归档「${theme.name}」。`);
      } else {
        await archiveExploreTheme(workspaceId, theme.id);
        setShelf("archived");
        setNotice(`已归档「${theme.name}」。主题和成员仍保留，可随时取消归档。`);
      }
    } catch (error) {
      setNotice(messageOf(error));
    }
  }
  async function restoreTheme() {
    if (!theme) return;
    try {
      await restoreExploreTheme(workspaceId, theme.id);
      setShelf(theme.archivedAt ? "archived" : "active");
      setNotice(`已恢复主题「${theme.name}」。原先有效的成员关系随主题恢复；来源已失效的引用仍会如实标注，不会重建原件。`);
    } catch (error) {
      setNotice(messageOf(error));
    }
  }
  async function purgeTheme() {
    if (!purging) return;
    const target = themes.find(item => item.id === purging);
    if (!target) throw new Error("这个主题已不存在。");
    try {
      const cleared = await purgeExploreTheme(workspaceId, purging);
      setPurging(null);
      if (purging === selectedId) openTheme("");
      setShelf("trash");
      setNotice(`已永久删除主题「${target.name}」并清理 ${cleared} 条关联记录，仅保留脱敏墓碑；原始内容没有被删除。`);
    } catch (error) {
      setPurging(null);
      setNotice(messageOf(error));
    }
  }

  async function openMember(member: ExploreMember) {
    if (member.kind === "event") {
      const event = eventById.get(member.id);
      if (!event) return;
      if (event.collectionId && event.collectionId !== activeCollectionId) await setActiveCollection(event.collectionId);
      openEditEvent(member.id); return;
    }
    if (member.kind === "asset") { navigate(`/library?asset=${encodeURIComponent(member.id)}`); return; }
    if (member.kind === "work") {
      if (member.collectionId && member.collectionId !== activeCollectionId) await setActiveCollection(member.collectionId);
      navigate(`/studio?board=${encodeURIComponent(member.id)}`); return;
    }
    if (planById.has(member.id)) setPlanId(member.id);
  }
  function memberAction(member: ExploreMember) {
    if (member.kind === "event") return "打开原记录";
    if (member.kind === "asset") return "在资料库查看";
    if (member.kind === "work") return "在 Studio 打开";
    return "查看计划详情";
  }

  function renderCover(item: ExploreTheme, variant: "card" | "detail") {
    const cover = item.cover ?? uniqueExploreMembers(item.members).find(member => visualFor(member));
    const visual = cover ? visualFor(cover) : null;
    const natural = (failed = false) => <span className={`explore-cover-fallback explore-tone-${toneFor(item.id)}${failed ? " is-load-failed" : ""}`} aria-hidden="true">
      <span className="explore-orbit orbit-one"/><span className="explore-orbit orbit-two"/>
      {failed ? <ImageOff size={variant === "card" ? 38 : 50}/> : variant === "card" ? <FolderHeart size={42}/> : <Compass size={56}/>}
      <small>{failed ? "图片暂时无法显示" : item.cover && !visual ? "封面来源已失效" : item.members.some(member => member.kind === "plan") ? "给未来" : "一个新主题"}</small>
    </span>;
    if (!visual) return natural();
    if (visual.video) return <>
      <ExploreVideoThumb className="explore-cover-media" src={visual.src} fallback={natural(true)}/>
      <span className="explore-video-chip"><Film size={12}/>视频</span>
    </>;
    return <ExploreMediaImage className="explore-cover-media" src={visual.src} alt="" loading={variant === "detail" ? "eager" : "lazy"} fallback={natural(true)}/>;
  }

  function renderMemberRow(member: ExploreMember, compact = false) {
    const title = memberTitle(member);
    const visual = visualFor(member);
    const assetKind = member.kind === "asset" ? assetById.get(member.id)?.kind : undefined;
    return <div className={`explore-member-row${compact ? " compact" : ""}`} key={exploreMemberKey(member)}>
      <button type="button" className="explore-member-main" onClick={() => title && openMember(member)} disabled={!title} title={title ? memberAction(member) : "来源当前不可用"}>
        <span className="explore-member-thumb">{visual ? (visual.video ? <ExploreVideoThumb className="explore-member-video" src={visual.src} fallback={kindIcon(member.kind, 18, assetKind)}/> : <ExploreMediaImage src={visual.src} compact/>) : kindIcon(member.kind, 18, assetKind)}</span>
        <span className="explore-member-copy"><strong>{title ?? "来源已失效"}</strong><small>{title ? (member.kind === "asset" && assetKind ? assetLabel(assetKind) : memberBadge(member.kind)) : "未计入正常内容 · 不自动重建"}</small></span>
        {title && <ArrowUpRight size={15}/>}
      </button>
      {!compact && member.membershipId && <button type="button" className="explore-unlink" aria-label={`从主题移出：${title ?? "失效引用"}`} title="仅解除主题关联，不删除原件" onClick={() => void removeMember(member)}><X size={15}/></button>}
    </div>;
  }

  function openMediaPreview(member: ExploreMember, title: string) {
    const visual = visualFor(member);
    if (!visual) return;
    setPreviewMedia({ ...visual, title, member });
  }

  function effectiveCounts(item: ExploreTheme) {
    return exploreThemeCounts({ ...item, members: item.members.filter(member => Boolean(memberTitle(member))) });
  }
  const totalMembers = shelfThemes.reduce((total, item) => total + effectiveCounts(item).total, 0);
  const activeCount = activeThemes.length;
  const shelfTabs: Array<{ id: ExploreShelf; label: string; count: number }> = [
    { id: "active", label: "主题", count: activeCount }, { id: "archived", label: "已归档", count: archivedThemes.length }, { id: "trash", label: "回收站", count: trashedThemes.length },
  ];

  if (loading) return <div className="home-surface explore-page scrollbar-thin" data-explore-page data-explore-loading>
    <div className="explore-content"><EmptyNote icon={<Compass size={36}/>} title="正在读取本地主题">主题与成员关系保存在此浏览器，正在从本机读取。</EmptyNote></div>
  </div>;
  if (loadError) return <div className="home-surface explore-page scrollbar-thin" data-explore-page data-explore-load-error>
    <div className="explore-content"><EmptyNote icon={<TriangleAlert size={36}/>} title="暂时无法读取本地主题">{loadError}。原始内容没有被修改，请刷新后重试。</EmptyNote></div>
  </div>;

  if (!theme) {
    return <div ref={scrollRef} className="home-surface explore-page scrollbar-thin" data-explore-page>
      <div className="explore-content">
        <div className="explore-find">
        <section className="explore-hero">
          <div className="explore-hero-copy">
            <div className="explore-kicker"><Compass size={15}/> EXPLORE <span/> 探索空间</div>
            <h2>把散落的片段，<br/><em>整理成你的主题。</em></h2>
            <p>旅行、摄影，或一件正在认真做的事。把已有的照片、记录、计划和作品放在一起，从喜欢的角度重新看见生活。</p>
            <div className="explore-hero-actions">
              <Button data-create-theme onClick={() => setEditor({ mode: "create" })}><Plus size={17}/>创建主题</Button>
              {activeCount > 0 && <span><Sparkles size={14}/>已在本机保存 {activeCount} 个主题</span>}
            </div>
          </div>
          <div className="explore-hero-art" aria-hidden="true">
            <div className="explore-art-frame frame-back"><span/><span/><span/></div>
            <div className="explore-art-frame frame-front"><span/><span/><span/></div>
            <div className="explore-art-stamp"><Compass size={24}/><small>wander<br/>collect<br/>remember</small></div>
          </div>
        </section>
        <div className="explore-preview-banner" role="note"><Sparkles size={15}/><span><strong>本地保存</strong> · 主题及关联保存在本机，不会改动、复制或删除原始内容。<ExploreStorageNote/></span></div>
        {notice && <div className="explore-notice" role="status"><CheckCircle2 size={16}/><span>{notice}</span><button type="button" aria-label="关闭提示" onClick={() => setNotice("")}><X size={15}/></button></div>}
        <div className="explore-shelves" role="tablist" aria-label="主题书架">
          {shelfTabs.map(item => <button type="button" role="tab" aria-selected={shelf === item.id} data-explore-shelf={item.id} key={item.id} onClick={() => changeShelf(item.id)}>{item.label}<span>{item.count}</span></button>)}
        </div>
        {shelfThemes.length > 0 &&
          <div className="explore-toolbar" onChangeCapture={startResults}
            onClickCapture={e => { if ((e.target as Element).closest("button")) startResults(); }}>
            <label className="explore-search"><Search size={18}/><span className="sr-only">搜索主题</span><input type="search" aria-label="搜索主题" value={query} placeholder="搜索主题、描述或其中的内容…" onChange={event => setQuery(event.target.value)}/>{query && <button type="button" aria-label="清空主题搜索" onClick={() => setQuery("")}><X size={15}/></button>}</label>
            <label className="explore-sort"><span className="sr-only">主题排序</span><select aria-label="主题排序" value={sort} onChange={event => setSort(event.target.value as ExploreSort)}><option value="recent">最近整理</option><option value="name">按名称</option><option value="size">内容最多</option></select></label>
            <span className="explore-result-count" aria-live="polite">{deferredQuery ? `${filteredThemes.length} 个匹配主题` : `${shelfThemes.length} 个主题 · ${totalMembers} 次有效关联`}</span>
          </div>}
        </div>
        {shelfThemes.length > 0 && <>
          {filteredThemes.length === 0 ? <EmptyNote icon={<SearchX size={34}/>} title="没有找到相关的主题" action={<Button variant="secondary" onClick={() => setQuery("")}>清空搜索</Button>}>
            没有匹配「{query.trim()}」的主题。可以试试主题名称、一段描述，或其中有效内容的名称。
          </EmptyNote> : <section className="explore-theme-grid" aria-label="我的主题">
            {filteredThemes.map((item, index) => {
              const counts = effectiveCounts(item);
              const invalidCount = item.members.filter(member => !memberTitle(member)).length;
              return <button type="button" key={item.id} data-explore-theme={item.id} data-explore-state={item.deletedAt ? "trash" : item.archivedAt ? "archived" : "active"} className={`explore-theme-card${index === 0 && !deferredQuery ? " is-featured" : ""}`} onClick={() => openTheme(item.id)}>
                <span className="explore-theme-cover">{renderCover(item, "card")}<span className="explore-cover-shade"/><span className="explore-theme-kind">{item.deletedAt ? <><Trash2 size={13}/> 回收站</> : item.archivedAt ? <><Archive size={13}/> 已归档</> : <><Compass size={13}/> 主题</>}</span><span className="explore-theme-count">{counts.total} 项内容</span></span>
                <span className="explore-theme-copy"><span className="explore-theme-heading"><strong>{item.name}</strong><span className="explore-round-arrow"><ArrowUpRight size={17}/></span></span><span className="explore-theme-description">{item.description || "还没有介绍，点开添加内容或写下这个主题的故事。"}</span><span className="explore-theme-meta">{counts.event > 0 && <span><BookOpen size={13}/>{counts.event} 条记录</span>}{counts.asset > 0 && <span><Images size={13}/>{counts.asset} 份素材</span>}{counts.plan > 0 && <span><CalendarClock size={13}/>{counts.plan} 个计划</span>}{counts.work > 0 && <span><LayoutGrid size={13}/>{counts.work} 件作品</span>}{invalidCount > 0 && <span className="explore-meta-invalid"><TriangleAlert size={12}/>{invalidCount} 项失效</span>}</span></span>
              </button>;
            })}
          </section>}
        </>}
        {shelfThemes.length === 0 && shelf === "active" && <EmptyNote icon={<FolderHeart size={36}/>} title="从第一个主题开始" action={<Button onClick={() => setEditor({ mode: "create" })}><Plus size={16}/>创建主题</Button>}>
          还没有主题。给一段旅行、一个摄影念头或正在做的项目起个名字，再从已有内容里慢慢添进来；原件仍留在原来的地方。
        </EmptyNote>}
        {shelfThemes.length === 0 && shelf === "archived" && <EmptyNote icon={<Archive size={36}/>} title="还没有归档的主题">归档是暂时收起，不会删除主题、成员关系或任何原件。把不再置顶但还不想丢掉的主题放在这里。</EmptyNote>}
        {shelfThemes.length === 0 && shelf === "trash" && <EmptyNote icon={<Trash2 size={36}/>} title="回收站是空的">删除的主题会先来到这里。恢复主题时，原先有效的成员关系会一起回来；只有永久删除才保留不可恢复的脱敏墓碑。</EmptyNote>}
      </div>
      {editor && <ThemeEditor key={`${editor.mode}-${editor.themeId ?? "new"}`} mode={editor.mode} theme={editor.themeId ? themes.find(item => item.id === editor.themeId) : undefined} coverChoices={coverChoices} onClose={() => setEditor(null)} onSave={saveTheme}/>}
    </div>;
  }

  const tabCounts: Record<ExploreViewId, number | undefined> = { overview: undefined, time: timeRows.length, album: album.length, content: contentRows.length, plan: planRows.length, canvas: workRows.length };
  const grouping: Array<{ id: "upcoming" | "ongoing" | "past" | "done"; title: string; hint: string }> = [
    { id: "ongoing", title: "正在进行", hint: "此刻正在发生" }, { id: "upcoming", title: "即将到来", hint: "给未来留一点期待" },
    { id: "past", title: "已结束", hint: "已经走过的计划" }, { id: "done", title: "已完成", hint: "亲手完成的事项" },
  ];
  const validMembers = uniqueExploreMembers(theme.members).filter(member => Boolean(memberTitle(member)));
  const invalidMembers = uniqueExploreMembers(theme.members).filter(member => !memberTitle(member));
  const themeInTrash = Boolean(theme.deletedAt);
  const detailCover = theme.cover ?? uniqueExploreMembers(theme.members).find(member => visualFor(member));
  const detailCoverVisual = detailCover ? visualFor(detailCover) : null;

  return <div ref={scrollRef} className="home-surface explore-page scrollbar-thin" data-explore-page data-explore-theme-open={theme.id} data-explore-state={theme.deletedAt ? "trash" : theme.archivedAt ? "archived" : "active"}>
    <div className="explore-content explore-detail-content">
      <div className="explore-detail-top">
        <button type="button" className="explore-back" onClick={() => {
          if (location.state?.exploreOrigin === workspaceId && location.state.shelf === shelf) navigate(-1);
          else openTheme("");
        }}><ArrowLeft size={17}/>全部主题</button>
        <div className="explore-detail-actions">
          {themeInTrash ? <>
            <Button data-restore-theme onClick={() => void restoreTheme()}><RotateCcw size={16}/><span>恢复主题</span></Button>
            <Button variant="destructive" data-purge-theme onClick={() => setPurging(theme.id)}><Trash2 size={15}/><span>永久删除</span></Button>
          </> : <>
            <button type="button" className="explore-lifecycle-trigger" data-archive-theme aria-label={theme.archivedAt ? "取消归档主题" : "归档主题"} title={theme.archivedAt ? "取消归档" : "归档（不会删除任何内容）"} onClick={() => void archiveTheme()}>{theme.archivedAt ? <RotateCcw size={17}/> : <Archive size={17}/>}</button>
            <Button variant="secondary" data-edit-theme onClick={() => setEditor({ mode: "edit", themeId: theme.id })}><Pencil size={15}/><span>编辑主题</span></Button>
            <Button data-add-to-theme onClick={() => openPicker(theme.id)}><CirclePlus size={17}/><span>添加已有内容</span></Button>
            <button type="button" className="explore-delete-trigger" aria-label="将主题移入回收站" title="移入回收站（不删除原件）" onClick={() => setDeleting(theme.id)}><Trash2 size={17}/></button>
          </>}
        </div>
      </div>
      <div className="explore-theme-controls">
      <section className={`explore-detail-hero explore-tone-${toneFor(theme.id)}`}>
        <div className="explore-detail-cover">{renderCover(theme, "detail")}</div>
        <div className="explore-detail-shade"/>
        {detailCoverVisual && detailCover && <button type="button" className="explore-cover-expand" data-preview-cover aria-label="查看完整封面" title="查看完整封面" onClick={() => openMediaPreview(detailCover, theme.name)}><Maximize2 size={15}/><span>查看完整封面</span></button>}
        <div className="explore-detail-title">
          <span className="explore-detail-kicker"><Compass size={14}/> {workspace?.name ?? "当前空间"} · 主题</span>
          <h2>{theme.name}</h2>
          <p>{theme.description || "这个主题还没有介绍。添加内容，或者写下你想从这里看见的生活。"}</p>
          <div className="explore-detail-meta"><span><strong>{liveCounts.total}</strong> 项内容</span>{liveCounts.event > 0 && <span>{liveCounts.event} 条记录</span>}{album.length > 0 && <span>{album.length} 个影像</span>}{liveCounts.plan > 0 && <span>{liveCounts.plan} 个计划</span>}<span className="explore-preview-label">{themeInTrash ? "回收站" : theme.archivedAt ? "已归档" : "本地已保存"}</span></div>
        </div>
      </section>
      {notice && <div className="explore-notice" role="status"><CheckCircle2 size={16}/><span>{notice}</span><button type="button" aria-label="关闭提示" onClick={() => setNotice("")}><X size={15}/></button></div>}
      {themeInTrash && <div className="explore-state-banner is-trash" data-theme-trash-note role="status"><Trash2 size={18}/><div><strong>这个主题在回收站</strong><p>恢复主题会恢复原 ID、名称和仍未移出的成员关系。已失效的来源仍不会重建，其他主题和原件不受影响；永久删除后不可恢复。</p></div></div>}
      {theme.archivedAt && !themeInTrash && <div className="explore-state-banner is-archived" data-theme-archived-note role="status"><Archive size={18}/><div><strong>这个主题已归档</strong><p>归档只是暂时收起，成员关系和原件都保留。可以在右上角取消归档，继续回到主题大厅查看。</p></div></div>}
      {invalidMembers.length > 0 && <div className="explore-state-banner is-invalid" data-theme-invalid-note role="status"><TriangleAlert size={18}/><div><strong>{invalidMembers.length} 项关联的来源已失效</strong><p>这些引用未计入正常内容数量，不会显示原件标题或图像，也不会自动恢复、重建或删除原始内容。可在下方查看并移出关联；其他有效成员仍正常显示。</p></div></div>}
      <nav className="explore-tabs" aria-label="主题视图" role="tablist">
        {EXPLORE_VIEWS.map((item, index) => <button type="button" role="tab" aria-selected={view === item.id} key={item.id} data-explore-view={item.id} onClick={() => { setView(item.id); startResults(); }}>
          {index === 0 ? <LayoutGrid size={16}/> : index === 1 ? <Clock3 size={16}/> : index === 2 ? <Camera size={16}/> : index === 3 ? <FileText size={16}/> : index === 4 ? <CalendarDays size={16}/> : <LayoutGrid size={16}/>}
          {item.label}{tabCounts[item.id] !== undefined && <span>{tabCounts[item.id]}</span>}
        </button>)}
      </nav>
      </div>
      <div className="explore-detail-layout">
        <main className="explore-view" role="tabpanel" aria-label={`${EXPLORE_VIEWS.find(item => item.id === view)?.label}视图`}>
          {view === "overview" && <>
            <section className="explore-overview-stats">
              <div><span><BookOpen size={17}/></span><strong>{liveCounts.event}</strong><small>条记录</small></div>
              <div><span><Images size={17}/></span><strong>{album.length}</strong><small>个影像</small></div>
              <div><span><LayoutGrid size={17}/></span><strong>{liveCounts.work}</strong><small>件作品</small></div>
              <div><span><CalendarClock size={17}/></span><strong>{liveCounts.plan}</strong><small>个计划</small></div>
            </section>
            {invalidMembers.length > 0 && <section className="explore-invalid-panel" data-invalid-members aria-label="失效的直接关联">
              <div className="explore-section-heading"><div><small>UNAVAILABLE SOURCES</small><h3>失效引用 · {invalidMembers.length}</h3></div><span><TriangleAlert size={13}/> 不计入正常内容</span></div>
              <p>来源已从原位置删除、移出当前工作空间或无法读取。关系仍保留以免丢失；这里不会显示失效标题或图像，也不会重建原件。</p>
              <div className="explore-invalid-list">{invalidMembers.map(member => renderMemberRow(member, themeInTrash))}</div>
            </section>}
            {validMembers.length === 0 && invalidMembers.length === 0 ? <EmptyNote icon={<CirclePlus size={34}/>} title={themeInTrash ? "回收站中的主题没有有效内容" : "这个主题正等着第一段内容"} action={!themeInTrash ? <Button onClick={() => openPicker(theme.id)}><Plus size={16}/>添加已有内容</Button> : undefined}>
              不用复制或移动文件。从已有的记录、照片、计划和作品里挑选，它们仍留在原来的地方。
            </EmptyNote> : validMembers.length === 0 ? null : <>
              <div className="explore-section-heading"><div><small>FROM YOUR LIFE</small><h3>从这里开始看</h3></div><span>{validMembers.length} 项直接关联</span></div>
              <div className="explore-overview-grid">{validMembers.slice(0, 6).map(member => {
                const title = memberTitle(member)!;
                const visual = visualFor(member);
                const event = member.kind === "event" ? eventById.get(member.id) : undefined;
                const plan = member.kind === "plan" ? planById.get(member.id) : undefined;
                const work = member.kind === "work" ? workById.get(member.id) : undefined;
                const asset = member.kind === "asset" ? assetById.get(member.id) : undefined;
                const detail = event?.description || plan?.description || (work ? `${work.mode} · ${work.cards.length} 个元素` : asset ? `${assetLabel(asset.kind)} · ${asset.category}` : "");
                const date = event?.date || plan?.startDate || asset?.createdAt.slice(0, 10);
                return <button type="button" className="explore-story-card" key={exploreMemberKey(member)} onClick={() => openMember(member)}>
                  <span className="explore-story-visual">{visual ? (visual.video ? <><ExploreVideoThumb src={visual.src} fallback={<span className={`explore-story-fallback explore-tone-${toneFor(title)}`}><Film size={26}/><small>视频暂时无法预览</small></span>}/><span className="explore-video-chip"><Film size={11}/>视频</span></> : <ExploreMediaImage src={visual.src} alt={title} fallback={<span className={`explore-story-fallback explore-tone-${toneFor(title)}`}><ImageOff size={26}/><small>图片暂时无法显示</small></span>}/>) : <span className={`explore-story-fallback explore-tone-${toneFor(title)}`}>{kindIcon(member.kind, 28, asset?.kind)}</span>}</span>
                  <span className="explore-story-copy"><small>{member.kind === "asset" && asset ? assetLabel(asset.kind) : memberBadge(member.kind)}{date ? ` · ${formatDate(date, "short")}` : ""}</small><strong>{title}</strong><span>{detail || "打开原件查看详情"}</span></span>
                </button>;
              })}</div>
              <div className="explore-view-shortcuts">{EXPLORE_VIEWS.slice(1).map(item => <button type="button" key={item.id} onClick={() => setView(item.id)}><span>{item.id === "time" ? <Clock3 size={18}/> : item.id === "album" ? <Images size={18}/> : item.id === "content" ? <FileText size={18}/> : item.id === "plan" ? <CalendarDays size={18}/> : <LayoutGrid size={18}/>}</span><strong>{item.label}</strong><small>{item.id === "time" ? "按日期回望" : item.id === "album" ? "影像与来源" : item.id === "content" ? "文字与文件" : item.id === "plan" ? "接下来与已完成" : "主题里的作品"}</small><ArrowRight size={15}/></button>)}</div>
            </>}
          </>}
          {view === "time" && (timeRows.length === 0 ? <EmptyNote icon={<Clock3 size={34}/>} title={themeInTrash ? "没有可显示的日期内容" : "还没有带日期的内容"}>{themeInTrash ? "失效来源不会显示标题或日期；恢复主题后，有效的原始记录才会出现在时间线上。" : "把一条记录加入主题后，它会按照真实日期出现在这条时间线上。"}</EmptyNote> :
            <section className="explore-timeline" aria-label="主题时间线">{timeRows.map(event => {
              const media = resolveEventMedia(event, assets, assetUrls);
              const image = media.imageUrl || media.videoUrl;
              return <article className="explore-time-row" key={event.id}>
                <time dateTime={event.date}><strong>{event.date.slice(8, 10)}</strong><span>{formatDate(event.date, "short")}</span></time>
                <span className="explore-time-line"><i/></span>
                <button type="button" className="explore-time-card" onClick={() => void openMember({ kind: "event", id: event.id })}>
                {image && <span className="explore-time-photo"><ExploreMediaImage src={image} alt={event.title} fallback={<span className="explore-time-no-image"><ImageOff size={22}/><small>图片暂时无法显示</small></span>}/>{media.videoUrl && !media.imageUrl && <span className="explore-video-chip"><Film size={11}/>视频</span>}</span>}
                  <span className="explore-time-copy"><small>{event.category || "生活"} · {event.eventType && event.eventType !== "normal" ? "重要事件" : "日记"}</small><strong>{event.title}</strong><span>{event.description || "这条记录没有附加文字。"}</span>{event.tags.length > 0 && <em>{event.tags.slice(0, 4).map(tag => `#${tag}`).join("  ")}</em>}</span>
                  <ArrowUpRight size={17}/>
                </button>
              </article>;
            })}</section>)}
          {view === "album" && (album.length === 0 ? <EmptyNote icon={<Images size={34}/>} title={themeInTrash ? "没有可显示的影像" : "相册还没有影像"} action={!themeInTrash ? <Button onClick={() => openPicker(theme.id)}><Plus size={16}/>选择已有内容</Button> : undefined}>{themeInTrash ? "失效来源不会显示缩略图；恢复主题不会重建已删除的照片或视频。" : "直接加入的照片、视频，以及成员记录带来的影像会按素材去重后出现在这里。"}</EmptyNote> :
            <><div className="explore-section-heading"><div><small>MOMENTS IN THIS THEME</small><h3>影像，留住当时的空气</h3></div><span>{album.length} 张 · 已合并重复来源</span></div><div className="explore-album">{album.map((item, index) => <button type="button" aria-label={`查看完整${item.video ? "视频" : "图片"}：${item.title}`} className={`explore-album-item${index % 5 === 0 ? " is-wide" : ""}`} key={item.key} onClick={() => openMediaPreview(item.member, item.title)}>
              {item.video ? <ExploreVideoThumb src={item.url} fallback={<span className="explore-album-media-failed"><Film size={28}/><small>视频暂时无法预览</small></span>}/> : <ExploreMediaImage src={item.url} alt={item.title} loading="lazy" fallback={<span className="explore-album-media-failed"><ImageOff size={28}/><small>图片暂时无法显示</small></span>}/>}
              <span className="explore-album-shade"/>{item.video && <span className="explore-video-chip explore-album-video-chip"><Film size={12}/>视频</span>}<span className="explore-album-copy"><small>{item.sources.join(" · ")}</small><strong>{item.title}</strong><span>{formatDate(item.date, "short")}</span></span><span className="explore-album-open" aria-hidden="true"><Maximize2 size={15}/></span>
            </button>)}</div></>)}
          {view === "content" && (contentRows.length === 0 ? <EmptyNote icon={<FileText size={34}/>} title={themeInTrash ? "没有可显示的文稿或附件" : "还没有文字与文件"} action={!themeInTrash ? <Button onClick={() => openPicker(theme.id)}><Plus size={16}/>添加已有内容</Button> : undefined}>{themeInTrash ? "失效的文档和附件不会显示原名或预览；恢复主题不会恢复已被删除的原件。" : "日记、事件、文档和附件会保留各自的样子与来源，这里只提供另一种打开方式。"}</EmptyNote> :
            <><div className="explore-section-heading"><div><small>WORDS & FILES</small><h3>文字与文件</h3></div><span>{contentRows.length} 项</span></div><div className="explore-content-list">{contentRows.map(row => <button type="button" className="explore-content-row" key={row.key} onClick={() => openMember(row.member)}>
              <span className="explore-content-kind">{row.label === "日记" ? <BookOpen size={19}/> : row.label === "事件" ? <Sparkles size={19}/> : row.label === "附件" ? <Paperclip size={19}/> : <FileText size={19}/>}</span>
              <span className="explore-content-copy"><span className="explore-content-title"><strong>{row.title}</strong>{row.label !== "日记" && <em>{row.label}</em>}</span><span>{row.description}</span></span><time>{formatDate(row.date, "short")}</time><ArrowUpRight size={16}/>
            </button>)}</div></>)}
          {view === "plan" && (planRows.length === 0 ? <EmptyNote icon={<CalendarClock size={34}/>} title={themeInTrash ? "没有可显示的计划" : "这段时间还没有计划"} action={!themeInTrash ? <Button onClick={() => openPicker(theme.id)}><Plus size={16}/>选择已有计划</Button> : undefined}>{themeInTrash ? "失效来源不会显示计划内容；恢复主题不会重建已删除的重要计划。" : "把已有的截止事项、倒计时、假期或未来事件加进来，就能从这里看见接下来与已经走过的日子。"}</EmptyNote> :
            <div className="explore-plan-groups">{grouping.map(group => { const rows = planRows.filter(row => row.status === group.id); if (!rows.length) return null; return <section className="explore-plan-group" key={group.id} data-plan-group={group.id}>
              <div className="explore-section-heading"><div><h3>{group.title}</h3><small>{group.hint}</small></div><span>{rows.length}</span></div>
              <div className="explore-plan-list">{rows.map(row => <article className="explore-plan-row" key={row.key} data-plan-status={row.status}>
                <time dateTime={row.start}><strong>{formatDate(row.start, "short")}</strong><span>{row.start.slice(0, 4)}{row.end !== row.start ? ` – ${formatDate(row.end, "short")}` : ""}</span></time>
                <div><small>{row.label}</small><strong>{row.title}</strong><p>{row.description}</p></div>
                <Button variant="ghost" size="sm" onClick={() => openMember(row.member)} aria-label={`${memberAction(row.member)}：${row.title}`}>{row.member.kind === "plan" ? "查看" : "打开"}<ArrowUpRight size={14}/></Button>
              </article>)}</div>
            </section>; })}</div>)}
          {view === "canvas" && (workRows.length === 0 ? <EmptyNote icon={<LayoutGrid size={34}/>} title={themeInTrash ? "没有可显示的 Studio 作品" : "主题里还没有作品"} action={!themeInTrash ? <Button onClick={() => navigate("/studio")}>去创作空间</Button> : undefined}>{themeInTrash ? "失效或已删除的作品不会显示名称或预览；恢复主题不会重建原作品。" : "在 Studio 完成的作品可以只读地放进主题。打开后仍回到原作品编辑，移动、删除或修改不会在这里发生。"}</EmptyNote> :
            <><div className="explore-section-heading"><div><small>MADE IN STUDIO</small><h3>从这里长出的作品</h3></div><span>{workRows.length} 件</span></div><div className="explore-work-grid">{workRows.map(work => {
              const photo = work.cards.find(card => card.photo)?.photo;
              return <button type="button" className="explore-work-card" key={work.id} onClick={() => openMember({ kind: "work", id: work.id, collectionId: work.collectionId })}>
                <span className="explore-work-visual" style={{ background: `linear-gradient(145deg, ${work.style.a}33, ${work.style.b}22, ${work.style.bg})` }}>{photo ? <ExploreMediaImage src={photo} alt={`${work.name} 的作品封面`} fallback={<span><ImageOff size={30}/><small>图片暂时无法显示</small></span>}/> : <span><LayoutGrid size={38}/><small>{work.mode}</small></span>}</span>
                <span className="explore-work-copy"><small>{work.mode} · {work.cards.length} 个元素</small><strong>{work.name}</strong><span>在 Studio 打开 <ArrowUpRight size={14}/></span></span>
              </button>;
            })}</div></>)}
        </main>
        <aside className="explore-archive" aria-label="主题档案与关联">
          <div className="explore-preview-card"><span><Sparkles size={16}/>本地保存</span><strong>内容仍属于原来的地方。</strong><p>恢复主题不会重建已删除原件。<ExploreStorageNote/></p></div>
          <div className="explore-archive-card"><h3>主题档案</h3><dl><div><dt><BookOpen size={14}/>记录</dt><dd>{liveCounts.event}</dd></div><div><dt><ImageIcon size={14}/>素材</dt><dd>{liveCounts.asset}</dd></div><div><dt><ListChecks size={14}/>计划</dt><dd>{liveCounts.plan}</dd></div><div><dt><LayoutGrid size={14}/>作品</dt><dd>{liveCounts.work}</dd></div></dl><p><span>主题范围</span>{workspace?.name ?? "当前工作空间"}</p>{validMembers.length > 0 && <div className="explore-direct-members"><h4>直接成员 · {validMembers.length}</h4>{validMembers.map(member => renderMemberRow(member, themeInTrash))}</div>}</div>
          {!themeInTrash && <button type="button" className="explore-manage-link" onClick={() => openPicker(theme.id)}><CirclePlus size={16}/>继续添加已有内容<ArrowRight size={15}/></button>}
        </aside>
      </div>
    </div>
    {editor && <ThemeEditor key={`${editor.mode}-${editor.themeId ?? "new"}`} mode={editor.mode} theme={editor.themeId ? themes.find(item => item.id === editor.themeId) : undefined} coverChoices={coverChoices} onClose={() => setEditor(null)} onSave={saveTheme}/>}
    {deleting && <DeleteThemeDialog theme={themes.find(item => item.id === deleting)} onCancel={() => setDeleting(null)} onConfirm={deleteTheme}/>}
    {purging && <DeleteThemeDialog theme={themes.find(item => item.id === purging)} permanent onCancel={() => setPurging(null)} onConfirm={purgeTheme}/>}
    {pickerTheme && <ContentPicker theme={pickerTheme} candidates={visibleCandidates} allCandidates={pickerCandidates} currentKeys={currentPickKeys} picks={picks} query={pickerQuery} onQuery={setPickerQuery} tab={pickerTab} onTab={setPickerTab} onToggle={togglePick} onCancel={closePicker} onSubmit={submitPicks} busy={pickerBusy} error={pickerError}/>}
    {planId && planById.has(planId) && <ImportantEventsDialog open initialEventId={planId} onOpenChange={open => { if (!open) setPlanId(null); }}/>}
    {previewMedia && <MediaLightbox media={previewMedia} onClose={() => setPreviewMedia(null)} onOpenOrigin={() => { const member = previewMedia.member; setPreviewMedia(null); void openMember(member); }}/>}
  </div>;
}

function ThemeEditor({ mode, theme, coverChoices, onClose, onSave }: {
  mode: "create" | "edit"; theme?: ExploreTheme;
  coverChoices: Array<{ member: ExploreMember; title: string; visual: Visual }>;
  onClose: () => void; onSave: (input: { name: string; description: string; cover?: ExploreMember }) => Promise<void>;
}) {
  const [name, setName] = useState(theme?.name ?? "");
  const [description, setDescription] = useState(theme?.description ?? "");
  const [coverKey, setCoverKey] = useState(() => {
    const key = theme?.cover ? exploreMemberKey(theme.cover) : "";
    return key && coverChoices.some(choice => exploreMemberKey(choice.member) === key) ? key : "";
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) { setError("请先给主题起一个名字。"); return; }
    const cover = coverChoices.find(choice => exploreMemberKey(choice.member) === coverKey)?.member;
    setBusy(true); setError("");
    try {
      await onSave({ name: name.trim(), description: description.trim(), cover });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="home-surface explore-dialog explore-theme-editor" data-theme-saving={busy ? "true" : "false"}>
      <DialogTitle>{mode === "create" ? "新建一个生活主题" : "编辑主题"}</DialogTitle>
      <DialogDescription>{mode === "create" ? "先写下想围绕什么看生活，之后可以从已有内容里慢慢添进来。" : "只调整主题的名称、介绍与封面引用，原件和成员保持不变。"}</DialogDescription>
      <form onSubmit={submit} className="explore-form">
        <label><span>主题名称 <em>必填</em></span><input autoFocus data-theme-name value={name} maxLength={40} disabled={busy} onChange={event => { setName(event.target.value); if (error) setError(""); }} placeholder="例如：周末去看海"/><small>{name.length}/40</small></label>
        {error && <p className="explore-form-error" role="alert">{error}</p>}
        <label><span>主题介绍 <small>可选</small></span><textarea data-theme-description value={description} maxLength={180} rows={3} disabled={busy} onChange={event => setDescription(event.target.value)} placeholder="想从哪些片刻、问题或感受出发？"/><small>{description.length}/180</small></label>
        <fieldset className="explore-cover-picker"><legend>封面 <small>从已有的真实影像中选择，可暂不设置</small></legend>
          <div className="explore-cover-options">
            <button type="button" disabled={busy} aria-pressed={coverKey === ""} className="explore-cover-choice explore-cover-none" onClick={() => setCoverKey("")}><Sparkles size={20}/><span>自然色</span></button>
            {coverChoices.map(choice => <button type="button" disabled={busy} key={exploreMemberKey(choice.member)} data-cover-choice={exploreMemberKey(choice.member)} aria-pressed={coverKey === exploreMemberKey(choice.member)} className="explore-cover-choice" title={`${choice.title}${choice.visual.video ? " · 视频" : ""}`} onClick={() => setCoverKey(exploreMemberKey(choice.member))}>{choice.visual.video ? <><ExploreVideoThumb className="explore-cover-choice-video" src={choice.visual.src}/><span className="explore-cover-choice-type"><Film size={11}/>视频</span></> : <ExploreMediaImage src={choice.visual.src} alt={choice.title} compact/>}{coverKey === exploreMemberKey(choice.member) && <span className="explore-cover-check"><Check size={14}/></span>}</button>)}
          </div>
        </fieldset>
        <p className="explore-form-note"><Sparkles size={14}/>主题保存到本机，不改动原件。<ExploreStorageNote/></p>
        <DialogFooter className="explore-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>取消</Button><Button type="submit" data-save-theme disabled={busy}>{busy ? "正在保存…" : mode === "create" ? "创建主题" : "保存修改"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function DeleteThemeDialog({ theme, permanent = false, onCancel, onConfirm }: { theme?: ExploreTheme; permanent?: boolean; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!theme) return null;
  const counts = exploreThemeCounts(theme);
  async function confirm() {
    if (busy) return;
    setBusy(true); setError("");
    try { await onConfirm(); } catch (reason) { setError(messageOf(reason)); } finally { setBusy(false); }
  }
  const close = () => { if (!busy) onCancel(); };
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="home-surface explore-dialog explore-delete-dialog" data-delete-mode={permanent ? "purge" : "trash"} data-delete-busy={busy ? "true" : "false"}>
      <DialogTitle>{permanent ? "永久删除这个主题？" : "把这个主题移入回收站？"}</DialogTitle>
      <DialogDescription>{permanent ? <>将永久移除「{theme.name}」及其 {counts.total} 条直接成员关系，只留下不可恢复的脱敏墓碑。此操作不能撤销。</> : <>将「{theme.name}」移入回收站，{counts.total} 条直接成员关系随主题保留；恢复主题时，原先有效且未移出的成员会一起回来。</>}</DialogDescription>
      <div className="explore-delete-safety"><CheckCircle2 size={18}/><div><strong>原始内容不会被删除</strong><p>只改变主题和关联本身。记录、照片、计划与作品留在原位置；已失效的引用不会因恢复主题而重建。</p><p><ExploreStorageNote/></p></div></div>
      {error && <p className="explore-dialog-error" role="alert">{error}</p>}
      <DialogFooter className="explore-dialog-footer"><Button variant="secondary" disabled={busy} onClick={onCancel}>保留主题</Button><Button variant="destructive" disabled={busy} data-confirm-delete-theme={!permanent ? "" : undefined} data-confirm-purge-theme={permanent ? "" : undefined} onClick={() => void confirm()}><Trash2 size={15}/>{busy ? "正在处理…" : permanent ? "永久删除" : "移入回收站"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function ContentPicker({ theme, candidates, allCandidates, currentKeys, picks, query, onQuery, tab, onTab, onToggle, onCancel, onSubmit, busy, error }: {
  theme: ExploreTheme; candidates: PickerCandidate[]; allCandidates: PickerCandidate[]; currentKeys: Set<string>; picks: Set<string>; query: string; onQuery: (value: string) => void; tab: PickerTab; onTab: (tab: PickerTab) => void; onToggle: (key: string) => void; onCancel: () => void; onSubmit: () => Promise<void>; busy: boolean; error: string;
}) {
  const tabs: Array<{ id: PickerTab; label: string }> = [{ id: "all", label: "全部" }, { id: "event", label: "记录" }, { id: "asset", label: "素材" }, { id: "plan", label: "计划" }, { id: "work", label: "作品" }];
  const counts = { all: allCandidates.length, event: allCandidates.filter(item => item.tab === "event").length, asset: allCandidates.filter(item => item.tab === "asset").length, plan: allCandidates.filter(item => item.tab === "plan").length, work: allCandidates.filter(item => item.tab === "work").length };
  const staged = allCandidates.filter(candidate => picks.has(candidate.key));
  const resultCounts = { event: staged.filter(item => item.tab === "event").length, asset: staged.filter(item => item.tab === "asset").length, plan: staged.filter(item => item.tab === "plan").length, work: staged.filter(item => item.tab === "work").length };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onCancel(); }}>
    <DialogContent className="home-surface explore-dialog explore-picker" data-explore-picker data-picker-busy={busy ? "true" : "false"}
      onOpenAutoFocus={event => { if (shortLandscape()) event.preventDefault(); }}>
      <div className="explore-picker-head"><div><DialogTitle>把已有内容放进「{theme.name}」</DialogTitle><DialogDescription>选择后先预览，再确认加入。原件不会被移动或复制；已加入的内容保持唯一。全局素材与全局计划仅在明确选择后加入。</DialogDescription></div></div>
      <div className="explore-picker-tools"><label className="explore-search"><Search size={17}/><input autoFocus={!shortLandscape()} aria-label="查找要加入的内容" value={query} disabled={busy} inputMode="search" enterKeyHint="search" placeholder="查找记录、照片、计划或作品…" onChange={event => onQuery(event.target.value)}/>{query && <button type="button" aria-label="清空内容搜索" disabled={busy} onClick={() => onQuery("")}><X size={15}/></button>}</label><div className="explore-picker-tabs" aria-label="内容类型">{tabs.map(item => <button type="button" disabled={busy} key={item.id} aria-pressed={tab === item.id} onClick={() => onTab(item.id)}>{item.label}<span>{counts[item.id]}</span></button>)}</div></div>
      <div className="explore-picker-body">
        <div className="explore-picker-list" aria-label="可选择的内容">
          {candidates.length === 0 ? <EmptyNote icon={<SearchX size={28}/>} title="这里没有可选内容">{allCandidates.length === 0 ? "目前还没有已有内容。先在首页、记录、资料库或 Studio 里添加原件，再回来把它们放进主题。" : "换个类型或清空搜索词，看看其他已有内容。"}</EmptyNote> :
            candidates.map(candidate => { const already = currentKeys.has(candidate.key); const checked = picks.has(candidate.key); return <button type="button" key={candidate.key} data-picker-item={candidate.key} data-already={already ? "true" : "false"} aria-pressed={checked} disabled={already || busy} className="explore-pick-row" onClick={() => onToggle(candidate.key)}>
              <span className="explore-pick-check">{already ? <Check size={15}/> : checked ? <Check size={15}/> : null}</span>
              <span className="explore-pick-thumb">{candidate.visual ? (candidate.visual.video ? <ExploreVideoThumb src={candidate.visual.src} fallback={<Film size={19}/>}/> : <ExploreMediaImage src={candidate.visual.src} alt="" compact/>) : kindIcon(candidate.tab, 19, candidate.assetKind)}</span>
              <span className="explore-pick-copy"><strong>{candidate.title}</strong><small>{candidate.kindLabel} · {candidate.subtitle}</small></span>
              {already && <em>已加入</em>}
            </button>;
            })}
        </div>
        <aside className="explore-pick-summary" aria-label="加入主题前预览">
          <small><Sparkles size={14}/> 加入前预览</small><h3>{staged.length === 0 ? "从左侧挑选内容" : `将把 ${staged.length} 项加入主题`}</h3>
          {staged.length === 0 ? <p>选择后不会立即提交。这里会显示将要加入的内容；关闭或取消都不会改变主题。</p> : <>
            <div className="explore-pick-totals">{resultCounts.event > 0 && <span>{resultCounts.event} 条记录</span>}{resultCounts.asset > 0 && <span>{resultCounts.asset} 份素材</span>}{resultCounts.plan > 0 && <span>{resultCounts.plan} 个计划</span>}{resultCounts.work > 0 && <span>{resultCounts.work} 件作品</span>}</div>
            <ul>{staged.slice(0, 8).map(item => <li key={item.key}>{kindIcon(item.tab, 14)}<span>{item.title}</span></li>)}{staged.length > 8 && <li>还有 {staged.length - 8} 项…</li>}</ul>
            <p>这些内容不会离开原位置；确认后才会写入本机主题，之后可从本主题移出。</p>
          </>}
        </aside>
      </div>
      {error && <p className="explore-dialog-error explore-picker-error" role="alert">{error}</p>}
      <DialogFooter className="explore-dialog-footer explore-picker-footer"><Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>取消</Button><Button type="button" data-confirm-add disabled={staged.length === 0 || busy} onClick={() => void onSubmit()}><Plus size={15}/>{busy ? "正在保存…" : staged.length > 0 ? `加入主题 · ${staged.length}` : "选择要加入的内容"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function MediaLightbox({ media, onClose, onOpenOrigin }: { media: MediaPreview; onClose: () => void; onOpenOrigin: () => void }) {
  const [videoFailed, setVideoFailed] = useState(false);
  useEffect(() => { setVideoFailed(false); }, [media.src]);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="home-surface explore-dialog explore-lightbox" data-explore-lightbox data-media-kind={media.video ? "video" : "image"}>
      <DialogTitle className="sr-only">查看完整内容：{media.title}</DialogTitle>
      <DialogDescription className="sr-only">完整显示原始照片或视频预览，不裁切或复制文件。可关闭返回主题，或打开原位置。</DialogDescription>
      <div className="explore-lightbox-stage">
        {media.video ? (videoFailed
          ? <div className="explore-lightbox-fallback"><Film size={42}/><strong>视频暂时无法预览</strong><span>原文件可能已不可读取；这里不会重建或替换原件。</span></div>
          : <video key={media.src} data-lightbox-media src={media.src} controls playsInline preload="metadata" onError={() => setVideoFailed(true)}/>)
          : <ExploreMediaImage key={media.src} className="explore-lightbox-image" src={media.src} alt={media.title} loading="eager"/>}
      </div>
      <footer className="explore-lightbox-footer"><div><small><Maximize2 size={12}/> {media.video ? "完整视频预览" : "完整图片预览"}</small><strong>{media.title}</strong></div><Button type="button" variant="secondary" data-lightbox-open-origin onClick={onOpenOrigin}>打开原位置<ArrowUpRight size={15}/></Button></footer>
    </DialogContent>
  </Dialog>;
}
