// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/life-tree-ai-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-tree-ai-"));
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
  const clickHeader = async text => js(`(()=>{const b=[...document.querySelectorAll('.studio.editor > header button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)return false;b.click();return true})()`);
  const readBoards = () => js(`(async()=>{const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('life-workshop');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});const rows=await new Promise((resolve,reject)=>{const q=db.transaction('settings','readonly').objectStore('settings').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});db.close();return rows.filter(row=>typeof row.key==='string'&&row.key.startsWith('studio.v1.')).flatMap(row=>Array.isArray(row.value)?row.value:[])} )()`);
  const readTree = async () => (await readBoards()).find(board => board.name === "人生成长树");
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
    await until(() => js(`!!document.querySelector('.tree-create')`), "tree template trigger");
    await js(`document.querySelector('.tree-create').click()`);
    await until(() => js(`([...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent.includes('人生成长树')))`), "tree template button");
    await js(`([...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.includes('人生成长树'))).click()`);
    await until(() => js(`!!document.querySelector('.studio.editor [data-scene]')`), "tree editor");
    await until(() => js(`!!document.querySelector('.leaf[aria-label="学习"]')`), "learning node");
    await clickPoint('.leaf[aria-label="学习"]');
    await until(() => js(`document.querySelector('.leaf[aria-pressed="true"]')?.getAttribute('aria-label')==='学习'`), "selected learning node");
    const selectedId = await js(`document.querySelector('.leaf[aria-pressed="true"]').dataset.leaf`);
    const before = await readTree();
    assert.ok(before && before.treeTemplate === "人生成长树");
    assert.equal(before.cards.some(card => card.id === "ai-mysql"), false);

    await js(`document.querySelector('.ai-open').click()`);
    await until(() => js(`!!document.querySelector('dialog.lw-ai[open]')`), "assistant dialog");
    assert.equal(await js(`document.querySelectorAll('[data-ai-action]').length`), 6);
    assert.match(await js(`document.querySelector('[data-ai-local-actions]').innerText`), /已选中：「学习」/);
    await js(`document.querySelector('[data-ai-action="learning-route"]').click()`);
    await until(() => js(`document.querySelector('textarea[aria-label="创作需求"]').value.includes('学习路线')`), "learning route request");
    const prompt = await js(`document.querySelector('dialog.lw-ai details textarea').value`);
    assert.ok(prompt.includes("```json"), "prompt asks for a fenced JSON block");
    assert.ok(prompt.includes(selectedId) && prompt.includes('"title":"学习"') || prompt.includes('"title": "学习"'), "prompt includes selected node context");
    assert.ok(prompt.includes("当前选中节点及必要上下文"));
    assert.ok(prompt.includes("只返回变更或新增的 cards"));
    const raw = "```json\n" + JSON.stringify({ cards: [{ id: "ai-mysql", parent: selectedId, title: "MySQL 学习", icon: "🐬" }, { id: "ai-sql", parent: "ai-mysql", title: "SQL 实战", icon: "🧪" }] }, null, 2) + "\n```\n这是为选中节点生成的局部学习路线。";
    assert.equal(await setReply(raw), raw);
    assert.equal(await clickDialogText("解析并预览"), true);
    await until(() => js(`!!document.querySelector('[data-ai-preview]')`), "local preview");
    const preview = await js(`document.querySelector('[data-ai-preview]').innerText`);
    assert.match(preview, /变更：新增 2 · 修改 0 · 删除 0/);
    assert.match(preview, /仅放置新增节点，原有节点位置保持/);
    assert.equal(await clickDialogText("应用到当前作品"), true);
    await until(() => js(`!document.querySelector('dialog.lw-ai[open]')`), "dialog closes after apply");
    const applied = await until(async () => { const board = await readTree(); return board?.cards.some(card => card.id === "ai-sql") ? board : null; }, "applied AI nodes saved");
    assert.equal(applied.cards.find(card => card.id === "ai-mysql").parent, selectedId);
    assert.equal(applied.cards.find(card => card.id === "ai-sql").parent, "ai-mysql");
    for (const card of before.cards) {
      const next = applied.cards.find(item => item.id === card.id);
      assert.equal(next.x, card.x); assert.equal(next.y, card.y);
    }

    assert.equal(await clickHeader("撤销"), true);
    await until(async () => { const board = await readTree(); return !board?.cards.some(card => card.id === "ai-sql"); }, "undo removes AI additions");
    assert.equal(await clickHeader("重做"), true);
    await until(async () => { const board = await readTree(); return board?.cards.some(card => card.id === "ai-sql"); }, "redo restores AI additions");
    await send("Page.reload");
    await until(() => js(`!!document.querySelector('.studio.editor [data-scene]')`), "editor after reload");
    await until(() => js(`!!document.querySelector('.leaf[aria-label="MySQL 学习"]')`), "AI node visible after reload");
    await js(`([...document.querySelectorAll('.camera button')].find(b=>b.textContent.includes('全览')))?.click()`);
    await sleep(350);
    await clickPoint('.leaf[aria-label="MySQL 学习"]');
    await until(() => js(`document.querySelector('.leaf[aria-pressed="true"]')?.getAttribute('aria-label')==='MySQL 学习'`), "selected AI node");
    await js(`document.querySelector('.ai-open').click()`);
    await until(() => js(`!!document.querySelector('dialog.lw-ai[open]')`), "assistant dialog for deletion");
    await js(`document.querySelector('[data-ai-action="optimize-structure"]').click()`);
    const removeRaw = JSON.stringify({ cards: [], remove: ["ai-sql"] });
    assert.equal(await setReply(removeRaw), removeRaw);
    assert.equal(await clickDialogText("解析并预览"), true);
    await until(() => js(`document.querySelector('[data-ai-preview]')?.innerText.includes('删除 1')`), "delete preview");
    await js(`window.confirm=(message)=>{window.__lastConfirm=message;return false}`);
    assert.equal(await js(`!!document.querySelector('[data-ai-apply]')`), true);
    await js(`document.querySelector('[data-ai-apply]').click()`);
    await until(() => js(`typeof window.__lastConfirm==='string'&&window.__lastConfirm.includes('删除 1 个节点')&&window.__lastConfirm.includes('SQL 实战')`), "delete confirmation text");
    assert.equal(await js(`!!document.querySelector('dialog.lw-ai[open]')`), true);
    assert.equal((await readTree()).cards.some(card => card.id === "ai-sql"), true, "cancelled confirmation keeps data");
    await js(`window.confirm=(message)=>{window.__lastConfirm=message;return true}`);
    await js(`document.querySelector('[data-ai-apply]').click()`);
    await until(() => js(`!document.querySelector('dialog.lw-ai[open]')`), "dialog closes after confirmed delete");
    await until(async () => { const board = await readTree(); return board && !board.cards.some(card => card.id === "ai-sql") && board.cards.some(card => card.id === "ai-mysql"); }, "confirmed deletion saved");
    assert.equal(await clickHeader("撤销"), true);
    await until(async () => { const board = await readTree(); return board?.cards.some(card => card.id === "ai-sql"); }, "undo restores deleted node");
    assert.deepEqual(errors, []);
    console.log("LIFE_TREE_AI_BROWSER_CHECK_PASSED: selected-node prompt, six local actions, incremental preview/stats, preserve positions, apply, undo/redo, reload persistence, delete confirmation cancel/confirm");
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(650);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-tree-ai-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); }
  }
});
