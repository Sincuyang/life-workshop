// Requires Vite at the task Vite origin. Stage B only: Studio camera authority/transactions/recovery.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-pack-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, attempts = 220) { for (let i = 0; i < attempts; i += 1) { const value = await fn(); if (value) return value; await sleep(50); } throw Error("Timeout " + label); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description); if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" ")); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}})()`);
  const mouse = async (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", ...extra });
  const click = async (selector, wait = 0) => { const r = await rectOf(selector); assert.ok(r, "missing clickable " + selector); await mouse("mousePressed", r.cx, r.cy, { clickCount: 1 }); await mouse("mouseReleased", r.cx, r.cy, { clickCount: 1 }); if (wait) await sleep(wait); };
  const dir="artifacts/visual/pack-"+Date.now();fs.mkdirSync(dir,{recursive:true});
  console.log(dir);
  const one=s=>"document.querySelector("+JSON.stringify(s)+")";
  const see=selector=>until(()=>js("!!"+one(selector)),selector);
  const press=async s=>{await js(one(s)+".scrollIntoView({block:'center',inline:'center'})");await sleep(100);await click(s,170)};
  const input=async s=>{await js("(()=>{const el=document.querySelector('[data-workspace-pack] textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,"+JSON.stringify(s)+");el.dispatchEvent(new Event('input',{bubbles:true}))})()");await sleep(250)};
  const snap=async n=>fs.writeFileSync(path.join(dir,n+".png"),Buffer.from((await send("Page.captureScreenshot",{format:"png"})).data,"base64"));
  const resize=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<900,deviceScaleFactor:1});
  try{
    await send("Runtime.enable");await send("Page.bringToFront");await resize(1400,920);
    await send("Page.navigate",{url:appOrigin+"/materials"});
    await see("[data-manager-tab=packages]");await press("[data-manager-tab=packages]");await see("[data-workspace-pack]");
    const sample=await js(`(async()=>{
      const {skin,blueprint}=await import('/src/lib/studio.ts');
      const pack={format:"life-workshop.workspace-pack",version:1,materials:{format:"life-workshop.materials",version:1,library:[{kind:"group",name:"拍摄服装",key:"g1",children:[{kind:"option",name:"绿色毛衣"}]}],workflows:[{name:"拍摄准备",steps:[{title:"服装",kind:"choice",config:{libraryGroupId:"g1"}}]}]},recipes:[{board:blueprint({mode:"自由画布",name:"外拍计划",style:skin(3),cards:[{id:"a",x:0,y:0,size:1,title:"着装",note:"",date:"",icon:"📷"}]}),links:{a:[0]}}]};
      return JSON.stringify(pack)
    })()`);
    await input("{}");assert.ok(await js(one("[data-pack-import]")+".disabled"));
    await input(sample);await see("[data-pack-summary]");await snap("desktop");
    assert(!(await js(one("[data-pack-import]")+".disabled")));
    await press("[data-pack-import]");await until(()=>js("document.querySelector('[data-workspace-pack] [role=status]')?.innerText.includes('已导入')"),"import");
    await input(sample);assert(await js(one("[data-pack-import]")+".disabled"));assert(await js(one("[data-pack-summary]")+".innerText.includes('无新增内容')"));
    await press("[data-pack-all]");
    await js("window.packText='';Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.packText=s}},configurable:true})");
    await press("[data-pack-copy]");
    const result=await js("(()=>{const p=JSON.parse(packText);return [p.recipes.length,p.recipes[0].links.a.length,p.materials.workflows.some(w=>w.name==='拍摄准备')]})()");
    assert.deepEqual(result,[1,1,true]);
    await send("Page.reload",{ignoreCache:true});await sleep(600);await see("[data-workspace-pack]");
    await until(()=>js("document.querySelector('[data-workspace-pack]').innerText.includes('外拍计划')"),"recipe reloaded");
    for(const width of [820,390]){
      await resize(width,844);await sleep(360);await press("[data-pack-all]");await snap("width-"+width);
      assert(await js("(()=>{const el=document.querySelector('[data-workspace-pack]');return el.scrollWidth<=el.clientWidth+1})()"));
    }
    assert.deepEqual(errors,[]);console.log("PASS pack UI: preview, real Dexie, copy, reload, dedup, desktop/tablet/phone");
  }catch(e){await snap("failure").catch(()=>{});console.error(await js("document.body.innerText.slice(-460)").catch(()=>''),errors);throw e}
  finally{await send("Browser.close").catch(()=>{});ws.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await sleep(480);if(edge.exitCode===null)edge.kill()});
