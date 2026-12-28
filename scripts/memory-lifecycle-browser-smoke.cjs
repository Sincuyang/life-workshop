// Node 20: node --experimental-websocket scripts/memory-lifecycle-browser-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-material-life-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout " + fn);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file));
  const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const result = JSON.parse(data);
    if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 30000);
    pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || expression);
    return result.result.value;
  };
  try {
    await send("Runtime.enable");
    await send("Page.navigate",{url: appOrigin + "/library"});
    await until(()=>js("!!document.querySelector('[data-asset-upload]')"));
    const before = await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const {useAppStore}=await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
      const state=()=>useAppStore.getState();
      const canvas=document.createElement('canvas');canvas.width=3;canvas.height=2;
      canvas.getContext('2d').fillRect(0,0,1,2);
      const file=new File([await new Promise(resolve=>canvas.toBlob(resolve))],"M1-one.png",{type:"image/png"});
      const count=await db.events.count();
      await state().importAssets([file]);
      const a=state().assets.find(a=>a.name===file.name);
      const bytes=async id=>{const row=await db.blobs.get(id);return row?Array.from(new Uint8Array(await row.blob.arrayBuffer())):null};
      const original=await bytes(a.id);
      if(!original||count!==await db.events.count()||await db.assetRefs.where('assetId').equals(a.id).count())throw Error('import');
      const event=await state().createEvent({title:"M1-first",category:"未分类",description:"",date:"2026-01-02",tags:[],files:[]});
      await state().attachAsset(event.id,a.id);
      const used=await db.assetRefs.where('assetId').equals(a.id).count();
      await state().deleteEvent(event.id);
      return {id:a.id,original,used,exists:!!(await db.assets.get(a.id)),after:await bytes(a.id),refs:await db.assetRefs.where('assetId').equals(a.id).count()};
    })()`);
    console.log("Imported → linked → event deleted",before.id,before.original.length,before.used,before.exists,before.after?.length,before.refs);
    assert.equal(before.used,1);
    assert.equal(before.refs,0);
    assert.equal(before.exists,true);
    assert.deepEqual(before.after,before.original);
    const runInPage = (fn,...args) => js("(" + fn.toString() + ")(..." + JSON.stringify(args) + ")");
    const testEdges = await runInPage(async (id) => {
      const {db} = await import("/src/db.ts");
      const {useAppStore} = await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
      const {queryAssetUsage} = await import("/src/lib/memory/usage.ts");
      const state = useAppStore.getState;
      const read = () => queryAssetUsage(id);
      const blob = async () => Array.from(new Uint8Array(await (await db.blobs.get(id)).blob.arrayBuffer()));
      const start = await read();
      const url = state().assetUrls[id];
      if(!url?.startsWith("blob:"))throw Error("missing initial object URL");
      await state().refreshMarket();
      const revoked = url!==state().assetUrls[id] && !await fetch(url).then(()=>true,()=>false);
      const image = new Image();
      image.src = state().assetUrls[id];
      await image.decode();
      const afterCache = await blob();
      const event = await state().createEvent({title:"M1-节点",date:"2026-02-01",tags:[],files:[],category:"未分类",description:""});
      const node = await state().addEventNode(event.id,null,"assets","M1-附件");
      await state().attachAssetToContentNode(node.id,id);
      await Promise.all([state().attachAsset(event.id,id),state().attachAsset(event.id,id)]);
      const together = await read();
      const refCount = await db.assetRefs.where('assetId').equals(id).count();
      await state().removePhoto(event.id,id);
      const nodeOnly=await read();
      await state().setCover(event.id,id);
      const covered=await read();
      const direct = (await db.assetRefs.where("eventId").equals(event.id).toArray()).find(ref=>!ref.targetType);
      await db.assetRefs.update(direct.id,{targetId:event.id,targetType:"event"});
      await state().refreshMarket();
      const copy = await state().duplicateEvent(event.id);
      const cloneRefs=await db.assetRefs.where("eventId").equals(copy.id).toArray();
      if (cloneRefs.length!==2 || !cloneRefs.some(r=>r.targetType==="event"&&r.targetId===copy.id))
        throw Error("event and node copies must retain distinct owners");
      const realNode=(await db.assetRefs.where("targetId").equals(node.id).first());
      await db.assetRefs.update(realNode.id,{eventId:copy.id});
      await state().deleteEvent(copy.id);
      const keptNode=await db.assetRefs.get(realNode.id);
      if (!keptNode || (await read()).count!==2) throw Error("deleting a copy removed the original node attachment");
      await db.assetRefs.update(realNode.id,{eventId:event.id});
      await state().deleteEvent(event.id);
      const cleared=await read();
      const key = "studio.v1.m1-broken";
      await db.settings.put({key,value:"broken"});
      let rejected=false;
      try { rejected = !(await state().deleteAsset(id)); } catch { rejected=true; }
      await db.settings.delete(key);
      const stored = await blob();
      return {start,revoked,width:image.naturalWidth,afterCache,together,refCount,nodeOnly,covered,cleared,rejected,stored};
    },before.id);
    assert.equal(testEdges.start.count,0);
    assert(testEdges.revoked);
    assert.equal(testEdges.width,3);
    assert.deepEqual(testEdges.afterCache,before.original);
    assert.equal(testEdges.refCount,2);
    assert.equal(testEdges.together.count,2);
    assert.equal(testEdges.nodeOnly.count,1);
    assert.equal(testEdges.nodeOnly.sources[0].kind,"contentNode");
    assert.equal(testEdges.covered.count,2);
    assert.equal(testEdges.cleared.count,0);
    assert(testEdges.rejected);
    assert.deepEqual(testEdges.stored,before.original);
    // A second browsing context writes after this page has loaded a zero-reference snapshot.
    const race = await runInPage(async id => {
      const {db} = await import("/src/db.ts");
      const {useAppStore} = await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
      const current=useAppStore.getState;
      const other = document.createElement("iframe");
      other.src="/library";
      await new Promise((ok,fail)=>{other.onload=ok;other.onerror=fail;document.body.append(other)});
      try {
        const load=other.contentWindow.Function("return import(performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/store.ts')?.name || '/src/store.ts')");
        const state=(await load()).useAppStore.getState;
        for(let i=0;!state().ready&&i<100;i++)await new Promise(ok=>setTimeout(ok,50));
        if(!state().ready)throw Error('Second page not ready: '+state().error);
        const event=state().events[0];
        await state().attachAsset(event.id,id);
        const stale = !current().assetRefs.some(r=>r.assetId===id);
        const blocked=!(await current().deleteAsset(id));
        const src=state().assetUrls[id];
        const image = new Image();image.src=src;await image.decode();
        await state().removePhoto(event.id,id);
        return {stale,blocked,width:image.naturalWidth,kept:!!(await db.blobs.get(id))};
      } finally {other.remove()}
    },before.id);
    assert.deepEqual(race,{stale:true,blocked:true,width:3,kept:true});
    const backup = await runInPage(async id => {
      const {db} = await import("/src/db.ts");
      const {createBackup,inspectBackupText,restoreBackup} = await import("/src/backup.ts");
      const {text} = await createBackup();
      const snapshot=await inspectBackupText(text);
      const a=snapshot.payload.assets.find(r=>r.id===id);
      const bytes = async aid=>Array.from(new Uint8Array(await (await db.blobs.get(aid)).blob.arrayBuffer()));
      const refs=aid=>db.assetRefs.where("assetId").equals(aid).count();
      const included=snapshot.payload.blobs.some(b=>b.id===id)&&!snapshot.payload.assetRefs.some(r=>r.assetId===id);
      await restoreBackup(snapshot,"merge");
      const copy=(await db.assets.toArray()).find(r=>r.name===a.name&&r.id!==id);
      const merged=await bytes(copy.id), mergedRefs=await refs(copy.id);
      await restoreBackup(snapshot,"replace");
      return {included,merged,mergedRefs,copyId:copy.id,old:await bytes(id),oldRefs:await refs(id),copyGone:!(await db.assets.get(copy.id))};
    },before.id);
    assert(backup.included&&backup.copyGone);
    assert.notEqual(backup.copyId,before.id);
    assert.deepEqual(backup.merged,before.original);
    assert.deepEqual(backup.old,before.original);
    assert.equal(backup.oldRefs+backup.mergedRefs,0);
    await send("Page.navigate",{url:appOrigin+"/library?asset="+before.id});
    await until(()=>js("!!document.querySelector('[data-asset-detail] img') && document.querySelector('[data-delete-asset]')?.disabled===false"));
    const afterReload = await runInPage(async id=>{
      const {db}=await import("/src/db.ts");
      const img=document.querySelector("[data-asset-detail] img");
      await img.decode();
      return {id:(await db.assets.get(id)).id,width:img.naturalWidth,bytes:Array.from(new Uint8Array(await (await db.blobs.get(id)).blob.arrayBuffer()))};
    },before.id);
    assert.deepEqual(afterReload,{id:before.id,width:3,bytes:before.original});
    console.log("PASS unused, one, cache release, stale other tab, node vs direct, errors, merge/replace and full page restart");
    await exercise(js,assert);
    assert.deepEqual(errors,[]);
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-material-life-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});

async function exercise(js, assert) {
  const fixture = await js("(" + seedAndDelete.toString() + ")()");
  assert.deepEqual(fixture.guards, { bareCover: false, contentNode: false, source: false, attachment: false, otherBoard: false, shared: false });
  assert.deepEqual(fixture.collection, { deleted: true, gone: true, removed: 2, remainingRefs: 0, crossRefs: 2 });
  assert.deepEqual(fixture.workspace, { deleted: true, gone: true, removed: 2, remainingRefs: 0, crossRefs: 1 });
  assert.deepEqual(fixture.studio, { before: [1, 1, 1], after: [0, 0, 1], kept: true });
  assert.equal(fixture.preserved, fixture.photos.length);
  for (const photo of fixture.photos) {
    const image = await js("(" + readLibraryImage.toString() + ")(" + JSON.stringify(photo) + ")");
    assert.deepEqual(image, { name: photo.name, width: photo.width, height: 37, rgba: [18, 103, 73, 255] },
      "Actual Library detail image must still decode the original pixels for " + photo.name);
  }
  const explicit = await js("(" + deleteUnused.toString() + ")(" + JSON.stringify(fixture.cleanup) + ")");
  assert.deepEqual(explicit, { removed: true, assetGone: true, blobGone: true, urlGone: true, otherIntact: true });
  console.log("M1_RETENTION_ADDON_PASSED", JSON.stringify({ decoded: fixture.photos.length, collection: fixture.collection, workspace: fixture.workspace, studio: fixture.studio }));

  async function seedAndDelete() {
    const { db, createId } = await import("/src/db.ts");
    const { useAppStore } = await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
    const { findSettingsAssetUsage } = await import("/src/lib/assetUsage.ts");
    const state = useAppStore.getState;
    function check(ok, message) { if (!ok) throw Error("M1 fixture: " + message); }
    check(["localhost", "127.0.0.1", "[::1]"].includes(location.hostname), "requires local dev server");
    // Do not leave Studio mounted while switching test collections or replacing its settings.
    history.pushState({}, "", "/library");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    for (let i = 0; i < 100 && (!state().ready || !document.querySelector("[data-asset-upload]")); i++)
      await new Promise(resolve => setTimeout(resolve, 60));
    check(state().ready && document.querySelector("[data-asset-upload]"), "Library did not mount");
    const originalCollection = state().activeCollectionId;
    const tag = createId("m1");
    await state().createWorkspace("M1 留存 " + tag, "", "#116C5D");
    const keepCollection = state().activeCollectionId;
    const labels = ["column", "workspace", "shared", "cover", "node", "source", "attachment", "otherBoard"];
    const files = [];
    for (let i = 0; i < labels.length; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = 61 + i;
      canvas.height = 37;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#126749";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      check(png, "PNG generation failed");
      files.push(new File([png], tag + "-" + labels[i] + ".png", { type: "image/png" }));
    }
    await state().importAssets(files);
    const photos = files.map((file, i) => {
      const matches = state().assets.filter(item => item.name === file.name);
      check(matches.length === 1, "missing or duplicate original " + labels[i]);
      return { id: matches[0].id, name: file.name, width: 61 + i };
    });
    const id = Object.fromEntries(labels.map((label, i) => [label, photos[i].id]));
    const event = title => state().createEvent({ title, date: "2025-08-02", description: "", tags: [], files: [], category: "未分类" });
    const refs = async assetId => (await db.assetRefs.toArray()).filter(r => r.assetId === assetId);
    const keeper = await event("保留跨空间关联");
    await state().attachAsset(keeper.id, id.shared);
    const studioKey = "studio.v1." + keepCollection;
    const project = (name, source, fileIds = []) => ({
      id: createId("board"), name, mode: "自由画布", style: { name: "测试" },
      cards: [{ id: createId("card"), title: name, icon: "▧", note: "", date: "", size: 1, x: 10, y: 10,
        source: { type: "asset", id: source }, fileIds }]
    });
    const drop = project("删除这幅作品", id.source, [id.attachment]);
    const keep = project("保留这幅作品", id.otherBoard);
    await db.settings.put({ key: studioKey, value: [drop, keep] });
    async function studioRefs() {
      const settings = await db.settings.get(studioKey);
      const usage = findSettingsAssetUsage([settings]);
      return [id.source, id.attachment, id.otherBoard].map(assetId => usage.get(assetId)?.length ?? 0);
    }
    const before = await studioRefs();
    const guards = { source: await state().deleteAsset(id.source), attachment: await state().deleteAsset(id.attachment) };
    const projects = (await db.settings.get(studioKey)).value;
    await db.settings.put({ key: studioKey, value: projects.filter(p => p.id !== drop.id) });
    const after = await studioRefs();
    const remaining = (await db.settings.get(studioKey)).value;
    const studio = { before, after, kept: JSON.stringify(remaining) === JSON.stringify([keep]) };
    guards.otherBoard = await state().deleteAsset(id.otherBoard);

    const space = await state().createWorkspace("M1 删除 " + tag, "", "#21635A");
    const first = state().activeCollectionId;
    const firstEvent = await event("空间第一栏目");
    await state().attachAsset(firstEvent.id, id.workspace);
    await state().attachAsset(firstEvent.id, id.shared);
    const second = await state().createCollection(space.id, "空间第二栏目", "timeline");
    const secondEvent = await event("空间第二栏目");
    await state().attachAsset(secondEvent.id, id.workspace);
    const column = await state().createCollection(space.id, "整栏删除", "timeline");
    const a = await event("栏目内第一条");
    const b = await event("栏目内第二条");
    await state().attachAsset(a.id, id.column);
    await state().attachAsset(b.id, id.column);
    await state().attachAsset(a.id, id.shared);
    const node = await state().addEventNode(b.id, null, "assets", "仅内容节点引用");
    check(node, "node creation failed");
    await state().attachAssetToContentNode(node.id, id.node);
    const nodeRefs = await refs(id.node);
    check(nodeRefs.length === 1 && nodeRefs[0].targetType === "contentNode" && nodeRefs[0].targetId === node.id, "expected node-only ref");
    // Historical records may have a cover without an assetRefs row.
    await db.events.update(a.id, { coverAssetId: id.cover });
    await state().refreshMarket();
    check((await db.events.get(a.id)).coverAssetId === id.cover && !(await refs(id.cover)).length, "expected cover-only ref");
    check((await refs(id.column)).length === 2 && (await refs(id.workspace)).length === 2 && (await refs(id.shared)).length === 3, "unexpected seed reference counts");
    guards.bareCover = await state().deleteAsset(id.cover);
    guards.contentNode = await state().deleteAsset(id.node);
    async function deletion(deleted, gone, eventIds, assetIds) {
      const stale = r => eventIds.includes(r.eventId) || assetIds.includes(r.assetId);
      const events = await db.events.bulkGet(eventIds);
      const remainingRefs = (await db.assetRefs.toArray()).filter(stale).length;
      check(!state().assetRefs.some(stale) && !state().events.some(e => eventIds.includes(e.id) || assetIds.includes(e.coverAssetId)), "stale in-memory references");
      return { deleted, gone, removed: events.filter(e => !e).length, remainingRefs, crossRefs: (await refs(id.shared)).length };
    }
    const dropped = await state().deleteCollection(column.id);
    const collection = await deletion(dropped, !(await db.collections.get(column.id)) && !(await db.eventContentNodes.get(node.id)),
      [a.id, b.id], [id.column, id.cover, id.node]);
    check(await db.events.get(firstEvent.id) && await db.events.get(secondEvent.id), "column deletion touched sibling events");
    const removed = await state().deleteWorkspace(space.id);
    const workspace = await deletion(removed, !(await db.workspaces.get(space.id)) && !(await db.collections.get(first)) && !(await db.collections.get(second.id)),
      [firstEvent.id, secondEvent.id], [id.workspace]);
    check((await refs(id.shared))[0]?.eventId === keeper.id && await db.events.get(keeper.id), "cross-workspace reference lost");
    guards.shared = await state().deleteAsset(id.shared);
    await state().setActiveCollection(keepCollection);
    let preserved = 0;
    for (const [i, photo] of photos.entries()) {
      const asset = await db.assets.get(photo.id), row = await db.blobs.get(photo.id);
      check(asset?.name === photo.name && row?.blob?.size === files[i].size, "original missing after cascade " + photo.name);
      const bytes = new Uint8Array(await row.blob.arrayBuffer());
      const expected = new Uint8Array(await files[i].arrayBuffer());
      check(bytes.every((v, index) => v === expected[index]), "original bytes changed " + photo.name);
      preserved++;
    }
    return { guards, collection, workspace, studio, preserved, photos, cleanup: { originalCollection, unused: id.source, other: id.otherBoard } };
  }

  async function readLibraryImage(photo) {
    history.pushState({}, "", "/library?asset=" + encodeURIComponent(photo.id));
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    for (let i = 0; i < 100; i++) {
      const img = [...document.querySelectorAll("[data-asset-detail] img")].find(el => el.alt === photo.name);
      if (img?.src && img.getBoundingClientRect().width > 0) {
        await img.decode();
        const pixel = document.createElement("canvas").getContext("2d");
        pixel.drawImage(img, 0, 0);
        return { name: img.alt, width: img.naturalWidth, height: img.naturalHeight, rgba: Array.from(pixel.getImageData(1, 1, 1, 1).data) };
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error("Library detail did not render " + photo.name);
  }

  async function deleteUnused({ originalCollection, unused, other }) {
    const { db } = await import("/src/db.ts");
    const { useAppStore } = await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
    const state = useAppStore.getState;
    const removed = await state().deleteAsset(unused);
    const result = { removed, assetGone: !(await db.assets.get(unused)), blobGone: !(await db.blobs.get(unused)),
      urlGone: !state().assetUrls[unused], otherIntact: !!(await db.assets.get(other)) && !!(await db.blobs.get(other)) };
    await state().setActiveCollection(originalCollection);
    return result;
  }
}
