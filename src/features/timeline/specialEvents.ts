import type { SpecialEventConfig, TimelineEventType } from "../../types";
import { differenceInCalendarDays, localDateKey } from "../../importantEvents";

export const specialEventTypeMeta: Record<TimelineEventType, { label: string; description: string }> = {
  normal: { label: "普通事件", description: "文字、图片或图文混合卡片" },
  anniversary: { label: "纪念日", description: "周年、陪伴与下次纪念日" },
  holiday: { label: "假期", description: "起止日期、持续时间与假期状态" },
  deadline: { label: "截止日期 DDL", description: "精确倒计时、紧急程度与完成状态" },
  countdown: { label: "倒计时", description: "面向未来目标日的数字倒计时" },
  life: { label: "人生大事件", description: "恋爱、婚姻、住房与职业变化" },
  place: {label:"地点",description:"标记想去或到访的地方"},
  bond:{label:"情感卡片",description:"聊天、约会与共同回忆"},
  identity: {label:"专属卡片",description:"课程、技术、求职和创作"},
  activity: {label:"日常活动",description:"用图形记录日常"},
  memory: { label: "重要瞬间", description: "珍藏照片、心情和回忆" },
  milestone: { label: "人生里程碑", description: "重要节点、阶段与仪式感展示" },
};

export const deadlineThresholds = {
  criticalMs: 24 * 60 * 60 * 1000,
  urgentMs: 3 * 24 * 60 * 60 * 1000,
  attentionMs: 7 * 24 * 60 * 60 * 1000,
};

export const holidayTypeLabels: Record<NonNullable<SpecialEventConfig["holidayType"]>, string> = {
  statutory: "法定假期",
  school: "寒暑假",
  personal: "个人休假",
  other: "其他假期",
};

export const countdownThemeLabels: Record<NonNullable<SpecialEventConfig["countdownTheme"]>, string> = {
  blue: "晴空蓝",
  indigo: "靛蓝",
  violet: "柔紫",
};

function parseLocalDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateTimeMs(date: string, time?: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = (time || "00:00").split(":").map(Number);
  return new Date(year, month - 1, day, hour || 0, minute || 0, 0, 0).getTime();
}

function anniversaryDateForYear(start: string, year: number) {
  const [, month, day] = start.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  // February 29 observances use February 28 in non-leap years.
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

export function anniversaryStatus(startDate: string, yearly: boolean, today = localDateKey()) {
  if (!yearly) {
    const days = differenceInCalendarDays(today, startDate);
    return {
      state: days > 0 ? "past" as const : days < 0 ? "upcoming" as const : "today" as const,
      days: Math.abs(days),
      targetDate: startDate,
      years: Math.max(0, Number(today.slice(0, 4)) - Number(startDate.slice(0, 4))),
    };
  }
  const startYear = Number(startDate.slice(0, 4));
  const todayYear = Number(today.slice(0, 4));
  let targetDate = anniversaryDateForYear(startDate, todayYear);
  if (targetDate < today) targetDate = anniversaryDateForYear(startDate, todayYear + 1);
  const days = differenceInCalendarDays(today, targetDate);
  const thisYearDate = anniversaryDateForYear(startDate, todayYear);
  const anniversaryReached = thisYearDate <= today;
  return {
    state: days === 0 ? "today" as const : "upcoming" as const,
    days: Math.max(0, days),
    targetDate,
    years: Math.max(0, todayYear - startYear - (anniversaryReached ? 0 : 1)),
  };
}

export function holidayStatus(startDate: string, endDate: string | undefined, today = localDateKey()) {
  const end = endDate && endDate >= startDate ? endDate : startDate;
  const totalDays = differenceInCalendarDays(startDate, end) + 1;
  if (today < startDate) return { state: "upcoming" as const, totalDays, remainingDays: differenceInCalendarDays(today, startDate), endDate: end };
  if (today > end) return { state: "ended" as const, totalDays, remainingDays: 0, endDate: end };
  return { state: "ongoing" as const, totalDays, remainingDays: differenceInCalendarDays(today, end) + 1, endDate: end };
}

export function deadlineStatus(date: string, config: SpecialEventConfig | undefined, nowMs = Date.now()) {
  if (config?.completed) return { state: "completed" as const, remainingMs: 0 };
  const targetMs = dateTimeMs(date, config?.dueTime || "23:59");
  const remainingMs = targetMs - nowMs;
  if (remainingMs < 0) return { state: "overdue" as const, remainingMs };
  if (remainingMs <= deadlineThresholds.criticalMs) return { state: "critical" as const, remainingMs };
  if (remainingMs <= deadlineThresholds.urgentMs) return { state: "urgent" as const, remainingMs };
  if (remainingMs <= deadlineThresholds.attentionMs) return { state: "attention" as const, remainingMs };
  return { state: "normal" as const, remainingMs };
}

export function countdownStatus(date: string, config: SpecialEventConfig | undefined, nowMs = Date.now()) {
  const targetMs = dateTimeMs(date, config?.targetTime || "00:00");
  const remainingMs = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(remainingMs / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const seconds = Math.floor((remainingMs % 60_000) / 1000);
  return { reached: nowMs >= targetMs, remainingMs, days, hours, minutes, seconds };
}

export function deadlineParts(remainingMs: number) {
  const absolute = Math.max(0, remainingMs);
  const totalMinutes = Math.floor(absolute / 60_000);
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  };
}

export function formatSpecialDate(date: string) {
  const value = parseLocalDate(date);
  return `${value.getFullYear()}年${value.getMonth() + 1}月${value.getDate()}日`;
}
