import { eventPolicy, type EventPolicyFields } from "../eventPolicy";
import type { AssetRecord, AssetReference, EventContentNode, ImportantEventRecord, TimelineEvent } from "../../types";

// Structural subset of readShelf(). The caller supplies only authorised records,
// including originals with available bytes. Never pass the unscoped database.
type Live = { deletedAt?: string; purgedAt?: string; removedAt?: string };
type Container = Live & { id: string; workspaceId: string };
type Link = Live & { id: string; sortKey: string };
type Original = Live & Pick<AssetRecord, "id" | "kind" | "updatedAt" | "createdAt" | "eventId"> & {
  captureDay?: string; byteRevision?: number;
};
type Story = Live & EventPolicyFields & Pick<TimelineEvent, "id" | "workspaceId" | "date" | "title" | "description" |
  "eventType" | "specialConfig" | "coverAssetId" | "updatedAt">;

export interface SessionInput {
  space: string;
  version: string;
  albums: readonly (Container & { sortMode: "capture" | "manual" })[];
  timelines: readonly Container[];
  members: readonly (Link & { albumId: string; assetId: string })[];
  entries: readonly (Link & { timelineId: string; eventId: string })[];
  events: readonly Story[];
  originals: readonly Original[];
  refs: readonly (AssetReference & Live & { sortKey?: string })[];
  // Raw refs require matching node ownership. readStoryShelf already
  // verifies ownership transactionally; adapt that result via storySessionInput.
  nodes?: readonly (Pick<EventContentNode, "id" | "eventId"> & Live)[];
  important?: readonly (ImportantEventRecord & Live)[];
}

export function storySessionInput(
  data: { shelf: Omit<SessionInput, "version" | "refs" | "nodes" | "important">; refs: SessionInput["refs"] },
  version: string, important: SessionInput["important"] = [],
): SessionInput {
  const nodes = data.refs.flatMap(r => r.targetType === "contentNode" && r.targetId
    ? [{ id:r.targetId, eventId:r.eventId }] : []);
  return { ...data.shelf, version, refs:data.refs, nodes, important };
}

type Source = { kind: "album" | "timeline" | "event" | "media" | "important"; id: string };
type Medium = { id: string; kind: "image" | "video"; revision: string; sources: string[] };
type Entry = {
  id: string; kind: "event" | "important" | "media"; date: string | null;
  title: string; text: string; media: Medium[]; sources: string[]; revision: string;
};
type Reason = "unavailable" | "future" | "undated" | "invalidDate" | "outsideAxis" |
  "filtered" | "excluded" | "hidden" | "noContent" | "changed";
type Empty = "notSelected" | "readFailed" | "futureOnly" | "undatedOnly" | "filtered";
export interface SessionRequest {
  space: string;
  asOfDay: string;
  sources: readonly Source[];
  excludeMedia?: readonly string[];
  excludeEvents?: readonly string[];
  from?: string;
  to?: string;
  eventTypes?: readonly NonNullable<TimelineEvent["eventType"]>[];
  mediaKinds?: readonly Medium["kind"][];
  showImages: boolean;
  showDescriptions: boolean;
  showTitles: boolean;
  mediaOnly?: boolean;
  placement: "axis" | "calendar" | "card" | "manual";
  allowUndatedTail?: boolean;
  reverse?: boolean;
}
export interface MemorySession {
  space: string;
  version: string;
  asOfDay: string;
  sources: string[];
  // Authorised pre-deduplication projections retain independent dates and source paths.
  members: Entry[];
  entries: Entry[];
  omitted: Partial<Record<Reason, number>>;
  empty?: Empty;
}

const live = (row: Live) => !row.deletedAt && !row.removedAt && !row.purgedAt;
const cmp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const byOrder = (a: Link, b: Link) => cmp(a.sortKey, b.sortKey) || cmp(a.id, b.id);
const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= "0001-01-01" &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
// A missing capture date may accompany an eligible story. An explicit future
// capture must never acquire the older story date through a cover or reference.
export function playbackOriginal(row: AssetRecord & {captureDay?: string} | Original, today: string) {
  return !row.captureDay || (validDay(row.captureDay) && row.captureDay <= today);
}
const index = <T extends Live & { id: string }>(rows: readonly T[]) =>
  new Map(rows.filter(live).map(row => [row.id, row]));

function append<T>(map: Map<string, T[]>, key: string, item: T) {
  const bucket = map.get(key);
  if (bucket) bucket.push(item);
  else map.set(key, [item]);
}

// A shared photo may illustrate distinct stories. Collapse it only within
// a frame or in media-only mode, preserving every valid route to the photo.
export function frameMedia(entries: readonly Entry[]): Medium[] {
  const result = new Map<string, Medium>();
  for (const entry of entries) for (const file of entry.media) {
    const old = result.get(file.id);
    if (old) old.sources = [...new Set([...old.sources, ...file.sources])];
    else result.set(file.id, { ...file, sources: [...file.sources] });
  }
  return [...result.values()];
}

