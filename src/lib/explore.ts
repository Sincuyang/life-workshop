import type { AssetRecord, ExploreAccessScope, ExploreMembershipOrigin, ImportantEventRecord, TimelineEvent } from "../types";

/** View-model helpers for Explore. Durable records live in exploreRecords/repository. */
export const EXPLORE_VIEWS = [
  { id: "overview", label: "概览" },
  { id: "time", label: "时间" },
  { id: "album", label: "相册" },
  { id: "content", label: "内容" },
  { id: "plan", label: "计划" },
  { id: "canvas", label: "画布" },
] as const;

export type ExploreViewId = (typeof EXPLORE_VIEWS)[number]["id"];
export type ExploreMemberKind = "event" | "asset" | "work" | "plan";
export type ExploreMember = {
  kind: ExploreMemberKind;
  id: string;
  collectionId?: string;
  membershipId?: string;
  accessScope?: ExploreAccessScope;
  sourceWorkspaceId?: string;
  origin?: ExploreMembershipOrigin;
  addedAt?: string;
  sortKey?: string;
};
export type ExploreTheme = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  members: ExploreMember[];
  cover?: ExploreMember;
};
export type ExploreSort = "recent" | "name" | "size";

export function exploreMemberKey(member: ExploreMember) {
  return [member.kind, member.collectionId ?? "", member.id].join(":");
}

export function uniqueExploreMembers(members: ExploreMember[]) {
  const seen = new Set<string>();
  return members.filter(member => {
    const key = exploreMemberKey(member);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Add only new relationships. Duplicate or already-present items are a no-op. */
export function addExploreMembers(theme: ExploreTheme, incoming: ExploreMember[], now = new Date().toISOString()): ExploreTheme {
  const existing = new Set(theme.members.map(exploreMemberKey));
  const added = uniqueExploreMembers(incoming).filter(member => !existing.has(exploreMemberKey(member)));
  if (!added.length) return theme;
  return { ...theme, members: [...theme.members, ...added], updatedAt: now };
}

/** Remove one preview relationship only. The caller never passes this to a store/database delete. */
export function removeExploreMember(theme: ExploreTheme, member: ExploreMember, now = new Date().toISOString()): ExploreTheme {
  const key = exploreMemberKey(member);
  const members = theme.members.filter(item => exploreMemberKey(item) !== key);
  if (members.length === theme.members.length) return theme;
  return { ...theme, members, cover: theme.cover && exploreMemberKey(theme.cover) === key ? undefined : theme.cover, updatedAt: now };
}

export function exploreThemeCounts(theme: ExploreTheme) {
  const counts: Record<ExploreMemberKind, number> = { event: 0, asset: 0, work: 0, plan: 0 };
  for (const member of uniqueExploreMembers(theme.members)) counts[member.kind] += 1;
  return { ...counts, total: counts.event + counts.asset + counts.work + counts.plan };
}

export function exploreThemeMatches(theme: ExploreTheme, query: string, memberTitles: Record<string, string> = {}) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [theme.name, theme.description, ...theme.members.map(member => memberTitles[exploreMemberKey(member)] ?? "")].join(" ").toLocaleLowerCase();
  return words.every(word => haystack.includes(word));
}

export function sortExploreThemes<T extends ExploreTheme>(themes: T[], sort: ExploreSort): T[] {
  return [...themes].sort((left, right) => sort === "name"
    ? left.name.localeCompare(right.name, "zh-CN")
    : sort === "size"
      ? exploreThemeCounts(right).total - exploreThemeCounts(left).total || right.updatedAt.localeCompare(left.updatedAt)
      : right.updatedAt.localeCompare(left.updatedAt));
}

/**
 * Suggested starting points composed only of IDs that already exist in the
 * read-only store snapshot. No records or placeholder people/photos are made.
 */
export function buildStarterExploreThemes(events: TimelineEvent[], plans: ImportantEventRecord[], assets: AssetRecord[], now = new Date().toISOString()): ExploreTheme[] {
  const at = (minutesAgo: number) => new Date(Date.parse(now) - minutesAgo * 60_000).toISOString();
  const date = now.slice(0, 10);
  const members = (kind: ExploreMemberKind, items: Array<{ id: string }>): ExploreMember[] => items.map(item => ({ kind, id: item.id }));
  const theme = (id: string, name: string, description: string, group: Array<{ id: string }>, kind: ExploreMemberKind, minutesAgo: number, coverId?: string): ExploreTheme => {
    const direct = uniqueExploreMembers(members(kind, group));
    return { id, name, description, createdAt: at(minutesAgo), updatedAt: at(minutesAgo), members: direct, ...(coverId && direct.some(item => item.id === coverId) ? { cover: { kind, id: coverId } } : {}) };
  };
  const themes: ExploreTheme[] = [];
  const daily = events.filter(event => ["生活", "成长"].includes(event.category) || event.tags.some(tag => ["日常", "记录", "复盘", "重新开始"].includes(tag)));
  const making = events.filter(event => event.category === "项目" || event.tags.some(tag => ["作品", "整理", "工作台", "写作"].includes(tag)));
  const travel = events.filter(event => event.category === "旅行" || event.tags.some(tag => ["旅行", "海岸", "出发"].includes(tag)));
  if (daily.length) themes.push(theme("starter-daily", "在日常里安顿自己", "把日常、成长和值得回看的片刻放在一起，慢慢翻阅。", daily, "event", 2, daily[daily.length - 1]?.id));
  if (making.length) themes.push(theme("starter-making", "把想法做成作品", "从一张书桌到一件作品，收拢正在亲手构建的生活。", making, "event", 3, making[0]?.id));
  if (travel.length) themes.push(theme("starter-travel", "走向更远的地方", "沿着海岸与出发的心情，记住离开日常的时刻。", travel, "event", 4, travel[0]?.id));
  const upcoming = plans.filter(plan => (plan.endDate ?? plan.startDate) >= date).slice(0, 12);
  if (upcoming.length) themes.push(theme("starter-upcoming", "给未来留一点期待", "把正在靠近的考试、假期和截止事项放进同一张时间地图。", upcoming, "plan", 5));
  const visualAssets = assets.filter(asset => asset.kind === "image" || asset.kind === "video").slice(0, 24);
  if (visualAssets.length) themes.push(theme("starter-observations", "镜头里的日子", "不必先找到文件夹，只留下真正想记住的光线和颜色。", visualAssets, "asset", 0, visualAssets[0]?.id));
  if (!themes.length && events.length) themes.push(theme("starter-recent", "最近的生活片段", "从已有的记录开始浏览，再决定想把它整理成什么样。", events.slice(0, 8), "event", 0, events[0].id));
  return themes;
}
