// Requires Vite at the task Vite origin. Stage B only: Studio camera authority/transactions/recovery.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-focus-"));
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
  const one=s=>"document.querySelector("+JSON.stringify(s)+")";
  const wait=async s=>until(()=>js("!!"+one(s)),s);
  const dir="artifacts/visual/canvas-focus-"+Date.now();fs.mkdirSync(dir,{recursive:true});console.log(dir);
  const snap=async n=>fs.writeFileSync(path.join(dir,n+".png"),Buffer.from((await send("Page.captureScreenshot",{format:"png"})).data,"base64"));
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<1000});
  const press=async s=>{
    await wait(s);
    await js(one(s)+".scrollIntoView({block:'center',inline:'nearest'})");await sleep(65);
    assert.ok(await js("(()=>{const el="+one(s)+",r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()"),"covered "+s);
    await click(s,160);
  };
  const change=async(s,id)=>{await js("(()=>{const el="+one(s)+";el.value="+JSON.stringify(id)+";el.dispatchEvent(new Event('change',{bubbles:true}))})()");await sleep(80)};
  const ids=()=>js("[...document.querySelectorAll('[data-leaf]')].map(x=>x.dataset.leaf)");
  const cam=()=>js("document.querySelector('[data-scene]').firstElementChild.style.transform");
  const go=async(id)=>{
    await send("Page.navigate",{url:appOrigin+"/studio?board="+id});
    await until(()=>js("location.search==='?board="+id+"'&&!!document.querySelector('[data-scene]')").catch(()=>false),id);
    await sleep(420);
  };
  const inspect=async()=>js("(async()=>{const {db}=await import('/src/db.ts');const {useAppStore}=await import('/src/store.ts');return JSON.stringify((await db.settings.get('studio.v1.'+useAppStore.getState().activeCollectionId)).value)})()");
  try{
    await send("Runtime.enable");await send("Page.bringToFront");await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await size(1400,900);
    await send("Page.navigate",{url:appOrigin+"/studio"});
    await wait(".studio.lobby .boards button");
    const raw=await js(`(async()=>{
      const {db}=await import('/src/db.ts'),{useAppStore}=await import('/src/store.ts'),{skin,modes}=await import('/src/lib/studio.ts');
      const cards=["a","b","c","d","e"].map((id,i)=>({id,icon:"★",title:"第"+(i+1)+"站",date:"2025-10-0"+(i+1),note:"保留原始细节",x:i*220,y:i%2?90:-90,size:1,parent:[undefined,"a","b","b","a"][i]}));
      const boards=modes.map((mode,i)=>({id:"view"+i,mode,cards,name:"旧作品"+i,style:skin(0),wires:[{from:"a",to:"e"},{from:"b",to:"c"}]}));
      boards.push({...boards[1],id:"natural",treeMode:"自由塑形"});
      boards.push({...boards[1],id:"grouped",cards:cards.map(c=>c.id==="a"||c.id==="b"?{...c,group:"linked",locked:c.id==="a"}:c)});
      const key="studio.v1."+useAppStore.getState().activeCollectionId;
      await db.settings.put({key,value:boards});return JSON.stringify(boards)
    })()`);
    await go("view1");
    await press("[data-focus-entry]");await press("[data-focus-fold]");
    assert.deepEqual(await ids(),["a"]);assert.equal(await js(one("[data-fold-count]")+".dataset.foldCount"),"4");
    await press("[data-focus-entry]");await press("[data-focus-level]");assert.deepEqual(await ids(),["a","b","e"]);
    await press("[data-focus-entry]");await press("[data-unfold-all]");
    await press(".camera [aria-label='放大']");
    const before=await cam();
    await press("[data-focus-entry]");await change("[data-focus-start]","b");await press("[data-focus-apply]");
    assert.deepEqual(await ids(),["b","c","d"]);assert.equal(await js("document.querySelectorAll('[data-wire]').length"),1);
    await press("[data-focus-entry]");
    assert.deepEqual(await js("[...document.querySelectorAll('[data-focus-start] option')].map(o=>o.value)"),["b","c","d"]);
    await press("[data-fold-roots]");assert.deepEqual(await ids(),["b"]);
    await press("[data-focus-entry]");await press("[data-unfold-all]");assert.deepEqual(await ids(),["b","c","d"]);
    await press("[data-focus-entry]");await press("[data-detail=symbol]");await press("aside header button");
    assert.equal(await js(one("[data-leaf]")+".dataset.detailLevel"),"symbol");
    await press("[data-enter-studio-presentation]");await press("[data-mode-exit]");
    await sleep(320);const focused=await cam();await snap("subtree");
    await go("view1");assert.deepEqual(await ids(),["b","c","d"]);assert.equal(await cam(),focused);
    await press("[data-focus-back]");assert.equal(await cam(),before);assert.equal((await ids()).length,5);
    await go("grouped");
    await press("[data-focus-entry]");await change("[data-focus-start]","b");await press("[data-focus-apply]");
    const beforeDrag=await rectOf("[data-leaf=b]");
    await mouse("mousePressed",beforeDrag.cx,beforeDrag.cy,{clickCount:1});
    await mouse("mouseMoved",beforeDrag.cx+70,beforeDrag.cy+24,{buttons:1});
    await mouse("mouseReleased",beforeDrag.cx+70,beforeDrag.cy+24);
    await sleep(180);
    assert.deepEqual(await rectOf("[data-leaf=b]"),beforeDrag,"moving a visible fragment of a locked group");
    assert.ok(await js("document.querySelector('.studio [role=status]')?.textContent.includes('隐藏成员')"));
    assert.equal(await inspect(),raw);
    await press(".studio [role=status]");
    const focusedCamera=await cam();
    await click("[data-leaf=c]",160);
    const titleInput='aside input[aria-label="标题"]';
    await wait(titleInput);
    await js("(()=>{const el="+one(titleInput)+";Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'编辑后');el.dispatchEvent(new Event('input',{bubbles:true}))})()");
    const title=async()=>JSON.parse(await inspect()).find(b=>b.id==="grouped").cards.find(c=>c.id==="c").title;
    await until(async()=>await title()==="编辑后","focused edit");
    const undo=".studio.editor > header > button:nth-of-type(2)",redo=".studio.editor > header > button:nth-of-type(3)";
    await press(undo);await until(async()=>await title()==="第3站","undo focused edit");assert.equal(await cam(),focusedCamera);
    await press(redo);await until(async()=>await title()==="编辑后","redo focused edit");assert.equal(await cam(),focusedCamera);
    await press(undo);await until(async()=>await inspect()===raw,"restore initial fixture");
    await press("[data-focus-back]");
    for(const i of [0,2,5,6,7]){
      await go("view"+i);await press("[data-focus-entry]");await change("[data-focus-start]","b");await change("[data-focus-end]","d");await press("[data-focus-apply]");
      assert.deepEqual(await ids(),["b","c","d"]);await press("[data-focus-back]");
    }
    for(const i of [3,4]){
      await go("view"+i);await press("[data-focus-entry]");await press("[data-focus-apply]");assert.deepEqual(await ids(),["a","b"]);await press("[data-focus-back]");
    }
    for(const [w,h] of [[820,1080],[390,844],[844,390]]){
      await size(w,h);await go("natural");
      const titleBar=await rectOf(".studio.editor > header"),entry=await rectOf("[data-focus-entry]");
      assert.ok(titleBar.y+titleBar.height<=entry.y+1,"header overlaps view actions at "+w);
      assert.ok(await js("[...document.querySelectorAll('.studio.editor > header > button')].every(b=>b.scrollWidth<=b.clientWidth+1)"),"title bar clipped at "+w);
      await press("[data-focus-entry]");await press("[data-focus-fold]");assert.deepEqual(await ids(),["a"]);
      assert.equal(await js("document.querySelectorAll('[data-branch]').length"),1);
      await press("[data-focus-entry]");await snap("fold-"+w);await press("[data-unfold-all]");assert.equal((await ids()).length,5);
    }
    assert.equal(await inspect(),raw);assert.deepEqual(errors,[]);
    console.log("PASS eight modes, old and natural trees, counts, wires, camera restoration, phone/tablet/desktop, unchanged data");
  }catch(e){await snap("failure").catch(()=>{});console.error(errors);throw e}
  finally{await send("Browser.close").catch(()=>{});ws.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await sleep(400);if(edge.exitCode===null)edge.kill()});
