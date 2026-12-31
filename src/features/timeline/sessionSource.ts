import { liveQuery } from "dexie";
import { useEffect, useMemo, useState } from "react";
import { localDateKey } from "../../importantEvents";
import { db } from "../../db";
import { readPlaybackShelf } from "../../lib/memory/playbackShelf";
import { storySessionInput, type MemorySession, type SessionRequest } from "../../lib/memory/session";
import { eventPolicy } from "../../lib/eventPolicy";
import type { AssetRecord, PresentationRecord, TimelineEvent } from "../../types";
import { makeReel, type Entry, type Layout, type Reel, type Settings, type Unit } from "./playbackPlan";

type Rules = NonNullable<PresentationRecord["display"]>["content"];
export type Picked = { request: SessionRequest; session: MemorySession };

let revision = 0;

// A store snapshot alone can retain an event revoked in another tab. Only
// intersect the active playback selection with current database rows. Do not
// widen the caller's scope or keep stale details when a read fails.
const historical = (row: TimelineEvent, today: string) => eventPolicy(row,today).history;
export function usePlaybackHistory(scope: TimelineEvent[], today: string, enabled = true) {
  return useCheckedEvents(scope,today,enabled,historical).rows;
}

export function useCheckedEvents(scope: TimelineEvent[], today: string, enabled: boolean, eligible: typeof historical) {
  const [checked, setChecked] = useState<{key:string; rows: Map<string, TimelineEvent> | null}>();
  const key = useMemo(() => JSON.stringify(enabled
    ? scope.filter(e => eligible(e,today)).map(e => e.id) : []), [scope,today,enabled,eligible]);
  useEffect(() => {
    const ids: string[] = JSON.parse(key);
    if (!ids.length) { setChecked(undefined); return; }
    const sub = liveQuery(() => db.events.bulkGet(ids)).subscribe({
      next(rows) {
        setChecked({key,rows:new Map(rows.flatMap(e => e && eligible(e,today) ? [[e.id,e] as const] : []))});
      },
      error() { setChecked({key,rows:null}); },
    });
    return () => sub.unsubscribe();
  }, [key,today,eligible]);
  const verified = checked?.key===key ? checked.rows : undefined;
  const rows = useMemo(() => enabled && verified ? scope.filter(row => {
    const current = verified.get(row.id);
    return current && current.collectionId === row.collectionId && current.workspaceId === row.workspaceId &&
      current.updatedAt === row.updatedAt && current.date === row.date &&
      current.occurrenceStatus === row.occurrenceStatus && current.archivePolicy === row.archivePolicy &&
      eligible(row,today) && eligible(current,today);
  }) : [], [verified,scope,enabled,today,eligible]);
  return { rows, ready:key==="[]" || !!verified, failed:verified===null };
}

// A different tab may import an original after the store has booted. Re-check
// access and the byte revision within the same readonly transaction.
export function readPlaybackBlobs(space:string, requested:string[], rules: Rules) {
  return db.transaction("r",db.tables,async()=>{
    const shelf = await readPlaybackShelf(space, rules);
    const keys=new Set(requested);
    const ids=shelf.originals.filter(a => keys.has(JSON.stringify([a.id,a.byteRevision ?? a.updatedAt ?? a.createdAt])))
      .map(a=>a.id);
    return db.blobs.bulkGet(ids);
  });
}

async function load(space: string, rules: Rules) {
  return db.transaction("r", db.tables, async () => {
    const { refs, ...shelf } = await readPlaybackShelf(space, rules);
    const today = localDateKey();
    const important = (await db.importantEvents.toArray()).filter(item=>{
      const row = item as typeof item & {workspaceId?:string; deletedAt?:string; purgedAt?:string};
      return row.startDate <= today && (!row.workspaceId || row.workspaceId===space) && !row.deletedAt && !row.purgedAt;
    });
    const input = storySessionInput({ shelf, refs }, String(++revision), important);
    return { input, shelf, important, rules };
  });
}
export type Library = Awaited<ReturnType<typeof load>>;

// Subscribe only while the picker or a custom queue is open. The workspace
// and scheme are part of the read boundary, including during an async reload.
export function useMemoryLibrary(space: string, rules: Rules, enabled: boolean, today: string) {
  const key = JSON.stringify([space,rules,today]);
  const [state,set] = useState<{key:string; data:Library|null}>();
  useEffect(() => {
    if (!enabled) { set(undefined); return; }
    let active = true;
    const sub = liveQuery(() => load(space,rules)).subscribe({
      next(data) { if (active) set({key,data}); },
      error() { if (active) set({key,data:null}); },
    });
    return () => { active=false; sub.unsubscribe(); };
  }, [key,enabled]);
  return state?.key === key ? state.data : undefined;
}

// The store may still hold the previous Blob URL after a cross-tab change.
// Only use URLs known to describe this exact version of an authorised file.
export function currentUrls(library: Library | null | undefined, assets: AssetRecord[], urls: Record<string,string>) {
  const available: Record<string,string> = Object.create(null);
  if (!library) return available;
  const stamp = (a:AssetRecord & {byteRevision?:number}) => String(a.byteRevision ?? a.updatedAt ?? a.createdAt);
  const local = new Map(assets.map(a=>[a.id,a]));
  for (const a of library.shelf.originals) {
    const cached = local.get(a.id);
    if (cached && cached.kind === a.kind && stamp(cached) === stamp(a) && urls[a.id]) available[a.id] = urls[a.id];
  }
  return available;
}

export function playerEntries(session: MemorySession, urls: Record<string,string>, broken: Set<string>): Entry[] {
  // No reverse lookup by media ID and no mock image or avatar fallback.
  return session.entries.map<Entry>(item => ({
    id:item.id, kind:item.kind === "important" ? "important" : "event",
    title:item.kind==="media" ? (item.media[0]?.kind==="video"?"视频":"照片") : item.title, text:item.text, date:item.date ?? "",
    media:item.media.flatMap(file => {
      const url = urls[file.id];
      return !url || broken.has(url) ? [] : [{id:file.id,kind:file.kind,url,title:item.title}];
    }),
  })).filter((e,i)=>session.entries[i].kind !== 'media' || !!e.media.length);
}

// The spatial planner cannot place pre-2000 or undated media. Give them real
// single-card durations without inventing a date, or mutating the axis range.
export function selectedReel(source: Entry[], layout: Layout, unit: Unit, options: Settings, today:string): Reel {
  const base = makeReel(source,unit,options,today);
  if (layout !== "card" || unit !== "single") return base;
  const extra = source.filter(e => (!e.date || e.date < "2000-01-01") &&
    (e.media.length || e.title.trim() || e.text.trim()));
  if (!extra.length) return base;
  const old = extra.filter(e=>e.date), tail = extra.filter(e=>!e.date);
  if (options.reverse) old.reverse();
  const extend = (e:Entry) => {
    const holdMs = (options.overrides[e.id] ?? options.singleSeconds)*1000;
    return {entries:[e], media:e.media, start:e.date || "日期未知", end:e.date || "日期未知",
      startMs:0,endMs:holdMs,holdMs,fromX:0,toX:0,enterX:0,leaveX:0,gapDays:0};
  };
  const frames = options.reverse ? [...base.frames,...old.map(extend)] : [...old.map(extend),...base.frames];
  frames.push(...tail.map(extend));
  let totalMs = 0;
  for (const f of frames) {
    const duration = f.endMs-f.startMs;
    f.startMs=totalMs;
    totalMs+=duration;
    f.endMs=totalMs;
  }
  return {...base,frames,totalMs,excluded:base.excluded-extra.length};
}
