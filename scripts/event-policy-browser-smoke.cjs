// Node 20: set LW_TEST_PORT to the dedicated loopback preview port for an isolated Vite candidate.
// node --experimental-websocket scripts/event-policy-browser-smoke.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const port = process.env.LW_TEST_PORT;
assert.ok(/^[1-9]\d{3,4}$/.test(port) && +port >= 1024 && +port <= 65535 && +port !== 5173,
  "LW_TEST_PORT must name an isolated local preview (1024–65535, excluding 5173)");
const origin = "http://127.0.0.1:" + port;
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-event-policy");
fs.mkdirSync(out, { recursive: true });
const report = { origin, environment: "Edge CDP simulation, fresh profile, DPR 1, Asia/Shanghai", stages: [], errors: [] };
const save = () => fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, timeout = 6000) {
  const deadline = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await sleep(60);
  } while (Date.now() < deadline);
  throw Error("Timeout: " + label);
}

async function connect(profile) {
  const file = path.join(profile, "DevToolsActivePort");
  const port = await until(() => fs.existsSync(file) && Number(fs.readFileSync(file, "utf8").split("\n")[0]), "Edge port", 15000);
  const tab = await until(async () => {
    const pages = await (await fetch("http://127.0.0.1:" + port + "/json")).json();
    return pages.find(t => t.type === "page" && t.url === "about:blank");
  }, "isolated tab");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.method === "Runtime.exceptionThrown") {
      const e = msg.params.exceptionDetails;
      report.errors.push(e.exception?.description || e.text);
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")
      report.errors.push(msg.params.args.map(a => a.value ?? a.description).join(" "));
    if (msg.method === "Inspector.targetCrashed") report.errors.push("Renderer crashed");
    if (msg.method === "Page.javascriptDialogOpening") {
      const accept = msg.params.type === "confirm" && confirmText && msg.params.message.includes(confirmText);
      if (!accept) report.errors.push("Unexpected dialog: " + msg.params.message);
      confirmText = null;
      send("Page.handleJavaScriptDialog", { accept: Boolean(accept) }).catch(e => report.errors.push(e.message));
    }
    if (msg.id) pending.get(msg.id)?.(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id;
    const timeout = setTimeout(() => {
      pending.delete(key);
      reject(Error("CDP timeout: " + method));
    }, 30000);
    pending.set(key, msg => {
      clearTimeout(timeout);
      pending.delete(key);
      msg.error ? reject(Error(method + ": " + msg.error.message)) : resolve(msg.result);
    });
    ws.send(JSON.stringify({ id: key, method, params }));
  });
  const js = async (fn, ...args) => {
    const expression = "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")";
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return { send, js, ws, tabId: tab.id };
}



let confirmText = null;

// Read from the same module instances Vite loaded. Only form submissions and
// user controls write any data. The store opener reaches deliberately excluded rows.
async function setup() {
  const load = p => import(performance.getEntriesByType("resource").find(r => new URL(r.name).pathname === p)?.name || p);
  const { db } = await load("/src/db.ts");
  const { useAppStore } = await load("/src/store.ts");
  const query = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const requireNode = selector => {
    const node = query(selector);
    if (!node || node.disabled) throw Error("Control unavailable: " + selector);
    return node;
  };
  const input = (selector, value) => {
    const node = requireNode(selector);
    const select = node instanceof HTMLSelectElement;
    const prototype = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype,"value").set.call(node, value);
    node.dispatchEvent(new Event(select ? "change" : "input", { bubbles:true }));
    if (node.value !== value) throw Error("Field rejected: " + selector);
  };
  const dates = [-2,-1,1,8].map(offset => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  });
  window.qa = {
    query, input, all, db, store:useAppStore,
    click: selector => requireNode(selector).click(),
    plans: () => all("[data-agenda-dialog] [data-plan] strong").map(item => item.textContent),
    hasRecent: title => all("[data-home] strong").some(item => !item.closest("[data-plan]") && item.textContent === title),
  };
  return dates;
}

