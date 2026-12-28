// Exercise the existing-schema picker with an isolated Edge profile and synthetic records.
// Requires the existing Vite server at the task Vite origin; run with node --experimental-websocket.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-picker-"));
const edgePath = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const edge = spawn(edgePath, ["--headless=new", "--disable-gpu","--window-size=1360,880","--disable-features=CalculateNativeWinOcclusion", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, attempts = 260) { for (let i = 0; i < attempts; i += 1) { const value = await fn(); if (value) return value; await sleep(65); } throw Error("Timeout " + label); }
async function main() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description); if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" ")); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 20000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const wait=selector=>until(()=>js("!!document.querySelector("+JSON.stringify(selector)+")"),selector);
  const click=async selector=>{
    await wait(selector);
    const point=await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});
      el.scrollIntoView({block:"center",inline:"center"});
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if (!el.contains(document.elementFromPoint(x,y))) throw Error("Covered control: "+el.outerHTML.slice(0,100));
      return {x,y};
    })()`);
    for(const type of ["mousePressed","mouseReleased"])await send("Input.dispatchMouseEvent",{type,...point,button:"left",clickCount:1});
    await sleep(100);
  };
  const size=width=>send("Emulation.setDeviceMetricsOverride",{width,height:840,deviceScaleFactor:1,mobile:width<600});
  const dir="artifacts/visual/picker-"+Date.now();
  fs.mkdirSync(dir,{recursive:true});
  try {
    await send("Page.bringToFront");
    await send("Runtime.enable");
    await size(1360);
    await send("Page.navigate",{url:appOrigin+"/timeline?mode=showcase&pick=1"});
    await wait("[data-open-replay]");
    await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const s=(await import('/src/store.ts')).useAppStore.getState();
      const stamp={createdAt:'2025-01-01',updatedAt:'2025-01-01',revision:1,sortKey:'a'};
      const workspaceId=s.activeWorkspaceId;
      const record={...stamp,id:'fixture',archivePolicy:'memory',occurrenceStatus:'occurred',title:'冬日回忆',description:'试验',date:'2025-01-01',
        collectionId:s.activeCollectionId,workspaceId,x:500,y:500,width:320,height:200,category:'未分类',tags:[]};
      await db.importantEvents.put({...stamp,id:"futureReminder",title:"未来事项",startDate:"2099-01-01",kind:"exam",priority:"P1"});
      await db.events.bulkPut([record,{...record,id:'second',date:'2025-01-02',title:'第二天'},
        {...record,id:'other',workspaceId:'different'}, {...record,id:'future',occurrenceStatus:'pending',date:'2099-01-01'}]);
      for(const id of ['pic','other','missing','wrongNode','excluded','future','unlinked']){
        await db.assets.put({...stamp,id,name:id,kind:'image',type:'image/svg+xml',tags:[]});
        if(id!=='missing')await db.blobs.put({id,blob:new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="teal"/></svg>'],{type:'image/svg+xml'})});
        if(id!=='unlinked')await db.assetRefs.put({...stamp,id,assetId:id,role:'image',
          eventId:id==='other'||id==='future'?id:id==='excluded'?'second':'fixture',
          ...(id==='wrongNode'?{targetType:'contentNode',targetId:'invalid'}:{})});
      }
      const {readPlaybackShelf}=await import('/src/lib/memory/playbackShelf.ts');
      const read=rules=>db.transaction('r',db.tables,()=>readPlaybackShelf(workspaceId,rules));
      const {readPlaybackBlobs}=await import('/src/features/timeline/sessionSource.ts');
      const keys=['pic','excluded'].map(id=>JSON.stringify([id,stamp.updatedAt]));
      const files=await readPlaybackBlobs(workspaceId,keys,{eventMode:'include',eventIds:['fixture'],categoryIds:[],showImages:true});
      if(files.length!==1||files[0].id!=='pic')throw Error('unscoped blob');
      const allowed=await read({eventMode:'include',eventIds:['fixture'],categoryIds:[],showImages:true});
      if(allowed.originals.length!==1||allowed.originals[0].id!=='pic')throw Error('unscoped media');
      if((await read({eventIds:[],categoryIds:[],showImages:false})).originals.length)throw Error('hidden media');
    })()`);
    await send("Page.reload",{ignoreCache:true});
    await wait("[data-open-replay]");
    await click("[data-open-replay]");
    await wait("[data-memory-picker]");
    await click(".mp-summary button");
    assert.equal(await js("document.querySelectorAll('[data-pick-tab]').length"),3);
    assert.equal(await js("!!document.querySelector('[data-pick-id=\"event:other\"],[data-pick-id=\"event:future\"]')"),false);
    await click('[data-pick-tab="important"]');
    assert.equal(await js("!!document.querySelector('[data-pick-id=\"important:futureReminder\"]')"),false);
    await click('[data-pick-tab="media"]');
    assert.deepEqual(await js("[...document.querySelectorAll('[data-pick-id]')].map(e=>e.dataset.pickId).sort()"),['media:excluded','media:pic']);
    await click('[data-pick-tab="event"]');
    await click('[data-pick-id="event:fixture"]');
    await click('[data-pick-id="event:second"]');
    assert.match(await js("document.querySelector('[data-pick-apply]').textContent"),/2 条/);
    for(const width of [1360,390,320]){
      await size(width);await sleep(360);
      const bounds=await js(`(()=>{const p=document.querySelector('.mp-shell'),r=p.getBoundingClientRect(),b=p.querySelector('[data-pick-apply]').getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom,b.bottom,p.scrollWidth-p.clientWidth]})()`);
      assert.ok(bounds[0]>=-1&&bounds[1]<=width+1&&bounds[2]>=-1&&bounds[3]<=841&&bounds[4]<=841&&bounds[5]<=1,JSON.stringify(bounds));
      const shot=await send('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(dir,width+'.png'),Buffer.from(shot.data,'base64'));
    }
    await size(1360);await sleep(300);
    await click("[data-pick-apply]");
    await wait('[data-replay][data-playing="true"]');
    await click("[data-replay-play]");
    await click('[data-replay-mode="bottom"]');
    await wait('[data-replay="bottom"]');
    await click("[data-replay-pick]");
    await wait("[data-memory-picker]");
    await js(`[...document.querySelectorAll(".mp-pick footer button")].find(b=>b.textContent==="取消").click()`);
    await js(`(()=>{const unit=document.querySelector("[data-replay-unit]");unit.value="photo";unit.dispatchEvent(new Event("change",{bubbles:true}))})()`);
    await wait('[data-replay][data-unit="photo"]');
    await js(`(async()=>{const {db}=await import('/src/db.ts');await db.assetRefs.delete('pic')})()`);
    await until(()=>js("document.body.innerText.includes('内容已变更') && document.querySelector('[data-replay]').dataset.playing==='false'"),"invalidated selection");
    await click('[data-replay-close]');
    await wait('[data-open-replay]');
    assert.ok(!await js('!!document.querySelector("[data-replay]")'));
    assert.deepEqual(errors.filter(Boolean),[]);
    console.log("Picker, workspace isolation, visibility, playback, switching, invalidation and exit passed",dir);
  } finally {
    await send("Browser.close").catch(()=>{});
    ws.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  if(edge.exitCode===null)edge.kill();
  await sleep(450);
  if(path.dirname(profile)===os.tmpdir() && path.basename(profile).startsWith("lw-picker-"))
    try { fs.rmSync(profile,{recursive:true,force:true,maxRetries:3}); } catch { console.warn("Test profile still in use"); }
});
