// Node 20: node --experimental-websocket scripts/theme-media-capacity-regression.cjs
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
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-theme-media");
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
    if (msg.method === "Inspector.targetCrashed") report.errors.push("Renderer crashed");
    if (msg.id) pending.get(msg.id)?.(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id;
    const timeout = setTimeout(() => {
      pending.delete(key);
      reject(Error("CDP timeout: " + method));
    }, 90000);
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


// Runs entirely inside the disposable browser. Import the modules already mounted
// by Vite, including their update query strings, to share the page's real store.
async function setup() {
  const source = p => performance.getEntriesByType("resource").find(e => new URL(e.name).pathname === p)?.name || p;
  const { db } = await import(source("/src/db.ts"));
  const { useAppStore } = await import(source("/src/store.ts"));
  const { readMedia } = await import(source("/src/pages/StudioTools.tsx"));
  const { skin, readBoard, blueprint } = await import(source("/src/lib/studio.ts"));
  const sync = await import(source("/src/sync/payload.ts"));
  const cloud = await import(source("/src/sync/cloudflare.ts"));
  const backup = await import(source("/src/backup.ts"));
  const key = "studio.v1." + useAppStore.getState().activeCollectionId;
  const check = (ok, label) => { if (!ok) throw Error(label); };
  check(useAppStore.getState().ready && key.length > 10 && !cloud.loadCloudflareSyncConfig(), "expected clean Studio context");
  const row = () => db.settings.get(key);
  const wait = async (test, label) => {
    const deadline = performance.now() + 10000;
    do {
      if (await test()) return;
      await new Promise(resolve => setTimeout(resolve, 80));
    } while (performance.now() < deadline);
    throw Error("Timeout: " + label + " / " + document.querySelector('[role="status"]')?.innerText);
  };
  const rejects = async (fn, pattern) => {
    try { await fn(); } catch (error) {
      check(pattern.test(error.message), "unexpected rejection: " + error.message);
      return error.message;
    }
    throw Error("Expected rejection: " + pattern);
  };
  const card = id => ({ id, title: "容量验证🎬", icon: "◆", date: "2026-12-01", note: "", size: 1, x: 0, y: 0 });
  const board = { id: "k08", name: "容量验证-ABCD", mode: "自由画布", style: skin(0), cards: [card("movie")], wires: [] };
  const playback = async video => {
    video.muted = true;
    video.playsInline = true;
    try {
      await video.play();
      await wait(() => video.currentTime >= 0.12 && video.readyState >= 2, "advancing decoded WebM");
      const output = document.createElement("canvas");
      output.width = 32; output.height = 18;
      const context = output.getContext("2d");
      context.drawImage(video, 0, 0, 32, 18);
      const pixels = context.getImageData(0, 0, 32, 18).data;
      const lit = pixels.filter((v, i) => i % 4 !== 3 && v > 48).length;
      check(!video.error && video.videoWidth === 320 && video.videoHeight === 180 && lit > 200, "invalid decoded frames");
      return { time: video.currentTime, width: video.videoWidth, height: video.videoHeight, lit };
    } finally { video.pause(); }
  };
  window.k8 = { db, key, readMedia, readBoard, blueprint, sync, cloud, backup, check, row, wait, rejects,
    card, board, playback, limit: 8 * 1024 * 1024, near: 3749000 };
}

// Generate a short, silent animation, then append a standard EBML Void element.
// This tests exact file sizes and actual playback, not sustained high-bitrate decode.
async function videoLimits() {
  const { check, rejects, playback, readMedia, limit, near } = k8;
  const canvas = document.createElement("canvas");
  canvas.width = 320; canvas.height = 180;
  const ctx = canvas.getContext("2d"), stream = canvas.captureStream(20);
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onerror = e => reject(e.error);
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });
  try {
    recorder.start();
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = "#457a81"; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = "#fcaf60"; ctx.fillRect(8 + i * 13, 60, 50, 55);
      await new Promise(resolve => setTimeout(resolve, 55));
    }
    recorder.stop();
  } finally { stream.getTracks().forEach(t => t.stop()); }
  const clip = await done;
  check(clip.size > 0 && clip.size < 1000000, "unexpected recording size");
  k8.file = size => {
    const count = size - clip.size - 5;
    const header = new Uint8Array([0xec, 0x10, count >> 16, count >> 8, count]);
    return new File([clip, header, new Uint8Array(count)], "k08.webm", { type: "video/webm" });
  };
  const sizes = [];
  for (const size of [limit - 1, limit, near]) {
    const file = k8.file(size);
    const url = await readMedia(file, true);
    const prefix = "data:video/webm;base64,";
    check(file.size === size && url.startsWith(prefix) && url.length === prefix.length + 4 * Math.ceil(size / 3), "video read truncated");
    const video = document.createElement("video");
    video.src = url;
    sizes.push({ bytes: size, chars: url.length, playback: await playback(video) });
    video.removeAttribute("src"); video.load();
    if (size === limit) k8.full = url;
    if (size === near) k8.small = url;
  }
  const rejected = [];
  for (const file of [k8.file(limit + 1), new File([], "empty.webm", { type: "video/webm" }),
    new File([clip], "wrong.webm", { type: "application/octet-stream" })]) {
    rejected.push({ bytes: file.size, type: file.type, message: await rejects(() => readMedia(file, true), /8 MB/) });
  }
  return { recordedBytes: clip.size, sizes, rejected };
}

