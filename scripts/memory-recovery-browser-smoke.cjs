// node --experimental-websocket scripts/memory-recovery-browser-smoke.cjs
// Use a disposable, loopback-only Edge profile. No OS picker, user data or live Worker.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { origin, port: targetPort } = require("./run-verified-check.cjs").browserTarget();
assert.notEqual(targetPort,5173,"Recovery checks require an isolated preview");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-m6-recovery-"));

async function test() {
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--no-first-run", "--disable-gpu", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"
  ], { windowsHide: true, stdio: "ignore" });
  const exited = new Promise(resolve => edge.once("exit", resolve));
  let ws;
  const errors = [], pending = new Map();
  let seq = 0;
  function send(method, params = {}) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(Error("timeout " + method)); }, 90000);
      pending.set(id, msg => {
        clearTimeout(timer);
        pending.delete(id);
        if (msg.error) reject(Error(msg.error.message));
        else resolve(msg.result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  const invoke = (fn, arg = null) => evaluate("(" + fn.toString() + ")(" + JSON.stringify(arg) + ")");
  async function until(fn, label) {
    for (let i = 0; i < 250; ++i) {
      if (await fn()) return;
      await sleep(80);
    }
    throw Error("timeout " + label);
  }
  try {
    const file = path.join(profile, "DevToolsActivePort");
    await until(() => fs.existsSync(file) && fs.statSync(file).size, "Edge");
    const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
    const tabs = await (await fetch("http://127.0.0.1:" + port + "/json")).json();
    ws = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve,reject) => { ws.onopen = resolve; ws.onerror = reject; });
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id) pending.get(msg.id)?.(msg);
      if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.text);
      if (msg.method === "Network.requestWillBeSent") {
        const url = new URL(msg.params.request.url);
        if (/^https?:$/.test(url.protocol) && url.origin !== origin) errors.push("external request");
      }
    };
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Network.setBlockedURLs", { urls: ["https://*"] });
    async function open(stage) {
      const url = origin + "/mock/morning.svg?m6=" + stage;
      await send("Page.navigate", { url });
      await until(() => evaluate("location.href===" + JSON.stringify(url) + " && document.readyState==='complete'"), stage);
      await invoke(install);
    }
    await open("legacy");
    console.log("T03", await invoke(remoteRace));
    const partial = await invoke(quota);
    console.log("T09 interrupted", partial.elapsedMs, "ms");
    await open("retry");
    const restored = await invoke(retry, partial);
    console.log("T09 retry", restored.metrics);
    await open("rollback");
    console.log("T05/T18", await invoke(recover, restored));
    await open("verify");
    console.log("T06 fresh document and DB reopen", await invoke(verify, restored));
    // Remove only the mock configuration in this new temporary profile.
    await evaluate('import("/src/sync/cloudflare.ts").then(m=>m.clearCloudflareSyncConfig())');
    await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    await send("Page.navigate",{url:origin+"/library"});
    await until(()=>evaluate("!!document.querySelector('[data-asset-upload]')"),"mobile library");
    console.log("T10", await invoke(mobileSelection));
    await evaluate("document.querySelector('.library-search input[type=search]').focus()");
    await send("Input.insertText",{text:"m6-mobile-selection"});
    await until(()=>evaluate("document.querySelectorAll('[data-asset-id]').length===1 && document.querySelector('[data-asset-id]').dataset.assetId===window.mobileAssetId"),"mobile search result");
    assert.deepEqual(errors, []);
    console.log("MEMORY_RECOVERY_BROWSER_PASSED");
  } finally {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({id:++seq,method:"Browser.close"}));
      ws.close();
    }
    const timeout = new Promise(resolve => setTimeout(resolve,20000).unref());
    await Promise.race([exited,timeout]);
    if (edge.exitCode === null && edge.signalCode === null) {
      edge.kill();
      throw Error("Edge did not exit normally");
    }
    fs.rmSync(profile, {recursive:true, force:true, maxRetries:6, retryDelay:250});
  }
}

