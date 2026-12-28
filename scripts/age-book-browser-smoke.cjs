// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/age-book-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-age-book-"));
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
    await send("Page.navigate", { url: appOrigin + "/journal" });
    await until(() => js(`(()=>{const s=document.querySelector('[data-calendar-scroll]');return !!(s&&s.clientHeight>200&&s.scrollHeight>100000)})()`), "continuous calendar mounted");
    const dialog = "[data-age-book-dialog]";
    const back = '[aria-label="返回岁数卡"]';
    const ages = () => js("Array.from(document.querySelectorAll('[data-age]'), el => Number(el.dataset.age))");
    const resize = async (width,height) => {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<900});
      await sleep(250);
    };
    await click("[data-age-book]");
    await setVal("[data-birth-date]", "2000-02-29");
    await click(dialog+" button[type=submit]");
    await until(() => js("!!document.querySelector('[data-age]')"), "age grid");
    // Seed only this temporary browser's in-memory store after the birthday write.
    await js(`(async()=>{
      const store=(await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts")).useAppStore;
      const {events,activeCollectionId}=store.getState();
      const dates=["2000-02-29","2001-02-27","2001-02-28","2024-02-29"];
      const rows=dates.map((date,i)=>({...events[0],id:"fixture"+i,date,collectionId:activeCollectionId,
        title:"record "+i,contentType:"text",eventType:"normal",specialConfig:undefined,
        occurrenceStatus:i===0?undefined:"occurred",archivePolicy:i===0?undefined:"memory"}));
      const privatePhoto={...rows[1],date:dates[0],contentType:"image",coverAssetId:undefined,
        mockImage:"/mock/morning.svg",archivePolicy:"hidden",title:"must stay hidden",id:"private-cover"};
      rows.unshift(privatePhoto);
      for(const [i,policy] of [
        {archivePolicy:"hidden"},{archivePolicy:"ordinary"},{occurrenceStatus:"pending"},
        {occurrenceStatus:"notOccurred"},{occurrenceStatus:"cancelled"}
      ].entries()) rows.push({...rows[2],id:"filtered"+i,date:(2004+i)+"-05-01",...policy});
      rows.push({...rows[1],id:"other",collectionId:"other",date:"2003-05-01"});
      store.setState({events:rows});
      window.snapshot=()=>JSON.stringify(store.getState().events);
    })()`);
    const before = await js("snapshot()");
    await until(()=>js("document.querySelector('[data-age=\"0\"] small')?.textContent.endsWith('2 条')"),"legacy kept, hidden count excluded");
    assert.equal(await js("!!document.querySelector('[data-age=\"0\"] img')"),false,"hidden photo cannot be a cover");
    await resize(320,568);
    await click('[data-age="0"]');
    assert.equal(await js("document.querySelectorAll('[data-age-record]').length"), 2);
    assert.match(await js("document.querySelector('[data-age-book-dialog]').innerText"),/record 0/);
    assert.doesNotMatch(await js("document.querySelector('[data-age-book-dialog]').innerText"),/must stay hidden/);
    await click(back);
    assert.ok(await js("document.querySelector('[data-age-book-dialog]').scrollTop>0"), "return to the previous card");
    await js("document.querySelector('[data-age-book-dialog]').scrollTop=0");
    await click("[data-age-recorded]");
    assert.deepEqual(await ages(), [24,1,0]);
    await shot("age-book-filtered.png");
    await setVal("[data-age-query]", "2001");
    assert.deepEqual(await ages(), [1,0]);
    await click('[data-age="1"]');
    assert.equal(await js("document.querySelectorAll('[data-age-record]').length"), 1);
    await click(back);
    assert.deepEqual(await ages(), [1,0]);
    await setVal("[data-age-query]", "0");
    assert.deepEqual(await ages(), [0]);
    await setVal("[data-age-query]", "3");
    assert.deepEqual(await ages(), []);
    await click("[data-age-reset]");
    assert.ok((await ages()).length >= 25);
    for (const [w,h] of [[320,568],[844,390],[1280,900]]) {
      await resize(w,h);
      await setVal("[data-age-query]", "2024");
      assert.deepEqual(await ages(), [24,23]);
      assert.ok(await js("document.querySelector('[data-age-book-dialog]').scrollWidth<=document.querySelector('[data-age-book-dialog]').clientWidth+1"));
      await shot("age-book-"+w+".png");
    }
    assert.equal(await js("snapshot()"), before);
    await send("Page.reload");
    await until(()=>js("!!document.querySelector('[data-age-book]')"),"reload");
    await until(()=>js("document.querySelector('[data-age-book]')?.innerText.includes('岁') && /[0-9]/.test(document.querySelector('[data-age-book]').innerText)"),"birthday restored");
    await click("[data-age-book]");
    assert.ok((await ages()).length >= 25);
    assert.deepEqual(errors, []);
    console.log("PASS age book: leap day, collection, record filter, year, age zero, return, reset, viewport and reload");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/age-book-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-age-book-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
