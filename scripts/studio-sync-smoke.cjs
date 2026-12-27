// Node 20: node --experimental-websocket scripts/studio-sync-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-studio-sync-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label = "condition") {
  for (let i = 0; i < 160; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout waiting for " + label);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file), "DevToolsActivePort");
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
  const set = async (selector, value) => {
    await js(`(()=>{const input=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event("input",{bubbles:true}))})()`);
    await sleep(100);
  };
  try {
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/studio" });
    await until(() => js(`!!document.querySelector('.boards')`), "studio lobby");
    const key = await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const {useAppStore}=await import('/src/store.ts');
      const {skin}=await import('/src/lib/studio.ts');
      await useAppStore.getState().initialize();
      const key='studio.v1.'+useAppStore.getState().activeCollectionId;
      const board={id:'board-race',name:'并发测试画布',mode:'自由画布',style:skin(0),cards:[{id:'local-card',title:'本地原值',icon:'✦',note:'',date:'',size:1,x:0,y:0}],wires:[]};
      await db.settings.put({key,value:[board]});
      return key;
    })()`);
    await send("Page.reload");
    await until(() => js(`!!document.querySelector('.work')`), "seeded work");
    await js(`document.querySelector('.work button').click()`);
    await until(() => js(`!!document.querySelector('[data-scene]') && document.querySelector('[aria-label="作品名"]')?.value==='并发测试画布'`), "editor board");
    const external = `(async()=>{const {db}=await import('/src/db.ts');const key=${JSON.stringify(key)};const row=await db.settings.get(key);const board=row.value.find(p=>p.id==='board-race');board.name='远端更新画布';board.cards.push({id:'remote-card',title:'远端新增',icon:'✎',note:'',date:'',size:1,x:160,y:0});await db.settings.put({key,value:row.value});return true})()`;
    await js(external);
    await until(() => js(`document.querySelector('[aria-label="作品名"]')?.value==='远端更新画布' && document.querySelectorAll('[data-leaf]').length===2`), "external update reflected");
    const notice = await js(`document.querySelector('[role="status"]')?.innerText||''`);
    assert.match(notice, /检测到其他设备或同步更新了此创作空间/);
    await set('[aria-label="作品名"]', "本机继续编辑");
    await until(() => js(`(async()=>{const {db}=await import('/src/db.ts');const board=(await db.settings.get(${JSON.stringify(key)}))?.value?.find(p=>p.id==='board-race');return board?.name==='本机继续编辑' && board.cards.length===2})()`), "local save keeping remote");
    const result = await js(`(async()=>{const {db}=await import('/src/db.ts');const board=(await db.settings.get(${JSON.stringify(key)}))?.value?.find(p=>p.id==='board-race');return {name:board.name,cardIds:board.cards.map(c=>c.id),notice:document.querySelector('[role="status"]')?.innerText||''}})()`);
    console.log("STUDIO_SYNC_RESULT", JSON.stringify(result));
    assert.equal(result.name, "本机继续编辑");
    assert.deepEqual(result.cardIds, ["local-card", "remote-card"]);
    assert.deepEqual(errors, []);
    console.log("STUDIO_SYNC_REFRESH_CHECK_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-studio-sync-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
