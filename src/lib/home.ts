import type { AssetRecord, AssetReference, ImportantEventRecord, TimelineEvent } from "../types";

export interface Moment { event: TimelineEvent; url: string }
export interface Plan { id: string; title: string; startDate: string; endDate?: string; global: boolean }

function nextAnniversary(date: string, today: string) {
  if (date >= today) return date;
  for (let year = Number(today.slice(0, 4)); year <= 2100; year++) {
    const candidate = year + date.slice(4);
    if (candidate >= today && new Date(candidate + "T00:00Z").toISOString().slice(0,10) === candidate) return candidate;
  }
}

export function buildHome(events: TimelineEvent[], collectionId: string, important: ImportantEventRecord[],
  assets: AssetRecord[], refs: AssetReference[], urls: Record<string,string>, today: string) {
  const scoped = events.filter(event => event.collectionId === collectionId)
    .sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const history = scoped.filter(event => event.date <= today);
  const memories = history.filter(event => event.date < today && event.date.slice(5) === today.slice(5));
  const images = new Set(assets.filter(asset => asset.kind === "image").map(asset => asset.id));
  const attached = new Map<string, string[]>();
  for (const ref of refs) {
    if (ref.targetType && ref.targetType !== "event") continue;
    const ids = attached.get(ref.eventId) ?? [];
    ids.push(ref.assetId);
    attached.set(ref.eventId, ids);
  }
  const moments: Moment[] = [];
  const seen = new Set<string>();
  const covers = new Map<string,string>();
  for (const event of history) {
    if (event.contentType === "text") continue;
    const photos = [event.coverAssetId, ...(attached.get(event.id) ?? [])]
      .filter((id): id is string => !!id && images.has(id) && !!urls[id]).map(id => urls[id]);
    if (!photos.length && !event.coverAssetId && event.mockImage) photos.push(event.mockImage);
    if (photos.length) covers.set(event.id, photos[0]);
    for (const url of photos) {
      if (seen.has(url)) continue;
      moments.push({ event, url });
      seen.add(url);
    }
  }
  const plans: Plan[] = important.filter(item => (item.endDate || item.startDate) >= today)
    .map(({ id, title, startDate, endDate }) => ({ id, title, startDate, endDate, global: true }));
  for (const event of scoped) {
    if (event.specialConfig?.completed) continue;
    const repeat = event.eventType === "anniversary" && event.specialConfig?.yearly;
    const startDate = repeat ? nextAnniversary(event.date, today) : event.date;
    const endDate = event.eventType === "holiday" ? event.specialConfig?.endDate : undefined;
    if (!startDate || (endDate || startDate) < today) continue;
    if (startDate === today && (!event.eventType || event.eventType === "normal")) continue;
    plans.push({ id:event.id, title:event.title, startDate, endDate, global:false });
  }
  plans.sort((a,b) => a.startDate.localeCompare(b.startDate));
  return { scoped, recent:history.slice(0,6), memories, moments, covers, plans };
}
