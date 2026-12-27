import type { CSSProperties } from "react";
import type {
  MemoryLayout, RopeStyle,
  PresentationBackgroundStyle,
  PresentationDisplayConfig,
  PresentationLayout,
  PresentationPreset,
  PresentationRecord,
  TimelineEvent,
} from "../types";
import { preset as artPreset, themes, type Art } from "./axisArt";
import { canvasThemes } from "../presentations";

export const PRESENTATION_PRESETS: Array<{ id: PresentationPreset; label: string; description: string }> = [
  { id: "modern", label: "简约现代", description: "克制的留白、干净线条与清晰卡片" },
  { id: "magazine", label: "杂志编辑", description: "衬线标题、纸张底色与画报式排版" },
  { id: "album", label: "照片纪念册", description: "暖色相纸、圆角照片与柔和阴影" },
  { id: "journal", label: "时间记录", description: "紧凑记录、冷静配色与细刻度" },
  { id: "art", label: "艺术轴", description: "渐变轨迹、个性节点与沉浸播放" },
  { id: "custom", label: "自定义主题", description: "保留当前视觉，自由组合下面的参数" },
];

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value: unknown): value is string => typeof value === "string" && HEX_COLOR.test(value);

const numberIn = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;

function ropeStyle(s?: Partial<RopeStyle>): RopeStyle {
  return {
    color: isHexColor(s?.color) ? s.color : "",
    weight: numberIn(s?.weight, 1, 9, 3),
    bend: numberIn(s?.bend, 0, 20, 14),
    opacity: numberIn(s?.opacity, 15, 100, 92),
    clip: s?.clip === "metal" || s?.clip === "simple" || s?.clip === "none" ? s.clip : "wood",
    clipSize: numberIn(s?.clipSize, 60, 130, 95),
    clipColor: isHexColor(s?.clipColor) ? s.clipColor : "#c9975f",
  };
}

export function memoryLayout(mode: MemoryLayout["mode"], raw?: Partial<MemoryLayout>): MemoryLayout {
  const rows: MemoryLayout["rows"] = {};
  for (const [key, patch] of Object.entries(raw?.rows ?? {})) {
    if (!/^(year|type|sequence):/.test(key) || !patch || typeof patch !== "object") continue;
    const safe = ropeStyle(patch);
    rows[key] = Object.fromEntries(Object.entries(safe).filter(([k]) => Object.hasOwnProperty.call(patch, k)));
  }
  return {
    mode, rule: raw?.rule === "strict" || raw?.rule === "even" ? raw.rule : mode === "bottom" ? "strict" : "even",
    group: raw?.group === "type" || raw?.group === "sequence" ? raw.group : "year",
    linked: raw?.linked === true, size: numberIn(raw?.size, 65, 135, 100),
    gap: numberIn(raw?.gap, 16, 120, 46), rim: numberIn(raw?.rim, 3, 18, 9),
    tilt: numberIn(raw?.tilt, 0, 5, 3), rowGap: numberIn(raw?.rowGap, 20, 105, 38),
    links: raw?.links === "solid" || raw?.links === "none" ? raw.links : "dashed",
    years: raw?.years !== false, highlight: raw?.highlight !== false,
    includeImportant: raw?.includeImportant === true, includeUnplaced: raw?.includeUnplaced === true,
    rope: ropeStyle(raw?.rope), rows,
  };
}

export function defaultDisplay(record: PresentationRecord, fallbackLayout: PresentationLayout = "horizontal"): PresentationDisplayConfig {
  const outline = record.cardStyle === "outline";
  const editorial = record.cardStyle === "editorial";
  return {
    version: 1,
    ...(record.display?.memory ? { memory: record.display.memory } : {}),
    preset: "custom",
    layout: fallbackLayout,
    background: { type: "theme" },
    axis: { color: "", thickness: 6, nodeStyle: "circle", tickStyle: "full", todayStyle: "pill" },
    card: { background: "", border: outline ? "subtle" : "none", gap: editorial ? 16 : 12, density: record.density, radius: record.radius, shadow: record.shadow },
    image: { ratio: "auto", size: "medium", fit: "auto", radius: Math.max(0, record.radius - 4), density: record.density },
    content: { categoryMode: "all", categoryIds: [], eventMode: "all", eventIds: [], showDescription: true, showDate: true, showImages: true },
  };
}

