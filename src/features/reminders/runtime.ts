import { liveQuery } from "dexie";
import { db } from "../../db";
import { android, change, readRules, rulesChanged, writeRules } from "./device";
import { grace, planReminder, type Alarm, type Rule } from "./plan";

const deliveredKey = "lifeWorkshop.reminderDelivery.v1";
export const signature = (a: Alarm) => JSON.stringify([a.id, a.at]);

// Observe only opted-in rows. In particular, dragging or zooming a timeline
// must not scan every event, reschedule alarms or persist camera changes.
async function sources(rules: Rule[]) {
  const global = rules.filter(r => r.id.startsWith("important:"));
  const events = rules.filter(r => r.id.startsWith("event:"));
  const [a,b] = await Promise.all([
    db.importantEvents.bulkGet(global.map(r => r.id.slice(10))),
    db.events.bulkGet(events.map(r => r.id.slice(6))),
  ]);
  const rows = [...a,...b];
  return [...global,...events].map((rule, i) => ({ rule, row: rows[i] }));
}

function claim(items: Alarm[], native: boolean, now: number) {
  const past: Record<string, number> = JSON.parse(localStorage.getItem(deliveredKey) || "{}");
  const due: Alarm[] = [];
  const next: Record<string, number> = {};
  for (const [key, at] of Object.entries(past)) if (at >= now - grace) next[key] = at;
  for (const alarm of items) {
    if (alarm.at > now || (!native && document.hidden)) continue;
    const key = signature(alarm);
    if (!native && next[key] === undefined) due.push(alarm);
    next[key] = alarm.at;
  }
  if (JSON.stringify(past) !== JSON.stringify(next)) localStorage.setItem(deliveredKey, JSON.stringify(next));
  return due;
}

export function observeReminders(update: (current: Alarm[], due: Alarm[]) => void, warn: (text: string) => void) {
  let timer: number | undefined, version = 0;
  let subscription: { unsubscribe(): void } | undefined;
  let queue = Promise.resolve();

  function stop() {
    ++version;
    subscription?.unsubscribe();
    clearTimeout(timer);
  }
  function refresh() {
    stop();
    const generation = version;
    function failed() {
      if (generation !== version) return;
      update([], []);
      warn("无法读取本机提醒，请检查设备存储。");
      if (android) void android.replace({ items: [] }).catch(() => {});
    }
    try {
      const rules = readRules();
      subscription = liveQuery(() => sources(rules)).subscribe({
        next(rows) {
          queue = queue.then(async () => {
            if (version !== generation) return;
            const now = Date.now();
            const valid = rows.filter(({ row, rule }) => row && row.createdAt === rule.owner);
            // A missing row after a successful read means deletion. Never prune on a read error.
            if (valid.length < rules.length && JSON.stringify(readRules()) === JSON.stringify(rules)) {
              writeRules(valid.map(({ rule }) => rule));
              return;
            }
            const items = valid.flatMap(({ row, rule }) => {
              const alarm = row && planReminder(rule, row, now);
              return alarm ? [alarm] : [];
            }).sort((a,b) => a.at - b.at);
            let native = false;
            if (android) {
              try { native = (await android.replace({ items })).allowed; }
              catch { warn("系统通知更新失败，请重新打开应用核对。当前使用应用内提醒。"); }
            }
            if (version !== generation) return;
            const deliver = () => {
              if (version === generation) update(items, claim(items, native, now));
            };
            if (!native && navigator.locks && items.some(a => a.at <= now)) {
              await navigator.locks.request(deliveredKey, deliver);
            } else deliver();
            if (version !== generation) return;
            clearTimeout(timer);
            if (!rules.length) return;
            const midnight = new Date(now);
            midnight.setHours(24,0,0,0);
            const next = items.find(a => a.at > now)?.at ?? Infinity;
            timer = window.setTimeout(refresh, Math.max(1, Math.min(midnight.getTime(), next) - Date.now()));
          }).catch(failed);
        },
        error: failed,
      });
    } catch { failed(); }
  }
  function onStorage(e: StorageEvent) { if (rulesChanged(e)) refresh(); }
  window.addEventListener(change, refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", refresh);
  refresh();
  return () => {
    stop();
    window.removeEventListener(change, refresh);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", refresh);
  };
}
