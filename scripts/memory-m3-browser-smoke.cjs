// Node 20: node --experimental-websocket scripts/memory-m3-browser-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-m3-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout " + fn);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file));
  const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const result = JSON.parse(data);
    if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 30000);
    pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || expression);
    return result.result.value;
  };
  try {
    await send("Runtime.enable");
    const visit=async(path,marker)=>{
      await send("Page.navigate",{url:appOrigin+path});
      await until(()=>js("!!document.querySelector("+JSON.stringify(marker)+")"));
    };
    const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<600});
    const invoke=fn=>js("("+fn.toString()+")()");
    const shot=async(name)=>{
      const out=path.resolve("artifacts/m3-ui");
      fs.mkdirSync(out,{recursive:true});
      const {data}=await send("Page.captureScreenshot",{format:"png"});
      fs.writeFileSync(path.join(out,name+".png"),Buffer.from(data,"base64"));
    };
    if (process.argv.includes("--collections")) {
      await require("./library-collections-checks.cjs")({visit,invoke,js,send,size,shot,setup});
      assert.deepEqual(errors,[]);
      console.log("COLLECTIONS_BROWSER_PASSED");
      return;
    }
    await size(1260,840);
    await visit("/library","[data-asset-upload]");
    await invoke(setup);
    console.log("T07–T09",await invoke(importAndCorrect));
    await shot("organize");
    for (const [width,height] of [[390,844],[320,680],[844,390],[820,1060]]) {
      await size(width,height);await invoke(fitImport);
      if (width===390)await shot("import-mobile");
    }
    await size(1260,840);
    console.log("T11–T12",await invoke(albums));
    await shot("album");
    for (const [width,height] of [[820,1050],[390,844],[320,680],[844,390]]) {
      await size(width,height);
      await invoke(checkFit);
      if(width===390)await shot("album-mobile");
    }
    await size(390,844);
    console.log("Mobile",await invoke(mobile));
    await shot("picker");
    await size(1250,820);
    console.log("Atomicity",await invoke(checkWrites));
    await visit("/","[data-home-import]");
    await invoke(setup);
    console.log("Home",await invoke(home));
    await visit("/journal","[data-journal]");
    await invoke(setup);
    console.log("Journal",await invoke(journal));
    await visit("/timeline","[data-event-inspector]");
    await invoke(setup);
    console.log("Inspector",await invoke(inspector));
    await visit("/library?section=albums","[data-open-album]");
    await invoke(setup);
    console.log("Recovery",await invoke(recovery));
    await visit("/library?section=import","[data-import-panel]");
    await invoke(setup);
    console.log("T09–T10",await invoke(edgeCases));
    assert.deepEqual(errors,[]);
    console.log("M3_BROWSER_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-m3-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});

async function setup() {
  const {db}=await import("/src/db.ts");
  const {useAppStore}=await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name||"/src/store.ts");
  const state=useAppStore.getState;
  const check=(value,label)=>{if(!value) throw Error(label);};
  const wait=async(fn,label)=>{
    for(let i=0;i<200;i++){
      if(await fn())return;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    throw Error("Timeout "+label+" "+document.body.innerText.slice(-400));
  };
  const el=s=>document.querySelector(s);
  const click=async s=>{
    await wait(()=>el(s)&&!el(s).disabled,s);
    el(s).click(); await new Promise(resolve=>setTimeout(resolve,35));
  };
  const set=async(s,value)=>{
    await wait(()=>el(s),s);
    const element=el(s), select=element.tagName==="SELECT";
    Object.getOwnPropertyDescriptor(select?HTMLSelectElement.prototype:HTMLInputElement.prototype,"value").set.call(element,value);
    element.dispatchEvent(new Event(select?"change":"input",{bubbles:true}));
    await new Promise(resolve=>setTimeout(resolve,35));
  };
  const photo=async(color,name)=>{
    const canvas=document.createElement("canvas");
    canvas.width=320; canvas.height=240;
    const ctx=canvas.getContext("2d"),fill=ctx.createLinearGradient(0,0,320,240);
    fill.addColorStop(0,color);fill.addColorStop(1,"#f9de9f");ctx.fillStyle=fill;ctx.fillRect(0,0,320,240);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    return new File([blob],name,{type:"image/png"});
  };
  const choose=(selector,files)=>{
    const dt=new DataTransfer(); files.forEach(f=>dt.items.add(f));
    el(selector).files=dt.files; el(selector).dispatchEvent(new Event("change",{bubbles:true}));
  };
  await wait(()=>state().ready,"store");
  window.test={db,state,check,wait,el,click,set,photo,choose};
}

async function importAndCorrect(){
  const {db,state,check,wait,el,click,set,photo,choose}=window.test;
  const n=await db.events.count(), f=await photo("#2a7d85","lake.png");
  choose("[data-asset-upload]",[f,new File([f],"other.png",{type:f.type}),await photo("#a54339","lake.png"),await photo("#3b5da1","sea.png")]);
  await wait(()=>!state().importing&&el("[data-import-summary]"),"upload");
  const results=state().importProgress;
  check(results.map(r=>r.status).join()==="added,reused,added,added",JSON.stringify(results));
  check(results[0].assetId===results[1].assetId && await db.assets.count()===3 && await db.blobs.count()===3,"dedup");
  check(await db.events.count()===n && !await db.assetRefs.count(),"implicit event");
  const all=()=>db.assets.toArray();
  check((await all()).every(a=>!a.captureDay),"unknown dates");
  await click("[data-pick-recent]");await click("[data-organize-time]");
  await set("[data-capture-day]","2025-08-02");await click("[data-capture-save]");
  await wait(()=>!el("[data-capture-editor]"),"date correction");
  check((await all()).every(a=>a.captureDay==="2025-08-02"),"batch correction");
  await click("[data-organize-time]");await click("[data-capture-undo]");await click("[data-capture-save]");
  await wait(()=>!el("[data-capture-editor]"),"undo");
  check((await all()).every(a=>!a.captureDay),"undo batch");
  await click("[data-organize-event]");await click("[data-organize-new]");
  await set("[data-organize-title]","海边");await set("[data-organize-date]","2025-08-03");
  check(!el("[data-organize-occurred]").checked,"capture date is not proof");
  await click("[data-organize-occurred]");
  await click("[data-organize-confirm]");
  await wait(()=>!el("[data-organize-confirm]"),"event");
  check(await db.events.count()===n+1 && await db.assetRefs.count()===3,"confirmed once");
  const e=state().events.find(e=>e.title==="海边");window.test.e=e;
  check(e.occurrenceStatus==="occurred","confirmed photo event");
  await click("[data-pick-recent]");await click("[data-organize-event]");
  await set("[data-organize-target]",e.id);await click("[data-organize-confirm]");
  await wait(()=>!el("[data-organize-confirm]"),"attach");
  check(await db.assetRefs.count()===3 && await db.blobs.count()===3,"idempotent");
  await click("[data-pick-recent]");
  await wait(()=>document.querySelectorAll("[data-organize-asset] img").length===3,"thumbnails");
  return "3 originals, 1 reuse, 0 inferred events, correction + undo, confirmed event";
}

async function albums(){
  const {db,state,check,wait,el,click,set,e}=window.test;
  window.confirm=()=>true;
  const n=await db.events.count();
  await click("[data-organize-album]");await click("[data-album-create]");
  await set("[data-album-name]","沿海旅行");await click("[data-album-save]");
  await wait(()=>document.querySelectorAll("[data-album-asset]").length===3,"members");
  const id=el("[data-album-detail]").dataset.albumDetail;
  window.test.album=id;
  const first=el("[data-album-asset]").dataset.albumAsset;
  await click("[data-move-asset='1']");await wait(()=>el("[data-album-asset]").dataset.albumAsset!==first,"reorder");
  await click("[data-cover-asset='"+first+"']");
  await wait(async()=>(await db.albums.get(id)).coverAssetId===first,"cover");
  await set("[data-tag-input]","海岸");await click("[data-tag-add]");
  await wait(()=>el("[data-edit-tag]"),"tag");
  await click("[data-album-back]");await click("[data-album-tab='timelines']");
  await click("[data-timeline-create]");await set("[data-timeline-name]","旅行线");await click("[data-timeline-save]");
  await click("[data-link-album]");
  await wait(()=>el("[data-unlink-album]"),"binding");
  check(await db.events.count()===n && !await db.timelineEvents.count(),"implicit timeline event");
  await click("[data-timeline-add]");await click("[data-pick-event='"+e.id+"']");await click("[data-picker-confirm]");
  await wait(()=>el("[data-timeline-event]"),"event membership");
  await click("[data-timeline-snapshot]");
  await wait(async()=>await db.albums.count()===2,"snapshot");
  check(await db.albumAssets.count()===6 && await db.blobs.count()===3,"snapshot byte reuse");
  await click("[data-album-back]");await click("[data-album-tab='albums']");
  await click("[data-open-album='"+id+"']");
  await click("[data-remove-asset='"+first+"']");
  await wait(()=>!el("[data-album-asset='"+first+"']"),"remove one");
  await click("[data-memory-trash]");await click("[data-album-tab='trash']");
  await click("[data-memory-restore='"+id+"']");
  await wait(async()=>!(await db.albums.get(id)).deletedAt,"restore");
  await click("[data-album-tab='albums']");await click("[data-open-album='"+id+"']");
  await wait(()=>document.querySelectorAll("[data-album-asset]").length===2,"no resurrection");
  check(await db.blobs.count()===3 && await db.events.count()===n,"owner preservation");
  return "cover, order, tag, binding, snapshot, remove, restore";
}

async function checkFit(){
  const {check,el}=window.test;
  await new Promise(r=>setTimeout(r,130));
  for (const selector of ["[data-album-panel]","[data-album-detail]","nav[aria-label='资料库视图']"]) {
    const div=el(selector);
    check(div && div.scrollWidth<=div.clientWidth+1,selector+" width "+window.innerWidth+" "+div?.scrollWidth+"/"+div?.clientWidth);
  }
}

async function mobile(){
  const {check,wait,el,click}=window.test;
  await click("[data-album-add]");await wait(()=>el("[data-pick-asset]"),"mobile picker");
  const confirm=el("[data-picker-confirm]").getBoundingClientRect();
  check(confirm.bottom<=innerHeight && confirm.left>=0 && confirm.right<=innerWidth,"mobile controls");
  return "picker fits";
}

async function checkWrites(){
  const {check,state,db,photo,e}=window.test;
  const f=await photo("#2a7d85","same-again.png");
  await state().addAssets(e.id,[f,f]);
  check(await db.assetRefs.count()===3,"attach must dedup");
  const payload={title:"新日记",description:"测试",date:"2025-08-03",category:"未分类",tags:[],files:[f,f],requestId:"evt_test_retry"};
  await Promise.all([state().createEvent(payload),state().createEvent(payload)]);
  check(await db.assetRefs.where("eventId").equals(payload.requestId).count()===1 && await db.blobs.count()===3,"request id");
  const count=await db.events.count();
  let rejected=false;
  try {await state().createEvent({...payload,requestId:"bad",files:[await photo("#123456","new.png"),new File([],"empty.jpg")]});}
  catch{rejected=true;}
  check(rejected && await db.events.count()===count && await db.blobs.count()===3,"invalid attachment rollback");
  const docs=await state().importAssets([new File(["bytes"],"file.txt",{type:"text/plain"}),new File([],"empty.png")]);
  check(docs[0].status==="added" && docs[1].status==="failed","batch partial");
  const [p,q]=await Promise.all([photo("#777777","concurrent.png"),photo("#777777","same.png")]);
  const {importBatch}=await import("/src/lib/memory/import/queue.ts");
  const [[a],[b]]=await Promise.all([importBatch([p]),importBatch([q])]);
  check(a.assetId && a.assetId===b.assetId && await db.blobs.count()===5,"concurrent writes "+JSON.stringify([a,b]));
  const replacement=await photo("#553311","changed.png");
  window.confirm=()=>false;
  await state().replaceAsset(docs[0].assetId,replacement);
  check((await db.assets.get(docs[0].assetId)).byteRevision===1,"cancel replacement");
  window.confirm=()=>true;
  await state().replaceAsset(docs[0].assetId,replacement);
  check((await db.assets.get(docs[0].assetId)).byteRevision===2,"replace revision");
  // Simulate another tab changing the visible asset before this tab starts preparing.
  const id=docs[0].assetId, next=await photo("#931d90","third.png");
  const {prepareReplacement,replaceMedia}=await import("/src/lib/memory/mediaRepository.ts");
  const change=await prepareReplacement(id,next);
  await db.transaction("rw",db.assets,db.blobs,()=>replaceMedia(id,next,change));
  const committed=await db.assets.get(id);
  let stale=false;
  try { await state().replaceAsset(id,await photo("#bb1122","fourth.png")); }
  catch(error) { stale=/原件已变动/.test(error.message); }
  check(stale && committed.byteRevision===3 && (await db.assets.get(id)).contentHash===committed.contentHash &&
    state().assets.find(a=>a.id===id).byteRevision===3,"stale replacement");
  await state().deleteEvent(payload.requestId);
  return "cross-entry, concurrent, rollback, replacement";
}

async function home(){
  const {check,wait,choose,state,db,photo}=window.test;
  const n=await db.events.count();
  choose("[data-home-import]",[await photo("#2a7d85","same-home.png")]);
  await wait(()=>!state().importing&&state().importProgress.length>0,"home import");
  check(state().importProgress[0].status==="reused" && await db.blobs.count()===5 && await db.events.count()===n,"home dup");
  const candidate=await photo("#efeaec","cancel.png");
  state().openPhotoEvent([candidate]);
  await wait(()=>document.querySelector("[data-event-entry]"),"draft");
  state().closeEditor();
  check(await db.events.count()===n && await db.blobs.count()===5,"cancel draft");
  await wait(()=>!document.querySelector("[data-event-entry]"),"draft dismissed");
  // Fail only the read after the transaction commits. Closing the saved
  // form prevents duplicate submissions when the list cannot refresh.
  const read=db.presentations.toArray, alert=window.alert;
  let warning="";
  try{
    state().openPhotoEvent([await photo("#2a7d85","retry-home.png")]);
    await wait(()=>document.querySelector("[data-event-entry] form"),"second draft");
    window.alert=message=>{warning=message;};
    db.presentations.toArray=()=>Promise.reject(Error("post-write read"));
    document.querySelector("[data-event-entry] form").requestSubmit();
    await wait(()=>warning && !document.querySelector("[data-event-entry]"),"durable save");
    check(/已经保存/.test(warning)&&await db.events.count()===n+1&&await db.blobs.count()===5,"refresh failure after commit");
  }finally{db.presentations.toArray=read;window.alert=alert;}
  return "reused, draft cancel, committed but failed refresh";
}

async function recovery(){
  const {check,db,state}=window.test;
  const {createBackup,restoreBackup,inspectBackupText}=await import("/src/backup.ts");
  const {readPendingImports}=await import("/src/lib/memory/import/queue.ts");
  check(readPendingImports().some(x=>x.name==="empty.png"),"retry after reload");
  const {text}=await createBackup();
  check(!text.includes("empty.png"),"pending job leaked into backup");
  const input=await inspectBackupText(text);
  await restoreBackup(input,"merge");
  check(await db.albums.count()===4 && await db.timelines.count()===2 && await db.tags.count()===2,"mapped");
  await inspectBackupText((await createBackup()).text);
  await restoreBackup(input,"replace");
  check(await db.blobs.count()===5 && await db.albums.count()===2,"restore");
  const e=state().events.find(e=>e.title==="海边");
  await state().deleteEvent(e.id);
  check((await db.timelineEvents.toArray()).every(r=>!!r.removedAt),"event removal");
  await inspectBackupText((await createBackup()).text);
  check(await db.blobs.count()===5,"retention");
  return "pending retry, v7 merge + replace, owner deletion";
}

async function fitImport(){
  const {check,el}=window.test;
  await new Promise(r=>setTimeout(r,100));
  for (const key of ["time","album","event"]){
    const btn=el("[data-organize-"+key+"]"), r=btn.getBoundingClientRect();
    check(r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight
      && btn.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),"obscured "+key+" "+innerWidth);
  }
}