async function test({ send, js }) {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setTimezoneOverride", { timezoneId:"Asia/Shanghai" });
  async function metrics(width,height,mobile) {
    await send("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:5});
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  }
  const wait = (fn,...args) => until(() => js(fn,...args),fn.toString(),12000);
  const shown = (selector,visible=true) => until(() => js((s,v) => Boolean(document.querySelector(s)) === v,selector,visible),
    (visible ? "show " : "hide ") + selector, 15000);
  const click = selector => js(s => qa.click(s),selector);
  const input = (s,v) => js((s,v) => qa.input(s,v),s,v);
  const entry = "[data-event-entry]", titleField = entry + ' input[maxlength="60"]', dateField = entry + ' input[type="date"]';
  const review = "[data-agenda-dialog]", undo = "[data-review-undo]";
  const row = id => '[data-review-row="' + id + '"]';
  const submit = async () => {
    await click(entry+' button[type="submit"]');
    await until(async() => {
      const result = await js(() => ({error:qa.query("[data-event-entry] [role=alert]")?.textContent, open:!!qa.query("[data-event-entry]")}));
      if (result.error) throw Error(result.error);
      return !result.open;
    }, "event saved",12000);
  };
  const begin = async (title, date) => {
    await js(() => qa.all("[data-home] .home-actions button").find(item => item.textContent.includes("写一条")).click());
    await shown("[data-policy-fields]");
    await wait(s => qa.query(s).value === "" && qa.query("[data-policy-status]").value === "pending",titleField);
    await input(titleField,title);
    await input(dateField,date);
  };
  const find = async title => {
    const rows = await js(async title => (await qa.db.events.toArray()).filter(event => event.title === title),title);
    assert.equal(rows.length,1,"missing or duplicate " + title);
    return rows[0].id;
  };
  const expect = async (id,date,agendaPreference,archivePolicy,occurrenceStatus) => {
    const actual = await js(async id => {
      const row = await qa.db.events.get(id);
      return row && [row.date,row.agendaPreference,row.archivePolicy,row.occurrenceStatus];
    }, id);
    assert.deepEqual(actual,[date,agendaPreference,archivePolicy,occurrenceStatus],id + " persistent policy");
  };
  const open = async id => {
    await js(id => qa.store.getState().openEditEvent(id),id);
    await shown("[data-policy-fields]");
    await wait((s,id) => qa.query(s).value === qa.store.getState().events.find(item => item.id === id)?.title,titleField,id);
  };
  const close = async () => {
    await click(review + " > button:last-child");
    await shown(review,false);
  };
  const stage = async (name,run) => {
    const current = {name,passed:false};
    report.stages.push(current);
    console.log(name);
    await run();
    current.passed = true;
    save();
  };
  const snap = async name => {
    const {data} = await send("Page.captureScreenshot",{format:"png"});
    fs.writeFileSync(path.join(out,name+".png"),Buffer.from(data,"base64"));
  };
  await metrics(1366,850,false);
  await send("Page.navigate",{url:origin+"/"});
  await shown("[data-agenda-open]");
  const [older,yesterday,tomorrow,later] = await js(setup);
  const planned="安排测试·取景", first="安排测试·选片", second="安排测试·整理", privateTitle="安排测试·仅自己管理";
  let planId, firstId, secondId, hiddenId;
  await stage("未来自动加入、手动排除与改期",async()=>{
    await begin(planned,tomorrow);
    assert.deepEqual(await js(() => [qa.query("[data-policy-agenda]").checked,
      qa.query("[data-policy-preference]").value,qa.query("[data-policy-status] option[value=occurred]").disabled]),[true,"auto",true]);
    await submit();
    planId = await find(planned);
    await expect(planId,tomorrow,"auto","memory","pending");
    await click("[data-agenda-open]");
    await shown(review);
    await js(title => qa.all("[data-agenda-dialog] [data-plan]").find(node=>node.textContent.includes(title)).click(),planned);
    await wait((s,title) => qa.query(s)?.value === title,titleField,planned);
    await click("[data-policy-agenda]");
    await input(dateField,later);
    assert.equal(await js(() => qa.query("[data-policy-preference]").value),"exclude");
    await submit();
    await expect(planId,later,"exclude","memory","pending");
    await click("[data-agenda-open]");
    await shown(review);
    assert.equal(await js(t => qa.plans().includes(t),planned),false);
    await close();
    await open(planId);
    await input(dateField,yesterday);
    await submit();
    await expect(planId,yesterday,"exclude","memory","pending");
  });
  await stage("待确认、隐藏与归档策略",async()=>{
    await begin(first,yesterday);
    await submit();
    firstId = await find(first);
    await begin(second,older);
    await input("[data-policy-archive]","ordinary");
    await submit();
    secondId = await find(second);
    await begin(privateTitle,older);
    await input("[data-policy-archive]","hidden");
    await submit();
    hiddenId = await find(privateTitle);
    await expect(hiddenId,older,"auto","hidden","pending");
    assert.equal(await js(t => qa.query("[data-home]").textContent.includes(t),privateTitle),false);
    assert.equal(await js(t => qa.hasRecent(t),first),false);
    await click("[data-agenda-review]");
    await shown(row(firstId)); await shown(row(secondId));
    await snap("review");
    assert.equal(await js((a,b) => !!qa.query(a) || !!qa.query(b),row(hiddenId),row(planId)),false);
  });
  await stage("单项确认与撤销",async()=>{
    await click(row(firstId)+" [data-review-status=occurred]");
    await shown(undo); await shown(row(firstId),false);
    await expect(firstId,yesterday,"auto","memory","occurred");
    assert.ok(await js(t => qa.hasRecent(t),first),"confirmed memory not visible");
    await click(undo);
    await shown(row(firstId)); await shown(undo,false);
    await expect(firstId,yesterday,"auto","memory","pending");
  });
  await stage("两项批量确认、普通型不推荐、撤销恢复",async()=>{
    for (const id of [firstId,secondId]) await click(row(id)+" input[type=checkbox]");
    await shown("[data-review-batch]");
    confirmText = "所选 2 项";
    await click("[data-review-batch] [data-review-status=occurred]");
    await shown(undo);
    assert.equal(confirmText,null,"batch confirmation missing");
    await expect(firstId,yesterday,"auto","memory","occurred");
    await expect(secondId,older,"auto","ordinary","occurred");
    assert.deepEqual(await js((a,b) => [qa.hasRecent(a),qa.hasRecent(b)],first,second),[true,false]);
    await click(undo);
    await shown(row(firstId)); await shown(row(secondId)); await shown(undo,false);
    await expect(firstId,yesterday,"auto","memory","pending");
    await expect(secondId,older,"auto","ordinary","pending");
    await click(row(secondId)+" [data-review-status=notOccurred]");
    await shown(undo);
    await expect(secondId,older,"auto","ordinary","notOccurred");
    await close();
  });
  await stage("重载保留偏好和事实，恢复自动",async()=>{
    await send("Page.reload",{ignoreCache:true});
    await wait(() => !window.qa && !!document.querySelector("[data-agenda-open]"));
    await js(setup);
    await expect(planId,yesterday,"exclude","memory","pending");
    await expect(firstId,yesterday,"auto","memory","pending");
    await expect(secondId,older,"auto","ordinary","notOccurred");
    await expect(hiddenId,older,"auto","hidden","pending");
    await open(planId);
    await input(dateField,later);
    await input("[data-policy-preference]","auto");
    await submit();
    await expect(planId,later,"auto","memory","pending");
    await click("[data-agenda-open]");
    await wait(t=>qa.plans().includes(t),planned);
    await close();
  });
  await stage("手机 390×844 触摸打开、复核与改期",async()=>{
    await metrics(390,844,true);
    await wait(() => innerWidth === 390);
    const point = await js(async()=>{
      const el = qa.query("[data-agenda-review]");
      el.scrollIntoView({block:"center",behavior:"instant"});
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const r=el.getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};
    });
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await shown(row(firstId));
    const checkFit = async selector => assert.ok(await js(s=>{
      const el=qa.query(s), rect=el.getBoundingClientRect();
      return rect.left>=-1 && rect.right<=innerWidth+1 && rect.top>=-1 && rect.bottom<=innerHeight+1 &&
        el.scrollWidth<=el.clientWidth+1;
    },selector), "mobile bounds "+selector);
    await checkFit(review);
    await js(s => qa.all(s+" button").find(b=>b.textContent.includes("改期")).click(),row(firstId));
    await wait((s,title) => qa.query(s)?.value === title,titleField,first);
    await checkFit(entry);
    await snap("mobile");
    await input("[data-policy-preference]","include");
    await input(dateField,tomorrow);
    await submit();
    await expect(firstId,tomorrow,"include","memory","pending");
  });
  await stage("平板全局搜索与资料库隐藏隔离",async()=>{
    await metrics(820,1180,true);
    for (const [path,control,forbidden] of [
      ["/search?q="+encodeURIComponent("安排测试"),'[data-search-key="event:'+firstId+'"]','[data-search-key="event:'+hiddenId+'"]'],
      ["/library",'[data-library-event="'+firstId+'"]','[data-library-event="'+hiddenId+'"]']
    ]) {
      await send("Page.navigate",{url:origin+path});
      await wait(sel=>!!document.querySelector(sel),control);
      assert.equal(await js((sel,t)=>!!document.querySelector(sel)||document.body.textContent.includes(t),forbidden,privateTitle),false);
      await js(setup);
      await expect(hiddenId,older,"auto","hidden","pending");
    }
  });
  await stage("同源第二窗口改为隐藏与撤销后，已有窗口立即按新策略显示", async()=>{
    await js(()=>{
      const other=document.createElement("iframe");
      other.title="隔离测试窗口";
      other.src="/";
      other.style.display="none";
      other.id="other";
      document.body.appendChild(other);
    });
    await wait(()=>!!document.querySelector("#other")?.contentDocument?.querySelector("[data-home]"));
    const byId='[data-library-event="'+firstId+'"]';
    await js(async id=>{
      const w=document.querySelector("#other").contentWindow;
      const url=w.performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name;
      if(!url) throw Error("store resource not found");
      const store=await w.Function("url","return import(url)")(url);
      if (!store.useAppStore.getState().ready) throw Error("second store is not ready");
      w.reviewUndo=await store.useAppStore.getState().setEventPolicy([id],{archivePolicy:"hidden"});
    },firstId);
    await wait(s=>!document.querySelector(s),byId);
    await expect(firstId,tomorrow,"include","hidden","pending");
    await js(async()=>{await document.querySelector("#other").contentWindow.reviewUndo()});
    await wait(s=>!!document.querySelector(s),byId);
    await expect(firstId,tomorrow,"include","memory","pending");
  });
  await stage("资料库和搜索可打开不进入日常轴的记录，未发生状态保持不变",async()=>{
    const lib='[data-library-event="'+secondId+'"]';
    await shown(lib);
    await click(lib);
    await wait(()=>[...document.querySelectorAll("button")].some(b=>b.textContent==="在时间线定位" || b.textContent==="查看事件详情"));
    await js(()=>{[...document.querySelectorAll("button")].find(b=>b.textContent==="在时间线定位" || b.textContent==="查看事件详情").click()});
    await wait((s,title)=>document.querySelector(s)?.value===title,titleField,second);
    await expect(secondId,older,"auto","ordinary","notOccurred");
    await send("Page.navigate",{url:origin+"/search?q="+encodeURIComponent(second)});
    const rowSelector='[data-search-key="event:'+secondId+'"]';
    await wait(sel=>!!document.querySelector(sel),rowSelector);
    await js(setup);
    await js(s=>{[...document.querySelector(s).querySelectorAll("button")].find(b=>b.textContent==="打开").click()},rowSelector);
    await wait((s,title)=>document.querySelector(s)?.value===title,titleField,second);
    await expect(secondId,older,"auto","ordinary","notOccurred");
    assert.equal(await js(()=>qa.query("[data-policy-status]").value),"notOccurred");
  });
}

async function run() {
  console.log(out);
  const response = await fetch(origin + "/timeline", { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"), "Expected a local LifeWorkshop Vite preview");
  const profile = fs.mkdtempSync(path.join(out, "lw-policy-"));
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--disable-background-mode", "--window-size=1440,900", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let client;
  try {
    await new Promise((resolve, reject) => { edge.once("error", reject); edge.once("spawn", resolve); });
    client = await connect(profile);
    await test(client);
  } finally {
    if (client) {
      await client.send("Browser.close").catch(e => report.errors.push(e.message));
      client.ws.close();
    }
    if (edge.pid && edge.exitCode === null) {
      await until(() => edge.exitCode !== null, "Edge shutdown", 15000).catch(e => {
        edge.kill(); report.errors.push(e.message);
      });
    }
    if (path.dirname(profile) === out && path.basename(profile).startsWith("lw-policy-")) {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  }
}
run().catch(e => { report.errors.push(e.stack); console.error(e); }).finally(() => {
  const failed = report.stages.filter(r => !r.passed).length;
  report.exitCode = process.exitCode = failed || report.errors.length ? 1 : 0;
  console.log("Event policy", { total: report.stages.length, failed, errors: report.errors, exitCode: report.exitCode });
  save();
});
