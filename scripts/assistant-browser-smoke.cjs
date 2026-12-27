// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/assistant-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-assistant-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label) { for (let i = 0; i < 150; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + label); }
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
  const setReply = async raw => js(`(()=>{const el=document.querySelector('textarea[aria-label="AI 回复"]');const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;setter.call(el,${JSON.stringify(raw)});el.dispatchEvent(new Event('input',{bubbles:true}));return el.value})()`);
  const clickText = async text => js(`(()=>{const b=[...document.querySelectorAll('dialog.lw-ai button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&!b.disabled);if(!b)return false;b.click();return true})()`);
  try {
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/studio" });
    await until(() => js(`!!document.querySelector('.ai-open')`), "assistant trigger");
    await js(`document.querySelector('.ai-open').click()`);
    await until(() => js(`!!document.querySelector('dialog.lw-ai[open]')`), "assistant dialog");

    const broken = '{"name":"截断测试","cards":[{"id":"a","title":"根"';
    assert.equal(await setReply(broken), broken);
    assert.equal(await clickText("解析并预览"), true);
    await until(() => js(`!!document.querySelector('[data-ai-import-error]')`), "initial Chinese error");
    const firstError = await js(`document.querySelector('[data-ai-import-error]').innerText`);
    assert.match(firstError, /JSON/);
    assert.match(firstError, /错误位置：第 1 行/);
    assert.match(firstError, /原始输入已保留/);
    assert.equal(await js(`document.querySelector('textarea[aria-label="AI 回复"]').value`), broken);
    assert.equal(await js(`!!document.querySelector('[data-ai-repair-import]')`), true);
    await js(`document.querySelector('[data-ai-repair-import]').click()`);
    await until(() => js(`document.querySelector('[data-ai-import-error]')?.innerText.includes('已尝试自动修复')`), "failed repair notice");
    assert.equal(await js(`document.querySelector('textarea[aria-label="AI 回复"]').value`), broken, "failed repair must preserve the original input");

    const recoverable = "豆包回复：\n```json\n" + String.raw`{"name":"AI导入测试","cards":[{"id":"a","title":"根"},{"id":"b","parent":"a","title":"子","note":"回忆 \[青春\]"},],}` + "\n```\n如要修改请告诉我。";
    assert.equal(await setReply(recoverable), recoverable);
    await until(() => js(`!document.querySelector('[data-ai-import-error]')`), "old error cleared");
    assert.equal(await clickText("解析并预览"), true);
    await until(() => js(`!!document.querySelector('[data-ai-import-error]')`), "repairable warning");
    const repairable = await js(`document.querySelector('[data-ai-import-error]').innerText`);
    assert.match(repairable, /格式问题/);
    assert.equal(await js(`document.querySelector('textarea[aria-label="AI 回复"]').value`), recoverable);
    assert.equal(await js(`!!document.querySelector('[data-ai-repair-import]')`), true);
    await js(`document.querySelector('[data-ai-repair-import]').click()`);
    await until(() => js(`!!document.querySelector('[data-ai-preview]')`), "repaired preview");
    const preview = await js(`document.querySelector('[data-ai-preview]').innerText`);
    assert.match(preview, /AI导入测试/);
    assert.match(preview, /2 张/);
    const repaired = await js(`document.querySelector('[data-ai-import-repaired]')?.innerText || ''`);
    assert.match(repaired, /移除 Markdown 多余反斜杠/);
    assert.match(repaired, /移除对象\/数组末尾的多余逗号/);
    assert.equal(await js(`document.querySelector('textarea[aria-label="AI 回复"]').value`), recoverable, "successful repair should still keep pasted input visible");
    assert.equal(await clickText("创建画布"), true);
    await until(() => js(`!document.querySelector('dialog.lw-ai[open]')`), "dialog closes after creating board");
    const saved = await until(() => js(`(async()=>{const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('life-workshop');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});const rows=await new Promise((resolve,reject)=>{const q=db.transaction('settings','readonly').objectStore('settings').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});const board=rows.filter(row=>typeof row.key==='string'&&row.key.startsWith('studio.v1.')).flatMap(row=>Array.isArray(row.value)?row.value:[]).find(board=>board.name==='AI导入测试');return board?{name:board.name,mode:board.mode,cards:board.cards.map(card=>({id:card.id,parent:card.parent,note:card.note}))}:null})()`), "saved imported board");
    assert.equal(saved.mode, "人生树");
    assert.equal(saved.cards.length, 2);
    assert.equal(saved.cards.find(card => card.id === "b").parent, "a");
    assert.equal(saved.cards.find(card => card.id === "b").note, "回忆 [青春]");
    assert.deepEqual(errors, []);
    console.log("AI_IMPORT_BROWSER_CHECK_PASSED: Chinese error+position, failed-repair input retention, one-click repair preview and complete-board creation");
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(650);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-assistant-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); }
  }
});
