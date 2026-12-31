// Node 20: node --experimental-websocket scripts/memory-m4-browser-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-m4-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--disable-features=CalculateNativeWinOcclusion", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout " + fn);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file));
  const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const result = JSON.parse(data);
    if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 30000);
    pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || expression);
    return result.result.value;
  };
  try {
    await send("Runtime.enable");
    await send("Page.bringToFront");
    await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    // Device metrics and pointer events are acknowledged before paint. Let
    // ResizeObserver and the camera frame commit before sampling geometry.
    const painted=()=>js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const visit=async(path,marker)=>{
      await send("Page.navigate",{url:appOrigin+path});
      await until(()=>js("!!document.querySelector("+JSON.stringify(marker)+")"));
    };
    const size=async(width,height)=>{
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<600});
      await painted();
    };
    const invoke=fn=>js("("+fn.toString()+")()");
    const measureAfterPaint=async()=>{ await painted(); return invoke(measure); };
    const shot = async name => {
      const out = path.resolve("artifacts/m4-ui"); fs.mkdirSync(out, {recursive:true});
      // Retry only a stalled Edge screenshot of a static view. All interaction,
      // timing and geometry assertions still run once and must pass.
      for (let attempt = 1; ; attempt++) {
        try {
          const {data} = await send("Page.captureScreenshot", {format:"png"});
          const image = Buffer.from(data, "base64");
          assert.equal(image.readUInt32BE(0), 0x89504e47, name);
          fs.writeFileSync(path.join(out, name + ".png"), image);
          return;
        } catch (error) {
          if (attempt >= 3 || error.message !== "CDP timeout Page.captureScreenshot") throw error;
          console.warn(name, error.message, "retry", attempt);
          await send("Page.bringToFront");
          await sleep(350);
        }
      }
    };
    await size(1280,850);
    await visit("/library?section=import","[data-import-input]");
    await invoke(setup);
    console.log("T13 selection",await invoke(selectFiles));
    await shot("groups");
    for (const [w,h] of [[390,844],[320,680],[820,1040],[844,390]]) {
      await size(w,h);await invoke(fitGroups);if(w===390)await shot("mobile-groups");
    }
    await size(1280,850);
    console.log("T13 grouping",await invoke(confirmGroups));
    await shot("event");
    console.log("T13 scheme",await invoke(visibility));
    await painted();
    const pressAt=await js('(()=>{const b=document.querySelector("[data-story-card]").getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()');
    await send("Emulation.setTouchEmulationEnabled",{enabled:true});
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pressAt]});
    try {
      await until(()=>js('!!document.querySelector("[data-story-detail] [data-delete-record]")'));
    } finally {
      await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await send("Emulation.setTouchEmulationEnabled",{enabled:false});
    }
    await invoke(cancelStoryDeletion);
    console.log("T13 existing",await invoke(existing));
    console.log("T14 fixtures",await invoke(addRange));
    const mouse=(type,x,y)=>send("Input.dispatchMouseEvent",{type,x,y,button:"left",buttons:type==="mouseReleased"?0:1,clickCount:1});
    for (const [w,h] of [[1280,850],[820,1040],[390,844],[844,390],[320,680]]) {
      await size(w,h);
      for (const direction of ["horizontal","vertical"]) {
        await js("window.test.click('[data-story-orientation="+direction+"]')");
        await js("window.test.click('[data-story-zoom=fit]')");
        await sleep(175);
        const rect=await measureAfterPaint();
        if(w===1280||w===390||w===844)await shot("axis-"+direction+w);
        const x=Math.round(rect.x+rect.w*.48),y=Math.round(rect.y+rect.h*.46);
        await painted();
        await mouse("mousePressed",x,y);
        for(let i=1;i<=5;i++){
          await mouse("mouseMoved",x+(direction==="horizontal"?i*5:0),y+(direction==="vertical"?i*5:0));
          await sleep(19);
        }
        await mouse("mouseReleased",x+(direction==="horizontal"?25:0),y+(direction==="vertical"?25:0));
        await sleep(110);
        const moved=await measureAfterPaint();
        assert.notEqual(rect.center,moved.center,"no pan "+direction+" "+w);
        await js("document.addEventListener('wheel',e=>window.wheelPoint=[e.clientX,e.clientY],{capture:true,once:true})");
        await send("Input.dispatchMouseEvent",{type:"mouseWheel",x,y,deltaX:0,deltaY:-140});
        await sleep(140);
        const after=await measureAfterPaint();
        assert(after.z>moved.z,"wheel zoom");
        const pointer=direction==="horizontal"?x-rect.x-rect.w/2:y-rect.y-rect.h/2;
        assert.deepEqual(await js("window.wheelPoint"),[x,y]);
        const anchor=moved.center+pointer/moved.z;
        const {min,max}=await js("import('/src/features/timeline/coords.ts').then(c=>({min:c.AXIS.startX,max:c.dateToAxisX('2100-12-31')}))");
        const expected=anchor-pointer/after.z;
        if (expected<min || expected>max) {
          // The center must stay inside the date domain even if the pointer is over padding.
          assert.equal(after.center,Math.max(min,Math.min(max,expected)),"calendar end stop");
          await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:x+5,y:Math.round(rect.y+rect.h*.65),deltaX:0,deltaY:-120});
          await sleep(140);
          const interior=await measureAfterPaint();
          const spot=direction==="horizontal"?pointer+5:Math.round(rect.y+rect.h*.65)-rect.y-rect.h/2;
          assert(interior.z>after.z&&Math.abs((interior.center-after.center+spot/interior.z-spot/after.z)*interior.z)<1,"interior anchor");
        } else assert(Math.abs((after.center-expected)*after.z)<1,"cursor anchor drift");
        console.log("projection",w,h,direction,Math.max(rect.error,moved.error,after.error));
      }
      console.log("T14 axis",w,h);
    }
    await size(390,844);await sleep(160);
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
    await js("window.test.click('[data-story-orientation=horizontal]')");
    await js("window.test.click('[data-story-zoom=fit]')");
    await js("window.test.set('[data-story-date]','2025-08-02')");
    await sleep(160);
    const start=await measureAfterPaint();
    const target=await js("import('/src/features/timeline/coords.ts').then(m=>m.dateToAxisX('2025-08-02'))");
    assert(Math.abs(start.center-target)<1e-6,"date jump");
    const touch=(type,points)=>send("Input.dispatchTouchEvent",{type,touchPoints:points});
    const fingers=d=>[-1,1].map((sign,id)=>({x:start.x+start.w/2+sign*d,y:Math.floor(start.y+start.h/2),id}));
    await touch("touchStart",fingers(32));
    for(const distance of [39,48,57,67,76]) {await touch("touchMove",fingers(distance));await sleep(30);}
    await touch("touchEnd",[]);await sleep(160);
    const zoomed=await measureAfterPaint();
    assert(zoomed.z>start.z*1.8 && Math.abs((zoomed.center-target)*zoomed.z)<=1,"pinch anchor");
    assert(!await js('document.querySelector("[role=dialog]")!==null'),"gesture leaked tap");
    await send("Emulation.setTouchEmulationEnabled",{enabled:false});
    console.log("T14 pinch + date",zoomed.error);
    await size(1280,850);await sleep(180);
    console.log("T14 density",await invoke(density));
    await visit("/timeline?memory=1","[data-story-viewport]");
    await invoke(setup);
    console.log("T13 reload",await invoke(reload));
    await visit("/timeline","[data-timeline-page]");
    await invoke(setup);
    await js('window.test.wait(()=>document.querySelector("[data-timeline-viewport]"),"legacy editor")');
    assert.deepEqual(errors,[]);
    console.log("M4_BROWSER_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-m4-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});

async function setup() {
  const {db}=await import("/src/db.ts");
  const {useAppStore}=await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name||"/src/store.ts");
  const state=useAppStore.getState;
  const check=(value,label)=>{if(!value) throw Error(label);};
  const wait=async(fn,label)=>{
    for(let i=0;i<200;i++){
      if(await fn())return;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    throw Error("Timeout "+label+" "+document.body.innerText.slice(-400));
  };
  const el=s=>document.querySelector(s);
  const click=async s=>{
    await wait(()=>el(s)&&!el(s).disabled,s);
    el(s).click(); await new Promise(resolve=>setTimeout(resolve,35));
  };
  const set=async(s,value)=>{
    await wait(()=>el(s),s);
    const element=el(s), select=element.tagName==="SELECT";
    Object.getOwnPropertyDescriptor(select?HTMLSelectElement.prototype:HTMLInputElement.prototype,"value").set.call(element,value);
    element.dispatchEvent(new Event(select?"change":"input",{bubbles:true}));
    await new Promise(resolve=>setTimeout(resolve,35));
  };
  const photo=async(color,name)=>{
    const canvas=document.createElement("canvas");
    canvas.width=320; canvas.height=240;
    const ctx=canvas.getContext("2d"),fill=ctx.createLinearGradient(0,0,320,240);
    fill.addColorStop(0,color);fill.addColorStop(1,"#f9de9f");ctx.fillStyle=fill;ctx.fillRect(0,0,320,240);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    return new File([blob],name,{type:"image/png"});
  };
  const choose=(selector,files)=>{
    const dt=new DataTransfer(); files.forEach(f=>dt.items.add(f));
    el(selector).files=dt.files; el(selector).dispatchEvent(new Event("change",{bubbles:true}));
  };
  await wait(()=>state().ready,"store");
  window.test={db,state,check,wait,el,click,set,photo,choose};
}

async function selectFiles(){
  const {db,state,check,photo,wait,el,choose,click,set}=window.test;
  const n=await db.events.count();
  const files=await Promise.all([photo("#88aaff","morning.png"),photo("#316faa","water.png"),photo("#855329","walk.png")]);
  choose("[data-import-input]",files);
  await wait(()=>!state().importing && state().importProgress.length===3,"import");
  const [a,b,c]=state().importProgress.map(i=>i.assetId);
  check(a&&b&&c&&await db.blobs.count()===3,"photos");
  // Synthetic local times on opposite sides of midnight. Third original stays undated.
  for (const [id,captureDay,captureTime] of [[a,"2025-08-01","23:55"],[b,"2025-08-02","00:10"]])
    await db.assets.update(id,{captureDay,captureTime,capturePrecision:"minute",timeSource:"manual"});
  await state().refreshMarket();
  await click("[data-pick-recent]");
  await click("[data-organize-groups]");
  await click("[data-story-new]");await set("[data-timeline-name]","夏天的旅程");await click("[data-timeline-save]");
  await click("[data-story-preview]");
  await wait(()=>el("[data-group-card]") && el("[data-group-pending]"),"suggestions");
  check(document.querySelectorAll("[data-group-card]").length===2 && el("[data-group-pending] [data-group-asset]").dataset.groupAsset===c,"midnight days/unknown");
  check(await db.events.count()===n && !await db.timelineEvents.count()&&!await db.assetRefs.count(),"no implicit changes");
  const line=(await db.timelines.toArray())[0];
  Object.assign(window.test,{a,b,c,n,line});
  return "3 originals, 2 days, 1 undated, no automatic events";
}

async function fitGroups(){
  const {check,el}=window.test;
  await new Promise(r=>setTimeout(r,140));
  const b=el("[data-group-confirm]"),r=b.getBoundingClientRect();
  check(r.bottom<=innerHeight+1&&r.top>=0&&r.left>=0&&r.right<=innerWidth+1&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),"obscured confirmation "+innerWidth);
  check(document.documentElement.scrollWidth<=innerWidth+1,"page overflow");
}

