// Node 20: set LW_TEST_PORT to the dedicated loopback preview port if testing an integrated candidate.
// node --experimental-websocket scripts/event-sync-browser-smoke.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const http = require("node:http");
const { randomUUID } = require("node:crypto");
const token = randomUUID();
const port = process.env.LW_TEST_PORT;
assert.ok(/^[1-9]\d{3,4}$/.test(port) && +port >= 1024 && +port <= 65535 && +port !== 5173,
  "LW_TEST_PORT must name an isolated local preview (1024–65535, excluding 5173)");
const origin = "http://127.0.0.1:" + port;
const root = path.resolve(__dirname,"..");
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-event-sync");
fs.mkdirSync(out, { recursive: true });
const report = { origin, environment: "Edge CDP simulation, two fresh profiles, DPR 1, Asia/Shanghai", stages: [], errors: [] };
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

async function stage(name, action) {
  const test = { name, passed:false };
  report.stages.push(test);
  console.log(name);
  test.details = await action();
  test.passed = true;
  save();
}

async function listen(server) {
  await new Promise((resolve,reject) => {
    server.once("error", reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  return server.address().port;
}
async function stop(server) {
  if (server.listening) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

// Keep the configured destination unchanged during a simulated rollback.
// A deliberate change of sync target invalidates the baseline by design.
async function withWorker(run) {
  const unused = http.createServer();
  const port = await listen(unused);
  await stop(unused);
  const worker = spawn(process.execPath,[path.join(root,"cloudflare-sync/test/mock-server.mjs")],{
    cwd:root, windowsHide:true, stdio:["ignore","pipe","pipe"],
    env:{...process.env,PORT:String(port),SYNC_TOKEN:token}
  });
  let mode = "current";
  const requests = [];
  const proxy = http.createServer((req,res) => {
    const route = req.method+" "+req.url.split("?")[0];
    if (req.method !== "OPTIONS") requests.push(route);
    const badReceipt = (mode==="put" && /^PUT \/v2\/blob\/[a-f0-9]{64}$/.test(route)) ||
      (mode==="post" && route==="POST /v2/changes");
    if (mode==="old" || mode==="partial" || badReceipt) {
      // The original Worker returned this 200 service banner on non-v1 paths.
      res.writeHead(200,{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type",
        "Access-Control-Allow-Methods":"GET, POST, PUT, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"});
      req.resume();
      res.end(JSON.stringify(mode==="old" || badReceipt ? {ok:true,service:"life-workshop-cloudflare-sync"} :
        {ok:true,protocolVersion:2,capabilities:{eventPolicy:1,legacyBlocked:false}}));
      return;
    }
    const forward = http.request({host:"127.0.0.1",port,method:req.method,path:req.url,headers:req.headers},upstream=>{
      res.writeHead(upstream.statusCode,upstream.headers);
      upstream.pipe(res);
    });
    forward.on("error",err=>{res.writeHead(502);res.end(err.message);});
    req.pipe(forward);
  });
  let ready = false;
  let problem = "";
  worker.on("error",e=>{problem=e.message;});
  worker.stderr.on("data",v=>{problem+=v;});
  worker.stdout.on("data",v=>{ready ||= String(v).includes("MOCK_WORKER_READY");});
  try {
    await until(()=>{
      if (worker.exitCode!==null || !worker.pid) throw Error("Local mock failed "+problem);
      return ready;
    },"mock Worker",10000);
    const url = "http://127.0.0.1:"+await listen(proxy);
    await run({url,requests,setMode:value=>{mode=value;requests.length=0;}});
  } finally {
    await stop(proxy);
    if(worker.pid && worker.exitCode===null) worker.kill();
  }
}

async function device(label,run) {
  const profile=fs.mkdtempSync(path.join(out,"lw-sync-"+label+"-"));
  const edge=spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",[
    "--headless=new","--disable-background-mode","--window-size=1366,850","--disable-gpu","--no-first-run","--lang=zh-CN",
    "--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"
  ],{stdio:"ignore",windowsHide:true});
  let client;
  try {
    await new Promise((resolve,reject)=>{edge.once("error",reject);edge.once("spawn",resolve);});
    client = await connect(profile);
    const {send,js} = client;
    await send("Runtime.enable");
    await send("Page.enable");
    await send("Emulation.setTimezoneOverride",{timezoneId:"Asia/Shanghai"});
    // Inert same-origin Vite document: no App mount, no seeded DB or auto-sync
    // before the receiving device performs its very first pull.
    await send("Page.navigate",{url:origin+"/src/db.ts?raw"});
    await until(()=>js(()=>location.pathname==="/src/db.ts" && document.readyState==="complete"),label+" origin",15000);
    await run(client);
  } finally {
    if(client){
      await client.send("Browser.close").catch(e=>report.errors.push(e.message));
      client.ws.close();
    }
    if(edge.pid && edge.exitCode===null) {
      await until(()=>edge.exitCode!==null,"Edge shutdown",15000).catch(e=>{edge.kill();report.errors.push(e.message);});
    }
    if(edge.exitCode!==null && path.dirname(profile)===out && path.basename(profile).startsWith("lw-sync-"+label+"-")){
      await fs.promises.rm(profile,{recursive:true,maxRetries:8,retryDelay:250});
    }
  }
}

async function setup(url,token,seed) {
  const {db} = await import("/src/db.ts");
  const api = await import("/src/sync/cloudflare.ts");
  const {useAppStore} = await import("/src/store.ts");
  const {setManualOnly} = await import("/src/sync/schedule.ts");
  if (api.loadCloudflareSyncConfig() || await db.events.count() || await db.settings.count())
    throw Error("Expected an empty temporary device");
  setManualOnly(true);
  const config=api.saveCloudflareSyncConfig(url,token,false);
  const baseline=()=>localStorage.getItem(api.CLOUDFLARE_SYNC_BASELINE_KEY);
  const state=useAppStore.getState;
  window.syncQA={db,api,baseline,state};
  if (seed) {
    await db.settings.bulkAdd(["seeded","importantEventsSeeded"].map(key=>({key,value:true})));
    await state().initialize();
    if(!state().ready || state().events.length) throw Error("Synthetic timeline initialization failed");
    const create=(requestId,date,archivePolicy,occurrenceStatus,agendaPreference)=>state().createEvent({
      requestId,title:requestId,date,archivePolicy,occurrenceStatus,agendaPreference,
      description:"synthetic "+requestId,category:"生活",tags:[],files:[]
    });
    await create("sync-visible","2020-05-10","memory","occurred","auto");
    await create("sync-private","2020-05-10","hidden","occurred","include");
    await create("sync-pending","2020-05-10","memory","pending","exclude");
    await create("sync-ordinary","2020-05-10","ordinary","occurred","auto");
    // Use an original representable by the existing media protocol. No new
    // metadata, migration or stripping of fields from user files is involved.
    const c=document.createElement("canvas");
    c.width=48;c.height=32;
    c.getContext("2d").fillRect(3,3,20,15);
    const blob=await new Promise(resolve=>c.toBlob(resolve));
    const stamp=new Date().toISOString();
    await db.assets.add({id:"sync-image",kind:"image",name:"synthetic.png",type:blob.type,
      tags:[],category:"生活",size:blob.size,createdAt:stamp,updatedAt:stamp});
    await db.blobs.add({id:"sync-image",blob});
    await db.events.update("sync-private",{coverAssetId:"sync-image",contentType:"mixed"});
    await db.assetRefs.add({id:"sync-ref",assetId:"sync-image",eventId:"sync-private",targetType:"event",
      targetId:"sync-private",role:"image",createdAt:stamp});
  }
  return config.deviceId;
}

async function snapshot() {
  const {db,api}=syncQA;
  const baseline=api.loadCloudflareSyncBaseline();
  const file=await db.blobs.get("sync-image");
  const rows=(await db.events.toArray()).map(e=>[e.id,e.title,e.date,e.agendaPreference,e.archivePolicy,e.occurrenceStatus,e.coverAssetId]);
  return { rows, ref:await db.assetRefs.get("sync-ref"), bytes:Array.from(new Uint8Array(await file.blob.arrayBuffer())),
    blob:baseline.blobs["sync-image"], version:baseline.records["events:sync-private"] };
}

async function proveLegacyDenied(url,saved) {
  const headers={authorization:"Bearer "+token,"content-type":"application/json"};
  const request=(route,method="GET",body)=>fetch(url+route,{method,headers,body,redirect:"error",signal:AbortSignal.timeout(8000)});
  const current=async()=> {
    const response=await request("/v2/status");
    assert.equal(response.status,200);
    const {cursor,records,blobs,protocolVersion,capabilities}=await response.json();
    assert.equal(protocolVersion,2);
    assert.deepEqual([capabilities.eventPolicy,capabilities.legacyBlocked],[1,true]);
    assert.ok(records>=4 && blobs===1 && cursor>0);
    return {cursor,records,blobs};
  };
  const before=await current();
  const legacy=baseHash=>JSON.stringify({changes:[{
    collection:"events",id:"sync-private",deleted:false,baseHash,
    payload:JSON.stringify({id:"sync-private",date:"2020-05-10",title:"old client write"})
  }]});
  const blob="/v1/blob/"+saved.blob;
  const routes=[
    ["/v1/status"],["/v1/changes?since=0&limit=200"],
    ["/v1/changes","POST",legacy(saved.version)],["/v1/changes","POST",legacy(null)],
    [blob],[blob,"PUT",Uint8Array.from(saved.bytes)]
  ];
  for (const args of routes) {
    const response=await request(...args);
    assert.equal(response.status,426,"legacy route "+args[0]);
    assert.match(response.headers.get("content-type"),/application\/json/);
    const body=await response.json();
    assert.equal(body.error,"upgrade_required");
    assert.ok(Object.keys(body).every(key=>["error","message"].includes(key)));
    assert.doesNotMatch(JSON.stringify(body),/sync-private|synthetic|contentHash|blobHash/);
  }
  assert.deepEqual(await current(),before,"legacy request changed server");
  return {denied:routes.length,...before};
}

// The status check and pull hit the actual Worker. Only the selected write
// receives the legacy service banner, which is HTTP 200 but not a receipt.
async function rejectUploadBanner(server,js,mode) {
  server.setMode(mode);
  const before = await js(snapshot);
  const result = await js(async()=>{
    const {api,baseline} = syncQA;
    const previous = baseline();
    let error;
    try { await api.syncCloudflare(); } catch (e) { error = e.message; }
    return {error,unchanged:previous===baseline(),hasBaseline:previous!==null};
  });
  assert.match(result.error,/回执/);
  assert.ok(!result.hasBaseline && result.unchanged,"failed upload acknowledged uncommitted data");
  assert.deepEqual(await js(snapshot),before,"failed upload changed local events, references or file");
  const [status,pull,upload,...writes] = server.requests;
  assert.deepEqual([status,pull],["GET /v2/status","GET /v2/changes"]);
  assert.match(upload,/^PUT \/v2\/blob\/[a-f0-9]{64}$/);
  assert.deepEqual(writes,mode==="put" ? [] : ["POST /v2/changes"],"client continued after a bad receipt");
  const response = await fetch(server.url+"/v2/status",{
    headers:{authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)
  });
  assert.equal(response.status,200);
  const {cursor,records,blobs} = await response.json();
  // The second attempt delivered the original, but no changes were accepted.
  assert.deepEqual([cursor,records,blobs],[0,0,mode==="put" ? 0 : 1]);
  return {rejected:mode,unchanged:result.unchanged,cursor,records,blobs};
}

async function checkDowngrade(server,js) {
  await js(async()=>{
    const {db,baseline}=syncQA;
    await db.events.update("sync-pending",{description:"unsent edit",updatedAt:new Date().toISOString()});
    syncQA.checkpoint=baseline();
    if(!(JSON.parse(syncQA.checkpoint)?.cursor>0)) throw Error("Expected nonzero cursor");
  });
  for(const mode of ["old","partial"]) {
    server.setMode(mode);
    const result=await js(async()=>{
      const {api,db,baseline,checkpoint}=syncQA;
      let error;
      try { await api.syncCloudflare(); } catch(e) { error=e.message; }
      return {error,unchanged:baseline()===checkpoint,edit:(await db.events.get("sync-pending")).description};
    });
    assert.match(result.error,/近期安排和回忆归档/);
    assert.ok(result.unchanged && result.edit==="unsent edit","incompatible endpoint lost a pending edit or baseline");
    assert.deepEqual(server.requests,["GET /v2/status"],"failed handshake must not transfer content");
  }
  server.setMode("current");
  return {blocked:["old 200 service banner","legacy route still enabled"]};
}

async function checkUI({send,js}) {
  async function visit(route,selector) {
    await send("Page.navigate",{url:origin+route});
    await until(()=>js((route,selector)=>location.pathname+location.search===route && !!document.querySelector(selector),route,selector),
      "loading "+route,20000);
  }
  const absent=text=>assert.doesNotMatch(text,/sync-private|sync-ordinary|sync-pending/);
  await visit("/","[data-home]");
  const home=await js(()=>document.querySelector("[data-home]").outerHTML);
  assert.match(home,/sync-visible/);
  absent(home);
  await visit("/timeline","[data-timeline-viewport]");
  await js(async()=>{
    const load=path=>import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===path)?.name||path);
    const {useAppStore}=await load("/src/store.ts");
    const {AXIS,dateToAxisX}=await load("/src/features/timeline/coords.ts");
    const rect=document.querySelector("[data-timeline-viewport]").getBoundingClientRect();
    useAppStore.getState().setCamera({zoom:1,panX:rect.width/2-dateToAxisX("2020-05-10"),panY:rect.height/2-AXIS.y});
  });
  await until(()=>js(()=>Boolean(document.querySelector('[data-event-card="sync-visible"],[data-activity-bubble][aria-label*="sync-visible"]'))),
    "eligible event at same date",10000);
  absent(await js(()=>Array.from(document.querySelectorAll("[data-event-card],[data-activity-bubble]"),e=>e.outerHTML).join("")));
  await visit("/timeline?mode=showcase","[data-open-replay]");
  await js(()=>document.querySelector("[data-open-replay]").click());
  await until(()=>js(()=>document.querySelector("[data-replay]")?.textContent.includes("sync-visible")),"replay positive control",10000);
  const replay=await js(()=>({html:document.querySelector("[data-replay]").outerHTML,count:document.querySelector(".rp-scrub span")?.textContent}));
  absent(replay.html);
  assert.match(replay.count,/^1\s*\/\s*1$/);
  return {home:"public only",daily:"public only",replay:replay.count};
}

