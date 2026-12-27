const modeKey = "life-workshop:auto-sync-mode";
const nextKey = "life-workshop:auto-sync-after";
const interval = 30 * 60_000;

export function manualOnly() {
  return localStorage.getItem(modeKey) === "manual";
}

export function setManualOnly(manual: boolean) {
  localStorage.setItem(modeKey, manual ? "manual" : "economy");
}

export function deferAutoSync(until = Date.now() + interval) {
  const previous = Number(localStorage.getItem(nextKey)) || 0;
  const next = Math.max(previous, until);
  localStorage.setItem(nextKey, String(next));
  return next;
}

export function autoSyncDue() {
  return !manualOnly() && Date.now() >= (Number(localStorage.getItem(nextKey)) || 0);
}

export function pauseOnLimit(status: number, body: string, retry: string | null) {
  const daily = /\b1027\b|daily limit|daily quota|limit.*(?:per day|for the day)|exceeded.*(?:day|daily)/i.test(body);
  if (!daily && status !== 429 && !/too many requests|rate limit/i.test(body)) return "";
  const now = Date.now();
  const reset = new Date(now);
  reset.setUTCHours(24, 0, 0, 0);
  const retryAt = retry && /^\d+$/.test(retry)
    ? now + Number(retry) * 1000 : Date.parse(retry || "");
  const until = Math.max(now + interval, daily ? reset.getTime() : now + 3600000,
    Number.isFinite(retryAt) ? retryAt : 0);
  const next = deferAutoSync(until);
  return "Cloudflare 已限流，自动同步已暂停，最早于 " + new Date(next).toLocaleString() + " 重试。";
}
