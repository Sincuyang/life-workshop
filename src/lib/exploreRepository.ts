import { db, createId } from "../db";
import type { Board } from "./studio";
import type {
  ExploreMembershipOrigin, ExploreMembershipRecord, ExploreMembershipStoredRecord,
  ExploreTargetRef, ExploreThemeRecord, ExploreThemeStoredRecord,
} from "../types";
import type { ExploreMember, ExploreTheme } from "./explore";
import {
  EXPLORE_THEME_DESCRIPTION_MAX, EXPLORE_THEME_NAME_MAX, exploreMembershipId, exploreRelationKey,
  isExploreMembershipTombstone, isExploreThemeTombstone, isReadableExploreMembership, isReadableExploreTheme,
  nextExploreSortKey, sameExploreTarget,
} from "./exploreRecords";

export type ExploreRepositoryErrorCode =
  | "INVALID_THEME" | "WORKSPACE_MISSING" | "THEME_NOT_FOUND" | "THEME_DELETED"
  | "THEME_NOT_TRASHED" | "TARGET_UNAVAILABLE";

export class ExploreRepositoryError extends Error {
  code: ExploreRepositoryErrorCode;
  constructor(code: ExploreRepositoryErrorCode, message: string) {
    super(message);
    this.name = "ExploreRepositoryError";
    this.code = code;
  }
}

export type ExploreThemeView = ExploreTheme & {
  workspaceId: string;
  archivedAt?: string;
  deletedAt?: string;
};

export type ExploreStudioWork = Board & { id: string; collectionId: string };

function memberFromRef(ref: ExploreTargetRef): ExploreMember {
  return {
    kind: ref.targetType, id: ref.targetId,
    ...(ref.targetType === "work" ? { collectionId: ref.targetCollectionId } : {}),
    accessScope: ref.accessScope,
    ...(ref.sourceWorkspaceId ? { sourceWorkspaceId: ref.sourceWorkspaceId } : {}),
  };
}

function memberFromRecord(record: ExploreMembershipRecord): ExploreMember {
  return {
    ...memberFromRef(record),
    membershipId: record.id, origin: record.origin, addedAt: record.addedAt, sortKey: record.sortKey,
  };
}

function viewOf(theme: ExploreThemeRecord, memberships: readonly ExploreMembershipStoredRecord[]): ExploreThemeView {
  const members = memberships
    .filter((record): record is ExploreMembershipRecord => isReadableExploreMembership(record)
      && record.themeId === theme.id && record.workspaceId === theme.workspaceId && !record.removedAt)
    .sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.id.localeCompare(right.id))
    .map(memberFromRecord);
  return {
    id: theme.id, workspaceId: theme.workspaceId, name: theme.name, description: theme.description,
    createdAt: theme.createdAt, updatedAt: theme.updatedAt, members,
    ...(theme.cover ? { cover: memberFromRef(theme.cover) } : {}),
    ...(theme.archivedAt ? { archivedAt: theme.archivedAt } : {}),
    ...(theme.deletedAt ? { deletedAt: theme.deletedAt } : {}),
  };
}

/** Current-workspace catalog, including archive and trash, never purged tombstones. */
export async function readExploreCatalog(workspaceId: string): Promise<{ themes: ExploreThemeView[]; loading: boolean }> {
  const [themeRows, membershipRows] = await Promise.all([
    db.exploreThemes.where("workspaceId").equals(workspaceId).toArray(),
    db.exploreMemberships.where("workspaceId").equals(workspaceId).toArray(),
  ]);
  const themes = themeRows
    .filter((row): row is ExploreThemeRecord => isReadableExploreTheme(row) && row.workspaceId === workspaceId)
    .sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.createdAt.localeCompare(right.createdAt))
    .map(theme => viewOf(theme, membershipRows));
  return { themes, loading: false };
}

