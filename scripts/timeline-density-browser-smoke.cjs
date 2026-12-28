// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/timeline-density-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-density-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu","--window-size=1440,900","--disable-features=CalculateNativeWinOcclusion", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function until(fn, label) { for (let i = 0; i < 200; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + label); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { const timer=setTimeout(()=>reject(Error("CDP connect timeout")),8000);ws.onopen=()=>{clearTimeout(timer);resolve()};ws.onerror=reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const result = JSON.parse(data); if (result.method==="Inspector.targetCrashed")console.error("renderer crashed"); if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description); if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 25000); pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const baseline=process.argv.includes("--before");
  const dir="artifacts/visual/timeline-density-"+Date.now(); console.log(dir);
  fs.mkdirSync(dir,{recursive:true});
  async function capture(name) {
    const shot=await send("Page.captureScreenshot",{format:"png"});
    fs.writeFileSync(path.join(dir,(baseline?"before-":"after-")+name+".png"),Buffer.from(shot.data,"base64"));
  }
  try {
    await send("Page.bringToFront"); await send("Runtime.enable");
    await send("Emulation.setTimezoneOverride",{timezoneId:"Asia/Shanghai"});
    const resize=width=>send("Emulation.setDeviceMetricsOverride",{width,height:840,deviceScaleFactor:1,mobile:false});
    await resize(1360);
    await send("Page.navigate",{url:appOrigin+"/timeline"});
    await until(()=>js("!!document.querySelector('[data-timeline-viewport]')"),"timeline");
    // Vite 热更新后，直接导入无查询参数的模块可能拿到另一个 store。
    const initialStoreUrl = await js("performance.getEntriesByType('resource').map(e=>e.name).find(n=>new URL(n).pathname==='/src/store.ts')");
    assert.ok(initialStoreUrl, "missing page store");
    await js("(async()=>{window.store=(await import("+JSON.stringify(initialStoreUrl)+")).useAppStore})()");
    await until(()=>js("store.getState().ready"),"timeline store ready");
    await js(`(async()=>{
      const {AXIS,dateToAxisX}=await import('/src/features/timeline/coords.ts');
      const vp=document.querySelector('[data-timeline-viewport]');
      const base=store.getState().events[0];
      const mockImage='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#7cb6c9"/><circle cx="204" cy="66" r="30" fill="#ffd59a"/><path d="M0 165L95 70L200 182L264 130L320 172V200H0" fill="#234456"/></svg>');
      const events=Array.from({length:16},(_,i)=>{
        const date="2027-01-"+String(i+1).padStart(2,"0");
        return {...base,id:'sample'+i,collectionId:store.getState().activeCollectionId,title:'冬日散步 '+(i+1),date,
          eventType:'normal',contentType:i%2?'text':'image',mockImage:i%2?undefined:mockImage,coverAssetId:undefined,
          width:320,height:200,x:dateToAxisX(date)-1.4,y:AXIS.y+(i%3===0?3:-5)};
      });
      window.frame=(zoom,axis=.5)=>{
        const camera={zoom,panX:vp.clientWidth/2-dateToAxisX('2027-01-08')*zoom,panY:vp.clientHeight*axis-AXIS.y*zoom};
        store.setState({events,importantEvents:[],fixedCardZoom:false,selectedEventId:null,camera});
      };
      frame(55);
    })()`);
    await until(()=>js("store.getState().events[0]?.id==='sample0'"),"fixture");
    await until(()=>js("!!document.querySelector('[data-activity-bubble][data-stack-count=\"16\"]')"),"16 records grouped on the page");
    const snapshot=()=>js(`(()=>{
      const vp=document.querySelector('[data-timeline-viewport]').getBoundingClientRect();
      const axis=store.getState().camera.panY+720*store.getState().camera.zoom+vp.top;
      const controls=document.querySelector('[data-floating-zoom]')?.getBoundingClientRect();
      const boxes=[...document.querySelectorAll('[data-event-card],[data-activity-bubble]')].map(el=>{
        const {left,right,top,bottom}=el.getBoundingClientRect();
        return {left,right,top,bottom,photo:!!el.querySelector('img')};
      }).filter(r=>r.right>vp.left&&r.left<vp.right);
      return {count:boxes.length,visible:boxes.filter(r=>r.bottom<=vp.bottom+1&&r.top>=vp.top-1).length,
        toolbar:!!controls&&controls.height>0&&controls.width>0,
        underZoom:!!controls&&boxes.some(r=>r.left<controls.right&&r.right>controls.left&&r.bottom>controls.top&&r.top<controls.bottom),
        overlap:boxes.some((r,i)=>boxes.slice(i+1).some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)),
        onAxis:boxes.some(r=>r.top<=axis+20&&r.bottom>=axis-20),
        photos:boxes.filter(r=>r.photo&&r.top>=vp.top&&r.bottom<=vp.bottom).length};
    })()`);
    const results=[];
    for(const [name,zoom,width,axis] of [['month',55,1360,.5],['days',610,1360,.68],['detail',2200,1360,.5],['phone',55,390,.5],['phone-detail',1700,390,.8]]){
      await resize(width);
      await sleep(250);
      await js('frame('+zoom+','+axis+')');
      await sleep(350);
      await capture(name);
      results.push({name,...await snapshot()});
    }
    console.log(results);
    for(const r of results){
      assert.ok(r.visible>0&&r.visible===r.count,r.name+' has offscreen cards');
      assert.ok(!r.overlap&&!r.onAxis,r.name+' overlaps cards or axis');
      if (r.name==="days") assert.ok(r.toolbar,"missing zoom controls");
      assert.ok(!r.underZoom,r.name+' card behind zoom controls');
      assert.ok(r.photos>0,r.name+' missing photo');
    }
    assert.ok(results[1].count>results[0].count,'zoom should split groups');
    assert.deepEqual(errors,[]);
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(650);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-density-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); }
  }
});
