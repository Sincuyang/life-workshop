const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const values = new Map();
global.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v) };
let now = Date.UTC(2026, 0, 1);
Date.now = () => now;
function load(file, modules = {}) {
  const exports = {};
  const code = ts.transpile(fs.readFileSync("src/sync/"+file, "utf8"), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020
  });
  new Function("exports","require",code)(exports,name => modules[name]);
  return exports;
}
const schedule = load("schedule.ts");
let tick, calls = 0, conflict = false, restorePaused = false;
global.window = { setInterval: fn => { tick = fn; }, setTimeout() {}, addEventListener() {} };
global.document = { visibilityState: "visible", addEventListener() {} };
Object.defineProperty(global, "navigator", { value: { onLine: true }, configurable: true });
const runtime = load("CloudSyncRuntime.tsx", {
  react: { useEffect: fn => fn() },
  "./schedule": schedule,
  "../lib/portableWorkspace": { restorePaused: () => restorePaused },
  "./cloudflare": {
    loadCloudflareSyncConfig: () => ({}),
    loadLastCloudflareSyncResult: () => conflict ? { status:"conflict" } : null,
    syncCloudflare: async () => { calls++; schedule.deferAutoSync(); },
  }
});
async function test() {
  runtime.CloudSyncRuntime({ ready:true });
  for (let i=0; i<1440; i++) {
    tick(); await Promise.resolve(); await Promise.resolve(); tick();
    now += 60000;
  }
  assert.equal(calls,48);
  document.visibilityState="hidden"; tick();
  document.visibilityState="visible"; navigator.onLine=false; tick();
  navigator.onLine=true; conflict=true; tick(); conflict=false;
  schedule.setManualOnly(true); tick(); assert.equal(calls,48);
  schedule.setManualOnly(false);
  assert.equal(schedule.autoSyncDue(),true);
  assert.equal(schedule.pauseOnLimit(401,"unauthorized",null),"");
  assert.match(schedule.pauseOnLimit(429,"","7200"),/限流/);
  now+=3600000; assert.equal(load("schedule.ts").autoSyncDue(),false);
  now+=3600000; assert.equal(schedule.autoSyncDue(),true);
  schedule.pauseOnLimit(500,"KV put() limit exceeded for the day",null);
  now+=21*3600000; assert.equal(schedule.autoSyncDue(),false);
  now+=3600000; assert.equal(schedule.autoSyncDue(),true);
  // The legacy checkout predates portable restores. For a candidate carrying
  // that module, an otherwise due tick must block until explicit confirmation.
  if (fs.existsSync("src/lib/portableWorkspace.ts")) {
    restorePaused = true;
    tick();
    assert.equal(calls,48,"no automatic request while restoration is paused");
    assert.equal(schedule.autoSyncDue(),true,"blocked ticks must not advance the clock");
    restorePaused = false;
    tick();
    assert.equal(calls,49,"resume the due request after confirmation");
    tick();
    assert.equal(calls,49,"one restoration acknowledgment cannot double-dispatch");
    console.log("Restore pause and explicit resume passed");
  }
  console.log("48 automatic runs/day, visibility, manual mode, conflicts and cooldown passed");
}
test().catch(e=>{console.error(e);process.exitCode=1;});