/** Read-only projection of Studio works across every collection in this workspace. */
export async function readExploreStudioWorks(workspaceId: string): Promise<ExploreStudioWork[]> {
  const collections = (await db.collections.where("workspaceId").equals(workspaceId).toArray()).sort((a, b) => a.id.localeCompare(b.id));
  const rows = await db.settings.where("key").startsWith("studio.v1.").toArray();
  const byKey = new Map(rows.map(row => [row.key, row.value]));
  const result: ExploreStudioWork[] = [];
  for (const collection of collections) {
    const value = byKey.get(`studio.v1.${collection.id}`);
    if (!Array.isArray(value)) continue;
    for (const project of value) {
      if (!project || typeof project !== "object" || Array.isArray(project)) continue;
      const board = project as Board & { id?: unknown };
      if (typeof board.id !== "string" || !board.id) continue;
      result.push({ ...board, id: board.id, collectionId: collection.id });
    }
  }
  return result;
}

function normalizedInput(input: { name: string; description: string }) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (!name || name.length > EXPLORE_THEME_NAME_MAX) throw new ExploreRepositoryError("INVALID_THEME", `主题名称需为 1–${EXPLORE_THEME_NAME_MAX} 个字符。`);
  if (description.length > EXPLORE_THEME_DESCRIPTION_MAX) throw new ExploreRepositoryError("INVALID_THEME", `主题介绍不能超过 ${EXPLORE_THEME_DESCRIPTION_MAX} 个字符。`);
  return { name, description };
}

async function requireWorkspace(workspaceId: string) {
  if (!workspaceId || !(await db.workspaces.get(workspaceId))) throw new ExploreRepositoryError("WORKSPACE_MISSING", "当前工作空间不存在，无法操作这个主题。");
}

async function requireTheme(workspaceId: string, themeId: string): Promise<ExploreThemeRecord> {
  const stored = await db.exploreThemes.get(themeId);
  if (!stored || isExploreThemeTombstone(stored)) throw new ExploreRepositoryError("THEME_NOT_FOUND", "这个主题不存在或已永久删除。");
  if (!isReadableExploreTheme(stored) || stored.workspaceId !== workspaceId) throw new ExploreRepositoryError("THEME_NOT_FOUND", "这个主题不在当前工作空间。");
  return stored;
}

/**
 * Resolve current ownership and visibility from original records. Never accept
 * accessScope/sourceWorkspaceId from a caller. assets/plans are explicitly
 * global in the existing product, not a caller-controlled wildcard.
 */
async function resolveTargetRef(workspaceId: string, input: ExploreMember): Promise<ExploreTargetRef> {
  if (!input || typeof input.id !== "string" || !input.id) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "无法识别要关联的原始内容。");
  if (input.kind === "event") {
    const event = await db.events.get(input.id);
    const collection = event?.collectionId ? await db.collections.get(event.collectionId) : undefined;
    if (!event || !collection || collection.workspaceId !== workspaceId || (event.workspaceId && event.workspaceId !== workspaceId)) {
      throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这条记录不属于当前工作空间，或已被删除，不能加入该主题。");
    }
    return { targetType: "event", targetId: event.id, accessScope: "workspace", sourceWorkspaceId: workspaceId };
  }
  if (input.kind === "work") {
    if (!input.collectionId) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "作品缺少所属栏目，无法关联。");
    const collection = await db.collections.get(input.collectionId);
    if (!collection || collection.workspaceId !== workspaceId) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这个作品所在栏目不属于当前工作空间。");
    const row = await db.settings.get(`studio.v1.${collection.id}`);
    const boards = Array.isArray(row?.value) ? row.value as Array<{ id?: unknown }> : [];
    if (!boards.some(board => board && typeof board === "object" && board.id === input.id)) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这个作品已不在原栏目中，不能加入该主题。");
    return { targetType: "work", targetId: input.id, targetCollectionId: collection.id, accessScope: "workspace", sourceWorkspaceId: workspaceId };
  }
  if (input.kind === "asset") {
    if (!(await db.assets.get(input.id))) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这份素材已被删除，不能加入该主题。");
    return { targetType: "asset", targetId: input.id, accessScope: "global" };
  }
  if (input.kind === "plan") {
    if (!(await db.importantEvents.get(input.id))) throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这个重要计划已被删除，不能加入该主题。");
    return { targetType: "plan", targetId: input.id, accessScope: "global" };
  }
  throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "不支持的内容类型。");
}

