// Node 20: node --experimental-websocket scripts/timeline-touch-matrix-browser-smoke.cjs
// For an isolated integration preview only: append --preview-port=<loopback Vite port>.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

function target() {
  if (process.argv.length === 2) return require("./run-verified-check.cjs").browserTarget().origin;
  const port = /^--preview-port=([1-9]\d{3,4})$/.exec(process.argv[2])?.[1];
  assert.ok(process.argv.length === 3 && port && +port >= 1024 && +port <= 65535 && +port !== 5173,
    "Expected a dedicated loopback preview port (1024–65535, excluding 5173)");
  return "http://127.0.0.1:" + port;
}

const origin = target();
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-timeline-touch");
fs.mkdirSync(out, { recursive: true });
const report = { origin, environment: "CDP simulation, fresh profile, DPR 1, Asia/Shanghai", cases: [], errors: [] };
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
    if (msg.method === "Inspector.targetCrashed") report.errors.push("Renderer crashed");
    if (msg.method === "Network.loadingFailed" && !msg.params.canceled && msg.params.type === "Script") {
      report.errors.push("Module load failed: " + msg.params.errorText);
    }
    if (msg.id) pending.get(msg.id)?.(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id;
    const timeout = setTimeout(() => {
      pending.delete(key);
      reject(Error("CDP timeout: " + method));
    }, 25000);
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
  return { send, js, ws };
}

// Browser-side probe. A real pointer event is sent only after hit-testing the center.
// Reposition only a local scrollport. Never reveal a clipped element by scrolling the document.
function measure(selector, reveal) {
  const el = document.querySelector(selector);
  if (!el) return { selector, missing: true };
  if (reveal) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const style = getComputedStyle(p);
      const b = p.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (/auto|scroll/.test(style.overflowX) && p.scrollWidth > p.clientWidth)
        p.scrollLeft += (r.left + r.right - b.left - b.right) / 2;
      if (/auto|scroll/.test(style.overflowY) && (r.top < b.top || r.bottom > b.bottom))
        p.scrollTop += (r.top + r.bottom - b.top - b.bottom) / 2;
    }
  }
  const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
  const x = (left + right) / 2, y = (top + bottom) / 2;
  const hit = document.elementFromPoint(x, y);
  const fits = left >= -0.5 && top >= -0.5 && right <= innerWidth + 0.5 && bottom <= innerHeight + 0.5;
  return { selector, x, y, width, height, fits, hit: !!hit && el.contains(hit), disabled: !!el.disabled,
    blocker: hit && !el.contains(hit) ? hit.outerHTML.slice(0, 160) : undefined };
}

