// Node 20: set LW_TEST_PORT to the dedicated loopback preview port if testing an integrated candidate.
// node --experimental-websocket scripts/memory-m5-browser-smoke.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const port = process.env.LW_TEST_PORT ?? String(require("./run-verified-check.cjs").browserTarget().port);
assert.ok(/^[1-9]\d{3,4}$/.test(port) && +port >= 1024 && +port <= 65535 && +port !== 5173,
  "LW_TEST_PORT must name an isolated local preview (1024–65535, excluding 5173)");
const origin = "http://127.0.0.1:" + port;
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-memory-m5");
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



// Use the store and Dexie modules loaded by this exact Vite document, including HMR query strings.
async function setup(seed) {
  const load = p => import(performance.getEntriesByType("resource").find(r => new URL(r.name).pathname === p)?.name || p);
  const { db } = await load("/src/db.ts");
  const { useAppStore } = await load("/src/store.ts");
  const state = useAppStore.getState;
  const { activeWorkspaceId: workspaceId, activeCollectionId: collectionId } = state();
  if (!state().ready || !workspaceId || !collectionId) throw Error("Workspace not ready");
  if (seed) {
    const stamp = { createdAt: "2025-01-01T00:00:00.000Z", updatedAt: "2025-01-01T00:00:00.000Z", revision: 1, sortKey: "01" };
    const event = (id, title, date, coverAssetId) => ({ ...stamp, workspaceId, collectionId, id, title, date, coverAssetId,
      description: "正文标记-" + id, x: 500, y: 500, width: 320, height: 200, category: "未分类",
      archivePolicy: "memory", occurrenceStatus: id === "m5-future" ? "pending" : "occurred",
      eventType: "normal", contentType: "mixed", tags: [] });
    const pictures = [
      ["m5-cover", "2024-12-30", "#386f79"], ["m5-second", "2024-12-30", "#608f44"],
      ["m5-denied", "2024-12-30", "#be4242"], ["m5-return", "2025-01-02", "#ad7e52"],
      ["m5-loose", "2025-01-09", "#7c70bd"], ["m5-undated", null, "#725d43"],
    ];
    for (const [id,captureDay,color] of pictures) {
      const c = document.createElement("canvas");
      c.width = 200; c.height = 120;
      const ctx = c.getContext("2d");
      ctx.fillStyle = color; ctx.fillRect(0,0,200,120);
      ctx.fillStyle = "#fff"; ctx.fillText(id,20,60);
      const blob = await new Promise(resolve => c.toBlob(resolve));
      await db.assets.add({ ...stamp, id, name:id+".png", type:blob.type, size:blob.size, kind:"image", captureDay, tags:[] });
      await db.blobs.add({ id, blob });
    }
    await db.events.bulkAdd([
      event("m5-a","海岸晨光","2024-12-30","m5-cover"),
      event("m5-b","冬日归途","2025-01-02","m5-return"),
      event("m5-future","未到的旅行","2099-01-01","m5-return"),
    ]);
    const ref = (eventId, assetId, sortKey) => ({ ...stamp, sortKey, id:eventId+"-"+assetId,
      eventId, assetId, targetType:"event", targetId:eventId, role:"image" });
    await db.assetRefs.bulkAdd([ref("m5-a","m5-cover","01"), ref("m5-a","m5-second","02"),
      ref("m5-a","m5-denied","03"), ref("m5-b","m5-return","01"), ref("m5-b","m5-cover","02")]);
    await db.timelines.add({ ...stamp, id:"m5-line", name:"跨年", workspaceId });
    await db.timelineEvents.bulkAdd(["m5-a","m5-b","m5-future"].map((eventId,i) => ({ ...stamp, eventId,
      timelineId:"m5-line", id:"m5-link-"+i, sortKey:"0"+i })));
    await db.albums.bulkAdd(["m5-album","m5-expire"].map(id => ({
      ...stamp, id, workspaceId, name:id, sortMode:"manual",
    })));
    const link = (albumId, assetId, sortKey) => ({ ...stamp, albumId, assetId, sortKey, id:albumId+"-"+assetId });
    await db.albumAssets.bulkAdd([link("m5-album","m5-cover","01"), link("m5-album","m5-denied","02"),
      link("m5-album","m5-loose","03"), link("m5-expire","m5-loose","01")]);
    return;
  }
  const urls = state().assetUrls;
  const byUrl = new Map(Object.entries(urls).filter(([id]) => id.startsWith("m5-")).map(([id,url]) => [url,id]));
  if (byUrl.size !== 6) throw Error("Missing fixture media URLs");
  const q = s => document.querySelector(s);
  const visibility = [];
  document.addEventListener("visibilitychange", () => visibility.push(document.visibilityState));
  window.m5 = { db, state, q, visibility, byUrl, read: () => {
    const frame = q("[data-replay-date]"), player = q("[data-replay]"), bar = q("[data-replay-progress]");
    const images = parent => Array.from(parent?.querySelectorAll("img") || [], img => byUrl.get(img.src) || "unexpected");
    return { layout:player?.dataset.replay, unit:player?.dataset.unit, playing:player?.dataset.playing === "true",
      ms:Number(bar?.value), end:Number(bar?.max), date:frame?.dataset.replayDate, media:Number(frame?.dataset.media),
      count:Number(frame?.dataset.entries), title:frame?.querySelector("h2")?.textContent,
      position:q(".rp-scrub span")?.textContent, current:images(frame), all:images(player),
      hidden:document.hidden, visibility:[...visibility], pins:document.querySelectorAll("[data-current=true]").length };
  }};
}

