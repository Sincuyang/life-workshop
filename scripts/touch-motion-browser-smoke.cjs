// Run against the dev server with a fresh profile via AgentBrowserTests/Run.ps1.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");

async function exercise({js, navigate, send}) {
  await navigate("/timeline");
  await until(()=>js("!!document.querySelector('[data-timeline-viewport]')"),"horizontal viewport");
  const pinch = await js(`(async()=>{
    const {useAppStore:store} = await import("/src/store.ts");
    const {db} = await import("/src/db.ts");
    const {AXIS,dateToAxisX} = await import("/src/features/timeline/coords.ts");
    const viewport = document.querySelector("[data-timeline-viewport]");
    const {left, top, width, height} = viewport.getBoundingClientRect();
    const date = "2024-08-03", base = dateToAxisX(date), zoom = 35;
    const camera = {zoom, panX:width/2-base*zoom, panY:height/2-AXIS.y*zoom};
    const event = {...store.getState().events[0], collectionId:store.getState().activeCollectionId,
      title:"手势回归", id:"motion-fixture", date, x:base-2, y:AXIS.y-3,
      contentType:"text", eventType:"normal", width:140, height:80};
    await db.events.put(event);
    store.setState({events:[event], fixedCardZoom:true, importantEvents:[], selectedEventId:null, camera});
    const wait = ms => new Promise(r=>setTimeout(r,ms));
    const point = (action,id,dx) => viewport.dispatchEvent(new PointerEvent("pointer"+action, {
      bubbles:true, cancelable:true, pointerType:"touch", pointerId:id, button:0,
      clientX:left + width/2 + dx, clientY:top + height/2
    }));
    const current = ()=>store.getState().camera;
    window.motion = {store, point, db, current, wait};
    await wait(150);
    let arrays=0;
    const unsubscribe = store.subscribe((s,prev)=>{ if (s.events!==prev.events) arrays++; });
    point("down",1,-70); point("down",2,70);
    for(const delta of [80,90,100,105]){
      point("move",1,-delta);point("move",2,delta);await wait(24);
    }
    const previews = arrays;
    point("up",2,105);
    const zoomed = current(), card = store.getState().events[0];
    point("move",1,-80);
    point("cancel",1,-80);
    const resumed = current().panX-zoomed.panX;
    await wait(150); unsubscribe();
    const saved=await db.events.get(event.id);
    return {previews,arrays,resumed,zoom:zoomed.zoom,offset:(card.x-base)*zoomed.zoom,
      anchor:base*zoomed.zoom+zoomed.panX-width/2,
      saved:saved.x===card.x && saved.y===card.y && saved.date===date && saved.title===event.title,
      stopped:current().panX===zoomed.panX+resumed};
  })()`);
  assert.equal(pinch.previews,0); assert.equal(pinch.arrays,1);
  assert.ok(Math.abs(pinch.zoom-52.5)<.001 && Math.abs(pinch.anchor)<.001 && Math.abs(pinch.offset+70)<.001,JSON.stringify(pinch));
  assert.equal(pinch.resumed,25); assert.ok(pinch.saved && pinch.stopped);
  async function flick(){
    return js(`(async()=>{
      const {point,wait,current} = window.motion;
      point("down",3,-80);
      for (let i=1;i<=5;i++) {await wait(16);point("move",3,-80+i*18);}
      point("up",3,10);
      const release=current().panX;
      await wait(90);
      point("down",4,0);
      const interrupted=current().panX;
      await wait(140);
      point("cancel",4,0);
      return {distance:interrupted-release, drift:current().panX-interrupted};
    })()`);
  }
  const glide = await flick();
  assert.ok(glide.distance>1 && glide.drift===0,JSON.stringify(glide));
  await until(()=>js(`(async()=>{const {current,db}=window.motion;return (await db.settings.get('timelineCameraV3')).value.panX===current().panX})()`),"final camera");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await sleep(80);
  assert.deepEqual(await flick(),{distance:0,drift:0});
  console.log("TOUCH_MOTION_PASS",pinch,glide);
  await send("Emulation.setEmulatedMedia",{features:[]});
  await navigate("/journal");
  await until(()=>js("!!document.querySelector('[data-calendar-scroll]')"),"journal");
  const start=await js(`(()=>{
    const s=document.querySelector('[data-calendar-scroll]'),r=s.getBoundingClientRect();
    return {x:r.left+r.width/2, y:r.top+r.height*.86, dy:Math.min(22,r.height*.08), top:s.scrollTop};
  })()`);
  const touch=(type,i)=>send("Input.dispatchTouchEvent",{type,touchPoints:i==null ? [] :
    [{id:7,x:start.x,y:start.y-i*start.dy}]});
  await touch("touchStart",0);
  for(let i=1;i<=7;i++) {await sleep(10);await touch("touchMove",i);}
  await touch("touchEnd");
  const top=()=>js("document.querySelector('[data-calendar-scroll]').scrollTop");
  const atRelease=await top();
  await sleep(160);
  const after=await top();
  assert.ok(atRelease > start.top && after > atRelease+2,JSON.stringify({start,atRelease,after}));
  console.log("JOURNAL_NATIVE_FLING_PASS",start.top,atRelease,after);
}
browser(844,390,true,"touch-motion",exercise).catch(error=>{console.error(error);process.exitCode=1;});
