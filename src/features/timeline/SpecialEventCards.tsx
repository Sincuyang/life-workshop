import { useEffect, useState, type ReactNode } from "react";
import { AlarmClock, Award, Check, CheckCircle2, Heart, Sun, Timer } from "lucide-react";
import type { TimelineEvent } from "../../types";
import {
  anniversaryStatus,
  countdownStatus,
  countdownThemeLabels,
  deadlineParts,
  deadlineStatus,
  formatSpecialDate,
  holidayStatus,
  holidayTypeLabels,
} from "./specialEvents";
import { localDateKey } from "../../importantEvents";

interface SpecialProps {
  event: TimelineEvent;
  imageUrl: string;
  videoUrl?: string;
  dark: boolean;
  onToggleDeadline?: () => void;
}

function useClock(interval = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, interval);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [interval]);
  return now;
}

function SmallBadge({ children, color }: { children: ReactNode; color: string }) {
  return <span className="shrink-0 rounded-full px-2.5 py-1 text-[17px] font-semibold" style={{ color, backgroundColor: `${color}1c` }}>{children}</span>;
}

function MoodChip({ mood }: { mood: TimelineEvent["mood"] }) {
  if (!mood) return null;
  return <span data-event-mood-badge={`${mood.id}:${mood.label}`} title={`心情：${mood.label}`} aria-label={`心情：${mood.label}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-100 text-[22px] leading-none shadow-sm ring-1 ring-amber-300/80 dark:bg-amber-300/20 dark:ring-amber-300/35">{mood.emoji}</span>;
}

function MediaBadge({ event, videoUrl }: { event: TimelineEvent; videoUrl?: string }) {
  if (!videoUrl) return null;
  const live = (event.mediaMode ?? "video") === "live";
  return <span data-special-media-badge={live ? "live" : "video"} className="shrink-0 rounded-full bg-rose-600/90 px-2.5 py-1 text-[14px] font-bold tracking-wide text-white">{live ? "LIVE" : "视频"}</span>;
}

export function AnniversaryCard({ event, videoUrl, dark }: SpecialProps) {
  const now = useClock();
  const status = anniversaryStatus(event.date, Boolean(event.specialConfig?.yearly), localDateKey(new Date(now)));
  const gold = dark ? "#e7c987" : "#a87832";
  return <div data-special-body="anniversary" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5" style={{ background: dark ? "linear-gradient(145deg,#2a241d,#292026 60%,#34242d)" : "linear-gradient(145deg,#fffaf1,#fff0f2 62%,#fce5ec)" }}>
    {videoUrl && <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"/>}
    <svg className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 opacity-40" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" stroke={gold} strokeWidth="1.5"/><circle cx="60" cy="60" r="36" fill="none" stroke={gold} strokeWidth="1" strokeDasharray="3 5"/><path d="M60 36l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill={gold}/></svg>
    <div className="relative flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-full border" style={{ color: gold, borderColor: `${gold}55`, backgroundColor: `${gold}16` }}><Heart className="h-6 w-6" /></span><strong className="min-w-0 flex-1 truncate text-[25px] font-semibold tracking-tight">{event.title}</strong><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={gold}>纪念日</SmallBadge></div>
    <div className="relative flex flex-1 items-center justify-center gap-3 py-2">
      {status.state === "today" ? <div className="text-center"><span className="block text-[40px] font-semibold tracking-tight" style={{ color: gold }}>今天是纪念日</span><span className="mt-1 block text-[19px] text-muted-foreground">{status.years > 0 ? `第 ${status.years + 1} 周年` : "值得记住的一天"}</span></div> : <div className="flex items-end gap-2" style={{ color: gold }}><span className="pb-2 text-[20px] font-medium">{status.state === "past" ? "已过去" : event.specialConfig?.yearly ? "距离下次还有" : "还有"}</span><strong className="text-[58px] font-semibold leading-none tracking-[-.04em]">{status.days}</strong><span className="pb-2 text-[20px]">天</span></div>}
    </div>
    <div className="relative flex items-center justify-between gap-2 text-[17px] text-muted-foreground"><span>{formatSpecialDate(status.targetDate)}</span><span>{event.specialConfig?.yearly ? `每年重复${status.years > 0 ? ` · 已陪伴 ${status.years} 年` : ""}` : "单次纪念"}</span></div>
  </div>;
}

export function HolidayCard({ event, imageUrl, videoUrl, dark }: SpecialProps) {
  const now = useClock();
  const status = holidayStatus(event.date, event.specialConfig?.endDate, localDateKey(new Date(now)));
  const label = holidayTypeLabels[event.specialConfig?.holidayType ?? "other"];
  const stateText = status.state === "ongoing" ? `进行中 · 还剩 ${status.remainingDays} 天` : status.state === "upcoming" ? `还有 ${status.remainingDays} 天` : "已结束";
  return <div data-special-body="holiday" className="absolute inset-0 overflow-hidden" style={{ background: dark ? "linear-gradient(135deg,#142a2a,#17293a)" : "linear-gradient(135deg,#e8f9ef,#e7f5fa)" }}>
    <div className="relative flex h-[44%] items-center gap-3 px-5 pt-4"><span className="grid h-11 w-11 place-items-center rounded-xl bg-white/65 text-emerald-700"><Sun className="h-6 w-6" /></span><div className="min-w-0 flex-1"><strong className="block truncate text-[26px] font-semibold tracking-tight">{event.title}</strong><span className="text-[17px] text-muted-foreground">{label}</span></div><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={status.state === "ended" ? "#64748b" : "#268567"}>{stateText}</SmallBadge></div>
    <div className="absolute inset-x-0 top-[42%] h-[36%] overflow-hidden">{videoUrl ? <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none h-full w-full object-cover opacity-90"/> : imageUrl ? <img src={imageUrl} alt="" draggable={false} className="h-full w-full object-cover opacity-90" /> : <svg viewBox="0 0 520 110" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true"><circle cx="430" cy="26" r="18" fill="#ffd166" opacity=".8"/><path d="M0 74 Q80 22 165 72 T330 68 T520 58 V110 H0Z" fill={dark ? "#23564f" : "#7bd3ae"}/><path d="M0 91 Q120 55 235 91 T520 80 V110 H0Z" fill={dark ? "#1e4a48" : "#4db999"} opacity=".9"/></svg>}</div>
    <div className="absolute inset-x-0 bottom-0 flex h-[24%] items-center justify-between gap-3 bg-card/70 px-5 text-[17px] text-muted-foreground"><span className="truncate">{formatSpecialDate(event.date)} → {formatSpecialDate(status.endDate)}</span><strong className="shrink-0 font-semibold text-foreground">共 {status.totalDays} 天</strong></div>
  </div>;
}

export function DeadlineCard({ event, videoUrl, dark, onToggleDeadline }: SpecialProps) {
  const now = useClock(1000);
  const status = deadlineStatus(event.date, event.specialConfig, now);
  const colors = { normal: "#c9781d", attention: "#d46b22", urgent: "#d54b26", critical: "#c62f3d", overdue: "#991b35", completed: "#2f8f65" } as const;
  const labels = { normal: "正常", attention: "需要关注", urgent: "紧急", critical: "不足 24 小时", overdue: "已逾期", completed: "已完成" } as const;
  const color = colors[status.state];
  const parts = deadlineParts(status.remainingMs);
  return <div data-special-body="deadline" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5" style={{ background: dark ? `linear-gradient(145deg,hsl(var(--card)),color-mix(in srgb,${color} 20%,hsl(var(--card))))` : `linear-gradient(145deg,#fffdf9,color-mix(in srgb,${color} 12%,white))`, borderLeft: `5px solid ${color}` }}>
    {videoUrl && <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-10"/>}
    <div className="relative flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl" style={{ color, backgroundColor: `${color}18` }}>{status.state === "completed" ? <CheckCircle2 className="h-6 w-6" /> : <AlarmClock className="h-6 w-6" />}</span><strong className="min-w-0 flex-1 truncate text-[25px] font-semibold tracking-tight">{event.title}</strong><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={color}>{labels[status.state]}</SmallBadge></div>
    <div className="flex flex-1 items-center justify-center py-2">{status.state === "completed" ? <div className="text-[38px] font-semibold" style={{ color }}>任务已完成</div> : status.state === "overdue" ? <div className="text-center"><span className="block text-[46px] font-semibold leading-none" style={{ color }}>已逾期 {parts.days > 0 ? `${parts.days} 天` : `${Math.max(1, parts.hours)} 小时`}</span><span className="mt-2 block text-[18px] text-muted-foreground">截止时间已经过去</span></div> : <div className="grid w-full grid-cols-3 gap-2 text-center"><TimeCell value={parts.days} label="天" color={color}/><TimeCell value={parts.hours} label="小时" color={color}/><TimeCell value={parts.minutes} label="分钟" color={color}/></div>}</div>
    <div className="flex items-center justify-between gap-2 text-[16px] text-muted-foreground"><span>{formatSpecialDate(event.date)} {event.specialConfig?.dueTime || "23:59"}</span><button type="button" data-toggle-deadline onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()} onClick={(clickEvent) => { clickEvent.stopPropagation(); onToggleDeadline?.(); }} className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 font-medium text-foreground transition hover:bg-secondary"><Check className="h-4 w-4"/>{event.specialConfig?.completed ? "恢复未完成" : "标记完成"}</button></div>
  </div>;
}

function TimeCell({ value, label, color }: { value: number; label: string; color: string }) {
  return <div className="rounded-xl border bg-card/50 px-2 py-2"><strong className="block text-[38px] font-semibold leading-none tabular-nums" style={{ color }}>{String(value).padStart(2, "0")}</strong><span className="mt-1 block text-[16px] text-muted-foreground">{label}</span></div>;
}

export function CountdownCard({ event, videoUrl, dark }: SpecialProps) {
  const now = useClock(1000);
  const status = countdownStatus(event.date, event.specialConfig, now);
  const theme = event.specialConfig?.countdownTheme ?? "blue";
  const themeColors = { blue: ["#2563eb", "#38bdf8"], indigo: ["#4338ca", "#6366f1"], violet: ["#7c3aed", "#c084fc"] }[theme];
  return <div data-special-body="countdown" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5" style={{ background: dark ? `linear-gradient(145deg,hsl(var(--card)),color-mix(in srgb,${themeColors[0]} 28%,hsl(var(--card))))` : `linear-gradient(145deg,#f8fbff,color-mix(in srgb,${themeColors[1]} 15%,white))`, borderTop: `4px solid ${themeColors[0]}` }}>
    {videoUrl && <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-10"/>}
    <svg className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 opacity-20" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" stroke={themeColors[0]} strokeWidth="2"/><circle cx="60" cy="60" r="34" fill="none" stroke={themeColors[1]} strokeWidth="8" strokeDasharray="150 214" strokeLinecap="round" transform="rotate(-90 60 60)"/></svg>
    <div className="relative flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl text-white" style={{ background: `linear-gradient(135deg,${themeColors[0]},${themeColors[1]})` }}><Timer className="h-6 w-6" /></span><div className="min-w-0 flex-1"><strong className="block truncate text-[25px] font-semibold tracking-tight">{event.title}</strong><span className="text-[16px] text-muted-foreground">倒计时 · {countdownThemeLabels[theme]}</span></div><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={themeColors[0]}>{event.date}</SmallBadge></div>
    <div className="relative flex flex-1 items-center justify-center">{status.reached ? <div className="text-center"><strong className="block text-[42px] font-semibold tracking-tight" style={{ color: themeColors[0] }}>目标日已到达</strong><span className="text-[18px] text-muted-foreground">{event.description || event.title}</span></div> : <div className="grid w-full grid-cols-[1.25fr_1fr_1fr] gap-2 text-center"><CountdownCell value={status.days} label="DAYS" primary color={themeColors[0]}/><CountdownCell value={status.hours} label="HOURS" color={themeColors[0]}/><CountdownCell value={status.minutes} label="MINUTES" color={themeColors[0]}/></div>}</div>
    <div className="relative flex items-center justify-between gap-3 text-[16px] text-muted-foreground"><span className="min-w-0 truncate">{event.description || "等待目标日到来"}</span><span className="shrink-0">{formatSpecialDate(event.date)}</span></div>
  </div>;
}

function CountdownCell({ value, label, color, primary = false }: { value: number; label: string; color: string; primary?: boolean }) {
  return <div><strong className={`block font-semibold leading-none tabular-nums tracking-[-.04em] ${primary ? "text-[52px]" : "text-[42px]"}`} style={{ color }}>{String(value).padStart(2, "0")}</strong><span className="mt-1 block text-[14px] font-semibold tracking-[.12em] text-muted-foreground">{label}</span></div>;
}

export function MilestoneCard({ event, imageUrl, videoUrl, dark }: SpecialProps) {
  const gold = dark ? "#e5c980" : "#b2863e";
  return <div data-special-body="milestone" className="absolute inset-0 overflow-hidden" style={{ background: dark ? "linear-gradient(140deg,#1c2438,#282142 62%,#322a39)" : "linear-gradient(140deg,#f4f6fb,#f0edf8 58%,#f8f1e6)", borderTop: `4px solid ${gold}` }}>
    <svg className="pointer-events-none absolute -right-8 -top-9 h-36 w-36 opacity-30" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 14l11 20 23 3-17 16 4 23-21-11-21 11 4-23-17-16 23-3z" fill="none" stroke={gold} strokeWidth="2"/><circle cx="60" cy="60" r="46" fill="none" stroke={gold} strokeWidth="1" strokeDasharray="2 5"/></svg>
    {(videoUrl || imageUrl) && <div className="absolute inset-y-0 right-0 w-[38%] overflow-hidden">{videoUrl ? <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none h-full w-full object-cover opacity-85"/> : <img src={imageUrl} alt="" draggable={false} className="h-full w-full object-cover opacity-85"/>}<div className="absolute inset-0" style={{ background: dark ? "linear-gradient(90deg,#222038,transparent)" : "linear-gradient(90deg,#f2eff8,transparent)" }}/></div>}
    <div className="relative flex h-full flex-col p-5">
      <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-full border text-[#f7e3b0]" style={{ background: `linear-gradient(145deg,#252b46,#44365f)`, borderColor: gold }}><Award className="h-6 w-6"/></span><div className="min-w-0 flex-1"><span className="text-[16px] font-medium tracking-wide" style={{ color: gold }}>人生里程碑</span><strong className="block truncate text-[29px] font-semibold tracking-tight">{event.title}</strong></div><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={gold}>重要节点</SmallBadge></div>
      <p className="mt-3 line-clamp-3 max-w-[76%] text-[19px] leading-relaxed text-muted-foreground">{event.description || "一个重要的人生节点"}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t pt-2 text-[16px] text-muted-foreground" style={{ borderColor: `${gold}35` }}><span>{formatSpecialDate(event.date)}</span><span>{event.specialConfig?.stage || "人生阶段"}</span></div>
    </div>
  </div>;
}