// Fixtures and helpers are initialized in a new document for each phase.
async function install() {
  const { db } = await import("/src/db.ts");
  const { digestBytes } = await import("/src/lib/memory/archive.ts");
  const queue = await import("/src/lib/memory/import/queue.ts");
  const check = (ok,label) => { if (!ok) throw Error(label); };
  const digest = async file => digestBytes(new Uint8Array(await file.arrayBuffer()));
  const fixture = (seed, size = 16384) => {
    const data = new Uint8Array(size);
    for (let i=0; i<size; i+=4096) data[i] = (seed + i / 4096) % 251;
    data[size-1] = seed;
    return new File([data], "fixture-" + seed + ".bin", {type:"application/octet-stream"});
  };
  async function snapshot() {
    const contents = {};
    for (const table of db.tables) {
      const rows = await table.toArray();
      if (table.name === "blobs") {
        for (const row of rows) row.blob = [row.blob.type, row.blob.size, await digest(row.blob)];
      }
      contents[table.name] = rows;
    }
    return digestBytes(new TextEncoder().encode(JSON.stringify(contents)));
  }
  window.fx = { db, queue, digest, check, fixture, snapshot };
  await db.open();
}

async function remoteRace() {
  const { db, digest, check, fixture } = window.fx;
  const sync = await import("/src/sync/cloudflare.ts");
  const { stableStringify } = await import("/src/sync/payload.ts");
  const { ensureSeeded } = await import("/src/db.ts");
  check(await db.assets.count() === 0 && !sync.loadCloudflareSyncConfig(), "not an empty profile");
  await ensureSeeded();
  const id = "legacy-original";
  const row = {id, name:"legacy.bin",type:"application/octet-stream",kind:"attachment",
    size:16384,createdAt:"2025-01-01T00:00:00.000Z",updatedAt:"2025-01-01T00:00:00.000Z"};
  await db.assets.add(row);
  await db.blobs.add({id,blob:fixture(1)});
  const second = new db.constructor();
  await second.open();
  const fileHash = async () => digest((await db.blobs.get(id)).blob);
  const remoteFile = fixture(2);
  const payload = stableStringify({...row,updatedAt:"2025-02-01T00:00:00.000Z"});
  const change = {seq:1,id,collection:"assets",payload,contentHash:await digest(new Blob([payload])),
    blobHash:await digest(remoteFile),deleted:false};
  const native = window.fetch;
  let transfer = "initial", downloads = 0, writes = 0, uploadCursor = 0;
  const sentFiles = [], sentRows = [];
  window.fetch = async (url, init={}) => {
    const p = new URL(url);
    check(p.origin === "https://mock.invalid", "unexpected fetch");
    if (p.pathname === "/v2/status") {
      check((init.method||"GET")==="GET"&&!init.body,"unexpected status request");
      const cursor=transfer==="initial"?0:1;
      return Response.json({ok:true,cursor,records:cursor,blobs:cursor,protocolVersion:2, capabilities:{eventPolicy:1,legacyBlocked:true}, serverTime:new Date().toISOString()});
    }
    if (init.method === "PUT") {
      check(p.pathname.startsWith("/v2/blob/"),"unexpected upload route");
      ++writes;
      const sha256 = await digest(init.body);
      check(p.pathname === "/v2/blob/" + sha256,"upload digest mismatch");
      sentFiles.push(sha256);
      return Response.json({ok:true,sha256,size:init.body.size});
    }
    if (init.method === "POST") {
      check(p.pathname === "/v2/changes","unexpected write route");
      ++writes;
      const batch=JSON.parse(init.body).changes;
      sentRows.push(...batch.filter(r=>r.collection==="assets" && r.id===id));
      uploadCursor += batch.length;
      return Response.json({accepted:batch.length,cursor:uploadCursor});
    }
    if (p.pathname === "/v2/changes") return Response.json(transfer==="initial"
      ? {changes:[],cursor:0,hasMore:false} : {changes:[change],cursor:1,hasMore:false});
    check(p.pathname === "/v2/blob/" + change.blobHash,"unexpected path");
    ++downloads;
    if (transfer === "race") await second.blobs.put({id,blob:fixture(3)});
    return new Response(transfer === "corrupt" ? fixture(4) : remoteFile);
  };
  try {
    sync.saveCloudflareSyncConfig("https://mock.invalid","synthetic");
    // Commit another tab's same-size replacement right after the first read
    // transaction. Any later Blob query would now pair stale fields with new bytes.
    const transact = db.transaction;
    let replaced = false;
    const originalHash = await fileHash(), nextHash = await digest(fixture(5));
    db.transaction = async function(mode, ...rest) {
      const result = await transact.call(this,mode,...rest);
      if (!replaced && mode==="r") {
        replaced=true;
        await second.transaction("rw",second.assets,second.blobs,async()=>{
          await second.assets.put({...row,updatedAt:"2025-01-08T00:00:00.000Z",contentHash:nextHash});
          await second.blobs.put({id,blob:fixture(5)});
        });
      }
      return result;
    };
    try { check((await sync.syncCloudflare()).status==="synced","baseline rejected"); }
    finally { db.transaction=transact; }
    check(replaced && await fileHash()===nextHash && (await db.assets.get(id)).contentHash===nextHash,
      "concurrent replacement was not preserved");
    check(sentFiles.length===1 && sentFiles[0]===originalHash && sentRows.length===1 &&
      sentRows[0].blobHash===originalHash && sentRows[0].payload===stableStringify(row) &&
      sync.loadCloudflareSyncBaseline().blobs[id]===originalHash, "mixed metadata and original revisions");
    // Isolate the download tests by restoring just the two synthetic rows.
    await second.transaction("rw",second.assets,second.blobs,async()=>{
      await second.assets.put(row);
      await second.blobs.put({id,blob:fixture(1)});
    });
    const baseline = localStorage.getItem(sync.CLOUDFLARE_SYNC_BASELINE_KEY), sent = writes;
    check(!!baseline && sent>0, "no initial baseline");
    for (transfer of ["corrupt","race"]) {
      let caught;
      try { await sync.syncCloudflare(); } catch (e) { caught=e; }
      check(/校验|变化/.test(caught?.message),"unsafe download accepted " + transfer + " " + caught);
      check(await fileHash()===await digest(fixture(transfer==="race"?3:1)), "overwrote local bytes");
      check((await db.assets.get(id)).updatedAt===row.updatedAt && writes===sent &&
        localStorage.getItem(sync.CLOUDFLARE_SYNC_BASELINE_KEY)===baseline, "failed pull acknowledged");
    }
    check(downloads===2, "fault did not reach download");
    // Put back this fixture's original revision to exercise the normal success path.
    await second.blobs.put({id,blob:fixture(1)});
    transfer = "clean";
    const pulled = await sync.syncCloudflare();
    check(pulled.status==="synced" && pulled.downloadedBlobs===1 && writes===sent &&
      await fileHash()===change.blobHash, "valid retry failed");
    const ack = sync.loadCloudflareSyncBaseline(), stored = await db.assets.get(id);
    check(stored.updatedAt==="2025-02-01T00:00:00.000Z" && ack.cursor===1 &&
      ack.blobs[id]===change.blobHash && ack.records["assets:"+id]===change.contentHash,
      "retry failed to acknowledge the matching bytes and metadata");
    return {coherentUpload:true,rejected:2,successfulRetry:true,connections:2,cursor:ack.cursor};
  } finally { window.fetch=native; second.close(); }
}

