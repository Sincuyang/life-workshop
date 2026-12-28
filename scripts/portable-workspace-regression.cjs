// Uses only in-memory records and a Worker double. Never read credentials or call a real service.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { createHash } = require("node:crypto");
const hash = value => createHash("sha256").update(value).digest("hex");
function load(name, imports = {}) {
  const out = {};
  const source = fs.readFileSync("src/" + name + ".ts", "utf8");
  const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  new Function("exports", "require", code)(out, id => {
    if (!Object.hasOwn(imports, id)) throw Error("Missing mock " + id);
    return imports[id];
  });
  return out;
}
const explore = load("lib/exploreRecords"), studio = load("lib/studio", { yaml: require("yaml") });
const payload = load("sync/payload");
const storage = new Map();
let failWrite, serial = 0;
global.localStorage = {
  get length() { return storage.size; },
  key: i => [...storage.keys()][i],
  getItem: k => storage.get(k) ?? null,
  setItem(k, value) { if (k === failWrite) throw Error("QuotaExceededError"); storage.set(k, value); },
  removeItem: k => storage.delete(k),
};
const tables = "workspaces collections events assets assetRefs presentations contentRelations eventCategories contentBlocks eventTemplates templateVersions templateNodes contentLibraryItems eventContentNodes importantEvents timelineViews activityIntervals blobs settings exploreThemes exploreMemberships albums albumAssets timelines timelineAlbums timelineEvents tags tagRelations".split(" ");
const db = { table: name => db[name] };
for (const name of tables) {
  db[name] = {
    rows: new Map(),
    async toArray() { return structuredClone([...this.rows.values()]); },
    async count() { return this.rows.size; },
    async bulkAdd(rows) { for (const row of rows) { assert.ok(!this.rows.has(row.id)); await this.put(row); } },
    async get(id) { return structuredClone(this.rows.get(id)); },
    async put(row) { this.rows.set(name === "settings" ? row.key : row.id, structuredClone(row)); },
    async bulkPut(rows) { for (const row of rows) await this.put(row); },
    async delete(id) { this.rows.delete(id); },
    async clear() { this.rows.clear(); },
  };
}
function snapshot() { return structuredClone({ storage, tables: tables.map(t => db[t].rows) }); }
function switchTo(s) {
  storage.clear();
  for (const [k, v] of s.storage) storage.set(k,v);
  tables.forEach((name, i) => { db[name].rows = structuredClone(s.tables[i]); });
}
const blank = snapshot();
let failCommit = false;
db.transaction = async (scope, included, fn) => {
  const old = snapshot().tables;
  try {
    const value = await fn();
    if (scope === "rw" && failCommit) throw Error("commit failed");
    return value;
  } catch (error) { tables.forEach((key, i) => { db[key].rows = old[i]; }); throw error; }
};
const deps = { db, createId: prefix => prefix + "_" + (++serial) };
const portable = load("lib/portableWorkspace", {
  "../db": deps, "./exploreRecords": explore, "./studio": studio, "../sync/payload": payload,
});
const schema = load("lib/memory/schema");
const archive = load("lib/memory/archive", { "../../db": deps, "./schema": schema });
const backup = load("backup", {
  "./lib/memory/archive": archive,
  "./db": deps, "./lib/portableWorkspace": portable, "./lib/mergeSettings": load("lib/mergeSettings"),
});
const sync = load("sync/cloudflare", {
  "../lib/eventPolicy": load("lib/eventPolicy"),
  dexie: { Dexie: { waitFor: promise => promise } },
  "../lib/memory/schema": schema,
  "../db": deps, "../lib/portableWorkspace": portable, "../store": { useAppStore: { getState: () => ({ initialize: async () => {} }) } },
  "./schedule": { deferAutoSync() {}, pauseOnLimit: load("sync/schedule").pauseOnLimit }, "./payload": payload,
});
const recipeKey = "lifeWorkshop.creativeRecipes.v1.c:recipe:user:abc";
const arrangementKey = 'lifeWorkshop.arrangement.v1.["w","c"]';
const board = { name: "计划", style: studio.skin(2), mode: "成长路线",
  cards: [{ id: "n", x: 10, y: 10, title: "原卡片", size: 1, note: "", date: "", icon: "", materialIds: ["m"] }] };
const recipe = { version: 1, id: "recipe:user:abc", board };
const book = { version: 1, active: "p", projects: [{ id: "p", name: "周记", mode: "long", look: "scheme:preset_user123",
  from: "2026-01-01", to: "2026-02-01", period: "月", vertical: false, side: 1, snap: true, lines: "solid",
  members: [{ id: "evt", positions: {} }, { id: "note", positions: {}, note: { title: "", description: "", date: "2026-01-01", materialIds: ["m"] } }] }] };