export async function createExploreTheme(workspaceId: string, input: { name: string; description: string; cover?: ExploreMember }): Promise<string> {
  const { name, description } = normalizedInput(input);
  await requireWorkspace(workspaceId);
  const cover = input.cover ? await resolveTargetRef(workspaceId, input.cover) : undefined;
  return db.transaction("rw", db.exploreThemes, async () => {
    const existing = await db.exploreThemes.where("workspaceId").equals(workspaceId).toArray();
    const now = new Date().toISOString();
    const id = createId("theme");
    await db.exploreThemes.put({
      schemaVersion: 1, id, workspaceId, name, description, ...(cover ? { cover } : {}),
      createdAt: now, updatedAt: now, sortKey: nextExploreSortKey(existing.map(row => row.sortKey).filter((value): value is string => typeof value === "string")),
    });
    return id;
  });
}

export async function updateExploreTheme(workspaceId: string, themeId: string, patch: { name: string; description: string; cover?: ExploreMember }): Promise<void> {
  const { name, description } = normalizedInput(patch);
  await requireWorkspace(workspaceId);
  const cover = patch.cover ? await resolveTargetRef(workspaceId, patch.cover) : undefined;
  await db.transaction("rw", db.exploreThemes, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) throw new ExploreRepositoryError("THEME_DELETED", "请先恢复这个主题，再修改名称或封面。");
    const next: ExploreThemeRecord = { ...theme, name, description, updatedAt: new Date().toISOString() };
    if (cover) next.cover = cover; else delete next.cover;
    await db.exploreThemes.put(next);
  });
}

export async function archiveExploreTheme(workspaceId: string, themeId: string): Promise<boolean> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) throw new ExploreRepositoryError("THEME_DELETED", "回收站中的主题不能直接归档，请先恢复。");
    if (theme.archivedAt) return false;
    const now = new Date().toISOString();
    await db.exploreThemes.put({ ...theme, archivedAt: now, updatedAt: now });
    return true;
  });
}

export async function unarchiveExploreTheme(workspaceId: string, themeId: string): Promise<boolean> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) throw new ExploreRepositoryError("THEME_DELETED", "回收站中的主题不能直接取消归档，请先恢复。");
    if (!theme.archivedAt) return false;
    const next: ExploreThemeRecord = { ...theme, updatedAt: new Date().toISOString() };
    delete next.archivedAt;
    await db.exploreThemes.put(next);
    return true;
  });
}

/** Soft delete only: relationships and original content are not cascaded. */
export async function softDeleteExploreTheme(workspaceId: string, themeId: string): Promise<boolean> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) return false;
    const now = new Date().toISOString();
    await db.exploreThemes.put({ ...theme, deletedAt: now, updatedAt: now });
    return true;
  });
}

/** Restores only the theme's own visibility; active memberships follow automatically. */
export async function restoreExploreTheme(workspaceId: string, themeId: string): Promise<boolean> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (!theme.deletedAt) return false;
    const next: ExploreThemeRecord = { ...theme, updatedAt: new Date().toISOString() };
    delete next.deletedAt;
    await db.exploreThemes.put(next);
    return true;
  });
}

/**
 * Explicit permanent removal from trash. Both rows remain as redacted local
 * tombstones (the future sync contract), never touching original records.
 */
export async function purgeExploreTheme(workspaceId: string, themeId: string): Promise<number> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, db.exploreMemberships, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (!theme.deletedAt) throw new ExploreRepositoryError("THEME_NOT_TRASHED", "请先把主题移入回收站，再永久删除。");
    const now = new Date().toISOString();
    const memberships = await db.exploreMemberships.where("themeId").equals(themeId).toArray();
    for (const membership of memberships) {
      if (!isReadableExploreMembership(membership) || membership.workspaceId !== workspaceId) continue;
      await db.exploreMemberships.put({ schemaVersion: 1, id: membership.id, themeId: membership.themeId, workspaceId: membership.workspaceId, purgedAt: now, updatedAt: now } as unknown as ExploreMembershipRecord);
    }
    await db.exploreThemes.put({ schemaVersion: 1, id: theme.id, workspaceId: theme.workspaceId, purgedAt: now, updatedAt: now } as unknown as ExploreThemeRecord);
    return memberships.length;
  });
}

