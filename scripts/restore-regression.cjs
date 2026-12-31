const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(file, imports = {}) {
  const code = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, name => imports[name]);
  return result;
}

const storage = new Map();
global.localStorage = { get length(){return storage.size}, key:i=>[...storage.keys()][i], removeItem:k=>storage.delete(k), getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v) };
let serial = 0;
const createId = prefix => `${prefix}-new-${++serial}`;
const schema = load("lib/memory/schema");
const tableNames = [...schema.memoryNames, "exploreThemes", "exploreMemberships", "workspaces", "collections", "events", "assets", "assetRefs", "presentations", "contentRelations", "eventCategories", "contentBlocks", "eventTemplates", "templateVersions", "templateNodes", "contentLibraryItems", "eventContentNodes", "importantEvents", "timelineViews", "activityIntervals", "blobs", "settings"];

function memoryTable(entries, key) {
  const rows = new Map(entries.map(row => [row[key], row]));
  return {
    rows,
    count: async () => rows.size,
    toArray: async () => [...rows.values()],
    get: async id => rows.get(id),
    bulkPut: async values => { for (const value of values) rows.set(value[key], value); },
    clear: async () => rows.clear(),
  };
}

function createDatabase(settings) {
  const tables = {};
  const seed = {
    workspaces: [{ id: "ws-current", name: "现有工作空间", description: "保留", color: "#123456", createdAt: "2025-01-01T00:00:00.000Z", updatedAt: "2025-01-01T00:00:00.000Z" }],
    collections: [{ id: "col-current", workspaceId: "ws-current", name: "现有栏目", type: "life", createdAt: "2025-01-01T00:00:00.000Z", updatedAt: "2025-01-01T00:00:00.000Z" }],
    settings: [
      { key: "theme", value: "light" },
      { key: "timelineCameraV3", value: { panX: 11, panY: 22, zoom: 0.5 } },
      { key: "studio.v1.col-current", value: currentProjects },
      { key: "people:col-current", value: currentPeople },
      { key: "profile:col-current", value: currentProfile },
      { key: "life.market.v1", value: currentShelf },
      ...settings,
    ],
  };
  for (const name of tableNames) tables[name] = memoryTable(seed[name] ?? [], name === "settings" ? "key" : "id");
  return { tables, db: { ...tables, transaction: async (_mode, _tables, run) => run() } };
}

const oldTime = "2026-01-01T00:00:00.000Z";
const currentStyle = { name: "现有样式" };
const oldStyle = { name: "备份样式" };
const currentProjects = [{ id: "board-current", name: "现有作品", mode: "自由画布", cards: [], style: currentStyle }];
const currentProfile = { roles: ["大学生"], school: "现有学校", major: "测试", start: "", end: "", courses: "", company: "", job: "", project: "", plans: {} };
const currentPeople = [{ id: "person-current", name: "现有朋友", avatar: "", kind: "朋友", met: "", wechat: "", birthday: "", love: "", next: "", place: "", stages: [] }];
const oldProfile = { roles: ["大学生", "求职者"], school: "备份学校", major: "软件工程", start: "2024-09-01", end: "2028-07-01", courses: "数据结构", company: "合成公司", job: "开发", project: "备份项目", plans: { "备份节点": { date: "2027-01-01", top: true } } };
const oldPerson = { id: "person-old", name: "备份朋友", avatar: "data:image/png;base64,AA==", kind: "朋友", met: "2024-01-01", wechat: "wx-old", birthday: "2000-02-02", love: "", next: "", place: "合成城市", stages: [{ date: "2024-02-01", name: "相识" }] };
const oldPack = { schema: "life-workshop", schemaVersion: 1, type: "pack", name: "备份收藏包", categories: [], templates: [] };
const currentPack = { ...oldPack, name: "现有收藏包" };
const existingInstall = { id: "install-current", pack: currentPack, icons: [], cats: [], templates: [], stamp: "existing-stamp" };
const currentShelf = { stars: [currentPack], packs: [existingInstall] };
const backupPack = { ...oldPack, name: "备份安装包" };
const incomingMarket = {
  stars: [currentPack, oldPack],
  packs: [{ id: "install-old", pack: backupPack, icons: [{ id: "icon-old", name: "合成图标", icon: "▲", categoryId: "cat-old" }], cats: ["cat-old", "cat-missing"], templates: ["tpl-old", "tpl-missing"], stamp: oldTime }],
};

