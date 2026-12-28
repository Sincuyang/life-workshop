import { localDateKey } from "../../importantEvents";
import { newEventPolicy } from "../eventPolicy";
import { db, DEFAULT_CATEGORY_ID } from "../../db";
import type { AssetReference, TimelineEvent } from "../../types";
import type { GroupDecision } from "../../features/timeline/memoryGrouping";
import { AXIS, cardVisualScale, dateToAxisX, TIME_RANGE } from "../../features/timeline/coords";
import { deterministicCardTint } from "../../features/timeline/cardTints";
import type { Album, EventAsset, MediaAsset, Timeline, TimelineEventLink } from "./schema";
import { active } from "./schema";
import { after, type Shelf, readShelf, requireCurrent, revise, stamp, valid, writeShelf } from "./albumRepository";
import { directAttachment } from "./lifecycle";
import { directReference } from "./usage";

// Keep owners, references and people in the same read snapshot as readShelf.
// Only the shelf needs Blob keys. No media bytes are loaded by this query.
export function readStoryShelf(space: string): Promise<{ shelf: Shelf; refs: AssetReference[]; people: Record<string, string> }> {
  return db.transaction("r", db.tables, async () => {
    const shelf = await readShelf(space);
    const ids = shelf.events.map(e => e.id);
    const [rows, nodes, columns] = await Promise.all([
      db.assetRefs.where("eventId").anyOf(ids).toArray(),
      db.eventContentNodes.where("eventId").anyOf(ids).toArray(),
      db.collections.where("workspaceId").equals(space).toArray(),
    ]);
    const owners = new Map(nodes.filter(valid).map(n => [n.id, n.eventId]));
    const available = new Set(shelf.originals.map(a => a.id));
    const refs = rows.filter(r => valid(r) && available.has(r.assetId) && (directReference(r) ||
      (r.targetType === "contentNode" && r.targetId && owners.get(r.targetId) === r.eventId)));
    const settings = await db.settings.bulkGet(columns.filter(valid).map(c => "people:" + c.id));
    const names = new Map<string, string>();
    for (const setting of settings) {
      if (!Array.isArray(setting?.value)) continue;
      for (const person of setting.value) {
        if (!valid(person) || typeof person.id !== "string" || !person.id ||
          typeof person.name !== "string" || !person.name.trim()) continue;
        const name = person.name.trim();
        // A name keyed only by id must never guess between conflicting column records.
        names.set(person.id, names.has(person.id) && names.get(person.id) !== name ? "" : name);
      }
    }
    return { shelf, refs, people: Object.fromEntries([...names].filter(([, name]) => name)) };
  });
}

interface GroupingRequest {
  confirmOccurred?: boolean;
  space: string;
  collectionId: string;
  timeline: Timeline;
  assets: MediaAsset[];
  events: TimelineEvent[];
  groups: GroupDecision[];
  requestId: string;
  album?: Album;
  placement?: { fixed: boolean; zoom: number };
}

function check(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}

function assetVersion(a: MediaAsset) {
  return JSON.stringify([a.kind, a.name, a.size, a.type, a.createdAt, a.updatedAt, a.byteRevision, a.contentHash,
    a.captureRevision, a.timeSource, a.captureDay, a.captureTime, a.captureOffset]);
}

function eventVersion(e: TimelineEvent) {
  return JSON.stringify([e.workspaceId, e.collectionId, e.createdAt, e.updatedAt, e.title, e.date, e.coverAssetId]);
}

