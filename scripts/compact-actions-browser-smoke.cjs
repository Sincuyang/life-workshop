const { browser, sleep, until } = require("./explore-persistence-browser-smoke.cjs");
const assert = require("node:assert/strict");
const baseline = process.env.LW_REFERENCE === "1";
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT)&&+process.env.LW_TEST_PORT!==5173);
async function run({navigate,js,click,fill,send,shot}) {
  const wait=exp=>until(()=>js(exp),exp,120);
  const init=async path=>{
    await navigate(path);
    await js("window.q=s=>document.querySelector(s);window.rect=s=>{const r=q(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)};true");
  };
  const turn=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1,screenWidth:width,screenHeight:height});
    await sleep(350);
  };
  const tap=async selector=>{
    const el="q("+JSON.stringify(selector)+")";
    await wait("!!"+el);
    await js(el+".scrollIntoView({block:'nearest',inline:'nearest'})");
    await sleep(200);
    const point=await js(`(()=>{
      const el=${el},r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return {x,y,hit:el.contains(document.elementFromPoint(x,y)),width:r.width,height:r.height};
    })()`);
    assert.ok(point.hit && point.width>=43.5 && point.height>=43.5,selector+" "+JSON.stringify(point));
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y}]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await sleep(220);
  };
  const back=async()=>{
    await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))");
    await sleep(260);
  };
  const measure=async(name,s)=>{
    const m=await js(`(()=>{
      const node=q('${s}'),buttons=[...node.querySelectorAll("button,select,a")].filter(b=>b.offsetWidth&&b.offsetHeight);
      return {rect:rect('${s}'),count:buttons.length,overflow:node.scrollWidth>node.clientWidth+1,
        min:Math.min(...buttons.map(b=>Math.min(b.offsetWidth,b.offsetHeight)))};
    })()`);
    console.log(name,m);
    if (!baseline) {
      assert.equal(m.overflow,false);
      const inlineFullscreen = name==="showcase 1024";
      assert.equal(m.count,name==="shelf"?3:inlineFullscreen?6:5);
      if (inlineFullscreen) assert.ok(await js("q('[data-showcase-bar] [data-timeline-fullscreen]').offsetWidth>=44"));
      assert.ok(m.min>=44,"touch targets "+name);
      if (m.rect[2]>m.rect[3]) assert.ok(m.rect[3]<=56,"one row "+name);
    }
    return m;
  };
  await init("/timeline");
  await js("import('/src/store.ts').then(({useAppStore})=>useAppStore.getState().setTimelineOrientation('horizontal'))");
  await wait("!!q('[data-mobile-timeline-toolbar]')");
  await sleep(300);
  await measure("edit","[data-mobile-timeline-toolbar]");
  await click("[data-mobile-open-card-library]");
  await wait("!!q('.shelf-header')");
  await measure("shelf",".shelf-header");
  await shot("shelf");
  if (!baseline) {
    await tap("[data-timeline-more=shelf]");
    assert.ok(await js("q('[data-manage-materials]').href.includes('/materials?tab=')"));
    await shot("shelf-tools");
    await tap("[data-travel-board]");
    await wait("!!q('[data-travel-map]')");
    await back();
    assert.ok(await js("!q('[data-travel-map]') && !!q('[data-timeline-options=shelf]')"),"Back closes only the inner dialog");
    for(const mode of ["stick","batch"]) {
      if (mode==="batch") await tap("[data-timeline-more=shelf]");
      await tap("[data-"+mode+"-mode]");
      assert.ok(await js("!q('[data-timeline-options]') && !!q('[data-exit-shelf-mode]')"));
      if(mode==="batch") assert.ok(await js("!!q('[data-shelf-size=\"88\"]')"));
      await tap("[data-exit-shelf-mode]");
      assert.ok(await js("!q('[data-exit-shelf-mode]') && !!q('[data-shelf-size=\"54\"]')"));
    }
  }
  await click("[data-close-card-library]");
  await click("[data-mobile-enter-showcase]");
  await wait("!!q('[data-showcase-bar]')");
  for(const [w,h] of [[390,844],[320,568],[844,390],[1024,768]]){
    await turn(w,h);
    await measure("showcase "+w,"[data-showcase-bar]");
    if(w===390||w===844)await shot("showcase-"+w);
    if(!baseline) {
      await tap("[data-timeline-more=showcase]");
      await wait("!!q('[data-showcase-scheme]')");
      if(w===390)await shot("options");
      assert.ok(await js("q('[data-timeline-options]').scrollWidth <= q('[data-timeline-options]').clientWidth+1"));
      assert.ok(await js("q('[data-showcase-scheme]').offsetHeight>=44"));
      if(w===390){
        const next=await js(`(()=>{
          const s=q('[data-showcase-scheme]'),id=s.value==="preset_rainbow"?"preset_ocean":"preset_rainbow";
          s.value=id; s.dispatchEvent(new Event("change",{bubbles:true})); return id;
        })()`);
        await wait("q('[data-showcase]').dataset.presentationId==="+JSON.stringify(next));
        await back();
        await wait("!q('[data-timeline-options]')");
        await tap("[data-timeline-more=showcase]");
        assert.equal(await js("q('[data-showcase-scheme]').value"),next);
      }
      await tap("[data-timeline-options] > button:last-child");
      await wait("!q('[data-timeline-options]')");
    }
  }
  await turn(390,844);
  await init("/journal");
  await wait("!!q('[data-day][aria-current=date]')");
  await click("[data-day][aria-current=date]");
  await wait("!!q('[data-journal-editor]')");
  await shot("journal");
  if(!baseline){
    assert.ok(await js("!!q('[data-journal-camera]') && !!q('[data-journal-library]') && !!q('[data-journal-photos]')"));
    assert.ok(await js("!q('[data-journal-symbol],[data-mood-option],[data-new-life]')"));
    await tap("[data-journal-extra=quick]");
    assert.ok(await js("document.querySelectorAll('[data-journal-symbol]').length>=20"));
    await tap("[data-journal-extra=special]");
    assert.ok(await js("!q('[data-journal-symbol]') && !!q('[data-new-life]') && !!q('[data-new-place]') && !!q('[data-new-memory]')"));
    await tap("[data-journal-extra=mood]");
    await tap("[data-mood-option]");
    await fill('[aria-label="标题"]',"测试草稿");
    await wait("!q('[data-journal-extra=quick],[data-journal-extra=special]')");
    await turn(844,390);
    await tap("[data-journal-extra=mood]");
    assert.equal(await js("q('[aria-label=标题]').value"),"测试草稿");
    assert.ok(await js("q('[data-journal-extra=mood]').ariaLabel.includes('心情')"));
    console.log("PASS compact timeline, More, nested Back, material modes, scheme switching and journal draft");
  }
}
browser(390,844,true,baseline?"actions-before":"actions-after",run).catch(e=>{console.error(e);process.exitCode=1;});