export function resolveMemorySession(data: SessionInput | null, options: SessionRequest): MemorySession {
  const { space, asOfDay } = options;
  const selected = new Map(options.sources.map(s => [s.kind + ":" + s.id, s]));
  const session: MemorySession = {
    space, version: data?.version ?? "", asOfDay, sources: [...selected.keys()], members: [], entries: [], omitted: {},
  };
  if (!selected.size) return { ...session, empty: "notSelected" };
  if (!data || !space || data.space !== space) return { ...session, empty: "readFailed" };
  if (!validDay(asOfDay) || (options.from && !validDay(options.from)) ||
      (options.to && !validDay(options.to)) || (options.from && options.to && options.from > options.to))
    throw new RangeError("无效的回忆日期范围");

  const omit = (why: Reason) => { session.omitted[why] = (session.omitted[why] ?? 0) + 1; };
  const originals = index(data.originals), events = index(data.events), nodes = index(data.nodes ?? []);
  const albums = index(data.albums), lines = index(data.timelines), important = index(data.important ?? []);
  const denied = new Set(options.excludeMedia), skipped = new Set(options.excludeEvents);
  const members = new Map<string, SessionInput["members"][number][]>();
  const links = new Map<string, SessionInput["entries"][number][]>();
  for (const m of data.members) if (live(m)) append(members, m.albumId, m);
  for (const link of data.entries) if (live(link)) append(links, link.timelineId, link);
  const attached = new Map<string, string[]>();
  for (const r of data.refs.filter(live).sort((a,b) => cmp(a.sortKey ?? a.createdAt, b.sortKey ?? b.createdAt) || cmp(a.id,b.id))) {
    const direct = (!r.targetType || r.targetType === "event") && (!r.targetId || r.targetId === r.eventId);
    const node = r.targetType === "contentNode" && r.targetId && nodes.get(r.targetId)?.eventId === r.eventId;
    if (direct || node) append(attached, r.eventId, r.assetId);
  }
  for (const a of originals.values()) if (a.eventId) append(attached, a.eventId, a.id);

  // Expand only forward membership edges. Never traverse a timeline's album
  // bindings or turn a loose photo into the private event it once belonged to.
  const paths = new Map<string, Set<string>>();
  function include(key: string, source: string) {
    if (!paths.has(key)) paths.set(key, new Set());
    paths.get(key)!.add(source);
  }
  for (const [key, source] of selected) {
    const id = source.id;
    if (source.kind === "album") {
      const album = albums.get(id);
      if (album?.workspaceId !== space) { omit("unavailable"); continue; }
      const day = (assetId: string) => originals.get(assetId)?.captureDay || "~";
      const rows = members.get(id) ?? [];
      rows.sort((a,b) => (album.sortMode === "capture" ? cmp(day(a.assetId), day(b.assetId)) : 0) || byOrder(a,b));
      for (const m of rows) include("media:" + m.assetId, key);
    } else if (source.kind === "timeline") {
      if (lines.get(id)?.workspaceId !== space) { omit("unavailable"); continue; }
      for (const l of (links.get(id) ?? []).sort(byOrder)) include("event:" + l.eventId, key);
    } else include(key, key);
  }

  function eligible(day: string | undefined) {
    if (!day) {
      if (!options.from && !options.to && (options.placement === "manual" ||
          (options.placement === "card" && options.allowUndatedTail))) return true;
      omit("undated"); return false;
    }
    if (!validDay(day)) { omit("invalidDate"); return false; }
    if (day > asOfDay) { omit("future"); return false; }
    if ((options.from && day < options.from) || (options.to && day > options.to)) {
      omit("filtered"); return false;
    }
    if (options.placement === "axis" && (day < "2000-01-01" || day > "2100-12-31")) {
      omit("outsideAxis"); return false;
    }
    return true;
  }
  function file(id: string, sources: string[]): Medium | undefined {
    if (!options.showImages) { omit("hidden"); return; }
    if (denied.has(id)) { omit("excluded"); return; }
    const a = originals.get(id);
    if (!a) { omit("unavailable"); return; }
    if (!playbackOriginal(a,asOfDay)) {
      omit(validDay(a.captureDay!) ? "future" : "invalidDate"); return;
    }
    if ((a.kind !== "video" && a.kind !== "image") || (options.mediaKinds && !options.mediaKinds.includes(a.kind))) {
      omit("filtered"); return;
    }
    return { id, kind: a.kind, revision: String(a.byteRevision ?? a.updatedAt ?? a.createdAt), sources };
  }
  const candidates: Entry[] = [];

  for (const [key, routes] of paths) {
    const sources = [...routes], id = key.slice(key.indexOf(":") + 1);
    if (key.startsWith("media:")) {
      const medium = file(id, sources);
      if (!medium) continue;
      const date = originals.get(id)?.captureDay;
      if (eligible(date)) candidates.push({ id:key, kind:"media", title:"", text:"", date:date || null,
        media:[medium], sources, revision:medium.revision });
      continue;
    }
    const isEvent = key.startsWith("event:");
    if (isEvent && skipped.has(id)) { omit("excluded"); continue; }
    const story = isEvent ? events.get(id) : important.get(id);
    if (!story || ("workspaceId" in story && story.workspaceId && story.workspaceId !== space)) {
      omit("unavailable"); continue;
    }
    const event = "date" in story ? story : undefined;
    if (event && options.eventTypes && !options.eventTypes.includes(event.eventType ?? "normal")) {
      omit("filtered"); continue;
    }
    const date = "date" in story ? story.date : story.startDate;
    if (!eligible(date)) continue;
    if (event && !eventPolicy(event,asOfDay).history) { omit("filtered"); continue; }
    const media: Medium[] = [];
    if (event && options.showImages) {
      const ids = new Set([event.coverAssetId, ...(attached.get(id) ?? [])]);
      for (const assetId of ids) {
        if (!assetId) continue;
        const medium = file(assetId, sources);
        if (medium) media.push(medium);
      }
    }
    const title = options.showTitles && !options.mediaOnly ? story.title : "";
    const text = options.showDescriptions && !options.mediaOnly ? story.description : "";
    if (!media.length && (options.mediaOnly || (!title && !text))) { omit("noContent"); continue; }
    candidates.push({ id:key, kind:isEvent ? "event" : "important", date:date || null,
      title, text, media, sources, revision:story.updatedAt });
  }

  return project({ ...session, members:candidates }, options);
}