async function quota() {
  const {db,queue,digest,check,fixture} = window.fx;
  const n = await db.assets.count(), events = await db.events.count();
  const batch = [fixture(11),fixture(12),fixture(13)];
  const original = db.blobs.bulkAdd;
  let attempts = 0, injectedId;
  db.blobs.bulkAdd = async function(rows,...args) {
    const result=await original.call(this,rows,...args);
    if (++attempts === 2) {
      injectedId = rows[0].id;
      throw new DOMException("synthetic full disk","QuotaExceededError");
    }
    return result;
  };
  const start = performance.now();
  let result;
  try { result=await queue.importBatch(batch); } finally { db.blobs.bulkAdd=original; }
  const elapsedMs = Math.round(performance.now()-start);
  check(injectedId && attempts===2 && result.map(r=>r.status).join()==="added,failed,pending" &&
    result.slice(1).every(r=>r.error?.includes("空间不足")), "quota status " + JSON.stringify(result));
  check(!await db.assets.get(injectedId) && !await db.blobs.get(injectedId), "partial transaction persisted");
  const first=result[0].assetId;
  check(await db.assets.count()===n+1 && await db.blobs.count()===n+1 &&
    await digest((await db.blobs.get(first)).blob)===await digest(batch[0]),"previous success corrupted");
  check(await db.events.count()===events, "events created during library import");
  db.close();
  return {first,n,events,elapsedMs};
}