const axisArt = load("lib/axisArt");
const art = { ...axisArt.preset(0), photo: "asset-old", node: { ...axisArt.preset(0).node, asset: "asset-old" }, overrides: { "event-old": { fill: "#abcdef", asset: "asset-old" }, "important-old": { radius: 22 }, "ghost-event": { radius: 9 } } };
const oldProjects = [
  {
    id: "board-old", name: "备份主题", mode: "自由画布", style: oldStyle,
    cards: [
      { id: "card-event", title: "事件引用", icon: "◷", note: "", date: "", size: 1, x: 0, y: 0, source: { type: "event", id: "event-old" } },
      { id: "card-person", title: "人物引用", icon: "☺", note: "", date: "", size: 1, x: 10, y: 0, source: { type: "person", id: "person-old" } },
      { id: "card-asset", title: "图库引用", icon: "▧", note: "", date: "", size: 1, x: 20, y: 0, source: { type: "asset", id: "asset-old" } },
      { id: "card-board", title: "作品引用", icon: "↗", note: "", date: "", size: 1, x: 30, y: 0, source: { type: "board", id: "board-other" }, destination: "board-other" },
      { id: "card-files", title: "附件引用", icon: "▤", note: "", date: "", size: 1, x: 40, y: 0, fileIds: ["asset-old", "asset-missing"] },
      { id: "card-ghost", title: "失效引用", icon: "⚠", note: "", date: "", size: 1, x: 50, y: 0, source: { type: "event", id: "event-missing" } },
    ],
    wires: [{ from: "card-event", to: "card-person" }],
  },
  { id: "board-other", name: "另一幅", mode: "自由画布", style: oldStyle, cards: [] },
];

const backup = {
  stats: {},
  payload: {
    workspaces: [{ id: "ws-old", name: "备份工作空间", description: "合成", color: "#654321", createdAt: oldTime, updatedAt: oldTime }],
    collections: [{ id: "col-old", workspaceId: "ws-old", name: "备份栏目", type: "life", createdAt: oldTime, updatedAt: oldTime }],
    events: [{ id: "event-old", title: "备份事件", description: "合成正文", date: "2026-02-03", category: "测试", tags: [], x: 10, y: 20, width: 320, height: 200, createdAt: oldTime, updatedAt: oldTime, workspaceId: "ws-old", collectionId: "col-old", categoryId: "cat-old", studioId: "board-old", personId: "person-old", coverAssetId: "asset-old", templateVersionId: "ver-old" }],
    assets: [{ id: "asset-old", kind: "image", name: "合成图.png", type: "image/png", size: 4, category: "未分类", tags: [], createdAt: oldTime, updatedAt: oldTime }],
    assetRefs: [], presentations: [], contentRelations: [],
    eventCategories: [{ id: "cat-old", name: "备份分类", color: "#123456", sortOrder: 99, builtIn: false, createdAt: oldTime, updatedAt: oldTime }],
    contentBlocks: [],
    eventTemplates: [{ id: "tpl-old", name: "备份模板", description: "", categoryId: "cat-old", status: "active", draftVersionId: "ver-old", publishedVersionId: "ver-old", builtIn: false, createdAt: oldTime, updatedAt: oldTime }],
    templateVersions: [{ id: "ver-old", templateId: "tpl-old", version: 1, state: "published", createdAt: oldTime, updatedAt: oldTime }],
    templateNodes: [], contentLibraryItems: [], eventContentNodes: [],
    importantEvents: [{ id: "important-old", title: "备份纪念日", description: "", kind: "anniversary", priority: "P1", startDate: "2026-05-01", builtIn: false, createdAt: oldTime, updatedAt: oldTime }],
    timelineViews: [], activityIntervals: [], blobs: [],
    settings: [
      { key: "theme", value: "dark" },
      { key: "timelineCameraV3", value: { panX: 99, panY: 99, zoom: 2 } },
      { key: "studio.v1.col-old", value: oldProjects },
      { key: "studio.v1.col-missing", value: [{ id: "board-orphan", name: "无栏目作品", mode: "自由画布", style: oldStyle, cards: [] }] },
      { key: "axis.art.v1.col-old", value: { chosen: "scheme-old", list: [{ id: "scheme-old", name: "备份艺术方案", art }] } },
      { key: "people:col-old", value: [oldPerson] },
      { key: "profile:col-old", value: oldProfile },
      { key: "life.market.v1", value: incomingMarket },
      { key: "lifeBirthday", value: "2000-01-02" },
    ],
  },
};