async function blueprintLimits() {
  const { board, card, full, check, rejects, blueprint, readBoard } = k8;
  const template = blueprint({ ...board, cards: [{ ...card("one"), video: full }, { ...card("two"), video: full }] });
  const bytes = value => new TextEncoder().encode(value).length;
  const padding = 24000000 - bytes(JSON.stringify(template));
  template.cards[0].note = "x".repeat(padding);
  const text = JSON.stringify(template);
  check(bytes(text) === 24000000 && text.length < 24000000, "UTF-8 boundary fixture");
  const parsed = readBoard(text);
  check(parsed.cards.length === 2 && parsed.cards.every(c => c.video === full) &&
    parsed.cards[0].note === template.cards[0].note, "24 MB import lost media or text");
  const refusal = await rejects(() => readBoard(text + " "), /24 MB/);
  const old = readBoard(JSON.stringify(blueprint(board)));
  check(old.cards[0].title === board.cards[0].title && old.cards[0].video === undefined, "v1 card without video");
  return { importedBytes: bytes(text), utf16: text.length, rejectedBytes: bytes(text + " "), refusal, media: parsed.cards.length };
}

async function prepareSyncBoundary() {
  const { board, key, row, db, sync, small, check } = k8;
  check(sync.SYNC_RECORD_CHAR_LIMIT === 5000000 && !(await row()), "unexpected sync limit or pre-existing Studio data");
  const movie = board.cards[0];
  movie.video = small;
  const record = { key, value: [board] };
  movie.note = "文".repeat(5000000 - sync.syncRecordLength(record));
  const exact = sync.checkSyncRecordSave(key, [board], 0);
  const bytes = new TextEncoder().encode(sync.stableStringify(record)).length;
  check(exact.allowed && !exact.overLimit && exact.chars === 5000000 && bytes > exact.chars, "5M UTF-16 acceptance");
  movie.note += "x";
  const over = sync.checkSyncRecordSave(key, [board], 5000000);
  check(!over.allowed && over.overLimit && over.chars === 5000001, "5M+1 rejection");
  movie.note = movie.note.slice(0, -1);
  delete movie.video;
  // Seed only a small text board. The app's actual file input must save the video.
  await db.settings.put(record);
  return { exact, over, bytes, initialChars: sync.syncRecordLength(await row()) };
}

