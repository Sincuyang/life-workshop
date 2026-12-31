import { localDateKey } from "../../importantEvents";
import { eventPolicy } from "../../lib/eventPolicy";
import type { ImportantEventRecord, TimelineEvent } from "../../types";

export type ReminderKind = "important" | "event";
export type Preference = { time: string; lead: number };
export type Rule = Preference & { id: string; owner: string; since: number };
export type Alarm = Preference & { id: string; title: string; at: number; day: string; yearly: boolean };
export type Source = ImportantEventRecord | TimelineEvent;
export const grace = 12 * 60 * 60 * 1000;

export function reminderAt(day: string, time: string, lead: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !Number.isInteger(lead) || lead < 0 || lead > 1440) return NaN;
  // Interpret the calendar date in the device zone, including local midnight.
  const date = new Date(day + "T" + time + ":00");
  // A skipped spring-forward hour moves ahead by the gap, as in the Android scheduler.
  if (localDateKey(date) !== day) return NaN;
  return date.getTime() - lead * 60000;
}

export function eventClock(event: Pick<TimelineEvent,"eventType"|"specialConfig">) {
  const config = event.specialConfig;
  switch (event.eventType) {
    case "deadline": return config?.dueTime;
    case "countdown": return config?.targetTime;
    case "activity": return config?.clock;
  }
}

export function planReminder(rule: Rule, source: Source, now: number): Alarm | undefined {
  const important = "startDate" in source;
  if (rule.owner !== source.createdAt || rule.id !== (important ? "important:" : "event:") + source.id) return;
  let day: string, yearly = false;
  let { time, lead } = rule;
  if (important) {
    day = source.startDate;
  } else {
    const policy = eventPolicy(source, localDateKey(new Date(now)));
    if (!policy.agenda || !policy.nextDate) return;
    day = policy.nextDate;
    yearly = source.eventType === "anniversary" && !!source.specialConfig?.yearly;
    const clock = eventClock(source);
    if (clock) time = clock;
    if (source.eventType === "deadline") {
      const advance = source.specialConfig?.reminderMinutes;
      if (!clock || !advance) return; // Existing zero explicitly means off.
      lead = advance;
    }
  }
  let at = reminderAt(day, time, lead);
  const earliest = Math.max(rule.since, now - grace);
  if (yearly && at < earliest && !important) {
    const next = eventPolicy(source, (Number(day.slice(0,4)) + 1) + "-01-01").nextDate;
    if (!next) return;
    day = next;
    at = reminderAt(day, time, lead);
  }
  if (!Number.isFinite(at) || at < earliest) return;
  return { id: rule.id, title: source.title || "未命名安排", time, lead, day, at, yearly };
}
