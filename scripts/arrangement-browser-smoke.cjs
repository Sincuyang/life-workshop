// Real Edge/CDP validation of the arrangement workbench. Never touches the normal user profile.
// Run against a local Vite server with node --experimental-websocket. Allow isolated worktree ports.
const { port: portNumber } = require("./run-verified-check.cjs").browserTarget(process.env.LW_TEST_PORT);
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-arrangement-"));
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
  const setVal = (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing ${selector}");const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(100));
  const dir = "artifacts/visual/arrangement-"+Date.now(); fs.mkdirSync(dir, { recursive: true });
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
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/timeline"});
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
    const drag=async(selector,dx,dy)=>{
      const {cx:x,cy:y}=await rectOf(selector);
      for(const [type,amount] of [["mousePressed",0],["mouseMoved",.5],["mouseMoved",1],["mouseReleased",1]]) {
        await send("Input.dispatchMouseEvent",{type,x:x+amount*dx,y:y+amount*dy,button:"left",buttons:type==="mouseReleased"?0:1,clickCount:1});
        await sleep(75);
      }
      await sleep(170);
    };
    const change=async(selector,value)=>{
      const menu=selector==="[data-showcase-scheme]" && await js("!!one('[data-timeline-more=showcase]')");
      if(menu) await click("[data-timeline-more=showcase]");
      await setVal(selector,value,"change");
      if(menu) await close();
    };
    const longAxis=()=>check("one('.ar-stage')?.dataset.layout==='long' && !one('[data-arrange-mode]') && !!one('.ar-gap input')",
      "the workbench offers the centered long axis only");
    const look=async(value)=>{
      await click("[data-arrange-looks]");
      await change(".ar-sheet select",value);
      await close();
      assert.equal(await js("one('.ar-stage').dataset.look"),value);
    };
    await attach();
    const original="JSON.stringify([state().camera,state().activePresentationId,state().timelineOrientation,state().events])";
    const before=await js(original);
    const studio=async()=>{
      await click('a[href="/studio"]');
      await wait("!!one('[data-studio-arrangement]')","studio lobby");
      await check("!!one('.space-grid [data-space]') && !!one('.boards button')","existing Studio space and creation actions");
      await click("[data-studio-arrangement]");
      await wait("location.pathname==='/studio' && !!one('[data-arrangement]')","studio arrangement");
    };
    await check("!one('[data-enter-arrangement]') && !one('[data-free-showcase]')","no workbench on timeline edit");
    await studio();
    await wait("cards().length>0","seeded linked events");
    await shot("desktop");
    const centering=async(vertical,side)=>{
      await change(".ar-dates select",String(side));
      const measure=await js("(()=>{const v="+vertical+",plane=one('.ar-plane'),rail=+plane.dataset.rail,cross=v?plane.clientWidth:plane.clientHeight,rim=v?15:32;let lo=rail-rim,hi=rail+rim;for(const c of cards()){const a=parseFloat(v?c.style.left:c.style.top),b=a+parseFloat(v?c.style.width:c.style.height);lo=Math.min(lo,a);hi=Math.max(hi,b)}return {rail,cross,lo,hi}})()");
      assert.ok(Math.abs(measure.lo+measure.hi-measure.cross)<1,JSON.stringify(measure));
      assert.ok((measure.cross/2-measure.rail)*side>0,"axis offset towards empty side");
    };
    await centering(false,-1);await centering(false,1);
    await longAxis();
    const target=await js("cards()[0].dataset.arrCard");
    const card='[data-arr-card="'+target+'"]';
    // Load a real prior-format book into this disposable profile. The old
    // placement and mode must survive even after editing the new long axis.
    const legacy=await js(`(()=>{
      const b=JSON.parse(book()),p=b.projects.find(p=>p.id===b.active);
      p.mode="free";
      p.members.find(m=>m.id===${JSON.stringify(target)}).positions.freeH1={width:125,height:96,offset:.38};
      const raw=JSON.stringify(b);
      localStorage.setItem(Object.keys(localStorage).find(k=>k.startsWith('lifeWorkshop.arrangement.')),raw);
      return raw;
    })()`);
    await send("Page.reload",{ignoreCache:true});await sleep(500);await attach();
    await wait("!!one("+JSON.stringify(card)+")","old project");
    assert.equal(await js("book()"),legacy,"no migration on open");
    await longAxis();
    await check("one("+JSON.stringify(card)+").style.width==='125px'","legacy card dimensions");
    await drag(card,0,45);
    const readPlacement=()=>js("proj().members.find(m=>m.id==="+JSON.stringify(target)+").positions");
    const positions=await readPlacement();
    assert.deepEqual(positions.freeH1,{width:125,height:96,offset:.38});
    assert.ok(positions.longH1.offset>.38);
    await check("proj().mode==='free'","editing preserved the historical mode");
    await check("!one('[data-arrange-mode=grid]') && !document.body.innerText.includes('网格编排')");
    await longAxis();
    const beforeGap=await js("cards()[1].dataset.anchor-cards()[0].dataset.anchor");
    await setVal(".ar-gap input","62");
    await check("cards()[1].dataset.anchor-cards()[0].dataset.anchor>"+beforeGap,"long spacing expands");
    await drag(card,0,74);
    await check("Object.keys(proj().members.find(m=>m.id==="+JSON.stringify(target)+").positions).length===2");
    await setVal(".ar-gap input","24");
    await look("scheme:preset_editorial");
    await check("!one('[data-art-marker]')");
    await look("art:4");
    await check("!!one('[data-art-marker]')");
    await longAxis();await look("art:1");
    await click("[data-arrange-direction]");
    await centering(true,-1);await centering(true,1);
    await size(820,1080);
    await centering(true,1);
    await shot("tablet");
    await size(390,844);await centering(true,1);
    await shot("phone");
    await check("cards().every(el=>el.getBoundingClientRect().bottom <= one('.ar-zoom').getBoundingClientRect().top)","phone long-axis cards clear controls");
    await check("cards().slice(1).every((el,i)=>el.getBoundingClientRect().top >= cards()[i].getBoundingClientRect().bottom)","phone vertical cards do not overlap");
    await check("document.documentElement.scrollWidth<=390 && one('.ar-tools').scrollWidth<=one('.ar-tools').clientWidth+1");
    const rail=await js("one('.ar-plane').dataset.rail");
    await click('[aria-label="放大"]');
    const offset=await js("cards()[0].dataset.anchor");
    await drag(".ar-plane",0,55);
    assert.equal(rail,await js("one('.ar-plane').dataset.rail"));
    assert.notEqual(offset,await js("cards()[0].dataset.anchor"));
    await click('[aria-label="复位"]');
    await size(1440,900);
    assert.equal(await js(original),before,"editing layouts never mutates source, camera or active scheme");
    const saved=await js("book()");
    await click("[data-arrange-preview]");
    await check("one('[data-arrangement]').dataset.arrangement==='showcase' && !one('[data-handle]') && !one('[data-new-event]')");
    await longAxis();
    await check("!!one('[data-arr-card]') && !one('[data-handle]')");
    await look("scheme:preset_ocean");
    await click("[data-arr-card]");
    await check("!!one('.ar-sheet') && !one('.ar-sheet form')");
    await close();
    await click("[data-arrange-preview]");
    assert.equal(saved,await js("book()"));
    await send("Page.reload",{ignoreCache:true});await sleep(500);await attach();
    assert.equal(saved,await js("book()"));
    await check("one('.ar-stage').dataset.direction==='vertical' && one('.ar-stage').dataset.look==='art:1'");
    await click("[data-arrange-back]");
    await wait("!!one('[data-studio-arrangement]')","back to Studio");
    await click('a[href="/timeline"]');
    await js("state().setDefaultPresentation('preset_editorial')");
    await click("[data-enter-showcase]");
    await wait("one('[data-showcase-scheme]').value==='preset_editorial'","default scheme");
    await change("[data-showcase-scheme]","preset_ocean");
    const selectLayout=value=>change("[data-memory-layout-select]",value);
    await selectLayout("single");
    await click(".mw-segment button:first-child");
    await check("one('[data-memory-layout]').dataset.rule==='strict'");
    await selectLayout("free");
    await selectLayout("single");
    await check("one('[data-memory-layout]').dataset.rule==='strict'","keep customized rope through free showcase");
    await selectLayout("free");
    await check("one('[data-showcase-scheme]').value==='preset_ocean' && !!one('[data-free-showcase]') && !!one('[data-open-replay]')");
    await check("!one('[data-enter-arrangement],[data-handle],[data-new-event],[data-arrange-preview]') && cards().length>0");
    const immutable=await js(original);
    await shot("timeline-free");
    await drag("[data-arr-card]",120,30);
    await click("[data-arr-card]");
    await check("!!one('.ar-sheet') && !one('.ar-sheet form')","read-only details");
    await close();
    await change(".ar-free-tools select","1");
    await click('[aria-label="切换画布方向"]');
    await click('[aria-label="隐藏控件"]');
    await check("!one('[data-showcase-bar]') && !!one('.ar-reveal')");
    await click(".ar-reveal");
    await click('.ar-free-tools [aria-label="目录"]');
    await check("!!one('.ar-cluster button')");
    await close();
    await check("one('.ar-stage').dataset.direction==='vertical'");
    assert.equal(immutable,await js(original),"free showcase must not change timeline state");
    await change("[data-showcase-scheme]","preset_editorial");
    await check("one('[data-memory-layout-select]').value==='free' && one('.ar-stage').dataset.look==='scheme:preset_editorial'");
    assert.equal(saved,await js("book()"));
    for (const mode of ["wall","bottom","","free"]) {
      await selectLayout(mode);
      assert.equal(await js("one('[data-memory-layout-select]').value"),mode);
      assert.equal(await js("!!one('[data-free-showcase]')"),mode==="free");
    }
    await click("[data-exit-showcase]");
    await check("!one('[data-free-showcase]') && !location.search.includes('layout=free')");
    await studio();
    await click("[data-new-project]");
    await setVal("input[name=name]","独立编排");
    await click(".ar-sheet .ar-primary");
    await check("cards().length===0");
    await click("[data-source]");
    await check("cards().length===1");
    await click("[data-source]");
    await close();await check("proj().members.length===1");
    await click("[data-new-note]");
    await setVal("input[name=title]","🌿 便签");
    await click(".ar-sheet .ar-primary");
    await check("proj().members.length===2 && state().events.length==="+JSON.parse(before)[3].length);
    await click("[data-new-event]");
    await setVal("input[name=title]","取消创建");
    await close();
    await check("proj().members.length===2 && !state().events.some(e=>e.title==='取消创建')");
    await click("[data-new-event]");
    await setVal("input[name=title]","🎭 演出");
    await click(".ar-sheet .ar-primary");
    await wait("proj().members.length===3 && state().events.filter(e=>e.title==='🎭 演出').length===1","create and link once");
    const created=await js("state().events.find(e=>e.title==='🎭 演出')");
    const createdSelector='[data-arr-card="'+created.id+'"]';
    await check("!!one('[data-arr-card]')");
    await click("[data-arrange-direction]");
    await change(".ar-dates select","-1");
    await check("cards().length===3 && new Set(cards().map(c=>c.dataset.anchor)).size===3","separate anchors for simultaneous events");
    await longAxis();
    // Use the tab's confirmation response only for this disposable profile.
    await js("window.dragTrace=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>dragTrace.push([type,e.clientX,e.clientY,e.target.closest?.('[data-arr-card]')?.dataset.arrCard,one('.ar-hint')?.innerText]),true);window.confirmations=[];window.confirm=(q)=>{window.confirmations.push(q);return false}");
    const beforeBrowse=await js("book()");
    await drag(createdSelector,130,0);
    assert.equal(await js("book()"),beforeBrowse,"along-axis drag is browse only");
    await check("confirmations.length===0","parallel swipes never reschedule");
    await click(createdSelector);
    const tomorrow=new Date(Date.parse(created.date)+86400000).toISOString().slice(0,10);
    await setVal(".ar-reschedule input",tomorrow);
    await click("[data-arr-reschedule]");
    await check("confirmations.length===1 && state().events.find(e=>e.title==='🎭 演出').date==="+JSON.stringify(created.date),"cancel date change");
    await js("window.confirm=()=>true");
    await click("[data-arr-reschedule]");
    await wait("state().events.find(e=>e.title==='🎭 演出').date!=="+JSON.stringify(created.date),"confirmed date");
    const edited=await js("state().events.find(e=>e.title==='🎭 演出')");
    assert.ok(edited.date>created.date);
    const geometry=e=>[e.x,e.y,e.width,e.height,e.title,e.description,e.tags,e.category,e.collectionId];
    assert.deepEqual(geometry(edited),geometry(created));
    await click(createdSelector);
    await setVal(".ar-sheet input[type=number]","999999999999");
    await check("!!one('.ar-sheet input:invalid')");
    await setVal(".ar-sheet input[type=number]","240");
    await click(".ar-timing .ar-primary");
    await check("proj().members.some(m=>m.duration===240)");
    await click(createdSelector);
    await click(".ar-sheet .ar-row button:nth-child(2)");
    await check("proj().members.length===2 && state().events.some(e=>e.title==='🎭 演出')");
    // Exercise a real user scheme (not only built-ins), its filters and a custom art node.
    const userScheme=await js("(async()=>{const {applyAxisArt}=await import('/src/lib/presentationSchemes.ts');const {preset}=await import('/src/lib/axisArt.ts');const a=preset(4);a.node.marker=4;const s=applyAxisArt(state().presentations[0],a,'horizontal');const id=proj().members.find(m=>!m.note).id;Object.assign(s.display.content,{eventMode:'include',eventIds:[id],showImages:false,showDescription:false});return (await state().savePresentation('自定义艺术测试',s)).id})()");
    await look("scheme:"+userScheme);
    await longAxis();
    await check("one('[data-arr-rail]').getAttribute('d').split('L').length===2 && !!one('[data-art-marker]')","straight art track");
    await click("[data-arrange-preview]");
    await check("cards().length===1 && !!one('[data-art-marker=\"4\"]') && !one('.ar-card img')","stored scheme node / visibility");
    await click("[data-arr-card]");
    await check("!one('.ar-sheet img') && !one('.ar-sheet p.whitespace-pre-wrap')?.textContent","hidden media and details");
    await close();await click("[data-arrange-preview]");
    await look("art:1");
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:3});
    await size(390,844);
    const touch=async(type,coords)=>{await send("Input.dispatchTouchEvent",{type,touchPoints:coords.map(([x,y],id)=>({x,y,id}))});await sleep(110)};
    const held=await rectOf("[data-arr-card]");
    const beforeHold=await js("book()");
    await touch("touchStart",[[held.cx,held.cy]]);
    await check("!!one('[data-arr-card][data-lw-press=active]')","press feedback");
    await wait("!!one('.ar-quick [data-arr-edit]')","long-press actions");
    await touch("touchEnd",[]);
    await js("window.confirm=()=>false");
    await click(".ar-quick [data-arr-remove]");
    await check("!!one('.ar-quick') && !one('.ar-hint')","declined removal stays selected");
    await click(".ar-quick .ar-cancel");
    assert.equal(await js("book()"),beforeHold,"long-press does not drag, change a date or delete");
    await touch("touchStart",[[held.cx,held.cy]]);
    await touch("touchCancel",[]);await sleep(490);
    await check("!one('.ar-sheet,[data-arr-card][data-lw-press=active]')","cancel abandons the hold");
    await touch("touchStart",[[170,400],[220,400]]);
    await touch("touchMove",[[120,400],[270,400]]);
    await touch("touchEnd",[]);
    await check("+one('.ar-plane').dataset.zoom>1.5","pinch zoom");
    await check("!one('.ar-quick')","pinching cancels selection");
    for(let i=0;i<3;i++)await click('.ar-zoom [aria-label="放大"]');
    for(let i=0;i<6 && await js("!one('.ar-zoom button').disabled");i++)await click(".ar-zoom button");
    const where=await rectOf(".ar-plane");
    const flick=(type,dx)=>send("Input.dispatchTouchEvent",{type,touchPoints:dx===undefined?[]:[{x:where.cx+dx,y:where.cy,id:1}]});
    await flick("touchStart",60);
    for(const dx of [32,4,-24,-52]){await sleep(14);await flick("touchMove",dx)}
    await flick("touchEnd");
    const releasePan=await js("+one('.ar-plane').dataset.pan");
    await sleep(190);
    await check("+one('.ar-plane').dataset.pan<"+(releasePan-10)+" && !one('.ar-sheet')","editing axis coasts after flick");
    await touch("touchStart",[[where.cx,where.cy]]);
    const brake=await js("+one('.ar-plane').dataset.pan");
    await touch("touchEnd",[]);await sleep(150);
    assert.equal(await js("+one('.ar-plane').dataset.pan"),brake,"touch stops coasting");
    assert.equal(await js("book()"),beforeHold,"browsing never changes project data");
    await size(844,390);
    await check("one('.ar-plane').clientHeight>230 && document.documentElement.scrollWidth<=844");
    await size(375,812);
    await click(".ar-mobilebar button:first-child");
    await check("!!one('.ar-sheet [data-source]')");
    await close();
    await click("[data-arrange-back]");
    await wait("!!one('[data-studio-arrangement]')","mobile Studio after back");
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/timeline?mode=showcase&layout=free"});
    await sleep(550);await attach();
    await wait("!!one('[data-free-showcase]')","phone free canvas");
    await change("[data-showcase-scheme]",userScheme);
    await check("cards().length===1 && !!one('[data-art-marker]') && !one('.ar-card img') && !one('[data-handle]')","showcase filter and custom art");
    await change("[data-showcase-scheme]","preset_ocean");
    await check("cards().length>1 && !cards().some(c=>c.textContent.includes('便签'))","current timeline, no project notes");
    await shot("phone-free");
    for(const [w,h] of [[390,844],[844,390],[767,920],[768,920],[1024,768]]) {
      await size(w,h);
      await check("one('.ar-plane').clientHeight>125 && document.documentElement.scrollWidth<="+w,"free canvas fits "+w+"x"+h);
    }
    await size(1440,900);
    const example=await js(`(async()=>{
      const events=await state().stampActivities([
        {title:"跑步",glyph:"🏃",clock:"07:00",date:"2025-04-01",group:"运动"},
        {title:"演出",glyph:"🎭",clock:"19:00",date:"2025-04-15",group:"休闲"},
        {title:"看海",glyph:"🌊",clock:"12:00",date:"2025-04-30",group:"户外"}
      ]);
      await state().editEvent(events[2].id,{specialConfig:{...events[2].specialConfig,display:"图形"}});
      await state().saveStickers(events[1],["🎫","💃","✨","🌙"].map((glyph,i)=>({glyph,name:glyph,x:15+i*18,y:30})));
      const canvas=document.createElement("canvas");canvas.width=240;canvas.height=180;
      const files=[];
      for(const color of ["#2f7775","#e6b87e","#527daa"]){
        const c=canvas.getContext("2d");c.fillStyle=color;c.fillRect(0,0,240,180);
        files.push(new File([await new Promise(r=>canvas.toBlob(r))],color+".png",{type:"image/png"}));
      }
      for(const event of events)await state().editEvent(event.id,{occurrenceStatus:"occurred"});
      const pending=await state().createEvent({title:"待确认图形活动",date:"2025-04-10",description:"",category:"生活",tags:[],files:[]});
      const photos=await state().createEvent({title:"相册",date:"2025-04-09",occurrenceStatus:"occurred",description:"相册详情",category:"生活",tags:[],files});
      await state().saveStickers(photos,[{glyph:"📷",name:"相机",x:5,y:5}]);
      const {normalizePresentation}=await import("/src/lib/presentationSchemes.ts");
      const scheme=normalizePresentation(state().presentations.find(s=>s.id==="preset_ocean"));
      Object.assign(scheme.display.content,{eventMode:"include",eventIds:[...events.map(e=>e.id),photos.id,pending.id]});
      const shown=await state().savePresentation("图形展示",scheme);
      scheme.display.content.showImages=false;
      const hidden=await state().savePresentation("隐藏图片与图形",scheme);
      return {shown:shown.id,hidden:hidden.id};
    })()`);
    await click("[data-timeline-more=showcase]");
    await wait("one('[data-showcase-scheme]').value==="+JSON.stringify(example.hidden),"hidden scheme");
    await close();
    await check("cards().length===4 && !one('.ar-card img,.ar-symbols')","hidden icons cannot leak");
    await check("state().events.some(e=>e.title==='待确认图形活动'&&e.occurrenceStatus==='pending')&&!cards().some(c=>c.textContent.includes('待确认图形活动'))","past pending item is retained but excluded even when explicitly referenced");
    await change("[data-showcase-scheme]",example.shown);
    await check("cards().some(c=>c.querySelector('.ar-symbols')?.textContent==='🏃' && c.textContent.includes('跑步'))","main icon from activity, no emoji in title");
    await check("cards().some(c=>c.querySelectorAll('[data-glyph]').length===3 && c.querySelector('.ar-more')?.textContent==='+2')","preview three of five symbols");
    await check("cards().some(c=>c.querySelectorAll('img').length===3 && c.querySelector('[data-glyph]')?.textContent==='📷')","three related photos retain sticker");
    await check("cards().some(c=>c.querySelector('.ar-symbols')?.textContent==='🌊' && !c.querySelector('b') && c.getAttribute('aria-label').includes('看海'))","pure graphic has accessible title only");
    await shot("symbols");
    await click('[data-glyph="🌊"]');
    await check("one('.ar-symbol-detail')?.textContent==='🌊'","graphic opens the sea event");
    await close();
    await click(".ar-more");
    await check("document.querySelectorAll('.ar-symbol-detail>span').length===5","all five symbols in detail");
    await close();
    const intact=await js("JSON.stringify(state().events)");
    if(process.env.LW_COMBINED_GLYPHS==="1") {
      for(const mode of ["single","wall","bottom"]) {
        await selectLayout(mode);
        await wait("!!one('.mw-glyphs')",mode+" glyphs");
        await check("[...document.querySelectorAll('.mw-glyphs')].some(el=>el.dataset.glyphs.includes('🏃'))",mode+" primary");
        await check("[...document.querySelectorAll('.mw-glyphs')].every(el=>el.clientWidth>0 && el.clientHeight>0)",mode+" visible symbols");
        if(mode==="single"){
          await check("[...document.querySelectorAll('.mw-card')].some(c=>c.querySelector('.mw-glyphs')?.textContent==='🌊' && !c.querySelector('strong') && c.getAttribute('aria-label')?.includes('看海'))","rope icon-only card");
          await shot("rope-symbols");
        }
        await change("[data-showcase-scheme]",example.hidden);
        await selectLayout(mode);
        await check("!one('.mw-glyphs')",mode+" hide symbols");
        await change("[data-showcase-scheme]",example.shown);
      }
      await selectLayout("free");
    }
    assert.equal(intact,await js("JSON.stringify(state().events)"));
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/timeline?arrange=1"});
    await sleep(480);await attach();
    await wait("location.pathname==='/studio' && !!one('[data-arrangement]')","legacy link");
    await wait("cards().some(c=>state().events.some(e=>e.id===c.dataset.arrCard))","linked card for removal");
    const deleteId=await js("cards().find(c=>state().events.some(e=>e.id===c.dataset.arrCard)).dataset.arrCard");
    const victim=await rectOf('[data-arr-card="'+deleteId+'"]');
    const remaining=await js("state().events.map(e=>e.id).filter(id=>id!=="+JSON.stringify(deleteId)+").sort()");
    await touch("touchStart",[[victim.cx,victim.cy]]);
    await wait("!!one('.ar-quick [data-delete-record]')","explicit global deletion available on held event");
    await touch("touchEnd",[]);
    assert.equal(await js("one('.ar-quick [data-delete-record]').dataset.deleteRecord"),deleteId);
    await js("window.confirm=()=>false");
    await click(".ar-quick [data-delete-record]");
    await check("!!one('.ar-quick')&&state().events.length==="+(remaining.length+1),"declined global deletion");
    await js("window.confirm=()=>true");
    await click(".ar-quick [data-delete-record]");
    await wait("!one('.ar-quick')&&!proj().members.some(m=>m.id==="+JSON.stringify(deleteId)+")","deleted just the selected event and its membership");
    assert.deepEqual(await js("state().events.map(e=>e.id).sort()"),remaining);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dir,"browser-result.json"),JSON.stringify({passed:true,combinedGlyphs:process.env.LW_COMBINED_GLYPHS==="1",errors},null,2));
    console.log("PASS arrangement editing, geometry, references, Studio, showcase, media, glyphs, schemes, reload and devices. Combined glyphs:",process.env.LW_COMBINED_GLYPHS==="1");
  } catch (error) {
    results.drag=await js("({log:window.dragTrace?.slice(-12),confirmations:window.confirmations})").catch(()=>null);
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