export type AddExploreMembersResult = { added: number; reactivated: number; skipped: number };

/**
 * Add direct memberships idempotently. Only the two Explore tables are written.
 * Input is validated against original records in the same Dexie transaction.
 */
export async function addExploreMembers(
  workspaceId: string, themeId: string, incoming: readonly ExploreMember[], origin: ExploreMembershipOrigin = "picker",
): Promise<AddExploreMembersResult> {
  await requireWorkspace(workspaceId);
  const uniqueInput = new Map<string, ExploreMember>();
  for (const member of incoming) {
    if (!member || !member.kind || !member.id) continue;
    const key = [member.kind, member.kind === "work" ? member.collectionId ?? "" : "", member.id].join("\u001f");
    if (!uniqueInput.has(key)) uniqueInput.set(key, member);
  }
  return db.transaction("rw", [db.exploreThemes, db.exploreMemberships, db.events, db.assets, db.importantEvents, db.collections, db.settings], async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) throw new ExploreRepositoryError("THEME_DELETED", "回收站中的主题不能添加成员，请先恢复。");
    const existing = await db.exploreMemberships.where("themeId").equals(themeId).toArray();
    const now = new Date().toISOString();
    let sortKey = nextExploreSortKey(existing.filter(isReadableExploreMembership).map(row => row.sortKey));
    const result: AddExploreMembersResult = { added: 0, reactivated: 0, skipped: 0 };
    for (const input of uniqueInput.values()) {
      const resolved = await resolveTargetRef(workspaceId, input);
      const relationKey = exploreRelationKey(themeId, resolved);
      const id = await exploreMembershipId(relationKey);
      const current = await db.exploreMemberships.get(id);
      if (current && isExploreMembershipTombstone(current)) { result.skipped += 1; continue; }
      if (current && (!isReadableExploreMembership(current) || current.removedAt || current.purgedAt)) {
        if (current && isReadableExploreMembership(current) && current.removedAt && !current.purgedAt) {
          const revived: ExploreMembershipRecord = {
            ...current, ...resolved, relationKey, themeId, workspaceId, origin,
            sortKey, addedAt: now, updatedAt: now,
          };
          delete revived.removedAt;
          delete revived.removedReason;
          delete revived.purgedAt;
          await db.exploreMemberships.put(revived);
          sortKey = nextExploreSortKey([sortKey]);
          result.reactivated += 1;
        } else {
          result.skipped += 1;
        }
        continue;
      }
      if (current) { result.skipped += 1; continue; }
      const record: ExploreMembershipRecord = {
        schemaVersion: 1, id, relationKey, themeId, workspaceId, ...resolved,
        sortKey, addedAt: now, updatedAt: now, origin,
      };
      await db.exploreMemberships.put(record);
      sortKey = nextExploreSortKey([sortKey]);
      result.added += 1;
    }
    return result;
  });
}

/** Removes one direct membership only; never calls any original-content delete. */
export async function removeExploreMembership(workspaceId: string, themeId: string, membershipId: string): Promise<boolean> {
  await requireWorkspace(workspaceId);
  return db.transaction("rw", db.exploreThemes, db.exploreMemberships, async () => {
    const theme = await requireTheme(workspaceId, themeId);
    if (theme.deletedAt) throw new ExploreRepositoryError("THEME_DELETED", "回收站中的主题请先恢复后再管理成员。");
    const membership = await db.exploreMemberships.get(membershipId);
    if (!membership || !isReadableExploreMembership(membership) || membership.themeId !== theme.id || membership.workspaceId !== workspaceId) {
      throw new ExploreRepositoryError("TARGET_UNAVAILABLE", "这条成员关联不存在或不属于当前主题。");
    }
    if (membership.removedAt) return false;
    const now = new Date().toISOString();
    await db.exploreMemberships.put({ ...membership, removedAt: now, removedReason: "user", updatedAt: now });
    if (theme.cover && sameExploreTarget(theme.cover, membership)) {
      const next: ExploreThemeRecord = { ...theme, updatedAt: now };
      delete next.cover;
      await db.exploreThemes.put(next);
    }
    return true;
  });
}
