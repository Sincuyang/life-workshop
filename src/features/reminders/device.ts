import { Capacitor, registerPlugin } from "@capacitor/core";
import type { Alarm, Preference, Rule, ReminderKind, Source } from "./plan";

const key = "lifeWorkshop.deviceReminders.v1";
export const change = "lifeworkshop:reminders-changed";
type Access = { allowed: boolean; precise: boolean };
interface Platform {
  status(): Promise<Access>;
  enable(): Promise<Access>;
  precisionSettings(): Promise<void>;
  replace(options: { items: Alarm[] }): Promise<{ allowed: boolean }>;
}
export const android = Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("LifeReminders")
  ? registerPlugin<Platform>("LifeReminders") : undefined;

export function readRules(): Rule[] {
  const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(raw)) throw Error("本机提醒设置无效");
  return raw.filter(r => r && typeof r.id === "string" && /^(important|event):.+/.test(r.id) &&
    typeof r.owner === "string" && Number.isFinite(r.since) && typeof r.time === "string" && Number.isInteger(r.lead));
}

export function preference(kind: ReminderKind, source?: Source): Preference | null {
  if (source) {
    try {
      const rule = readRules().find(r => r.id === kind + ":" + source.id && r.owner === source.createdAt);
      if (rule) {
        if ("eventType" in source && source.eventType === "deadline") {
          const lead = source.specialConfig?.reminderMinutes;
          return lead ? { time: rule.time, lead } : null;
        }
        return { time: rule.time, lead: rule.lead };
      }
    } catch { /* The runtime reports storage failures separately. */ }
  }
  return null;
}

export function writeRules(rules: Rule[]) {
  if (rules.length) localStorage.setItem(key, JSON.stringify(rules));
  else localStorage.removeItem(key);
  window.dispatchEvent(new Event(change));
}
export function rulesChanged(e: StorageEvent) { return e.key === key || e.key === null; }

// Run only after the record write succeeds. A failed notification preference
// must never make a successful event insertion look like a failed submission.
export function savePreference(kind: ReminderKind, source: Source, pref: Preference | null) {
  try {
    const id = kind + ":" + source.id;
    const others = readRules().filter(r => r.id !== id);
    if (pref) others.push({ ...pref, id, owner: source.createdAt, since: Date.now() });
    writeRules(others);
  } catch {
    window.alert("事项已保存，但本机提醒设置未更新。请检查设备存储后重试，无需再新建事项。");
  }
}