const remote = [], cloudBlobs = new Map();
let onPull;
global.fetch = async (url, {method, body}) => {
  const request = new URL(url);
  assert.equal(request.origin, "https://mock.invalid");
  if (request.pathname === "/v2/status") {
    assert.equal(method ?? "GET","GET");
    return Response.json({ok:true,cursor:remote.length,records:remote.length,blobs:cloudBlobs.size,protocolVersion:2, capabilities:{eventPolicy:1,legacyBlocked:true}, serverTime:new Date().toISOString()});
  }
  if (request.pathname.startsWith("/v2/blob/")) {
    if (method === "PUT") {
      const sha256 = hash(Buffer.from(await body.arrayBuffer()));
      assert.equal(request.pathname, "/v2/blob/" + sha256);
      cloudBlobs.set(request.pathname, body);
      return Response.json({ ok:true, sha256, size:body.size });
    }
    assert.ok(cloudBlobs.has(request.pathname));
    return new Response(cloudBlobs.get(request.pathname));
  }
  assert.equal(request.pathname, "/v2/changes");
  if (method !== "POST") {
    onPull?.(); onPull = undefined;
    return Response.json({ changes: remote.slice(+request.searchParams.get("since")), cursor: remote.length, hasMore: false });
  }
  const {changes} = JSON.parse(body);
  const previous = remote.length;
  for (const c of changes) {
    assert.ok(!c.collection.startsWith("explore"));
    const old = remote.findLast(r => r.collection === c.collection && r.id === c.id);
    const contentHash = c.deleted ? "deleted" : hash(c.payload);
    if (old?.contentHash === contentHash) continue;
    assert.equal(c.baseHash, old?.contentHash ?? null, "Worker CAS mismatch for " + c.id);
    remote.push({...c, contentHash, seq: remote.length + 1});
  }
  return Response.json({accepted: remote.length - previous, cursor: remote.length});
};
const configure = (enable = true) => sync.saveCloudflareSyncConfig("https://mock.invalid", "mock-token", enable);
async function seed() {
  await db.workspaces.put({ id:"w", name:"test" });
  await db.collections.put({ id:"c", workspaceId:"w" });
  await db.events.put({ id:"evt", workspaceId:"w", collectionId:"c" });
  await db.presentations.put({id:"preset_user123",display:{
    background:{type:"image",imageAssetId:"file"},art:{photo:"file",node:{asset:"file"},overrides:{evt:{asset:"file"}}},
    content:{eventIds:["evt"],categoryIds:[]},
  }});
  await db.assets.put({id:"file",kind:"image",size:3,type:"image/png"});
  await db.blobs.put({id:"file",blob:new Blob(["abc"],{type:"image/png"})});
  await db.eventContentNodes.put({id:"field",eventId:"evt",fields:[],config:{},values:{},selections:[]});
  await db.assetRefs.put({id:"fileRef",assetId:"file",eventId:"",targetType:"libraryItem",targetId:"m"});
  await db.assetRefs.put({id:"nodeRef",assetId:"file",eventId:"evt",targetType:"contentNode",targetId:"field"});
  await db.assetRefs.put({id:"bad",assetId:"file",eventId:"evt",targetType:"contentNode",targetId:"missingNode"});
  await db.assetRefs.put({id:"direct",assetId:"file",eventId:"evt",targetType:"event",targetId:"evt"});
  await db.contentLibraryItems.put({id:"m", name:"道具", kind:"option", fields:[],values:{}});
  await db.settings.put({key:"studio.v1.c",value:[{id:"work",...board}]});
  const cover = { targetType:"work", targetId:"work", targetCollectionId:"c", accessScope:"workspace", sourceWorkspaceId:"w" };
  await db.exploreThemes.put({id:"theme", schemaVersion:1, workspaceId:"w", name:"记忆", description:"", updatedAt:"now", createdAt:"now", sortKey:"1",cover});
  const event = {targetType:"event",targetId:"evt",accessScope:"workspace",sourceWorkspaceId:"w"};
  const relationKey = explore.exploreRelationKey("theme", event);
  await db.exploreMemberships.put({id:await explore.exploreMembershipId(relationKey),schemaVersion:1,workspaceId:"w",themeId:"theme",
    ...event,relationKey,updatedAt:"now",addedAt:"now",sortKey:"1",origin:"picker"});
  await db.exploreThemes.put({ id:"purged", schemaVersion:1, workspaceId:"w", purgedAt:"now", updatedAt:"now" });
  await db.exploreMemberships.put({ id:"redacted", schemaVersion:1, workspaceId:"w", themeId:"purged", purgedAt:"now", updatedAt:"now" });
  storage.set(recipeKey,JSON.stringify(recipe));
  storage.set(arrangementKey,JSON.stringify(book));
  storage.set("private-unrelated", "keep");
  configure();
}
async function testBackup() {
  await seed();
  const {text} = await backup.createBackup();
  assert.ok(!text.includes("mock-token") && !text.includes("private-unrelated"));
  const input = await backup.inspectBackupText(text);
  for (const name of ["themes","memberships","recipes","arrangements"]) assert.equal(input.stats[name],1);
  assert.equal(input.formatVersion,7);
  const old = structuredClone(input);
  old.formatVersion = 6;
  delete old.payload.memory;
  for (const b of old.payload.blobs) delete b.sha256;
  old.checksum = hash(JSON.stringify(old.payload));
  assert.equal((await backup.inspectBackupText(JSON.stringify(old))).formatVersion,6);
  delete old.payload.portableWorkspace;
  old.checksum = hash(JSON.stringify(old.payload));
  await assert.rejects(backup.inspectBackupText(JSON.stringify(old)), /v6/);
  for (let formatVersion=1; formatVersion<=5; formatVersion++)
    assert.equal((await backup.inspectBackupText(JSON.stringify({...old,formatVersion}))).formatVersion,formatVersion);
  old.formatVersion = 5;
  const legacy = await backup.inspectBackupText(JSON.stringify(old));
  for (const invalid of [{period:"?"},{lines:"?"},{side:2},{snap:0},{vertical:42},{spacing:9},{from:"0010-01-01"},
      ...[{minute:1440},{duration:-1},{positions:{freeH0:{width:801}}},{positions:{freeH0:{offset:1.1}}}].map(change=>({members:[{id:"evt",positions:{},...change}]}))]) {
    const bad = structuredClone(input);
    Object.assign(bad.payload.portableWorkspace.find(row=>row.key.endsWith(arrangementKey)).value.projects[0],invalid);
    bad.checksum = hash(JSON.stringify(bad.payload));
    await assert.rejects(backup.inspectBackupText(JSON.stringify(bad)),/编排/);
  }
  const olderSettings = structuredClone(old);
  olderSettings.payload.settings.push(input.payload.portableWorkspace.find(row=>row.key.endsWith(recipeKey)));
  olderSettings.checksum = hash(JSON.stringify(olderSettings.payload));
  const upgraded = await backup.inspectBackupText(JSON.stringify(olderSettings));
  assert.equal(upgraded.stats.recipes,1);
  assert.ok(!upgraded.payload.settings.some(row=>row.key.startsWith(portable.transferPrefix)));
  const leaked = structuredClone(input);
  leaked.payload.portableWorkspace.find(row=>row.key.endsWith("theme.purged")).value.cover = {targetType:"asset",targetId:"file"};
  leaked.checksum=hash(JSON.stringify(leaked.payload));
  await assert.rejects(backup.inspectBackupText(JSON.stringify(leaked)), /清除标记/);
  const saved = snapshot();
  await assert.rejects(backup.restoreBackup(legacy, "replace"), /旧版/);
  assert.deepEqual(snapshot(), saved);
  const broken = structuredClone(input);
  broken.payload.portableWorkspace[0].key = portable.transferPrefix + "lifeWorkshop.cloudflareSync.config.v1";
  broken.checksum = hash(JSON.stringify(broken.payload));
  await assert.rejects(backup.inspectBackupText(JSON.stringify(broken)), /本机键/);
  await backup.restoreBackup(input, "merge");
  const copy = (await db.exploreThemes.toArray()).find(r => r.name && r.id !== "theme");
  assert.notEqual(copy.workspaceId, "w");
  assert.notEqual(copy.cover.targetCollectionId,"c");
  assert.equal(copy.cover.sourceWorkspaceId,copy.workspaceId);
  const member = (await db.exploreMemberships.toArray()).find(m => m.themeId === copy.id);
  assert.notEqual(member.targetId,"evt");
  assert.equal(member.id, await explore.exploreMembershipId(explore.exploreRelationKey(copy.id,member)));
  const newRecipe = JSON.parse([...storage].find(([key]) => key.includes("creativeRecipes") && key !== recipeKey)[1]);
  const newBook = JSON.parse([...storage].find(([key]) => key.includes("arrangement") && key !== arrangementKey)[1]);
  assert.equal(newBook.projects[0].members[0].id, member.targetId);
  assert.notEqual(newBook.projects[0].look,"scheme:preset_user123");
  const preset = await db.presentations.get(newBook.projects[0].look.slice(7));
  const newFile = (await db.assets.toArray()).find(row=>row.id!=="file");
  assert.equal(preset.display.background.imageAssetId,newFile.id);
  assert.equal(preset.display.art.node.asset,newFile.id);
  assert.equal(preset.display.art.overrides[member.targetId].asset,newFile.id);
  assert.deepEqual(preset.display.content.eventIds,[member.targetId]);
  assert.equal(input.payload.presentations[0].display.art.photo,"file");
  const option = newRecipe.board.cards[0].materialIds[0];
  assert.notEqual(option,"m");
  assert.equal(newBook.projects[0].members[1].note.materialIds[0],option);
  assert.ok(await db.contentLibraryItems.get(option));
  const refs=(await db.assetRefs.toArray()).filter(ref=>ref.assetId===newFile.id);
  assert.equal(refs.length,3);
  assert.ok(refs.some(ref=>ref.targetType==="event" && ref.eventId===member.targetId && ref.targetId===member.targetId));
  assert.ok(refs.some(ref=>ref.targetId===option && ref.eventId===""));
  const node=refs.find(ref=>ref.targetType==="contentNode");
  assert.notEqual(node.targetId,"field");
  assert.equal((await db.eventContentNodes.get(node.targetId)).eventId,member.targetId);
  assert.equal(node.eventId,member.targetId);
  assert.equal(storage.get(recipeKey), saved.storage.get(recipeKey));
  storage.set(recipeKey, JSON.stringify({...recipe,board:{...board,name:"另一份作品"}}));
  const modified = snapshot();
  failWrite = recipeKey;
  await assert.rejects(backup.restoreBackup(input,"replace"), /Quota/);
  assert.deepEqual(snapshot(),modified);
  failWrite = undefined;
  failCommit = true;
  await assert.rejects(backup.restoreBackup(input,"replace"),/commit failed/);
  assert.deepEqual(snapshot(),modified);
  failCommit = false;
  await backup.restoreBackup(input,"replace");
  assert.equal(storage.get("private-unrelated"),"keep");
  assert.equal(storage.get(recipeKey),saved.storage.get(recipeKey));
  assert.equal(portable.restorePaused(),true);
  await assert.rejects(sync.syncCloudflare(),/手动|确认/);
  assert.equal(remote.length,0);
  switchTo(blank);
  await backup.restoreBackup(legacy,"replace");
  assert.ok((await db.events.get("evt")));
  switchTo(saved);
}
async function testCloud() {
  // Existing connections have no grant. Neither manual nor scheduled run may
  // upload extensions, even when a previous baseline contains virtual keys.
  const cfg=JSON.parse(storage.get(sync.CLOUDFLARE_SYNC_CONFIG_KEY));
  delete cfg.portableScope;
  storage.set(sync.CLOUDFLARE_SYNC_CONFIG_KEY,JSON.stringify(cfg));
  storage.set(sync.CLOUDFLARE_SYNC_BASELINE_KEY,JSON.stringify({cursor:0,records:{["settings:"+portable.transferPrefix+recipeKey]:"old"}}));
  await sync.syncCloudflare();
  assert.equal(remote.filter(r=>r.id.startsWith(portable.transferPrefix)).length,0);
  configure();
  await sync.syncCloudflare();
  assert.equal(remote.filter(r=>r.id.startsWith(portable.transferPrefix)).length,6);
  assert.equal((await sync.syncCloudflare()).pushed,0);
  let a=snapshot();
  switchTo(blank);
  // Simulate an old device that persisted the cached row and acknowledged it
  // before the upgrade. Do not accidentally delete or re-upload the cache.
  const cache=remote.find(row=>row.id.endsWith(recipeKey));
  await db.settings.put(JSON.parse(cache.payload));
  configure(false);
  const synced=remote.length;
  await sync.syncCloudflare();
  assert.equal(remote.length,synced);
  assert.ok(!storage.has(recipeKey) && !storage.has(arrangementKey));
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,synced);
  assert.equal((await backup.createBackup()).backup.stats.recipes,1);
  const cachedState=snapshot();
  configure();
  storage.set(recipeKey,JSON.stringify({...recipe,board:{...board,name:"保留本机"}}));
  assert.equal((await sync.syncCloudflare()).status,"conflict");
  assert.equal(JSON.parse(storage.get(recipeKey)).board.name,"保留本机");
  assert.ok(await db.settings.get(cache.id));
  await sync.syncCloudflare("cloud");
  assert.equal(JSON.parse(storage.get(recipeKey)).board.name,recipe.board.name);
  assert.equal(await db.settings.get(cache.id),undefined);
  switchTo(cachedState);
  configure();
  onPull=()=>storage.set(sync.CLOUDFLARE_SYNC_CONFIG_KEY,JSON.stringify({...cfg,token:"replacement"}));
  await assert.rejects(sync.syncCloudflare(),/授权已更改/);
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,synced);
  assert.ok(!storage.has(recipeKey) && await db.settings.get(cache.id));
  switchTo(cachedState);
  configure();
  failWrite=recipeKey;
  await assert.rejects(sync.syncCloudflare(), /Quota/);
  assert.ok(await db.settings.get(cache.id));
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,synced);
  failWrite=undefined;
  await sync.syncCloudflare();
  assert.deepEqual(JSON.parse(storage.get(recipeKey)),recipe);
  assert.equal(await db.settings.get(cache.id),undefined);
  assert.equal(remote.length,synced);
  configure(false);
  storage.delete(recipeKey);
  await sync.syncCloudflare();
  assert.equal(remote.length,synced);
  sync.saveCloudflareSyncConfig("https://mock.invalid","changed");
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,0);
  assert.equal(sync.loadCloudflareSyncConfig().portableScope,undefined);
  configure();
  sync.saveCloudflareSyncConfig("https://another.invalid","mock-token");
  assert.equal(sync.loadCloudflareSyncConfig().portableScope,undefined);
  switchTo(blank);
  configure();
  failWrite=recipeKey;
  await assert.rejects(sync.syncCloudflare(), /Quota/);
  assert.equal(storage.has(arrangementKey),false);
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,0);
  assert.equal((await db.exploreThemes.toArray()).length,0);
  failWrite=undefined;
  await sync.syncCloudflare();
  assert.deepEqual(JSON.parse(storage.get(arrangementKey)),book);
  assert.deepEqual(JSON.parse(storage.get(recipeKey)),recipe);
  assert.equal((await db.exploreThemes.toArray()).length,2);
  assert.equal((await db.exploreMemberships.toArray()).length,2);
  assert.ok((await db.settings.toArray()).every(r => !r.key.startsWith(portable.transferPrefix)));
  assert.equal((await sync.syncCloudflare()).pushed,0);
  const b=snapshot();
  storage.delete(recipeKey);
  await sync.syncCloudflare();
  const deleted=snapshot();
  switchTo(a);
  const modified = JSON.stringify({...recipe,board:{...board,name:"本机已编辑"}});
  storage.set(recipeKey,modified);
  assert.equal((await sync.syncCloudflare()).status,"conflict");
  assert.equal(storage.get(recipeKey),modified);
  await sync.syncCloudflare("local");
  assert.equal(remote.at(-1).baseHash,"deleted");
  switchTo(deleted);
  onPull=()=>storage.set(recipeKey,JSON.stringify(recipe));
  const cursor=sync.loadCloudflareSyncBaseline().cursor;
  await assert.rejects(sync.syncCloudflare(),/其他页面|更改/);
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,cursor);
  assert.deepEqual(JSON.parse(storage.get(recipeKey)),recipe);
  storage.delete(recipeKey);
  await sync.syncCloudflare();
  assert.equal(JSON.parse(storage.get(recipeKey)).board.name,"本机已编辑");
  storage.delete(recipeKey);
  await sync.syncCloudflare();
  switchTo(b);
  storage.set(recipeKey,modified);
  assert.equal((await sync.syncCloudflare()).status,"conflict");
  await sync.syncCloudflare("cloud");
  assert.ok(!storage.has(recipeKey));
  assert.equal((await sync.syncCloudflare()).pushed,0);
  storage.set(recipeKey,JSON.stringify(recipe));
  await sync.syncCloudflare();
  assert.equal(remote.at(-1).baseHash,"deleted");
  const prev=remote.length;
  storage.set(recipeKey,"bad JSON");
  await assert.rejects(sync.syncCloudflare());
  assert.equal(remote.length, prev);
  storage.set(recipeKey,JSON.stringify({...recipe,board:{...board,name:"x".repeat(5000100)}}));
  await assert.rejects(sync.syncCloudflare(),/上限/);
  assert.equal(remote.length,prev);
}
module.exports = {db, schema, sync, storage, configure, remote, snapshot, switchTo, blank, backup, seed};
if (require.main === module) testBackup().then(testCloud).then(()=>console.log("PORTABLE_WORKSPACE_REGRESSION_PASSED")).catch(error=>{
  console.error(error);process.exitCode=1;
});
