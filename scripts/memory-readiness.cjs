// M6 validation in a complete integration checkout. Unit suites by default.
// Add --browser, --scale or --soak for isolated Edge runs against LW_TEST_PORT.
// Each invocation keeps its own logs. A green process is not a release decision.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname,"..");
const flags = new Set(process.argv.slice(2));
for (const flag of flags) {
  if (!["--browser","--scale","--soak"].includes(flag)) throw Error("Unknown switch " + flag);
}
const results = path.join(root,"artifacts","test-results");
fs.mkdirSync(results,{recursive:true});
const out = fs.mkdtempSync(path.join(results,Date.now()+"-memory-readiness-"));
const tests = [];
function add(group, cases, ...names) {
  for (const name of names) {
    const script = name.endsWith(".cjs") ? name : name+(group==="unit"?"-regression.cjs":"-browser-smoke.cjs");
    tests.push({group,cases:cases.split(" "),script,selected:group==="unit"||flags.has("--"+group)});
  }
}
add("unit","T14 T16","memory-density","memory-glyph","timeline-contracts.cjs");
add("unit","T01 T02","memory-usage","content-relations");
add("unit","T04 T05 T06","memory-storage","portable-workspace");
add("unit","T03 T06 T18","memory-conflict");
add("unit","T06","cloud-schedule");
add("unit","T07 T09 T10","memory-import","media-batch");
add("unit","T08","memory-metadata");
add("unit","T11 T12","memory-album","batch-organize");
add("unit","T13","memory-grouping","grouping-transaction","story-scope");
add("unit","T13 T14","story-projection");
add("unit","T15","memory-session","memory-picker","art-playback");
add("unit","T16","memory-playback-matrix","memory-line-playback");
add("unit","T17","playback-continuity");
add("browser","T01 T02","memory-lifecycle","content-relations");
add("browser","T04 T05","memory-storage","restore");
add("browser","T05 T06","portable-workspace");
add("browser","T03 T05 T06 T09 T10 T18","memory-recovery");
add("browser","T07 T08 T09 T10 T11 T12","memory-m3");
add("browser","T13 T14","memory-m4");
add("browser","T14","memory-density","timeline-density");
add("browser","T15","memory-picker","memory-m5");
add("browser","T15 T16 T17","memory-playback","showcase-playback");
add("scale","T14 T18","memory-scale");
add("soak","T17 T18","memory-soak");

const report = {
  schema:1,started:new Date().toISOString(),mode:[...flags],tests,
  status:"running",cases:{},source:{},device:"synthetic only",
  manual:["Phone gallery permissions, interruptions, system return and HEIC",
    "Hardware resource budgets and long-run memory trend",
    "Remote conflict window and support for new collections"],
};
const write = () => fs.writeFileSync(path.join(out,"report.json"),JSON.stringify(report,null,2)+"\n");
const read = file => fs.readFileSync(path.join(root,file),"utf8").replace(/\r\n/g,"\n");
const hash = content => createHash("sha256").update(content).digest("hex");
const fingerprint = () => {
  const files = fs.readdirSync(path.join(root,"src"),{recursive:true})
    .filter(f=>/\.(ts|tsx|css|json)$/.test(f)).sort();
  return hash(JSON.stringify(files.map(f=>[f.replaceAll("\\","/"),hash(read(path.join("src",f)))])));
};
async function verifyServer() {
  if (!process.env.LW_TEST_PORT) throw Error("Set LW_TEST_PORT to the supervised Vite preview");
  const {origin,port} = require("./run-verified-check.cjs").browserTarget();
  assert.notEqual(Number(port),5173,"Use an isolated preview, never the main workspace");
  if (process.env.LW_SCALE_CASE && flags.has("--scale")) throw Error("Full scale run requires all four tiers");
  for (const file of ["src/sync/cloudflare.ts","src/db.ts","src/store.ts","src/features/timeline/MemoryPlayer.tsx",
    "src/lib/memory/albumRepository.ts","src/lib/memory/groupingRepository.ts",
    "src/features/timeline/storyProjection.ts","src/features/timeline/PlaybackStage.tsx","src/pages/AssetLibraryPage.tsx"]) {
    const res = await fetch(origin+"/"+file+"?raw",{redirect:"error",signal:AbortSignal.timeout(10000)});
    const raw = (await res.text()).trim().match(/^export default (".*");?$/);
    assert(res.ok && raw,"Use the matching local Vite checkout for " + file);
    assert.equal(hash(JSON.parse(raw[1]).replace(/\r\n/g,"\n")),hash(read(file)),"Preview mismatch "+file);
  }
  return port;
}
async function main() {
  console.log("Evidence",path.relative(root,out));
  write();
  for (const key of ["LW_M2_SRC","LW_M3_SRC","LW_GROUPING_DEPS"]) {
    if (process.env[key]) throw Error("Unset "+key+" before testing an integrated checkout");
  }
  report.source.sha256=fingerprint();
  for (const test of tests.filter(t=>t.selected)) test.sha256=hash(read("scripts/"+test.script));
  const port=flags.size ? await verifyServer() : null;
  if (port) report.port=port;
  for (const test of tests) {
    if (!test.selected) { test.status="not-run"; continue; }
    const file = "scripts/"+test.script;
    const started=Date.now();
    test.status="running";
    test.log=test.script+".log";
    write();
    const log = fs.openSync(path.join(out,test.log),"wx");
    try {
      assert.equal(hash(read(file)),test.sha256,"Test changed before execution "+file);
      const budget = {unit:120, browser:480, scale:1200, soak:2100}[test.group];
      const result = spawnSync(process.execPath,["--experimental-websocket",file],{
        cwd:root, windowsHide:true, timeout:budget*1000,stdio:["ignore",log,log],
        env:{...process.env,...(port?{LW_TEST_PORT:String(port),LW_REPLAY_PORT:String(port)}:{})}
      });
      test.exitCode=result.status;
      if (result.error) test.error=result.error.message;
      if (result.signal) test.signal=result.signal;
      test.status=result.status===0&&!result.error&&!result.signal ? "passed":"failed";
    } catch (e) {
      test.error=e.message;
      test.status="failed";
    } finally {
      fs.closeSync(log);
      test.ms=Date.now()-started;
      write();
      console.log(test.status,test.script,test.ms+"ms");
    }
  }
  assert.equal(fingerprint(),report.source.sha256,"Source changed during checks");
  for (const t of tests.filter(t=>t.selected)) assert.equal(hash(read("scripts/"+t.script)),t.sha256,"Test changed "+t.script);
  for (let i=1;i<=18;i++) {
    const key="T"+String(i).padStart(2,"0");
    const related=tests.filter(t=>t.cases.includes(key));
    const count=status=>related.filter(t=>t.status===status).length;
    report.cases[key]={passed:count("passed"),failed:count("failed"),notRun:count("not-run")};
  }
  report.status=tests.some(t=>t.status==="failed")?"failed":"selected-checks-passed";
}
main().catch(error=>{report.status="failed";report.error=error.message;console.error(error);}).finally(()=>{
  report.finished=new Date().toISOString();
  report.exitCode=process.exitCode=report.status==="failed"?1:0;
  write();
  console.log(report.status,tests.filter(t=>t.status==="passed").length+"/"+tests.filter(t=>t.selected).length);
});
