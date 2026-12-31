import type { ImportantEventInput, ImportantEventKind, ImportantEventPriority, ImportantEventRecord } from "./types";

export function planImportantImport(inputs: ImportantEventInput[], existing: ImportantEventInput[]) {
  const key = (e: ImportantEventInput) => JSON.stringify([e.title.trim(), e.startDate, e.endDate || e.startDate, e.kind]);
  const seen = new Set(existing.map(key));
  return inputs.map(input => {
    const id = key(input);
    const duplicate = seen.has(id);
    seen.add(id);
    return { input, duplicate };
  });
}

export const importantKindLabels: Record<ImportantEventKind, string> = {
  exam: "考试",
  holiday: "假期",
  deadline: "截止",
  milestone: "里程碑",
  anniversary: "纪念日",
  custom: "自定义",
};

export const importantPriorityLabels: Record<ImportantEventPriority, { label: string; hint: string; color: string }> = {
  P0: { label: "P0", hint: "硬截止 / 最重要", color: "#b54747" },
  P1: { label: "P1", hint: "重要", color: "#b17425" },
  P2: { label: "P2", hint: "普通提醒", color: "#64748b" },
};

const DAY_MS = 86_400_000;

function dateKeyToUtc(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function differenceInCalendarDays(from: string, to: string) {
  return Math.round((dateKeyToUtc(to) - dateKeyToUtc(from)) / DAY_MS);
}

export interface ImportantCountdown {
  phase: "upcoming" | "ongoing" | "past";
  number: number;
  state: string;
  unit: string;
  dayIndex?: number;
  totalDays?: number;
}

export function countdownFor(event: Pick<ImportantEventRecord, "startDate" | "endDate">, today: string): ImportantCountdown {
  const endDate = event.endDate || event.startDate;
  if (today < event.startDate) {
    const days = differenceInCalendarDays(today, event.startDate);
    return { phase: "upcoming", number: days, state: "还有", unit: "天" };
  }
  if (today > endDate) {
    const days = differenceInCalendarDays(endDate, today);
    return { phase: "past", number: days, state: "已过", unit: "天" };
  }
  const dayIndex = differenceInCalendarDays(event.startDate, today) + 1;
  const totalDays = differenceInCalendarDays(event.startDate, endDate) + 1;
  return { phase: "ongoing", number: dayIndex, state: "进行中", unit: totalDays > 1 ? `天 · 共 ${totalDays} 天` : "天", dayIndex, totalDays };
}

export function importantEventTouchesWindow(event: Pick<ImportantEventRecord, "startDate" | "endDate">, today: string, windowDays: number) {
  const endDate = event.endDate || event.startDate;
  const [year, month, day] = today.split("-").map(Number);
  const localEnd = new Date(year, month - 1, day + windowDays);
  const lastDay = localDateKey(localEnd);
  return event.startDate <= lastDay && endDate >= today;
}

export function defaultImportantEvents(now = new Date().toISOString()): ImportantEventRecord[] {
  const item = (
    id: string,
    title: string,
    kind: ImportantEventKind,
    priority: ImportantEventPriority,
    startDate: string,
    endDate?: string,
    description = "",
  ): ImportantEventRecord => ({
    id,
    title,
    description,
    kind,
    priority,
    startDate,
    endDate,
    builtIn: true,
    createdAt: now,
    updatedAt: now,
  });

  return [
    item("important_kaoyan", "2027 考研初试", "exam", "P0", "2026-12-19", "2026-12-20", "研究生招生考试初试；可作为示例修改或删除。"),
    item("important_guokao", "2027 国考笔试", "exam", "P1", "2026-11-28", "2026-11-29"),
    item("important_guangdong", "2027 广东省考笔试", "exam", "P1", "2026-12-06"),
    item("important_winter", "2027 寒假", "holiday", "P1", "2027-01-16", "2027-02-25"),
    item("important_semester", "2027 春季学期", "milestone", "P1", "2027-03-01", "2027-07-09"),
    item("important_summer", "2027 暑假", "holiday", "P1", "2027-07-10", "2027-08-26"),
    item("important_newyear", "2027 元旦", "holiday", "P2", "2027-01-01", "2027-01-03"),
    item("important_thesis", "毕业论文中期检查", "deadline", "P0", "2027-05-15", undefined, "示例截止事项，可在重要事件管理器中改为自己的日期。"),
    item("important_anniversary", "入学纪念日", "anniversary", "P2", "2026-09-01"),
  ];
}
