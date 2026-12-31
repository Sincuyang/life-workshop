// Run serially through AgentBrowserTests/Run.ps1 with an isolated LW_TEST_PORT.
const assert=require("node:assert/strict");
const {browser,until,sleep}=require("./explore-persistence-browser-smoke.cjs");

async function verify({navigate,js,send,click,clickText}) {
  const wait=(exp,label)=>until(()=>js(exp),label,110);
  const visible=selector=>wait("!!document.querySelector("+JSON.stringify(selector)+")",selector);
  const touch=(type,p)=>send("Input.dispatchTouchEvent",{type,touchPoints:p?[{x:p.x,y:p.y,id:1,force:1}]:[]});
  const end=cancel=>touch(cancel?"touchCancel":"touchEnd");
  async function begin(source) {
    await visible(source);
    const q="document.querySelector("+JSON.stringify(source)+")";
    await js(q+".scrollIntoView({block:'center',inline:'nearest'})");
    await sleep(110);
    const p=await js(`(()=>{
      const node=${q},r=node.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
      return {x,y,hit:node.contains(document.elementFromPoint(x,y))};
    })()`);
    assert.ok(p.hit,"unreachable handle "+source+" "+JSON.stringify(p));
    await touch("touchStart",p);
    await wait("!!document.querySelector('[data-lw-press=active]')","press feedback "+source);
    await touch("touchMove",{x:p.x,y:p.y-45});
  }
  await navigate("/timeline");
  await visible("[data-mobile-open-card-library],[data-vertical-open-card-library]");
  await js(`(async()=>{
    const {useAppStore}=await import("/src/store.ts");
    window.state=useAppStore.getState;
    await state().setTimelineOrientation("horizontal");
    await state().createEvent({title:"实触落点",date:"2023-02-03",category:"生活",description:"",
      tags:[],files:[],occurrenceStatus:"occurred"});
  })()`);
  const preview="[data-template-drag-preview]",tray="[data-card-template-library]";
  const clean=()=>wait(`!document.querySelector('[data-template-drag-preview],[data-template-drop-indicator],[data-moving=true],[data-lw-press=active]')`,"clear timeline drag");
  const ids=()=>js("state().events.map(e=>e.id).sort()");
  async function transfer(vertical,card,cancel=false) {
    if(!await js("!!document.querySelector('[data-card-template-library]')")){
      const open=vertical?"[data-vertical-open-card-library]":"[data-mobile-open-card-library]";
      await visible(open);await click(open);
    }
    await visible(tray);
    await clickText(".material-box nav button",card?"卡片":"常用");
    const before=await ids();
    const source=card?'[data-template-card="text"] [data-card-preview]':'[data-template-card][aria-label="吃饭"] [data-glyph]';
    await begin(source);
    await visible(preview);
    const target=await js(`(()=>{
      const selector=${vertical ? "'[data-vertical-day=\"2023-02-03\"]'":"'[data-timeline-viewport]'"};
      const node=document.querySelector(selector);
      if(!node)throw Error("missing target "+selector);
      if(node.dataset.verticalDay)node.scrollIntoView({block:"center"});
      const r=node.getBoundingClientRect();
      for(const fy of [.26,.4,.62,.78,.1])for(const fx of [.3,.42,.65]){
        const x=Math.round(r.left+r.width*fx),y=Math.round(r.top+r.height*fy);
        if(node.contains(document.elementFromPoint(x,y)))return {x,y};
      }
    })()`);
    assert.ok(target,"no exposed drop target");
    await touch("touchMove",target);
    await sleep(130);
    const indicator=vertical?"[data-template-drag-preview] > span":"[data-template-drop-indicator]";
    await visible(indicator);
    const date=await js("document.querySelector("+JSON.stringify(indicator)+").textContent.trim()");
    assert.match(date,/^\d{4}-\d\d-\d\d$/);
    if(vertical)assert.equal(date,"2023-02-03");
    await end(cancel);
    await clean();await sleep(250);
    if(cancel){assert.deepEqual(await ids(),before);return;}
    await wait("state().events.length==="+(before.length+1),"exactly one added event");
    const created=await js("state().events.filter(e=>!"+JSON.stringify(before)+".includes(e.id))");
    assert.equal(created.length,1);
    assert.equal(created[0].date,date);
    assert.equal(created[0].title,card?"新记录":"吃饭");
    if(!card)assert.equal(created[0].eventType,"activity");
    console.log("PASS touch",vertical?"vertical":"horizontal",created[0].title,date);
  }
  for(const vertical of [false,true]){
    if(vertical){
      if(await js("!!document.querySelector('[data-close-card-library]')"))await click("[data-close-card-library]");
      await js("state().setTimelineOrientation('vertical')");
      await visible('[data-vertical-day="2023-02-03"]');
    }
    await transfer(vertical,false,true);
    await transfer(vertical,false);
    await transfer(vertical,true);
    // Repeat on a phone and tablet. The dock must not move a date as the
    // drag begins, including after rotating with the library already open.
    for(const [width,height] of [[844,390],[1024,768]]){
      await send("Emulation.setDeviceMetricsOverride",{width,height,screenWidth:width,screenHeight:height,mobile:true,deviceScaleFactor:1});
      await sleep(350);
      await transfer(vertical,false,true);
      await transfer(vertical,false);
      assert.ok(await js(`(()=>{
        const shelf=document.querySelector('[data-card-template-library]').getBoundingClientRect();
        const stage=document.querySelector('[data-vertical-timeline],[data-timeline-viewport]').getBoundingClientRect();
        return stage.right<=shelf.left+1&&stage.width>200;
      })()`),"side-by-side editing at "+width);
    }
    await send("Emulation.setDeviceMetricsOverride",{width:430,height:920,screenWidth:430,screenHeight:920,mobile:true,deviceScaleFactor:1});
    await sleep(350);
  }

  await navigate("/studio");
  await visible(".studio.lobby .boards button");
  await clickText(".studio.lobby .boards button strong","自由画布");
  await visible("[data-scene]");
  await clickText(".studio.editor footer button","素材箱");
  const handle='.studio-box [data-source][aria-label="吃饭"] b';
  await visible(handle);
  await sleep(320);
  const leaves=()=>js("Array.from(document.querySelectorAll('[data-leaf]'),n=>n.dataset.leaf).sort()");
  const before=await leaves();
  for(const cancel of [true,false]){
    await begin(handle);
    const p=await js(`(()=>{const r=document.querySelector('[data-scene]').getBoundingClientRect();
      return {x:Math.round(r.left+r.width*.2), y:Math.round(r.top+r.height*.32)};})()`);
    await touch("touchMove",p);
    await visible("[data-studio-material-preview]:not([hidden])");
    await visible(".studio.editor aside.faded");
    await end(cancel);
    await wait("!document.querySelector('[data-studio-material-preview]:not([hidden]),.studio.editor aside.faded,[data-lw-press=active]')","clear Studio drag");
    await sleep(220);
    if(cancel){assert.deepEqual(await leaves(),before);continue;}
    const result=await js(`Array.from(document.querySelectorAll('[data-leaf]')).filter(el=>!${JSON.stringify(before)}.includes(el.dataset.leaf)).map(el=>{
      const r=el.getBoundingClientRect();return {label:el.getAttribute("aria-label"),x:r.left+r.width/2,y:r.top+r.height/2}
    })`);
    assert.equal(result.length,1);
    assert.equal(result[0].label,"吃饭");
    assert.ok(Math.hypot(result[0].x-p.x,result[0].y-p.y)<3,JSON.stringify({p,result}));
  }
  console.log("PASS Studio material touch, cancellation, placement at exact screen point");
}
browser(430,920,true,"material-drag",verify).catch(error=>{console.error(error);process.exitCode=1;});
