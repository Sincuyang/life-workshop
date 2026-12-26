// Node 20: node --experimental-websocket scripts/studio-links-smoke.cjs
// Requires the local dev server at 127.0.0.1:5173 and uses a temporary Edge profile.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-studio-links-"));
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
    await send("Page.navigate", { url: "http://127.0.0.1:5173/studio" });
    await until(() => js(`!!document.querySelector('.boards')`));
    const result = await js(`(async()=>{
      const {db,createId}=await import('/src/db.ts');
      const {useAppStore}=await import('/src/store.ts');
      await useAppStore.getState().initialize();
      const collectionId=useAppStore.getState().activeCollectionId;
      const boardId=createId('board');
      await db.settings.put({key:'studio.v1.'+collectionId,value:[{id:boardId,name:'链接测试画布',mode:'自由画布',style:{name:'测试'},cards:[]}]});
      const base={date:'2026-12-26',files:[],tags:[],category:'未分类',position:{x:100,y:100,width:320,height:200}};
      const summary=await useAppStore.getState().createEvent({...base,title:'摘要原卡',description:'打开主题画布',studioId:boardId});
      const copy=await useAppStore.getState().duplicateEvent(summary.id);
      const originalAfterCopy=await db.events.get(summary.id);
      const copyInDb=await db.events.get(copy.id);
      const other=await useAppStore.getState().createEvent({...base,title:'另一条独立事件',description:'可被关联'});
      let conflict='';
      try{await useAppStore.getState().linkStudioEvent(other.id,boardId)}catch(error){conflict=String(error?.message||error)}
      const otherStill=await db.events.get(other.id);
      const detached=await useAppStore.getState().linkStudioEvent(summary.id,boardId,true);
      const linked=await useAppStore.getState().linkStudioEvent(other.id,boardId);
      const finalSummary=await db.events.get(summary.id);
      const finalOther=await db.events.get(other.id);
      return {boardId,summaryId:summary.id,copyId:copy.id,otherId:other.id,originalAfterCopyStudioId:originalAfterCopy?.studioId,copyOwnStudioId:Object.hasOwn(copy,'studioId'),copyInDbHasStudioId:Object.hasOwn(copyInDb||{},'studioId'),conflict,otherStillStudioId:otherStill?.studioId,detachedStudioId:detached?.studioId,linkedStudioId:linked?.studioId,finalSummaryStudioId:finalSummary?.studioId,finalOtherStudioId:finalOther?.studioId};
    })()`);
    console.log("STUDIO_LINKS_RESULT", JSON.stringify(result));
    assert.equal(result.originalAfterCopyStudioId, result.boardId);
    assert.equal(result.copyOwnStudioId, false);
    assert.equal(result.copyInDbHasStudioId, false);
    assert.match(result.conflict, /这幅作品已有人生时间线入口/);
    assert.equal(result.otherStillStudioId, undefined);
    assert.equal(result.detachedStudioId, undefined);
    assert.equal(result.linkedStudioId, result.boardId);
    assert.equal(result.finalSummaryStudioId, undefined);
    assert.equal(result.finalOtherStudioId, result.boardId);
    assert.deepEqual(errors, []);
    console.log("STUDIO_LINKS_BROWSER_CHECK_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-studio-links-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