// Compare the editor and underlying records independently of playback UI state.
// Serialize only hashes into evidence. The fixture includes real Blob bytes.
async function snapshot() {
  const { db, state } = m5;
  const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
    n => n.toString(16).padStart(2,"0")).join("");
  const hash = value => digest(new TextEncoder().encode(JSON.stringify(value)));
  const saved = {};
  for (const name of ["events","assets","assetRefs","albums","timelines","albumAssets","timelineEvents","presentations","timelineViews"]) {
    saved[name] = await hash(await db[name].toArray());
  }
  saved.preferences = await hash(await db.settings.bulkGet(["timelineCameraV3","activeWorkspaceId","activeCollectionId",
    "activePresentationId","activeTimelineViewId","timelineOrientation","presentationDefaults"]));
  saved.files = await Promise.all((await db.blobs.toArray()).map(async r => [r.id, await digest(await r.blob.arrayBuffer())]));
  const s = state();
  saved.editor = { camera:s.camera, selectedEventId:s.selectedEventId, activePresentationId:s.activePresentationId,
    activeTimelineViewId:s.activeTimelineViewId, activeCollectionId:s.activeCollectionId, timelineOrientation:s.timelineOrientation,
    url:location.href, scheme:document.querySelector("[data-showcase-scheme]")?.value };
  return saved;
}

