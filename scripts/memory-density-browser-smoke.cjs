// Isolated Chromium/CDP validation of the memory-density workbench.
// Run against a local Vite server with node --experimental-websocket. Allow isolated worktree ports.
const { port: portNumber } = require("./run-verified-check.cjs").browserTarget(process.env.LW_TEST_PORT);
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-memory-density-"));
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
  const setVal = (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing "+${JSON.stringify(selector)});const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(100));
  const dir = "artifacts/visual/memory-density-"+Date.now(); fs.mkdirSync(dir, { recursive: true });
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
      await send("Emulation.setTouchEmulationEnabled",{enabled:metrics.mobile,maxTouchPoints:5});
      await send("Emulation.setDeviceMetricsOverride",metrics);
      await sleep(280);
    };
    await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await size(1440,900);
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/timeline"});
    const check = async (exp,msg) => assert.ok(await js(exp),msg);
    const wait = (exp,msg) => until(()=>js(exp),msg||exp);
    console.log(dir);
    await wait("!!document.querySelector('[data-enter-showcase]')","timeline");
    const url=await js("performance.getEntriesByType('resource').map(e=>e.name).find(n=>/\\/src\\/store\\.ts(\\?|$)/.test(n))");
    await js("(async()=>{window.state=(await import("+JSON.stringify(url)+")).useAppStore.getState;window.one=s=>document.querySelector(s)})()");
    await js(`(async()=>{
      const canvas=document.createElement("canvas");canvas.width=540;canvas.height=420;
      const c=canvas.getContext("2d"),ids=[];
      for(let i=0;i<26;i++){
        c.fillStyle=["#b7d3e4","#ecc69f","#a1cfc3","#bad0ba"][i%4];c.fillRect(0,0,540,420);
        c.fillStyle="#fff3c4";c.beginPath();c.arc(160+i%5*60,104,38,0,Math.PI*2);c.fill();
        for(let k=0;k<3;k++){
          c.fillStyle=["#588999","#406d7b","#264c51"][k];
          c.beginPath();c.moveTo(0,420);for(let x=0;x<=540;x+=5)c.lineTo(x,224+56*k+48*Math.sin(x/82+i+k*2));c.lineTo(540,420);c.fill();
        }
        const file=new File([await new Promise(r=>canvas.toBlob(r))],"山景"+i+".png",{type:"image/png"});
        const e=await state().createEvent({occurrenceStatus:"occurred",title:"山间日记 "+(i+1),category:"生活",description:"风景",
          date:(2024+Math.floor(i/13))+"-04-"+String(1+i%13).padStart(2,"0"),tags:[],files:[file]});
        ids.push(e.id);
      }
      const {normalizePresentation}=await import("/src/lib/presentationSchemes.ts");
      const scheme=normalizePresentation(state().presentations.find(s=>s.id==="preset_ocean"));
      Object.assign(scheme.display.content,{eventMode:"include",eventIds:ids,showImages:true});
      await state().savePresentation("照片可读性",scheme);
    })()`);
    const before=await js("JSON.stringify(state().events)");
    await click("[data-enter-showcase]");
    const range='input[aria-label="展示缩放"]';
    const position='[data-showcase-position] input';
    const tools=async open=>{
      // AppShell docks tools for every simulated touch viewport, including
      // portrait tablets. Desktop controls remain directly on the canvas.
      if(!metrics.mobile && metrics.width>=768)return;
      await wait("!!one('[data-dock-toggle]')","phone navigation");
      if(await js("one('[data-dock-toggle]').ariaExpanded!=='"+open+"'"))await click("[data-dock-toggle]");
      await wait("!!one('[data-dock-panel]')?.getClientRects().length==="+open,"phone tools "+open);
    };
    const showControl=async selector=>{
      await tools(true);
      const target="one("+JSON.stringify(selector)+")";
      await wait("!!"+target+"?.getClientRects().length",selector+" visible");
      await js(target+".scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'})");
      await check(`(()=>{
        const el=${target},r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })()`,selector+" reachable");
    };
    const toolClick=async selector=>{
      await showControl(selector);
      await click(selector);
    };
    async function slide(key) {
      await showControl(position);
      const p=await js(`(()=>{const el=one('[data-showcase-position] input'),r=el.getBoundingClientRect();
        return {x:r.left+6,y:r.top+r.height/2,end:r.right-6,disabled:el.disabled}})()`);
      assert.ok(!p.disabled && p.end>p.x+80,key+' reachable position control');
      const touch=(type,x)=>send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:p.y}]:[]});
      await touch('touchStart',p.x);
      await sleep(90);
      await check("+one('[data-showcase-position] input').value<500",key+" start");
      const start=await js("one('.mw-date')?.textContent");
      await touch('touchMove',(p.x+p.end)/2);
      await touch('touchMove',p.end);
      await touch('touchEnd');
      await sleep(150);
      await check("+one('[data-showcase-position] input').value>9500",key+" end");
      if(start)assert.notEqual(await js("one('.mw-date').textContent"),start,key+" camera moved");
    }
    const measure=()=>js(`(()=>{
      const lane=one('.mw-lane[data-active=true]'),rect=one('.mw-stage').getBoundingClientRect();
      const cards=[...lane.querySelectorAll('.mw-card')].map(c=>{
        const a=c.getBoundingClientRect(),img=c.querySelector("img");
        return {w:c.offsetWidth,h:c.offsetHeight,media:img?.naturalWidth?img.clientHeight:0,
          x:c.parentElement.offsetLeft,l:a.left,r:a.right,t:a.top,b:a.bottom};
      }).filter(a=>a.r>0&&a.l<rect.right&&a.b>rect.top&&a.t<rect.bottom);
      const cropped=cards.some(a=>a.b>rect.bottom+1||a.t<rect.top-1);
      const count=cards.filter(a=>Math.min(a.r,rect.right)-Math.max(a.l,rect.left)>a.w*.5).length;
      const layers=cards.some(c=>Math.abs(c.t-cards[0].t)>80)?2:1;
      let gap=Infinity;
      for(const a of cards)for(const b of cards){
        if(a.x<b.x&&Math.abs(a.t-b.t)<50)gap=Math.min(gap,b.x-a.x-a.w);
      }
      return {height:rect.height,count,cropped,layers,gap,card:cards[0]?.w,media:Math.min(...cards.map(c=>c.media)),
        zoom:+one('input[aria-label="展示缩放"]').value};
    })()`);
    for(const [width,height] of [[1440,900],[390,844],[844,390],[820,1024]]){
      await size(width,height);
      for(const mode of ["single","wall","bottom"]){
        await setVal("[data-memory-layout-select]",mode,"change");
        await wait("!!one('.mw-card')","layout "+mode);
        if(await js("one('.mw').dataset.rule!=='even'"))await toolClick(".mw-segment button:last-child");
        await wait("one('.mw').dataset.rule==='even'&&[...document.querySelectorAll('.mw-card img')].some(img=>img.naturalWidth>0)","real photos");
        const key=width+"-"+mode;
        const measurements=results[key]=[];
        for(const level of ["default",0,1000]){
          if(level!=="default"){
            await showControl(range);
            await setVal(range,String(level));
          }
          await tools(false);
          await sleep(115);
          const m=await measure(); measurements.push(m);
          if(level!=="default")assert.equal(m.zoom,level,key+" slider");
          assert.ok(m.count>=1 && m.media>=36,key+" visible image "+JSON.stringify(m));
          assert.ok(m.gap===null || (m.gap>=8&&m.gap<=27),key+" local gap "+JSON.stringify(m));
          assert.ok(!m.cropped,key+" vertical fit "+JSON.stringify(m));
          if(width===390&&level==="default")assert.ok(m.count>=2,key+" phone count "+JSON.stringify(m));
          if(width===1440)assert.ok(m.count>=(level===1000?3:5),key+" desktop count "+JSON.stringify(m));
          if((width===1440&&mode==="bottom"&&level==="default")||(width===390&&mode==="single"&&level===0)||(width===844&&mode==="wall"&&level==="default"))await shot(key);
        }
        const [normal,tight,large]=measurements;
        assert.ok(tight.card<=normal.card&&normal.card<=large.card&&tight.card<large.card,key+" visual scale");
        await showControl(range);
        await setVal(range,String(normal.zoom));
        if(width===390) {
          await slide(key+' even');
          assert.equal((await measure()).zoom,normal.zoom,key+" zoom retained");
          await setVal(position,"5000");
        }
        await toolClick(".mw-segment button:first-child");
        await wait("one('.mw').dataset.rule==='strict'","strict");
        if(width===390)await slide(key+' strict');
        await toolClick(".mw-segment button:last-child");
        await tools(false);
      }
    }
    // Locate a photo in the second year, then rotate from two visible rows to one.
    await size(390,844);
    await setVal("[data-memory-layout-select]","wall","change");
    await toolClick(".mw-date");
    await wait("!!one('[role=dialog] input[type=date]')","date");
    await setVal("[role=dialog] input[type=date]","2025-04-01");
    await js("one('[role=dialog] input[type=date]').form.requestSubmit()");
    await wait("!!one('.mw-card[aria-current=true]')","second year focus");
    await size(844,390);
    await check("(()=>{const c=one('.mw-lane[data-active=true] [aria-current=true]'),s=one('.mw-stage').getBoundingClientRect();if(!c||!c.textContent.includes('山间日记 14'))return false;const r=c.getBoundingClientRect();return r.top>=s.top&&r.bottom<=s.bottom+1})()","located photo survives rotation");
    await toolClick('.mw-controls button[title="下一条"]');
    await check("one('.mw-card[aria-current=true]')?.textContent.includes('山间日记 15')","step after locating first item");
    await tools(false);
    await size(390,844);
    await setVal("[data-memory-layout-select]","free","change");
    await wait("!!one('[data-free-showcase]')&&!!one('[data-dock-panel] .ar-zoom')","free canvas and docked controls");
    await toolClick('.ar-zoom button[aria-label="放大"]');
    await slide("free canvas");
    await check("one('.ar-zoom button[aria-label=向后浏览]').disabled","canvas at end");
    await tools(false);
    assert.equal(await js("JSON.stringify(state().events)"),before);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dir,"browser-result.json"),JSON.stringify({passed:true,results},null,2));
    console.log("PASS even spacing, image visibility, desktop, tablet, portrait and landscape, scale, strict round trip");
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