async function upload() {
  const { row, key, file, near, limit, small, wait, check, sync, playback } = k8;
  const choose = size => {
    const input = document.querySelector('aside input[accept^="video/"]');
    const transfer = new DataTransfer();
    transfer.items.add(file(size));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const status = () => document.querySelector('[role="status"]')?.innerText || "";
  choose(near);
  await wait(async () => document.querySelector("aside video") && (await row()).value[0].cards[0].video === small, "exact record saved");
  const exact = await row();
  check(sync.syncRecordLength(exact) === 5000000 && exact.key === key, "exact record length in IndexedDB");
  const played = await playback(document.querySelector("aside video"));
  choose(limit + 1);
  await wait(() => status().includes("8 MB"), "8 MiB + 1 rejected by Studio");
  const uploadRejected = status();
  choose(limit);
  await wait(() => status().includes("本次改动未保存") && status().includes("5,000,000"), "8 MiB blocked by sync guard");
  check(sync.stableStringify(await row()) === sync.stableStringify(exact), "oversized upload altered saved media");
  check(document.querySelector("aside video").src === small, "rejected attachment replaced playable video");
  return { saved: 5000000, played, uploadRejected, syncRejected: status() };
}

// Represent a row saved before the per-record guard existed. This is fixture
// construction in the new profile only, never a production import or save path.
async function legacyFixture() {
  const { row, card, key, db, check, sync, full, readMedia, file } = k8;
  const exact = await row();
  check(sync.syncRecordLength(exact) === 5000000, "expected boundary upload");
  const project = exact.value[0];
  project.cards[0].video = full;
  project.cards.push({ ...card("keep"), x: 300, video: await readMedia(file(1000000), true) });
  const chars = sync.syncRecordLength(exact);
  check(chars > 5000000 && !sync.checkSyncRecordSave(key, exact.value, chars).allowed &&
    sync.checkSyncRecordSave(key, exact.value, chars + 1).allowed, "strict legacy shrink rule");
  await db.settings.put(exact);
  return { chars, files: project.cards.length };
}

async function syncPreflight() {
  const { row, key, cloud, check, rejects, sync } = k8;
  const calls = [];
  const original = window.fetch;
  window.fetch = async () => { calls.push("blocked"); throw Error("unexpected fetch during preflight"); };
  try {
    cloud.saveCloudflareSyncConfig(location.origin + "/isolated-k08", "synthetic-only");
    const baseline = localStorage.getItem(cloud.CLOUDFLARE_SYNC_BASELINE_KEY);
    const message = await rejects(() => cloud.syncCloudflare(), /5,000,000/);
    check(message.includes(key) && calls.length === 0, "sync guard must stop before any request");
    check(baseline === localStorage.getItem(cloud.CLOUDFLARE_SYNC_BASELINE_KEY), "sync baseline advanced");
    return { chars: sync.syncRecordLength(await row()), requests: calls.length, baselineUnchanged: true, message };
  } finally {
    cloud.clearCloudflareSyncConfig();
    window.fetch = original;
  }
}

async function backupRestore() {
  const { db, key, row, backup, check, sync, rejects } = k8;
  const before = await row();
  const chars = sync.syncRecordLength(before);
  check(chars > 5000000 && before.value[0].id === "k08", "missing synthetic oversized project");
  const { text } = await backup.createBackup();
  const image = await backup.inspectBackupText(text);
  check(image.formatVersion === 7 && image.payload.settings.find(r => r.key === key)?.value[0].cards[0].video ===
    before.value[0].cards[0].video, "invalid v7 export");
  const damage = text.replace("容量验证-ABCD", "容量验证-XBCD");
  check(damage !== text, "backup tamper fixture");
  const refused = await rejects(() => backup.inspectBackupText(damage), /校验|摘要/);
  await backup.restoreBackup(image, "merge");
  const copies = (await db.settings.where("key").startsWith("studio.v1.").toArray())
    .filter(r => r.key !== key && r.value[0]?.id === "k08");
  const same = (a,b) => a.value[0].cards.length === b.value[0].cards.length &&
    a.value[0].cards.every((c,i) => c.video === b.value[0].cards[i].video && c.title === b.value[0].cards[i].title);
  check(copies.length === 1 && same(copies[0], before) && same(await row(), before), "merge lost original or copied media");
  // Make the original observably different before replace in this disposable DB.
  await db.settings.put({ key, value: [] });
  await backup.restoreBackup(image, "replace");
  check(!(await db.settings.get(copies[0].key)) && sync.stableStringify(await row()) === sync.stableStringify(before),
    "replace did not reproduce the exact original Studio record");
  return { version: image.formatVersion, bytes: new Blob([text]).size, chars, refused, restored: ["merge", "replace"] };
}

async function shrink() {
  const { row, check, wait, sync, playback } = k8;
  const name = document.querySelector('[aria-label="作品名"]');
  const status = () => document.querySelector('[role="status"]')?.innerText || "";
  const set = value => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(name, value);
    name.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const before = await row(), original = name.value;
  const sizes = [sync.syncRecordLength(before)];
  const played = await playback(document.querySelector("aside video"));
  check(sizes[0] > 5000000 && before.value[0].cards[0].video === document.querySelector("aside video").src,
    "reopened legacy movie mismatch");
  for (const attempt of [original + "X", original.slice(0,-1) + "X"]) {
    set(attempt);
    await wait(() => status().includes("本次改动未保存") && name.value === original, "legacy growth or equal edit rollback");
    check(sync.stableStringify(before) === sync.stableStringify(await row()), "rejected legacy edit broke IndexedDB");
  }
  for (const n of [1, 2]) {
    const next = original.slice(0, -n);
    set(next);
    await wait(async () => (await row()).value[0].name === next && status().includes("已保存这次精简"), "partial shrink saved");
    const size = sync.syncRecordLength(await row());
    check(size === sizes[0] - n && size > 5000000, "wrong partial shrink size");
    sizes.push(size);
  }
  const remove = Array.from(document.querySelectorAll("aside button")).find(b => b.textContent === "移除视频");
  check(!!remove, "missing remove video");
  remove.click();
  await wait(async () => !(await row()).value[0].cards[0].video, "remove oversized movie");
  const after = await row();
  sizes.push(sync.syncRecordLength(after));
  check(sizes.at(-1) < 5000000 && after.value[0].cards[1].video === before.value[0].cards[1].video, "recovery damaged second video");
  set(original);
  await wait(async () => (await row()).value[0].name === original, "normal edits after recovery");
  return { played, sizes, rejected: ["growth", "equal"], normalSave: true };
}

async function test({ js, send }) {
  await send("Page.bringToFront");
  await send("Runtime.enable");
  await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  report.browser = (await send("Browser.getVersion")).product;
  async function task(name, fn) {
    const stage = { name, heapBefore: await send("Runtime.getHeapUsage") };
    report.stages.push(stage);
    const start = Date.now();
    try {
      stage.result = await fn();
      stage.passed = true;
      console.log(name, JSON.stringify(stage.result));
    } catch (e) {
      stage.passed = false;
      stage.error = e.stack;
      const shot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
      if (shot) fs.writeFileSync(path.join(out, name + "-failure.png"), Buffer.from(shot.data, "base64"));
      throw e;
    } finally {
      stage.elapsedMs = Date.now() - start;
      stage.heapAfter = await send("Runtime.getHeapUsage").catch(() => null);
      save();
    }
  }
  async function visit() {
    const before = await js(() => performance.timeOrigin);
    const result = await send("Page.navigate", { url: origin + "/studio" });
    assert.ok(!result.errorText, result.errorText);
    await until(() => js(t => performance.timeOrigin !== t && !!document.querySelector(".boards"), before),
      "Studio lobby", 25000);
    await js(setup);
    return { route: "/studio", temporaryProfile: true };
  }
  async function open(id = "movie") {
    await until(() => js(() => !!document.querySelector(".work button")), "Studio fixture visible");
    await js(() => document.querySelector(".work button").click());
    await until(() => js(() => !!document.querySelector("[data-scene]")), "editor opened");
    await js(id => document.querySelector('[data-leaf="' + id + '"]').focus(), id);
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await until(() => js(() => !!document.querySelector('aside input[accept^="video/"]')), "card media panel");
  }

  await task("isolated-studio", visit);
  await task("webm-limits", () => js(videoLimits));
  await task("blueprint-v1", () => js(blueprintLimits));
  await task("payload-boundary", () => js(prepareSyncBoundary));
  await task("studio-upload", async () => { await open(); return js(upload); });
  await task("legacy-fixture", () => js(legacyFixture));
  await task("sync-preflight", () => js(syncPreflight));
  await task("backup-v7", () => js(backupRestore));
  await task("legacy-shrink", async () => {
    await visit();
    await until(() => js(() => document.querySelector('[role="status"]')?.innerText.includes("5,000,000")), "legacy warning");
    await open();
    return js(shrink);
  });
  await task("reload-after-recovery", async () => {
    await visit();
    await open("keep");
    return js(async () => {
      const row = await k8.row();
      k8.check(!row.value[0].cards[0].video && row.value[0].cards[1].video === document.querySelector("aside video").src,
        "reloaded video mismatch");
      return { chars: k8.sync.syncRecordLength(row), played: await k8.playback(document.querySelector("aside video")) };
    });
  });
}
async function run() {
  console.log(out);
  const response = await fetch(origin + "/studio", { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"), "Expected a local LifeWorkshop Vite preview");
  const profile = fs.mkdtempSync(path.join(out, "lw-k08-"));
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-networking",
    "--disable-background-mode", "--disable-breakpad", "--disable-crash-reporter",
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
    const exited = () => edge.exitCode !== null || edge.signalCode !== null;
    if (edge.pid && !exited()) {
      try { await until(exited, "Edge shutdown", 10000); }
      catch (error) {
        edge.kill();
        report.errors.push(error.message);
      }
    }
    if (path.dirname(profile) === out && path.basename(profile).startsWith("lw-k08-")) {
      // On Windows the child crash reporter may still hold its file briefly after Edge exits.
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  }
}
run().catch(e => { report.errors.push(e.stack); console.error(e); }).finally(() => {
  const failed = report.stages.filter(r => !r.passed).length;
  report.largestSampledHeapBytes = Math.max(0, ...report.stages.flatMap(s =>
    [s.heapBefore?.usedSize || 0, s.heapAfter?.usedSize || 0]));
  report.exitCode = process.exitCode = failed || report.errors.length ? 1 : 0;
  console.log("Theme media capacity", { total: report.stages.length, failed, errors: report.errors, exitCode: report.exitCode });
  save();
});
