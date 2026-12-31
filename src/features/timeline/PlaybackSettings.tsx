import { useState } from "react";
import { Button } from "../../components/ui/button";
import { DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { kinds, type Entry, type Settings } from "./playbackPlan";

type Props = {
  custom?: boolean;
  eventRange?: boolean;
  value: Settings;
  event?: Entry;
  today: string;
  years: string[];
  speed: number;
  rates: number[];
  apply: (settings: Settings, speed: number) => void;
};

export function PlaybackSettings({ custom, eventRange, value, event, today, years, speed, rates, apply }: Props) {
  const [rate, setRate] = useState(rates.includes(speed) ? String(speed) : "custom");
  const [draft, set] = useState(value);
  const [range, setRange] = useState(value.from || value.to ? "custom" : "");
  const [error, report] = useState("");
  const update = (patch: Partial<Settings>) => set(prev => ({ ...prev, ...patch }));
  const duration = (name: string, label: string, initial: number | undefined, max = 180, min = 1) =>
    <label>{label}<input name={name} defaultValue={initial} type="number" required={name !== "override"}
      min={min} max={max} step={min} placeholder="跟随统一" /></label>;

  return <form className="replay-settings" onSubmit={e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (draft.from && draft.to && draft.from > draft.to) return report("结束日期应晚于或等于开始日期");
    const overrides = { ...draft.overrides };
    if (event) {
      if (data.get("override")) overrides[event.id] = Number(data.get("override"));
      else delete overrides[event.id];
    }
    apply({ ...draft, overrides, singleSeconds: Number(data.get("single")), groupSeconds: Number(data.get("group")),
      perDay: Number(data.get("rate")), limit: Number(data.get("limit")) }, rate === "custom" ? Number(data.get("customSpeed")) : Number(rate));
  }}>
    <DialogTitle>播放设置</DialogTitle>
    <DialogDescription>设置仅在本次回忆中生效。{eventRange ? "可在「事件范围」中调整事件和未来计划。" : custom ? "无日期影像仅在单卡片逐事件模式下播放。" : "默认只播放已确认的回忆。可用「事件范围」选择其他事件。"}</DialogDescription>
    <fieldset><legend>播放速度</legend>
      <label>倍速<select name="playbackSpeed" value={rate} onChange={event => setRate(event.target.value)}>
        {rates.map(value => <option key={value} value={value}>{value}×</option>)}
        <option value="custom">自定义</option>
      </select></label>
      {rate === "custom" && <label>自定义倍速<input type="number" name="customSpeed" required min=".25" max="8" step=".05" defaultValue={speed}/></label>}
    </fieldset>
    <fieldset><legend>回忆范围</legend>
      {!custom && <><label>来源<select name="scope" value={draft.all ? "all" : "view"} onChange={e => update({ all: e.target.value === "all" })}>
        <option value="view">当前展示范围</option><option value="all">已确认回忆（跨工作空间）</option>
      </select></label>
      {draft.all && <small>将包含其他栏目和工作空间的事件，忽略当前视图及方案的事件筛选。</small>}
      <label>加入全局重要事项<input type="checkbox" name="global" checked={draft.globalImportant}
        onChange={e => update({ globalImportant: e.target.checked })}/></label>
      </>}
      {(!custom || eventRange) && <>
      <label>时间段<select name="range" value={range} onChange={e => {
        const key = e.target.value;
        setRange(key);
        if (!key) update({ from: "", to: "" });
        else if (key !== "custom") update({ from: key + "-01-01", to: key + "-12-31" });
      }}>
        <option value="">全部日期</option>{years.map(y => <option key={y} value={y}>{y} 年</option>)}
        <option value="custom">自定义日期</option>
      </select></label>
      {range === "custom" && <>
        <label>开始<input name="start" type="date" min="2000-01-01" max={today} value={draft.from} onChange={e => update({ from: e.target.value })}/></label>
        <label>结束<input name="end" type="date" min="2000-01-01" max="2100-12-31" value={draft.to} onChange={e => update({ to: e.target.value })}/></label>
      </>}
      </>}
      <label>顺序<select name="direction" value={draft.reverse ? "back" : "forward"} onChange={e => update({ reverse: e.target.value === "back" })}>
        <option value="forward">从早到晚</option><option value="back">从晚到早</option>
      </select></label>
      <label>周起点<select value={draft.weekStart} name="week" onChange={e => update({ weekStart: e.target.value as Settings["weekStart"] })}>
        <option value="monday">周一至周日</option><option value="range">范围首日起每七天</option>
      </select></label>
    </fieldset>
    {!custom && <fieldset><legend>内容 · 满足任一项</legend>
      <div>{(Object.keys(kinds) as Settings["kinds"]).map(k =>
        <label key={k}><input type="checkbox" name={k} checked={draft.kinds.includes(k)} onChange={e =>
          update({ kinds: e.target.checked ? [...draft.kinds, k] : draft.kinds.filter(i => i !== k) })}/>{kinds[k]}</label>)}</div>
      <label>跳过没有可用影像的记录<input type="checkbox" name="visual" checked={draft.visualOnly} onChange={e => update({ visualOnly: e.target.checked })}/></label>
    </fieldset>}
    <fieldset><legend>停留时间 · 秒</legend>
      {duration("single", "每个事件", draft.singleSeconds)}
      {event && duration("override", "仅此事件 · " + event.title, draft.overrides[event.id])}
      {duration("group", "每个时间段", draft.groupSeconds)}
    </fieldset>
    <details className="my-3">
      <summary className="cursor-pointer py-3 text-sm text-primary">空白日期 · {draft.gap === "skip" ? "自动略过" : draft.gap === "real" ? "按真实天数" : "限制最长停留"}</summary>
      <fieldset aria-label="空白日期">
      <label>过渡方式<select name="gap" value={draft.gap} onChange={e => update({ gap: e.target.value as Settings["gap"] })}>
        <option value="skip">自动略过</option><option value="real">按真实天数</option><option value="limit">限制最长停留</option>
      </select></label>
      <section hidden={draft.gap === "skip"}>{duration("rate", "每个空白日的秒数", draft.perDay, 30, .1)}</section>
      <section hidden={draft.gap !== "limit"}>{duration("limit", "最长过渡秒数", draft.limit, 60)}</section>
      </fieldset>
    </details>
    {error && <p role="alert">{error}</p>}
    <Button type="submit" data-replay-apply>应用设置</Button>
  </form>;
}
