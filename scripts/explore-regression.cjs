const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
const code = ts.transpile(fs.readFileSync("src/lib/explore.ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
const out = {}; new Function("exports", "require", code)(out, require);
const { EXPLORE_VIEWS, addExploreMembers, buildStarterExploreThemes, exploreMemberKey, exploreThemeCounts, exploreThemeMatches, removeExploreMember, sortExploreThemes, uniqueExploreMembers } = out;

const now = "2026-12-27T03:00:00.000Z";
const base = { description: "", x: 0, y: 0, width: 300, height: 200, createdAt: now, updatedAt: now };
const events = [
  { ...base, id: "e1", title: "重新出发", date: "2025-10-18", category: "成长", tags: ["重新开始"], mockImage: "/mock/morning.svg" },
  { ...base, id: "e2", title: "布置书桌", date: "2026-01-08", category: "项目", tags: ["工作台"], mockImage: "/mock/studio.svg" },
  { ...base, id: "e3", title: "阳台新绿", date: "2026-03-22", category: "生活", tags: ["植物"], mockImage: "/mock/garden.svg" },
  { ...base, id: "e4", title: "独自看海", date: "2026-06-12", category: "旅行", tags: ["海岸"], mockImage: "/mock/coast.svg" },
  { ...base, id: "e5", title: "整理成作品", date: "2026-09-05", category: "项目", tags: ["作品"], mockImage: "/mock/studio.svg" },
  { ...base, id: "e6", title: "写下注脚", date: "2026-11-20", category: "成长", tags: ["年度"], mockImage: "/mock/garden.svg" },
];
const plans = [
  { id: "p1", title: "过去的考试", description: "", kind: "exam", priority: "P0", startDate: "2026-12-01", endDate: "2026-12-02", createdAt: now, updatedAt: now },
  { id: "p2", title: "元旦", description: "", kind: "holiday", priority: "P2", startDate: "2027-01-01", endDate: "2027-01-03", createdAt: now, updatedAt: now },
  { id: "p3", title: "春季学期", description: "", kind: "milestone", priority: "P1", startDate: "2027-03-01", createdAt: now, updatedAt: now },
];
assert.deepEqual(EXPLORE_VIEWS.map(view => view.label), ["概览", "时间", "相册", "内容", "计划", "画布"]);
const starter = buildStarterExploreThemes(events, plans, [], now);
assert.deepEqual(starter.map(theme => theme.id), ["starter-daily", "starter-making", "starter-travel", "starter-upcoming"]);
assert.deepEqual(starter.map(theme => exploreThemeCounts(theme).event || exploreThemeCounts(theme).plan), [3, 2, 1, 2]);
assert.ok(starter.every(theme => theme.members.every(member => events.some(event => event.id === member.id) || plans.some(plan => plan.id === member.id))), "starter themes only reference supplied real record IDs");
assert.equal(starter[0].cover.id, "e6", "default cover is a real member with supplied media");
assert.equal(buildStarterExploreThemes([], [], [], now).length, 0, "no source content means honest empty state, not fabricated records");
const assetOnly = buildStarterExploreThemes([], [], [{ ...base, id: "a1", name: "晨光", kind: "image", type: "image/png", size: 10, category: "未分类", tags: [] }], now);
assert.deepEqual(assetOnly.map(theme => [theme.id, exploreThemeCounts(theme).asset]), [["starter-observations", 1]]);
const fallback = buildStarterExploreThemes([{ ...events[0], category: "其他", tags: [] }], [], [], now);
assert.equal(fallback[0].id, "starter-recent");

const theme = { ...starter[0], members: [{ kind: "event", id: "e1" }], cover: { kind: "event", id: "e1" } };
const incoming = [{ kind: "event", id: "e1" }, { kind: "event", id: "e2", collectionId: "c1" }, { kind: "event", id: "e2", collectionId: "c1" }, { kind: "work", id: "w1", collectionId: "c1" }];
const added = addExploreMembers(theme, incoming, "2026-12-27T04:00:00.000Z");
assert.equal(added.members.length, 3, "duplicate selections and already-present members are not repeated");
assert.equal(new Set(added.members.map(exploreMemberKey)).size, added.members.length);
assert.equal(addExploreMembers(added, incoming), added, "duplicate-only add keeps original object and ordering");
assert.deepEqual(exploreThemeCounts(added), { event: 2, asset: 0, work: 1, plan: 0, total: 3 });
assert.ok(exploreThemeMatches(added, "重新出发", { [exploreMemberKey({ kind: "event", id: "e1" })]: "重新出发" }), "search matches a member record title when the caller supplies its real title");
assert.ok(exploreThemeMatches(added, "安顿"), "search matches theme title/description");
assert.ok(!exploreThemeMatches(added, "不存在的词"), "search rejects absent words");
const removed = removeExploreMember(added, { kind: "event", id: "e1" }, "2026-12-27T05:00:00.000Z");
assert.ok(!removed.members.some(member => member.id === "e1"), "removing a preview member only changes the in-memory theme");
assert.equal(removed.cover, undefined, "removing the explicit cover clears only the theme cover reference");
assert.equal(events.length, 6, "original event records are untouched");
assert.equal(plans.length, 3, "original plan records are untouched");
const again = addExploreMembers(removed, [{ kind: "event", id: "e1" }]);
assert.equal(again.members.length, 3, "removed content can be added again without duplicates");
const sortedName = sortExploreThemes(starter, "name");
assert.deepEqual(sortedName.map(item => item.name), starter.map(item => item.name).sort((a, b) => a.localeCompare(b, "zh-CN")));
const sortedSize = sortExploreThemes(starter, "size");
assert.equal(exploreThemeCounts(sortedSize[0]).total, 3);
const sameKeyAcrossCollections = uniqueExploreMembers([{ kind: "work", id: "same", collectionId: "c1" }, { kind: "work", id: "same", collectionId: "c2" }]);
assert.equal(sameKeyAcrossCollections.length, 2, "works remain scoped by collection in member identity");
console.log("Explore regression passed: six views metadata, real-ID starter themes, empty honesty, scoped dedup/idempotent add, search, sort, preview-only remove and original-content immutability");