async function confirmGroups(){
  const {db,state,check,wait,el,click,set,a,b,c,n}=window.test;
  const merge="[data-group-merge=g0]";
  el(merge).focus(); await wait(()=>el(merge+" option[value=g1]"),"merge choices");await set(merge,"g1");
  await wait(()=>el("[data-group-split]"),"split");
  await click("[data-group-split]");
  check(document.querySelectorAll("[data-group-card]").length===2,"split after merge");
  await click("[data-group-undo]");
  await click("[data-group-pending] [data-group-asset]");
  await set("[data-group-move]","g1");
  await set("[data-group-title]","午夜的海");await set("[data-group-date]","2025-08-02");
  await wait(()=>el("[data-group-occurred]"),"explicit occurrence choice");
  check(!el("[data-group-occurred]").checked,"past date must not confirm an event");
  await click("[data-group-occurred]");
  check(el("[data-group-occurred]").checked,"user confirmed this past event");
  check(!await db.timelineEvents.count() && await db.events.count()===n,"draft writes");
  await click("[data-group-confirm]");
  await wait(()=>el("[data-story-card]"),"card after confirmation");
  const event=(await db.events.toArray()).find(e=>e.title==="午夜的海");
  check(event?.date==="2025-08-02" && await db.events.count()===n+1,"one event");
  check(event.occurrenceStatus==="occurred","group confirmation persists actual status");
  check(await db.assetRefs.where("eventId").equals(event.id).count()===3 && await db.blobs.count()===3,"preserved originals");
  check((await db.assets.get(a)).captureDay==="2025-08-01" && (await db.assets.get(b)).captureDay==="2025-08-02" && !(await db.assets.get(c)).captureDay,"dates");
  await wait(()=>el("[data-story-card] img")?.naturalWidth>0,"cover decoded");
  window.test.first=event;
  return "merge/split/undo/move, 1 midnight event, dates intact";
}

