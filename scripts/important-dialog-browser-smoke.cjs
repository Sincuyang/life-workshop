// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/important-dialog-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-important-dialog-"));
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
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2,bottom:r.bottom,right:r.right}})()`);
  const click = async (selector, wait = 180, reveal = true) => { if (reveal) { await js(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:"center",inline:"center"})`); await sleep(80); } const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await sleep(wait); };
  const setVal = async (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing ${selector.replace(/"/g, "'")}");const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(160));
  const shot = async name => { const result = await send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/" + name, Buffer.from(result.data, "base64")); };
  try {
    await send("Runtime.enable"); await send("Page.bringToFront");
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    const title = "[data-important-title]";
    const save = "[data-save-important]";
    const picker = "[data-important-picker]";
    const resize = async (width,height) => {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<900});
      await sleep(300);
    };
    const ready = () => until(()=>js("!!document.querySelector('[data-important-title]')"),"editor");
    const read = () => js("document.querySelector('[data-important-title]').value");
    const escape = async () => {
      for (const type of ["keyDown","keyUp"]) await send("Input.dispatchKeyEvent", {type,key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      await sleep(300);
    };
    const openHome = async () => {
      await until(()=>js(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='重要事项')`),"home");
      await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='重要事项').click()`);
      await ready();
    };
    await resize(320,568);
    await send("Page.navigate",{url:appOrigin+"/"});
    await openHome();
    for (const [w,h] of [[320,568],[390,844],[667,375],[844,390],[767,960],[768,960],[1280,900]]) {
      await resize(w,h);
      await shot("important-"+w+".png");
      assert.ok(await js(`[document.querySelector('[data-important-title]'),document.querySelector('[data-save-important]')].every(el=>{
        const r=el.getBoundingClientRect();
        return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight&&r.width>=90&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })`),"editor and save reachable at "+w);
    }
    await resize(390,844);
    await js("window.prompts=0; window.confirm=()=>{window.prompts++;return false}");
    await setVal(title,"临时考试");
    const other = await js("document.querySelector('[data-important-list-item]').dataset.importantListItem");
    await setVal(picker,other,"change");
    assert.equal(await read(),"临时考试");
    await escape();
    assert.equal(await read(),"临时考试");
    assert.equal(await js("window.prompts"),2);
    await js("window.confirm=()=>true");
    await setVal(picker,other,"change");
    assert.notEqual(await read(),"临时考试");
    await click("[data-important-new]");
    assert.equal(await read(),"");
    await setVal(title,"跨屏考试");
    await setVal("[data-important-start]","2028-02-29");
    await resize(844,390);
    assert.equal(await read(),"跨屏考试");
    await click(save,400);
    await until(()=>js("!!document.querySelector('[data-delete-important-event]')"),"created");
    await js("window.confirm=()=>false");
    await escape();
    assert.equal(await js("!!document.querySelector('[data-important-title]')"),false);
    await send("Page.navigate",{url:appOrigin+"/timeline"});
    await resize(1280,900);
    await until(()=>js("!!document.querySelector('.canvas-tool[title=筛选]')"),"timeline toolbar");
    await click(".canvas-tool[title=筛选]");
    await until(()=>js("!!document.querySelector('[data-open-important-events]')"),"timeline filters");
    await click("[data-open-important-events]");
    await ready();
    await js(`[...document.querySelectorAll('[data-important-list-item]')].find(b=>b.textContent.includes('跨屏考试')).click()`);
    await until(async()=>await read()==="跨屏考试","persisted");
    assert.equal(await js("document.querySelector('[data-important-start]').value"),"2028-02-29");
    await setVal(title,"考试更新");
    await js("window.confirm=()=>false");
    await click("[data-add-important-event]");
    assert.equal(await read(),"考试更新");
    await click(save,400);
    assert.ok(await js(`[...document.querySelectorAll('[data-important-list-item]')].some(b=>b.textContent.includes('考试更新'))`));
    assert.deepEqual(errors,[]);
    console.log("PASS important event editor: seven viewports, navigation, draft guard, create, reload and edit");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/important-dialog-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-important-dialog-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
