import type { TimelineEvent } from "../types";

export const STUDIO_SUMMARY_CONFLICT_MESSAGE = "这幅作品已有人生时间线入口，请先解除现有入口。";

export function findStudioSummaryConflict(events: readonly TimelineEvent[], eventId: string, boardId: string, collectionId: string) {
  return events.find((event) => event.id !== eventId && event.collectionId === collectionId && event.studioId === boardId);
}

export function buildDuplicateEvent(source: TimelineEvent, copyId: string, now: string): TimelineEvent {
  const { studioId: _summaryLink, ...independent } = source;
  return {
    ...independent,
    id: copyId,
    agendaPreference: "auto", archivePolicy: source.archivePolicy ?? "memory", occurrenceStatus: "pending",
    title: `${source.title.slice(0, 52)} · 副本`,
    x: Math.min(3400 - source.width, source.x + 36),
    y: Math.min(1500 - source.height, source.y + 36),
    coverAssetId: source.coverAssetId,
    createdAt: now,
    updatedAt: now,
  };
}