async function visibility(){
  const {db,state,wait,el,click,set,check,first}=window.test;
  const {normalizePresentation}=await import("/src/lib/presentationSchemes.ts");
  const source=normalizePresentation(state().presentations[0]);
  const display={...source.display,content:{...source.display.content,showImages:false,showDate:false,showDescription:false}};
  await db.events.update(first.id,{description:"不展示的事件说明"});
  const plan=await state().savePresentation("隐藏图片与正文",{...source,display});
  await click("[data-story-filter]");
  await set("[data-story-scheme]",plan.id);
  check(el("[data-story-scheme]").value===plan.id,"scheme selection");
  await click("[data-story-filter-done]");
  await wait(()=>!el("[role=dialog]"),"filter dismissal");
  const card=el("[data-story-card]");
  check(!card.querySelector("img,video")&&!card.textContent.includes("不展示")&&!card.textContent.includes(first.date)&&!card.title.includes(first.date),"masked card");
  await click("[data-story-card]");
  await wait(()=>el("[data-story-detail]"),"masked detail");
  const detail=el("[data-story-detail]");
  check(!detail.querySelector("img,video,figure")&&!detail.textContent.includes("不展示")&&!detail.textContent.includes(first.date),"masked detail");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  await wait(()=>!el("[role=dialog]"),"dismiss");
  await click("[data-story-clear]");
  await wait(()=>el("[data-story-card] img")?.naturalWidth>0,"restored cover");
  return "hidden details and cover, restored without mutating scheme";
}

