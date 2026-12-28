// Node 20: set LW_TEST_PORT to the dedicated loopback preview port if testing an integrated candidate.
// node --experimental-websocket scripts/memory-soak-browser-smoke.cjs
// --check-shutdown runs a separate short lifecycle diagnostic. It cannot certify the 30-minute run.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const os = require('node:os');
const port = process.env.LW_TEST_PORT ?? String(require("./run-verified-check.cjs").browserTarget().port);
assert.ok(/^[1-9]\d{3,4}$/.test(port) && +port >= 1024 && +port <= 65535 && +port !== 5173,
  "LW_TEST_PORT must name an isolated local preview (1024–65535, excluding 5173)");
const origin = "http://127.0.0.1:" + port;
const shutdownOnly = process.argv.includes("--check-shutdown");
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() +
  (shutdownOnly ? "-memory-shutdown-check" : "-memory-soak"));
fs.mkdirSync(out, { recursive: true });
const report = { origin, scenario: shutdownOnly ? "shutdown-check" : "memory-soak",
  fullSoakPassed: false, environment: "Edge CDP simulation, fresh profile, DPR 1, Asia/Shanghai", stages: [], errors: [] };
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
  const debugPort = await until(() => fs.existsSync(file) && Number(fs.readFileSync(file, "utf8").split("\n")[0]), "Edge port", 15000);
  const tab = await until(async () => {
    const pages = await (await fetch("http://127.0.0.1:" + debugPort + "/json")).json();
    return pages.find(t => t.type === "page" && t.url === "about:blank");
  }, "isolated tab");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map();
  let id = 0;
  ws.addEventListener("message",({data})=>{
    const m=JSON.parse(data);
    if (m.method==="Network.requestWillBeSent" || m.method==="Network.webSocketCreated") {
      const url=new URL(m.params.request?.url || m.params.url);
      if (["http:","https:","ws:","wss:"].includes(url.protocol)) {
        if (url.host==="127.0.0.1:"+port) report.localRequests++;
        else report.external.push(url.origin);
      }
    }
  });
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




const duration = 30 * 60 * 1000;
Object.assign(report,{ localRequests:0, external:[], pid: process.pid, duration:shutdownOnly ? null : duration, cpu:os.cpus()[0].model,
  cores:os.cpus().length, ram:os.totalmem(), system:os.platform()+" "+os.release(), viewport:[1440,900] });

