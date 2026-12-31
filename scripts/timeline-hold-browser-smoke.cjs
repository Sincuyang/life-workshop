// Isolated Vite and disposable Chrome profile only.
const assert = require("node:assert/strict");
const {browser,until,sleep}=require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^\d+$/.test(process.env.LW_TEST_PORT) && process.env.LW_TEST_PORT!=="5173");
async function seed(){
  const loaded=path=>import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===path).name);
  const {useAppStore}=await loaded("/src/store.ts"), {db}=await loaded("/src/db.ts");
  const state=useAppStore.getState;
  const canvas=document.createElement("canvas");
  canvas.width=10;canvas.height=10;
  const photo=new File([await new Promise(done=>canvas.toBlob(done))],"hold.png",{type:"image/png"});
  const create=(date,title,extra)=>state().createEvent({
    title,date,description:"长按测试",category:"生活",tags:[],files:[],occurrenceStatus:"occurred",...extra
  });
  const a=await create("2022-01-23","测试一",{files:[photo]});
  const b=await create("2022-01-23","测试二",{existingAssetIds:[a.coverAssetId]});
  const c=await create("2020-07-18","独立卡片",{});
  const {AXIS,dateToAxisX}=await import("/src/features/timeline/coords.ts");
  window.fixture={state,db,async place(id){
    const evt=state().events.find(e=>e.id===id);
    const vp=document.querySelector("[data-timeline-viewport]");
    const zoom=110,center=dateToAxisX(evt.date);
    const camera={zoom,panX:vp.clientWidth/2-center*zoom,panY:vp.clientHeight/2-AXIS.y*zoom};
    useAppStore.setState({camera,selectedEventId:null,events:state().events.map(e=>e.date===evt.date?
      {...e,x:center-e.width*.18/zoom,y:AXIS.y-140/zoom}:e)});
  },async intact(){
    const img=new Image();
    img.src=state().assetUrls[a.coverAssetId];await img.decode();
    return img.naturalWidth===10 && (await db.events.get(b.id)).coverAssetId===a.coverAssetId &&
      (await db.blobs.get(a.coverAssetId)).blob.size===photo.size && !(await db.events.get(a.id));
  }};
  return [a.id,b.id,c.id];
}
async function run({js,navigate,send,click}){
  const wait=(q,n)=>until(()=>js(q),n,115);
  const node=s=>"document.querySelector("+JSON.stringify(s)+")";
  const touch=(type,points=[])=>send("Input.dispatchTouchEvent",{type,touchPoints:points});
  const vertical=id=>'[data-vertical-event="'+id+'"]';
  const horizontal=id=>'[data-event-card="'+id+'"]';
  const quick="[data-quick-delete]";
  async function point(selector,scroll=false){
    await wait("!!"+node(selector),selector);
    if(scroll)await js(node(selector)+".scrollIntoView({block:'center'})");
    await sleep(320);
    const result=await js(`(()=>{const card=${node(selector)},r=card.getBoundingClientRect();
      const x=r.left+r.width*.43,y=r.top+r.height*.48;
      return {x,y,hit:card.contains(document.elementFromPoint(x,y))}})()`);
    assert.ok(result.hit,selector+" not hittable "+JSON.stringify(result));
    return {x:result.x,y:result.y,id:1};
  }
  async function hold(selector,id,scroll=false){
    const p=await point(selector,scroll);
    await touch("touchStart",[p]);
    await sleep(130);
    assert.ok(await js("!!document.querySelector('[data-lw-press=active]')"),"press feedback");
    await sleep(430);
    await touch("touchEnd");
    await wait(node(quick)+"?.dataset.quickDelete==="+JSON.stringify(id),"long press "+selector);
    assert.ok(await js("!!fixture.state().events.find(e=>e.id==="+JSON.stringify(id)+")"));
  }
  async function dismiss(){
    await click(quick+" button:not([data-confirm-quick-delete])");
    await wait("!"+node(quick),"dismiss");
    await sleep(190);
  }
  await navigate("/timeline");
  await wait("!!document.querySelector('[data-vertical-timeline]')","phone orientation");
  const [a,b,c]=await js("("+seed.toString()+")()");
  await sleep(720);
  const p=await point(vertical(a),true);
  await touch("touchStart",[p]);
  await touch("touchMove",[{...p,y:p.y-55}]);
  await sleep(530);
  await touch("touchEnd");
  assert.ok(await js("!"+node(quick)),"vertical scroll never deletes");
  await hold(vertical(a),a,true);
  await dismiss();
  await js("fixture.state().setTimelineOrientation('horizontal')");
  await wait("!!document.querySelector('[data-timeline-viewport]')","horizontal");
  await sleep(620);
  await js("fixture.place("+JSON.stringify(c)+")");
  const h=await point(horizontal(c));
  await touch("touchStart",[h]);
  await touch("touchStart",[h,{...h,id:2,x:h.x+45}]);
  await sleep(540);
  await touch("touchEnd");
  assert.ok(await js("!"+node(quick)),"second pointer cancels hold");
  await hold(horizontal(c),c);
  await dismiss();
  await js("fixture.place("+JSON.stringify(a)+")");
  const pile='[data-activity-bubble][data-stack-count="2"]';
  const pt=await point(pile);
  await touch("touchStart",[pt]);await sleep(560);await touch("touchEnd");
  const member='[data-activity-member="'+a+'"]';
  await wait("!!"+node(member),"choose a member of the stack");
  assert.ok(await js("!"+node(quick)),"stack cannot be deleted as one record");
  await hold(member,a);
  await click("[data-confirm-quick-delete]");
  await wait("!"+node(quick)+" && !"+node(member),"delete confirmed");
  assert.ok(await js("fixture.intact()"),"kept independent photo and other reference");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await js("fixture.state().setTimelineOrientation('vertical')");
  const v=await point(vertical(b),true);
  await touch("touchStart",[v]);await sleep(130);
  assert.equal(await js("getComputedStyle("+node(vertical(b))+").animationName"),"none");
  await touch("touchCancel");await sleep(550);
  assert.ok(await js("!"+node(quick)));
  await navigate("/timeline?mode=showcase");
  await wait("!!document.querySelector('[data-showcase-bar]')","showcase");
  await wait("!!"+node(vertical(b)),"read only card");
  const ro=await point(vertical(b),true);
  await touch("touchStart",[ro]);await sleep(560);await touch("touchEnd");
  assert.ok(await js("!"+node(quick)),"showcase stays read only");
  console.log("PASS horizontal, vertical, scroll, cancel, pinch, reduced motion, member choice, confirmed deletion, retained photo, read-only showcase");
}
browser(390,844,true,"timeline-hold",run).catch(e=>{console.error(e);process.exitCode=1;});
