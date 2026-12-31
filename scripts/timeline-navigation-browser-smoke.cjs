// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/timeline-navigation-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-timeline-nav-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--disable-features=CalculateNativeWinOcclusion", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const close = (a, b, eps = 1) => Math.abs(a - b) <= eps;
async function until(fn, label) { for (let i = 0; i < 200; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + label); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const result = JSON.parse(data); if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description); if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}})()`);
  const press = async selector => { const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); };
  const release = async selector => { const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); };
  const click = async selector => { const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await sleep(120); };
  const drag = async (from, to, holdCheck) => {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: from.x, y: from.y, button: "left", clickCount: 1 });
    await sleep(60);
    for (let i = 1; i <= 8; i += 1) {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8, button: "left", buttons: 1 });
      await sleep(20);
    }
    await sleep(160);
    if (holdCheck) await holdCheck();
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", clickCount: 1 });
    await sleep(260);
  };
  const hState = () => js(`(async()=>{
    const store=await import('/src/store.ts'),nav=await import('/src/features/timeline/timelineNavigation.ts');
    const s=store.useAppStore.getState(),vp=document.querySelector('[data-timeline-viewport]');if(!vp)return null;
    const m=nav.horizontalNavigationMetrics(s.camera,vp.clientWidth),root=document.querySelector('[data-timeline-navigator="horizontal"]'),track=root?.querySelector('[data-timeline-nav-track]'),thumb=root?.querySelector('[data-timeline-nav-thumb]');
    const rect=track?.getBoundingClientRect(),tr=thumb?.getBoundingClientRect();
    const ticks=[...document.querySelectorAll('[data-screen-tick]')].map(el=>({type:el.getAttribute('data-screen-tick'),x:Number(el.getAttribute('x1'))}));
    return {camera:s.camera,width:vp.clientWidth,height:vp.clientHeight,m,value:track?Number(track.getAttribute('aria-valuenow')):null,track:rect?{width:rect.width,height:rect.height,left:rect.left,top:rect.top}:null,thumb:tr?{width:tr.width,height:tr.height,left:tr.left,top:tr.top,cx:tr.left+tr.width/2,cy:tr.top+tr.height/2}:null,ticks,cardLeft:parseFloat(document.querySelector('[data-event-card]')?.style.left||'NaN'),zoom:Number(document.querySelector('[data-floating-zoom] button[title="显示完整时间范围"]')?.textContent?.replace(/[^0-9.]/g,''))};
  })()`);
  const vState = () => js(`(()=>{
    const root=document.querySelector('[data-vertical-timeline]');if(!root)return null;
    const scroller=[...root.querySelectorAll('div')].find(el=>el.scrollHeight>el.clientHeight+1&&getComputedStyle(el).overflowY==='auto');
    const nav=root.querySelector('[data-timeline-navigator="vertical"]'),track=nav?.querySelector('[data-timeline-nav-track]'),thumb=nav?.querySelector('[data-timeline-nav-thumb]'),rect=track?.getBoundingClientRect(),tr=thumb?.getBoundingClientRect();
    const marker=root.querySelector('[data-vertical-today-marker]');const mr=marker?.getBoundingClientRect(),sr=scroller?.getBoundingClientRect();
    const order=[...root.querySelectorAll('[data-vertical-day],[data-vertical-today-marker]')].map(el=>({date:el.dataset.verticalDay??el.dataset.verticalDate,today:el.hasAttribute('data-vertical-today-marker')}));
    const sr0=sr?{top:sr.top,bottom:sr.bottom,height:sr.height}:null;const visible=order.map(item=>item.date).filter(Boolean);
    const topDate=visible.find(date=>{const el=root.querySelector('[data-vertical-day="'+date+'"]')||root.querySelector('[data-vertical-today-marker][data-vertical-date="'+date+'"]');const r=el?.getBoundingClientRect();return r&&sr0&&r.bottom>sr0.top+Math.min(72,sr0.height*.22)})??visible.at(-1);
    return {scrollTop:scroller?.scrollTop??0,scrollHeight:scroller?.scrollHeight??0,clientHeight:scroller?.clientHeight??0,hasScroller:!!scroller,nav:!!nav,value:track?Number(track.getAttribute('aria-valuenow')):null,track:rect?{width:rect.width,height:rect.height,left:rect.left,top:rect.top}:null,thumb:tr?{width:tr.width,height:tr.height,left:tr.left,top:tr.top,cx:tr.left+tr.width/2,cy:tr.top+tr.height/2}:null,marker:marker?{date:marker.dataset.todayMarker==='vertical'?marker.dataset.date:null,top:mr.top,bottom:mr.bottom,visible:!!(sr&&mr.top>=sr.top&&mr.bottom<=sr.bottom)}:null,order,visibleDate:topDate,markerRect:mr&&sr?{top:mr.top-sr.top,bottom:mr.bottom-sr.top}:null};
  })()`);
  try {
    await send("Runtime.enable");
    await send("Page.bringToFront");
    // Edge can hide its first tab mid-run, suspending both the camera and navigator frames.
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/timeline" });
    await until(() => js(`!!document.querySelector('[data-timeline-viewport]')`), "horizontal timeline");
    await until(() => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return s.ready&&s.events.length>0})()`), "store ready");
    const today = await js(`new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)`);

    // Past pending events are deliberately excluded by the daily archive policy.
    // Deterministic isolated fixture around today: enough cards for both native vertical scroll and camera navigation.
    await js(`(async()=>{const {useAppStore}=await import('/src/store.ts');const {localDateKey}=await import('/src/importantEvents.ts');const today=localDateKey();const base=Date.parse(today+'T00:00:00');for(let i=0;i<26;i++){const d=new Date(base+(i-13)*86400000);const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');await useAppStore.getState().createEvent({title:'导航测试 '+String(i+1).padStart(2,'0'),description:'时间轴导航验证',date,occurrenceStatus:date<today?'occurred':'pending',category:'未分类',tags:[],files:[],contentType:'text',position:{x:550+(i%5)*360,y:170+Math.floor(i/5)*230,width:320,height:200}})}})()`);
    // Dense dates can render as a stack. Use its dialog to expose the real
    // cards required by the camera/drag assertions below.
    await until(() => js(`!!document.querySelector('[data-activity-bubble]') || document.querySelectorAll('[data-event-card]').length>=20`), "fixture cards or stack");
    if (await js(`!!document.querySelector('[data-activity-bubble]')`)) {
      await click('[data-activity-bubble]');
      await until(() => js(`!!document.querySelector('[role="dialog"]')`), "timeline records dialog");
      await js(`[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.trim()==='展开时间轴上的全部图形').click()`);
      await until(() => js(`!document.querySelector('[role="dialog"],[data-activity-bubble]')`), "timeline records expanded");
    }
    await until(() => js(`document.querySelectorAll('[data-event-card]').length>=20`), "fixture events rendered");

    // Reset to complete overview: the navigator must disappear instead of showing a meaningless full bar.
    const reset = await js(`document.querySelector('[data-floating-zoom] button[title="显示完整时间范围"]')?.getBoundingClientRect().toJSON()`);
    await click('[data-floating-zoom] button[title="显示完整时间范围"]');
    await sleep(250);
    assert.equal(await js(`!!document.querySelector('[data-timeline-navigator="horizontal"]')`), false, "full overview hides scrollbar");
    assert.equal(await js(`document.querySelector('[data-timeline-canvas], [data-timeline-viewport]')!==null`), true);
    await click('.canvas-zoom [data-today-button]');
    await until(() => js(`!!document.querySelector('[data-timeline-navigator="horizontal"]')`), "navigator after today year view");
    try {
      await until(() => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const c=await import('/src/features/timeline/coords.ts');const vp=document.querySelector('[data-timeline-viewport]');return Math.abs(s.camera.panX+c.dateToAxisX(${JSON.stringify(today)})*s.camera.zoom-vp.clientWidth/2)<4})()`), "today animation centers real date");
    } catch (error) {
      console.error("TODAY_DIAG", await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const c=await import('/src/features/timeline/coords.ts');const vp=document.querySelector('[data-timeline-viewport]');return {camera:s.camera,width:vp.clientWidth,x:s.camera.panX+c.dateToAxisX(${JSON.stringify(today)})*s.camera.zoom,selected:document.querySelector('.canvas-zoom select[aria-label="回到今天的时间跨度"]')?.value,coord:c.dateToAxisX(${JSON.stringify(today)})}})()`));
      throw error;
    }
    await sleep(150);
    let h = await hState();
    assert.ok(h.m.visible && h.track && h.thumb);
    assert.ok(Math.abs(h.value - Math.round(h.m.progress * 100)) <= 1);
    const markerDate = await js(`document.querySelector('[data-today-marker="horizontal"]')?.dataset.date`);
    assert.equal(markerDate, today);
    assert.match(await js(`document.querySelector('[data-today-label]')?.textContent||''`), /今天/);
    assert.equal(await js(`getComputedStyle(document.querySelector('[data-today-marker="horizontal"]')).pointerEvents`), "none");
    const expectedToday = await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const c=await import('/src/features/timeline/coords.ts');const vp=document.querySelector('[data-timeline-viewport]');return {x:s.camera.panX+c.dateToAxisX(s.camera.panX===null?'':'${today}')*s.camera.zoom,center:vp.clientWidth/2}})()`);
    assert.ok(Math.abs(expectedToday.x - expectedToday.center) < 4, "today button centers real date coordinate " + JSON.stringify({ expectedToday, camera: h.camera, viewportWidth: h.width, markerDate }));
    const lineLeft = await js(`parseFloat(document.querySelector('[data-today-line]')?.style.left||'NaN')`);
    assert.ok(close(lineLeft, expectedToday.x, 1), "today guide matches real time coordinate");
    assert.ok(parseFloat(await js(`getComputedStyle(document.querySelector('[data-today-line]')).zIndex`)) < 4, "today guide sits behind event cards");
    assert.match(await js(`document.querySelector('[data-today-line]').className`), /bg-primary/);

    // Zoom changes density but must update only indicator ratio/position, never be confused with scroll progress.
    await click('.canvas-zoom button[title="缩小"]'); await click('.canvas-zoom button[title="缩小"]'); await sleep(350);
    const zoomedOut = await hState();
    assert.ok(zoomedOut.m.visible);
    assert.ok(Math.abs(zoomedOut.value - Math.round(zoomedOut.m.progress * 100)) <= 1);
    const expectedWidthOut = Math.max(24, zoomedOut.track.width * zoomedOut.m.viewportRatio);
    assert.ok(close(zoomedOut.thumb.width, expectedWidthOut, 1.5), "overview thumb width follows visible/content ratio");
    await click('.canvas-zoom button[title="放大"]'); await sleep(350);
    const zoomedIn = await hState();
    assert.ok(zoomedIn.m.viewportSize < zoomedOut.m.viewportSize, "zoom changes viewport world range");
    assert.ok(zoomedIn.thumb.width < zoomedOut.thumb.width + 0.5, "overview thumb shrinks or is clamped after zoom in");
    assert.ok(close(zoomedIn.thumb.width, Math.max(24, zoomedIn.track.width * zoomedIn.m.viewportRatio), 1.5));

    // Drag the viewport indicator horizontally. Check live sync, release stability, and card/tick movement.
    const beforeDrag = await hState();
    const thumb = beforeDrag.thumb, track = beforeDrag.track;
    // Keep the first drag within roughly one viewport so at least one real tick remains visible for sync comparison.
    const targetProgress = beforeDrag.m.progress + beforeDrag.m.viewportSize / beforeDrag.m.maxOffset * 0.45;
    const targetLeft = track.left + Math.max(0, track.width - thumb.width) * targetProgress + thumb.width / 2;
    let duringDrag;
    await drag({ x: thumb.cx, y: thumb.cy }, { x: targetLeft, y: thumb.cy }, async () => {
      duringDrag = await hState();
      assert.ok(duringDrag.m.offset > beforeDrag.m.offset + 10, "timeline moves while pointer is still down");
    });
    const afterDrag = await hState();
    assert.ok(Math.abs(afterDrag.m.progress - targetProgress) < 0.06, "released thumb stays at target position");
    const panDelta = afterDrag.camera.panX - beforeDrag.camera.panX;
    assert.ok(panDelta < 0, "moving progress toward future shifts camera left");
    assert.ok(close(afterDrag.cardLeft - beforeDrag.cardLeft, panDelta, 1.2), "event cards move in sync with camera");
    const beforeWorldTicks = beforeDrag.ticks.map(tick => ({ type: tick.type, world: (tick.x - beforeDrag.camera.panX) / beforeDrag.camera.zoom }));
    const afterWorldTicks = afterDrag.ticks.map(tick => ({ type: tick.type, world: (tick.x - afterDrag.camera.panX) / afterDrag.camera.zoom }));
    const commonTick = beforeWorldTicks.find(left => afterWorldTicks.some(right => right.type === left.type && close(right.world, left.world, 0.01)));
    assert.ok(commonTick, "at least one same world tick remains visible at this zoom");
    const beforeCommonTick = beforeDrag.ticks.find(tick => tick.type === commonTick.type && close((tick.x - beforeDrag.camera.panX) / beforeDrag.camera.zoom, commonTick.world, 0.01));
    const afterCommonTick = afterDrag.ticks.find(tick => tick.type === commonTick.type && close((tick.x - afterDrag.camera.panX) / afterDrag.camera.zoom, commonTick.world, 0.01));
    assert.ok(close(afterCommonTick.x - beforeCommonTick.x, panDelta, 1.2), "screen ticks move in sync with camera " + JSON.stringify({ beforeCommonTick, afterCommonTick, panDelta }));
    await sleep(320);
    const releaseSettled = await hState();
    assert.ok(close(releaseSettled.camera.panX, afterDrag.camera.panX, 0.5), "drag release does not continue moving");
    // A second, longer drag proves the same control can jump quickly across the whole timeline.
    const farThumb = afterDrag.thumb;
    const farProgress = 0.78;
    const farLeft = afterDrag.track.left + Math.max(0, afterDrag.track.width - farThumb.width) * farProgress + farThumb.width / 2;
    await drag({ x: farThumb.cx, y: farThumb.cy }, { x: farLeft, y: farThumb.cy });
    const farDrag = await hState();
    assert.ok(Math.abs(farDrag.m.progress - farProgress) < 0.06, "overview supports a quick jump across a large range");

    // One press on the future arrow, then press-and-hold; release must stop immediately.
    const beforeStep = await hState();
    await press('[data-timeline-navigator="horizontal"] [data-timeline-nav="future"]'); await sleep(100);
    await release('[data-timeline-navigator="horizontal"] [data-timeline-nav="future"]'); await sleep(180);
    const afterStep = await hState();
    assert.ok(afterStep.m.offset > beforeStep.m.offset + 5, "future arrow moves toward future");
    await press('[data-timeline-navigator="horizontal"] [data-timeline-nav="past"]'); await sleep(100);
    await release('[data-timeline-navigator="horizontal"] [data-timeline-nav="past"]'); await sleep(180);
    const afterBack = await hState();
    assert.ok(afterBack.m.offset < afterStep.m.offset - 5, "past arrow moves toward past");
    const beforeHold = await hState();
    await press('[data-timeline-navigator="horizontal"] [data-timeline-nav="future"]'); await sleep(820);
    const duringHold = await hState();
    assert.ok(duringHold.m.offset > beforeHold.m.offset + duringHold.m.viewportSize * 0.2, "holding arrow continuously moves beyond first step");
    await release('[data-timeline-navigator="horizontal"] [data-timeline-nav="future"]'); await sleep(60);
    const afterHold = await hState();
    assert.ok(afterHold.m.offset >= duringHold.m.offset - 1, "hold moves forward until pointer release");
    await sleep(360);
    const stillStopped = await hState();
    assert.ok(close(stillStopped.m.offset, afterHold.m.offset, 0.5), "no orphan animation frame remains after release");

    // Keyboard End/Home and arrow disabled boundary states share the same model.
    await js(`(()=>{const t=document.querySelector('[data-timeline-navigator="horizontal"] [data-timeline-nav-track]');t.focus();t.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}))})()`); await sleep(180);
    let boundary = await hState();
    assert.ok(close(boundary.m.offset, boundary.m.maxOffset, 1), "End reaches valid lower boundary");
    assert.equal(await js(`document.querySelector('[data-timeline-navigator="horizontal"] [data-timeline-nav="future"]').disabled`), true);
    await js(`(()=>{const t=document.querySelector('[data-timeline-navigator="horizontal"] [data-timeline-nav-track]');t.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}))})()`); await sleep(180);
    boundary = await hState();
    assert.ok(close(boundary.m.offset, 0, 1), "Home reaches valid upper boundary");
    assert.equal(await js(`document.querySelector('[data-timeline-navigator="horizontal"] [data-timeline-nav="past"]').disabled`), true);

    await send("Page.bringToFront");
    assert.equal(await js("document.visibilityState"), "visible", "foreground camera validation");
    // Today's reactive date: timezone-shift day + focus refresh, then restore.
    await click('.canvas-zoom [data-today-button]');
    await until(() => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const c=await import('/src/features/timeline/coords.ts');const vp=document.querySelector('[data-timeline-viewport]');return Math.abs(s.camera.panX+c.dateToAxisX(${JSON.stringify(today)})*s.camera.zoom-vp.clientWidth/2)<4})()`), "today after Home centers real date");
    const shifted = await js(`new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)`);
    const timezone = await js(`Intl.DateTimeFormat().resolvedOptions().timeZone`);
    if (timezone !== "America/Los_Angeles") {
      await send("Emulation.setTimezoneOverride", { timezoneId: "America/Los_Angeles" });
      await js(`window.dispatchEvent(new Event("focus"))`);
      await sleep(250);
      const changed = await js(`new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)`);
      if (changed !== today) {
        await until(() => js(`document.querySelector('[data-today-marker="horizontal"]')?.dataset.date===${JSON.stringify(changed)}`), "today marker refreshes after day change");
        assert.notEqual(changed, today);
      }
      await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
      await js(`window.dispatchEvent(new Event("focus"))`);
      await until(() => js(`document.querySelector('[data-today-marker="horizontal"]')?.dataset.date===${JSON.stringify(today)}`), "today marker refreshes back");
    }

    // Resize: metrics and thumb remain consistent with the real camera / viewport.
    await send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 760, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    const resized = await hState();
    assert.ok(resized.m.visible, "navigator survives window resize");
    assert.ok(Math.abs(resized.value - Math.round(resized.m.progress * 100)) <= 1);
    assert.ok(close(resized.thumb.width, Math.max(24, resized.track.width * resized.m.viewportRatio), 1.5));

    // Switch to vertical: use current horizontal center date to restore vertical position, real native scroller remains source.
    const centerDate = await js(`(async()=>{const c=await import('/src/features/timeline/coords.ts');const s=(await import('/src/store.ts')).useAppStore.getState();const vp=document.querySelector('[data-timeline-viewport]');return c.axisXToDate((vp.clientWidth/2-s.camera.panX)/s.camera.zoom)})()`);
    await js(`document.querySelector('[data-canvas-toolbar] button[title="画布设置"]').click()`);
    await until(() => js(`!!document.querySelector('.canvas-menu[aria-label="画布设置"]')`), "canvas settings menu");
    await js(`([...document.querySelectorAll('.canvas-menu[aria-label="画布设置"] button')].find(b=>b.textContent.trim()==='竖向排列')).click()`);
    await until(() => js(`!!document.querySelector('[data-vertical-timeline]')`), "vertical timeline");
    await sleep(650);
    let v = await vState();
    assert.ok(v.hasScroller && v.nav, "vertical native scroller has overview navigator");
    assert.ok(v.scrollHeight > v.clientHeight);
    assert.ok(v.marker && v.marker.date === today, "vertical today marker exists with today's date");
    assert.equal(v.order.filter(item => item.today).length, 1, "exactly one vertical today row");
    for (let i = 1; i < v.order.length; i += 1) assert.ok(v.order[i - 1].date >= v.order[i].date, "today row keeps descending chronological order");
    const verticalCenterGap = Math.abs(Date.parse(v.visibleDate) - Date.parse(centerDate)) / 86400000;
    assert.ok(verticalCenterGap <= 7, `vertical switch keeps nearby visible date range (${centerDate} → top ${v.visibleDate})`);
    assert.equal(v.marker.visible, true, "vertical switch lands on a viewport containing the anchored date " + JSON.stringify({ centerDate, anchor: await js(`document.querySelector('[data-vertical-timeline]').dataset.verticalAnchor`), visibleDate: v.visibleDate, scrollTop: v.scrollTop, scrollHeight: v.scrollHeight, clientHeight: v.clientHeight, markerRect: v.markerRect, marker: v.marker }));
    assert.ok(Math.abs(v.value - Math.round((v.scrollTop / Math.max(1, v.scrollHeight - v.clientHeight)) * 100)) <= 1);
    const expectedVThumb = Math.max(24, v.track.height * Math.min(1, v.clientHeight / v.scrollHeight));
    assert.ok(close(v.thumb.height, expectedVThumb, 1.5), "vertical thumb height follows viewport/content ratio");

    const vBefore = v;
    const vTargetProgress = 0.78;
    const vTargetY = vBefore.track.top + Math.max(0, vBefore.track.height - vBefore.thumb.height) * vTargetProgress + vBefore.thumb.height / 2;
    let vDuring;
    await drag({ x: vBefore.thumb.cx, y: vBefore.thumb.cy }, { x: vBefore.thumb.cx, y: vTargetY }, async () => {
      vDuring = await vState();
      assert.ok(vDuring.scrollTop > vBefore.scrollTop + 5, "native scroll moves while vertical thumb is held");
    });
    v = await vState();
    assert.ok(v.scrollTop > vBefore.scrollTop + 10);
    assert.ok(Math.abs(v.value - Math.round(v.scrollTop / Math.max(1, v.scrollHeight - v.clientHeight) * 100)) <= 1);
    assert.ok(Math.abs(vDuring.scrollTop - vBefore.scrollTop) > 0);

    const vFuture = '[data-timeline-navigator="vertical"] [data-timeline-nav="future"]';
    const beforeVHold = await vState();
    await press(vFuture); await sleep(820);
    const duringVHold = await vState();
    assert.ok(duringVHold.scrollTop > beforeVHold.scrollTop + 10, "holding down arrow scrolls vertical timeline");
    await release(vFuture); await sleep(60);
    const afterVHold = await vState();
    await sleep(360);
    assert.ok(close((await vState()).scrollTop, afterVHold.scrollTop, 0.5));
    await js(`(()=>{const t=document.querySelector('[data-timeline-navigator="vertical"] [data-timeline-nav-track]');t.focus();t.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}))})()`); await sleep(200);
    v = await vState();
    assert.ok(close(v.scrollTop, v.scrollHeight - v.clientHeight, 1.5), "vertical End reaches scroll boundary");
    assert.equal(await js(`document.querySelector('[data-timeline-navigator="vertical"] [data-timeline-nav="future"]').disabled`), true);

    // Existing TodayControl locates the inserted today row (even if there is no event on that day).
    await js(`document.querySelector('[data-vertical-timeline] [data-today-button]').click()`); await sleep(650);
    v = await vState();
    assert.ok(v.markerRect && v.markerRect.bottom > 0 && v.markerRect.top < v.clientHeight, "vertical today control brings today marker into viewport");
    assert.equal(await js(`getComputedStyle(document.querySelector('[data-vertical-today-marker]')).pointerEvents`), "auto");

    // Switching back restores horizontal camera around the date visible in vertical.
    const verticalVisible = v.visibleDate;
    await js(`document.querySelector('[data-vertical-toolbar] [data-timeline-orientation-control] button:nth-child(2)').click()`);
    await until(() => js(`!!document.querySelector('[data-timeline-viewport]')`), "back to horizontal");
    // Desktop sidebar animates from 224 to 68 px. Wait for its actual completion
    // and the ResizeObserver delivery, not a wall-clock guess on a throttled tab.
    await send("Page.bringToFront");
    await js(`(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true)));
      await frame();
      const sidebar=document.querySelector('[data-desktop-sidebar]');
      await Promise.all((sidebar?.getAnimations()??[]).map(animation=>animation.finished));
      await frame();
      await frame();
      return true;
    })()`);
    const backCenter = await js(`(async()=>{const c=await import('/src/features/timeline/coords.ts');const s=(await import('/src/store.ts')).useAppStore.getState();const vp=document.querySelector('[data-timeline-viewport]');return c.axisXToDate((vp.clientWidth/2-s.camera.panX)/s.camera.zoom)})()`);
    assert.ok(Math.abs(Date.parse(backCenter) - Date.parse(verticalVisible)) / 86400000 <= 2, `horizontal switch keeps nearby visible date (${verticalVisible} → ${backCenter})`);

    // Mobile layout: same shared controls, touch-sized arrows/tracks, no overlap with viewport.
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await sleep(500);
    await until(() => js(`!!document.querySelector('[data-mobile-timeline-toolbar]')`), "mobile toolbar");
    const mobile = await js(`(()=>{const root=document.querySelector('[data-timeline-navigator="horizontal"]'),vp=document.querySelector('[data-timeline-viewport]');if(!root||!vp)return null;const r=root.getBoundingClientRect(),v=vp.getBoundingClientRect();const b=[...root.querySelectorAll('.timeline-nav-arrow')].map(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height}});const t=root.querySelector('[data-timeline-nav-track]').getBoundingClientRect();return {nav:r.toJSON(),viewport:v.toJSON(),buttons:b,track:{w:t.width,h:t.height},touchAction:getComputedStyle(root.querySelector('[data-timeline-nav-track]')).touchAction}})()`);
    assert.ok(mobile, "mobile horizontal navigator visible");
    assert.ok(mobile.buttons.every(b => b.w >= 43 && b.h >= 43), "touch arrows are at least 44px");
    assert.ok(mobile.track.h >= 43, "touch track is at least 44px tall");
    assert.equal(mobile.touchAction, "none");
    assert.ok(mobile.nav.top >= mobile.viewport.bottom - 1.5, "navigator sits below viewport and does not cover content");
    assert.ok(mobile.nav.bottom <= 844 + 1);
    assert.ok(await js(`["[data-timeline-position]","[data-mobile-timeline-toolbar]"].every(selector=>{
      const bar=document.querySelector(selector);
      return bar && bar.scrollWidth<=bar.clientWidth+1 && bar.getBoundingClientRect().bottom<=innerHeight+1;
    })`), "mobile actions fit the viewport");
    await click('[data-jump-date]');
    await until(()=>js("!!document.querySelector('.timeline-sheet input[name=date]')"),"date navigation sheet");
    await js("document.querySelector('.timeline-sheet input[name=date]').value='2025-05-15'");
    await click('.timeline-sheet [type=submit]');
    await until(()=>js(`(async()=>{
      const c=await import('/src/features/timeline/coords.ts');
      const s=(await import('/src/store.ts')).useAppStore.getState();
      return Math.abs(s.camera.panX+c.dateToAxisX("2025-05-15")*s.camera.zoom-document.querySelector('[data-timeline-viewport]').clientWidth/2)<3;
    })()`),"arbitrary date centered");
    await js("(async()=>{(await import('/src/store.ts')).useAppStore.getState().selectEvent(null)})()");
    await until(()=>js("document.querySelector('[data-locate-record]')?.textContent.includes('找记录')"),"search without selection");
    await click('[data-locate-record]');
    const target=await until(()=>js("document.querySelector('[data-position-record]')?.dataset.positionRecord"),"visible record picker");
    await click('[data-position-record]');
    const targetCentered=()=>js(`(async()=>{
      const s=(await import('/src/store.ts')).useAppStore.getState();
      const card=document.querySelector('[data-event-card="'+s.selectedEventId+'"]')?.getBoundingClientRect();
      const vp=document.querySelector('[data-timeline-viewport]').getBoundingClientRect();
      return s.selectedEventId===${JSON.stringify(target)} && card && Math.abs(card.left+card.width/2-vp.left-vp.width/2)<3;
    })()`);
    await until(targetCentered,"selected record centered");
    await click('[data-today-button]');
    await until(()=>js("document.querySelector('[data-today-marker=horizontal]')?.dataset.inView==='true'"),"mobile back to today");
    await click('[data-locate-record]');
    await until(targetCentered,"recenter selected record");
    if (await js("!!document.querySelector('[data-return-to-axis]')")) {
      await click("[data-return-to-axis]");
      await until(()=>js("!document.querySelector('[data-return-to-axis]') && document.querySelector('[data-today-marker=horizontal]')?.dataset.inView==='true'"),"restore axis after preview");
    }
    assert.deepEqual(errors, []);
    console.log("TIMELINE_NAVIGATION_BROWSER_CHECK_PASSED: hidden overview when fit, today center/marker reactivity, zoom-linked thumb, live horizontal drag/arrows hold/release/boundaries, native vertical scroll drag/hold/boundaries, orientation date handoff, vertical TodayControl marker, window resize and mobile touch-sized layout");
  } catch (error) {
    const shot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (shot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/timeline-navigation-failure.png", Buffer.from(shot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(650);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-timeline-nav-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); }
  }
});