async function retry(partial) {
  const {db,queue,digest,check,fixture,snapshot} = window.fx;
  const {DEFAULT_WORKSPACE_ID,DEFAULT_COLLECTION_ID} = await import("/src/db.ts");
  const {createAlbum,setCover} = await import("/src/lib/memory/albumRepository.ts");
  const {MEDIA_LIMIT} = await import("/src/lib/memory/mediaRepository.ts");
  check(MEDIA_LIMIT===25*1024*1024,"25 MiB boundary changed");
  check(queue.readPendingImports().map(r=>r.status).join()==="failed,pending", "cold queue");
  const first = fixture(11);
  const retry = await queue.importBatch([new File([first],"renamed.bin",{type:first.type}),fixture(12),fixture(13)]);
  check(retry[0].assetId===partial.first && retry.map(r=>r.status).join()==="reused,added,added" &&
    !queue.readPendingImports().length,"reselected file duplicated or pending lost");
  const broad = Array.from({length:48},(_,i)=>fixture(i+20,65536));
  const boundary = fixture(91,MEDIA_LIMIT);
  const start = performance.now();
  const imported = await queue.importBatch([...broad, broad[20], boundary, fixture(92,MEDIA_LIMIT+1),
    new File([],"empty.bin"),new File(["invalid-image"],"bad.png",{type:"image/png"})]);
  const elapsedMs = Math.round(performance.now()-start);
  check(imported.slice(0,48).every(r=>r.status==="added") && imported[48].status==="reused" &&
    imported[48].assetId===imported[20].assetId,"large batch dedup");
  const [ok,over,empty,bad]=imported.slice(49);
  check(ok.status==="added" && over.status==="failed" && /25 MiB/.test(over.error) &&
    empty.status==="failed" && bad.status==="added" && bad.warning?.includes("预览"),"boundary or decoder");
  check(await digest((await db.blobs.get(ok.assetId)).blob)===await digest(boundary),"boundary bytes");
  check(await db.assets.count()===partial.n+53 && await db.blobs.count()===partial.n+53 &&
    await db.events.count()===partial.events,"expected 53 additional originals and no additional events");
  const album=await createAlbum(DEFAULT_WORKSPACE_ID,{name:"M6"},[partial.first,ok.assetId]);
  await setCover(DEFAULT_WORKSPACE_ID,album,partial.first);
  const {readTimelineEvents}=await import("/src/lib/memory/compatibility.ts");
  const legacy=(await readTimelineEvents({kind:"collection",id:DEFAULT_COLLECTION_ID})).map(e=>e.id);
  check(legacy.length>0,"legacy projection unavailable");
  const result = {legacy,first:partial.first,boundary:ok.assetId,album:album.id,fingerprint:await snapshot(),
    metrics:{elapsedMs,attempted:imported.length,storageBytes:(await navigator.storage.estimate()).usage}};
  db.close();
  return result;
}

async function recover(saved) {
  const {db,check,snapshot} = window.fx;
  const {createBackup,inspectBackupText,restoreBackup} = await import("/src/backup.ts");
  const {restorePaused} = await import("/src/lib/portableWorkspace.ts");
  const {readTimelineEvents,inspectOriginals} = await import("/src/lib/memory/compatibility.ts");
  const {DEFAULT_COLLECTION_ID} = await import("/src/db.ts");
  const {CLOUDFLARE_SYNC_BASELINE_KEY} = await import("/src/sync/cloudflare.ts");
  check(await snapshot()===saved.fingerprint,"reopening changed an original or relation");
  const audit=await inspectOriginals();
  check(!audit.missing.length && !audit.orphaned.length && !audit.duplicates.length && !audit.unresolved.length,
    "incomplete asset set");
  const {text} = await createBackup();
  const pkg=await inspectBackupText(text);
  check(pkg.formatVersion===7 && !text.includes("empty.bin") && !text.includes("mock.invalid"),
    "transient or private fields leaked");
  const baseline = localStorage.getItem(CLOUDFLARE_SYNC_BASELINE_KEY);
  check(!!baseline && !restorePaused(),"expected live fixture cursor");
  // Keep an additional local edit so that a partial restore is observable.
  const key = saved.legacy[0];
  await db.events.update(key,{title:"changed after export"});
  const edited = await snapshot();
  check(edited!==saved.fingerprint,"missing local edit");
  let injected=false, caught;
  const write=db.blobs.bulkPut;
  db.blobs.bulkPut=async function(...args) {
    await write.apply(this,args);
    injected=true;
    throw Error("M6 injected transaction failure");
  };
  try { await restoreBackup(pkg,"replace"); } catch(e) { caught=e; }
  finally { db.blobs.bulkPut=write; }
  check(injected && caught?.message.includes("M6 injected"),"wrong restore failure " + caught);
  db.close(); await db.open();
  check(await snapshot()===edited && !restorePaused() && localStorage.getItem(CLOUDFLARE_SYNC_BASELINE_KEY)===baseline,
    "restore damaged bytes, tables or sync baseline");
  const old=await readTimelineEvents({kind:"collection",id:DEFAULT_COLLECTION_ID});
  check(JSON.stringify(old.map(r=>r.id))===JSON.stringify(saved.legacy) &&
    old[0].title==="changed after export" && await snapshot()===edited,"old read path after abort");
  await restoreBackup(pkg,"replace");
  check(restorePaused() && !localStorage.getItem(CLOUDFLARE_SYNC_BASELINE_KEY),"automatic upload risk");
  check(await snapshot()===saved.fingerprint,"successful restore did not reproduce the snapshot");
  db.close();
  return {rollbackVerified:true,legacyReadable:true,verifiedRestore:true,originals:pkg.payload.blobs.length};
}

