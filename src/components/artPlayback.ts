import { eventPolicy } from "../lib/eventPolicy";
import { playbackOriginal } from "../lib/memory/session";
import type { ArtItem, ArtNode } from "../lib/axisArt";
import { memoryWeekRange } from "../lib/memoryPlayback";
import { filterPresentationEvents } from "../lib/presentationSchemes";
import { resolveEventMedia } from "../features/timeline/eventMedia";
import type { AssetRecord, ImportantEventRecord, PresentationDisplayConfig, PresentationRecord, TimelineEvent } from "../types";

export type ArtContent = PresentationDisplayConfig["content"];

function withoutAsset<T extends Partial<ArtNode>>(node: T) {
  const { asset: _asset, ...style } = node;
  return style;
}

/** Rendering only. Keep the original scheme intact for editing and saving. */
export function safeArtPresentation(p: PresentationRecord): PresentationRecord {
  const display = p.display;
  if (display?.content.showImages !== false) return p;
  const { art, background } = display;
  if (!art && background.type !== "image") return p;
  return { ...p, display: {
    ...display,
    background: background.type === "image" ? { type: "theme" } : background,
    art: art && {
      ...art, photo: "", node: withoutAsset(art.node),
      overrides: Object.fromEntries(Object.entries(art.overrides).map(([id, node]) => [id, withoutAsset(node)])),
    },
  } };
}

interface Sources {
  events: TimelineEvent[];
  important: ImportantEventRecord[];
  collection: string;
  assets: AssetRecord[];
  urls: Record<string, string>;
  people: { id: string; avatar?: string }[];
  content?: ArtContent;
  today: string;
}

type PlaybackItem = ArtItem & { reminderId?: string };

/** The design-only list never joins the historical playback plan. */
export function artPlaybackItems({ events, important, collection, assets, urls, people, content, today }: Sources,
  scope: "history" | "futureDesign" = "history") {
  const images = content?.showImages !== false;
  const descriptions = content?.showDescription !== false;
  const inScope = (day: string) => (scope === "futureDesign" ? day > today : day <= today) && memoryWeekRange(day) !== null;
  const items = new Map<string, PlaybackItem>();
  const covers = images ? new Map(assets.map(a => [a.id, a])) : undefined;
  const avatars = images ? new Map(people.map(p => [p.id, p.avatar])) : undefined;
  for (const e of filterPresentationEvents(events, content)) {
    if (e.collectionId !== collection || !inScope(e.date) || items.has(e.id)) continue;
    const eligibility = eventPolicy(e,today);
    if (scope === "futureDesign" ? !eligibility.daily : !eligibility.history) continue;
    const item: ArtItem = {
      id: e.id, title: e.title, date: e.date, note: descriptions ? e.description : "",
      type: e.eventType || "normal", important: ["anniversary", "milestone", "memory"].includes(e.eventType || ""),
      mood: e.mood?.valence, done: e.specialConfig?.completed,
    };
    if (images) {
      // An expired explicit cover must not revive a different fallback image.
      const cover = e.coverAssetId && covers?.get(e.coverAssetId);
      if (!e.coverAssetId || cover && cover.kind === "image" && (scope === "futureDesign" || playbackOriginal(cover,today))) {
        item.photo = resolveEventMedia(e, cover ? [cover] : [], urls).imageUrl;
      }
      item.person = e.personId;
      item.avatar = e.personId ? avatars?.get(e.personId) : undefined;
    }
    if (item.title.trim() || item.note.trim() || item.photo) items.set(e.id, item);
  }
  for (const e of important) {
    if (!inScope(e.startDate)) continue;
    // Reminders and events use separate ID spaces, including restored old records.
    let id = e.id;
    while (items.has(id)) id = "important:" + id;
    const note = descriptions ? e.description : "";
    if (e.title.trim() || note.trim()) {
      items.set(id, { id, reminderId: e.id, title: e.title, date: e.startDate, type: e.kind, note, important: true });
    }
  }
  return [...items.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type BoardPlaybackItem = ArtItem & {source?: {type:string; id:string}; planned?:boolean};

// Studio includes independent, sometimes undated art alongside event references.
// A cached card must never make a revoked or missing event playable again.
export function boardHistory(items: BoardPlaybackItem[], history: TimelineEvent[], assets: AssetRecord[], today: string) {
  const records = new Map(history.filter(e => eventPolicy(e,today).history).map(e=>[e.id,e]));
  const photos = new Map(assets.filter(a=>playbackOriginal(a,today)).map(a=>[a.id,a]));
  return items.flatMap(item => {
    if (item.planned || item.date && (item.date > today || !memoryWeekRange(item.date))) return [];
    if (item.source?.type === "asset" && !photos.has(item.source.id)) return [];
    if (item.source?.type !== "event") return [item];
    const e = records.get(item.source.id);
    if (!e) return [];
    return [{...item,date:e.date,photo:e.coverAssetId && !photos.has(e.coverAssetId) ? undefined : item.photo}];
  });
}

/** Keep every event in the frame, but show a shared cover just once in its collage. */
export function collagePhotos(items: Iterable<ArtItem>) {
  const photos = new Map<string, ArtItem>();
  for (const item of items) if (item.photo && !photos.has(item.photo)) photos.set(item.photo, item);
  return [...photos.values()];
}