// Install before app startup. Count real IndexedDB reads, not metadata-only cursor scans.
// Image load and native decode() calls are separate observations, not GPU decoder counts.
function instrument() {
  const active=new Set(), pending=new Set(), reads={}, times=[];
  const m=window.soak={active,pending,reads,times,created:0,revoked:0,peakUrls:0,hidden:0,
    loadStarts:0,loaded:0,failed:0,peakPending:0,decodeCalls:0,decoding:0,peakDecoding:0,
    peakNodes:0,peakImages:0,frames:0,last:0,backsteps:0,stopped:0,distinct:new Set()};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)m.hidden++});
  for(const name of ["createObjectURL","revokeObjectURL"]) {
    const orig=URL[name];
    URL[name]=function(value) {
      const result=orig.call(this,value);
      if(name==="createObjectURL"){active.add(result);m.created++;m.peakUrls=Math.max(m.peakUrls,active.size);}
      else if(active.delete(value))m.revoked++;
      return result;
    };
  }
  for(const type of [IDBObjectStore,IDBIndex])for(const key of ["get","getAll","openCursor","getAllRecords"]){
    const orig=type.prototype[key];
    if(orig) type.prototype[key]=function(...args) {
      if((this.objectStore||this).name==="blobs")reads[key]=(reads[key]||0)+1;
      return orig.apply(this,args);
    };
  }
  const decode=HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode=function(...args) {
    m.decodeCalls++;m.peakDecoding=Math.max(m.peakDecoding,++m.decoding);
    return decode.apply(this,args).finally(()=>m.decoding--);
  };
  const track=img=>{
    if(!img.closest("[data-replay]")||img.complete||pending.has(img))return;
    pending.add(img);m.loadStarts++;m.peakPending=Math.max(m.peakPending,pending.size);
  };
  for(const kind of ["load","error"])document.addEventListener(kind,e=>{
    if(e.target instanceof HTMLImageElement && e.target.closest("[data-replay]")){
      pending.delete(e.target);if(kind==="load")m.loaded++;else m.failed++;
    }
  },true);
  new MutationObserver(changes=>{
    for(const change of changes){
      if(change.target instanceof HTMLImageElement)track(change.target);
      for(const node of change.addedNodes)if(node instanceof Element){
        if(node instanceof HTMLImageElement)track(node);
        else node.querySelectorAll("img").forEach(track);
      }
    }
    for(const img of pending)if(!img.isConnected||img.complete)pending.delete(img);
  }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["src"]});
  m.start=()=>{
    let prev;
    m.began=performance.now();
    function tick(now){
      if(m.done)return;
      const p=document.querySelector("[data-replay]");
      if(!p||p.dataset.playing!=="true"||document.hidden)m.stopped++;
      if(prev!==undefined)times.push(now-prev);
      prev=now;
      const progress=Number(p?.querySelector("[data-replay-progress]")?.value);
      if(progress<m.last)m.backsteps++;
      m.last=progress;
      const image=p?.querySelector("[data-replay-date] img");
      if(image?.complete&&image.naturalWidth>0)m.distinct.add(image.src);
      if(m.frames++%30===0&&p){
        m.peakNodes=Math.max(m.peakNodes,p.getElementsByTagName("*").length);
        m.peakImages=Math.max(m.peakImages,p.getElementsByTagName("img").length);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };
}

async function seed() {
  const load=p=>import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===p)?.name||p);
  const {db}=await load("/src/db.ts"), {useAppStore}=await load("/src/store.ts");
  const state=useAppStore.getState;
  const {activeCollectionId:collectionId,activeWorkspaceId:workspaceId}=state();
  if(!state().ready||!workspaceId||await db.timelines.get("soak"))throw Error("Expected clean workspace");
  const stamp={createdAt:"2025-01-01T00:00:00Z",updatedAt:"2025-01-01T00:00:00Z",revision:1,sortKey:"01"};
  const files=[],assets=[];
  for(let i=0;i<32;i++){
    const id="soak-file-"+i;
    const c=document.createElement("canvas");c.width=960;c.height=540;
    const g=c.getContext("2d"),fill=g.createLinearGradient(0,0,960,540);
    fill.addColorStop(0,"hsl("+i*15+" 45% 30%)");fill.addColorStop(1,"#edb775");
    g.fillStyle=fill;g.fillRect(0,0,960,540);g.fillStyle="#fff";g.font="50px sans-serif";g.fillText("SAMPLE "+i,60,300);
    const blob=await new Promise(resolve=>c.toBlob(resolve));
    files.push({id,blob});assets.push({...stamp,id,name:id+".png",type:blob.type,size:blob.size,kind:"image",tags:[]});
  }
  const events=Array.from({length:1000},(_,i)=>({...stamp,id:"soak-"+i,title:"合成记录 "+i,
    description:"仅用于本地播放验证",date:new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10),
    workspaceId,collectionId,category:"未分类",archivePolicy:"memory",occurrenceStatus:"occurred",eventType:"normal",contentType:"mixed",tags:[],
    coverAssetId:assets[i<320?i%24:24+(i%8)].id,x:500,y:500,width:320,height:200}));
  await db.transaction("rw",[db.timelines,db.timelineEvents,db.events,db.assets,db.blobs],async()=>{
    await db.assets.bulkAdd(assets);await db.blobs.bulkAdd(files);
    await db.events.bulkAdd(events);
    await db.timelines.add({...stamp,id:"soak",workspaceId,name:"合成回忆"});
    await db.timelineEvents.bulkAdd(events.slice(0,320).map((e,i)=>({...stamp,id:"soak-link-"+i,
      eventId:e.id,timelineId:"soak",sortKey:String(i+1).padStart(5,"0")})));
  });
  window.fingerprint=async()=>{
    const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
    const rows=await Promise.all(["events","assets","assetRefs","timelineEvents","timelines"].map(t=>db[t].toArray()));
    const blobs=await Promise.all((await db.blobs.toArray()).map(async b=>[b.id,b.blob.size,await hash(await b.blob.arrayBuffer())]));
    return {rows:await hash(new TextEncoder().encode(JSON.stringify(rows))),blobs};
  };
  return {events:events.length,members:320,png:files.length,selectedPng:24,bytes:files.reduce((n,f)=>n+f.blob.size,0)};
}

