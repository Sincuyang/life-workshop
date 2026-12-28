const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
// Node 20: node --experimental-websocket scripts/restore-browser-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { backup } = require("./restore-regression.cjs");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-k02-restore-"));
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
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/backup" });
    await until(() => js(`!!document.querySelector('[data-export-backup]')`));
    const fixture = JSON.stringify(backup);
    const result = await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const {restoreBackup}=await import('/src/backup.ts');
      const {useAppStore}=await import('/src/store.ts');
      const before={collections:await db.collections.count(),workspaces:await db.workspaces.count(),events:await db.events.count()};
      await restoreBackup(${fixture},'merge');
      await useAppStore.getState().initialize();
      const state=useAppStore.getState();
      const collection=state.collections.find(item=>item.name==='备份栏目');
      if(!collection)throw Error('restored collection missing');
      if(state.activeCollectionId!==collection.id)throw Error('restored collection not active: '+state.activeCollectionId+' vs '+collection.id);
      const studio=(await db.settings.get('studio.v1.'+collection.id))?.value;
      const art=(await db.settings.get('axis.art.v1.'+collection.id))?.value;
      const event=(await db.events.where('collectionId').equals(collection.id).toArray())[0];
      const shelf=(await db.settings.get('life.market.v1'))?.value;
      return {before,collectionId:collection.id,collectionCount:state.collections.length,eventCount:state.events.length,eventId:event?.id,eventStudioId:event?.studioId,eventPersonId:event?.personId,projects:studio?.length,firstCardSource:studio?.[0]?.cards?.[0]?.source,artPhoto:art?.list?.[0]?.art?.photo,overrideKeys:Object.keys(art?.list?.[0]?.art?.overrides||{}),marketPacks:shelf?.packs?.length,marketStars:shelf?.stars?.length};
    })()`);
    console.log("RESTORE_RESULT", JSON.stringify(result));
    assert.equal(result.collectionCount, result.before.collections + 1);
    assert.equal(result.eventCount, result.before.events + 1);
    assert.equal(result.projects, 2);
    assert.equal(result.eventStudioId, "board-old");
    assert.equal(result.firstCardSource.id, result.eventId);
    assert.equal(result.firstCardSource.type, "event");
    assert.notEqual(result.eventPersonId, "person-old");
    assert.ok(result.artPhoto && result.artPhoto !== "asset-old");
    assert.ok(result.overrideKeys.includes(result.eventId));
    assert.equal(result.overrideKeys.includes("ghost-event"), false);
    assert.equal(result.marketPacks, 1);
    await send("Page.navigate", { url: appOrigin + "/studio?board=board-old" });
    await until(() => js(`!!document.querySelector('[data-scene]') && document.querySelectorAll('[data-leaf]').length===6`));
    const rendered = await js(`({leaves:document.querySelectorAll('[data-leaf]').length,names:[...document.querySelectorAll('[data-leaf]')].map(e=>e.getAttribute('aria-label')),status:document.querySelector('[role="status"]')?.innerText||''})`);
    console.log("RENDER_RESULT", JSON.stringify(rendered));
    assert.equal(rendered.leaves, 6);
    assert.ok(rendered.names.includes("备份事件"));
    assert.deepEqual(errors, []);
    // Repeat the same six-card render with a protected live reference. The source must still exist.
    const protectedEvent=await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const id=${JSON.stringify(result.eventId)};
      await db.events.update(id,{archivePolicy:"hidden",agendaPreference:"exclude",occurrenceStatus:"occurred"});
      return (await db.events.get(id)).title;
    })()`);
    assert.equal(protectedEvent,"备份事件");
    await send("Page.reload",{ignoreCache:true});
    await until(()=>js(`document.querySelectorAll('[data-leaf]').length===6 &&
      !!document.querySelector('[data-leaf][aria-label="此记录不可见"]')`));
    assert.equal(await js(`[...document.querySelectorAll('[data-leaf]')].some(e=>e.getAttribute('aria-label')==='备份事件')`),false);
    assert.deepEqual(errors,[]);
    console.log("REAL_BROWSER_RESTORE_CHECK_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-k02-restore-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
