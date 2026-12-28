import { createId, db } from "../db";
import type { ExploreMembershipStoredRecord, ExploreTargetRef, ExploreThemeStoredRecord, SettingRecord } from "../types";
import { exploreMembershipId, exploreRelationKey, isExploreMembershipTombstone, isExploreThemeTombstone } from "./exploreRecords";
import { blueprint, readBoard, type Board, type Card } from "./studio";
import { stableStringify } from "../sync/payload";

// Virtual settings rows keep existing Worker collection names. They are always
// materialised at their original location, never copied into db.settings.
export const transferPrefix = "lifeWorkshop.transfer.v1.";
export const samePortableData = (a: unknown, b: unknown) => stableStringify(a) === stableStringify(b);
const theme = transferPrefix + "theme.";
const membership = transferPrefix + "membership.";
const recipe = "lifeWorkshop.creativeRecipes.v1.";
const arrangement = "lifeWorkshop.arrangement.v1.";
const pause = "lifeWorkshop.transfer.pauseAfterRestore";
const baseline = "lifeWorkshop.cloudflareSync.baseline.v1";
export const portableTables = [db.exploreThemes, db.exploreMemberships];
export const restorePaused = () => localStorage.getItem(pause) === "1";
export function resumeAfterRestore() { localStorage.removeItem(pause); }

export async function withTransferLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks)
    return await navigator.locks.request("lifeWorkshop.transfer", operation);
  return Promise.resolve().then(operation);
}

type LocalCard = Card & { materialIds?: string[] };
type Recipe = { version: 1; id: string; board: Board & { cards: LocalCard[] } };
type Project = Omit<import("../features/arrangement/arrangement").Project, "mode"> & { mode: "long" | "free" | "grid" };
type Book = { version: 1; active: string; projects: Project[] };
type Row = SettingRecord;
type Change = { key: string; value: unknown | null };
function valid(test: unknown, label: string): asserts test {
  if (!test) throw Error("工作流、编排或探索数据无效，未应用更改。请检查" + label);
}
const id = (v: unknown): v is string => typeof v === "string" && !!v.trim() && !/[\x00-\x1f]/.test(v);
const ids = (v: unknown) => v === undefined || (Array.isArray(v) && v.every(id));
const localKey = (key: string) => key.startsWith(recipe) || key.startsWith(arrangement);
const date = (s: string) => typeof s === "string" && s >= "0100-01-01" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
function unique(rows: { id: string }[]) {
  return Array.isArray(rows) && rows.every(r => id(r?.id)) && new Set(rows.map(r => r.id)).size === rows.length;
}
function localScope(key: string) {
  if (key.startsWith(recipe)) {
    const suffix = key.slice(recipe.length);
    const pos = suffix.indexOf(":");
    const collection = decodeURIComponent(suffix.slice(0, pos));
    const item = suffix.slice(pos + 1);
    valid(pos > 0 && id(collection) && encodeURIComponent(collection) === suffix.slice(0, pos)
      && /^recipe:user:[a-zA-Z0-9:.-]+$/.test(item), "作品模板标识");
    return { collection, item };
  }
  valid(key.startsWith(arrangement), "本机键");
  const [workspace, collection] = JSON.parse(key.slice(arrangement.length));
  valid(id(workspace) && id(collection) && key === arrangement + JSON.stringify([workspace, collection]), "编排栏目");
  return { collection, workspace };
}

