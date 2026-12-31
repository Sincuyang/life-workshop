import { eventPolicy } from "../eventPolicy";
import { playbackOriginal } from "./session";
import { db } from "../../db";
import { localDateKey } from "../../importantEvents";
import { filterPresentationEvents } from "../presentationSchemes";
import { readStoryShelf } from "./groupingRepository";
import { active } from "./schema";
import type { PresentationRecord } from "../../types";

type Rules = NonNullable<PresentationRecord["display"]>["content"];

// Both picker metadata and deferred Blob reads pass through this boundary.
// readStoryShelf checks workspace, column and node ownership and live files.
export function readPlaybackShelf(space: string, rules?: Rules) {
  return db.transaction("r", db.tables, async () => {
    const { shelf, refs } = await readStoryShelf(space);
    const today = localDateKey();
    const albums = shelf.albums.filter(active);
    const timelines = shelf.timelines.filter(active);
    const lines = new Set(timelines.map(row => row.id));
    const links = shelf.entries.filter(row => active(row) && lines.has(row.timelineId));
    const scheduled = new Set(links.map(row => row.eventId));
    // Explicit timeline nodes can explain "future only" in the picker. They
    // cannot grant media access or enter the historical playback queue.
    const events = filterPresentationEvents(shelf.events, rules)
      .filter(row => {
        const eligibility = eventPolicy(row,today);
        return eligibility.history || (eligibility.phase === "future" && eligibility.daily && scheduled.has(row.id));
      });
    const visible = new Set(events.map(row => row.id));
    const entries = links.filter(row => visible.has(row.eventId));
    const past = events.filter(row => row.date <= today);
    const ids = new Set(past.map(row => row.id));
    const references = refs.filter(row => ids.has(row.eventId));
    const allowed = new Set(references.map(row => row.assetId));
    for (const event of past) if (event.coverAssetId) allowed.add(event.coverAssetId);
    const albumIds = new Set(albums.map(row => row.id));
    const members = shelf.members.filter(row => active(row) && albumIds.has(row.albumId));
    const unrestricted = (!rules?.eventMode || rules.eventMode === "all") &&
      (!rules?.categoryMode || rules.categoryMode === "all");
    // Automatic matches are projections, not a new grant to private originals.
    if (unrestricted) for (const member of members) if (!member.automatic) allowed.add(member.assetId);
    const visual = rules?.showImages === false ? [] : shelf.originals.filter(row =>
      (row.kind === "image" || row.kind === "video") && playbackOriginal(row,today));
    // M3 supports independent library imports, including undated photos.
    // A missing local link is not evidence of independence. Never promote
    // a foreign/private reference or an unowned legacy attachment to global.
    const loose = unrestricted ? visual.filter(row => !allowed.has(row.id) && !row.eventId &&
      (row.contentHash || row.byteRevision || row.captureDay !== undefined)) : [];
    if (loose.length) {
      const keys = loose.map(row => row.id);
      const [attached, grouped, events] = await Promise.all([
        db.assetRefs.where("assetId").anyOf(keys).uniqueKeys(),
        db.albumAssets.where("assetId").anyOf(keys).toArray(),
        db.events.toArray(),
      ]);
      // A restored match can reuse the ID of its former pinned link. Ignore only
      // that exact tombstone, never other albums, workspaces or event references.
      const projected = new Map(members.filter(m=>m.automatic && m.revision>0).map(m=>[m.id,m]));
      const blocked = new Set(attached);
      for (const link of grouped) {
        if (link.ruleOnly && link.removedAt) continue;
        const hit = projected.get(link.id);
        if (link.removedAt && !link.excluded && !link.deletedAt && !link.purgedAt &&
            hit && hit.albumId===link.albumId && hit.assetId===link.assetId) continue;
        blocked.add(link.assetId);
      }
      for (const event of events) if (event.coverAssetId) blocked.add(event.coverAssetId);
      for (const row of loose) if (!blocked.has(row.id)) allowed.add(row.id);
    }
    const originals = visual.filter(row => allowed.has(row.id) || (row.eventId && ids.has(row.eventId)));
    const available = new Set(originals.map(row => row.id));
    return { space, workspaceName: shelf.workspaceName, events, originals, refs: references,
      albums, timelines, entries, members: members.filter(row => available.has(row.assetId)) };
  });
}
