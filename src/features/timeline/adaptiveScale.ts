import { AXIS, RANGE_START_MS, TIME_RANGE, axisXToTime, timeToAxisX } from "./coords";

export type ScaleMode = "century" | "decade" | "year" | "month" | "week" | "day";
export type ScaleTone = "foreground" | "muted" | "accent";

export interface ScaleTick {
  key: string;
  x: number;
  length: number;
  width: number;
  opacity: number;
}

export interface ScaleLabel {
  key: string;
  x: number;
  text: string;
  offsetY: number;
  fontSize: number;
  opacity: number;
  weight: number;
  tone: ScaleTone;
}

export interface AdaptiveScaleResult {
  mode: ScaleMode;
  pixelsPerYear: number;
  ticks: ScaleTick[];
  labels: ScaleLabel[];
}

const DAY_MS = 86_400_000;
const axisWidth = AXIS.endX - AXIS.startX;
const rangeMs = new Date(TIME_RANGE.endYear + 1, 0, 1).getTime() - RANGE_START_MS;
const worldPxPerMs = axisWidth / rangeMs;
const smooth = (value: number, min: number, max: number) => Math.max(0, Math.min(1, (value - min) / (max - min)));

function monthDays(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function localTime(year: number, monthIndex: number, day = 1, hour = 0) {
  return new Date(year, monthIndex, day, hour).getTime();
}

/**
 * Computes calendar ticks from screen-space spacing. The actual time domain never changes;
 * only the visible precision layers change with the camera.
 */
export function buildAdaptiveScale(zoom: number, viewStartX: number, viewEndX: number): AdaptiveScaleResult {
  const ticks: ScaleTick[] = [];
  const labels: ScaleLabel[] = [];
  const pixelsPerYear = worldPxPerMs * DAY_MS * 365.2425 * zoom;
  const pixelsPerMonth = pixelsPerYear / 12;
  const pixelsPerWeek = (pixelsPerYear / 365.2425) * 7;
  const pixelsPerDay = pixelsPerYear / 365.2425;
  const pixelsPerHour = pixelsPerDay / 24;
  const pad = 64 / zoom;
  const visibleStart = axisXToTime(viewStartX - pad);
  const visibleEnd = axisXToTime(viewEndX + pad);
  const startDate = new Date(Math.max(RANGE_START_MS, visibleStart));
  const endDate = new Date(Math.min(new Date(TIME_RANGE.endYear + 1, 0, 1).getTime() - 1, visibleEnd));
  const startYear = startDate.getFullYear();
  const endYear = endDate.getFullYear();

  let mode: ScaleMode;
  if (pixelsPerYear < 58) mode = pixelsPerYear * 10 < 48 ? "century" : "decade";
  else if (pixelsPerMonth < 58) mode = "year";
  else if (pixelsPerWeek < 62) mode = "month";
  else if (pixelsPerDay < 58) mode = "week";
  else mode = "day";

  const addTick = (key: string, time: number, length: number, width: number, opacity = 1) => {
    ticks.push({ key, x: timeToAxisX(time), length, width, opacity });
  };
  const addLabel = (key: string, time: number, text: string, offsetY: number, fontSize: number, opacity: number, weight: number, tone: ScaleTone) => {
    labels.push({ key, x: timeToAxisX(time), text, offsetY, fontSize, opacity, weight, tone });
  };

  // Always provide structural year/decade marks in the visible interval.
  for (let year = Math.max(TIME_RANGE.startYear, startYear - 1); year <= Math.min(TIME_RANGE.endYear, endYear + 1); year += 1) {
    const time = localTime(year, 0, 1);
    const decade = year % 10 === 0;
    const century = year === TIME_RANGE.startYear || year === TIME_RANGE.endYear;
    if (decade && pixelsPerYear * 10 >= 4.5) {
      addTick(`decade-${year}`, time, century ? 11 : 8, century ? 1.6 : 1.25, century ? 0.85 : 0.58);
    } else if (!decade && pixelsPerYear >= 8) {
      addTick(`year-${year}`, time, 4, 0.85, 0.3 + smooth(pixelsPerYear, 8, 24) * 0.3);
    }
  }

  if (mode === "century" || mode === "decade") {
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      const time = localTime(year, 0, 1);
      const decade = year % 10 === 0;
      const boundary = year === TIME_RANGE.startYear || year === TIME_RANGE.endYear;
      if (mode === "century") {
        if (boundary) addLabel(`century-label-${year}`, time, String(year), -47, 16, 1, 700, "foreground");
        else if (decade && pixelsPerYear * 10 >= 30) addLabel(`decade-minor-${year}`, time, String(year), -34, 11, 0.65, 550, "muted");
      } else if (decade || boundary) {
        addLabel(`decade-label-${year}`, time, String(year), boundary ? -47 : -34, boundary ? 16 : 12.5, 1, boundary ? 700 : 620, boundary ? "foreground" : "muted");
      }
    }
  }

  if (pixelsPerYear >= 44) {
    const yearLabelOpacity = mode === "year" || mode === "month" || mode === "week" || mode === "day" ? 1 : smooth(pixelsPerYear, 44, 58);
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      if (year % 10 === 0 && mode === "decade") continue;
      addLabel(`year-label-${year}`, localTime(year, 0, 1), String(year), mode==="year"||mode==="decade"?-29:-42, mode === "year" ? 12 : 11.5, yearLabelOpacity, 550, "foreground");
    }
  }

  if (pixelsPerMonth >= 8) {
    const monthTickOpacity = 0.25 + smooth(pixelsPerMonth, 8, 18) * 0.28;
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      for (let month = 1; month < 12; month += 1) {
        const time = localTime(year, month, 1);
        if (time < visibleStart - DAY_MS * 31 || time > visibleEnd + DAY_MS * 31) continue;
        addTick(`month-${year}-${month + 1}`, time, pixelsPerMonth >= 34 ? 6 : 4.5, 0.8, monthTickOpacity);
      }
    }
  }

  if (mode === "year" && pixelsPerMonth >= 8) {
    const monthLabels = pixelsPerMonth >= 51;
    const quarterSpacing = pixelsPerMonth * 3;
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      for (let month = 0; month < 12; month += 1) {
        const time = localTime(year, month, 1);
        if (time < visibleStart - DAY_MS * 31 || time > visibleEnd + DAY_MS * 31) continue;
        const quarter = month % 3 === 0;
        if (monthLabels) addLabel(`month-label-${year}-${month}`, time, `${month + 1}月`, 25, 15, 1, 650, "accent");
        else if (!monthLabels && quarter && pixelsPerYear >= 72 && quarterSpacing >= 41) addLabel(`quarter-label-${year}-${month}`, time, `${month + 1}月`, 25, 15, 1, 650, "accent");
      }
    }
  }

  if (mode === "month" || mode === "week" || mode === "day") {
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      for (let month = 0; month < 12; month += 1) {
        const time = localTime(year, month, 1);
        if (time < visibleStart - DAY_MS * 31 || time > visibleEnd + DAY_MS * 31) continue;
        if (mode === "month" || pixelsPerMonth >= 44) {
          const text = `${month + 1}月`;
          addLabel(`primary-month-${year}-${month}`, time, text, -24, 17, 1, 700, "accent");
        }
      }
    }
  }

  if ((mode === "month" || mode === "week") && pixelsPerWeek >= 9) {
    const weekOpacity = 0.26 + smooth(pixelsPerWeek, 9, 24) * 0.48;
    const showWeekLabels = pixelsPerWeek >= 44 && mode === "month";
    for (let year = Math.max(TIME_RANGE.startYear, startYear); year <= Math.min(TIME_RANGE.endYear, endYear); year += 1) {
      for (let month = 0; month < 12; month += 1) {
        for (const day of [8, 15, 22, 29]) {
          if (day > monthDays(year, month)) continue;
          const time = localTime(year, month, day);
          if (time < visibleStart || time > visibleEnd) continue;
          addTick(`week-${year}-${month}-${day}`, time, mode === "week" ? 6 : 4.5, mode === "week" ? 1 : 0.8, mode === "week" ? 0.65 : weekOpacity);
          if (showWeekLabels) addLabel(`week-label-${year}-${month}-${day}`, time, `${day}日`, 24, 15, 1, 650, "foreground");
        }
      }
    }
  }

  if (mode === "week") {
    const step=pixelsPerDay>=46?1:pixelsPerDay>=23?2:4;
    const opacity = smooth(pixelsPerDay, 9, 16);
    for (let year = startYear; year <= endYear; year += 1) {
      for (let month = 0; month < 12; month += 1) {
        const days = monthDays(year, month);
        for (let day = 1; day <= days; day += 1) {
          
          const time = localTime(year, month, day);
          if (time < visibleStart || time > visibleEnd) continue;
          if((day-1)%step===0)addLabel(`day-label-${year}-${month}-${day}`,time,`${day}日`,24,15,1,650,"foreground");
          if([1,8,15,22,29].includes(day))continue;
          addTick(`day-${year}-${month}-${day}`, time, 3.4, 0.7, opacity);
        }
      }
    }
  }

  if (mode === "day") {
    
    for (let year = startYear; year <= endYear; year += 1) {
      for (let month = 0; month < 12; month += 1) {
        const days = monthDays(year, month);
        for (let day = 1; day <= days; day += 1) {
          const time = localTime(year, month, day);
          if (time < visibleStart || time > visibleEnd) continue;
          addTick(`primary-day-${year}-${month}-${day}`, time, day === 1 ? 9 : 6.5, day === 1 ? 1.4 : 1, day === 1 ? 0.82 : 0.58);
          addLabel(`day-label-${year}-${month}-${day}`,time,`${day}日`,24,16,1,650,"foreground");
        }
      }
    }
    if (pixelsPerHour >= 12) {
      const hourStep = pixelsPerHour >= 44 ? 1 : pixelsPerHour >= 18 ? 3 : 6;
      const labelHours = pixelsPerHour >= 42 || (hourStep === 3 && pixelsPerHour * 3 >= 48);
      for (let year = startYear; year <= endYear; year += 1) {
        for (let month = 0; month < 12; month += 1) {
          const days = monthDays(year, month);
          for (let day = 1; day <= days; day += 1) {
            for (let hour = 0; hour < 24; hour += hourStep) {
              const time = localTime(year, month, day, hour);
              if (time < visibleStart || time > visibleEnd) continue;
              addTick(`hour-${year}-${month}-${day}-${hour}`, time, 3, 0.65, 0.28);
              if (labelHours && (hour % (hourStep === 1 ? 1 : 6) === 0)) addLabel(`hour-label-${year}-${month}-${day}-${hour}`, time, `${String(hour).padStart(2, "0")}:00`, 48, 11, 0.9, 480, "muted");
            }
          }
        }
      }
    }
  }

  // Keep a month reference when zoomed into the middle of a month.
  if((mode==="week"||mode==="day"||mode==="month")&&!labels.some(l=>l.text.endsWith("月")&&l.x>=viewStartX+24/zoom&&l.x<=viewEndX-24/zoom)){
    const x=(viewStartX+viewEndX)/2;
    const d=new Date(axisXToTime(x));
    if(d.getFullYear()>=TIME_RANGE.startYear&&d.getFullYear()<=TIME_RANGE.endYear)
      labels.push({key:"context-month",x,text:(d.getMonth()+1)+"月",offsetY:-24,fontSize:17,opacity:1,weight:700,tone:"accent"});
  }
  // Keep adjacent dates readable at month boundaries and scale transitions.
  const visible: ScaleLabel[] = [];
  const rightEdges = new Map<number, number>();
  for (const label of labels.sort((a, b) => a.x - b.x)) {
    if (label.opacity <= 0) continue;
    const halfWidth = Array.from(label.text).reduce((sum, char) =>
      sum + (char.charCodeAt(0) < 128 ? 0.69 : 1.07) * label.fontSize / 2, 0);
    const center = label.x * zoom;
    if (center - halfWidth < (rightEdges.get(label.offsetY) ?? -Infinity) + (/[月日]$/.test(label.text)?11:5)) continue;
    rightEdges.set(label.offsetY, center + halfWidth);
    visible.push(label);
  }
  return { mode, pixelsPerYear, ticks, labels: visible };
}