function validateLocal(key: string, value: unknown) {
  const scope = localScope(key);
  if (scope.item) {
    const row = value as Recipe;
    valid(row?.version === 1 && row.id === scope.item && row.board?.cards?.every((c: LocalCard) =>
      !c.source && !c.destination && !c.fileIds && ids(c.materialIds)), "作品模板");
    readBoard(JSON.stringify(blueprint(row.board)));
    return;
  }
  const book = value as Book;
  valid(book?.version === 1 && unique(book.projects) && book.projects.some(p => p.id === book.active), "编排版本和活动项目");
  for (const p of book.projects) {
    // Mirror projects.ts/loadBook, including its read-only adaptation of K51 grids.
    valid(typeof p.name === "string" && ["grid", "free", "long"].includes(p.mode) && typeof p.look === "string"
      && date(p.from) && date(p.to) && p.from <= p.to && unique(p.members)
      && ["日","周","月","季","年","自定义"].includes(p.period)
      && [-1,0,1].includes(p.side) && typeof p.vertical === "boolean" && typeof p.snap === "boolean"
      && ["solid","dashed","none"].includes(p.lines)
      && (p.spacing === undefined || (Number.isFinite(p.spacing) && p.spacing >= 10 && p.spacing <= 80)), "编排项目");
    for (const m of p.members) {
      valid(m.positions && typeof m.positions === "object" && !Array.isArray(m.positions)
        && Object.values(m.positions).every(pos => pos && typeof pos === "object" && !Array.isArray(pos)
          && (pos.offset === undefined || (Number.isFinite(pos.offset) && Math.abs(pos.offset) <= 1))
          && [pos.width, pos.height].every(n => n === undefined || (Number.isFinite(n) && n > 0 && n <= 800)))
        && (m.minute === undefined || (Number.isInteger(m.minute) && m.minute >= 0 && m.minute < 1440))
        && (m.duration === undefined || (Number.isInteger(m.duration) && m.duration >= 0 && m.duration <= 366*1440))
        && (m.note === undefined || (m.note && date(m.note.date) && typeof m.note.title === "string" && typeof m.note.description === "string"
          && (m.note.glyph === undefined || typeof m.note.glyph === "string") && ids(m.note.materialIds))), "编排成员");
    }
  }
}

function validateTarget(target: ExploreTargetRef) {
  valid(["event","asset","plan","work"].includes(target.targetType) && id(target.targetId)
    && (target.targetType !== "work" || id(target.targetCollectionId))
    && (target.sourceWorkspaceId === undefined || id(target.sourceWorkspaceId))
    && (target.targetCollectionId === undefined || id(target.targetCollectionId))
    && ["workspace", "global"].includes(target.accessScope), "主题关联目标");
}
export async function validatePortable(rows: Change[], allowDelete = false) {
  valid(Array.isArray(rows) && rows.every(row => typeof row?.key === "string"), "扩展记录");
  valid(new Set(rows.map(r => r.key)).size === rows.length, "重复记录");
  for (const { key, value } of rows) {
    const isTheme = key.startsWith(theme);
    if (!isTheme && !key.startsWith(membership)) {
      valid(key.startsWith(transferPrefix), "记录前缀");
      const local = key.slice(transferPrefix.length);
      if (value === null && allowDelete) localScope(local);
      else validateLocal(local, value);
      continue;
    }
    const recordId = key.slice((isTheme ? theme : membership).length);
    valid(id(recordId), "主题标识");
    if (value === null && allowDelete) continue;
    const r = value as ExploreThemeStoredRecord | ExploreMembershipStoredRecord;
    valid(r?.schemaVersion === 1 && r.id === recordId && id(r.workspaceId) && id(r.updatedAt), "主题版本和归属");
    if (isTheme) {
      if (isExploreThemeTombstone(r)) {
        valid(id(r.purgedAt) && Object.keys(r).every(k => ["id","workspaceId","schemaVersion","updatedAt","purgedAt"].includes(k)), "主题清除标记");
        continue;
      }
      valid("name" in r && typeof r.name === "string" && !!r.name.trim() && !r.purgedAt
        && typeof r.description === "string" && id(r.sortKey) && id(r.createdAt)
        && (r.archivedAt === undefined || id(r.archivedAt)) && (r.deletedAt === undefined || id(r.deletedAt)), "主题");
      if (r.cover) validateTarget(r.cover);
    } else {
      valid("themeId" in r && id(r.themeId), "关联主题");
      if (isExploreMembershipTombstone(r)) {
        valid(id(r.purgedAt) && Object.keys(r).every(k => ["id","themeId","workspaceId","schemaVersion","updatedAt","purgedAt"].includes(k)), "关联清除标记");
        continue;
      }
      valid("targetId" in r && !r.purgedAt && id(r.sortKey) && id(r.addedAt)
        && ["picker", "created_in_theme", "created_in_work", "backup_merge", "migration"].includes(r.origin)
        && (r.removedAt === undefined || id(r.removedAt)), "主题成员");
      validateTarget(r);
      const relation = exploreRelationKey(r.themeId, r);
      valid(r.relationKey === relation && r.id === await exploreMembershipId(relation), "主题关系标识");
    }
  }
}

