// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/ux-controls-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-ux-controls-"));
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
    await send("Emulation.setFocusEmulationEnabled", {enabled:true});
    const size = async (width, height) => {
      await send("Emulation.setTouchEmulationEnabled", {enabled:width < 960});
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width < 960});
      await js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    };
    const wait = selector => until(()=>js("!!document.querySelector("+JSON.stringify(selector)+")"),selector);
    const navigate = async (path, selector) => {
      await send("Page.navigate",{url:appOrigin+path});
      await wait(selector);
    };
    const fits = async selector => {
      const r = await rectOf(selector);
      assert.ok(r && r.width > 0 && r.height > 0 && r.x >= -1 && r.y >= -1 &&
        r.right <= await js('innerWidth+1') && r.bottom <= await js('innerHeight+1'),selector+JSON.stringify(r));
    };
    await size(390,844);
    await navigate('/settings','[data-settings-page]');
    for (const [w,h] of [[568,320],[667,320],[844,390]]) {
      await size(w,h);
      assert.equal((await rectOf('[data-mobile-bottom-nav]')).height,0);
      await fits('[data-mobile-menu]');
      await click('[data-mobile-menu]');
      await wait('[data-mobile-nav]');
      assert.ok(await js(`[...document.querySelectorAll('[data-mobile-nav] aside nav a')].every(a =>
        a.scrollWidth <= a.clientWidth + 1 && a.scrollHeight <= a.clientHeight + 1 && a.clientHeight >= 44)`),'landscape navigation labels');
      await click('[data-mobile-close]');
    }
    await size(390,844);
    assert.ok((await rectOf('[data-mobile-bottom-nav]')).height>=52);
    await click('[data-mobile-menu]');
    await click('[data-mobile-nav] [aria-label="管理工作空间与栏目"]');
    const close = '[data-close-workspace-manager]';
    await wait('[data-workspace-manager][data-detail=false]');
    const count = await js("document.querySelectorAll('[data-manage-workspace]').length");
    await setVal('[aria-label="新工作空间名称"]',"未保存的草稿");
    await click('[data-manage-workspace]');
    await wait('[data-workspace-manager][data-detail=true]');
    await click('[aria-label="新建栏目名称"]');
    for(const [w,h] of [[320,568],[390,270],[667,320],[820,1024],[1280,800]]) {
      await size(w,h);
      await fits(close);
      assert.ok(await js("['.workspace-detail','[data-workspace-manager]'].every(s=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth+1})"),"workspace overflow "+w);
    }
    await size(390,320);
    await click('.workspace-back',180,false);
    await wait('[data-workspace-manager][data-detail=false]');
    await click(close,280,false);
    await click('[data-mobile-menu]');
    await click('[data-mobile-nav] [aria-label="管理工作空间与栏目"]');
    await wait('[data-manage-workspace]');
    assert.equal(await js("document.querySelector('[aria-label=新工作空间名称]').value"),"");
    assert.equal(await js("document.querySelectorAll('[data-manage-workspace]').length"),count);
    await click(close);
    await size(320,568);
    await navigate('/download','[data-download-page]');
    assert.equal(await js("document.querySelectorAll('[data-platform-row]').length"),5);
    assert.ok(await js("document.querySelector('[data-download-android]').innerText.includes('公开包')"));
    assert.ok(await js("let page=document.querySelector('[data-download-page]'); page.scrollWidth <= page.clientWidth+1"));
    await navigate('/insights','[data-insight-period]');
    await click('[data-insights-range-option="90"]');
    await js("document.querySelector('[data-insights-page]').scrollTop=600");
    await fits('[data-insight-period]');
    assert.ok(await js("document.querySelector('[data-insights-range-option=\"90\"]').getAttribute('aria-pressed')==='true'"));
    await size(390,844);
    await navigate('/timeline?mode=showcase','[data-open-replay]');
    await click('[data-open-replay]');
    await wait('[data-replay-play]');
    const signature = () => js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()");
    const before = await signature();
    for(const [w,h] of [[320,568],[390,844],[568,320],[667,320],[844,390],[820,1024]]) {
      await size(w,h);
      for(const action of ['progress','prev','play','next','settings'])await fits('[data-replay-'+action+']');
      if (w>h) {
        for(const action of ['close','unit','events','pick'])await fits('[data-replay-'+action+']');
        const stage = await rectOf('[data-replay-stage],.rp-empty');
        assert.ok((await rectOf('[data-replay-unit]')).right<=stage.x && stage.right<=(await rectOf('[data-replay-play]')).x);
        await click('[data-replay-pick]');
        await wait('[data-memory-picker]');
        await fits('[data-pick-apply]');
        assert.ok((await rectOf('.mp-catalog')).right <= (await rectOf('.mp-pick aside')).x+1);
        await click('.mp-shell > button:last-child');
        await until(()=>js("!document.querySelector('[data-memory-picker]')"),"picker closed");
      }
    }
    await size(390,844);
    await click('[data-replay-settings]');
    await setVal('[name=playbackSpeed]','2','change');
    await click('[data-replay-apply]');
    await until(()=>js("document.querySelector('.rp-speed-label').textContent==='2×'"),"speed applied");
    await click('[data-replay-close]');
    assert.equal(await signature(),before);
    assert.deepEqual(errors,[]);
    console.log("PASS workspace detail, short screen, draft cancellation, install sources, insight range and playback controls");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/ux-controls-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-ux-controls-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
