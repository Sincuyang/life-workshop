import type { TimelineEvent } from "../types";
import type { Card } from "./studio";

export function eventSnapshotCard(event: TimelineEvent, coverDataUrl?: string): Pick<Card, "title" | "icon" | "note" | "date" | "fields" | "photo"> {
  const fields = Object.entries(event.specialConfig?.fields ?? {}).map(([name, value]) => ({ name, value }));
  return {
    title: event.title,
    icon: event.specialConfig?.glyph ?? "◷",
    note: event.description,
    date: event.date,
    photo: coverDataUrl ?? (event.mockImage?.startsWith("data:image/") ? event.mockImage : undefined),
    fields: fields.length ? fields : undefined,
  };
}
