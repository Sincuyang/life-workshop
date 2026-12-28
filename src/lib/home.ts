import type { AssetRecord, AssetReference, ImportantEventRecord, TimelineEvent } from "../types";
import { eventPolicy } from "./eventPolicy";

export interface Moment { event: TimelineEvent; url: string }
export interface Plan { id: string; title: string; startDate: string; endDate?: string; global: boolean }

const endOf = (event: TimelineEvent) => event.eventType === "holiday" && event.specialConfig?.endDate || event.date;

export function buildHome(events: TimelineEvent[], collectionId: string, important: ImportantEventRecord[],
  assets: AssetRecord[], refs: AssetReference[], urls: Record<string,string>, today: string) {
  const scoped: TimelineEvent[] = [];
  const history: TimelineEvent[] = [];
  const overdue: TimelineEvent[] = [];
  let legacyCount = 0;
  const plans: Plan[] = important.filter(item => (item.endDate || item.startDate) >= today)
    .map(({ id, title, startDate, endDate }) => ({ id, title, startDate, endDate, global: true }));
  const unique = new Set<string>();
  for (const event of events) {
    if (event.collectionId !== collectionId || unique.has(event.id)) continue;
    unique.add(event.id);
    const policy = eventPolicy(event, today);
    if (policy.hidden || policy.phase === "invalid") continue;
    if (policy.legacy && policy.phase !== "future") legacyCount++;
    scoped.push(event);
    if (policy.history) history.push(event);
    if (policy.overdue) overdue.push(event);
    if (policy.agenda) plans.push({
      id: event.id, title: event.title, startDate: policy.nextDate ?? event.date,
      endDate: event.eventType === "holiday" ? event.specialConfig?.endDate : undefined, global: false,
    });
  }
  const recentFirst = (a: TimelineEvent, b: TimelineEvent) =>
    b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
  scoped.sort(recentFirst);
  history.sort(recentFirst);
  overdue.sort((a,b) => endOf(b).localeCompare(endOf(a)) || recentFirst(a,b));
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
  plans.sort((a,b) => a.startDate.localeCompare(b.startDate));
  return { scoped, recent:history.slice(0,6), memories, moments, covers, plans, overdue, legacyCount };
}