function project(session: MemorySession, options: SessionRequest) {
  const used = new Map<string, Medium[]>();
  const candidates = session.members.map(e => {
    if (e.kind === "media") return e;
    const media = e.media.map(m => ({...m}));
    for (const m of media) append(used, m.id, m);
    return {...e, media};
  });
  // A filtered-out event must never swallow an independently selected photo.
  const visible = candidates.filter(entry => {
    if (entry.kind !== "media") return true;
    const matches = used.get(entry.media[0].id);
    if (!matches) return true;
    for (const m of matches) m.sources = [...new Set([...m.sources, ...entry.sources])];
    return false;
  });
  visible.sort((a,b) => !a.date || !b.date ? Number(!a.date) - Number(!b.date)
    : cmp(a.date,b.date) * (options.reverse ? -1 : 1));
  if (options.mediaOnly) {
    const days = new Map<string, string | null>();
    for (const e of visible) for (const m of e.media) if (!days.has(m.id)) days.set(m.id,e.date);
    session.entries = frameMedia(visible).map(m => ({id:"media:"+m.id, kind:"media", date:days.get(m.id)!,
      title:"", text:"", media:[m], sources:m.sources, revision:m.revision}));
  } else session.entries = visible;

  if (!session.entries.length && !session.empty) {
    const reasons = Object.keys(session.omitted);
    session.empty = reasons.length === 1 && reasons[0] === "future" ? "futureOnly"
      : reasons.length === 1 && reasons[0] === "undated" ? "undatedOnly" : "filtered";
  }
  return session;
}

// Revalidate the frozen order against current permissions and bytes. Callers
// pause on invalidation and release the old URLs. Explicit refresh uses resolve.
export function recheckMemorySession(previous: MemorySession, data: SessionInput | null, options: SessionRequest) {
  const current = resolveMemorySession(data, { ...options, asOfDay: options.asOfDay < previous.asOfDay ? options.asOfDay : previous.asOfDay });
  const byId = new Map(current.members.map(e => [e.id,e]));
  const allowed = new Set(previous.sources);
  const members: Entry[] = [];
  let changes = 0;
  for (const old of previous.members) {
    const next = byId.get(old.id);
    if (!next || previous.space !== current.space || old.revision !== next.revision || old.date !== next.date) {
      changes++; continue;
    }
    const sources = next.sources.filter(s => old.sources.includes(s));
    if (!sources.length) { changes++; continue; }
    const files = new Map(next.media.map(m => [m.id,m]));
    const media: Medium[] = [];
    for (const m of old.media) {
      const updated = files.get(m.id);
      const routes = updated?.sources.filter(s => m.sources.includes(s)) ?? [];
      if (updated && updated.revision === m.revision && routes.length)
        media.push({...updated, sources:routes});
      else changes++;
    }
    const title = old.title === next.title ? old.title : "";
    const text = old.text === next.text ? old.text : "";
    if (old.title !== title || old.text !== text) changes++;
    if (media.length || title || text) members.push({...next, sources, media, title, text});
  }
  const session = project({...current, members, entries:[], sources:current.sources.filter(s=>allowed.has(s))}, options);
  if (changes) session.omitted.changed = changes;
  return {session, invalidated:changes > 0};
}