function loader(database) {
  const deps = { db: database.db, createId };
  const portable = load("lib/portableWorkspace", { "../db": deps, "./exploreRecords": load("lib/exploreRecords"), "./studio": load("lib/studio", { yaml: require("yaml") }), "../sync/payload": load("sync/payload") });
  return load("backup", { "./lib/memory/archive": load("lib/memory/archive", { "../../db": deps, "./schema": schema }), "./db": deps, "./lib/mergeSettings": load("lib/mergeSettings"), "./lib/portableWorkspace": portable });
}

function value(tables, key) {
  return tables.settings.rows.get(key)?.value;
}

async function testMerge(extraSettings = []) {
  const database = createDatabase(extraSettings);
  const { tables, db } = database;
  const { restoreBackup } = loader(database);
  await restoreBackup(backup, "merge");
  const collections = [...tables.collections.rows.values()];
  const newCollection = collections.find(item => item.id !== "col-current");
  assert.ok(newCollection, "merge 应追加新栏目");
  assert.notEqual(newCollection.id, "col-old");
  assert.notEqual(newCollection.workspaceId, "ws-old");
  const collectionId = newCollection.id;
  const restoredEvents = [...tables.events.rows.values()].filter(item => item.collectionId === collectionId);
  assert.equal(restoredEvents.length, 1);
  const event = restoredEvents[0];
  assert.deepEqual([event.archivePolicy,event.occurrenceStatus,event.agendaPreference],["hidden","notOccurred","exclude"]);
  const asset = [...tables.assets.rows.values()].find(item => item.name === "合成图.png");
  const important = [...tables.importantEvents.rows.values()][0];
  const category = [...tables.eventCategories.rows.values()].find(item => item.name === "备份分类");
  const template = [...tables.eventTemplates.rows.values()].find(item => item.name.startsWith("备份模板"));
  const version = [...tables.templateVersions.rows.values()][0];
  assert.ok(asset && important && category && template && version);
  assert.notEqual(event.id, "event-old");
  assert.notEqual(asset.id, "asset-old");
  assert.equal(event.categoryId, category.id);
  assert.equal(event.templateVersionId, version.id);
  assert.equal(event.coverAssetId, asset.id);
  const people = value(tables, "people:" + collectionId);
  assert.ok(Array.isArray(people), "merge 必须把人物设置复制到新栏目键");
  assert.equal(people.length, 1);
  assert.notEqual(people[0].id, "person-old");
  assert.equal(people[0].name, oldPerson.name);
  assert.equal(event.personId, people[0].id);
  assert.equal(event.studioId, "board-old");
  const projects = value(tables, "studio.v1." + collectionId);
  assert.ok(Array.isArray(projects), "merge 必须把主题作品复制到新栏目键");
  assert.equal(projects.length, 2);
  const board = projects.find(item => item.id === "board-old");
  assert.ok(board, "复制的作品内 ID 保留");
  const card = id => board.cards.find(item => item.id === id);
  assert.equal(card("card-event").source.id, event.id);
  assert.equal(card("card-person").source.id, people[0].id);
  assert.equal(card("card-asset").source.id, asset.id);
  assert.deepEqual(card("card-board").source, { type: "board", id: "board-other" });
  assert.equal(card("card-board").destination, "board-other");
  assert.deepEqual(card("card-files").fileIds, [asset.id]);
  assert.equal(card("card-ghost").source, undefined);
  assert.ok(board.cards.every(item => !Object.hasOwn(item, "materialIds")), "旧备份不新增素材引用字段");
  assert.deepEqual(projects.find(item => item.id === "board-other").cards, []);
  assert.deepEqual(value(tables, "profile:" + collectionId), oldProfile);

  const library = value(tables, "axis.art.v1." + collectionId);
  assert.ok(library, "merge 必须复制时间轴艺术方案");
  assert.equal(library.chosen, "scheme-old");
  const restoredArt = library.list[0].art;
  assert.equal(restoredArt.photo, asset.id);
  assert.equal(restoredArt.node.asset, asset.id);
  assert.equal(restoredArt.overrides[event.id].fill, "#abcdef");
  assert.equal(restoredArt.overrides[event.id].asset, asset.id);
  assert.equal(restoredArt.overrides[important.id].radius, 22);
  assert.equal(Object.hasOwn(restoredArt.overrides, "ghost-event"), false);

  const shelf = value(tables, "life.market.v1");
  assert.deepEqual(shelf.stars.map(pack => pack.name), ["现有收藏包", "备份收藏包"]);
  assert.equal(shelf.packs.length, 2);
  assert.deepEqual(shelf.packs[0], existingInstall);
  const install = shelf.packs.find(item => item.id !== "install-current");
  assert.ok(install);
  assert.notEqual(install.id, "install-old");
  assert.equal(install.pack.name, "备份安装包");
  assert.deepEqual(install.cats, [category.id]);
  assert.deepEqual(install.templates, [template.id]);
  assert.equal(install.icons.length, 1);
  assert.equal(install.icons[0].categoryId, category.id);
  assert.notEqual(install.icons[0].id, "icon-old");
  assert.equal(install.stamp, category.updatedAt);
  assert.equal(install.stamp, template.updatedAt);

  assert.deepEqual(value(tables, "studio.v1.col-current"), currentProjects);
  assert.deepEqual(value(tables, "people:col-current"), currentPeople);
  assert.deepEqual(value(tables, "profile:col-current"), currentProfile);
  assert.equal(value(tables, "theme"), "light");
  assert.deepEqual(value(tables, "timelineCameraV3"), { panX: 11, panY: 22, zoom: 0.5 });
  for (const key of ["studio.v1.col-old", "axis.art.v1.col-old", "people:col-old", "profile:col-old", "studio.v1.col-missing", "axis.art.v1.col-missing", "people:col-missing", "profile:col-missing"]) {
    assert.equal(tables.settings.rows.has(key), false, key + " 不应保持旧栏目键");
  }
  assert.equal(value(tables, "activeCollectionId"), collectionId);
  assert.equal(value(tables, "lifeBirthday"), "2000-01-02");
}