async function journal(){
  const {db,wait,click,choose,check,photo,el}=window.test;
  const n=await db.events.count();
  await click("[data-mode=card]");
  await click('.journal-tabs[aria-label="当天记录"] button:first-child');
  await click(".journal-tabs:not([aria-label]) button:nth-child(2)");
  await wait(()=>el("[data-journal-photos]"),"journal photos");
  choose("[data-journal-photos]",[await photo("#2a7d85","journal.png")]);
  await wait(()=>el("img[alt='待添加照片']"),"draft image");
  await click("[data-save-journal]");
  await wait(()=>!el("[data-journal-editor]"),"save journal");
  check(await db.blobs.count()===5 && await db.events.count()===n+1,"journal import");
  return "reused";
}

async function edgeCases(){
  const {state,db,click,check,wait,el,photo}=window.test;
  window.confirm=()=>true;
  const pending=await import("/src/lib/memory/import/queue.ts");
  await click("[data-clear-reminders]");
  await wait(()=>!el("[data-clear-reminders]"),"clear old failures");
  check(!pending.readPendingImports().length,"clear pending markers");
  const snapshot=async()=>JSON.stringify([await db.blobs.count(),await db.assets.count(),await db.events.count()]);
  const before=await snapshot();
  const job=state().importAssets([await photo("#413238","stop.png")]);
  state().cancelImport();
  const cancelled=await job;
  check(cancelled[0].status==="cancelled" && await snapshot()===before,"cancel batch");
  Object.defineProperty(document,"hidden",{configurable:true,value:true});
  try{
    const [result]=await state().importAssets([new File(["hidden"],"hidden.txt",{type:"text/plain"})]);
    check(result.status==="cancelled" && await snapshot()===before,"hidden before import");
  }finally{delete document.hidden;}
  const failed=await state().importAssets([new File([],"empty.jpg"),new File([new Uint8Array(25*1024*1024+1)],"over-limit.bin")]);
  check(failed.every(i=>i.status==="failed") && await snapshot()===before,"empty/oversize");
  const [unsupported,broken]=await state().importAssets([new File(["original-still"],"still.heic",{type:"image/heic"}),
    new File(["original-movie"],"video.mp4",{type:"video/mp4"})]);
  for(const [r,bytes] of [[unsupported,"original-still"],[broken,"original-movie"]]){
    check(r.status==="added" && r.warning && r.assetId,"preview failure isolation");
    check((await db.assets.get(r.assetId)).captureDay===undefined && await (await db.blobs.get(r.assetId)).blob.text()===bytes,"byte retention");
  }
  const count=await db.assets.count();
  const usageURL=performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/lib/memory/usage.ts")?.name;
  check(usageURL,"loaded usage module");
  const {queryAssetUsage,withConfirmedUsage}=await import(usageURL);
  const member=(await db.albumAssets.toArray()).find(r=>!r.removedAt);
  const album=await db.albums.get(member.albumId);
  const setting=await db.settings.get("activeWorkspaceId");
  const own=await queryAssetUsage(member.assetId);
  check(own.sources.some(s=>s.objectId===album.id && s.label.includes(album.name)),"own album visibility "+JSON.stringify([usageURL,setting?.value,state().activeWorkspaceId,album.workspaceId,own]));
  await db.settings.put({key:"activeWorkspaceId",value:"other"});
  try{
    const usage=await queryAssetUsage(member.assetId);
    check(usage.sources.some(s=>s.key==="album:restricted")&&!JSON.stringify(usage).includes(album.name),"hidden workspace album");
    let refused=false,wrote=false;
    try{await withConfirmedUsage(member.assetId,usage.sources,async()=>{wrote=true;});}catch{refused=true;}
    check(refused && !wrote,"blocked hidden replacement");
    check(!await state().deleteAsset(member.assetId),"cross-space guard");
  }finally{await db.settings.put(setting);}
  let blocked=false;
  window.alert=()=>{blocked=true;};
  await state().createWorkspace("新空间","隔离验证","#286956");
  check(!await state().deleteWorkspace(album.workspaceId)&&blocked&&!!await db.workspaces.get(album.workspaceId),"workspace owner guard");
  const current=await db.settings.get("activeWorkspaceId");
  await db.settings.put(setting);
  try {
    const other=await queryAssetUsage(member.assetId);
    check(other.sources.some(s=>s.key==="album:restricted")&&!JSON.stringify(other).includes(album.name),"stale tab visibility");
  }finally{await db.settings.put(current);}
  check(await db.assets.count()===count,"owner originals");
  const {createBackup,inspectBackupText}=await import("/src/backup.ts");
  await inspectBackupText((await createBackup()).text);
  return "cancel, clear reminders, empty, oversize, unsupported media, private owners, workspace guard";
}

async function inspector(){
  const {db,state,check,el,click,wait,choose,photo}=window.test;
  const target=state().events.find(e=>e.title==="海边");
  state().selectEvent(target.id);
  if(el("[data-event-inspector][data-collapsed=true]"))await click("[data-event-inspector] button");
  const selector="[data-event-inspector] input[multiple]";
  await wait(()=>el(selector),"expanded inspector");
  const updated=(await db.events.get(target.id)).updatedAt;
  choose(selector,[await photo("#2a7d85","inspector.png")]);
  await wait(async()=>(await db.events.get(target.id)).updatedAt!==updated,"inspector write");
  check(await db.blobs.count()===5 && await db.assetRefs.where("eventId").equals(target.id).count()===3,"inspector reuse");
  return "reused";
}
