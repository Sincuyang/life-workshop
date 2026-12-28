// Private Edge profile, synthetic records and the task-specific local Vite server.
const { origin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const out = path.resolve("artifacts/visual/relations-"+Date.now()); fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, attempts = 260) { for (let i = 0; i < attempts; i += 1) { if (await fn()) return; await sleep(60); } throw Error("Timeout " + label); }

async function browser(width, height, touch, label, run) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-relations-"));
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-features=CalculateNativeWinOcclusion", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
  let ws;
  try {
    const file = path.join(profile, "DevToolsActivePort"); await until(() => fs.existsSync(file), "CDP port");
    const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0; const pending = new Map(), errors = [];
    ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
    const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method + " " + (params.expression || "").slice(0,110))), 30000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
    const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
    // Page.navigate may resolve while the previous document is still active.
    const navigate = async route => {
      const { loaderId, errorText } = await send("Page.navigate", { url: origin + route });
      assert.ok(!errorText, errorText);
      if (loaderId) await until(async () => (await send("Page.getFrameTree")).frameTree.frame.loaderId === loaderId, route);
      await until(() => js(`(document.querySelector('#root')?.innerText?.trim().length||0)>40`), route);
      await sleep(550);
    };
    const click = selector => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing '+${JSON.stringify(selector)});e.click();})()`);
    const fill = (selector, value) => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing input '+${JSON.stringify(selector)});const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const shot = async name => { await sleep(180); let lastError; for (let attempt = 0; attempt < 3; attempt += 1) { try { const result = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(out, `${label}-${name}.png`), Buffer.from(result.data, "base64")); return; } catch (error) { lastError = error; if (!String(error).includes("CDP timeout Page.captureScreenshot")) throw error; await sleep(350); } } throw lastError; };
    await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setFocusEmulationEnabled",{enabled:true}); await send("Page.bringToFront"); await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: touch, screenWidth: width, screenHeight: height });
    if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    try { await run({ send, js, navigate, click, fill, shot, errors }); }
    finally { if (errors.length) throw Error("Runtime errors: " + errors.slice(0, 4).join("\n")); await send("Browser.close").catch(() => {}); ws.close(); }
  } finally { if (edge.exitCode === null) edge.kill(); await sleep(450); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-relations-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {} } }
}
async function exercise({ send, js, navigate, click, fill, shot }) {
  await navigate("/search");
  const exists = sel => js("!!document.querySelector(" + JSON.stringify(sel) + ")");
  const wait = sel => until(() => exists(sel), sel, 110).catch(async error=>{ console.error(await js("document.body.innerText.slice(-450)"));await shot("failed");throw error;});
  await wait("[data-content-relations=browse]");
  // All records and references are synthetic and written only to the new temporary profile.
  await js(`(async()=>{
    const {db}=await import('/src/db.ts');
    const {useAppStore}=await import('/src/store.ts');
    const exp=await import('/src/lib/exploreRepository.ts');
    const {activeWorkspaceId:ws,activeCollectionId:col}=useAppStore.getState();
    const now=new Date().toISOString();
    const asset={id:"rel_image",name:"天池晨光",category:"摄影",kind:"image",tags:[],size:1,type:"image/png",createdAt:now,updatedAt:now};
    const canvas=document.createElement('canvas');canvas.width=96;canvas.height=72;
    const ctx=canvas.getContext('2d');const grad=ctx.createLinearGradient(0,0,72,60);grad.addColorStop(0,'#f6d9a1');grad.addColorStop(1,'#4a9e9c');ctx.fillStyle=grad;ctx.fillRect(0,0,96,72);
    await db.assets.put(asset);await db.blobs.put({id:asset.id,blob:await new Promise(done=>canvas.toBlob(done))});
    const event={id:"rel_story",workspaceId:ws,collectionId:col,title:"迎着晨光上山",description:"合成记录",tags:[],date:"2025-08-02",category:"旅行",coverAssetId:asset.id,createdAt:now,updatedAt:now,x:0,y:0,width:200,height:180};
    await db.events.put(event);await db.assetRefs.put({id:"rel_link",eventId:event.id,assetId:asset.id,role:"image",createdAt:now});
    const board={id:"rel_board",name:"旅行手账",cards:[{id:"card",title:"天池",fileIds:[asset.id,"missing-file"]}]};
    await db.settings.put({key:"studio.v1."+col,value:[board]});
    const theme=await exp.createExploreTheme(ws,{name:"长白山之旅",description:"合成主题"});
    await exp.addExploreMembers(ws,theme,[{kind:"event",id:event.id}]);
    const hidden=await exp.createExploreTheme(ws,{name:"已回收的摄影集",description:""});
    await exp.addExploreMembers(ws,hidden,[{kind:"asset",id:asset.id}]);await exp.softDeleteExploreTheme(ws,hidden);
  })()`);
  await navigate("/search?q="+encodeURIComponent("天池晨光"));
  const snapshot = () => js(`(async()=>{ const {db}=await import('/src/db.ts');return JSON.stringify(await Promise.all([
    db.events.toArray(),db.assets.toArray(),db.assetRefs.toArray(),db.exploreThemes.toArray(),db.exploreMemberships.toArray(),
    db.settings.where("key").startsWith("studio.v1.").toArray(),db.blobs.count()
  ]))})()`);
  const original=await snapshot();
  const trigger='[data-content-relations="asset:rel_image"]';
  const root="[data-relations-dialog]";
  const body = () => js("document.querySelector('[data-relations-dialog]').innerText");
  const panel = () => js("document.querySelector('[data-cr-detail]').innerText");
  const theme = '[data-cr-neighbor="theme"][data-indirect=true]';
  const closed=()=>until(async()=>!(await exists(root)), "close");
  const press=async selector=>{
    const pos=await js(`(async()=>{const e=document.querySelector(${JSON.stringify(selector)}); if(!e)throw Error("missing "+${JSON.stringify(selector)});
      e.scrollIntoView({block:"center"});await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pos]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await sleep(160);
  };
  for(const [width,height,touch] of [[1350,865,false],[820,1100,true],[390,844,true]]) {
    await send("Emulation.setDeviceMetricsOverride", { width,height,deviceScaleFactor:1,mobile:touch,screenWidth:width,screenHeight:height });
    await send("Emulation.setTouchEmulationEnabled", {enabled:touch,maxTouchPoints:5});
    await sleep(250);
    const tap = touch ? press : click;
    await wait(trigger);await tap(trigger);await wait(theme);
    assert.match(await body(),/天池晨光/);
    assert.equal(await js("document.querySelectorAll('[data-cr-neighbor=event]').length"),1);
    const layout=await js(`(()=>{const dialog=document.querySelector('[data-relations-dialog]');const r=dialog.getBoundingClientRect();
      return {x:r.x,right:r.right,over:dialog.scrollWidth-dialog.clientWidth,top:r.top,bottom:r.bottom}})()`);
    assert.ok(layout.x>=-1&&layout.right<=width+1&&layout.over<=1&&layout.top>=-1&&layout.bottom<=height+1,JSON.stringify(layout));
    await tap(theme); await wait("[data-cr-move]");
    assert.match(await panel(),/迎着晨光上山/);assert.match(await panel(),/间接/);
    await shot("selected-"+width);
    await tap("[data-cr-move]");await wait("[data-cr-center=theme]");
    await tap(".cr-back");await wait("[data-cr-center=asset]");
    await tap('[aria-label="去处下一页"]');await wait("[data-cr-status=recycled]");
    await tap('[aria-label="去处上一页"]');await wait(theme);
    await tap('[data-cr-filter="间接"]');assert.equal(await exists("[data-cr-neighbor=event]"),false);
    await tap('[data-cr-filter="非活跃"]');await wait("[data-cr-status=recycled]");
    await tap("[data-cr-status=recycled]");assert.match(await panel(),/已回收/);
    assert.equal(await exists("[data-cr-move]"),false);assert.equal(await exists("[data-cr-open]"),false);
    await fill(".cr-tools input","旅行手账");await wait("[data-cr-result=work]");
    await tap("[data-cr-result=work]");await wait("[data-cr-status=missing]");
    await tap("[data-cr-status=missing]");assert.match(await panel(),/失效/);
    if(touch) await tap(".cr-dialog > button:last-child");
    else await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
    await closed();
    assert.equal(await snapshot(),original,"browsing must not write records or settings");
    console.log("PASS search, center, via, back, recycled and missing",width);
  }
  await navigate("/library?asset=rel_image");
  await wait(trigger);await press(trigger);await wait(theme);
  await press(".cr-dialog > button:last-child");await closed();
  assert.ok(await exists("[data-asset-detail]"),"mobile drawer must survive nested relation dialog");
  assert.equal(await snapshot(),original);
  await navigate("/search");
  await click("[data-content-relations=browse]");await wait("[data-cr-center]");
  await fill(".cr-tools input","长白山之旅");await wait("[data-cr-result=theme]");
  await click("[data-cr-result=theme]");await wait("[data-cr-center=theme]");
  await click("[data-cr-open]");await wait("[data-explore-theme-open]");
  assert.match(await js("document.body.innerText"),/长白山之旅/);
  assert.equal(await snapshot(),original);
  console.log("PASS Library, global entry and original Explore target",out);
}
browser(1350,865,false,"relations",exercise).catch(error=>{console.error(error);process.exitCode=1});