async function testMaterialReferences() {
  // Keep the shared legacy fixture unchanged. Local and imported IDs and display names deliberately collide.
  const incoming = structuredClone(backup);
  const option = (id, description) => ({
    id, name: "白衬衫", description, kind: "option", parentId: null, fields: [], values: {},
    archived: false, sortOrder: 0, builtIn: false, createdAt: oldTime, updatedAt: oldTime,
  });
  incoming.payload.contentLibraryItems = [option("item-a", "棉"), option("item-b", "麻")];
  const projects = incoming.payload.settings.find(row => row.key === "studio.v1.col-old").value;
  const original = ["item-b", "local-only", "item-a", "unresolved", "item-b"];
  projects[0].cards.find(c => c.id === "card-files").materialIds = [...original];
  projects[0].cards.find(c => c.id === "card-event").materialIds = ["item-a"];
  projects[0].cards.find(c => c.id === "card-ghost").materialIds = ["local-only"];
  projects[1].cards.push({ ...projects[0].cards[0], id: "card-extra", materialIds: ["item-b"] });
  const snapshot = structuredClone(incoming);
  const { tables, db } = createDatabase([]);
  const local = [option("item-a", "本机一"), option("local-only", "本机二")];
  await db.contentLibraryItems.bulkPut(local);
  const { restoreBackup } = loader({ tables, db });
  await restoreBackup(incoming, "merge");

  for (const item of local) assert.deepEqual(await db.contentLibraryItems.get(item.id), item);
  const options = await db.contentLibraryItems.toArray();
  assert.equal(options.length, 4);
  const cotton = options.find(item => item.description === "棉").id;
  const linen = options.find(item => item.description === "麻").id;
  assert.equal(new Set(["item-a", "item-b", "local-only", cotton, linen]).size, 5);
  const restored = value(tables, "studio.v1." + value(tables, "activeCollectionId"));
  const card = id => restored.flatMap(board => board.cards).find(c => c.id === id);
  assert.deepEqual(card("card-files").materialIds, [linen, cotton, linen], "保留正确的引用顺序，不按名称或本地同号项匹配");
  assert.deepEqual(card("card-files").fileIds, [(await db.assets.toArray())[0].id]);
  assert.deepEqual(card("card-event").materialIds, [cotton]);
  assert.deepEqual(card("card-extra").materialIds, [linen]);
  assert.deepEqual(card("card-ghost").materialIds, [], "外部缺失编号不能落到本机同号项");
  assert.equal(Object.hasOwn(card("card-board"), "materialIds"), false);
  assert.deepEqual(incoming, snapshot, "合并不能原地改动备份，原始引用仍应可用于替换");

  await restoreBackup(incoming, "replace");
  assert.deepEqual(await db.contentLibraryItems.toArray(), snapshot.payload.contentLibraryItems);
  assert.deepEqual(value(tables, "studio.v1.col-old"), projects, "替换保留全部原始编号与卡片");
}

