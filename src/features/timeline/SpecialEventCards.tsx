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
  const gold = dark ? "#e7c987" : "#964254";
  return <div data-special-body="anniversary" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5" style={{ background: dark ? "linear-gradient(145deg,#2a241d,#292026 60%,#34242d)" : "linear-gradient(145deg,#fffaf1,#fff0f2 62%,#fce5ec)" }}>
    {videoUrl && <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"/>}
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 390 260" preserveAspectRatio="none">
      {[0,1].map(side=><g key={side} transform={side ? "translate(390,260) rotate(180)" : ""}>
        <path d="M-14 172 Q32 154 39 100 T114 66" stroke="#bb8158" strokeWidth="1.5" fill="none"/>
        <path d="M22 140 Q-5 112 12 97 Q25 106 22 140 M53 77 Q58 50 87 50Q80 69 53 77 M63 73Q82 71 91 89Q71 90 63 73" fill="#83a68b"/>
        <g transform="translate(35 112)">{[0,72,144,216,288].map(a=><ellipse key={a} transform={"rotate("+a+")"} cy="-11" rx="8" ry="12" fill="#df8295" opacity=".82"/>)}<circle r="5" fill="#ffda87"/></g>
        <circle cx="103" cy="63" r="4" fill="#c78573"/>
      </g>)}
    </svg>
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
  return <div data-special-body="deadline" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5" style={{ background: dark ? `linear-gradient(145deg,hsl(var(--card)),color-mix(in srgb,${color} 20%,hsl(var(--card))))` : `linear-gradient(145deg,#fffdf9,color-mix(in srgb,${color} 12%,white))`, borderLeft: `10px solid ${color}` }}>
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
  return <div data-special-body="countdown" className="absolute inset-0 flex min-h-0 flex-col overflow-hidden p-5 text-white" style={{background: `radial-gradient(ellipse at 90% 110%, ${themeColors[0]}, transparent 70%),#121b35`}}>
    {videoUrl && <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-10"/>}
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 380 270" preserveAspectRatio="none">
      <g transform="rotate(-22 190 135)" fill="none" stroke="#b4cfef" strokeWidth="1" opacity=".38">
        <ellipse cx="190" cy="135" rx="224" ry="79"/><ellipse cx="190" cy="135" rx="232" ry="94" strokeDasharray="4 7"/>
      </g>
      {[[38,90],[30,190],[115,70],[247,79],[344,184],[122,218],[280,212],[300,94],[193,82],[44,210]].map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r={i%3?1.4:2.6} fill="#eefaff"/>)}
    </svg>
    <div className="relative flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl text-white" style={{ background: `linear-gradient(135deg,${themeColors[0]},${themeColors[1]})` }}><Timer className="h-6 w-6" /></span><div className="min-w-0 flex-1"><strong className="block truncate text-[25px] font-semibold tracking-tight">{event.title}</strong><span className="text-[16px] text-muted-foreground">倒计时 · {countdownThemeLabels[theme]}</span></div><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color="#c4dcff">{event.date}</SmallBadge></div>
    <div className="relative flex flex-1 items-center justify-center">{status.reached ? <div className="text-center"><strong className="block text-[42px] font-semibold tracking-tight" style={{ color: "#f0f6ff" }}>目标日已到达</strong><span className="text-[18px] text-muted-foreground">{event.description || event.title}</span></div> : <div className="grid w-full grid-cols-[1.25fr_1fr_1fr] gap-2 text-center"><CountdownCell value={status.days} label="天" primary color="#f0f6ff"/><CountdownCell value={status.hours} label="小时" color="#f0f6ff"/><CountdownCell value={status.minutes} label="分钟" color="#f0f6ff"/></div>}</div>
    <div className="relative flex items-center justify-between gap-3 text-[16px] text-muted-foreground"><span className="min-w-0 truncate">{event.description || "等待目标日到来"}</span><span className="shrink-0">{formatSpecialDate(event.date)}</span></div>
  </div>;
}

function CountdownCell({ value, label, color, primary = false }: { value: number; label: string; color: string; primary?: boolean }) {
  return <div><strong className={`block font-semibold leading-none tabular-nums tracking-[-.04em] ${primary ? "text-[52px]" : "text-[42px]"}`} style={{ color, fontSize: String(value).length > 3 ? 32 : undefined }}>{String(value).padStart(2, "0")}</strong><span className="mt-1 block text-[14px] font-semibold tracking-[.12em] text-muted-foreground">{label}</span></div>;
}

export function MilestoneCard({ event, imageUrl, videoUrl, dark }: SpecialProps) {
  const gold = dark ? "#e5c980" : "#b2863e";
  return <div data-special-body="milestone" className="absolute inset-0 overflow-hidden" style={{background:dark?"#242130":"#fff6db",border:"7px double "+gold}}>
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 480 330" preserveAspectRatio="none">
      <g stroke={gold} opacity=".26">{Array.from({length:36},(_,i)=><path key={i} transform={"rotate("+i*10+" 392 185)"} d="M392 103V-80"/>)}</g>
      <path d="M80 325L230 215 274 240 372 122 475 236 480 330Z" fill={gold} opacity=".28"/>
      <path d="M197 330L316 229 342 246 420 169 480 223V330Z" fill={gold} opacity=".4"/>
      <path d="M372 122V60l51 17-51 16" stroke="#b5532c" strokeWidth="4" fill="#d76939"/>
    </svg>
    {(videoUrl || imageUrl) && <div className="absolute top-[26%] right-[5%] h-[52%] w-[33%] rotate-3 overflow-hidden rounded-t-full border-4 border-white shadow-md">{videoUrl ? <video data-special-video data-media-mode={event.mediaMode ?? "video"} src={videoUrl} autoPlay muted playsInline loop={event.mediaMode === "live"} preload="metadata" className="pointer-events-none h-full w-full object-cover opacity-85"/> : <img src={imageUrl} alt="" draggable={false} className="h-full w-full object-cover opacity-85"/>}</div>}
    <div className="relative flex h-full flex-col p-5">
      <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-full border text-[#f7e3b0]" style={{ background: `linear-gradient(145deg,#252b46,#44365f)`, borderColor: gold }}><Award className="h-6 w-6"/></span><div className="min-w-0 flex-1"><span className="text-[16px] font-medium tracking-wide" style={{ color: gold }}>人生里程碑</span><strong className="block truncate text-[29px] font-semibold tracking-tight">{event.title}</strong></div><MediaBadge event={event} videoUrl={videoUrl}/><MoodChip mood={event.mood}/><SmallBadge color={gold}>重要节点</SmallBadge></div>
      <p className="mt-3 line-clamp-3 max-w-[56%] text-[19px] leading-relaxed text-muted-foreground">{event.description || "一个重要的人生节点"}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t pt-2 text-[16px] text-muted-foreground" style={{ borderColor: `${gold}35` }}><span>{formatSpecialDate(event.date)}</span><span>{event.specialConfig?.stage || "人生阶段"}</span></div>
    </div>
  </div>;
}
