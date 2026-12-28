import { hiddenEvent } from "../eventPolicy";
import { db } from "../../db";
import { active, type Timeline, type TimelineEventLink } from "./schema";
import { after, byOrder, insertAlbum, named, reorder, requireCurrent, retireMissingTags, revise, stamp, valid, writeShelf,
  type Info, type Shelf } from "./albumRepository";
import { directReference } from "./usage";

export function timelineItems(data: Shelf, timeline: Timeline) {
  const events = new Map(data.events.map(e => [e.id, e]));
  return data.entries.filter(link => link.timelineId === timeline.id && valid(timeline) && active(link))
    .sort(byOrder).flatMap(link => {
      const event = events.get(link.eventId);
      return event ? [{link,event}] : [];
    });
}
export function boundAlbums(data: Shelf, timeline: Timeline) {
  return data.bindings.filter(link => active(link) && valid(timeline) && link.timelineId === timeline.id)
    .sort(byOrder).flatMap(link => data.albums.filter(a => a.id === link.albumId && active(a)));
}
export const createTimeline = (space: string, info: Info) => writeShelf(space, async data => {
  const row: Timeline = {...stamp("timeline"), ...named(info), workspaceId: space, sortKey: after(data.timelines)};
  await db.timelines.add(row);
  return row;
});
export const editTimeline = (space: string, timeline: Timeline, info: Info) => writeShelf(space, async data =>
  db.timelines.put(revise(requireCurrent(data.timelines,timeline),named(info))));
export const addEvents = (space: string, timelineId: string, ids: string[]) => writeShelf(space, async data => {
  const line = data.timelines.find(t => t.id === timelineId);
  if (!valid(line)) throw Error("时间线不可用。");
  const current = data.entries.filter(m => m.timelineId === timelineId);
  const updates: TimelineEventLink[] = [];
  const permitted = new Set(data.events.map(row => row.id));
  let sortKey = after(current);
  for (const eventId of new Set(ids)) {
    if (!permitted.has(eventId)) throw Error("只能加入当前工作空间中的有效事件。");
    const old = current.find(m => m.eventId === eventId);
    if (old && active(old)) continue;
    if (old?.purgedAt || old?.deletedAt) throw Error("事件关系已失效。");
    const link = old ? revise(old, { removedAt: undefined, sortKey }) :
      {...stamp("timeline_event"),timelineId,eventId,sortKey};
    updates.push(link);
    sortKey = after([link]);
  }
  if (updates.length) {
    await db.timelineEvents.bulkPut(updates);
    await db.timelines.put(revise(line,{}));
  }
  return updates.length;
});
export const removeEvent = (space: string, timelineId: string, eventId: string) => writeShelf(space, async data => {
  const line = data.timelines.find(t => t.id === timelineId);
  if (!line) throw Error("时间线不可用。");
  const link = data.entries.find(m => m.timelineId === timelineId && m.eventId === eventId);
  if (!valid(link)) return;
  await db.timelineEvents.put(revise(link,{removedAt:new Date().toISOString()}));
  await db.timelines.put(revise(line,{}));
});
export const moveEvent = (space: string, timeline: Timeline, linkId: string, delta: -1 | 1) => writeShelf(space, async data => {
  const line = requireCurrent(data.timelines,timeline);
  const items=timelineItems(data,line);
  const visible=items.filter(item=>!hiddenEvent(item.event)).map(item=>item.link);
  if (visible.length===items.length) {
    await db.timelineEvents.bulkPut(reorder(visible,linkId,delta));
  } else {
    // Swap only the two visible links. Keep each hidden member at its original position.
    const i=visible.findIndex(l=>l.id===linkId);
    const from=visible[i], to=visible[i+delta];
    if (!from || !to || from.sortKey===to.sortKey) throw Error("当前顺序已变化，请重新选择。");
    await db.timelineEvents.bulkPut([revise(from,{sortKey:to.sortKey}),revise(to,{sortKey:from.sortKey})]);
  }
  await db.timelines.put(revise(line,{}));
});