async function testRelationshipNetwork() {
  const prefix = "relationship-network.v1.";
  const existing = { graph: { rings: [{ id: "r", members: ["person-old"] }] }, history: [] };
  const database = createDatabase([{ key: prefix + "col-current", value: existing }]);
  const { restoreBackup } = loader(database);
  const incoming = structuredClone(backup);
  const settings = incoming.payload.settings;
  const a = "person-old", b = "person-friend", lost = "person-lost";
  settings.find(s => s.key === "people:col-old").value.push({ ...oldPerson, id: b, name: "同伴" });
  const rings = (core, other) => [
    { id: "r0", name: "核心", color: "#123abc", members: core },
    { id: "r1", name: "朋友", members: other }
  ];
  const move = { personId: b, from: "r1", to: "r0", date: "2026-01-02", note: "同行" };
  const graph = {
    center: b, rings: rings([a,b], []), groups: [{ id: "team", name: "小组", members: [b,a] }],
    affinity: { [a]: 70, [b]: 85 },
    edges: [{ id: "link", from: a, to: b, label: "同行", color: "#112233", dash: true, arrow: false }],
    snapshots: [{ move, previousCenter: a, center: b, before: rings([a], [b]), after: rings([a,b], []) }]
  };
  const network = { graph, history: [{ ...move, destination: "核心" }, { ...move, personId: lost, destination: "核心" }] };
  settings.push({ key: prefix + "col-old", value: network }, { key: prefix + "col-missing", value: network });
  const snapshot = structuredClone(incoming);
  await restoreBackup(incoming, "merge");
  const get = key => value(database.tables, key);
  const collection = (await database.db.collections.toArray()).find(c => c.id !== "col-current");
  const people = get("people:" + collection.id);
  const [x, y] = people.map(p => p.id);
  assert.notEqual(x, a);
  assert.notEqual(y, b);
  assert.notEqual(x, y);
  const result = get(prefix + collection.id);
  assert.ok(result, "关系网络必须跟随备份栏目追加");
  assert.deepEqual(result.graph, {
    ...graph, center: y, rings: rings([x,y], []), groups: [{ ...graph.groups[0], members: [y,x] }],
    affinity: { [x]: 70, [y]: 85 },
    edges: [{ ...graph.edges[0], from: x, to: y }],
    snapshots: [{ move: { ...move, personId: y }, previousCenter: x, center: y, before: rings([x], [y]), after: rings([x,y], []) }]
  });
  assert.deepEqual(result.history[0], { ...network.history[0], personId: y });
  assert.ok(![x, y, lost].includes(result.history[1].personId), "已失效的人物须保持失效");
  assert.deepEqual(load("features/relationshipNetwork/layout").referenceIssues(people, result.graph), {warnings:[], errors:[]});
  assert.deepEqual(get(prefix + "col-current"), existing);
  assert.equal(get(prefix + "col-old"), undefined);
  assert.equal(get(prefix + "col-missing"), undefined);
  assert.deepEqual(incoming, snapshot);
  await restoreBackup(incoming, "replace");
  assert.deepEqual(get(prefix + "col-old"), network);
  assert.equal(get(prefix + collection.id), undefined);
}

