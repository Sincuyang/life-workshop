import { Bell, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { localDateKey } from "../../importantEvents";
import { android, change, preference, savePreference } from "./device";
import { reminderAt, type Preference, type ReminderKind, type Source } from "./plan";

export function useReminderDraft(kind: ReminderKind) {
  const [draft, setDraft] = useState<Preference | null>(null);
  const [initial, setInitial] = useState<Preference | null>(null);
  const dirty = draft?.lead !== initial?.lead || draft?.time !== initial?.time;
  function reset(source?: Source) {
    const next = preference(kind, source);
    setDraft(next);
    setInitial(next);
  }
  function commit(source: Source) {
    if (dirty) {
      savePreference(kind, source, draft);
      reset(source);
    }
  }
  return { draft, setDraft, reset, commit, dirty };
}

function Delivery() {
  const [access, setAccess] = useState<"unknown" | "allowed" | "precise" | "off" | "denied">("unknown");
  const [settingsMissing, setSettingsMissing] = useState(false);
  useEffect(() => {
    let active = true;
    function refresh() {
      android?.status().then(r => {
        if (active) setAccess(old => r.allowed ? r.precise ? "precise" : "allowed" : old === "denied" ? old : "off");
      }).catch(() => { if (active) setAccess("denied"); });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, []);
  async function request() {
    if (!android) return;
    try {
      const result = await android.enable();
      setAccess(result.allowed ? result.precise ? "precise" : "allowed" : "denied");
      window.dispatchEvent(new Event(change));
    } catch { setAccess("denied"); }
  }
  if (!android) return <p>网页打开时弹窗提醒，仅在本机生效。</p>;
  if (access === "precise") return <p>已开启本机系统通知和准时提醒。</p>;
  if (access === "allowed") return <div>
    <p>系统通知已开启。后台提醒可能延迟，可在系统中允许「闹钟和提醒」。</p>
    {!settingsMissing && <button type="button" className="min-h-11 text-sm font-medium text-primary"
      onClick={() => void android?.precisionSettings().catch(() => setSettingsMissing(true))}>设置准时提醒</button>}
  </div>;
  return <div>
    <p>当前仅在应用打开时弹窗。{access === "denied" && "可在系统设置中允许通知。"}</p>
    <button type="button" disabled={access==="unknown"} onClick={request}
      className="min-h-11 text-sm font-medium text-primary">允许系统通知</button>
  </div>;
}

function suggestedTime(day: string, lead: number) {
  const now = new Date();
  if (day !== localDateKey(now)) return "09:00";
  const later = new Date(now.getTime() + (lead + 10) * 60000);
  return localDateKey(later) === day ? later.toTimeString().slice(0,5) : "23:59";
}

interface Props {
  reminder: ReturnType<typeof useReminderDraft>;
  day: string;
  clock?: string;
  deadline?: boolean;
  defaultLead?: number;
  paused?: boolean;
}

export function ReminderField({ reminder, day, clock, deadline, defaultLead, paused }: Props) {
  const { draft, setDraft } = reminder;
  if (!draft && (paused || day < localDateKey())) return null;
  const Icon = draft ? BellRing : Bell;
  const time = clock || draft?.time || "";
  const trigger = draft && reminderAt(day, time, draft.lead);
  const field = "h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-sm font-normal";
  return <div data-reminder-field className="grid min-w-0 gap-2 rounded-xl border bg-secondary/30 px-3 text-sm">
    <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
      <Icon size={16} className="text-primary"/>到时提醒
      <input type="checkbox" data-reminder-on className="ml-auto h-5 w-5 accent-[hsl(var(--primary))]"
        checked={!!draft} onChange={e => {
          const lead = deadline ? defaultLead || 60 : 0;
          setDraft(e.target.checked ? { time: clock || suggestedTime(day, lead), lead } : null);
        }}/>
    </label>
    {draft && <div className="grid min-w-0 gap-2 pb-3">
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <label className="grid min-w-0 gap-1 text-xs font-medium">{clock ? "跟随事项时间" : "当天时间"}
          <input className={field} type="time" data-reminder-time required readOnly={!!clock} value={time}
            onChange={e => setDraft({ ...draft, time: e.target.value })}/>
        </label>
        <label className="grid min-w-0 gap-1 text-xs font-medium">提醒时机
          <select data-reminder-lead className={field} value={draft.lead}
            onChange={e => setDraft({ ...draft, lead: Number(e.target.value) })}>
            {!deadline && <option value={0}>准时</option>}
            <option value={10}>提前 10 分钟</option><option value={30}>提前 30 分钟</option>
            <option value={60}>提前 1 小时</option><option value={180}>提前 3 小时</option>
            <option value={1440}>提前 1 天</option>
          </select>
        </label>
      </div>
      <div className="text-xs leading-5 text-muted-foreground">
        <p className="font-medium text-foreground">{paused ? "当前不在近期安排中，提醒已暂停。" :
          !trigger || !Number.isFinite(trigger) ? "请检查日期和时间。" :
          trigger <= Date.now() ? "提醒时间已过，本次不会补发。" :
          new Date(trigger).toLocaleString("zh-CN", { month:"long", day:"numeric", hour:"2-digit", minute:"2-digit", hour12:false })+" 提醒"}</p>
        <Delivery/>
      </div>
    </div>}
  </div>;
}