async function sample() {
  const {active,pending,times,distinct,start,...stats}=soak;
  const player=document.querySelector("[data-replay]"),bar=document.querySelector("[data-replay-progress]");
  const sorted=times.slice().sort((a,b)=>a-b);
  const p=f=>sorted[Math.ceil(sorted.length*f)-1];
  const storage=await navigator.storage.estimate();
  return {...stats,elapsed:stats.began?performance.now()-stats.began:0,
    p50:p(.5),p95:p(.95),p99:p(.99),max:p(1),activeUrls:active.size,pending:pending.size,distinct:distinct.size,
    nodes:player?.getElementsByTagName("*").length??0,images:player?.querySelectorAll("img").length??0,
    dom:document.getElementsByTagName("*").length,playing:player?.dataset.playing,progress:Number(bar?.value),
    total:Number(bar?.max),speed:document.querySelector("[data-replay-speed]")?.value,
    page:document.querySelector(".rp-scrub span")?.textContent,date:document.querySelector("[data-replay-date]")?.dataset.replayDate,
    storage:storage.usage,hidden:document.hidden};
}

async function test({send,js}) {
  await send("Runtime.enable");await send("Page.enable");await send("Network.enable");
  await send("Page.bringToFront");
  await send("Emulation.setTimezoneOverride",{timezoneId:"Asia/Shanghai"});
  await send("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+instrument.toString()+")()"});
  report.browser=(await send("Browser.getVersion")).product;
  const wait=(fn,label)=>until(()=>js(fn),label,30000);
  async function click(selector){
    const {x,y}=await js(s=>{
      const e=document.querySelector(s),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(!e.contains(document.elementFromPoint(x,y))||e.disabled)throw Error("Unreachable "+s);
      return {x,y};
    },selector);
    for(const type of ["mousePressed","mouseReleased"])await send("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
  }
  async function measure(label) {
    const s={label,at:new Date().toISOString(),...await js(sample),heap:await send("Runtime.getHeapUsage")};
    report.stages.push(s);
    fs.appendFileSync(path.join(out,"samples.jsonl"),JSON.stringify(s)+"\n");
    save();
    console.log(s.at,label,s.progress,s.page,"frames",s.frames,"p95",s.p95,"urls",s.activeUrls,"heap",s.heap.usedSize);
    return s;
  }
  const start=Date.now();
  await send("Page.navigate",{url:origin+"/timeline?memory=1&line=soak"});
  await wait(()=>!!document.querySelector("[data-memory-lines]"),"workspace");
  report.fixture=await js(seed);
  await wait(()=>!!document.querySelector("[data-story-viewport]"),"line");
  report.before=await js(()=>fingerprint());
  const base=await measure("baseline");
  const opened=Date.now();
  await click("[data-story-play]");
  await wait(()=>document.querySelector("[data-replay-date] img")?.naturalWidth>0 &&
    Number(document.querySelector("[data-replay-progress]")?.max)>1800000,"first playable frame");
  report.firstFrameMs=Date.now()-opened;
  report.totalStartupMs=Date.now()-start;
  const ready=await measure("ready");
  assert.equal(ready.speed,"1");
  await click("[data-replay-play]");
  await wait(()=>document.querySelector("[data-replay]")?.dataset.playing==="true","running");
  await js(()=>soak.start());
  const realStart=performance.now();
  report.started=new Date().toISOString();
  if (shutdownOnly) {
    // Exercise player teardown with an open database and image URLs, without
    // altering the soak duration or any of its playback coverage assertions.
    await wait(()=>soak.distinct.size>=2 && soak.frames>1,"diagnostic photo change");
    await js(()=>{soak.done=true;});
    const playing=await measure("diagnostic-play");
    assert.equal(playing.playing,"true");
    assert.ok(playing.activeUrls>base.activeUrls);
    await click("[data-replay-close]");
    await wait(()=>!document.querySelector("[data-replay]")&&!!document.querySelector("[data-story-viewport]"),"exit");
    await wait(()=>soak.active.size===0 && soak.pending.size===0,"image cleanup");
    const exit=await measure("diagnostic-exit");
    assert.equal(exit.nodes,0);
    assert.equal(exit.failed,0);
    assert.equal(exit.stopped,0);
    assert.deepEqual(exit.reads,ready.reads);
    report.after=await js(()=>fingerprint());
    assert.deepEqual(report.before,report.after);
    assert.deepEqual(report.external,[]);
    return;
  }
  report.eta=new Date(Date.now()+duration).toISOString();
  console.log("START",report.started,"ETA",report.eta,process.pid,report.edgePid);
  let s=await measure("start");
  while (performance.now()-realStart<duration || s.elapsed<duration || s.progress<duration) {
    assert.equal(s.playing,"true");assert.equal(s.speed,"1");assert.ok(!s.hidden);
    assert.ok(performance.now()-realStart<duration+120000,"playback stalled");
    const seconds=performance.now()-realStart<60000?5000:30000;
    await sleep(Math.min(seconds,Math.max(1000,duration-s.progress+300)));
    s=await measure("play");
  }
  report.realMs=performance.now()-realStart;
  await js(()=>{soak.done=true;});
  await click("[data-replay-close]");
  await wait(()=>!document.querySelector("[data-replay]")&&!!document.querySelector("[data-story-viewport]"),"exit");
  await sleep(1500);
  const exit=await measure("exit");
  report.after=await js(()=>fingerprint());
  save();
  assert.deepEqual(report.before,report.after);
  assert.deepEqual(report.external,[]);
  assert.equal(exit.activeUrls,base.activeUrls);
  assert.equal(exit.nodes,0);
  assert.equal(exit.pending,0);
  assert.equal(s.stopped,0);
  assert.equal(s.backsteps,0);
  assert.equal(s.failed,0);
  assert.equal(s.distinct,24);
  assert.deepEqual(s.reads,ready.reads,"blob data reads during rAF playback");
  assert.ok(s.frames>0 && s.p95>0 && Number.isFinite(s.p95));
}
async function run() {
  console.log(out);
  const response = await fetch(origin + "/timeline", { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"), "Expected a local LifeWorkshop Vite preview");
  const profile = fs.mkdtempSync(path.join(out, "lw-soak-"));
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-mode", "--window-size=1440,900", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  const shutdown = report.shutdown = { deadlineMs:15000, forced:false };
  const exited = new Promise(resolve => edge.once("exit", (code, signal) => {
    Object.assign(shutdown,{code,signal,exitedAt:new Date().toISOString()});
    resolve();
  }));
  let client;
  try {
    await new Promise((resolve, reject) => { edge.once("error", reject); edge.once("spawn", resolve); });
    client = await connect(profile);
    report.edgePid=edge.pid;
    await test(client);
  } finally {
    if (client) {
      // Unload the live app (including IndexedDB handles, workers and HMR)
      // before asking Edge to close its entire temporary browser context.
      const unloading=performance.now();
      try {
        await client.send("Page.navigate",{url:"about:blank"});
        await until(()=>client.js(()=>location.href==="about:blank" && document.readyState==="complete"),"page unload");
        shutdown.unloadMs=performance.now()-unloading;
      } catch (e) { report.errors.push(e.message); }
      shutdown.requestedAt=new Date().toISOString();
      shutdown.startedMs=performance.now();
      await client.send("Browser.close").catch(e => report.errors.push(e.message));
      shutdown.requestMs=performance.now()-shutdown.startedMs;
      client.ws.close();
    }
    if (edge.pid) {
      const start=shutdown.startedMs ?? performance.now();
      const waitForExit=async ms=>{
        let timer;
        try {
          return await Promise.race([exited.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ms);})]);
        } finally { clearTimeout(timer); }
      };
      if (!await waitForExit(shutdown.deadlineMs)) {
        report.errors.push("Timeout: Edge shutdown");
        shutdown.forced=edge.kill();
        if (!await waitForExit(5000)) throw Error("Edge still running, preserving the isolated profile");
      }
      shutdown.totalMs=performance.now()-start;
      if (shutdown.code!==0 || shutdown.signal!==null)
        report.errors.push("Unexpected Edge exit: "+(shutdown.signal ?? shutdown.code));
    }
    if (path.dirname(profile) === out && path.basename(profile).startsWith("lw-soak-")) {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
      shutdown.profileRemoved=!fs.existsSync(profile);
      assert.ok(shutdown.profileRemoved);
    }
    console.log("Edge shutdown",shutdown);
  }
}
run().catch(e => { report.errors.push(e.stack); console.error(e); }).finally(() => {
  const failed = report.errors.length;
  report.exitCode = process.exitCode = failed ? 1 : 0;
  report.fullSoakPassed = !shutdownOnly && !failed && report.realMs >= duration;
  console.log(report.scenario, { total: report.stages.length, failed, errors: report.errors, exitCode: report.exitCode });
  save();
});