async function verify(saved) {
  const {db,digest,fixture,snapshot,check} = window.fx;
  const {removeUnusedOriginal} = await import("/src/lib/memory/usage.ts");
  const {syncCloudflare} = await import("/src/sync/cloudflare.ts");
  const {restorePaused} = await import("/src/lib/portableWorkspace.ts");
  check(restorePaused(),"lost user confirmation gate");
  let attempted=0;
  const native=window.fetch;
  window.fetch=async()=>{++attempted; throw Error("unexpected request");};
  try {
    for (const ack of [false,true]) {
      let caught;
      try { await syncCloudflare(undefined,ack); } catch(e) { caught=e; }
      check(caught && (ack ? /不支持独立相册/ : /覆盖恢复/).test(caught.message), "unsafe sync " + caught);
    }
  } finally { window.fetch=native; }
  check(!attempted && restorePaused(),"unsafe network or cursor resume");
  check((await db.albums.get(saved.album)).coverAssetId===saved.first &&
    await digest((await db.blobs.get(saved.boundary)).blob)===await digest(fixture(91,25*1024*1024)) &&
    !await removeUnusedOriginal(saved.first) && await snapshot()===saved.fingerprint,"final state mismatch");
  db.close();
  return {outbound:attempted,protected:true,paused:true};
}

// Simulate just the files supplied by a picker. Browser emulation cannot grant OS permissions.
async function mobileSelection() {
  const {db}=await import("/src/db.ts");
  const storeURL=performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name;
  const {useAppStore}=await import(storeURL||"/src/store.ts");
  const state=useAppStore.getState;
  const check=(ok,label)=>{ if (!ok) throw Error(label); };
  const delay=()=>new Promise(resolve=>setTimeout(resolve,50));
  const counts=async()=>Promise.all([db.assets.count(),db.blobs.count(),db.events.count(),db.assetRefs.count()]);
  const before=await counts();
  let input=document.querySelector("[data-asset-upload]");
  check(state().ready && input.multiple && !state().importing,"picker not ready");
  input.dispatchEvent(new Event("cancel",{bubbles:true}));
  await delay();
  check((await counts()).join()===before.join() && !state().importing,"cancel changed data");
  const canvas=document.createElement("canvas");
  canvas.width=96;canvas.height=64;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#226457";ctx.fillRect(0,0,96,64);
  const png=await new Promise(resolve=>canvas.toBlob(resolve));
  const photo=new File([png],"m6-mobile-selection.png",{type:"image/png"});
  let id;
  for (let step=0;step<2;step++) {
    const dt=new DataTransfer();
    dt.items.add(photo);
    input.files=dt.files;
    input.dispatchEvent(new Event("change",{bubbles:true}));
    check(!input.files.length && state().importing,"picker did not reset or import did not start");
    for(let i=0;i<200 && state().importing;i++) await delay();
    check(state().importProgress.map(r=>r.status).join()===(step?"reused":"added"),"incorrect import result");
    const list=(await db.assets.toArray()).filter(a=>a.name===photo.name);
    check(!state().importing && list.length===1 && (!step || list[0].id===id),"reselection changed identity");
    id=list[0].id;
    check((await counts()).join()===[before[0]+1,before[1]+1,before[2],before[3]].join(),"unexpected links or copies");
    const bytes=new Uint8Array(await (await db.blobs.get(id)).blob.arrayBuffer());
    const source=new Uint8Array(await photo.arrayBuffer());
    check(bytes.length===source.length && bytes.every((v,i)=>v===source[i]),"picker bytes differ");
    // Each import navigates to its summary, unmounting the previous picker.
    for(let i=0;i<100 && !document.querySelector("[data-import-summary]");i++) await delay();
    check(document.querySelector("[data-import-summary]"),"no import result");
    document.querySelector("[data-memory-section=all]").click();
    for(let i=0;i<100 && !document.querySelector("[data-asset-upload]");i++) await delay();
    input=document.querySelector("[data-asset-upload]");
    check(input?.isConnected,"picker was not restored");
  }
  window.mobileAssetId=id;
  return {cancelled:true,selected:1,reselected:1,newOriginals:1,newEvents:0};
}

test().catch(error => {console.error(error);process.exitCode=1;});
