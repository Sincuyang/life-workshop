const { browser, sleep, until } = require("./explore-persistence-browser-smoke.cjs");
const assert = require("node:assert/strict");
const before = process.env.LW_REFERENCE === "1";
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT)&&+process.env.LW_TEST_PORT!==5173);
async function run({navigate,js,click,send,shot}) {
  const wait=exp=>until(()=>js(exp),exp,120);
  const tap=async selector=>{
    const point=await js(`(()=>{const e=q('${selector}'),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return {x,y,hit:e.contains(document.elementFromPoint(x,y)),width:r.width,height:r.height};})()`);
    assert.ok(point.hit&&point.width>=43.5&&point.height>=43.5,selector+JSON.stringify(point));
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y}]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await sleep(300);
  };
  const back=async()=>{
    assert.equal(await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))"),false);
    await sleep(250);
  };
  const checkSurface=async (selector)=>{
    const data=await js(`(()=>{
      const [x,y,w,h]=bounds('${selector}'),rail=bounds("[data-mobile-timeline-toolbar],[data-showcase-bar]");
      return {x,y,w,h,vw:innerWidth,vh:innerHeight,rail,overflow:document.documentElement.scrollWidth-innerWidth}
    })()`);
    assert.ok(data.x===0&&data.y<=1&&data.h>=data.vh-1&&data.w>=data.vw*.8,JSON.stringify(data));
    assert.ok(data.rail[0]>=data.w-1&&data.rail[0]+data.rail[2]<=data.vw+1&&data.overflow<=1);
    assert.equal(await js("q('[data-dock-panel]').hidden"),true);
    return data;
  };
  const loadPage=async path=>{
    await navigate(path);
    await js(`window.q=s=>document.querySelector(s);window.bounds=s=>{const r=q(s)?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height].map(Math.round):null};
      import('/src/store.ts').then(({useAppStore})=>{window.state=useAppStore.getState;if(state().theme!=='dark')state().setTheme("dark")})`);
  };
  async function turn(width,height) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1,screenWidth:width,screenHeight:height});
    await sleep(500);
  }
  await loadPage("/journal");
  await wait("!!q('[data-day]')");
  await sleep(440);
  await shot("journal");
  console.log("journal",await js("bounds('.journal-tools')"));
  if (!before) {
    for (const [w,h] of [[320,600],[390,844],[764,318]]) {
      await turn(w,h);
      console.log("journal",w,await js("bounds('.journal-tools')"),await js("bounds('[data-mobile-menu]')"));
      assert.ok(await js("!q('.app-shell>div>header')&&bounds('[data-mobile-menu]')[1]<=12&&document.documentElement.scrollWidth<=innerWidth"));
      if(w<h)assert.ok(await js("bounds('.journal-tools')[3]<=46"));
      await shot("journal-"+w);
      await tap("[data-mobile-menu]");
      await wait("!!q('[data-mobile-nav]')");
      await back();
      await wait("!q('[data-mobile-nav]')");
    }
  }
  await turn(764,318);
  await loadPage("/timeline");
  await js("state().setTimelineOrientation('horizontal')");
  await wait("!!q('[data-timeline-viewport]')");
  await sleep(600);
  await shot("editor");
  console.log("edit",await js("bounds('[data-timeline-viewport]')"));
  if(before)return;
  const edit=await checkSurface("[data-timeline-viewport]");
  await tap("[data-dock-toggle]");
  await sleep(240);await shot("dock");
  await back();
  assert.deepEqual(await checkSurface("[data-timeline-viewport]"),edit);
  await tap("[data-dock-toggle]");
  await tap("[data-jump-date]");
  await wait("!!q('[role=dialog] input[type=date]')");
  await back();
  await wait("!q('[role=dialog]')");
  assert.deepEqual(await checkSurface("[data-timeline-viewport]"),edit);
  await tap("[data-mobile-enter-showcase]");
  await wait("!!q('[data-showcase-bar]')");
  for(const mode of ["","bottom","single","wall","free"]){
    await js(`(()=>{const s=q('[data-memory-layout-select]');s.value='${mode}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await sleep(450);await shot("mode-"+(mode||"classic"));
    const selector=mode==="free"?".ar-stage":mode?"[data-memory-stage]":"[data-timeline-viewport]";
    const old=await checkSurface(selector);
    await tap("[data-dock-toggle]");
    await sleep(220); await shot("tools-"+(mode||"classic"));
    assert.ok(await js("q('[data-dock-panel]').scrollWidth<=q('[data-dock-panel]').clientWidth+1"));
    await tap("[data-dock-toggle]");
    assert.deepEqual(await checkSurface(selector),old);
  }
  console.log("PASS dark mobile journal, single-edge landscape editor, positioning, native back event and five display layouts");
}
browser(360,758,true,before?"edge-before":"edge-after",run).catch(e=>{console.error(e);process.exitCode=1;});
