export function monthCells(month: string) {
  const [year, number] = month.split("-").map(Number);
  const offset = new Date(year, number - 1, 1).getDay();
  const count = new Date(year, number, 0).getDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
    const day = i + 1 - offset;
    return day > 0 && day <= count ? month + "-" + String(day).padStart(2, "0") : "";
  });
}

export function adjacentMonth(month: string, delta: number) {
  const [year, number] = month.split("-").map(Number);
  const next = new Date(year, number - 1 + delta, 1);
  return next.getFullYear() < 2000 || next.getFullYear() > 2100 ? month :
    next.getFullYear() + "-" + String(next.getMonth() + 1).padStart(2, "0");
}

export const CALENDAR_FIRST_MONTH = "2000-01";
export const CALENDAR_LAST_MONTH = "2100-12";
export const CALENDAR_TOTAL_MONTHS = 101 * 12;
/** Fixed virtual-row height in px. Shared with the real scroll geometry in JournalPage. */
export const CALENDAR_MONTH_HEIGHT = 360;

const clampIndex = (value: number, total: number) => Math.max(0, Math.min(total - 1, Number.isFinite(value) ? Math.floor(value) : 0));

/** Zero-based index across the full supported axis; accepts only real YYYY-MM months in 2000–2100. */
export function monthIndex(month: string, total = CALENDAR_TOTAL_MONTHS) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return -1;
  const [year, number] = month.split("-").map(Number);
  if (year < 2000 || year > 2100) return -1;
  const index = (year - 2000) * 12 + number - 1;
  return index >= 0 && index < total ? index : -1;
}

export function monthFromIndex(index: number, total = CALENDAR_TOTAL_MONTHS) {
  const safe = clampIndex(index, total);
  return Math.floor(safe / 12) + 2000 + "-" + String(safe % 12 + 1).padStart(2, "0");
}

export function calendarMonthLabel(month: string) {
  const [year, number] = month.split("-").map(Number);
  return `${year}年${number}月`;
}

export function calendarMonths(start: number, endExclusive: number, total = CALENDAR_TOTAL_MONTHS) {
  const startIndex = Math.max(0, Math.min(total, Math.floor(start)));
  const end = Math.max(startIndex, Math.min(total, Math.ceil(endExclusive)));
  return Array.from({ length: end - startIndex }, (_, offset) => ({ index: startIndex + offset, month: monthFromIndex(startIndex + offset, total) }));
}

/**
 * Which month owns the visual reading line just inside the top edge?
 * Using the top 64px (instead of a rounded scrollTop month) keeps the title in
 * step with the month the user is actually looking at.
 */
export function calendarMonthAtScroll(scrollTop: number, viewportHeight: number, monthHeight = CALENDAR_MONTH_HEIGHT, total = CALENDAR_TOTAL_MONTHS) {
  const top = Math.max(0, Number.isFinite(scrollTop) ? scrollTop : 0);
  const height = Math.max(0, Number.isFinite(viewportHeight) ? viewportHeight : 0);
  const probe = Math.min(64, height * 0.25);
  return clampIndex(Math.floor((top + probe) / monthHeight), total);
}

/** Inclusive start, exclusive end, with overscan months kept mounted around the viewport. */
export function calendarVisibleWindow(scrollTop: number, viewportHeight: number, monthHeight = CALENDAR_MONTH_HEIGHT, total = CALENDAR_TOTAL_MONTHS, overscan = 1) {
  const top = Math.max(0, Number.isFinite(scrollTop) ? scrollTop : 0);
  const height = Math.max(0, Number.isFinite(viewportHeight) ? viewportHeight : 0);
  const start = Math.max(0, Math.floor(top / monthHeight) - Math.max(0, overscan));
  const end = Math.min(total, Math.ceil((top + height) / monthHeight) + Math.max(0, overscan));
  return { start, end: Math.max(start + 1, end) };
}
