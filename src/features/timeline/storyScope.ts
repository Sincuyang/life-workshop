import type { AssetReference, CollectionRecord, TimelineEvent, TimelineViewRecord } from "../../types";
import type { MediaAsset, TimelineEventLink } from "../../lib/memory/schema";
import { resolveEventMedia } from "./eventMedia";

export type StoryFilters = {
  keyword: string; category: string; person: string; start: string; end: string; view: string; scheme: string;
};
export const clearFilters: StoryFilters = { keyword:"", category:"", person:"", start:"", end:"", view:"", scheme:"" };

// Only called for the explicit members already resolved by the scoped repository.
// Keep camera updates independent from membership, search and media indexing.
export function filterStory(events: TimelineEvent[], filters: StoryFilters, view?: TimelineViewRecord) {
  const keyword = filters.keyword.trim().toLocaleLowerCase();
  return events.filter(event => {
    if (filters.category && event.categoryId !== filters.category) return false;
    if (filters.person && event.personId !== filters.person) return false;
    if (filters.start && (!event.date || event.date < filters.start)) return false;
    if (filters.end && (!event.date || event.date > filters.end)) return false;
    if (view?.categoryIds.length && !view.categoryIds.includes(event.categoryId ?? "")) return false;
    if (view?.tags.length && !view.tags.some(t => event.tags.includes(t))) return false;
    const kind = event.eventType ?? "normal";
    if (view?.contentTypes.length && !view.contentTypes.includes(kind)
      && !(view.id === "view_special" && ["memory","life","place"].includes(kind))) return false;
    return !keyword || [event.title,event.description,...event.tags].join(" ").toLocaleLowerCase().includes(keyword);
  });
}

export function storyMedia(events: TimelineEvent[], originals: MediaAsset[], refs: AssetReference[]) {
  const assets = new Map(originals.map(row=>[row.id,row]));
  const media = new Map(events.map(event=>[event.id,new Map<string, MediaAsset>()]));
  function add(eventId: string, assetId: string) {
    const row = assets.get(assetId);
    if (row) media.get(eventId)?.set(assetId,row);
  }
  for (const event of events) if (event.coverAssetId) add(event.id,event.coverAssetId);
  for (const ref of refs) if (ref.targetType !== "libraryItem") add(ref.eventId,ref.assetId);
  for (const asset of originals) if (asset.eventId) add(asset.eventId,asset.id);
  return new Map([...media].map(([id,items])=>[id,[...items.values()]]));
}

export function storyItems(rows: {link:TimelineEventLink;event:TimelineEvent}[], shown: TimelineEvent[],
  media: Map<string,MediaAsset[]>, columns: CollectionRecord[], urls: Record<string,string>, showImages=true) {
  const visible = new Set(shown.map(e=>e.id));
  const labels = new Map(columns.map(col=>[col.id,col.name]));
  return rows.filter(({event})=>visible.has(event.id)).map(({link,event})=>{
    const files = media.get(event.id) ?? [];
    const {imageUrl,videoUrl} = resolveEventMedia(event,files,urls);
    const fallback = !imageUrl && !videoUrl && event.contentType !== "text"
      ? files.find(a=>(a.kind==="image" || a.kind==="video") && urls[a.id]) : undefined;
    return {event,sortKey:link.sortKey,source:labels.get(event.collectionId??"") || "未指定栏目",count:files.length,
      imageUrl:showImages ? imageUrl || (fallback?.kind==="image"?urls[fallback.id]:"") : "",
      videoUrl:showImages ? videoUrl || (fallback?.kind==="video"?urls[fallback.id]:"") : ""};
  });
}