function localRows() {
  const rows: Row[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !localKey(key)) continue;
    const raw = localStorage.getItem(key);
    valid(raw !== null, "本机快照");
    rows.push({ key: transferPrefix + key, value: JSON.parse(raw) });
  }
  return rows;
}
async function readRows() {
  const [themes, memberships] = await Promise.all([db.exploreThemes.toArray(), db.exploreMemberships.toArray()]);
  return [
    ...themes.map(value => ({ key: theme + value.id, value })),
    ...memberships.map(value => ({ key: membership + value.id, value })),
    ...localRows(),
  ];
}
export async function capturePortable() {
  const rows = await readRows();
  await validatePortable(rows);
  return rows;
}
export function portableStats(rows: Row[] = []) {
  return {
    recipes: rows.filter(r => r.key.startsWith(transferPrefix + recipe)).length,
    arrangements: rows.reduce((n, r) => n + (r.key.startsWith(transferPrefix + arrangement) ? (r.value as Book).projects.length : 0), 0),
    themes: rows.filter(r => r.key.startsWith(theme) && !isExploreThemeTombstone(r.value)).length,
    memberships: rows.filter(r => r.key.startsWith(membership) && !isExploreMembershipTombstone(r.value)).length,
  };
}

type MergeMaps = {
  workspaces: Map<string,string>; collections: Map<string,string>; assets: Map<string,string>;
  events: Map<string,string>; plans: Map<string,string>; library: Map<string,string>; presentations: Map<string,string>;
};

export async function remapPortable(rows: Row[], maps: MergeMaps) {
  const result: Row[] = [];
  const themeIds = new Map<string, string>();
  function mapped(map: Map<string,string>, old: string, prefix: string) {
    // A dangling reference must stay missing in its new workspace, even if there
    // is already an unrelated record on this device with the old ID.
    if (!map.has(old)) map.set(old, createId(prefix));
    return map.get(old)!;
  }
  function target(ref: ExploreTargetRef): ExploreTargetRef {
    const targetId = ref.targetType === "work" ? ref.targetId
      : mapped(ref.targetType === "event" ? maps.events : ref.targetType === "plan" ? maps.plans : maps.assets, ref.targetId, "missing");
    return { targetType: ref.targetType, targetId, accessScope: ref.accessScope,
      ...(ref.targetCollectionId && { targetCollectionId: mapped(maps.collections, ref.targetCollectionId, "missing") }),
      ...(ref.sourceWorkspaceId && { sourceWorkspaceId: mapped(maps.workspaces, ref.sourceWorkspaceId, "missing") }) };
  }
  function materials<T extends { materialIds?: string[] }>(entry: T) {
    return entry.materialIds ? { ...entry, materialIds: entry.materialIds.map(v => mapped(maps.library, v, "missing")) } : entry;
  }
  for (const {key, value} of rows) {
    if (key.startsWith(theme)) {
      const t = value as ExploreThemeStoredRecord;
      const id = mapped(themeIds, t.id, "theme");
      const workspaceId = mapped(maps.workspaces, t.workspaceId, "missing");
      result.push({ key: theme + id, value: { ...t, id, workspaceId,
        ...("cover" in t && t.cover && {cover: target(t.cover)}) } });
    } else if (key.startsWith(membership)) {
      const m = value as ExploreMembershipStoredRecord;
      const themeId = mapped(themeIds, m.themeId, "theme");
      const workspaceId = mapped(maps.workspaces, m.workspaceId, "missing");
      if (isExploreMembershipTombstone(m)) {
        const id = createId("eme");
        result.push({ key: membership + id, value: { ...m, id, themeId, workspaceId } });
      } else {
        const ref = target(m);
        const relationKey = exploreRelationKey(themeId, ref);
        const id = await exploreMembershipId(relationKey);
        result.push({ key: membership + id, value: { ...m, ...ref, id, relationKey, themeId, workspaceId } });
      }
    } else {
      const scope = localScope(key.slice(transferPrefix.length));
      const collection = mapped(maps.collections, scope.collection, "missing");
      if (scope.item) {
        const row = value as Recipe;
        const id = "recipe:user:" + createId("recipe").replace(/[^a-zA-Z0-9]/g, "");
        const board = { ...row.board, cards: (row.board.cards as LocalCard[]).map(materials) };
        result.push({ key: transferPrefix + recipe + encodeURIComponent(collection) + ":" + id, value: { version:1, id, board } });
      } else {
        const book = value as Book;
        const workspace = mapped(maps.workspaces, scope.workspace!, "missing");
        const projects = book.projects.map(p => ({
          ...p,
          look: p.look.startsWith("scheme:") && (maps.presentations.has(p.look.slice(7))
            || !["preset_rainbow", "preset_ocean", "preset_editorial"].includes(p.look.slice(7)))
            ? "scheme:" + mapped(maps.presentations, p.look.slice(7), "missing") : p.look,
          members: p.members.map(m => m.note ? { ...m, note: materials(m.note) }
            : { ...m, id: mapped(maps.events, m.id, "missing") }),
        }));
        result.push({ key: transferPrefix + arrangement + JSON.stringify([workspace,collection]), value: { ...book, projects } });
      }
    }
  }
  return result;
}

