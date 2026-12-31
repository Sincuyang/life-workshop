import { hiddenEvent } from "../lib/eventPolicy";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, BarChart3, Brain, Clock3, HeartPulse, Info, TimerReset } from "lucide-react";
import { analyzeMood, analyzeTimeAllocation, moodDescription, timeSlotLabels, weekdayLabels, type AnalysisRange } from "../analytics/timeAnalysis";
import { Button } from "../components/ui/button";
import { useAppStore } from "../store";
import { useTodayKey } from "../lib/useTodayKey";

function formatDuration(minutes: number) {
  if (!minutes) return "0 分钟";
  if (minutes < 60) return `${Math.round(minutes)} 分钟`;
  return `${(minutes / 60).toFixed(minutes < 600 ? 1 : 0)} 小时`;
}

function emotionLabel(value: number) {
  if (value >= 0.55) return "偏积极";
  if (value >= 0.15) return "略偏积极";
  if (value > -0.15) return "较为平稳";
  if (value > -0.55) return "略偏低落";
  return "偏低落";
}

export function InsightsPage() {
  const navigate = useNavigate();
  const { events:allEvents, activityIntervals } = useAppStore();
  const events = useMemo(()=>allEvents.filter(e=>!hiddenEvent(e)),[allEvents]);
  const [range, setRange] = useState<AnalysisRange>("30");
  const today = useTodayKey();
  const allocation = useMemo(() => analyzeTimeAllocation(events, activityIntervals, range), [events, activityIntervals, range, today]);
  const mood = useMemo(() => analyzeMood(events, range), [events, range, today]);
  const maxCategoryMinutes = Math.max(1, ...allocation.categories.map((item) => item.minutes));
  const rollingPoints = mood.points
    .map((point, index) => point.rolling === null ? null : { x: 22 + index * (556 / Math.max(1, mood.points.length - 1)), y: 90 - point.rolling * 68 })
    .filter((point): point is { x: number; y: number } => Boolean(point));
  const polyline = rollingPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const focusAvailable = allocation.focusSlots.some((slot) => slot.average !== null);
  const bestFocus = focusAvailable
    ? [...allocation.focusSlots].filter((slot) => slot.average !== null).sort((a, b) => (b.average ?? 0) - (a.average ?? 0))[0]
    : null;

  return <div className="scrollbar-thin h-full overflow-auto" data-insights-page>
    <div className="mx-auto grid w-full max-w-[1120px] grid-cols-1 gap-4 px-3 py-4 sm:gap-6 sm:px-5 sm:py-7 lg:px-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><div className="mb-1 flex items-center gap-2 text-xs font-medium text-primary"><Brain className="h-3.5 w-3.5"/>自我洞察 · 描述性分析</div><h2 className="text-xl font-semibold">时间、心情与专注模式</h2><p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">所有分析只在本机计算。它帮助你观察自己的记录规律，不对效率、价值或心理状态作评判。</p></div>
      </section>

      <div className="sticky top-0 z-10 -mx-1 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b bg-background px-1 py-2" data-insight-period>
        <span className="text-xs font-medium tabular-nums text-muted-foreground" aria-live="polite">
          {range === "all" ? "全部记录 · 截至 " : mood.points[0]?.date + " 至 "}{today}
        </span>
        <div className="grid w-full grid-cols-4 sm:w-auto rounded-lg border bg-card p-1 sm:flex" role="group" aria-label="统计范围" data-insights-range>{([["30", "近 30 天"], ["90", "近 90 天"], ["365", "近一年"], ["all", "全部"]] as Array<[AnalysisRange, string]>).map(([value, label]) => <button key={value} type="button" data-insights-range-option={value} aria-pressed={range === value} onClick={() => setRange(value)} className={`h-11 rounded-md px-1 text-xs sm:px-3 font-medium ${range === value ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}>{label}</button>)}</div>
      </div>

      <div className="rounded-xl border border-primary/20 bg-accent/45 px-4 py-3 text-xs leading-5 text-accent-foreground"><div className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0"/><span>按本地日期统计，含首尾两天，排除隐藏事件。时长只计算「时间区间」与所选日期重合的部分，心情按事件日期统计。</span></div></div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          ["已记录时长", formatDuration(allocation.totalMinutes)],
          ["时间区间", `${allocation.intervalCount} 段`],
          ["平均时长", formatDuration(allocation.averageMinutes)],
          ["短间隔", `${allocation.shortGapCount} 次`],
          ["平均心情", allocation.moodValence === null ? "—" : emotionLabel(allocation.moodValence)],
          ["平均专注度", allocation.focusScore === null ? "—" : `${Math.round(allocation.focusScore * 100)}%`],
        ].map(([label, value]) => <div key={label} className="rounded-2xl border bg-card p-4"><span className="text-xs text-muted-foreground">{label}</span><strong className="mt-2 block text-lg font-semibold tracking-tight">{value}</strong></div>)}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
        <section className="rounded-xl border bg-card p-5" data-insights-heatmap>
          <div className="mb-4 flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 text-sm font-semibold"><BarChart3 className="h-4 w-4 text-primary"/>星期 × 时段热力图</h3><p className="mt-1 text-xs text-muted-foreground">每个格子表示该时段记录的活动总时长，颜色越深代表记录时长越多。</p></div><span className="rounded-full bg-secondary px-2 py-1 text-xs text-muted-foreground">时长，不是效率评价</span></div>
          <div className="overflow-x-auto"><div className="min-w-[540px]"><div className="grid grid-cols-[44px_repeat(6,minmax(0,1fr))] gap-1"><span/><>{timeSlotLabels.map((slot) => <span key={slot} className="pb-1 text-center text-xs text-muted-foreground">{slot}</span>)}</></div>{allocation.heatmap.map((row, weekday) => <div key={weekdayLabels[weekday]} className="mt-1 grid grid-cols-[44px_repeat(6,minmax(0,1fr))] gap-1"><span className="grid place-items-center text-xs text-muted-foreground">{weekdayLabels[weekday]}</span>{row.map((hours, slot) => { const intensity = allocation.heatmapMax ? hours / allocation.heatmapMax : 0; return <div key={timeSlotLabels[slot]} data-heat-cell={`${weekday}-${slot}`} title={`${weekdayLabels[weekday]} ${timeSlotLabels[slot]} · ${hours.toFixed(1)} 小时`} className="grid h-10 place-items-center rounded-md border text-xs font-medium" style={{ background: hours ? `color-mix(in srgb, hsl(var(--primary)) ${14 + intensity * 72}%, hsl(var(--card)))` : "hsl(var(--background))", color: intensity > 0.55 ? "hsl(var(--primary-foreground))" : "hsl(var(--muted-foreground))" }}>{hours ? `${hours.toFixed(1)}h` : ""}</div>; })}</div>)}</div></div>
        </section>

        <section className="rounded-xl border bg-card p-5" data-insights-focus>
          <div className="mb-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-primary"/>专注时段</h3><p className="mt-1 text-xs text-muted-foreground">只统计同时填写了时间区间和专注度的事件；按区间时长加权。</p></div>
          {focusAvailable ? <><div className="mb-3 rounded-lg bg-accent/60 px-3 py-2 text-xs text-accent-foreground">{bestFocus ? `当前记录中，${bestFocus.slot} 时段的平均专注度相对较高。` : "继续积累记录后可比较各时段。"}</div><div className="space-y-2">{allocation.focusSlots.map((slot) => <div key={slot.slot} className="grid grid-cols-[52px_1fr_48px] items-center gap-2 text-xs"><span className="text-muted-foreground">{slot.slot}</span><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary/70" style={{ width: `${(slot.average ?? 0) * 100}%` }}/></div><strong className="text-right">{slot.average === null ? "—" : `${Math.round(slot.average * 100)}%`}</strong></div>)}</div></> : <div className="grid min-h-44 place-items-center rounded-lg border border-dashed bg-background p-5 text-center"><div><Clock3 className="mx-auto mb-2 h-6 w-6 text-muted-foreground"/><p className="text-xs font-medium">还没有足够的专注时段数据</p><p className="mt-1 text-xs leading-4 text-muted-foreground">为事件添加时间区间和专注度后，这里会按 4 小时时段聚合。</p></div></div>}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card p-5" data-insights-duration>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><TimerReset className="h-4 w-4 text-primary"/>时间分配结构</h3>
          <p className="mt-1 text-xs text-muted-foreground">按事件分类汇总已记录的区间时长。</p>
          {allocation.categories.length ? <div className="mt-4 space-y-3">{allocation.categories.map((item) => <div key={item.category}><div className="mb-1 flex items-center justify-between gap-3 text-xs"><strong>{item.category}</strong><span className="text-muted-foreground">{formatDuration(item.minutes)} · {item.count} 段</span></div><div className="h-2.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${item.minutes / maxCategoryMinutes * 100}%` }}/></div></div>)}</div> : <div className="mt-4 grid min-h-36 place-items-center rounded-lg border border-dashed text-center text-xs text-muted-foreground">还没有可统计的时间区间</div>}
          <div className="mt-5 grid grid-cols-3 gap-2 border-t pt-4 text-center"><div><strong className="block text-sm">{allocation.shortIntervals}</strong><span className="text-xs text-muted-foreground">15 分钟内短区间</span></div><div><strong className="block text-sm">{allocation.shortGapCount}</strong><span className="text-xs text-muted-foreground">30 分钟内短间隔</span></div><div><strong className="block text-sm">{Math.round(allocation.fragmentation * 100)}%</strong><span className="text-xs text-muted-foreground">碎片化比例</span></div></div>
        </section>

        <section className="rounded-xl border bg-card p-5" data-insights-mood>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><HeartPulse className="h-4 w-4 text-primary"/>心情滚动趋势</h3>
          {range === "all" && <p className="mt-1 text-xs text-muted-foreground">趋势图最多展示最近 3660 天，分类汇总仍覆盖全部日期。</p>}
          <p className="mt-1 text-xs text-muted-foreground">每日事件心情映射到愉悦度 −1 到 1，再计算 7 个有记录日的滚动平均。</p>
          <div className="mt-4 overflow-hidden rounded-lg border bg-background p-2"><svg viewBox="0 0 600 180" className="h-44 w-full" role="img" aria-label="心情滚动趋势"><line x1="22" y1="90" x2="578" y2="90" stroke="hsl(var(--border))" strokeDasharray="4 4"/><line x1="22" y1="22" x2="578" y2="22" stroke="hsl(var(--border))" strokeOpacity=".45"/><line x1="22" y1="158" x2="578" y2="158" stroke="hsl(var(--border))" strokeOpacity=".45"/>{polyline && <polyline data-mood-trend-line points={polyline} fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>}{rollingPoints.slice(-1).map((point) => <circle key="latest" cx={point.x} cy={point.y} r="5" fill="hsl(var(--primary))" stroke="hsl(var(--card))" strokeWidth="3"/>)}<text x="6" y="25" fontSize="9" fill="hsl(var(--muted-foreground))">+1</text><text x="12" y="93" fontSize="9" fill="hsl(var(--muted-foreground))">0</text><text x="6" y="160" fontSize="9" fill="hsl(var(--muted-foreground))">−1</text></svg></div>
          {rollingPoints.length === 0 && <p className="mt-2 text-center text-xs text-muted-foreground">为事件选择心情后，这里会生成趋势线。</p>}
        </section>
      </div>

      <section className="rounded-xl border bg-card p-5" data-insights-mood-categories>
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end"><div><h3 className="flex items-center gap-2 text-sm font-semibold"><Activity className="h-4 w-4 text-primary"/>事件类别与心情</h3><p className="mt-1 text-xs text-muted-foreground">这是描述性关联，不代表某一类事件导致某种心情。少于 3 条样本时不显示倾向。</p></div><Button variant="secondary" size="sm" onClick={() => navigate("/timeline")}>回到时间线</Button></div>
        {mood.categories.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead className="border-b text-xs text-muted-foreground"><tr><th className="py-2 font-medium">分类</th><th className="py-2 font-medium">心情样本</th><th className="py-2 font-medium">平均愉悦度</th><th className="py-2 font-medium">描述</th></tr></thead><tbody>{mood.categories.map((item) => <tr key={item.category} className="border-b last:border-0"><td className="py-3 font-medium">{item.category}</td><td className="py-3 text-muted-foreground">{item.count} 条</td><td className="py-3">{item.average.toFixed(2)}</td><td className="py-3"><span className={`rounded-full px-2 py-1 text-xs ${item.count < 3 ? "bg-secondary text-muted-foreground" : "bg-accent text-accent-foreground"}`}>{moodDescription(item.average, item.count)}</span></td></tr>)}</tbody></table></div> : <div className="mt-4 grid min-h-32 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">还没有带心情的事件记录</div>}
      </section>
    </div>
  </div>;
}
