import { atTime, type Entry, type Frame, type Reel } from "./playbackPlan";

export interface PlaybackAnchor {
  entryId?: string;
  mediaId?: string;
  date?: string;
}

type Origin = { entryId: string; date: string };
type Photo = Entry & { photoSources: Origin[] };
const origins = (entry: Entry) => (entry as Partial<Photo>).photoSources;

// Call after filtering the source. A photograph can belong to two stories on
// different days. Keep both routes without copying their private text.
export function photoEntries(source: Entry[]): Entry[] {
  const photos = new Map<string, Photo>();
  for (const entry of source) {
    for (const media of entry.media) {
      let photo = photos.get(media.id);
      if (!photo) {
        const title = media.kind === "video" ? "视频" : "照片";
        photo = { id: "media:" + media.id, date: entry.date, title, text: "", kind: "event",
          media: [{ ...media, title }], photoSources: [] };
        photos.set(media.id, photo);
      }
      photo.photoSources.push(...(origins(entry) ?? [{ entryId: entry.id, date: entry.date }]));
    }
  }
  return [...photos.values()];
}

function belongs(entry: Entry, id?: string) {
  return id === entry.id || origins(entry)?.some(o => o.entryId === id);
}

function anchorOf(frame: Frame, index: number, hint?: PlaybackAnchor | null): PlaybackAnchor {
  const mediaId = frame.media[index]?.id;
  // A prior story resolves ambiguity only while its page is still current.
  // A user turning a page must be able to leave that story.
  const entry = frame.entries.find(e => belongs(e, hint?.entryId) &&
      ((!index && !e.media.length) || e.media.some(m => m.id === mediaId)))
    || frame.entries.find(e => e.media.some(m => m.id === mediaId)) || frame.entries[0];
  const sources = origins(entry);
  const origin = sources?.find(o => o.entryId === hint?.entryId) ?? sources?.[0];
  return { entryId: origin?.entryId ?? entry.id, date: origin?.date ?? entry.date,
    mediaId: entry.media.length ? mediaId : undefined };
}

function targetFrame(reel: Reel, anchor: PlaybackAnchor) {
  let story: Frame | undefined, photo: Frame | undefined, closest: Frame | undefined;
  let distance = Infinity;
  const day = Date.parse(anchor.date ?? "");
  for (const frame of reel.frames) {
    const matches = frame.entries.some(e => belongs(e, anchor.entryId));
    const contains = anchor.mediaId && frame.media.some(m => m.id === anchor.mediaId);
    if (matches && (!anchor.mediaId || contains)) return frame;
    if (matches) story ??= frame;
    if (contains) photo ??= frame;
    if (Number.isFinite(day) && frame.entries[0].date) {
      const delta = Math.max(Date.parse(frame.start) - day, day - Date.parse(frame.end), 0);
      if (delta < distance) { distance = delta; closest = frame; }
    }
  }
  return story ?? photo ?? closest ?? reel.frames[0];
}

function pageAt(frame: Frame, anchor: PlaybackAnchor) {
  // If B no longer refers to this photo, a reference in A on the same day
  // must not make B's anchor resolve to A's page.
  const story = frame.entries.find(e => belongs(e, anchor.entryId));
  const retained = !story || frame.entries.some(e => belongs(e, anchor.entryId)
    && e.media.some(m => m.id === anchor.mediaId));
  const id = retained ? anchor.mediaId : story.media[0]?.id;
  return Math.max(0, frame.media.findIndex(m => m.id === id));
}

// Avoid rounding onto the previous page or the next frame at exact boundaries.
function pageTime(frame: Frame, page: number, fraction = 0) {
  const duration = frame.holdMs / Math.max(frame.media.length, 1);
  const start = frame.startMs + page * duration;
  return start + Math.min(duration - .001, Math.max(page ? .001 : 0, fraction * duration));
}

export function locateAnchor(reel: Reel, anchor: PlaybackAnchor): number {
  const frame = targetFrame(reel, anchor);
  return frame ? pageTime(frame, pageAt(frame, anchor)) : 0;
}

// Store only the returned anchor between rebuilds. Read the actual clock on
// every rebuild, including after a scrub, an automatic advance or a page turn.
export function continuePlayback(previous: Reel, elapsedMs: number, next: Reel, hint?: PlaybackAnchor | null):
  { ms: number; anchor: PlaybackAnchor | null } {
  if (!next.frames.length) return { ms: 0, anchor: null };
  const before = atTime(previous, elapsedMs);
  if (!before || previous.reverse !== next.reverse)
    return { ms: 0, anchor: anchorOf(next.frames[0], 0) };

  const old = before.frame;
  const position = before.hold * Math.max(1, old.media.length);
  const index = Math.min(Math.floor(position), Math.max(0, old.media.length - 1));
  const anchor = anchorOf(old, index, hint);
  const frame = targetFrame(next, anchor);
  const page = pageAt(frame, anchor);
  const sameStory = frame.entries.some(e => belongs(e, anchor.entryId));
  const samePhoto = !!anchor.mediaId && frame.media[page]?.id === anchor.mediaId;
  let ms = frame.startMs;
  if (sameStory && previous.unit === next.unit && old.media.length === frame.media.length &&
      (samePhoto || !anchor.mediaId) && page === index) {
    const duration = frame.endMs - frame.startMs;
    ms += before.frameProgress * duration;
    if (ms >= frame.endMs && frame.endMs !== next.totalMs) ms = frame.endMs - .001;
  } else if (samePhoto || sameStory) {
    ms = pageTime(frame, page, samePhoto || !anchor.mediaId ? position - index : 0);
  }
  return { ms, anchor: anchorOf(frame, page, anchor) };
}
