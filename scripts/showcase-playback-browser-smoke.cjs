// Real Edge/CDP validation of the showcase memory player. Never touches the normal user profile.
// Run against a local Vite server with node --experimental-websocket. Allow isolated worktree ports.
const { port: portNumber } = require("./run-verified-check.cjs").browserTarget(process.env.LW_REPLAY_PORT);
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-replay-"));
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
  const dir = "artifacts/visual/replay-"+Date.now(); fs.mkdirSync(dir, { recursive: true });
  const shot = async name => {
    // Keep the emulated viewport stable while capturing virtualized rope rows.
    const result = await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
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
    await send("Page.navigate",{url:"http://127.0.0.1:"+portNumber+"/timeline?mode=showcase"});
    const check = async (exp,msg) => assert.ok(await js(exp),msg||exp);
    const wait = (exp,msg) => until(()=>js(exp),msg||exp);
    await wait("!!document.querySelector('[data-open-replay]')","showcase");
    const url=await js("performance.getEntriesByType('resource').map(e=>e.name).find(n=>/\\/src\\/store\\.ts(\\?|$)/.test(n))");
    await js("(async()=>{window.store=(await import("+JSON.stringify(url)+")).useAppStore})()");
    await wait("store.getState().ready&&store.getState().events.length","store");
    // Playback verifies events against Dexie. Seed matching records only in the fresh Edge test profile.
    await js(`(async()=>{
      const s=store.getState(), seed=s.events.find(e=>e.collectionId===s.activeCollectionId);
      const make=(id,date,title,src)=>({...seed,id,date,title,archivePolicy:"memory",occurrenceStatus:id==="future"?"pending":"occurred",description:"合成日记 · "+title,eventType:"normal",contentType:"mixed",mockImage:src,coverAssetId:id==="a"?"cover":undefined});
      const sample=s.events.filter(e=>e.mockImage).map(e=>e.mockImage);
      const picture=i=>sample[i%sample.length]||"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="teal"/></svg>');
      const canvas=document.createElement('canvas');canvas.width=240;canvas.height=180;
      const stream=canvas.captureStream(15), recorder=new MediaRecorder(stream), chunks=[];
      recorder.ondataavailable=e=>chunks.push(e.data);
      const done=new Promise(r=>recorder.onstop=r);
      recorder.start();
      for(let i=0;i<14;i++){const c=canvas.getContext('2d');c.fillStyle='#1e5245';c.fillRect(0,0,240,180);c.fillStyle='white';c.fillRect(i*10,60,18,18);await new Promise(r=>setTimeout(r,75))}
      recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());
      const video=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));
      const events=[make("a","2024-01-01","初见海岸",picture(0)),make("b","2024-01-01","午后的风",picture(1)),make("c","2024-01-03","湖边漫步",picture(2)),make("d","2024-01-07","风景短片"),make("e","2024-01-16","返程"),make("future","2099-01-01","未来计划",picture(0))];
      const {db}=await import("/src/db.ts");
      await db.events.bulkAdd(events);
      store.setState({events,importantEvents:[],assetRefs:[{eventId:"a",assetId:"extra"},{eventId:"a",assetId:"extra"},{eventId:"d",assetId:"clip"}],
        assets:[{id:"cover",kind:"image"},{id:"extra",kind:"image"},{id:"clip",kind:"video"}],assetUrls:{cover:picture(0),extra:picture(2),clip:video}});
      window.trace=[];
      const trace=label=>window.trace.push([label,reader()?.dataset.replay,reader()?.dataset.playing,slider()?.value,document.visibilityState]);
      document.addEventListener('visibilitychange',()=>trace("visibility"));
      document.addEventListener('click',e=>{if(e.target.closest('[data-replay-play]'))trace("toggle")},true);
      window.reader=()=>document.querySelector("[data-replay]");
      window.slider=()=>document.querySelector("[data-replay-progress]");
      window.val=()=>Number(slider().value);
      window.frame=()=>document.querySelector("[data-replay-date]");
      window.raw=()=>{let {events,camera,assets,assetRefs,timelineOrientation,activePresentationId}=store.getState();return JSON.stringify({events,camera,assets,assetRefs,timelineOrientation,activePresentationId})};
    })()`);
    await sleep(250);
    const original=await js('raw()');
    const viewport=()=>js("document.querySelector('[data-timeline-viewport]').getBoundingClientRect().toJSON()");
    const initialViewport=await viewport();
    const mode=m=>click('[data-replay-mode="'+m+'"]');
    const unit=u=>setVal('[data-replay-unit]',u,'change');
    const seek=v=>setVal('[data-replay-progress]',String(v));
    await click('[data-open-replay]');
    await wait("!!frame()");
    await check("frame().dataset.media==='2' && document.querySelector('.rp-scrub').textContent.includes('1 / 5')");
    await click(".rp-pages");await check("val()===3000");
    const previousPhoto = '.rp-paging button[aria-label="上一张"]';
    await click(previousPhoto);await check("val()===0");
    await click(previousPhoto);await check("val()===3000");
    await click(".rp-tile");
    await check("!!document.querySelector('.rp-panel img')");
    await click(".rp-panel>button:last-child");
    await click("[data-replay-next]");await check("frame().dataset.replayDate==='2024-01-01'&&val()===6000");
    await check("frame().dataset.media==='1' && !frame().querySelector('.rp-paging')");
    await click("[data-replay-prev]");await check("val()===0");
    await setVal('[data-replay-speed]','2','change');
    await click('[data-replay-play]');await sleep(400);await click('[data-replay-play]');
    const stop=await js('val()');await sleep(250);assert.equal(await js('val()'),stop);assert.ok(stop>750);
    await click('[data-replay-play]');await sleep(200);await click('[data-replay-play]');assert.ok(await js('val()')>stop);
    await seek(0);
    await shot("card");
    await unit("week");
    await check("frame().dataset.entries==='4'&&frame().dataset.media==='5'&&document.querySelectorAll('.rp-tile').length===3");
    await click('[data-replay-play]');
    await click(previousPhoto);
    await check("val()===8000 && reader().dataset.playing==='false' && frame().querySelector('.rp-paging span').textContent==='5 / 5'");
    await click(".rp-pages");await check("val()===0");
    await click('.rp-read');await check("document.querySelectorAll('.rp-panel article').length===4");await click('.rp-panel>button:last-child');
    for (const layout of ['single','wall']) {
      await mode(layout);
      await check("reader().dataset.replay==='"+layout+"' && val()===0 && frame().dataset.entries==='4'");
      await check("document.querySelectorAll('[data-rope-row]').length==="+(layout==='wall'?2:1));
      await check("document.querySelectorAll('.rp-tile').length===3 && document.querySelectorAll('.mw-clip').length>=2");
      await click('.rp-pages');await check("val()===2000");
      await click(previousPhoto);await check("val()===0");
      await click('.rp-pages');await check("val()===2000");
      await click('.rp-read');await check("document.querySelectorAll('.rp-panel article').length===4");await click('.rp-panel>button:last-child');
      await shot(layout+'-week');
      await seek(9900);await click('[data-replay-play]');
      await wait("frame()?.dataset.replayDate==='2024-01-15' && val()>=11200","week advances on "+layout);
      await click('[data-replay-play]');
      if(layout==='wall')await check("document.querySelector('.rp-rope').dataset.row==='1'");
      await click('[data-replay-prev]');await check("val()===0");
      await click('.rp-hanging[data-current=false] .rp-print');
      await check("frame().dataset.replayDate==='2024-01-15' && reader().dataset.playing==='false'");
      await click('.rp-zoom button:nth-child(2)');await check("val()===0");
      await unit('single');
      await wait("!document.hidden && reader().dataset.unit==='single' && !!frame()",layout+" foreground event view");
      await check("frame().dataset.media==='2' && frame().dataset.entries==='1'");
      await shot(layout+'-events');
      const initialX=(await rectOf('[data-pin="0"]')).cx;
      await seek(5600);
      assert.ok((await rectOf('[data-pin="0"]')).cx < initialX - 40, "same-day rope motion");
      await click('[data-replay-play]');await wait("val()>=6100 && !!document.querySelector('[data-current=true][data-pin=\\\"1\\\"]')","second same-day pin");
      await click('[data-replay-play]');const paused=await js('val()');
      await check("reader().dataset.playing==='false'",layout+" paused after same-day transition");
      await mode('card');await mode(layout);assert.equal(await js("val()"),paused,"clock survives layout switch");
      await click('[data-replay-next]');await check("frame().dataset.replayDate==='2024-01-03'");
      await seek(19000);await check("val()===19000 && reader().dataset.playing==='false'",layout+" before video");
      await click('[data-replay-play]');await check("reader().dataset.playing==='true'",layout+" playing into video");
      await wait("document.querySelector('.rp-tile video')?.currentTime>0","video on "+layout);
      await click('[data-replay-play]');
      await seek(await js("Number(slider().max)-250"));await click('[data-replay-play]');
      await wait("val()===Number(slider().max)&&reader().dataset.playing==='false'","end on "+layout);
      await check("!!document.querySelector('.rp-hanging .rp-paper')");
      await seek(0);
      for(const u of ['day','month','quarter','year','week']){
        await unit(u);await check("frame().dataset.entries==='"+(u==="day"?2:u==="week"?4:5)+"' && document.querySelectorAll('[data-current=true]').length===1");
      }
    }
    for(const layout of ['center','bottom']){
      await mode(layout);
      await check("!!document.querySelector('[data-period-band]')");
      await seek(2000);
      const before=await js("document.querySelector('[data-period-band]').getAttribute('x1')");
      await click('[data-replay-play]');
      await wait("reader().dataset.playing==='true'&&val()>2500","rail clock advances");
      await click('[data-replay-play]');
      assert.ok(Number(await js("document.querySelector('[data-period-band]').getAttribute('x1')"))<Number(before));
      await shot(layout+'-week');
      await unit('single');await seek(7000);
      await check("Math.abs(document.querySelector('[data-replay-link]').x1.baseVal.value-document.querySelector('[data-replay-anchor]').cx.baseVal.value)<.01");
      await shot(layout+'-single');
      await unit('week');await seek(0);
    }
    const mouse=async(type,x,y)=>send("Input.dispatchMouseEvent",{type,x,y,button:"left",buttons:type==="mouseReleased"?0:1});
    const {cy:axisY}=await rectOf(".rp-rail");
    await mouse("mousePressed",780,axisY);await mouse("mouseMoved",565,axisY);await mouse("mouseReleased",565,axisY);
    await sleep(180);const dragged=await js("val()");assert.ok(dragged>1000);
    await click('[data-replay-play]');await sleep(240);await click('[data-replay-play]');assert.ok(await js('val()')>dragged);
    await unit('single');
    await seek(12600);
    await check("document.querySelectorAll('.rp-frame').length===2","incoming and departing slides overlap in the transition");
    await seek(20400);
    await wait("!!document.querySelector('.rp-tile video')","video frame");
    await click('[data-replay-play]');await wait("document.querySelector('.rp-tile video')?.currentTime>0","video progress");await click('[data-replay-play]');
    await seek(await js("Number(slider().max)-250"));await click('[data-replay-play]');await wait("val()===Number(slider().max)&&reader().dataset.playing==='false'","end");
    await click('[data-replay-play]');await click('[data-replay-play]');await check("val()<4000");
    await click('[data-replay-settings]');await setVal('[name=single]','4');await setVal('[name=override]','2');await click('[data-replay-apply]');
    await click('[data-replay-next]');await check("val()===2000");
    await click('[data-replay-jump]');await setVal('.rp-panel input[name=date]','2024-01-16');await click('.rp-panel button[type=submit]');await check("frame().dataset.replayDate==='2024-01-16'");
    await click('[data-replay-play]');await seek(0);
    for(const u of ['day','month','quarter','year','week']){await unit(u);await check("reader().dataset.unit==='"+u+"'")}
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    for(const [w,h] of [[820,1024],[768,1024],[767,970],[390,844],[844,390],[667,375],[320,568],[360,680]]){
      await size(w,h);
      for(const m of ['card','single','wall','center','bottom']){
        await mode(m);
        await check(`(() => {
          const gallery = frame().querySelector('.rp-gallery').getBoundingClientRect();
          const buttons = [...frame().querySelectorAll('.rp-paging button')];
          return buttons.length === 2 && buttons.every(button => {
            const box = button.getBoundingClientRect();
            return box.left >= gallery.left && box.right <= gallery.right && box.bottom <= gallery.bottom &&
              box.top >= gallery.top && button.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2));
          });
        })()`, "paging buttons reachable " + w + " " + m);
        await check("reader().scrollWidth<=innerWidth+1&&reader().querySelector('header').getBoundingClientRect().top>=0&&document.querySelector('.rp-gallery').clientHeight>45 && document.querySelector('[data-replay-play]').getBoundingClientRect().bottom<=innerHeight+1","layout "+w+m);
        if(m==='single'||m==='wall'){
          await check(`[...document.querySelectorAll('.rp-copy time, .rp-copy .rp-read, .rp-copy h2, .rp-player nav button, .rp-player nav select')].every(el=>{
            const box=el.getBoundingClientRect(), paper=el.closest('.rp-hanging')?.getBoundingClientRect()||{left:0,top:0,right:innerWidth,bottom:innerHeight};
            return box.left>=paper.left-1 && box.right<=paper.right+1 && box.bottom<=paper.bottom+1 && box.top>=paper.top-1 && el.scrollWidth<=el.clientWidth+1;
          })`,"visible labels "+w+" "+m);
        }
        if(w===390||w===844||w===820&&m==='center')await shot(w+'-'+m);
      }
    }
    await seek(0);
    const touch=(type,points)=>send('Input.dispatchTouchEvent',{type,touchPoints:points.map((x,id)=>({x,y:320,id}))});
    const span=()=>js("document.querySelector('[data-period-band]').getBoundingClientRect().width");
    const w0=await span();await touch('touchStart',[115,210]);await touch('touchMove',[76,249]);await touch('touchEnd',[]);await sleep(200);
    assert.ok(await span()>w0*1.4,"pinch");
    await click('.rp-zoom button:nth-child(2)');
    await touch('touchStart',[260]);await touch('touchMove',[140]);await touch('touchEnd',[]);await sleep(220);
    await check("val()>0");
    await mode('single');await seek(0);
    await touch('touchStart',[255]);await touch('touchMove',[100]);await touch('touchEnd',[]);await sleep(220);
    await check("frame().dataset.replayDate==='2024-01-15' && !document.querySelector('.rp-panel')","rope swipe");
    await mode('wall');await seek(0);
    // Wait for the tilted neighbour to straighten before comparing its bounding box.
    const printHeight=()=>js(`(async()=>{
      const paper=document.querySelector('[data-current=true]');
      await Promise.all(paper.getAnimations().map(a=>a.finished));
      return paper.getBoundingClientRect().height;
    })()`);
    const unscaled=await printHeight();
    await touch('touchStart',[115,210]);await touch('touchMove',[75,250]);await touch('touchEnd',[]);await sleep(220);
    assert.ok(await printHeight()>unscaled*1.3,"pinch on photo wall");
    await click('.rp-zoom button:nth-child(2)');
    assert.equal(await printHeight(),unscaled,"restore photo size");
    const swipeY=(type,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:140,y,id:0}]:[]});
    await swipeY("touchStart",385);await swipeY("touchMove",240);await swipeY("touchEnd");await sleep(220);
    await check("document.querySelector('.rp-rope').dataset.row==='1' && frame().dataset.replayDate==='2024-01-15'","wall vertical swipe");
    await click('.rp-zoom button:nth-child(2)');await check("val()===0");
    await mode('card');await seek(0);
    await touch('touchStart',[240]);await touch('touchMove',[90]);await touch('touchEnd',[]);await sleep(200);
    await check("frame().dataset.replayDate==='2024-01-15'","swipe by week");
    await click('[data-replay-settings]');await setVal('[name=direction]','back','change');await click('[data-replay-apply]');
    await check("val()===0&&frame().dataset.replayDate==='2024-01-15'");
    await mode("wall");
    await check("document.querySelector('.rp-rope').dataset.row==='1'");
    await click('[data-replay-next]');await check("frame().dataset.replayDate==='2024-01-01' && document.querySelector('.rp-rope').dataset.row==='0'");
    await click('[data-replay-settings]');await setVal('[name=range]','custom','change');
    await setVal('[name=start]','2000-01-01');await setVal('[name=end]','2000-01-31');await click('[data-replay-apply]');
    await check("!!document.querySelector('.rp-empty')");
    assert.equal(await js("raw()"),original,"resizing the player must leave the hidden editor untouched");
    // The normal timeline recenters on viewport changes. Compare the exact pan at matching dimensions.
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await size(1440,900);
    await click('[data-replay-close]');
    assert.deepEqual(await viewport(),initialViewport,"restore desktop geometry and pointer type");
    assert.equal(await js("raw()"),original);
    await click('[data-open-replay]');await check("val()===0 && reader().dataset.replay==='card'");
    await mode("card");
    const key=async(key,code)=>{for(const type of ["keyDown","keyUp"])await send("Input.dispatchKeyEvent",{type,key,code});await sleep(130)};
    await key("ArrowRight","ArrowRight");await check("val()===6000");
    await key("ArrowLeft","ArrowLeft");await check("val()===0");
    await key(" ","Space");await wait("val()>125");await key(" ","Space");
    await check("reader().dataset.playing==='false'");
    await click('[data-replay-close]');
    await setVal('[data-memory-layout-select]','bottom','change');await click('[data-open-replay]');
    await check("reader().dataset.replay==='bottom'");
    await click('[data-replay-close]');await check("!!document.querySelector('[data-memory-layout=bottom]')");
    for(const layout of ['single','wall']){
      await setVal('[data-memory-layout-select]',layout,'change');
      const before=await js('raw()');
      await click('[data-open-replay]');await check("reader().dataset.replay==='"+layout+"'");
      await check("document.querySelector('.rp-rope').dataset.rule==='strict'");
      const first = await rectOf('[data-current=true]');
      await click('[data-replay-next]');
      assert.equal((await rectOf('[data-current=true]')).cx,first.cx,"same day strict anchor");
      await check("val()===6000 && frame().querySelector('h2').textContent.includes('午后的风')");
      await unit('week');
      await click('[data-replay-close]');await check("!!document.querySelector('[data-memory-layout="+layout+"]')");
      assert.equal(await js('raw()'),before,"exit "+layout);
    }
    // A full wall must scroll between rows while keeping a bounded number of prints mounted.
    await js(`(async()=>{
      const seed=store.getState().events[0];
      const events=Array.from({length:18},(_,i)=>({...seed,id:"year"+i,date:(2001+i)+"-03-01",title:"春游 "+i}));
      const {db}=await import("/src/db.ts");
      await db.events.bulkAdd(events);
      store.setState({events});
    })()`);
    await sleep(200);
    const wallSource=await js("raw()");
    await click("[data-open-replay]");await unit("year");
    await check("document.querySelector('.rp-rope').dataset.row==='0' && frame().dataset.replayDate==='2001-01-01'");
    await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:700,y:350,deltaX:0,deltaY:100});
    await wait("document.querySelector('.rp-rope').dataset.row==='1' && reader().dataset.playing==='false'","wheel changes rope");
    await click('.rp-zoom button:nth-child(2)');await check("val()===0");
    await seek(9900);await click('[data-replay-play]');
    await wait("document.querySelector('.rp-rope').dataset.row==='1' && frame()?.dataset.replayDate==='2002-01-01'","scroll to next year");
    await click('[data-replay-play]');await seek(await js("Number(slider().max)"));
    await check("frame().dataset.replayDate==='2018-01-01' && document.querySelector('.rp-rope').dataset.row==='17' && document.querySelectorAll('[data-rope-row]').length<5","bounded row rendering");
    await click('[data-replay-close]');
    assert.equal(await js("raw()"),wallSource);
    await check("!document.hidden","foreground throughout playback");
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dir,"browser-result.json"), JSON.stringify({passed:true,errors},null,2));
    console.log(dir);
    console.log('PASS: single rope and multi-rope wall, strict and even, event and period playback, playback views, calendar groups, images/video, time, seek, drag, pinch, responsive, scope, exit and immutable source');
  } catch (error) {
    results.state = await js("({ trace:window.trace?.slice(-10), elapsed:window.slider?.()?.value, playing:window.reader?.()?.dataset.playing, visibility:document.visibilityState })").catch(()=>null);
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null); if (screenshot) fs.writeFileSync(path.join(dir, "failure.png"), Buffer.from(screenshot.data, "base64")); fs.writeFileSync(path.join(dir, "browser-result.json"), JSON.stringify({ ...results, failed: error.stack || String(error) }, null, 2)); throw error; }
  finally { try { await send("Browser.close"); } catch {} ws.close(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; }).finally(async () => { await sleep(500); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-replay-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