async function testExistingBirthday() {
  const database = createDatabase([{ key: "lifeBirthday", value: "1990-03-04" }]);
  const { tables } = database;
  const { restoreBackup } = loader(database);
  await restoreBackup(backup, "merge");
  assert.equal(value(tables, "lifeBirthday"), "1990-03-04");
}

async function testReplace() {
  const database = createDatabase([{ key: "lifeBirthday", value: "1990-03-04" }]);
  const { tables } = database;
  const { restoreBackup } = loader(database);
  await restoreBackup(backup, "replace");
  assert.equal(tables.settings.rows.has("studio.v1.col-current"), false);
  assert.equal(tables.settings.rows.has("people:col-current"), false);
  assert.equal(tables.events.rows.has("event-old"), true);
  const e=tables.events.rows.get("event-old");
  assert.deepEqual([e.archivePolicy,e.occurrenceStatus,e.agendaPreference],["hidden","notOccurred","exclude"]);
  const legacy=structuredClone(backup);
  for(const key of ["archivePolicy","occurrenceStatus","agendaPreference"]) delete legacy.payload.events[0][key];
  await restoreBackup(legacy,"replace");
  for(const key of ["archivePolicy","occurrenceStatus","agendaPreference"]) assert.equal(Object.hasOwn(tables.events.rows.get("event-old"),key),false);
  assert.ok(Array.isArray(value(tables, "studio.v1.col-old")));
  assert.equal(value(tables, "theme"), "dark");
  assert.equal(value(tables, "lifeBirthday"), "2000-01-02");
}

async function testWorkspaceOnlyEvent() {
  const database=createDatabase([]);
  const input=structuredClone(backup);
  const {events,workspaces}=input.payload;
  workspaces.push({...workspaces[0],id:"second",name:"第二个空间"});
  events.push({...events[0],id:"legacy-event",title:"无栏目",workspaceId:"second",collectionId:undefined});
  await loader(database).restoreBackup(input,"merge");
  const row=[...database.tables.events.rows.values()].find(e=>e.title==="无栏目");
  assert.notEqual(row.workspaceId,"second");
  assert.match(database.tables.workspaces.rows.get(row.workspaceId).name,/第二个空间/);
  assert.equal(row.collectionId,undefined,"cannot default to another workspace's first column");
}

if (require.main === module) {
  (async () => {
    // The browser's original visible legacy fixture stays unchanged when imported.
    Object.assign(backup.payload.events[0],{archivePolicy:"hidden",occurrenceStatus:"notOccurred",agendaPreference:"exclude"});
    await testMerge();
    await testWorkspaceOnlyEvent();
    await testExistingBirthday();
    await testReplace();
    await testMaterialReferences();
    await testRelationshipNetwork();
    console.log("Backup merge settings, reference remapping and replace regression passed");
  })().catch(error => { console.error(error); process.exitCode = 1; });
}

module.exports = { backup };