async function matrix({ js, send }) {
  await send("Page.bringToFront");
  await send("Runtime.enable");
  // Vite loads more than the default 250 resource entries. Keep the complete module trace.
  await send("Network.enable");
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "performance.setResourceTimingBufferSize(2000)" });
  await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
  report.browser = (await send("Browser.getVersion")).product;
  const frame = () => js(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  const waitFor = (s, present = true) => until(() => js((s, p) => !!document.querySelector(s) === p, s, present), s + " present=" + present);
  let current, touch;
  async function shot(label) {
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(out, current.name + "-" + label + ".png"), Buffer.from(data, "base64"));
  }
  async function scenario(name, fn) {
    current = { name, screens: [], probes: [] };
    report.cases.push(current);
    try {
      await fn();
      current.passed = true;
    } catch (error) {
      current.passed = false;
      current.error = error.stack;
      console.error(name, error);
      await shot("failure").catch(e => report.errors.push(e.stack));
    }
    console.log(name, current.passed ? "PASS" : "FAIL");
    save();
  }
  async function screen(width, height, coarse) {
    touch = coarse;
    const landscape = width > height;
    await send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: 5 });
    await send("Emulation.setDeviceMetricsOverride", {
      width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: touch,
      screenOrientation: { type: landscape ? "landscapePrimary" : "portraitPrimary", angle: landscape ? 90 : 0 },
    });
    await frame();
  }
  async function load() {
    // Wait for a new document, not a stale selector left over from the preceding case.
    const before = await js(() => performance.timeOrigin);
    const result = await send("Page.navigate", { url: origin + "/timeline" });
    assert.ok(!result.errorText, result.errorText);
    try {
      await until(() => js(t => performance.timeOrigin !== t && document.readyState === "complete" && !!document.querySelector("[data-timeline-page]"), before),
        "timeline mounted", 25000);
    } catch (error) {
      console.error("Page readiness", await js(() => ({
        path: location.pathname, ready: document.readyState, mounted: !!document.querySelector("#root > *"),
        resources: performance.getEntriesByType("resource").length,
        failed: performance.getEntriesByType("resource").filter(entry=>!entry.responseStatus || entry.responseStatus>=400).map(entry=>new URL(entry.name).pathname),
        last: performance.getEntriesByType("resource").slice(-3).map(entry => new URL(entry.name).pathname),
      })));
      throw error;
    }
    await js(async () => {
      const storeUrl = performance.getEntriesByType("resource").find(e => new URL(e.name).pathname === "/src/store.ts")?.name;
      if (!storeUrl) throw Error("Missing Vite page store module");
      window.readTimeline = (await import(storeUrl)).useAppStore.getState;
    });
    await until(() => js(() => readTimeline().ready), "app ready");
    await frame();
  }

  async function layout(width, height, coarse, vertical = false) {
    const expectedTouch = coarse || width <= 767;
    await waitFor(vertical ? "[data-vertical-toolbar]" : expectedTouch ? "[data-mobile-timeline-toolbar]" : "[data-canvas-toolbar]");
    await frame();
    const state = await js(() => {
      const seen = s => !!document.querySelector(s)?.getClientRects().length;
      const rect = s => document.querySelector(s)?.getBoundingClientRect().toJSON();
      return { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, angle: screen.orientation.angle,
        coarse: matchMedia("(pointer: coarse)").matches, fine: matchMedia("(pointer: fine)").matches,
        shell: seen(".app-shell[data-touch-ui=true]"), mobile: seen("[data-mobile-timeline-toolbar]"),
        desktop: seen("[data-canvas-toolbar]"), bottom: seen("[data-mobile-bottom-nav]"),
        vertical: seen("[data-vertical-toolbar]"), orientation: readTimeline().timelineOrientation,
        bounds: rect("[data-timeline-viewport], [data-vertical-timeline]"), nav: rect("[data-mobile-bottom-nav]"),
        modal: seen('[data-event-entry]') || seen('[data-mobile-timeline-tools]'),
        docWidth: document.documentElement.scrollWidth, scrollX, scrollY };
    });
    current.screens.push(state);
    assert.deepEqual([state.w, state.h, state.dpr, state.angle], [width, height, 1, width > height ? 90 : 0]);
    assert.deepEqual([state.coarse, state.fine, state.shell], [coarse, !coarse, coarse]);
    assert.deepEqual([state.vertical, state.mobile, state.desktop], [vertical, !vertical && expectedTouch, !vertical && !expectedTouch]);
    assert.equal(state.orientation, vertical ? "vertical" : "horizontal");
    const usesDock = expectedTouch;
    assert.equal(state.bottom, !usesDock && (coarse || width < 768), "the touch rail owns navigation in both orientations");
    if (usesDock) {
      const btn = await js(measure, "[data-dock-toggle]", false);
      assert.ok(btn.width >= 44 && btn.height >= 44 && btn.fits && btn.hit===!state.modal, "rail navigation accessible only outside dialogs");
      if(!state.modal){
        await tap("[data-dock-toggle]",false);
        await probe("[data-mobile-menu]",false);
      }
    }
    assert.ok(state.bounds.width > 0 && state.bounds.height > 0, "empty timeline");
    if (usesDock) {
      assert.ok(state.bounds.height>=height*.85 && state.bounds.left<=1, "canvas uses full left side and height");
    } else {
      assert.ok(state.bounds.bottom <= (state.bottom ? state.nav.top : height) + 0.5, "bottom navigation covers timeline");
    }
    if(state.bottom || (usesDock && !state.modal)) for(const path of ["/","/journal","/timeline"]) {
      const item = await js(measure,'[data-mobile-bottom-item="'+path+'"]',false);
      assert.ok(item.width>=44 && item.height>=44 && item.fits,"primary nav bounds "+path+" "+JSON.stringify(item));
      assert.equal(item.hit,!state.modal,"navigation must be blocked only during draft/settings dialogs "+JSON.stringify(item));
    }
    if(usesDock && !state.modal) await tap("[data-dock-toggle]",false);
    assert.deepEqual([state.docWidth, state.scrollX, state.scrollY], [width, 0, 0]);
  }

  async function probe(selector, reveal = true) {
    if (reveal) { await js(measure, selector, true); await frame(); }
    const p = await js(measure, selector, false);
    current.probes.push(p);
    assert.ok(p.hit && !p.disabled && p.fits && p.width > 0 && p.height > 0, "unreachable: " + JSON.stringify(p));
    return p;
  }
  const dispatch = (type, touchPoints) => send("Input.dispatchTouchEvent", { type, touchPoints });
  async function press({ x, y }) {
    if (touch) {
      await dispatch("touchStart", [{ x, y }]);
      await dispatch("touchEnd", []);
    } else {
      for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await frame();
  }
  const tap = async (selector, reveal = true) => press(await probe(selector, reveal));
  const key = async (key, code) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code });
    await frame();
  };
  const toHorizontal = "[data-timeline-orientation-control] button:last-child";
  const settings = "[data-mobile-tools-toggle]";
  const title = '[data-event-entry] input[maxlength="60"]';
  async function verticalTools() {
    await probe("[data-vertical-open-card-library]", false);
    await tap("[data-vertical-filter]");
    await waitFor(".vertical-filters");
    await probe(".vertical-filters [data-manage-timeline-views]");
    await tap("[data-vertical-filter]");
    await waitFor(".vertical-filters", false);
    await probe(toHorizontal, false);
  }
  async function verticalAdd() {
    // Deliberately press the physical center even when covered. Record what received
    // the input, then require BOTH the correct hit and the editor opening.
    const add = await js(measure, "[data-vertical-add-event]", false);
    const library = await probe("[data-vertical-open-card-library]", false);
    const nav = await js(measure, '[data-timeline-navigator="vertical"]', false);
    current.probes.push(add, nav);
    assert.ok(add.fits && !add.disabled && add.width > 0 && add.height > 0, JSON.stringify(add));
    await press(add);
    if (add.hit) await waitFor(title);
    current.editorOpened = await js(() => !!document.querySelector("[data-event-entry]"));
    if (current.editorOpened) {
      await key("Escape", 27);
      await waitFor("[data-event-entry]", false);
    }
    assert.ok(add.hit && current.editorOpened, "quick add intercepted: " + JSON.stringify(add));
    const portraitRail = await js(() => innerHeight >= innerWidth && !!document.querySelector("[data-timeline-rail]"));
    if (portraitRail) {
      assert.ok(Math.abs(library.x - add.x) < 1, "quick add and material box use the same right column");
      assert.ok(add.y + add.height / 2 <= library.y - library.height / 2, "library overlaps quick add");
      if (!nav.missing) {
        assert.ok(Math.abs(nav.x - add.x) < 1, "navigator shares the action column");
        assert.ok(library.y + library.height / 2 <= nav.y - nav.height / 2, "navigator overlaps actions");
      }
    } else {
      assert.ok(library.x + library.width / 2 <= add.x - add.width / 2, "library overlaps quick add");
      if (!nav.missing) assert.ok(add.x + add.width / 2 <= nav.x - nav.width / 2, "navigator overlaps quick add");
    }
  }
  async function tools(mobile) {
    const toggle = mobile ? settings : '[data-canvas-toolbar] [title="画布设置"]';
    const panel = mobile ? "[data-mobile-timeline-tools]" : '[data-canvas-toolbar] .canvas-menu';
    if (mobile) {
      const button = '[data-mobile-mode="edit"]';
      assert.equal(await js(() => document.querySelectorAll("[data-mobile-enter-showcase]").length), 1);
      assert.equal(await js(() => document.querySelectorAll('[data-mobile-mode="browse"]').length), 0);
      for (const editing of [true, false]) {
        await tap(button);
        await waitFor(button + '[aria-pressed="' + editing + '"]');
        assert.equal(await js(() => document.querySelector('[data-mobile-mode="edit"]').textContent.trim()), editing ? "完成" : "编辑");
      }
    }
    await tap(toggle);
    await waitFor(panel);
    await probe(mobile ? '[data-mobile-orientation="vertical"]' : "[data-timeline-orientation-control] button:first-child");
    if (mobile) {
      await tap('[data-settings-section="外观"]');
      await waitFor('[data-mobile-zoom="in"]');
    } else {
      await tap(toggle);
      await waitFor(panel, false);
    }
    const toolbar = mobile ? panel : "[data-floating-zoom]";
    const zoom = () => js(() => readTimeline().camera.zoom);
    const initial = await zoom();
    await tap(toolbar + ' [title="放大"]');
    await until(async () => (await zoom()) > initial, "zoom in");
    await tap(toolbar + ' [title="缩小"]');
    await until(async () => Math.abs((await zoom()) / initial - 1) < 0.001, "zoom out restores scale");
    if (mobile) {
      await tap('[aria-label="关闭时间线设置"]');
      await waitFor(panel, false);
    }
    const overview = mobile ? "[data-mobile-enter-overview]" : "[data-enter-overview]";
    if(await js(()=>!!document.querySelector('[data-dock-toggle]')))await tap('[data-dock-toggle]');
    await tap(overview);
    await waitFor('[data-canvas-mode="overview"]');
    await tap("[data-mode-exit]");
    await waitFor('[data-canvas-mode="edit"]');
    await probe(mobile ? "[data-mobile-enter-showcase]" : "[data-enter-showcase]");
    if (mobile) await probe("[data-mobile-open-card-library]");
  }
  async function draft(mobile, rotate = false) {
    const add = mobile ? "[data-mobile-add-event]" : "[data-canvas-toolbar] .canvas-actions > button:last-child";
    const count = await js(() => readTimeline().events.length);
    await tap(add);
    await waitFor(title);
    await tap(title);
    const text = "旋转测试 2026";
    await send("Input.insertText", { text });
    const checkFocus = async () => {
      const result = await js(s => {
        const input = document.querySelector(s);
        return [document.activeElement === input, input?.value, input?.selectionStart, input?.selectionEnd];
      }, title);
      current.focus = result;
      assert.deepEqual(result, [true, text, text.length, text.length], "focused draft and caret");
    };
    await checkFocus();
    if (rotate) {
      for (const [w,h] of [[844,390],[390,844]]) {
        await screen(w,h,true);
        await layout(w,h,true);
        await checkFocus();
        await shot("draft-" + w);
        await probe(title);
        await probe('[data-event-entry] button[type="submit"]', false);
      }
    }
    await key("Tab", 9);
    assert.ok(await js(s => document.activeElement !== document.querySelector(s) &&
      !!document.activeElement.closest("[data-event-entry]"), title), "Tab leaves dialog or stalls");
    await key("Escape", 27);
    await waitFor("[data-event-entry]", false);
    await frame();
    assert.equal(await js(() => readTimeline().events.length), count, "Escape created an event");
    await probe(add);
  }

  // Before changing the saved orientation, independently verify the defaults on both sides.
  for (const coarse of [false, true]) {
    for (const w of [767, 768]) {
      await scenario("initial-" + w + (coarse ? "-touch" : "-mouse"), async () => {
        await screen(w, 900, coarse);
        await load();
        await layout(w, 900, coarse, w < 768);
        await shot("default");
        if (w < 768) await verticalTools();
      });
      if (w < 768) await scenario("add-" + w + (coarse ? "-touch" : "-mouse"), verticalAdd);
    }
  }
  await scenario("phone-vertical", async () => {
    await screen(390, 844, true);
    await load();
    await layout(390, 844, true, true);
    await shot("default");
    await verticalTools();
  });
  await scenario("add-390-touch", verticalAdd);
  await scenario("persist-horizontal", async () => {
    await tap(toHorizontal, false);
    await layout(390, 844, true);
    await load();
    await layout(390, 844, true);
  });

  const devices = [[640,950,true],[390,844,true],[844,390,true],[767,900,false],[768,900,false],
    [767,900,true],[768,900,true],[820,1180,true],[1024,768,true],[1440,900,true],[1440,900,false]];
  for (const [w,h,coarse] of devices) {
    const label = w + "x" + h + (coarse ? "-touch" : "-mouse");
    const mobile = coarse || w <= 767;
    await scenario(label, async () => {
      await screen(w,h,coarse);
      await load();
      await layout(w,h,coarse);
      await shot("toolbar");
      await tools(mobile);
      await layout(w,h,coarse);
    });
    await scenario(label + "-entry", async () => {
      if (!report.cases.at(-2).passed) await load();
      await draft(mobile, w === 390);
    });
  }

  await scenario("landscape-controls", async () => {
    for (const [width, height] of [[568,320], [844,390], [1067,480], [924,580]]) {
      await screen(width, height, true);
      await load();
      await layout(width, height, true);
      for (const selector of [settings, "[data-mobile-enter-showcase]", "[data-mobile-add-event]", "[data-mobile-open-card-library]"]) {
        const hit = await probe(selector, false);
        assert.ok(hit.width >= 44 && hit.height >= 44, "touch size: " + selector);
      }
      for (const show of [false,true]) {
        if (show) {
          await tap("[data-mobile-enter-showcase]");
          await waitFor("[data-showcase-bar]");
        }
        await frame();
        assert.ok(await js(presenting => {
          const rect = s => document.querySelector(s).getBoundingClientRect();
          const rail = rect(presenting ? "[data-showcase-bar]" : "[data-mobile-timeline-toolbar]");
          const canvas = rect("[data-timeline-viewport]");
          return rail.height > rail.width && rect("[data-timeline-position]").height===0 &&
            canvas.left<=1 && canvas.right<=rail.left+1 && canvas.width>=innerWidth*.8 &&
            canvas.height>=innerHeight-1 && rail.right<=innerWidth+1;
        }, show), "full height timeline with one right rail");
        await tap("[data-dock-toggle]");
        await probe("[data-jump-date]", false);
        await tap("[data-dock-toggle]");
      }
      await tap("[data-exit-showcase]");
      await waitFor("[data-mobile-timeline-toolbar]");
      assert.equal(await js(() => new URLSearchParams(location.search).has("mode")), false);
    }
  });
  await scenario("live-rotation", async () => {
    await screen(390,844,true);
    await load();
    await tap('[data-mobile-mode="edit"]');
    await tap(settings);
    await waitFor("[data-mobile-timeline-tools]");
    for (const [w,h] of [[844,390],[390,844]]) {
      await screen(w,h,true);
      await layout(w,h,true);
      await waitFor('[data-mobile-mode="edit"][aria-pressed="true"]');
      await shot("tools-" + w);
      await probe('[data-mobile-orientation="vertical"]');
      await probe('[aria-label="关闭时间线设置"]');
    }
    await tap('[data-mobile-orientation="vertical"]');
    await layout(390,844,true,true);
    await screen(844,390,true);
    await layout(844,390,true,true);
    await verticalTools();
    await screen(390,844,true);
    await layout(390,844,true,true);
    await screen(844,390,true);
    await load();
    await layout(844,390,true,true);
  });
  await scenario("add-844-rotated", verticalAdd);
  // End the live-rotation document before the cold tablet entries. Retain the same
  // profile and require the vertical orientation to survive a complete unload.
  const unloaded = await send("Page.navigate", { url: "about:blank" });
  assert.ok(!unloaded.errorText, unloaded.errorText);
  await until(() => js(() => location.href === "about:blank" && document.readyState === "complete"), "rotation document unloaded");
  for (const [w,h,coarse] of [[768,900,true],[820,1180,true],[1024,768,true],[1440,900,true],[1440,900,false]]) {
    await scenario("add-" + w + (coarse ? "-touch" : "-mouse"), async () => {
      await screen(w,h,coarse);
      await load();
      await layout(w,h,coarse,true);
      await verticalAdd();
    });
  }
  await scenario("mobile-settings-return", async () => {
    await screen(667,320,true);
    await load();
    await tap("[data-dock-toggle]");
    await tap("[data-mobile-menu]");
    const settingsLink = '[data-mobile-nav] a[href="/settings"]';
    await waitFor(settingsLink);
    // The drawer translates from off-screen. Verify the resting link without relaxing its hit/viewport checks.
    await js(() => Promise.all(document.querySelector("[data-mobile-nav] > aside").getAnimations()
      .map(animation=>animation.finished)).then(()=>true));
    assert.equal(await js(() => document.querySelectorAll('[data-mobile-nav] a:is([href="/backup"],[href="/download"],[href="/sync"])').length), 0);
    await tap(settingsLink, false);
    await waitFor("[data-settings-page]");
    await screen(390,844,true);
    for (const id of ["sync","backup","download"]) {
      await tap('[data-setting="' + id + '"]');
      await waitFor('[aria-label="返回设置"]');
      assert.equal(await js(() => location.pathname), "/" + id);
      await tap('[aria-label="返回设置"]');
      await waitFor("[data-settings-page]");
    }
    await js(() => history.back());
    await waitFor("[data-timeline-page]");
  });
}

async function run() {
  console.log(out);
  const response = await fetch(origin + "/timeline", { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"), "Expected a local LifeWorkshop Vite preview");
  const profile = fs.mkdtempSync(path.join(out, "lw-k04-"));
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let client;
  try {
    await new Promise((resolve, reject) => { edge.once("error", reject); edge.once("spawn", resolve); });
    client = await connect(profile);
    await matrix(client);
  } finally {
    if (client) {
      await client.send("Browser.close").catch(e => report.errors.push(e.message));
      client.ws.close();
    }
    await sleep(650);
    if (edge.exitCode === null) edge.kill();
    if (path.dirname(profile) === out && path.basename(profile).startsWith("lw-k04-")) {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}
run().catch(e => { report.errors.push(e.stack); console.error(e); }).finally(() => {
  const failed = report.cases.filter(r => !r.passed).length;
  report.exitCode = process.exitCode = failed || report.errors.length ? 1 : 0;
  console.log("Timeline touch matrix", { total: report.cases.length, failed, errors: report.errors, exitCode: report.exitCode });
  save();
});
