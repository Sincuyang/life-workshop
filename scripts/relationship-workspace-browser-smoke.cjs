// Exercise network editing in an isolated browser profile.
// Requires the existing Vite server at the task Vite origin; run with node --experimental-websocket.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-network-"));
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
  const dir="artifacts/visual/network-"+Date.now();
  fs.mkdirSync(dir,{recursive:true});
  try {
    await send("Page.bringToFront");
    await send("Runtime.enable");
    await size(1360);
    const button=async name=>{
      await until(()=>js(`(()=>{const b=[...document.querySelectorAll('.bond-book button,.relationship-workspace button')].find(b=>b.innerText.trim()===${JSON.stringify(name)}&&!b.disabled);if(b){b.click();return true}})()`),name,70);
      await sleep(160);
    };
    const fill=async(selector,text)=>{
      await wait(selector);
      await js(`(()=>{const el=document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(text)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`);
      await sleep(100);
    };
    const read=expr=>js(`(async()=>{const {db}=await import('/src/db.ts');const id=document.querySelector('[data-collection-id]')?.dataset.collectionId??(await import('/src/store.ts')).useAppStore.getState().activeCollectionId;const key='relationship-network.v1.'+id;return ${expr}})()`);
    await send("Page.navigate",{url:appOrigin+"/studio"});
    await click('[data-space="关系网络"]');
    await click("[data-open-network]");
    await wait(".rn-new");
    for(const n of ["小林","阿雪"]){
      await click(".rn-new");
      await fill("[data-person-name]",n);
      await click("[data-save-person]");
      await wait('.rn-row[title="'+n+'"]');
    }
    await click('.rn-row[title="小林"]');
    await button("移入核心圈并设为中心");
    await click('[aria-label="管理核心圈"]');
    await fill('input[name="color"]',"#8246ac");
    await button("保存");
    await button("＋ 建立关系");
    await wait(".rn dialog[open]");
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
    await until(()=>js("!document.querySelector('.rn dialog[open]')"),"escape",40);
    await button("＋ 建立关系");
    await fill('input[name="label"]',"同学");
    await fill('input[name="color"]',"#13975a");
    await click('input[name="dash"]');
    await click('input[name="arrow"]');
    await button("建立关系");
    await click('.rn-row[title="阿雪"]');
    await click(".rn-body aside:first-child .rn-item:nth-of-type(3) button");
    await button("移动并记录");
    await click(".rn-body aside:first-child .rn-item:nth-of-type(4) button");
    await fill('.rn dialog input[placeholder]',"第二次移动");
    await button("移动并记录");
    await button("关系群落");
    await click(".rn-add");
    await fill('input[name="name"]',"读书会");
    await fill('input[name="color"]',"#2255aa");
    await button("保存");
    await click(".rn-body aside:first-child .rn-item button");
    await click("[data-save-network]");
    await until(()=>read("(await db.settings.get(key))?.value.graph.edges[0]?.label==='同学'"),"saved edge",40);
    await send("Page.reload",{ignoreCache:true});
    await click("[data-open-network]");
    await click('.rn-row[title="小林"]');
    const saved=await read("(await db.settings.get(key)).value");
    assert.equal(saved.history.length,2);
    assert.equal(saved.graph.groups[0].color,"#2255aa");
    assert.equal(saved.graph.rings[0].color,"#8246ac");
    assert.equal(saved.graph.snapshots.length,2);
    assert.equal(saved.graph.snapshots[1].before[1].members.length,1);
    assert.equal(saved.graph.snapshots[1].after[2].members.length,1);
    await wait(".rn-edge .rn-arrow");
    assert.ok(await js(`document.querySelector('.rn-edge path').hasAttribute('stroke-dasharray')`));
    assert.equal(await js(`document.querySelector('.rn-edge').style.color`),"rgb(19, 151, 90)");
    assert.equal(await js(`document.querySelector('.rn-map circle[aria-label="核心圈"]').getAttribute('stroke')`),"#8246ac");
    await button("变化回看 · 2");
    await wait(".rn-review[open]");
    assert.ok(await js("document.querySelector('.rn-review').innerText.includes('第二次移动')"));
    await button("上一条");
    assert.ok(await js("document.querySelector('.rn-review').innerText.includes('1 / 2')"));
    await button("播放");
    await until(()=>js("document.querySelector('.rn-review').innerText.includes('2 / 2')"),"replay");
    await button("返回当前");
    assert.equal(saved.graph.groups[0].name,"读书会");
    assert.equal(saved.graph.groups[0].members.length,1);
    await button("查看完整档案");
    await button("修改档案");
    await fill("[data-person-name]","林林");
    await click("[data-save-person]");
    await wait('.rn-row[title="林林"]');
    const people=await read("(await db.settings.get('people:'+id)).value");
    assert.equal(people.length,2);
    assert.equal(people.find(p=>p.name==="林林").id,await read("(await db.settings.get(key)).value.graph.center"));
    await click('[aria-label="编辑关系 同学"]');
    assert.ok(await js("document.querySelector('input[name=dash]').checked&&document.querySelector('input[name=arrow]').checked"));
    await fill('input[name="label"]',"同事");
    await fill('input[name="color"]',"#aa4400");
    await click('input[name="dash"]');
    await click('input[name="arrow"]');
    await button("保存关系");
    await click("[data-save-network]");
    await until(()=>read("(await db.settings.get(key)).value.graph.edges[0].label==='同事'"),"edited edge",40);
    await send("Page.reload",{ignoreCache:true});
    await click("[data-open-network]");
    await click('.rn-row[title="林林"]');
    await wait('.rn-edge path');
    assert.equal(await js("document.querySelector('.rn-edge').style.color"),"rgb(170, 68, 0)");
    assert.ok(await js("!document.querySelector('.rn-edge .rn-arrow,.rn-edge [stroke-dasharray]')"));
    await button("变化回看 · 2");
    await button("返回当前");
    await js("document.querySelector('.relationship-scroll').scrollTop=0");
    for(const w of [1360,390]){
      await size(w);await sleep(400);
      assert.ok(await js("document.querySelector('.relationship-scroll').scrollWidth<=document.querySelector('.relationship-scroll').clientWidth+1"));
      fs.writeFileSync(dir+"/"+w+".png",Buffer.from((await send("Page.captureScreenshot")).data,"base64"));
    }
    await size(1360);
    await read("(async()=>{const row=await db.settings.get(key);row.value.graph.edges[0].label='外部修改';await db.settings.put(row)})()");
    await click('[aria-label="编辑关系 同事"]');
    await fill('input[name="label"]',"旧窗口");
    await button("保存关系");
    await click("[data-save-network]");
    await wait('.relationship-workspace [role=alert]');
    assert.equal(await read("(await db.settings.get(key)).value.graph.edges[0].label"),"外部修改");
    await js("window.confirm=()=>true");
    await button("重新载入");
    await wait(".rn-row");
    await until(()=>js("document.querySelector('.rn').innerText.includes('外部修改')"),"reload conflict");
    await read("(async()=>{const row=await db.settings.get(key);delete row.value.graph.snapshots;for(const item of [...row.value.graph.rings,...row.value.graph.groups,...row.value.graph.edges]){delete item.color;delete item.arrow;delete item.dash}await db.settings.put(row)})()");
    await button("重新载入");
    await wait(".relationship-log small");
    assert.ok(await js("document.querySelector('.rn').innerText.includes('变化回看 · 0')"));
    await click('[aria-label="管理核心圈"]');
    await fill('input[name="color"]',"#336688");
    await button("保存");
    await click("[data-save-network]");
    await until(()=>read("(await db.settings.get(key)).value.graph.rings[0].color==='#336688'"),"color only");
    assert.equal(await read("(await db.settings.get(key)).value.history.length"),2);
    await read("(async()=>{const row=await db.settings.get(key);row.value.graph.snapshots=[{move:{...row.value.history[0],to:'missing'},before:row.value.graph.rings,after:row.value.graph.rings}];await db.settings.put(row)})()");
    await button("重新载入");
    await wait(".relationship-workspace [role=alert]");
    assert.ok(await js("document.querySelector('[data-save-network]').disabled"));
    assert.equal(await read("(await db.settings.get(key)).value.graph.snapshots[0].move.to"),"missing");
    await read("(async()=>{const col=await db.collections.get(id);await db.collections.add({...col,id:'network-other',name:'隔离栏目'});await db.settings.put({key:'activeCollectionId',value:'network-other'})})()");
    await send("Page.navigate",{url:appOrigin+"/studio?isolation=1"});
    await wait('[data-collection-id="network-other"]');
    await click('[data-space="关系网络"]');
    await click("[data-open-network]");
    await wait(".rn-list");
    assert.equal(await js("document.querySelectorAll('.rn-row').length"),0);
    assert.equal(await read("!!(await db.settings.get('relationship-network.v1.network-other'))"),false);
    assert.deepEqual(errors.filter(Boolean),[]);
    console.log("Network styles, replay, legacy, profiles, center, edge editing, reload, conflict and isolation passed",dir);
  } catch(e) {
    console.error(errors.slice(-2),await js("document.body.innerText.slice(-650)"),dir);
    throw e;
  } finally {
    await send("Browser.close").catch(()=>{});
    ws.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  if(edge.exitCode===null)edge.kill();
  await sleep(450);
  if(path.dirname(profile)===os.tmpdir() && path.basename(profile).startsWith("lw-network-"))
    try { fs.rmSync(profile,{recursive:true,force:true,maxRetries:3}); } catch { console.warn("Test profile still in use"); }
});
