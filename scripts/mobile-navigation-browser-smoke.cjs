// Run via AgentBrowserTests/Run.ps1 with LW_TEST_PORT pointing at an isolated Vite preview.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && Number(process.env.LW_TEST_PORT)!==5173);

async function run({navigate,js,send,shot}) {
  const drawer="[data-mobile-nav]", menu="[data-mobile-menu]", home="[data-home]";
  const bottom=path=>'[data-mobile-bottom-item="'+path+'"]';
  const search=drawer+" a[href^='/search']", theme=drawer+" button[aria-label='切换主题']";
  const layout="[data-memory-layout-select]";
  const node=s=>"document.querySelector("+JSON.stringify(s)+")";
  const wait=(expression,label)=>until(()=>js(expression),label,125);
  const shown=(s,visible=true)=>wait("!!"+node(s)+"?.getClientRects().length==="+visible,s+" visible "+visible);
  const touch=(type,p)=>send("Input.dispatchTouchEvent",{type,touchPoints:p?[{id:1,...p}]:[]});
  const point=async s=>{
    await shown(s);
    await js(node(s)+".scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})");
    await sleep(80);
    return js(`(()=>{const el=${node(s)},r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(!el.contains(document.elementFromPoint(x,y)))throw Error("Obscured "+el.outerHTML.slice(0,180));
      return {x,y}})()`);
  };
  async function tap(s) {
    await touch("touchStart",await point(s));
    await touch("touchEnd");
    await sleep(170);
  }
  async function drag(x,y,dx,dy) {
    assert.ok(await js(`(()=>{const el=document.elementFromPoint(${x},${y});
      return !!el?.closest("[data-home]")&&!el.closest("button,a,input,select,textarea,.agenda-swipe")})()`),
      "gesture must start on ordinary home content");
    await touch("touchStart",{x,y});
    for(let i=1;i<=8;i++){
      await touch("touchMove",{x:x+dx*i/8,y:y+dy*i/8});
      await sleep(18);
    }
    await touch("touchEnd");
    await sleep(280);
  }
  async function backClosesDrawer() {
    await shown(drawer);
    const url=await js("location.href");
    assert.equal(await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))"),false,"back consumed");
    await shown(drawer,false);
    assert.equal(await js("location.href"),url,"drawer close must preserve page");
  }
  async function checkHome() {
    await shown(home);
    await shown(drawer,false);
    assert.equal(await js("location.pathname"),"/");
    assert.deepEqual(await js(`[...document.querySelectorAll('[data-mobile-bottom-item]')].filter(b=>b.getClientRects().length)
      .map(b=>b.dataset.mobileBottomItem)`),["/","/journal","/timeline"]);
    await shown(bottom("/")+'[aria-current="page"]');
    assert.ok(await js(`(()=>{const main=document.querySelector('.app-page');
      const header=main.parentElement.querySelector(':scope > header');
      const extra=[...document.querySelectorAll('[data-mobile-menu],[title="全局搜索"],[aria-label="切换主题"]')];
      return !header?.getClientRects().length && !extra.some(node=>node.getClientRects().length) &&
        !!main.querySelector('[data-home] .home-heading h1') && document.documentElement.scrollWidth<=innerWidth+1;
    })()`),"home header removed, page title retained, no shell controls or overflow");
  }
  await navigate("/");
  await checkHome();
  await shot("home");
  const title=home+" .home-heading h1";
  await tap(title);
  await shown(drawer,false);
  const top=await js(node(home)+".scrollTop");
  const y=await js("document.querySelector('.home-cover').getBoundingClientRect().top+88");
  await drag(145,y,4,-145);
  assert.ok(await js(node(home)+".scrollTop")>top+40,"home scrolls vertically");
  await shown(drawer,false);
  await js(node(home)+".scrollTo({top:0,behavior:'instant'})");
  await sleep(250);
  await drag(145,(await point(title)).y,-125,3);
  await shown(drawer);
  await shot("drawer");
  for(const s of [search,theme]) {
    assert.equal(await js("document.querySelectorAll("+JSON.stringify(s)+").length"),1,s);
    await point(s);
  }
  await backClosesDrawer();
  await drag(14,(await point(title)).y,126,3);
  await backClosesDrawer();
  await tap(bottom("/"));
  await shown(drawer);
  const dark="document.documentElement.classList.contains('dark')";
  const before=await js(dark);
  await tap(theme);
  await wait(dark+"!=="+before,"theme switched");
  if(!await js("!!"+node(drawer))) await tap(bottom("/"));
  await tap(search);
  await wait("location.pathname==='/search'","drawer search");
  await shown(drawer,false);
  await tap(bottom("/"));
  await checkHome();
  await tap(bottom("/"));
  await tap(drawer+" a[href='/library']");
  await wait("location.pathname==='/library'","drawer library");
  await shown(drawer,false);
  await tap(menu);
  await backClosesDrawer();
  await tap(bottom("/journal"));
  await shown("[data-journal]");
  await tap(menu);
  await tap(drawer+" a[href='/timeline']");
  await wait("location.pathname==='/timeline'&&!new URLSearchParams(location.search).has('mode')","editor route");
  await shown(drawer,false);
  await wait("!!document.querySelector('[data-vertical-timeline],[data-timeline-viewport]')","timeline editor");
  await shown("[data-showcase-bar]",false);
  await shown("[data-mobile-bottom-nav]",false);
  await tap("[data-dock-toggle]");
  await shown("[data-dock-panel]");
  await tap(bottom("/timeline"));
  await wait("location.pathname==='/timeline'&&new URLSearchParams(location.search).get('mode')==='showcase'","bottom timeline route");
  await shown("[data-showcase-bar]");
  const toggle="[data-dock-toggle]", panel="[data-dock-panel]";
  async function checkTimelineNav(leaveOpen=false) {
    await point(toggle);
    await shown(panel,false);
    await shown("[data-mobile-bottom-nav]",false);
    assert.ok(await js(`(()=>{
      const rail=document.querySelector('[data-showcase-bar]').getBoundingClientRect();
      const content=document.querySelector('[data-memory-stage], [data-timeline-viewport], [data-vertical-timeline]').getBoundingClientRect();
      return content.height>=innerHeight-2 && content.x<=1 && content.right<=rail.left+1
        && rail.height>rail.width && rail.right<=innerWidth+1 && rail.top>=-1 && rail.bottom<=innerHeight+1;
    })()`),"a single right rail leaves full height for content");
    await tap(toggle);
    await shown(panel);
    for(const target of ["/","/journal","/timeline"])await point(bottom(target));
    await point(menu);
    assert.ok(await js(`(()=>{
      const nav=document.querySelector('[data-dock-panel] [data-mobile-bottom-nav]').getBoundingClientRect();
      return document.querySelector('[data-mobile-bottom-item="/timeline"]').ariaCurrent==="page"
        && nav.height>=44 && nav.left>=-1 && nav.right<=document.querySelector('[data-showcase-bar]').getBoundingClientRect().left+1
        && [...document.querySelectorAll('[data-mobile-bottom-item]')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44);
    })()`),"showcase and navigation have independent touch areas");
    if (!leaveOpen) {
      await tap(toggle);
      await shown(panel,false);
    }
  }
  await checkTimelineNav(false);
  await point(layout);
  const choices=await js("Array.from("+node(layout)+".options,o=>o.value)");
  for(const mode of ["bottom","single","wall"]){
    assert.ok(choices.includes(mode),"missing layout "+mode);
    await js(`(()=>{const e=${node(layout)};e.value='${mode}';e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await shown('[data-memory-layout="'+mode+'"] [data-memory-stage]');
    await wait(node("[data-memory-stage]")+".clientHeight>90","usable "+mode+" stage");
    assert.equal(await js(node(layout)+".value"),mode);
    await checkTimelineNav(false);
  }
  await send("Emulation.setDeviceMetricsOverride",{width:844,height:390,screenWidth:844,screenHeight:390,deviceScaleFactor:1,mobile:true});
  await sleep(350);
  await shown('[data-memory-layout="wall"] [data-memory-stage]');
  await point(layout);
  assert.ok(await js("document.documentElement.scrollWidth<=innerWidth+1&&"+node("[data-memory-stage]")+".clientHeight>90"));
  await shot("wall-landscape");
  await tap("[data-timeline-fullscreen]");
  await shown(".app-shell[data-content-only]");
  await shown("[data-showcase-bar]",false);
  await shown(toggle,false);
  await wait(`(()=>{
    const stage=document.querySelector('[data-memory-layout="wall"] [data-memory-stage]').getBoundingClientRect();
    return stage.width>=innerWidth-2 && stage.height>=innerHeight-2;
  })()`,"photo wall fills the landscape viewport");
  assert.equal(await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))"),false,"back exits fullscreen");
  await shown(".app-shell[data-content-only]",false);
  await shown('[data-memory-layout="wall"] [data-memory-stage]');
  await shown("[data-showcase-bar]");
  await wait("document.fullscreenElement===null","browser exits fullscreen");
  assert.equal(await js("location.pathname + location.search"),"/timeline?mode=showcase");
  await checkTimelineNav(true);
  await tap(bottom("/journal"));
  await shown("[data-journal]");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,screenWidth:390,screenHeight:844,deviceScaleFactor:1,mobile:true});
  await tap(bottom("/timeline"));
  await shown("[data-showcase-bar]");
  await checkTimelineNav(true);
  await tap(bottom("/"));
  await checkHome();
  console.log("MOBILE_NAVIGATION_PASS: home, tap, vertical, both swipes, drawer, Android back event, theme, search, library, journal, timeline editor, three showcase layouts and rotation");
}
browser(390,844,true,"mobile-nav-"+Date.now(),run).catch(e=>{console.error(e);process.exitCode=1;});