function validBackground(value: PresentationBackgroundStyle | undefined): PresentationBackgroundStyle {
  if (!value) return { type: "theme" };
  if (value.type === "solid" && isHexColor(value.color)) return { type: "solid", color: value.color };
  if (value.type === "gradient" && isHexColor(value.from) && isHexColor(value.to)) {
    return { type: "gradient", from: value.from, to: value.to, angle: Math.max(0, Math.min(360, Number.isFinite(value.angle) ? value.angle : 135)) };
  }
  if (value.type === "image" && typeof value.imageAssetId === "string" && value.imageAssetId) {
    return { type: "image", imageAssetId: value.imageAssetId, overlay: Math.max(0, Math.min(0.8, Number.isFinite(value.overlay) ? value.overlay : 0.25)) };
  }
  return { type: "theme" };
}

/** Resolve old records and new drafts into one complete, versioned shape. Never mutates input. */
export function normalizePresentation(record: PresentationRecord, fallbackLayout: PresentationLayout = "horizontal"): PresentationRecord {
  const base = defaultDisplay(record, fallbackLayout);
  const candidate = record.display;
  let background = validBackground(candidate?.background);
  if (candidate?.background?.type === "theme") background = { type: "theme" };
  const axis = candidate?.axis;
  const card = candidate?.card;
  const image = candidate?.image;
  const content = candidate?.content;
  const art = candidate?.preset === "art" ? candidate.art : undefined;
  const validArt = art && themes[art.theme] && art.node && art.overrides &&
    Array.isArray(art.points) && art.points.length >= 2 && Array.isArray(art.tracks) &&
    Array.isArray(art.stops) && art.stops.length >= 2 && art.stops.every(stop => isHexColor(stop?.color));
  const memory = candidate?.memory;
  const display: PresentationDisplayConfig = {
    ...(memory && ["single", "wall", "bottom"].includes(memory.mode) ? { memory: memoryLayout(memory.mode, memory) } : {}),
    ...(candidate?.preset === "art" ? { art: validArt ? art : artPreset(4) } : {}),
    version: 1,
    preset: candidate?.preset && PRESENTATION_PRESETS.some(item => item.id === candidate.preset) ? candidate.preset : base.preset,
    layout: candidate?.layout === "vertical" || candidate?.layout === "horizontal" ? candidate.layout : fallbackLayout,
    background,
    axis: {
      color: isHexColor(axis?.color) ? axis.color : "",
      thickness: Math.max(1, Math.min(art ? 36 : 24, Math.round(axis?.thickness ?? base.axis.thickness))),
      nodeStyle: axis?.nodeStyle === "ring" || axis?.nodeStyle === "diamond" ? axis.nodeStyle : "circle",
      tickStyle: axis?.tickStyle === "short" || axis?.tickStyle === "minimal" ? axis.tickStyle : "full",
      todayStyle: axis?.todayStyle === "line" || axis?.todayStyle === "hidden" ? axis.todayStyle : "pill",
    },
    card: {
      background: isHexColor(card?.background) ? card.background : "",
      border: card?.border === "subtle" || card?.border === "strong" ? card.border : base.card.border,
      gap: Math.max(4, Math.min(40, Math.round(card?.gap ?? base.card.gap))),
      density: card?.density === "compact" || card?.density === "airy" ? card.density : card?.density === "balanced" ? "balanced" : base.card.density,
      radius: Math.max(0, Math.min(32, Math.round(card?.radius ?? base.card.radius))),
      shadow: card?.shadow === "none" || card?.shadow === "soft" || card?.shadow === "strong" ? card.shadow : base.card.shadow,
    },
    image: {
      ratio: image?.ratio === "square" || image?.ratio === "landscape" || image?.ratio === "portrait" ? image.ratio : "auto",
      size: image?.size === "small" || image?.size === "large" ? image.size : "medium",
      fit: image?.fit === "contain" || image?.fit === "cover" ? image.fit : "auto",
      radius: Math.max(0, Math.min(48, Math.round(image?.radius ?? base.image.radius))),
      density: image?.density === "compact" || image?.density === "airy" ? image.density : image?.density === "balanced" ? "balanced" : base.image.density,
    },
    content: {
      categoryMode: content?.categoryMode === "include" || content?.categoryMode === "exclude" ? content.categoryMode : "all",
      categoryIds: Array.isArray(content?.categoryIds) ? [...new Set(content.categoryIds.filter(id => typeof id === "string"))] : [],
      eventMode: content?.eventMode === "include" || content?.eventMode === "exclude" ? content.eventMode : "all",
      eventIds: Array.isArray(content?.eventIds) ? [...new Set(content.eventIds.filter(id => typeof id === "string"))] : [],
      showDescription: content?.showDescription !== false,
      showDate: content?.showDate !== false,
      showImages: content?.showImages !== false,
    },
  };
  return {
    ...record,
    radius: display.card.radius,
    shadow: display.card.shadow,
    density: display.card.density,
    display,
  };
}

