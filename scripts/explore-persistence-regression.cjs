const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
function load(file) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const out = {}; new Function("exports", "require", code)(out, require); return out;
}
const records = load("src/lib/exploreRecords.ts");
const usage = load("src/lib/assetUsage.ts");
(async () => {
  const eventTarget = { targetType: "event", targetId: "evt_1", targetCollectionId: "other-ignored", accessScope: "workspace", sourceWorkspaceId: "ws_a" };
  const workA = { targetType: "work", targetId: "work_1", targetCollectionId: "col_a", accessScope: "workspace", sourceWorkspaceId: "ws_a" };
  const workB = { ...workA, targetCollectionId: "col_b" };
  assert.notEqual(records.exploreRelationKey("theme_a", workA), records.exploreRelationKey("theme_b", workA));
  assert.notEqual(records.exploreRelationKey("theme_a", workA), records.exploreRelationKey("theme_a", workB));
  assert.equal(records.exploreTargetContextKey("event", "ignored"), "", "event location does not fragment relation identity");
  assert.equal(records.exploreRelationKey("theme_a", eventTarget), records.exploreRelationKey("theme_a", { ...eventTarget, targetCollectionId: "ignored-later" }));
  const id1 = await records.exploreMembershipId(records.exploreRelationKey("theme_a", workA));
  const id2 = await records.exploreMembershipId(records.exploreRelationKey("theme_a", workA));
  const id3 = await records.exploreMembershipId(records.exploreRelationKey("theme_a", workB));
  assert.match(id1, /^eme_[a-f0-9]{32}$/); assert.equal(id1, id2); assert.notEqual(id1, id3);
  assert.equal(records.nextExploreSortKey([]), "000000001");
  assert.equal(records.nextExploreSortKey(["000000001", "000000009"]), "000000010");
  assert.equal(records.nextExploreSortKey(["bad", "000000002"]), "000000003");
  assert.equal(records.sameExploreTarget(workA, { ...workA, sourceWorkspaceId: "changed" }), true);
  assert.equal(records.sameExploreTarget(workA, workB), false);
  const normalTheme = { schemaVersion: 1, id: "theme_a", workspaceId: "ws_a", name: "散步", description: "", createdAt: "t", updatedAt: "t", sortKey: "000000001" };
  const tombstoneTheme = { schemaVersion: 1, id: "theme_p", workspaceId: "ws_a", purgedAt: "t2", updatedAt: "t2" };
  assert.equal(records.isReadableExploreTheme(normalTheme), true);
  assert.equal(records.isReadableExploreTheme(tombstoneTheme), false);
  assert.equal(records.isExploreThemeTombstone(tombstoneTheme), true);
  assert.equal(records.isExploreThemeTombstone(normalTheme), false);
  const normalMember = { schemaVersion: 1, id: id1, relationKey: records.exploreRelationKey("theme_a", { targetType: "asset", targetId: "asset_1" }), themeId: "theme_a", workspaceId: "ws_a", targetType: "asset", targetId: "asset_1", accessScope: "global", sortKey: "000000001", addedAt: "t", updatedAt: "t", origin: "picker" };
  const tombstoneMember = { schemaVersion: 1, id: "eme_p", themeId: "theme_p", workspaceId: "ws_a", purgedAt: "t2", updatedAt: "t2" };
  assert.equal(records.isReadableExploreMembership(normalMember), true);
  assert.equal(records.isReadableExploreMembership(tombstoneMember), false);
  assert.equal(records.isExploreMembershipTombstone(tombstoneMember), true);

  // Reference safety: active direct members and covers of retained themes protect assets.
  const themes = [
    { ...normalTheme, cover: { targetType: "asset", targetId: "asset_cover", accessScope: "global" } },
    { ...normalTheme, id: "theme_archived", archivedAt: "t", name: "旧相册" },
    { ...normalTheme, id: "theme_deleted", deletedAt: "t", name: "回收站主题" },
    tombstoneTheme,
  ];
  const members = [
    { ...normalMember, targetId: "asset_direct" },
    { ...normalMember, id: "m_arch", targetId: "asset_archived", themeId: "theme_archived" },
    { ...normalMember, id: "m_trash", targetId: "asset_trash", themeId: "theme_deleted" },
    { ...normalMember, id: "m_removed", targetId: "asset_removed", removedAt: "t", removedReason: "user" },
    { ...normalMember, id: "m_purged", targetId: "asset_purged", purgedAt: "t" },
    { ...normalMember, id: "m_orphan", targetId: "asset_orphan", themeId: "theme_missing" },
    { ...normalMember, id: "m_tombstone_parent", targetId: "asset_tombstone_parent", themeId: "theme_p" },
    tombstoneMember,
  ];
  const assets = usage.findExploreAssetUsage(themes, members);
  for (const id of ["asset_cover", "asset_direct", "asset_archived", "asset_trash"]) assert.ok(assets.has(id), "retained usage protects " + id);
  for (const id of ["asset_removed", "asset_purged", "asset_orphan", "asset_tombstone_parent"]) assert.ok(!assets.has(id), "removed/invalid usage does not protect " + id);
  assert.ok(assets.get("asset_cover")[0].label.includes("封面") && assets.get("asset_direct")[0].kind === "explore");
  assert.equal(themes.length, 4, "reference scan does not mutate themes"); assert.equal(members.length, 8, "reference scan does not mutate memberships");
  console.log("Explore persistence regression passed: canonical relation identity, deterministic scoped IDs, sort keys, readable/tombstone recognition and asset usage protection");
})().catch(error => { console.error(error); process.exitCode = 1; });
