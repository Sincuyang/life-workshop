// T13. In split worktrees point LW_M3_SRC at the reviewed M3 src directory.
// Exercise real shelf, ownership and attachment helpers on a synthetic transactional store.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const base = process.env.LW_M3_SRC || "src";
function load(name, imports = {}, root = base) {
  const text = fs.readFileSync(path.join(root, "lib/memory", name + ".ts"), "utf8");
  const code = ts.transpile(text, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const out = {};
  new Function("exports", "require", code)(out, id => {
    assert.ok(Object.hasOwn(imports, id), "unexpected dependency " + id);
    return imports[id];
  });
  return out;
}

const schema = load("schema");
const tables = [...schema.memoryNames, "workspaces", "settings", "collections", "events",
  "assets", "blobs", "assetRefs", "eventContentNodes"];
const db = {};
let rows, writes, fail, sequence = 0, lock = Promise.resolve();
const clone = structuredClone;
const indexKey = (table, row) => table === "settings" ? row.key : row.id;
function reset(seed) {
  rows = Object.fromEntries(tables.map(t => [t, new Map((seed[t] || []).map(r => [indexKey(t, r), clone(r)]))]));
  writes = 0;
  fail = "";
}
for (const table of tables) {
  const query = test => ({ toArray: async () => clone([...rows[table].values()].filter(test)) });
  if (table === "blobs") {
    db.blobs = { toCollection: () => ({ primaryKeys: async () => [...rows.blobs.keys()] }) };
    continue;
  }
  db[table] = {
    get: async id => clone(rows[table].get(id)),
    bulkGet: async ids => ids.map(id => clone(rows[table].get(id))),
    toArray: async () => clone([...rows[table].values()]),
    where(index) {
      const compound = index.startsWith("[");
      const fields = compound ? index.slice(1, -1).split("+") : [index];
      const matches = (r, key) => fields.every((field, i) => r[field] === (compound ? key[i] : key));
      const within = (r, lo, hi) => r[fields[0]] === lo[0] && lo[0] === hi[0];
      return {
        equals: key => query(r => matches(r, key)),
        anyOf: list => query(r => list.some(key => matches(r, key))),
        between: (lo, hi) => query(r => within(r, lo, hi)),
        inAnyRange: list => query(r => list.some(([lo, hi]) => within(r, lo, hi))),
      };
    },
    async put(row) {
      assert.ok(["events", "assetRefs", "timelineEvents", "timelines"].includes(table));
      if (fail === table) throw Error("late write failed");
      writes++;
      rows[table].set(indexKey(table, row), clone(row));
    },
    async bulkPut(items) { for (const r of items) await this.put(r); },
    async bulkAdd(items) {
      for (const r of items) {
        if (rows[table].has(indexKey(table, r))) throw Error("key collision");
        if (r.directKey) assert.ok(![...rows[table].values()].some(old =>
          old.directKey && old.directKey[0] === r.eventId && old.directKey[1] === r.assetId));
        await this.put(r);
      }
    },
  };
}
db.tables = Object.values(db);
db.transaction = (mode, scope, run) => {
  assert.ok(scope.every(Boolean));
  if (mode === "r") return run();
  assert.equal(mode, "rw");
  for (const table of ["events", "assetRefs", "timelineEvents", "timelines", "assets", "blobs", "settings"])
    assert.ok(scope.includes(db[table]), "missing transaction table " + table);
  const pending = lock.then(async () => {
    const snapshot = clone(rows);
    try { return await run(); }
    catch (error) { rows = snapshot; throw error; }
  });
  lock = pending.catch(() => {});
  return pending;
};
const common = { "../../db": { db, DEFAULT_CATEGORY_ID: "default", createId: p => p + "_" + ++sequence },
  "./schema": schema };
const usage = load("usage", { ...common, "../assetUsage": {} });
const coords = load("../../features/timeline/coords");
const { readStoryShelf, commitGrouping } = load("groupingRepository", {
  ...common, "./albumRepository": load("albumRepository", {...common,"../eventPolicy":load("../eventPolicy"),"./usage":usage}), "./usage": usage,
  "./lifecycle": load("lifecycle", { ...common, "./usage": usage, "./mediaRepository": {} }),
  "../../importantEvents": {localDateKey:()=>"2026-12-26"}, "../eventPolicy":load("../eventPolicy"),
  "../../features/timeline/coords": coords,
  "../../features/timeline/cardTints": load("../../features/timeline/cardTints"),
}, "src");

const space = "home", timeline = { id: "line", workspaceId: space, revision: 1, sortKey: "1" };
const album = { ...timeline, id: "album" };
const old = { id: "trip", title: "old", collectionId: "other", date: "2020-11-09", x: 923, y: 512,
  width: 480, height: 237, coverAssetId: "left", updatedAt: "old" };
const assets = [
  { id: "left", name: "left", captureDay: "2025-12-31", captureTime: "23:59", kind: "image", captureRevision: 2 },
  { id: "right", name: "right", captureDay: "2026-01-01", captureTime: "00:01", kind: "video", byteRevision: 3 },
  { id: "loose", kind: "image" },
];
const seed = {
  workspaces: [{ id: space }, { id: "away" }],
  settings: [{ key: "activeWorkspaceId", value: space },
    { key: "people:main", value: [{ id: "alice", name: "Alice" }, null, { id: "lost", name: "Lost", deletedAt: "now" }] },
    { key: "people:other", value: [{ id: "bob", name: "Bob" }] },
    { key: "people:outside", value: [{ id: "hidden", name: "Private" }] }],
  collections: [{ id: "main", workspaceId: space }, { id: "other", workspaceId: space },
    { id: "outside", workspaceId: "away" }],
  events: [old, { id: "private", collectionId: "outside" }, { id: "gone", collectionId: "main", deletedAt: "x" }],
  assets: [...assets, { id: "empty" }], blobs: assets.map(a => ({ id: a.id })),
  timelines: [timeline], albums: [album],
  albumAssets: assets.map(a => ({ id: a.id, albumId: album.id, assetId: a.id, sortKey: a.id })),
  eventContentNodes: [{ id: "node", eventId: old.id }, { id: "foreign", eventId: "private" }],
  assetRefs: [
    { id: "legacy", eventId: old.id, assetId: "left" },
    { id: "node", eventId: old.id, assetId: "right", targetType: "contentNode", targetId: "node" },
    { id: "wrong", eventId: old.id, assetId: "right", targetType: "contentNode", targetId: "foreign" },
    { id: "library", eventId: old.id, assetId: "left", targetType: "libraryItem", targetId: "choice" },
    { id: "empty", eventId: old.id, assetId: "empty" },
    { id: "gone", eventId: "gone", assetId: "left" },
    { id: "private", eventId: "private", assetId: "right" },
    { id: "removed", eventId: old.id, assetId: "loose", removedAt: "then" },
  ],
};
const fresh = { title: "New Year", date: "2026-01-01", assetIds: ["left", "right", "left"] };
const existing = { title: old.title, date: old.date, eventId: old.id, assetIds: ["left", "right"] };
const request = { space, collectionId: "main", timeline, album, assets, events: [old],
  groups: [fresh, existing], requestId: "group_many" };

async function verify() {
  reset(seed);
  const view = await readStoryShelf(space);
  assert.deepEqual(view.people, { alice: "Alice", bob: "Bob" });
  assert.deepEqual(view.refs.map(r => r.id), ["legacy", "node"]);
  assert.deepEqual(view.shelf.events, [old]);
  assert.deepEqual(view.shelf.entries, []);
  assert.equal(writes, 0);
  const original = clone(request);
  const [ids, repeat] = await Promise.all([commitGrouping(request), commitGrouping(request)]);
  assert.deepEqual(ids, repeat);
  assert.deepEqual(request, original);
  assert.equal(ids[1], old.id);
  assert.equal(rows.events.size, seed.events.length + 1);
  assert.deepEqual(rows.events.get(old.id), old);
  assert.deepEqual([...rows.assets.values()], seed.assets);
  assert.deepEqual([...rows.albumAssets.values()], seed.albumAssets);
  const created = rows.events.get(ids[0]);
  assert.equal(created.title, fresh.title);
  assert.equal(created.date, fresh.date);
  assert.equal(created.collectionId, "main");
  assert.equal(created.workspaceId, space);
  assert.equal(created.coverAssetId, "left");
  assert.deepEqual([...rows.timelineEvents.values()].map(r => r.eventId), [created.id]);
  assert.equal(rows.timelines.get("line").revision, 2);
  assert.deepEqual([...rows.assetRefs.values()].filter(r => r.directKey).map(r => r.directKey),
    [[created.id, "left"], [created.id, "right"], [old.id, "right"]]);
  const count = writes;
  assert.deepEqual(await commitGrouping(request), ids);
  assert.equal(writes, count);
  rows.timelineEvents.values().next().value.removedAt = "later";
  await assert.rejects(commitGrouping(request), /已变动/);
  assert.equal(writes, count);

  reset(seed);
  const attach = { ...request, groups: [existing] };
  await commitGrouping(attach);
  assert.equal(rows.timelineEvents.size, 0);
  assert.deepEqual(rows.timelines.get("line"), timeline);
  assert.deepEqual(rows.events.get(old.id), old);
  const rejoin = { ...attach, requestId: "group_join", groups: [{ ...existing, addToLine: true }] };
  rows.timelineEvents.set("detached", { id: "detached", timelineId: timeline.id, eventId: old.id, sortKey: "1",
    removedAt: "yesterday", revision: 2 });
  await commitGrouping(rejoin);
  assert.equal(rows.timelineEvents.size, 1);
  assert.equal(rows.timelineEvents.get("detached").revision, 3);
  assert.equal(rows.timelineEvents.get("detached").removedAt, undefined);
  assert.deepEqual(rows.events.get(old.id), old);

  reset(seed);
  const [movie, loose] = await commitGrouping({ ...request, album: undefined, groups: [
    { ...fresh, assetIds: ["right"] }, { ...fresh, date: "2024-02-29", title: "Manual", assetIds: ["loose"] },
  ] });
  assert.equal(rows.events.get(movie).mediaMode, "video");
  assert.equal(rows.assets.get("loose").captureDay, undefined);
  assert.equal(rows.events.get(loose).date, "2024-02-29");
  assert.deepEqual([...rows.timelineEvents.values()].map(l => l.sortKey), ["000000000001", "000000000002"]);

  // Existing cards and newly created groups both reserve space. Fixed/non-fixed
  // zoom share the canvas scale, including at the camera's low and high extremes.
  for (const placement of [{ fixed: true, zoom: 4 }, { fixed: false, zoom: 1.5 },
    { fixed: true, zoom: .12 }, { fixed: false, zoom: 30000 }]) {
    reset(seed);
    const z = placement.zoom, scale = coords.cardVisualScale(z, placement.fixed);
    const pos = coords.dateToAxisX(fresh.date);
    const wall = { ...old, id: "wall", collectionId: "main", width: 320, height: 200,
      x: pos - 160 * scale, y: coords.AXIS.y - 28 / z - 200 * scale };
    rows.events.set(wall.id, clone(wall));
    const groupIds = await commitGrouping({ ...request, placement, groups: Array.from({ length: 14 }, () => fresh) });
    const cards = groupIds.map(id => rows.events.get(id));
    assert.deepEqual(rows.events.get(wall.id), wall);
    assert.ok(Math.abs(cards[0].x + 160 * scale - pos) < 1e-8);
    assert.ok(cards[0].y > coords.AXIS.y);
    const occupied = [wall];
    for (const card of cards) {
      assert.equal(card.date, fresh.date);
      assert.ok(occupied.every(r => (Math.abs(r.x - card.x) - 320 * scale) * z > 7.99 ||
        (Math.abs(r.y - card.y) - 200 * scale) * z > 7.99), "new cards may not cover previous cards");
      occupied.push(card);
    }
  }

  // Beyond ordinary three-row placement, no card may trigger the store's
  // legacy-coordinate conversion at next load, even near maximum zoom.
  reset(seed);
  const denseZoom = 30000;
  const dense = await commitGrouping({ ...request, placement: { fixed: true, zoom: denseZoom },
    groups: Array.from({ length: 260 }, () => fresh) });
  const pixels = dense.map(id => {
    const card = rows.events.get(id);
    const dx = (card.x - coords.dateToAxisX(card.date)) * denseZoom;
    const dy = (card.y - coords.AXIS.y) * denseZoom;
    assert.ok(Math.abs(dx) < 2400 && Math.abs(dy) < 720);
    return { dx, dy };
  });
  assert.ok(pixels.some(p => Math.abs(p.dy) > 280));
  const unit = coords.FIXED_CARD_SCREEN_SCALE;
  for (const [i, p] of pixels.entries()) {
    assert.ok(pixels.slice(0, i).every(q =>
      Math.abs(p.dx - q.dx) > 320 * unit + 7.99 || Math.abs(p.dy - q.dy) > 200 * unit + 7.99));
  }

  async function rejected(change, match) {
    reset(seed);
    const input = clone(request);
    change(input);
    const before = clone(rows);
    await assert.rejects(commitGrouping(input), match);
    assert.deepEqual(rows, before);
  }
  await rejected(() => { rows.settings.get("activeWorkspaceId").value = "away"; }, /工作空间/);
  await rejected(() => { rows.collections.delete("main"); }, /栏目/);
  await rejected(() => { rows.collections.get("other").workspaceId = "away"; }, /所选事件/);
  await rejected(() => { rows.events.get(old.id).title = "edited"; }, /所选事件/);
  await rejected(() => { rows.timelines.get("line").revision++; }, /已更新/);
  await rejected(() => { rows.timelines.get("line").deletedAt = "now"; }, /时间线/);
  await rejected(() => { rows.albums.get("album").revision++; }, /已更新/);
  await rejected(() => { rows.albumAssets.get("left").removedAt = "now"; }, /相册成员/);
  await rejected(() => { rows.blobs.delete("right"); }, /素材或原件/);
  await rejected(() => { rows.assets.get("right").byteRevision++; }, /素材或原件/);
  await rejected(() => { rows.assets.get("left").captureRevision++; }, /素材或原件/);
  await rejected(input => { input.groups[0].date = "2026-02-29"; }, /有效日期/);
  await rejected(input => { input.groups[0].date = "1999-01-01"; }, /有效日期/);
  await rejected(input => { input.groups[0].title = " "; }, /标题/);
  await rejected(input => { input.groups[1].assetIds = []; }, /空分组/);
  await rejected(input => { input.assets = [assets[0]]; }, /素材或原件/);
  await rejected(() => {
    const id = "timeline_event_group_many_0";
    rows.timelineEvents.set(id, { id, eventId: "private", timelineId: "elsewhere" });
  }, /key collision/);
  await rejected(input => {
    input.placement = { fixed: true, zoom: denseZoom };
    input.groups = [existing, ...Array.from({ length: 660 }, () => fresh)];
  }, /卡片过密/);
  assert.equal(writes, 0, "capacity failure must precede all changes, including existing-event attachments");
  await rejected(() => { fail = "timelines"; }, /late write failed/);
  assert.ok(writes > 0, "failure must occur after the batch has begun");
  fail = "";
  await commitGrouping(request);
  assert.equal(rows.events.size, seed.events.length + 1);
  console.log("PASS T13: scoped shelf, event grouping, zoom-aware placement, direct attachments, explicit membership, retries and rollback");
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