export function presentationAvailableFor(record: PresentationRecord, collectionId: string, timelineViewId: string) {
  if (record.builtIn) return true;
  if (record.collectionId && record.collectionId !== collectionId) return false;
  if (record.timelineViewId && record.timelineViewId !== timelineViewId) return false;
  return true;
}

export function presentationsForTimeline(presentations: PresentationRecord[], collectionId: string, timelineViewId: string) {
  return presentations.filter(item => presentationAvailableFor(item, collectionId, timelineViewId));
}

export function resolvePresentationForTimeline(presentations: PresentationRecord[], activeId: string, defaults: Record<string, string>, collectionId: string, timelineViewId: string) {
  const available = presentationsForTimeline(presentations, collectionId, timelineViewId);
  return available.find(item => item.id === activeId)
    ?? available.find(item => item.id === defaults[collectionId])
    ?? available[0]
    ?? presentations[0];
}

/** Content rules only filter the rendering list; the input array/events are never changed. */
export function filterPresentationEvents<T extends Pick<TimelineEvent, "id" | "categoryId">>(events: T[], rules: PresentationDisplayConfig["content"] | undefined): T[] {
  if (!rules) return events;
  const categoryIds = new Set(rules.categoryIds);
  const eventIds = new Set(rules.eventIds);
  return events.filter(event => {
    if (rules.eventMode === "include" && !eventIds.has(event.id)) return false;
    if (rules.eventMode === "exclude" && eventIds.has(event.id)) return false;
    const inCategory = !!event.categoryId && categoryIds.has(event.categoryId);
    if (rules.categoryMode === "include" && !inCategory) return false;
    if (rules.categoryMode === "exclude" && inCategory) return false;
    return true;
  });
}