async function cancelStoryDeletion(){
  const {db,check,wait,el,click,first}=window.test;
  check(el("[data-story-detail] [data-delete-record]").dataset.deleteRecord===first.id && el("[data-story-remove]"),"separate remove and delete on hold");
  const prior=window.confirm;
  let prompt="";
  window.confirm=message=>{prompt=message;return false;};
  try {await click("[data-story-detail] [data-delete-record]");} finally {window.confirm=prior;}
  check(prompt.includes(first.title)&&await db.events.get(first.id)&&await db.blobs.count()===3&&await db.timelineEvents.count()===1,"cancel keeps event, membership and originals");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  await wait(()=>!el("[role=dialog]"),"dismiss after canceled deletion");
}

async function existing(){
  const {db,state,check,wait,el,click,set,first,n,a,b,c,line}=window.test;
  window.confirm=()=>true;
  await click("[data-story-card]");
  await wait(()=>el("[data-story-detail]"),"open detail");
  check(document.querySelectorAll("[data-story-detail] img").length===3,"all detail images");
  await click("[data-story-remove]");await wait(()=>el("[data-story-empty]"),"last member removed");
  check(!el("[data-story-axis]")&&await db.events.count()===n+1&&await db.blobs.count()===3,"empty and retained");
  const space=state().activeWorkspaceId,oldCol=state().activeCollectionId;
  await state().createCollection(space,"旧日记","life");
  const second=await state().createEvent({title:"旧日记里的海",date:"2022-10-02",occurrenceStatus:"occurred",files:[],description:"从另一个栏目关联",category:"生活",tags:[]});
  await state().setActiveCollection(oldCol);
  const albums=await import("/src/lib/memory/albumRepository.ts");
  const timeline=await import("/src/lib/memory/timelineRepository.ts");
  const album=await albums.createAlbum(space,{name:"夜晚"},[a,b,c],"manual");
  await timeline.linkAlbum(space,line.id,album.id,true);
  await wait(()=>el("[data-story-count]")?.parentElement.textContent.includes("夜晚"),"album entry");
  check(!!el("[data-story-empty]"),"binding does not expand album");
  for(const attach of [false,true]) {
    await click("[data-story-grouping]");
    await wait(()=>el("[data-story-source]")?.value===album.id,"linked choice");
    await click("[data-story-pick-id='"+a+"']");await click("[data-story-preview]");
    const target="[data-group-event]";
    el(target).focus();await wait(()=>el(target+" option[value='"+second.id+"']"),"existing option");
    await set(target,second.id);
    await wait(()=>el("[data-group-add-line]"),"explicit membership");
    check(!el("[data-group-add-line]").checked,"unchecked default");
    if(attach)await click("[data-group-add-line]");
    await click("[data-group-confirm]");
    await wait(()=>!el("[data-group-panel]"),"existing confirmed");
    await wait(()=>el(attach?"[data-story-card]":"[data-story-empty]"),"chosen membership");
    check(await db.assetRefs.where("eventId").equals(second.id).count()===1,"no duplicate");
    check(JSON.stringify(await db.events.get(second.id))===JSON.stringify(second),"original event unchanged");
  }
  await click("[data-story-filter]");await set("[data-story-search]","无匹配");await click("[data-story-filter-done]");
  await wait(()=>el("[data-story-empty]"),"filtered");
  await click("[data-story-clear]");await wait(()=>el("[data-story-card]"),"clear filters");
  const third=await timeline.createTimeline(space,{name:"按年回顾"});
  await timeline.addEvents(space,third.id,[second.id]);
  await db.events.update(second.id,{date:"2021-01-02"});
  await wait(()=>el("[data-story-anchor]")?.dataset.day==="2021-01-02","event date change");
  await set("[data-story-line]",third.id);
  await wait(()=>el("[data-story-anchor]")?.dataset.day==="2021-01-02" && el("[data-story-line]")?.value===third.id,"line 2");
  check((await db.assets.get(a)).captureDay==="2025-08-01","capture unaffected");
  await set("[data-story-line]",line.id);
  await wait(()=>el("[data-story-line]")?.value===line.id,"back");
  await timeline.addEvents(space,line.id,[first.id]);
  return "remove last, album, opt-in, cross-column, filters, shared date";
}

