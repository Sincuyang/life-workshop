// Local Vite preview only. The shared runner creates a fresh profile.
const {browser,until,sleep}=require("./explore-persistence-browser-smoke.cjs");
const assert=require("node:assert/strict");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT)&&+process.env.LW_TEST_PORT!==5173);
const before=process.env.LW_REFERENCE==="1";
async function run({navigate,js,click,clickText,send,shot,errors}) {
  const wait=exp=>until(()=>js(exp),exp,130);
  const rotate=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1,screenWidth:width,screenHeight:height});
    await sleep(350);
  };
  await navigate("/timeline");
  await js(`(async()=>{
    const {useAppStore}=await import('/src/store.ts');
    window.state=useAppStore.getState;
    window.q=s=>document.querySelector(s);
    window.bounds=s=>{const r=q(s)?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height].map(Math.round):null};
    await state().setTimelineOrientation("horizontal");
    await state().setCountdownMode("rail");
    const {localDateKey}=await import('/src/importantEvents.ts');
    const date=localDateKey();
    window.item=await state().createImportantEvent({title:"回归测试 · 交片",kind:"deadline",priority:"P0",startDate:date,endDate:date,description:"",repeat:"none"});
  })()`);
  await wait("!!q('[data-timeline-viewport]')");
  const touch=(type,x,y)=>send("Input.dispatchTouchEvent",{type,touchPoints:x===undefined?[]:[{x,y,id:1}]});
  async function gesture(selector,dx=0,dy=0,cancel=false) {
    const [left,top,w,h]=await js("bounds("+JSON.stringify(selector)+")");
    const x=Math.round(left+w/2), y=Math.round(top+h/2);
    assert.ok(await js(`q(${JSON.stringify(selector)}).contains(document.elementFromPoint(${x},${y}))`),"unreachable "+selector);
    await touch("touchStart",x,y);
    if(dx||dy)await touch("touchMove",x+dx,y+dy);
    await sleep(80);
    await touch(cancel?"touchCancel":"touchEnd");
    await sleep(200);
  }
  const noRail=async()=>assert.ok(await js("!q('[data-important-rail-compact],[data-important-rail],[data-important-card]') && !playerText()"));
  const assertTray=async()=>{
    const result=await js(`(()=>{
      const r=q('[data-card-template-library]').getBoundingClientRect();
      const n=q('[data-mobile-bottom-nav]').getBoundingClientRect();
      const box=q('.box-grid').parentElement;
      return {within:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
        clear:r.bottom<=n.top+1||r.top>=n.bottom-1,scroll:box.clientHeight,
        fits:['.shelf-header','.shelf-filters','.shelf-actions'].every(s=>q(s).scrollWidth<=q(s).clientWidth+1)};
    })()`);
    assert.ok(result.within&&result.clear&&result.scroll>=90&&result.fits,JSON.stringify(result));
  };
  const metrics=async label=>console.log(label,await js(`JSON.stringify({
    nav:bounds('[data-mobile-bottom-nav]'),rail:bounds('[data-important-rail-compact]'),
    tray:bounds('[data-card-template-library]'),grid:bounds('.box-grid'),view:bounds('[data-timeline-viewport],[data-memory-stage]'),
    scrub:bounds('[data-timeline-navigator=horizontal],[data-showcase-position]'),
    thumb:bounds('[data-timeline-nav-thumb]'),date:bounds('.mw-date')
  })`));
  await sleep(250);
  await metrics("edit");
  if(!before) {
    await js("window.playerText=()=>document.body.innerText.includes('关键倒计时')");
    await noRail();
    await wait("!!q('[data-important-marker=\"'+item.id+'\"]')");
    await click("[data-mobile-tools-toggle]");
    await wait("!!q('.timeline-settings-tabs')");
    await clickText(".timeline-settings-tabs button","外观");
    const mode=async key=>{
      await click('[data-mobile-important-layer="'+key+'"]');
      await wait("q('[data-mobile-important-layer="+key+"]')?.ariaPressed==='true'");
      await noRail();
    };
    await mode("anchored");
    await wait("!!q('[data-anchored-important-layer]')");
    await mode("off");
    assert.equal(await js("!!q('[data-anchored-important-layer],[data-important-layer]')"),false);
    await mode("rail");
    await click('[aria-label="关闭时间线设置"]');
    await sleep(240);
  }
  await click("[data-mobile-open-card-library]");
  await wait("!!q('[data-card-template-library]')");
  await shot("shelf");
  await metrics("shelf");
  if(!before){
    await assertTray();
    await gesture(".shelf-grip",0,-54);
    assert.equal(await js("q('.material-box').dataset.shelfSize"),"88");
    await gesture(".shelf-grip",0,55);
    assert.equal(await js("q('.material-box').dataset.shelfSize"),"54");
    await js("const jump=q('.shelf-jump select');jump.value='卡片';jump.dispatchEvent(new Event('change',{bubbles:true}))");
    await wait("!!q('[data-card-preview]')");
    await clickText(".material-box nav button","常用");
    await rotate(320,568);
    await assertTray();
    await shot("narrow");
  }
  await rotate(844,390);
  await shot("shelf-wide");
  await metrics("wide");
  async function tools(open) {
    if (await js("!!q('[data-dock-toggle]') && q('[data-dock-toggle]').ariaExpanded!=='"+open+"'")) {
      await gesture("[data-dock-toggle]");
      await wait("q('[data-dock-toggle]').ariaExpanded==='"+open+"'");
      await sleep(180);
    }
  }
  const assertDock=async()=>{
    const result=await js(`(()=>{
      const r=q('.material-box').getBoundingClientRect(), v=q('[data-timeline-viewport]').getBoundingClientRect();
      const reachable=s=>{
        const node=q(s), b=node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      };
      const short=!!q('[data-dock-toggle]');
      const rail=q('[data-mobile-timeline-toolbar]').getBoundingClientRect();
      return {dock:r.left>=v.right-1 && r.right<=innerWidth+1 && (short?
          r.right<=rail.left+1 && v.height>=innerHeight-1 && r.height>=innerHeight-10:r.height>v.height),
        pan:v.width>=135&&reachable('[data-timeline-viewport]'),
        usable:reachable('.shelf-grip')&&reachable('[data-mobile-tools-toggle]')&&
          (short?reachable('[data-dock-toggle]'):reachable('[data-jump-date]')&&reachable('[data-timeline-nav-track]')),
        overflow:document.documentElement.scrollWidth>innerWidth+1};
    })()`);
    assert.deepEqual(result,{dock:true,pan:true,usable:true,overflow:false});
    await tools(true);
    for (const s of ["[data-jump-date]","[data-timeline-nav-track]"]) {
      assert.ok(await js(`(()=>{const el=q('${s}'),b=el.getBoundingClientRect();return b.height>=44&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})()`),s);
    }
    await tools(false);
  };
  for(const [w,h] of [[1024,768],[768,600],[767,550],[960,541],[844,390]]) {
    await rotate(w,h);
    await metrics("editor "+w);
    if(w===1024)await shot("tablet");
    if(!before){
      await assertTray();
      await assertDock();
      if(w===1024||w===844){
        const initial=await js("bounds('.material-box')[2]");
        await gesture(".shelf-grip",-50,0);
        await assertDock();
        assert.ok(await js("bounds('.material-box')[2]")>initial);
        await gesture(".shelf-grip",50,0);
        assert.equal(await js("bounds('.material-box')[2]"),initial);
      }
    }
  }
  if(!before){
    await gesture("[data-mobile-enter-showcase]");
    await wait("!!q('[data-showcase-bar]')");
    await metrics("direct-showcase");
    assert.equal(await js("!!q('[data-card-template-library]')"),false,"editor shelf carried into presentation");
    await gesture("[data-exit-showcase]");
    await wait("!!q('[data-mobile-open-card-library]')&&!!q('.material-box')");
    await assertDock();
    await rotate(568,320);
    await shot("short");
    await assertTray();
    await assertDock();
  }
  await rotate(390,844);
  if(!before){
    const n=await js("state().events.length");
    await gesture("[data-aim]");
    await gesture('[data-template-card][aria-label="吃饭"] [data-glyph]');
    await wait("q('.material-box').dataset.moving==='true'");
    await gesture("[data-timeline-viewport]",64,0);
    await gesture("[data-timeline-viewport]",0,0,true);
    assert.equal(await js("state().events.length"),n,"a pan or cancellation must not place material");
    await gesture("[data-timeline-viewport]");
    await wait("state().events.length==="+(n+1));
    await sleep(300);
    assert.equal(await js("state().events.length"),n+1);
    assert.ok(await js("state().importantEvents.some(e=>e.id===item.id&&e.title===item.title)"));
  }
  await navigate("/");
  await wait("!!document.querySelector('[data-home]')");
  if(!before)await wait("document.querySelector('#home-plans')?.innerText.includes('回归测试 · 交片')");
  await click('[data-mobile-bottom-item="/timeline"]');
  await wait("!!document.querySelector('[data-showcase-bar]')");
  await js("window.q=s=>document.querySelector(s);window.bounds=s=>{const r=q(s)?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height].map(Math.round):null}");
  await metrics("showcase");
  await shot("showcase");
  const classic=async()=>{
    await tools(true);
    const [,,w,h]=await js("bounds('[data-timeline-nav-track]')");
    const [,,tw,th]=await js("bounds('[data-timeline-nav-thumb]')");
    assert.ok(w>100&&h>=44&&tw>=24&&th<=10,"thin thumb with a full touch target");
    const position=()=>js("Number(q('[data-timeline-nav-track]').ariaValueNow)");
    const start=await position();
    await gesture("[data-timeline-nav-track]",Math.round(w*(start < 50 ? .3 : -.3)),0);
    assert.ok(Math.abs(await position()-start)>12,"dragging the landscape track should move the timeline");
    assert.ok(await js(`(()=>{
      const nav=q('[data-timeline-navigator=horizontal]').getBoundingClientRect();
      const viewport=q('[data-timeline-viewport]').getBoundingClientRect();
      const thumb=q('[data-timeline-nav-thumb]').getBoundingClientRect();
      return nav.height<=44 && Math.abs(thumb.y+thumb.height/2-nav.y-nav.height/2)<=1
        && (q('[data-dock-toggle]')?viewport.height>=innerHeight-1&&nav.right<=viewport.right+1:nav.top>=viewport.bottom-1)
        &&[...q('[data-showcase]').querySelectorAll('.timeline-nav-arrow')].every(b=>b.clientWidth>=44&&b.clientHeight>=44);
    })()`));
    assert.ok(await js("[...document.querySelectorAll('.timeline-nav-arrow')].filter(b=>b.clientWidth>=44&&b.clientHeight>=44).length>=2"));
    await tools(false);
  };
  const checkScene=async(label)=>{
    await tools(true);
    const result=await js(`(()=>{
      const date=q('.mw-date'), d=date.getBoundingClientRect();
      const input=q('[data-showcase-position] input'), s=input.getBoundingClientRect();
      const v=q('[data-memory-stage]').getBoundingClientRect();
      return {sameRow:Math.abs((d.y+d.height/2)-(s.y+s.height/2))<=2,
        clear:q('[data-dock-toggle]')?v.height>=innerHeight-1&&s.right<=v.right+1:v.bottom<=s.top+1||s.bottom<=v.top+1,
        usable:s.width>80&&s.height>=44&&document.elementFromPoint(s.x+s.width/2,s.y+s.height/2)===input
          &&date.contains(document.elementFromPoint(d.x+d.width/2,d.y+d.height/2))};
    })()`);
    assert.deepEqual(result,{sameRow:true,clear:true,usable:true},label);
  };
  await rotate(844,390);
  await metrics("showcase-wide");
  await shot("showcase-wide");
  if(!before) {
    await classic();
    await rotate(1024,768);
    await classic();
    await rotate(844,390);
  }
  for(const mode of ["bottom","single","wall","free"]){
    await js(`(()=>{const s=q('[data-memory-layout-select]');s.value='${mode}';s.dispatchEvent(new Event("change",{bubbles:true}))})()`);
    await wait(mode==="free"?"!!q('.ar-showcase')":"!!q('[data-memory-layout="+mode+"]')");
    await sleep(280);
    await metrics(mode);
    if(!before&&mode!=="free"){
      await checkScene(mode);
      if(mode==="bottom"){
        const position=()=>js("+q('[data-showcase-position] input').value");
        const x=await position();
        await gesture("[data-showcase-position] input",x<5000?120:-120,0);
        assert.ok(Math.abs(await position()-x)>1000,"memory timeline seeks by touch");
        await gesture(".mw-date");
        await wait("!!q('[role=dialog] input[type=date]')");
        await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});
        await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape"});
        await wait("!q('[role=dialog]')");
      }
    }
    await tools(false);
    if(mode==="bottom"||mode==="free")await shot(mode);
    if(mode==="wall"){
      await rotate(568,320);
      await metrics("wall-short");
      if(!before)await checkScene("short phone");
      await tools(false);
      await shot("wall-short");
      await rotate(1024,768);
      await metrics("wall-tablet");
      if(!before)await checkScene("tablet");
      await shot("wall-tablet");
      await rotate(844,390);
    }
  }
  assert.deepEqual(errors.filter(Boolean),[]);
  console.log("PASS timeline navigation, date markers, retained Home schedule, toolbox resizing and intentional placement");
}
browser(390,844,true,"surface-"+(before?"before":"after"),run).catch(e=>{console.error(e);process.exitCode=1});