// Work in pixels relative to the axis, so camera pan cancels. Each lane keeps the
// ranges where a new card's left edge would hit an existing or just-created card.
function cardPlacement(occupied: TimelineEvent[], placement?: GroupingRequest["placement"]) {
  const { fixed, zoom } = placement ?? { fixed: true, zoom: 1 };
  check(Number.isFinite(zoom) && zoom > 0, "请重新定位时间轴。");
  const scale = zoom * cardVisualScale(zoom, fixed);
  const width = 320, height = 200, w = width * scale, h = height * scale;
  // Fixed mode reprojects the entire column at startup if any card is
  // >2400px from its date or >720px from the axis. Keep a rounding margin.
  // Prefer the six near lanes, using the outer pairs only when necessary.
  const maxShift = fixed ? 2400 - w / 2 - 10 : Infinity;
  const pairs = fixed ? Math.floor((720 - 28 - h - 8) / (h + 12)) + 1 : 3;
  const lanes = Array.from({ length: pairs * 2 }, (_, i) => {
    const gap = 28 + Math.floor(i / 2) * (h + 12);
    return { top: i % 2 ? gap : -gap - h, blocked: [] as { left: number; right: number }[] };
  });
  function reserve(lane: typeof lanes[number], x: number, size: number) {
    const slots = lane.blocked;
    let left = x - w - 10, right = x + size + 10;
    const i = slots.findIndex(s => s.right > left);
    if (i < 0) { slots.push({ left, right }); return; }
    let end = i;
    while (end < slots.length && slots[end].left < right) {
      left = Math.min(left, slots[end].left);
      right = Math.max(right, slots[end].right);
      end++;
    }
    slots.splice(i, end - i, { left, right });
  }
  for (const card of occupied) {
    const top = (card.y - AXIS.y) * zoom;
    for (const lane of lanes) if (top + card.height * scale > lane.top - 8 && top < lane.top + h + 8)
      reserve(lane, card.x * zoom, card.width * scale);
  }
  return (date: string) => {
    const target = dateToAxisX(date) * zoom - w / 2;
    let best = lanes[0], shift = Infinity;
    for (const [i, lane] of lanes.entries()) {
      if (i === 6 && Number.isFinite(shift)) break;
      const hit = lane.blocked.find(s => s.left < target && target < s.right);
      if (!hit) { best = lane; shift = 0; break; }
      const dx = target - hit.left < hit.right - target ? hit.left - target : hit.right - target;
      if (Math.abs(dx) <= maxShift && Math.abs(dx) < Math.abs(shift)) { best = lane; shift = dx; }
    }
    check(Number.isFinite(shift), "这段日期附近的卡片过密，本批未保存。请合并分组，或先整理目标栏目的卡片再重试。");
    reserve(best, target + shift, w);
    return { x: (target + shift) / zoom, y: AXIS.y + best.top / zoom, width, height };
  };
}

function newEvent(id: string, group: GroupDecision, media: MediaAsset[], request: GroupingRequest,
  place: ReturnType<typeof cardPlacement>, now: string): TimelineEvent {
  const title = group.title.trim(), date = group.date;
  const day = new Date(date + "T00:00:00Z");
  check(title, "请为新事件填写标题。");
  check(/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === date
    && day.getUTCFullYear() >= TIME_RANGE.startYear && day.getUTCFullYear() <= TIME_RANGE.endYear,
    "请为新事件选择时间轴范围内的有效日期。");
  const cover = media.find(a => a.kind === "image" || a.kind === "video");
  return {
    ...newEventPolicy({occurrenceStatus: request.confirmOccurred && date <= localDateKey() ? "occurred" : "pending"}),
    id, title, date, workspaceId: request.space, collectionId: request.collectionId,
    description: "", category: "未分类", categoryId: DEFAULT_CATEGORY_ID, tags: [],
    eventType: "normal", contentType: cover ? "mixed" : "text", cardTint: deterministicCardTint(id),
    coverAssetId: cover?.id, mediaMode: cover?.kind === "video" ? "video" : undefined,
    ...place(date),
    createdAt: now, updatedAt: now,
  };
}