export function presentationBackgroundStyle(record: PresentationRecord, dark: boolean, assetUrls: Record<string, string>): CSSProperties {
  const fallback = canvasThemes[record.theme as keyof typeof canvasThemes]?.[dark ? "dark" : "light"] ?? canvasThemes.rainbow[dark ? "dark" : "light"];
  const background = record.display?.background ?? { type: "theme" };
  if (background.type === "solid" && isHexColor(background.color)) return { backgroundColor: background.color, backgroundImage: "none" };
  if (background.type === "gradient" && isHexColor(background.from) && isHexColor(background.to)) {
    return { backgroundImage: `linear-gradient(${background.angle ?? 135}deg, ${background.from}, ${background.to})` };
  }
  if (background.type === "image" && background.imageAssetId) {
    const url = assetUrls[background.imageAssetId];
    if (url) return {
      backgroundColor: fallback,
      backgroundImage: `linear-gradient(rgba(255,255,255,${background.overlay ?? 0}),rgba(255,255,255,${background.overlay ?? 0})), url(${JSON.stringify(url)})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
    };
  }
  return { backgroundColor: fallback, backgroundImage: "none" };
}

export function presentationSwatch(record: PresentationRecord): CSSProperties {
  if (record.display?.art) return { background: "linear-gradient(120deg," + record.display.art.stops.map(s => s.color).join(",") + ")" };
  const background = record.display?.background;
  if (background?.type === "solid") return { background: background.color };
  if (background?.type === "gradient") return { background: `linear-gradient(${background.angle ?? 135}deg, ${background.from}, ${background.to})` };
  if (background?.type === "image") return { background: `linear-gradient(135deg, ${record.accentColor}, #f5f1e8)` };
  const theme = canvasThemes[record.theme as keyof typeof canvasThemes] ?? canvasThemes.rainbow;
  return { background: `linear-gradient(135deg, ${theme.light}, ${record.accentColor})` };
}

export function applyAxisArt(record: PresentationRecord, art: Art, layout: PresentationLayout) {
  const next = normalizePresentation(record, layout);
  const display = next.display!;
  display.preset = "art";
  display.art = structuredClone(art);
  display.axis = { ...display.axis, color: "", thickness: art.width,
    nodeStyle: art.node.marker === 1 ? "diamond" : "circle" };
  display.background = art.photo ? { type: "image", imageAssetId: art.photo, overlay: 0 }
    : { type: "solid", color: art.bg };
  return next;
}

export function applyPresentationPreset(record: PresentationRecord, preset: PresentationPreset, fallbackLayout: PresentationLayout = "horizontal"): PresentationRecord {
  if (preset === "art") return applyAxisArt(record, record.display?.art ?? artPreset(4), fallbackLayout);
  if (preset === "custom") return normalizePresentation({ ...record, display: { ...normalizePresentation(record, fallbackLayout).display!, preset: "custom" } }, fallbackLayout);
  const layout = record.display?.layout ?? fallbackLayout;
  const shared = { id: record.id, name: record.name, builtIn: record.builtIn, createdAt: record.createdAt, updatedAt: new Date().toISOString(), collectionId: record.collectionId, timelineViewId: record.timelineViewId };
  if (preset === "modern") {
    return normalizePresentation({ ...shared, theme: "ocean", cardStyle: "outline", accentColor: "#3568c9", fontFamily: "sans", density: "balanced", radius: 14, shadow: "none", display: { ...defaultDisplay(record, layout), preset, layout, background: { type: "theme" }, axis: { color: "#2f6f8f", thickness: 4, nodeStyle: "circle", tickStyle: "short", todayStyle: "pill" }, card: { background: "#ffffff", border: "subtle", gap: 12, density: "balanced", radius: 14, shadow: "none" }, image: { ratio: "auto", size: "medium", fit: "cover", radius: 9, density: "balanced" } } }, layout);
  }
  if (preset === "magazine") {
    return normalizePresentation({ ...shared, theme: "forest", cardStyle: "editorial", accentColor: "#6b5141", fontFamily: "editorial", density: "balanced", radius: 4, shadow: "soft", display: { ...defaultDisplay(record, layout), preset, layout, background: { type: "solid", color: "#f3eee3" }, axis: { color: "#6b5141", thickness: 3, nodeStyle: "diamond", tickStyle: "minimal", todayStyle: "line" }, card: { background: "#fbf8f0", border: "subtle", gap: 16, density: "balanced", radius: 4, shadow: "soft" }, image: { ratio: "landscape", size: "large", fit: "cover", radius: 3, density: "airy" } } }, layout);
  }
  if (preset === "album") {
    return normalizePresentation({ ...shared, theme: "sunset", cardStyle: "elevated", accentColor: "#b5664f", fontFamily: "rounded", density: "airy", radius: 20, shadow: "strong", display: { ...defaultDisplay(record, layout), preset, layout, background: { type: "gradient", from: "#fff8f0", to: "#f4d9c7", angle: 140 }, axis: { color: "#c17d65", thickness: 8, nodeStyle: "ring", tickStyle: "full", todayStyle: "pill" }, card: { background: "#fffdf9", border: "none", gap: 18, density: "airy", radius: 20, shadow: "strong" }, image: { ratio: "square", size: "large", fit: "cover", radius: 16, density: "airy" } } }, layout);
  }
  return normalizePresentation({ ...shared, theme: "mono", cardStyle: "outline", accentColor: "#475569", fontFamily: "sans", density: "compact", radius: 6, shadow: "none", display: { ...defaultDisplay(record, layout), preset: "journal", layout, background: { type: "solid", color: "#f5f4ef" }, axis: { color: "#475569", thickness: 2, nodeStyle: "circle", tickStyle: "minimal", todayStyle: "line" }, card: { background: "#ffffff", border: "subtle", gap: 9, density: "compact", radius: 6, shadow: "none" }, image: { ratio: "portrait", size: "small", fit: "contain", radius: 4, density: "compact" } } }, layout);
}

export function blankPresentation(name: string, layout: PresentationLayout, collectionId: string, timelineViewId: string): PresentationRecord {
  const now = new Date().toISOString();
  const seed: PresentationRecord = { id: "draft", name, builtIn: false, theme: "ocean", cardStyle: "elevated", accentColor: "#3568c9", fontFamily: "sans", density: "balanced", radius: 14, shadow: "soft", createdAt: now, updatedAt: now, collectionId, timelineViewId };
  return normalizePresentation({ ...seed, display: defaultDisplay(seed, layout) }, layout);
}