async function addRange() {
  const {db,state,first,line,wait,el}=window.test;
  const {addEvents}=await import("/src/lib/memory/timelineRepository.ts");
  const dates=["2000-01-01",...Array(128).fill("2025-08-02"),"2100-12-31","1999-12-31"];
  const rows=dates.map((date,i)=>({...first,id:"range_"+i,date,occurrenceStatus:date==="2100-12-31"?"pending":"occurred",title:"片段 "+i,coverAssetId:undefined,contentType:"text"}));
  await db.events.bulkAdd(rows);
  await addEvents(state().activeWorkspaceId,line.id,rows.map(e=>e.id));
  await wait(()=>el("[data-story-outside]")&&el("[data-story-group]"),"grouping");
  window.test.before=JSON.stringify(await db.events.toArray());
  return dates.length;
}

async function measure(){
  const {el,check}=window.test;
  const viewport=el("[data-story-viewport]");
  const {center,zoom,direction}=viewport.dataset;
  const bounds=viewport.getBoundingClientRect(),vertical=direction==="vertical";
  const length=vertical?bounds.height:bounds.width;
  check(bounds.height>=60 && bounds.width>200 && bounds.right<=innerWidth+1 && document.documentElement.scrollWidth<=innerWidth+1,"viewport "+innerWidth+" "+bounds.height);
  const {dateToAxisX}=await import("/src/features/timeline/coords.ts");
  const nodes=[...viewport.querySelectorAll("[data-story-anchor]")];
  check(nodes.length>0&&nodes.length<20,"windowed anchors "+nodes.length+" at "+innerWidth);
  let error=0;
  for(const node of nodes){
    const {storyAnchor:id,day}=node.dataset;
    const expected=length/2+(dateToAxisX(day)-Number(center))*Number(zoom);
    const actual=+node.getAttribute(vertical?"cy":"cx");
    const link=el("[data-story-link='"+id+"']");
    const card=el("[data-story-first='"+id+"']").getBoundingClientRect();
    const middle=vertical?card.top+card.height/2-bounds.top:card.left+card.width/2-bounds.left;
    error=Math.max(error,Math.abs(actual-expected),Math.abs(actual-Number(link.getAttribute(vertical?"y1":"x1"))),Math.abs(middle-actual));
  }
  check(error<=1,"anchor/link/card misalignment "+error);
  return {x:bounds.left,y:bounds.top,w:bounds.width,h:bounds.height,center:+center,z:+zoom,error};
}

async function density(){
  const {db,before,el,click,check,wait}=window.test;
  await click("[data-story-orientation=horizontal]");
  await click("[data-story-zoom=fit]");
  await wait(()=>el("[data-story-group]"),"dense group");
  await click("[data-story-group]");
  await wait(()=>el("[data-story-member]"),"drilldown");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  await wait(()=>!el("[data-story-member]"),"dismiss group");
  await click("[data-story-rule=even]");
  await wait(()=>el("[data-story-card]"),"even view");
  check(!el("[data-story-outside]"),"even retains outlier");
  await click("[data-story-step=next]");
  await click("[data-story-rule=strict]");
  check(JSON.stringify(await db.events.toArray())===before,"render mutated events");
  return "dense group, even, outlier, no date writes";
}

async function reload(){
  const {db,check,el,wait}=window.test;
  check(await db.blobs.count()===3 && await db.timelines.count()===2 && await db.assets.count()===3,"reload");
  await wait(()=>el("[data-story-group]"),"projection after reload");
  const {createBackup,inspectBackupText}=await import("/src/backup.ts");
  const input=await inspectBackupText((await createBackup()).text);
  check(input.stats.timelines===2 && input.stats.attachments===3,"v7");
  return "v7, 2 lines, no original copies";
}