// One transaction re-reads the workspace, album, owners and available Blob keys.
// Replaying a committed request must not repair links deliberately removed later.
export async function commitGrouping(input: GroupingRequest): Promise<string[]> {
  const request = structuredClone(input);
  const { space, collectionId, timeline, album, requestId, groups } = request;
  check(/^[a-zA-Z0-9_-]{1,128}$/.test(requestId) && requestId, "请重新确认分组。");
  check(groups.length && groups.every(g => g.assetIds.length), "请选择至少一份素材，并移除空分组。");
  const selected = new Map(request.assets.map(a => [a.id, a]));
  const expected = new Map(request.events.map(e => [e.id, e]));
  const eventPrefix = "evt_" + requestId + "_";
  const refPrefix = "ref_" + requestId + "_";
  const linkPrefix = "timeline_event_" + requestId + "_";
  const ids = groups.map((g, i) => g.eventId ?? eventPrefix + i);
  const targets = [...new Set(ids)];

  return writeShelf(space, async data => {
    const column = await db.collections.get(collectionId);
    check(valid(column) && column.workspaceId === space, "目标栏目已变化，请重新选择。");
    const line = data.timelines.find(t => t.id === timeline.id);
    check(valid(line) && line.workspaceId === space && timeline.workspaceId === space, "当前时间线不可用。");
    const originals = new Map(data.originals.map(a => [a.id, a]));
    const events = new Map(data.events.map(e => [e.id, e]));
    if (album) {
      const current = requireCurrent(data.albums, album);
      check(album.workspaceId === space && current.workspaceId === space, "来源相册不在当前工作空间。");
      const members = new Set(data.members.filter(m => m.albumId === album.id && valid(m)).map(m => m.assetId));
      check(groups.every(g => g.assetIds.every(id => members.has(id))), "来源相册成员已变化，请重新选片。");
    }

    const references = await db.assetRefs.where("eventId").anyOf(targets).toArray();
    const direct = new Set(references.filter(r => valid(r) && directReference(r)).map(r => JSON.stringify([r.eventId, r.assetId])));
    const entries = data.entries.filter(link => link.timelineId === line.id);
    const linked = new Map(entries.map(link => [link.eventId, link]));
    const created: TimelineEvent[] = [], attached: EventAsset[] = [], added: TimelineEventLink[] = [];
    let place: ReturnType<typeof cardPlacement> | undefined;
    const requestedLinks = new Set<string>();
    const now = new Date().toISOString();
    const retry = data.events.some(e => e.id.startsWith(eventPrefix))
      || references.some(ref => ref.id.startsWith(refPrefix))
      || data.entries.some(link => link.id.startsWith(linkPrefix));
    const conflict = "本次确认的内容已变动，请重新核对分组。";

    for (const [i, group] of groups.entries()) {
      const eventId = ids[i];
      const media = [...new Set(group.assetIds)].map(id => {
        const asset = originals.get(id), before = selected.get(id);
        check(asset && before && assetVersion(asset) === assetVersion(before), "素材或原件已变化，请重新选片。");
        return asset;
      });
      const current = events.get(eventId);
      if (group.eventId !== undefined) {
        const before = expected.get(eventId);
        check(current && before && eventVersion(current) === eventVersion(before),
          "所选事件已变化或不在当前工作空间，请重新选择。");
      } else if (current) {
        check(current.collectionId === collectionId && current.workspaceId === space &&
          current.date === group.date && current.title === group.title.trim(), conflict);
      } else {
        check(!linked.has(eventId), conflict);
        place ??= cardPlacement(data.events.filter(e => e.collectionId === collectionId), request.placement);
        created.push(newEvent(eventId, group, media, request, place, now));
      }
      if (!group.eventId || group.addToLine === true) requestedLinks.add(eventId);
      for (const [j, asset] of media.entries()) {
        const pair = JSON.stringify([eventId, asset.id]);
        if (direct.has(pair)) continue;
        direct.add(pair);
        attached.push({ ...directAttachment(asset, eventId, now), id: refPrefix + i + "_" + j });
      }
    }

    let sortKey = after(entries);
    for (const eventId of requestedLinks) {
      const old = linked.get(eventId);
      if (old && active(old)) continue;
      check(!old?.deletedAt && !old?.purgedAt, "该事件关联已失效，请重新核对。");
      added.push(old ? revise(old, { removedAt: undefined, sortKey }) :
        { ...stamp("timeline_event"), id: linkPrefix + added.length, timelineId: line.id, eventId, sortKey });
      sortKey = after([added[added.length - 1]]);
    }
    if (!created.length && !attached.length && !added.length) return ids;
    check(!retry, conflict);
    requireCurrent(data.timelines, timeline);
    if (created.length) await db.events.bulkAdd(created);
    if (attached.length) await db.assetRefs.bulkAdd(attached);
    if (added.length) {
      const inserts = added.filter(link => !linked.has(link.eventId));
      const restored = added.filter(link => linked.has(link.eventId));
      if (inserts.length) await db.timelineEvents.bulkAdd(inserts);
      if (restored.length) await db.timelineEvents.bulkPut(restored);
      await db.timelines.put(revise(line, {}));
    }
    return ids;
  }, true);
}
