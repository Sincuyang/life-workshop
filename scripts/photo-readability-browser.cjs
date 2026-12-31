// Run against an isolated, local preview with node --experimental-websocket.
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawn } = require("node:child_process");
const { origin, port } = require("./run-verified-check.cjs").browserTarget();
assert.notEqual(port, 5173);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-photo-ui-"));
fs.mkdirSync("artifacts",{recursive:true});
const out = fs.mkdtempSync(path.resolve("artifacts", "photo-ui-"));
const edge = spawn(process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking",
   "--remote-debugging-port=0", "--user-data-dir="+profile,"about:blank"], {windowsHide:true,stdio:"ignore"});
const exited = new Promise(resolve => edge.once("exit", resolve));
async function wait(fn, label) {
  for (let i=0;i<180;i++) { if (await fn()) return; await sleep(70); }
  throw Error("Timeout " + label);
}
async function run() {
  const debug = path.join(profile,"DevToolsActivePort");
  await wait(()=>fs.existsSync(debug) && fs.statSync(debug).size,"Edge");
  const tabs = await (await fetch("http://127.0.0.1:"+Number(fs.readFileSync(debug,"utf8").split("\n")[0])+"/json")).json();
  const ws = new WebSocket(tabs.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  const pending = new Map(), errors = [];
  let id=0;
  ws.onmessage = ({data})=>{
    const msg=JSON.parse(data);
    if(msg.method==="Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.text);
    pending.get(msg.id)?.(msg);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const n=++id, timer=setTimeout(()=>reject(Error(method)),15000);
    pending.set(n,msg=>{clearTimeout(timer);pending.delete(n);msg.error?reject(Error(msg.error.message)):resolve(msg.result);});
    ws.send(JSON.stringify({id:n,method,params}));
  });
  const js=async expression=>{
    const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||expression);
    return r.result.value;
  };
  const find=s=>wait(()=>js("!!document.querySelector("+JSON.stringify(s)+")"),s);
  const set=async(s,v)=>{
    await find(s);
    await js("("+function(sel,value){
      const el=document.querySelector(sel), input=el.tagName==="INPUT";
      Object.getOwnPropertyDescriptor(input?HTMLInputElement.prototype:HTMLSelectElement.prototype,"value").set.call(el,value);
      el.dispatchEvent(new Event(input?"input":"change",{bubbles:true}));
    }+")("+JSON.stringify(s)+","+JSON.stringify(v)+")");
    await sleep(100);
  };
  const click=async s=>{
    await find(s);
    await js("document.querySelector("+JSON.stringify(s)+").scrollIntoView({block:'center',inline:'center'})");
    await sleep(200);
    const point=await js("("+function(sel){
      const el=document.querySelector(sel), r=el.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
      return {x,y,hit:el.contains(document.elementFromPoint(x,y)),height:r.height};
    }+")("+JSON.stringify(s)+")");
    assert.ok(point.hit,s+JSON.stringify(point));
    if(s.includes("mw-density-options"))assert.ok(point.height>=44);
    for(const type of ["mousePressed","mouseReleased"]) await send("Input.dispatchMouseEvent",{type,x:point.x,y:point.y,button:"left",clickCount:1});
    await sleep(160);
  };
  const shot=async name=>fs.writeFileSync(path.join(out,name+".png"),Buffer.from((await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false})).data,"base64"));
  try {
    console.log(out);
    await send("Runtime.enable");
    await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await send("Page.navigate",{url:origin+"/timeline?mode=showcase"});
    await find("[data-open-presentation]");
    const snapshot=()=>js(`(async()=>{
      const {db}=await import("/src/db.ts");
      const rows=await db.presentations.toArray();
      return {builtIn:rows.filter(x=>x.builtIn),custom:rows.filter(x=>!x.builtIn).map(x=>x.id)};
    })()`);
    const original=await snapshot();
    assert.ok(original.builtIn.length>0);
    await click("[data-open-presentation]");
    const options=".mw-density-options";
    const values=()=>js("[...document.querySelectorAll('[data-memory-settings] input[type=range]')].slice(0,2).map(i=>+i.value)");
    for(const [width,height,mode] of [[1440,900,"single"],[820,1024,"wall"],[390,844,"bottom"],[844,390,"single"]]){
      await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<1000,deviceScaleFactor:1});
      await sleep(220);
      await set("[data-display-layout]",mode);
      await set("[data-memory-rule]","strict");
      assert.equal(await js("document.querySelectorAll('.mw-density-options').length"),0);
      await set("[data-memory-rule]","even");
      for(const [i,params] of [[1,[90,16]],[2,[100,30]],[3,[120,24]]]){
        const s=options+" button:nth-child("+i+")";
        await click(s);
        assert.deepEqual(await values(),params);
        assert.equal(await js("document.querySelector("+JSON.stringify(s)+").ariaPressed"),"true");
      }
      if(width===390||width===1440)await shot("settings-"+width);
      if(width===390){
        await js("document.documentElement.classList.add('dark')");
        await sleep(380);
        await shot("dark-portrait");
        await js("document.documentElement.classList.remove('dark')");
      }
      await set('[aria-label="照片大小"]',"109");
      assert.deepEqual(await values(),[109,24]);
      assert.equal(await js("document.querySelectorAll('.mw-density-options [aria-pressed=true]').length"),0);
      console.log(width,height,mode,"presets, custom and strict isolation passed");
    }
    // Use the normal dialog save path in a fresh browser profile.
    await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
    await click(options+" button:nth-child(3)");
    await js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    await wait(()=>js("innerHeight===844 && document.querySelectorAll('[data-presentation-studio]').length===1"),"single restored dialog");
    await click("[data-apply-memory]");
    await find("[data-memory-layout=single][data-rule=even]");
    await click("[data-timeline-more=showcase]");
    await find("[data-showcase-scheme]");
    const savedId=await js("document.querySelector('[data-showcase-scheme]').value");
    const after=await snapshot();
    assert.deepEqual(after.builtIn,original.builtIn,"built-in templates unchanged");
    assert.deepEqual(after.custom.filter(id=>!original.custom.includes(id)),[savedId],"one independent copy");
    await send("Page.reload",{ignoreCache:true});
    await find("[data-open-presentation]");
    await click("[data-timeline-more=showcase]");
    await wait(()=>js("document.querySelector('[data-showcase-scheme]')?.value==="+JSON.stringify(savedId)),"selected scheme");
    await click("[data-timeline-options=showcase] > button:last-child");
    await wait(()=>js("!document.querySelector('[data-timeline-options]')"),"closed options");
    await click("[data-open-presentation]");
    await find(options);
    assert.deepEqual(await values(),[120,24]);
    assert.equal(await js("document.querySelector('.mw-density-options [aria-pressed=true]').textContent"),"突出照片");
    console.log("Saved independent scheme and restored both values after reload");
    assert.deepEqual(errors,[]);
  } catch(error) {await shot("failure");throw error;}
  finally {ws.send(JSON.stringify({id:++id,method:"Browser.close"}));ws.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  const stop=setTimeout(()=>edge.kill(),8000);
  await exited;
  clearTimeout(stop);
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
});