async function run(){
  console.log(out);
  const response=await fetch(origin+"/",{redirect:"error",signal:AbortSignal.timeout(8000)});
  assert.ok(response.ok && (await response.text()).includes("/src/main.tsx"),"Expected a local LifeWorkshop Vite preview");
  await withWorker(async server=>{
    let saved,deviceId;
    await device("a",async({js})=>{
      deviceId=await js(setup,server.url,token,true);
      await stage("A · reject legacy banner during original upload",()=>rejectUploadBanner(server,js,"put"));
      await stage("A · reject legacy banner during changes upload",()=>rejectUploadBanner(server,js,"post"));
      server.setMode("current");
      await stage("A · new client pushes four policy events and one original",async()=>{
        const result=await js(()=>syncQA.api.syncCloudflare());
        assert.equal(result.status,"synced");
        assert.ok(result.pushed>=4 && result.uploadedBlobs===1 && result.pulled===0);
        assert.equal(server.requests[0],"GET /v2/status");
        saved=await js(snapshot);
        assert.equal(saved.rows.length,4);
        assert.match(saved.blob,/^[0-9a-f]{64}$/);
        assert.ok(server.requests.includes("PUT /v2/blob/"+saved.blob),"retry skipped the original");
        assert.ok(server.requests.includes("POST /v2/changes"),"retry skipped the records");
        assert.match(saved.version,/^[0-9a-f]{64}$/);
        assert.equal(saved.ref.eventId,"sync-private");
        assert.ok(saved.bytes.length>32);
        return {pushed:result.pushed,uploaded:result.uploadedBlobs};
      });
    });
    await stage("V1 · authenticated read, write, conflict and blob requests denied",()=>proveLegacyDenied(server.url,saved));
    server.setMode("current");
    await device("b",async client=>{
      const {js}=client;
      await stage("B · fresh profile downloads exact policy values and original",async()=>{
        const second=await js(setup,server.url,token,false);
        assert.notEqual(second,deviceId);
        const result=await js(()=>syncQA.api.syncCloudflare());
        assert.equal(result.status,"synced");
        assert.ok(result.pulled>=4 && result.downloadedBlobs===1 && result.pushed===0);
        assert.equal(server.requests[0],"GET /v2/status");
        assert.deepEqual(await js(snapshot),saved);
        return {pulled:result.pulled,downloaded:result.downloadedBlobs};
      });
      await stage("B · server rollback leaves the established baseline untouched",()=>checkDowngrade(server,js));
      await stage("B · real dashboard, regular axis and replay",()=>checkUI(client));
      await stage("B · connection UI confirms v2, then blocks old service on manual sync",async()=>{
        await client.send("Page.navigate",{url:origin+"/sync"});
        await until(()=>js(()=>!!document.querySelector("[data-sync-policy]")),"sync page",15000);
        assert.equal(await js(()=>document.querySelector("[data-sync-worker-url]").value), server.url);
        assert.ok(await js(()=>document.querySelector("[data-sync-token]").value.length>0));
        server.setMode("current");
        await js(()=>document.querySelector("[data-sync-test]").click());
        await until(()=>js(()=>document.body.innerText.includes("已确认 v2 事件保护")),"v2 confirmation");
        assert.deepEqual(server.requests,["GET /v2/status"]);
        server.setMode("old");
        await js(()=>document.querySelector("[data-sync-now]").click());
        await until(()=>js(()=>document.body.innerText.includes("云端未确认支持近期安排和回忆归档")),"legacy warning");
        assert.deepEqual(server.requests,["GET /v2/status"]);
        assert.match(await js(()=>document.querySelector("[data-sync-policy]").textContent),/离线记录仍可能显示/);
        return {manualSync:"blocked before data transfer",connection:"v2 confirmed"};
      });
    });
  });
}

run().catch(e=>{report.errors.push(e.stack);console.error(e);}).finally(()=>{
  report.exitCode=process.exitCode=report.errors.length || report.stages.length!==8 || report.stages.some(r=>!r.passed) ? 1 : 0;
  save();
  console.log("Event sync",report.stages.filter(t=>t.passed).length+"/8",report.errors);
});
