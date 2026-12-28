// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/category-names-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-category-names-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, name, attempts = 220) { for (let i = 0; i < attempts; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + name); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description); if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" ")); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { let result; try { result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); } catch (error) { console.error("JS_EVAL_FAILED", expression.slice(0, 700)); throw error; } if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  try {
    await send("Runtime.enable"); await send("Page.bringToFront");
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Page.navigate", { url: appOrigin + "/materials?tab=categories" });
    await until(() => js("!!document.querySelector('[data-category-id]')"), "category list");
    await js(`(async () => {
      // A long-running Vite session can serve the app's store with an HMR timestamp.
      const moduleUrl = performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name;
      const store = (await import(moduleUrl || '/src/store.ts')).useAppStore;
      window.testStore = store;
      window.categories = () => store.getState().eventCategories;
      window.add = document.querySelector('[data-add-category]');
      window.field = document.querySelector('input[placeholder*="摄影"]');
      window.setText = (el, value) => {
        el.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles:true }));
      };
      window.key = (el, key, isComposing = false) =>
        el.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, bubbles:true }));
      window.system = document.querySelector('[data-category-id="cat_uncategorized"]');
    })()`);
    assert.ok(await js("system.querySelector('input[type=text],input:not([type])').disabled"));
    const count = await js("categories().length");
    const act = async code => { await js(code); await sleep(180); };
    await act("setText(field,' 未分类 ');add.click()");
    assert.equal(await js("categories().length"), count, "reserved name was accepted");
    assert.ok(await js("!!document.querySelector('[role=alert]')"));
    await act("setText(field,' 旅行记录 ');key(field,'Enter',true)");
    assert.equal(await js("categories().length"), count, "IME confirmation must not submit");
    await act("add.click();add.click()");
    await until(() => js("categories().some(c=>c.name==='旅行记录')"), "create once");
    assert.equal(await js("categories().length"), count + 1);
    await act("setText(field,' 旅行记录 ');add.click()");
    assert.equal(await js("categories().length"), count + 1);
    await js(`window.cid=categories().find(c=>c.name==='旅行记录').id;
      window.saved=()=>categories().find(c=>c.id===cid).name;
      window.row=document.querySelector('[data-category-id="'+cid+'"]');
      window.edit=row.querySelector('input[aria-label="分类名称"]');true`);
    await act("setText(edit,'半成品');key(edit,'Enter',true)");
    assert.equal(await js("saved()"), "旅行记录");
    await act("key(edit,'Escape')");
    assert.equal(await js("edit.value"), "旅行记录");
    for (const value of ["  ", "未分类", await js("categories()[0].name")]) {
      await act("setText(edit," + JSON.stringify(value) + ");edit.blur()");
      assert.equal(await js("saved()"), "旅行记录");
      assert.equal(await js("edit.value"), "旅行记录");
      assert.ok(await js("!!row.querySelector('[role=alert]')"));
    }
    await act("setText(edit,' 旅行摄影 ');key(edit,'Enter')");
    await until(() => js("saved()==='旅行摄影'"), "rename on Enter");
    await act("setText(edit,'旅行摄影集');edit.blur()");
    await until(() => js("saved()==='旅行摄影集'"), "rename on blur");
    // Recreate a previously accepted reserved name in this temporary profile only.
    await js(`testStore.getState().createCategory('未分类','#557755')`);
    await js(`window.legacy=categories().find(c=>!c.builtIn && c.name==='未分类');
      window.legacyField=document.querySelector('[data-category-id="'+legacy.id+'"] [aria-label="分类名称"]');
      window.linked=testStore.getState().events.find(e=>e.categoryId && e.categoryId!=='cat_uncategorized');
      window.linkedField=document.querySelector('[data-category-id="'+linked.categoryId+'"] [aria-label="分类名称"]');
      window.linkedName=()=>testStore.getState().events.find(e=>e.id===linked.id).category; true`);
    assert.equal(await js("legacyField.disabled"), false);
    await act("setText(legacyField,'修复旧分类');legacyField.blur()");
    assert.equal(await js("categories().find(c=>c.id===legacy.id).name"), "修复旧分类");
    assert.equal(await js("categories().find(c=>c.id==='cat_uncategorized').name"), "未分类");
    await act("setText(linkedField,'临时输入')");
    assert.equal(await js("linkedName()"), await js("linked.category"));
    await act("setText(linkedField,'已确认分类');key(linkedField,'Enter')");
    await until(() => js("linkedName()==='已确认分类'"), "linked event updated on confirmation");
    await send("Page.reload");
    await until(() => js(`[...document.querySelectorAll('[aria-label="分类名称"]')].some(el=>el.value==='旅行摄影集')`), "persisted");
    for (const width of [320,390,1280]) {
      await send("Emulation.setDeviceMetricsOverride", { width,height:800,deviceScaleFactor:1,mobile:width<600 });
      await sleep(250);
      assert.ok(await js(`[...document.querySelectorAll('[data-category-id]')].every(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1)`));
      fs.mkdirSync("artifacts/visual", { recursive: true });
      const shot = await send("Page.captureScreenshot", { format:"png" });
      fs.writeFileSync("artifacts/visual/categories-"+width+".png", Buffer.from(shot.data,"base64"));
    }
    assert.deepEqual(errors, []);
    console.log("Category names passed: reserved, duplicate, IME, cancel, Enter, blur, persistence and widths");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/category-names-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-category-names-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