async function test({ send, js, tabId }) {
  await send("Runtime.enable");
  await send("Page.bringToFront");
  await send("Emulation.setTimezoneOverride", { timezoneId:"Asia/Shanghai" });
  report.browser = (await send("Browser.getVersion")).product;
  const read = () => js(() => m5.read());
  const wait = (fn, label) => until(() => js(fn), label, 10000);
  const present = (selector, visible = true) => until(() => js((s,yes) => !!document.querySelector(s) === yes,
    selector, visible), selector + " present=" + visible, 12000);
  const frames = () => js(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  const shot = async name => {
    const result = await send("Page.captureScreenshot", { format:"png", captureBeyondViewport:false });
    fs.writeFileSync(path.join(out,name + ".png"),Buffer.from(result.data,"base64"));
  };
  async function stage(name, action, independent = false) {
    const entry = { name };
    report.stages.push(entry);
    try {
      entry.result = await action();
      entry.passed = true;
      console.log(name, "PASS");
    } catch (e) {
      entry.passed = false;
      entry.error = e.stack;
      entry.state = await read().catch(() => null);
      await shot(name + "-failure").catch(err => report.errors.push(err.stack));
      if (!independent) throw e;
      console.error(name,e);
    } finally { save(); }
  }
  let mobile;
  async function resize(width, height, coarse = false) {
    mobile = coarse;
    const landscape = width > height;
    await send("Emulation.setTouchEmulationEnabled", { enabled:mobile, maxTouchPoints:5 });
    await send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor:1,
      screenWidth:width, screenHeight:height,
      screenOrientation:{ type:landscape?"landscapePrimary":"portraitPrimary", angle:landscape?90:0 } });
    await frames();
  }
  async function point(selector, label) {
    const pos = await js(async (s,text) => {
      const button = [...document.querySelectorAll(s)].find(el => !text || el.textContent.includes(text));
      if (!button) throw Error("Missing " + s + " " + (text || ""));
      button.scrollIntoView({ block:"center", inline:"center", behavior:"instant" });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = button.getBoundingClientRect();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      const hit = document.elementFromPoint(x,y);
      return { x, y, width:rect.width, enabled:!button.disabled, hit:button.contains(hit),
        blocker: hit?.tagName + " " + hit?.className };
    },selector,label);
    assert.ok(pos.hit && pos.enabled && pos.width > 0, "Unreachable " + selector + " " + JSON.stringify(pos));
    return pos;
  }
  async function click(selector, label) {
    const { x,y } = await point(selector,label);
    if (mobile) {
      await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    } else {
      for (const type of ["mousePressed","mouseReleased"])
        await send("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
    }
    await frames();
  }
  async function select(selector, value) {
    await point(selector);
    await js((s,v) => {
      const control = document.querySelector(s);
      if (![...control.options].some(o => o.value===v)) throw Error("Missing option " + v + " on " + s);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(control,v);
      control.dispatchEvent(new Event("change",{bubbles:true}));
    },selector,value);
    await frames();
    assert.equal(await js(s => document.querySelector(s).value,selector),value);
  }
  const unit = value => select("[data-replay-unit]",value);
  const mode = value => click('[data-replay-mode="' + value + '"]');
  const tab = value => click('[data-pick-tab="' + value + '"]');
  const pick = value => click('[data-pick-id="' + value + '"]');
  const picker = "[data-memory-picker]", play = "[data-replay-play]", apply = "[data-pick-apply]";
  const clear = () => click(".mp-summary button");
  const togglePaused = async paused => {
    await click(play);
    await until(async () => (await read()).playing === !paused, paused ? "paused" : "resumed");
  };
  async function count(expected) {
    const actual = await js(() => {
      const button = m5.q("[data-pick-apply]");
      return { disabled:button.disabled, count:Number(button.textContent.match(/\d+/)?.[0]) };
    });
    assert.deepEqual(actual, { disabled:expected===0,count:expected });
  }
  async function launch() {
    await click(apply);
    await present(picker,false);
    await present('[data-replay][data-playing="true"]');
  }
  async function navigate(query = "") {
    const before = await js(() => performance.timeOrigin);
    const result = await send("Page.navigate",{url:origin + "/timeline?mode=showcase" + query});
    assert.ok(!result.errorText, result.errorText);
    await until(() => js(t => performance.timeOrigin!==t && !!document.querySelector("[data-open-replay]"),before),
      "showcase loaded",25000);
    await frames();
  }
  const selection = "[data-replay-pick]";
  const frameTile = "[data-replay-date] .rp-tile";
  const closePanel = ".rp-panel > button:last-child";
  const resizeDesktop = () => resize(1440,900);
  const expectedFirst = "2024-12-30";
  const expectAllowed = state => {
    for (const id of state.all)
      assert.ok(["m5-cover","m5-second","m5-return","m5-loose"].includes(id), "unexpected media: " + id);
  };
  let baseline;
  await stage("fixture", async () => {
    await resizeDesktop();
    await navigate();
    await js(setup,true);
  });
  await stage("picker-deep-link", async () => {
    await navigate("&pick=1");
    await js(setup,false);
    await click("[data-open-replay]");
    await present(picker);
    await wait(() => {
      const r=m5.q(".mp-summary button")?.getBoundingClientRect();
      return !!r && !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(".mp-summary button");
    },"direct picker must be in front of the player");
    await clear();
    await count(0);
    await shot("picker-deep-link");
  }, true);
  await stage("source-mix", async () => {
    await navigate();
    await js(setup,false);
    baseline = await js(snapshot);
    report.baseline = baseline;
    await click("[data-open-replay]");
    await present(selection);
    await click(selection);
    await present(picker);
    await clear();
    await count(0);
    await tab("event");
    await pick("event:m5-future");
    await count(0);
    assert.match(await js(() => m5.q(".mp-pick [role=status]").textContent), /未来/);
    await clear();
    await tab("media");
    await pick("media:m5-undated");
    await count(0);
    assert.match(await js(() => m5.q(".mp-pick [role=status]").textContent), /日期/);
    await click(".mp-pick aside label","无日期");
    await count(1);
    await click(".mp-pick aside label","无日期");
    await count(0);
    await clear();
    await tab("album"); await pick("album:m5-album");
    await tab("timeline"); await pick("timeline:m5-line");
    await tab("event"); await pick("event:m5-a");
    await tab("media"); await pick("media:m5-loose");
    await count(3);
    await click(".mp-pick aside button","核对影像");
    const path = await js(() => m5.q('[data-pick-id="media:m5-cover"] [data-pick-path]').textContent);
    for (const label of ["m5-album","跨年","海岸晨光"]) assert.ok(path.includes(label),"missing source in " + path);
    await pick("media:m5-denied");
    await present('[data-pick-id="media:m5-denied"][aria-pressed="false"]');
    assert.match(await js(() => m5.q('[data-pick-id="media:m5-denied"] [data-pick-path]').textContent),/已从所有来源排除/);
    await count(3);
    await click(".mp-pick aside label","只看影像");
    await count(4);
    await click(".mp-pick aside label","只看影像");
    await count(3);
    await tab("timeline"); await pick("timeline:m5-line");
    await count(2);
    await pick("timeline:m5-line");
    await count(3);
    await click(".mp-pick aside label","显示正文");
    assert.ok(await js(() => m5.q(".mp-pick [role=status]").textContent.indexOf("失效") === -1));
    await shot("mixed-picker");
    await launch();
    await togglePaused(true);
    const s = await read();
    assert.match(s.position,/1\s*\/\s*3$/);
    assert.deepEqual([s.date,s.media,s.count,s.current],[expectedFirst,2,1,["m5-cover"]]);
    assert.ok(s.title.includes("海岸晨光"));
    expectAllowed(s);
    assert.ok(await js(() => !m5.q("[data-replay]").innerText.includes("正文标记-")));
    await click(".rp-read");
    await present(".rp-panel article");
    assert.ok(await js(() => !m5.q(".rp-panel").innerText.includes("正文标记-")));
    await click(closePanel);
    await click(selection);
    await present(picker);
    await clear();
    await count(0);
    await click(".mp-pick footer button","取消");
    await present(picker,false);
    assert.deepEqual(await read(),s,"cancelled picker must not change current frame");
    return { path, playback:s };
  });
  await stage("photo-and-anchor",async () => {
    await click(".rp-pages");
    const second = await read();
    assert.deepEqual(second.current,["m5-second"]);
    await click(frameTile);
    await present(".rp-panel img");
    assert.equal(await js(() => m5.byUrl.get(m5.q(".rp-panel img").src)),"m5-second");
    await click(closePanel);
    assert.equal((await read()).ms,second.ms);
    await unit("photo");
    const photo = await read();
    assert.equal(photo.unit,"photo");
    assert.equal(photo.media,1);
    assert.deepEqual(photo.current,second.current,"switching to per-photo mode must retain the visible photo");
    expectAllowed(photo);
    await unit("single");
    const event = await read();
    assert.equal(event.date,expectedFirst);
    assert.ok(event.title.includes("海岸晨光"));
    assert.deepEqual(event.current,second.current,"returning to the event must keep its current photo");
    return {second,photo,event};
  });
  await stage("cross-year-week", async () => {
    await unit("week");
    const visits = [];
    for (const layout of ["center","bottom","single","wall","card"]) {
      await mode(layout);
      const s = await read();
      assert.deepEqual([s.layout,s.date,s.count,s.media,s.playing],[layout,expectedFirst,2,3,false]);
      assert.deepEqual([...s.current].sort(),["m5-cover","m5-return","m5-second"]);
      assert.match(s.position,/1\s*\/\s*2$/);
      if (layout==="single" || layout==="wall") assert.equal(s.pins,1);
      expectAllowed(s);
      visits.push(s);
    }
    await shot("cross-year");
    await unit("single");
    return visits;
  });
  await stage("seek-rotation-and-visibility", async () => {
    const { x,y,width } = await point("[data-replay-progress]");
    for (const [type,offset] of [["mousePressed",-0.43],["mouseMoved",-0.22],["mouseMoved",-0.1],["mouseReleased",-0.1]])
      await send("Input.dispatchMouseEvent",{type,x:x+width*offset,y,button:"left",buttons:type==="mouseReleased"?0:1,clickCount:1});
    await frames();
    const anchor = await read();
    assert.equal(anchor.playing,false);
    assert.equal(anchor.date,"2025-01-02");
    assert.ok(anchor.title.includes("冬日归途") && anchor.ms > 0);
    await mode("bottom");
    for (const [w,h] of [[390,844],[844,390]]) {
      await resize(w,h,true);
      await frames();
      const s = await read();
      assert.deepEqual([s.date,s.title,s.ms,s.current],[anchor.date,anchor.title,anchor.ms,anchor.current]);
      assert.ok(await js(() => m5.q("[data-replay]").scrollWidth<=innerWidth+1 && matchMedia("(pointer:coarse)").matches));
      await point(play);
      await shot("rotate-" + w);
    }
    await resizeDesktop();
    await mode("card");
    await select("[data-replay-speed]","2");
    await togglePaused(false);
    await until(async () => (await read()).ms > anchor.ms + 300,"clock advanced at selected rate");
    // Use a second tab in this temporary Edge process. Never fake document.hidden
    // or use focus emulation here: a real visibilitychange is the condition under test.
    const other = await send("Target.createTarget",{url:"about:blank"});
    let paused;
    try {
      await send("Target.activateTarget",{targetId:other.targetId});
      await wait(() => document.hidden && !m5.read().playing,"paused in background");
      paused = await read();
      await sleep(850);
      assert.equal((await read()).ms,paused.ms,"hidden time advanced");
    } finally {
      await send("Target.activateTarget",{targetId:tabId});
      await send("Target.closeTarget",{targetId:other.targetId});
      await send("Page.bringToFront");
    }
    await wait(() => document.visibilityState==="visible","visible again");
    await frames();
    const restored = await read();
    assert.equal(restored.playing,false);
    assert.equal(restored.ms,paused.ms);
    assert.deepEqual(restored.visibility.slice(-2),["hidden","visible"]);
    await togglePaused(false);
    await until(async () => (await read()).ms>restored.ms+100,"explicit resume");
    await togglePaused(true);
    await select("[data-replay-speed]","1");
    return {anchor,paused,restored};
  });
  await stage("end-and-restart", async () => {
    const { x,y,width } = await point("[data-replay-progress]");
    for (const type of ["mousePressed","mouseReleased"])
      await send("Input.dispatchMouseEvent",{type,x:x+width*0.46,y,button:"left",clickCount:1});
    await frames();
    const last = await read();
    assert.equal(last.date,"2025-01-09");
    assert.deepEqual(last.current,["m5-loose"]);
    await togglePaused(false);
    await wait(() => { const s=m5.read();return s.ms===s.end && !s.playing; },"auto stop");
    const ended = await read();
    await togglePaused(false);
    await togglePaused(true);
    const replay = await read();
    assert.equal(replay.date,expectedFirst);
    assert.ok(replay.ms < last.ms);
    expectAllowed(replay);
    await click("[data-replay-close]");
    await present("[data-replay]",false);
    await frames();
    assert.deepEqual(await js(snapshot),baseline,"playback changed editor or database");
    return {ended,replay};
  });
  await stage("revoke-only-source", async () => {
    await click("[data-open-replay]");
    await present(selection);
    await click(selection);
    await present(picker);
    await clear();
    await tab("album");
    await pick("album:m5-expire");
    await count(1);
    await launch();
    const initial = await read();
    assert.deepEqual(initial.current,["m5-loose"]);
    // Remove just the synthetic relation while playing. Do not delete its source
    // image or revoke its URL: the player must independently notice lost access.
    const expected = await js(async () => {
      const table=m5.db.albumAssets, key="m5-expire-m5-loose";
      const before=await table.toArray();
      const change={removedAt:"2025-01-12T00:00:00.000Z",revision:2};
      const next=before.map(r => r.id===key ? {...r,...change} : r);
      const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(next)));
      if (await table.update(key,change)!==1) throw Error("fixture unlink failed");
      return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
    });
    await wait(() => !m5.read().playing && !!m5.q(".rp-empty") && !m5.q("[data-replay-date]"),"invalidated source cleared");
    const empty = await read();
    assert.match(await js(() => m5.q(".rp-toast")?.textContent || ""),/内容已变更.*已暂停/);
    assert.deepEqual(empty.all,[]);
    assert.equal(empty.end,0);
    assert.ok(await js(() => m5.q("[data-replay-play]").disabled && !m5.q(".rp-panel")));
    await shot("revoked");
    await click("[data-replay-close]");
    await present("[data-replay]",false);
    await frames();
    const after = await js(snapshot);
    assert.deepEqual(after,{...baseline,albumAssets:expected},"only the fixture unlink may change");
    return {initial,empty,after};
  });
  await stage("line-and-focused-entry", async () => {
    await send("Page.navigate",{url:origin+"/timeline?memory=1&line=m5-line"});
    await present("[data-story-viewport]");
    await js(setup,false);
    await click('[data-story-rule="even"]');
    await click('[data-story-zoom="fit"]');
    await present('[data-story-card="m5-b"]');
    await frames();
    const view = () => js(() => {
      const {center,zoom,rule,direction} = m5.q("[data-story-viewport]").dataset;
      const cards = [...document.querySelectorAll("[data-story-card]")].map(b => {
        const {x,y} = b.getBoundingClientRect();
        return [b.dataset.storyCard,x,y];
      });
      return {line:m5.q("[data-story-line]").value,center,zoom,rule,direction,cards};
    });
    const before = await view();
    assert.equal(before.line,"m5-line");
    assert.equal(before.rule,"even");
    assert.deepEqual(before.cards.map(c=>c[0]).sort(),["m5-a","m5-b","m5-future"]);
    const saved = await js(snapshot);
    const lineTitle = async () => {
      const title = await js(() => m5.q("[data-replay] > header h2")?.textContent.trim());
      assert.match(title,/^自动回忆\s*跨年$/,"player header must retain the selected line name");
      return title;
    };
    const lineFrame = async (title,date,position) => {
      await present("[data-replay-date]");
      await frames();
      const s = await read();
      assert.ok(s.title.includes(title) && s.date===date,JSON.stringify(s));
      assert.equal(s.position.replace(/\s/g,""),position+"/2");
      assert.ok(await js(() => !m5.q("[data-replay]").textContent.includes("未到的旅行")));
      assert.ok(!s.all.includes("m5-loose"),"non-member photo from the album");
      return s;
    };
    const exit = async expected => {
      await click("[data-replay-close]");
      await present("[data-replay]",false);
      await frames();
      assert.deepEqual(await view(),expected,"line view changed on replay exit");
      assert.deepEqual(await js(snapshot),saved,"line replay changed editor or records");
    };
    await click("[data-story-play]");
    const first = await lineFrame("海岸晨光","2024-12-30",1);
    await click("[data-replay-next]");
    const last = await lineFrame("冬日归途","2025-01-02",2);
    await shot("line-last-member");
    last.sourceTitle = await lineTitle();
    await exit(before);
    await click('[data-story-card="m5-b"]');
    await present('[data-story-detail="m5-b"]');
    // getBoundingClientRect includes the temporary press/release scale. Sample the
    // resting layout on both sides of replay and keep the exact camera/card checks.
    await wait(() => {
      const card = m5.q('[data-story-card="m5-b"]');
      return !!card && !card.hasAttribute("data-lw-press") && ["none","1"].includes(getComputedStyle(card).scale);
    }, "selected card returned to its resting scale");
    const focused = await view();
    await click("[data-story-play-here]");
    const fromHere = await lineFrame("冬日归途","2025-01-02",2);
    assert.equal(fromHere.ms,last.ms,"selected event must start at the same boundary");
    await shot("line-play-here");
    fromHere.sourceTitle = await lineTitle();
    await exit(focused);
    return {before,first,last,focused,fromHere};
  });
}
async function run() {
  console.log(out);
  const response = await fetch(origin + "/timeline", { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"), "Expected a local LifeWorkshop Vite preview");
  const profile = fs.mkdtempSync(path.join(out, "lw-m5-"));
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
    if (path.dirname(profile) === out && path.basename(profile).startsWith("lw-m5-")) {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  }
}
run().catch(e => { report.errors.push(e.stack); console.error(e); }).finally(() => {
  const failed = report.stages.filter(r => !r.passed).length;
  report.exitCode = process.exitCode = failed || report.errors.length ? 1 : 0;
  console.log("M5 playback", { total: report.stages.length, failed, errors: report.errors, exitCode: report.exitCode });
  save();
});
