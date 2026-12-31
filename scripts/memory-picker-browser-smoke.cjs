// Against the isolated M4 + K80 + picker Vite candidate.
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
    await js("document.querySelector("+JSON.stringify(selector)+").click()");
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
      const s=(await import(performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/store.ts')?.name || '/src/store.ts')).useAppStore.getState();
      const stamp={createdAt:'2025-01-01',updatedAt:'2025-01-01',revision:1,sortKey:'a'};
      const workspaceId=s.activeWorkspaceId;
      const record={...stamp,id:'fixture',archivePolicy:'memory',occurrenceStatus:'occurred',title:'冬日回忆',description:'试验',date:'2025-01-01',
        collectionId:s.activeCollectionId,workspaceId,x:500,y:500,width:320,height:200,category:'未分类',tags:[]};
      await db.events.put(record);
      await db.workspaces.put({...stamp,id:'outside',name:'其他空间'});
      await db.collections.bulkPut([
        {...stamp,id:'sibling',workspaceId,name:'旅行栏目',type:'travel'},
        {...stamp,id:'foreign',workspaceId:'outside',name:'外部栏目',type:'timeline'}
      ]);
      await db.events.bulkPut([
        {...record,id:'trip',collectionId:'sibling',title:'同空间旅行',date:'2024-03-08'},
        {...record,id:'secret',collectionId:'sibling',title:'隐藏旅行',archivePolicy:'hidden'},
        {...record,id:'elsewhere',collectionId:'foreign',workspaceId:'outside',title:'其他空间旅行'}
      ]);
      await db.events.bulkPut([
        ['legacy',undefined,undefined],['ordinary','ordinary','occurred'],['pending','memory','pending'],
        ['cancel','ordinary','cancelled'],['missed','memory','notOccurred'],['hidden','hidden','occurred'],
        ['future','ordinary','pending']
      ].map(([name,archivePolicy,occurrenceStatus],i)=>({...record,id:'range-'+name,title:'范围-'+name,
        category:'范围验证',archivePolicy,occurrenceStatus,date:name==='future'?'2099-01-12':'2025-02-0'+(i+1)})));
      await db.timelines.put({...stamp,id:'line',name:'旅程',workspaceId});
      await db.timelineEvents.put({...stamp,id:'member',timelineId:'line',eventId:record.id});
      await db.albums.put({...stamp,id:'album',workspaceId,name:'旅行影集',sortMode:'manual'});
      await db.assets.put({...stamp,id:'pic',name:'旅行照片',kind:'image',type:'image/svg+xml',captureDay:'2025-01-02',tags:[]});
      await db.blobs.put({id:'pic',blob:new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="teal"/></svg>'],{type:'image/svg+xml'})});
      await db.albumAssets.put({...stamp,id:'link',albumId:'album',assetId:'pic'});
    })()`);
    // Page.reload may resolve while CDP can still see the old replay button.
    // Require the new document and its hydrated fixture before the one real click.
    const previousDocument=await js("performance.timeOrigin");
    await send("Page.reload",{ignoreCache:true});
    await until(()=>js(`performance.timeOrigin!==${previousDocument} && document.readyState==="complete" &&
      !!document.querySelector("[data-open-replay]")`),"showcase reload");
    await until(()=>js(`(async()=>{
      const s=(await import(performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/store.ts')?.name || '/src/store.ts')).useAppStore.getState();
      return s.ready && s.events.some(e=>e.id==="fixture" && e.collectionId===s.activeCollectionId &&
        e.occurrenceStatus==="occurred" && e.archivePolicy==="memory") && s.assetUrls.pic;
    })()`),"fixture and album thumbnail loaded");
    await js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    assert.equal(await js("new URLSearchParams(location.search).get('pick')"),"1");
    await click("[data-open-replay]");
    await wait("[data-replay]");
    await wait("[data-memory-picker]");
    await js(`[...document.querySelectorAll(".mp-summary button")].find(b=>b.textContent==="清空").click()`);
    await click('[data-pick-tab="album"]');
    await click('[data-pick-id="album:album"]');
    await click('[data-pick-tab="timeline"]');
    await click('[data-pick-id="timeline:line"]');
    await click('[data-pick-tab="event"]');
    await click('[data-pick-id="event:fixture"]');
    assert.match(await js("document.querySelector('[data-pick-apply]').textContent"),/2 条/);
    for(const width of [1360,390,320]){
      await size(width);await sleep(360);
      const bounds=await js(`(()=>{const p=document.querySelector('.mp-shell'),r=p.getBoundingClientRect(),b=p.querySelector('[data-pick-apply]').getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom,b.bottom,p.scrollWidth-p.clientWidth]})()`);
      assert.ok(bounds[0]>=-1&&bounds[1]<=width+1&&bounds[2]>=-1&&bounds[3]<=841&&bounds[4]<=841&&bounds[5]<=1,JSON.stringify(bounds));
      const shot=await send('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(dir,width+'.png'),Buffer.from(shot.data,'base64'));
    }
    await click("[data-pick-apply]");
    await wait('[data-replay][data-playing="true"]');
    await click("[data-replay-play]");
    await click('[data-replay-mode="bottom"]');
    await wait('[data-replay="bottom"]');
    await click("[data-replay-pick]");
    await wait("[data-memory-picker]");
    await js(`[...document.querySelectorAll(".mp-pick footer button")].find(b=>b.textContent==="取消").click()`);
    await click('[data-replay-mode="card"]');
    await click('[data-replay-events]');
    await wait('[data-event-range]');
    const rows=()=>js(`Array.from(document.querySelectorAll('[data-range-item]'),i=>i.dataset.rangeItem)`);
    const choose=async(label,value)=>{
      await js(`(()=>{const s=document.querySelector('[aria-label="${label}"]');s.value="${value}";s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      await sleep(120);
    };
    for(const width of [1360,768,390,320]){
      await size(width);await sleep(250);
      const bounds=await js(`(()=>{const p=document.querySelector('[data-event-range]').parentElement,r=p.getBoundingClientRect();return [r.left,r.right,p.scrollWidth-p.clientWidth]})()`);
      assert.ok(bounds[0]>=-1&&bounds[1]<=width+1&&bounds[2]<=1,JSON.stringify(bounds));
    }
    const expected=['legacy','ordinary','pending','cancel','missed'].map(k=>'event:range-'+k).sort();
    const initial=await rows();
    assert.deepEqual(initial.filter(k=>k.startsWith('event:range-')).sort(),expected);
    await click('[data-play-range]');
    await wait('[data-replay][data-playing="true"]');
    assert.equal(await js("document.querySelector('.rp-scrub span').textContent"),'1 / '+initial.length);
    await click('[data-replay-events]');
    await click('[data-range-future]');
    await choose('事件分类','范围验证');
    assert.deepEqual((await rows()).sort(),[...expected,'event:range-future'].sort());
    await choose('事件状态','future');
    assert.deepEqual(await rows(),['event:range-future']);
    await click('[data-play-range]');
    await wait('[data-range-status]');
    assert.match(await js("document.querySelector('[data-range-status]').textContent"),/未来计划.*待确认/);
    await click('[data-replay-events]');
    await click('[data-range-future]');
    await click('[data-range-item="event:range-pending"]');
    await click('[data-play-checked]');
    assert.equal(await js("document.querySelector('[data-range-status]').textContent"),'待确认');
    assert.equal(await js("document.querySelector('.rp-scrub span').textContent"),'1 / 1');
    assert.equal(await js("(async()=>{const {db}=await import('/src/db.ts');return (await db.events.get('range-pending')).occurrenceStatus})()"),'pending');
    // Simulate another tab hiding the only selected event during playback.
    await js("(async()=>{const {db}=await import('/src/db.ts');await db.events.update('range-pending',{archivePolicy:'hidden'})})()");
    await wait('.rp-empty');
    assert.equal(await js("document.querySelector('.rp-scrub span').textContent"),'0 / 0');
    await click('[data-replay-events]');
    await choose('事件来源','all');
    assert.ok(!(await rows()).includes('event:range-pending'));
    await js(`[...document.querySelectorAll("[data-event-range] button")].find(b=>b.textContent==="恢复默认回忆范围").click()`);
    await until(()=>js("!document.querySelector('[data-event-range]') && !document.querySelector('.rp-empty')"),'restore normal playback');
    await click('[data-replay-close]');
    await wait('[data-open-replay]');
    assert.ok(!await js('!!document.querySelector("[data-replay]")'));
    await click('[data-exit-showcase]');
    const saved=()=>js(`(async()=>{const {db}=await import('/src/db.ts');return JSON.stringify([
      await db.settings.get('activeCollectionId'),await db.collections.toArray(),await db.events.toArray()])})()`);
    const original=await saved();
    await click('[data-mobile-menu]');
    await click('[data-mobile-nav] [data-all-columns]');
    await wait('[data-column-summary]');
    assert.ok(await js("document.querySelector('[data-column-summary]').scrollWidth<=innerWidth"));
    await click('[data-column-summary] button');
    await wait('[data-manager-row=trip]');
    assert.ok(await js("!!document.querySelector('[data-manager-row=fixture]') && !!document.querySelector('[data-manager-row=secret]') && !document.querySelector('[data-manager-row=elsewhere]')"));
    for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape'});
    await until(()=>js("!document.querySelector('[data-event-manager]')"),'close manager');
    await size(1360);await sleep(320);
    await click('[data-enter-showcase]');
    await wait('[data-column-summary]');
    await wait('[data-event-card=trip]');
    assert.ok(await js("!!document.querySelector('[data-event-card=fixture]') && !document.querySelector('[data-event-card=secret],[data-event-card=elsewhere]')"));
    await click('[data-open-replay]');
    await wait('[data-replay-pick]');
    await click('[data-replay-pick]');
    await click('[data-pick-tab=event]');
    await wait('[data-pick-id="event:trip"]');
    await wait('[data-pick-id="event:trip"][aria-pressed=true]');
    assert.ok(await js(`!!document.querySelector('[data-pick-id="event:fixture"]') && !document.querySelector('[data-pick-id="event:secret"],[data-pick-id="event:elsewhere"]')`));
    await js(`[...document.querySelectorAll(".mp-pick footer button")].find(b=>b.textContent==="取消").click()`);
    await click('[data-replay-close]');
    await click('[data-exit-showcase]');
    assert.equal(await saved(),original,'aggregate browsing must not write records or change default collection');
    if(await js("!!document.querySelector('[data-desktop-sidebar][data-collapsed=true]')"))await click('[data-toggle-desktop-sidebar]');
    await click('[data-collection-id=sibling]');
    assert.ok(!await js("!!document.querySelector('[data-column-summary]')"));
    // Compare the same layout: edit mode clusters detached fixture cards.
    await click('[data-enter-showcase]');
    await wait('[data-event-card=trip]');
    assert.ok(!await js("!!document.querySelector('[data-event-card=fixture]')"));
    await click('[data-exit-showcase]');
    await click('[data-desktop-sidebar] [data-all-columns]');
    await wait('[data-column-summary]');
    assert.deepEqual(errors.filter(Boolean),[]);
    console.log("Picker, duplicate paths, playback, switching and exit passed",dir);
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
