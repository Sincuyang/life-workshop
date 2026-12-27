// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/canvas-ai-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-canvas-ai-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label) { for (let i = 0; i < 180; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + label); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const result = JSON.parse(data); if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description); if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const setReply = async raw => js(`(()=>{const el=document.querySelector('dialog.lw-ai textarea[aria-label="AI 回复"]');const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;setter.call(el,${JSON.stringify(raw)});el.dispatchEvent(new Event('input',{bubbles:true}));return el.value})()`);
  const clickDialogText = async text => js(`(()=>{const b=[...document.querySelectorAll('dialog.lw-ai button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&!b.disabled);if(!b)return false;b.click();return true})()`);
  const readBoards = () => js(`(async()=>{const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('life-workshop');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});const rows=await new Promise((resolve,reject)=>{const q=db.transaction('settings','readonly').objectStore('settings').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});db.close();return rows.filter(row=>typeof row.key==='string'&&row.key.startsWith('studio.v1.')).flatMap(row=>Array.isArray(row.value)?row.value:[])} )()`);
  const readTimeline = async () => (await readBoards()).find(board => board.mode === "时间轴");
  const clickPoint = async selector => {
    const point = await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:innerWidth,h:innerHeight}})()`);
    assert.ok(point && point.x > 0 && point.y > 0 && point.x < point.w && point.y < point.h, "point outside viewport " + selector + " " + JSON.stringify(point));
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await sleep(180);
  };
  try {
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/studio" });
    await until(() => js(`!!document.querySelector('.boards button')`), "quick start boards");
    await js(`([...document.querySelectorAll('.boards button')].find(b=>b.textContent.includes('时间轴'))).click()`);
    await until(() => js(`!!document.querySelector('.studio.editor [data-scene]')`), "timeline editor");
    await until(() => js(`!!document.querySelector('.leaf[aria-label="第二站"]')`), "timeline station");
    await clickPoint('.leaf[aria-label="第二站"]');
    await until(() => js(`document.querySelector('.leaf[aria-pressed="true"]')?.getAttribute('aria-label')==='第二站'`), "selected timeline station");
    const selectedId = await js(`document.querySelector('.leaf[aria-pressed="true"]').dataset.leaf`);
    const before = await readTimeline();
    assert.ok(before && before.mode === "时间轴");
    await js(`document.querySelector('.ai-open').click()`);
    await until(() => js(`!!document.querySelector('dialog.lw-ai[open]')`), "timeline assistant dialog");
    const actionIds = await js(`[...document.querySelectorAll('[data-ai-action]')].map(b=>b.dataset.aiAction)`);
    assert.deepEqual(actionIds, ["improve-node", "supplement-note", "timeline-related"]);
    assert.match(await js(`document.querySelector('[data-ai-local-actions]').innerText`), /已选中：「第二站」/);
    assert.match(await js(`document.querySelector('[data-ai-local-actions]').innerText`), /改动限于选中节点，可新增相关内容，不强制套用 parent 或树形约束/);
    await js(`document.querySelector('[data-ai-action="timeline-related"]').click()`);
    const prompt = await js(`document.querySelector('dialog.lw-ai details textarea').value`);
    assert.ok(prompt.includes(selectedId) && prompt.includes("第二站"));
    assert.ok(prompt.includes("不要求 parent、唯一根或树形层级"));
    assert.ok(prompt.includes("YYYY-MM-DD"));
    assert.ok(!prompt.includes("只有一个根节点，其他节点的 parent"));
    assert.ok(prompt.includes("```json"));
    const raw = "```json\n" + JSON.stringify({ cards: [{ id: "ai-event", title: "相关事件", date: "2026-03-15", icon: "📌", note: "由选中事件展开" }] }) + "\n```";
    assert.equal(await setReply(raw), raw);
    assert.equal(await clickDialogText("解析并预览"), true);
    await until(() => js(`!!document.querySelector('[data-ai-preview]')`), "timeline local preview");
    assert.match(await js(`document.querySelector('[data-ai-change-stats]').innerText`), /新增 1 · 修改 0 · 删除 0/);
    assert.equal(await clickDialogText("应用到当前作品"), true);
    await until(() => js(`!document.querySelector('dialog.lw-ai[open]')`), "timeline assistant closes");
    const applied = await until(async () => { const board = await readTimeline(); return board?.cards.some(card => card.id === "ai-event") ? board : null; }, "timeline AI event saved");
    const added = applied.cards.find(card => card.id === "ai-event");
    assert.equal(added.parent, undefined, "timeline local creation must not be forced into a parent relation");
    assert.equal(added.date, "2026-03-15");
    for (const card of before.cards) {
      const next = applied.cards.find(item => item.id === card.id);
      assert.equal(next.x, card.x); assert.equal(next.y, card.y);
    }
    assert.deepEqual(errors, []);
    console.log("CANVAS_AI_BROWSER_CHECK_PASSED: timeline profile/actions/prompt, no forced tree constraint, incremental preview/apply, old positions preserved");
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(650);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-canvas-ai-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); }
  }
});