// Do all crypto and validation before opening an IndexedDB transaction. Apply
// localStorage last, with a compare-and-restore log if either backend fails.
export async function preparePortable(
  changes: Change[], before: Row[], mode: "replace" | "merge" | "sync",
) {
  await validatePortable(changes, mode === "sync");
  const expected = new Map(before.map(row => [row.key, stableStringify(row.value)]));
  const pending = new Map(changes.map(row => [row.key, row.value]));
  if (mode === "replace") for (const key of expected.keys()) if (!pending.has(key)) pending.set(key, null);
  const applied: { key: string; from: string | null; to: string | null }[] = [];
  function write(key: string, value: string | null) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
  async function apply() {
    if (!pending.size && mode !== "replace") return;
    const current = new Map((await readRows()).map(row => [row.key, stableStringify(row.value)]));
    if (mode === "replace" && current.size !== expected.size) throw Error("恢复期间出现本机改动，请重试。");
    const local: { key: string; from: string | null; to: string | null }[] = [];
    for (const [key, value] of pending) {
      if (current.get(key) !== expected.get(key)) throw Error("工作流、编排或探索内容已在其他页面更改，请刷新后重新操作。");
      if (key.startsWith(theme) || key.startsWith(membership)) {
        const isTheme = key.startsWith(theme);
        const table = isTheme ? db.exploreThemes : db.exploreMemberships;
        if (value === null) await table.delete(key.slice((isTheme ? theme : membership).length));
        else if (isTheme) await db.exploreThemes.put(value as Parameters<typeof db.exploreThemes.put>[0]);
        else await db.exploreMemberships.put(value as Parameters<typeof db.exploreMemberships.put>[0]);
      } else {
        const name = key.slice(transferPrefix.length);
        const from = localStorage.getItem(name);
        if ((from === null ? undefined : stableStringify(JSON.parse(from))) !== expected.get(key))
          throw Error("本机模板或编排已更改，请重试。");
        local.push({ key: name, from, to: value === null ? null : JSON.stringify(value) });
      }
    }
    if (mode === "replace" && (localStorage.getItem(baseline) || localStorage.getItem("lifeWorkshop.cloudflareSync.config.v1"))) {
      // Do not translate the new local snapshot into remote deletions.
      local.push({key: baseline, from: localStorage.getItem(baseline), to: null}, {key: pause, from: localStorage.getItem(pause), to: "1"});
    }
    if (mode === "replace" && localRows().length !== before.filter(r => localKey(r.key.slice(transferPrefix.length))).length)
      throw Error("恢复期间出现本机改动，请刷新重试。");
    const delta = (r: typeof local[number]) => (r.to?.length ?? 0) - (r.from?.length ?? 0);
    for (const change of local.sort((a,b) => delta(a) - delta(b))) {
      if (change.from === change.to) continue;
      if (localStorage.getItem(change.key) !== change.from) throw Error("其他页面正在更新本机数据，请重试。");
      write(change.key, change.to);
      applied.push(change);
    }
  }
  return async function transact<T>(run: (apply: () => Promise<void>) => Promise<T>) {
    let result: T;
    try {
      result = await run(apply);
    } catch (error) {
      let failed = false;
      for (const change of applied.reverse()) {
        try {
          if (localStorage.getItem(change.key) !== change.to) { failed = true; continue; }
          write(change.key, change.from);
        } catch { failed = true; }
      }
      if (failed) throw Error("本机数据在写入期间被修改，部分改动无法撤回。请暂停同步并检查备份。");
      throw error;
    }
    if (applied.length && typeof window !== "undefined") {
      window.dispatchEvent(new Event("lifeWorkshop:creative-recipes-changed"));
      for (const {key, from, to} of applied) if (key.startsWith(arrangement))
        window.dispatchEvent(new StorageEvent("storage", { key, oldValue: from, newValue: to }));
    }
    return result;
  };
}
