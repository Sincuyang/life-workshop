// Real Edge/CDP validation of the arrangement toolbox. Never touches the normal user profile.
// Run against a local Vite server with node --experimental-websocket. Allow isolated worktree ports.
const { port: portNumber } = require("./run-verified-check.cjs").browserTarget(process.env.LW_TEST_PORT);
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-toolbox-"));
const edgePath = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const edge = spawn(edgePath, ["--headless=new", "--disable-gpu", "--window-size=1440,900", "--disable-features=CalculateNativeWinOcclusion", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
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
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {cx:r.left+r.width/2,cy:r.top+r.height/2}})()`);
  const click = async (selector, wait = 160) => { await js(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:"center",inline:"center"})`); await sleep(60); const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await sleep(wait); };
  const setVal = (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing element");const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(100));
  const dir = "artifacts/visual/toolbox-"+Date.now(); fs.mkdirSync(dir, { recursive: true });
  const shot = async name => {
    const result = await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
    fs.writeFileSync(path.join(dir,name+".png"),Buffer.from(result.data,"base64"));
    // A screenshot can suspend begin-frame delivery in headless Edge. Reassert the original device metrics.
    await send("Emulation.setDeviceMetricsOverride",metrics);
    await send("Page.bringToFront");
    await js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
  };
  let metrics;
  const results={};
  try {
    await send("Runtime.enable"); await send("Page.bringToFront");
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    const size = async (width, height) => {
      metrics={width,height,mobile:width<1000,deviceScaleFactor:1};
      await send("Emulation.setDeviceMetricsOverride",metrics);
      await sleep(280);
    };
    // This suite tests foreground playback. Headless Edge can otherwise hide the
    // target mid-run, correctly triggering the player's background pause.
    await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await size(1440,900);
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/studio?arrange=1"});
    const check = async (exp,msg) => assert.ok(await js(exp),msg||exp);
    const wait = (exp,msg) => until(()=>js(exp),msg||exp);
    console.log(dir);
    const attach=async()=>{
      await wait("!!document.querySelector('[data-enter-showcase],.ar-plane,[data-memory-layout-select],[data-studio-arrangement]')","timeline");
      await send("Page.bringToFront");
      const url=await js("performance.getEntriesByType('resource').map(e=>e.name).find(n=>/\\/src\\/store\\.ts(\\?|$)/.test(n))");
      await js("(async()=>{window.store=(await import("+JSON.stringify(url)+")).useAppStore;window.state=()=>store.getState();window.one=s=>document.querySelector(s);window.cards=()=>[...document.querySelectorAll('[data-arr-card]')];window.book=()=>localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('lifeWorkshop.arrangement.')));window.proj=()=>JSON.parse(book()).projects.find(p=>p.id===JSON.parse(book()).active)})()");
    };
    const close=async()=>{await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape"});await sleep(250)};
    const change=(s,v)=>setVal(s,v,"change");
    const longAxis=()=>check("one('.ar-stage')?.dataset.layout==='long' && !one('[data-arrange-mode]')","long-axis only");
    await attach();
    const initial=await js("JSON.stringify(state().events)");
    const marker=".ar-box-list [data-box-tile]";
    const tile=name=>marker+'[aria-label="'+name+'"]';
    const tab=n=>click(".ar-box .ar-tabs button:nth-child("+n+")");
    const toolbox=async()=>{
      await click(await js("one('header [data-toggle-toolbox]').getBoundingClientRect().width>0")?
        "header [data-toggle-toolbox]":".ar-mobilebar [data-toggle-toolbox]");
      await wait("!!one('[data-arrange-toolbox]')","toolbox visible");
    };
    async function transfer(selector,fx,fy,device="mouse",cancel=false){
      const thumb=selector+" .ar-box-thumb";
      await js("one("+JSON.stringify(thumb)+").scrollIntoView({block:'nearest'})");
      await sleep(90);
      const t=await rectOf(thumb);
      const r=await js("one('.ar-plane').getBoundingClientRect().toJSON()");
      const x=Math.round(r.left+fx*r.width),y=Math.round(r.top+fy*r.height);
      const points=[{x:Math.round(t.cx),y:Math.round(t.cy)},{x:Math.round((t.cx+x)/2),y:Math.round((t.cy+y)/2)},{x,y}];
      await check(`document.elementFromPoint(${points[0].x},${points[0].y})?.closest('[data-box-tile]')===one(${JSON.stringify(selector)})`,
        "visible tile under pointer "+selector);
      for(const [i,pt] of points.entries()){
        if(device==="touch")await send("Input.dispatchTouchEvent",{type:i?"touchMove":"touchStart",touchPoints:[{...pt,id:1}]});
        else await send("Input.dispatchMouseEvent",{type:i?"mouseMoved":"mousePressed",...pt,buttons:1,button:"left",clickCount:1});
        await sleep(55);
      }
      // materialDrag updates its visual preview on the next paint. Observe
      // this same drag, without dispatching retries or extra pointer events.
      if(!cancel&&fx>0)await until(()=>js("one('.ar-box-ghost')?.dataset.valid==='true'"),"on-canvas preview "+selector,18);
      const hint=await js("one('.ar-box-ghost')?.innerText");
      if(!cancel && fx>0)assert.ok(hint && /\d{4}-\d\d-\d\d/.test(hint),"drop hint "+selector+" "+hint);
      if(device==="touch")await send("Input.dispatchTouchEvent",{type:cancel?"touchCancel":"touchEnd",touchPoints:[]});
      else {
        if(cancel)await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await send("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"left",clickCount:1});
      }
      await sleep(210);
      await check("!one('.ar-box-ghost')","drag preview dismissed");
      return hint;
    }
    const count=()=>js("proj().members.length");
    await click("[data-new-project]");
    await setVal("input[name=name]","素材箱试摆");
    await click(".ar-sheet .ar-primary");
    await longAxis();
    await change(".ar-dates select","0");
    assert.equal(await count(),0);
    await toolbox();
    await check("one('.ar-box-list').childElementCount>=10","real templates");
    await transfer(tile("纯文字卡片"),.36,.25,"mouse",true);
    await transfer(tile("纯文字卡片"),-.05,.55);
    await check("!one('.ar-sheet') && !proj().members.length","escape and outside ignored");
    const hint=await transfer(tile("纯文字卡片"),.41,.23);
    const date=await js("one('.ar-sheet [name=date]').value");
    assert.equal(date,await js("proj().from"),"empty long axis offers the start of the current period");
    assert.ok(hint.includes(date));
    await close();
    await check("!proj().members.length && !one('.ar-sheet')","cancel card");
    await tab(2);
    await transfer(tile("跑步"),.63,.2);
    await check("proj().members.length===1 && proj().members[0].positions.longH0.offset<0 && one('.ar-symbols').textContent.includes('🏃')","graphic note");
    assert.equal(await js("JSON.stringify(state().events)"),initial);
    await click("[data-arr-card]");
    await js("[...document.querySelectorAll('.ar-sheet button')].find(b=>b.textContent.includes('编辑便签')).click()");
    await wait("!!one('[name=title]')","edit note");
    await setVal("[name=title]","晨练");
    await click(".ar-sheet .ar-primary");
    await check("proj().members[0].note.title==='晨练' && proj().members[0].note.glyph==='🏃' && one('.ar-symbols').textContent==='🏃'","note rename keeps icon");
    await setVal(".ar-box-filter input","咖啡");
    await click(tile("咖啡"));
    assert.equal(await count(),2);
    await setVal(".ar-box-filter input","");
    await shot("desktop");
    await tab(3);
    await transfer(marker,.46,.72);
    assert.equal(await count(),3);
    await transfer(marker,.84,.2);
    await check("proj().members.length===3 && proj().members[2].positions.longH0.offset<0","no duplicate reference");
    assert.equal(await js("JSON.stringify(state().events)"),initial);
    await tab(1);
    await longAxis();
    await click("[data-arrange-direction]");
    await transfer(tile("纯文字卡片"),.7,.54);
    await setVal("[name=title]","测试图文之外的卡片");
    await click(".ar-sheet .ar-primary");
    await wait("proj().members.length===4","create one real card");
    await check("state().events.filter(e=>e.title==='测试图文之外的卡片' && e.contentType==='text').length===1 && proj().members[3].positions.longV0.offset>0","long axis offset");
    await click(tile("假期"));
    await setVal("[name=title]","三天假期");
    await setVal("[name=date]","2026-12-31");
    await click(".ar-sheet .ar-primary");
    await wait("state().events.some(e=>e.title==='三天假期' && e.specialConfig?.endDate==='2027-01-02')","holiday special config");
    await tab(2);
    await click(".ar-box-choice input");
    await click(tile("跑步"));
    await setVal("[name=title]","清晨慢跑");
    await click(".ar-sheet .ar-primary");
    await wait("state().events.some(e=>e.title==='清晨慢跑'&&e.specialConfig?.glyph==='🏃')","activity");
    assert.equal(await count(),6);
    await click("[data-arrange-preview]");
    await check("!one('[data-toggle-toolbox],.ar-box,[data-handle]')","showcase stays read-only");
    await click("[data-arrange-preview]");
    await send("Page.reload",{ignoreCache:true});await sleep(500);await attach();
    await wait("cards().length>0 && proj().members.length===6","refresh preserves layout");
    const after=await js("JSON.stringify(state().events)");
    await size(390,844);
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    await toolbox();await tab(2);
    await transfer(tile("跑步"),.7,.38,"touch",true);
    assert.equal(await count(),6);
    await transfer(tile("跑步"),.7,.38,"touch");
    assert.equal(await count(),7);
    await shot("phone");
    for(const [w,h] of [[390,844],[767,920],[768,920],[1024,768],[480,320],[844,390]]) {
      await size(w,h);
      await check("one('.ar-plane').clientHeight>=125 && one('.ar-box-list').clientHeight>=65 && document.documentElement.scrollWidth<=innerWidth && one('.ar-box').scrollWidth<=one('.ar-box').clientWidth+1","reachable tray "+w);
    }
    await transfer(tile("跑步"),.7,.44,"touch");
    assert.equal(await count(),8);
    await shot("landscape");
    assert.equal(await js("JSON.stringify(state().events)"),after);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dir,"browser-result.json"),JSON.stringify({passed:true,errors},null,2));
    console.log("PASS toolbox card, holiday, activity, local graphics, duplicate references, dates, cancelled and real mouse/touch drops, rotation, showcase and reload");
  } catch (error) {
    results.errors=errors;
    results.state=await js("document.body.innerText.slice(0,850)").catch(()=>null);
    console.error(results);
    const screenshot=await send("Page.captureScreenshot",{format:"png"}).catch(()=>null);
    if(screenshot)fs.writeFileSync(path.join(dir,"failure.png"),Buffer.from(screenshot.data,"base64"));
    fs.writeFileSync(path.join(dir,"browser-result.json"),JSON.stringify({...results,failed:error.stack||String(error)},null,2));
    throw error;
  } finally {ws.close()}
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1}).finally(()=>{if(edge.exitCode===null)edge.kill()});
