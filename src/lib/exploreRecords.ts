import type {
  ExploreMembershipRecord, ExploreMembershipStoredRecord, ExploreMembershipTombstone,
  ExploreTargetRef, ExploreTargetType, ExploreThemeRecord, ExploreThemeStoredRecord, ExploreThemeTombstone,
} from "../types";

/** Dependency-free rules shared by the Dexie repository and pure regression tests. */
export const EXPLORE_THEME_NAME_MAX = 40;
export const EXPLORE_THEME_DESCRIPTION_MAX = 180;

export function isExploreThemeTombstone(value: unknown): value is ExploreThemeTombstone {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return record.schemaVersion === 1 && typeof record.id === "string" && typeof record.workspaceId === "string"
    && typeof record.purgedAt === "string" && typeof record.updatedAt === "string" && !("name" in record);
}

export function isExploreMembershipTombstone(value: unknown): value is ExploreMembershipTombstone {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return record.schemaVersion === 1 && typeof record.id === "string" && typeof record.themeId === "string"
    && typeof record.workspaceId === "string" && typeof record.purgedAt === "string" && typeof record.updatedAt === "string"
    && !("relationKey" in record) && !("targetId" in record);
}

/** A normal record with a purge marker is never treated as active, even if malformed. */
export function isReadableExploreTheme(value: ExploreThemeStoredRecord): value is ExploreThemeRecord {
  return !isExploreThemeTombstone(value) && !value.purgedAt;
}

export function isReadableExploreMembership(value: ExploreMembershipStoredRecord): value is ExploreMembershipRecord {
  return !isExploreMembershipTombstone(value) && !value.purgedAt;
}

export function exploreTargetContextKey(targetType: ExploreTargetType, targetCollectionId?: string) {
  return targetType === "work" ? (targetCollectionId ?? "") : "";
}

export function exploreRelationKey(themeId: string, target: Pick<ExploreTargetRef, "targetType" | "targetId" | "targetCollectionId">) {
  return [themeId, target.targetType, exploreTargetContextKey(target.targetType, target.targetCollectionId), target.targetId].join("\u001f");
}

/** Stable deterministic relationship identity; 128 bits of SHA-256 are plenty for local IDs. */
export async function exploreMembershipId(relationKey: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(relationKey));
  return "eme_" + Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Lexicographically sortable keys. Explicit reorder may renumber just that theme's members. */
export function nextExploreSortKey(keys: readonly string[]) {
  let max = 0;
  for (const key of keys) if (/^\d{9,}$/.test(key)) max = Math.max(max, Number(key));
  return String(max + 1).padStart(9, "0");
}

export function sameExploreTarget(left: Pick<ExploreTargetRef, "targetType" | "targetId" | "targetCollectionId">, right: Pick<ExploreTargetRef, "targetType" | "targetId" | "targetCollectionId">) {
  return left.targetType === right.targetType && left.targetId === right.targetId
    && exploreTargetContextKey(left.targetType, left.targetCollectionId) === exploreTargetContextKey(right.targetType, right.targetCollectionId);
}
