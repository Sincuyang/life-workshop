import type { TimelineEvent } from "../types";

/** Absence on old records is intentional. Never infer a past occurrence. */
export interface EventPolicyFields {
  agendaPreference?: "auto" | "include" | "exclude";
  archivePolicy?: "memory" | "ordinary" | "hidden";
  occurrenceStatus?: "pending" | "occurred" | "notOccurred" | "cancelled";
}

type PolicyEvent = EventPolicyFields & Pick<TimelineEvent,"date" | "eventType" | "specialConfig">;
const choices = {
  agendaPreference: ["auto","include","exclude"],
  archivePolicy: ["memory","ordinary","hidden"],
  occurrenceStatus: ["pending","occurred","notOccurred","cancelled"]
};
export const policyKeys = Object.keys(choices) as (keyof EventPolicyFields)[];

export function validPolicy(row: EventPolicyFields) {
  return policyKeys.every(k => row[k] === undefined || choices[k].includes(row[k]!));
}
export function hiddenEvent(row: EventPolicyFields) {
  return row.archivePolicy === "hidden" || !validPolicy(row);
}

function validDay(day: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const time = Date.parse(day + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === day;
}
function nextAnniversary(date:string, today:string) {
  if (date >= today) return date;
  for (let year=Number(today.slice(0,4)); year<=2100; year++) {
    const candidate = year + date.slice(4);
    if (candidate >= today && validDay(candidate)) return candidate;
  }
}

export function eventPolicy(e: PolicyEvent, today:string) {
  const {date, eventType, specialConfig: config, occurrenceStatus: status} = e;
  const end = eventType === "holiday" && config?.endDate || date;
  const legacy = status === undefined;
  const hidden = hiddenEvent(e);
  const valid = validPolicy(e) && validDay(date) && (date === end || validDay(end) && end >= date);
  const phase = !valid ? "invalid" : today < date ? "future" : today > end ? "past" : "current";
  const stopped = status === "cancelled" || status === "notOccurred";
  const conflict = phase === "future" && (status === "occurred" || status === "notOccurred");
  const allowed = valid && !hidden && !stopped && !conflict;
  const ordinary = e.archivePolicy === "ordinary";
  const confirmed = status === "occurred";
  const review = phase === "past" && status === "pending";
  const opted = e.agendaPreference !== "exclude";
  const repeat = eventType === "anniversary" && config?.yearly === true;
  const nextDate = valid ? (repeat ? nextAnniversary(date,today) : date) : undefined;
  const includeToday = !legacy || e.agendaPreference === "include" || date !== today ||
    Boolean(eventType && eventType !== "normal");
  const agenda = allowed && opted && !config?.completed && Boolean(nextDate) &&
    (repeat || (!confirmed && phase !== "past" && includeToday));
  const daily = allowed && (phase !== "past" || (!ordinary && (confirmed || legacy)));
  const history = allowed && confirmed && !ordinary && end <= today;
  const overdue = allowed && opted && review && !config?.completed;
  return {phase, nextDate, legacy, conflict, hidden, daily, history, agenda, overdue, review} as const;
}

export function newEventPolicy(input: EventPolicyFields = {}): Required<EventPolicyFields> {
  if (!validPolicy(input)) throw Error("事件安排或发生状态无效");
  return {
    agendaPreference: input.agendaPreference ?? "auto",
    archivePolicy: input.archivePolicy ?? "memory",
    occurrenceStatus: input.occurrenceStatus ?? "pending",
  };
}

export function validateDecision(row: PolicyEvent, today: string) {
  if (!validPolicy(row)) throw Error("请检查安排和归档选项");
  if (row.occurrenceStatus === "occurred" || row.occurrenceStatus === "notOccurred") {
    const policy = eventPolicy(row, today);
    if (policy.phase === "invalid" || policy.conflict) throw Error("请先修正日期，未来的事件只能待确认或取消。");
  }
}