// One row is the browse link in both directions. Unlinking remains possible if
// one end was put in the bin, and never changes either set of members.
export const linkAlbum = (space: string, timelineId: string, albumId: string, linked: boolean) => writeShelf(space, async data => {
  const line = data.timelines.find(t => t.id === timelineId);
  const album = data.albums.find(a => a.id === albumId);
  if (!line || !album || (linked && (!active(line) || !active(album))))
    throw Error("请选择当前工作空间中的有效时间线和相册。");
  const current = data.bindings.filter(link => link.timelineId === timelineId);
  const old = current.find(link => link.albumId === albumId);
  if (linked === valid(old)) return false;
  if (old?.purgedAt || old?.deletedAt) throw Error("关联已失效。");
  await db.timelineAlbums.put(old ? revise(old,{removedAt: linked ? undefined : new Date().toISOString()}) :
    { ...stamp("timeline_album"), timelineId, albumId, sortKey: after(current) });
  await db.timelines.put(revise(line,{}));
  await db.albums.put(revise(album,{}));
  return true;
});
export const trashTimeline = (space: string, timeline: Timeline) => writeShelf(space, async data =>
  db.timelines.put(revise(requireCurrent(data.timelines,timeline), {deletedAt:new Date().toISOString()})));
export const restoreTimeline = (space: string, timeline: Timeline) => writeShelf(space, async data => {
  const line = requireCurrent(data.timelines,timeline,true);
  if (!line.deletedAt) return;
  const events = new Set(data.events.map(e => e.id)), albums = new Set(data.albums.map(a => a.id));
  const removedAt = new Date().toISOString();
  const missing = data.entries.filter(link => link.timelineId === line.id && active(link) && !events.has(link.eventId));
  const broken = data.bindings.filter(link => link.timelineId === line.id && active(link) && !albums.has(link.albumId));
  if (missing.length) await db.timelineEvents.bulkPut(missing.map(link => revise(link,{removedAt})));
  if (broken.length) await db.timelineAlbums.bulkPut(broken.map(link => revise(link,{removedAt})));
  const missingTags = await retireMissingTags(data,"timeline",line.id,removedAt);
  await db.timelines.put(revise(line,{deletedAt:undefined}));
  return missing.length + broken.length + missingTags;
});

// A snapshot is a new, independent list. A linked album is never an event source.
export const snapshotAlbum = (space: string, timeline: Timeline) => writeShelf(space, async data => {
  const line = requireCurrent(data.timelines,timeline);
  const events = timelineItems(data,line).map(item => item.event).filter(e=>!hiddenEvent(e));
  const eventIds = events.map(event => event.id);
  const [refs, nodes] = await Promise.all([
    db.assetRefs.where("eventId").anyOf(eventIds).toArray(),
    db.eventContentNodes.where("eventId").anyOf(eventIds).toArray(),
  ]);
  const owners = new Map(nodes.filter(valid).map(n => [n.id,n.eventId]));
  const available = new Set(data.originals.map(a => a.id));
  const assigned = new Map(events.map(e => [e.id, new Set<string>()]));
  for (const event of events) if (event.coverAssetId) assigned.get(event.id)?.add(event.coverAssetId);
  for (const ref of refs.filter(valid)) {
    if (directReference(ref) || (ref.targetType === "contentNode" && ref.targetId && owners.get(ref.targetId) === ref.eventId))
      assigned.get(ref.eventId)?.add(ref.assetId);
  }
  for (const asset of data.originals) if (asset.eventId) assigned.get(asset.eventId)?.add(asset.id);
  const ids = new Set([...assigned.values()].flatMap(items => [...items]).filter(id => available.has(id)));
  return insertAlbum(data, {name:line.name}, [...ids]);
}, true);
