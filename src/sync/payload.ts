// Must match the per-record check in cloudflare-sync/src/index.js validChange().
export const SYNC_RECORD_CHAR_LIMIT = 5_000_000;

// The Worker receives each record serialized with this deterministic key order.
export function stableStringify(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(",")}}`;
}

export function syncRecordLength(row: unknown) {
  return stableStringify(row).length;
}

// An already-oversized legacy row may still be edited when the new value is
// strictly smaller, so the user can remove or compress media and recover it.
export function checkSyncRecordSave(key: string, value: unknown, previousChars: number) {
  const chars = syncRecordLength({ key, value });
  const overLimit = chars > SYNC_RECORD_CHAR_LIMIT;
  return { chars, overLimit, allowed: !overLimit || chars < previousChars };
}
