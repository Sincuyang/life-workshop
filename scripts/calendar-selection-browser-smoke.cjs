// Isolated Vite only, via AgentBrowserTests/Run.ps1 with a fresh Chrome profile.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && Number(process.env.LW_TEST_PORT) !== 5173);

async function fixture() {
  const load = path => import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===path)?.name || path);
  const {db} = await load("/src/db.ts"), {useAppStore} = await load("/src/store.ts");
  const state = useAppStore.getState;
  const month = Array.from({length:10},(_,i)=>2010+i+"-03").find(m=>!state().events.some(e=>e.date.startsWith(m.slice(0,4))));
  if (!month) throw Error("No empty fixture month");
  async function image(color) {
    const canvas=document.createElement("canvas"); canvas.width=56; canvas.height=42;
    const ctx=canvas.getContext("2d"); ctx.fillStyle=color; ctx.fillRect(0,0,56,42);
    return new File([await new Promise(resolve=>canvas.toBlob(resolve))],color.slice(1)+".png",{type:"image/png"});
  }
  const create=(title,day,extra={})=>state().createEvent({title,date:month+"-"+day,category:"生活",
    description:"日历多选",tags:[],files:[],occurrenceStatus:"occurred",...extra});
  const photo=await create("同行的照片","11",{files:[await image("#295794")]});
  const keep=await create("取消勾选后保留","11",{existingAssetIds:[photo.coverAssetId]});
  const solo=await create("独立照片","12",{files:[await image("#508453")]});
  const hidden=await create("隐藏的记录","11",{archivePolicy:"hidden"});
  const hiddenOnly=await create("只有隐藏记录","13",{archivePolicy:"hidden"});
  const other=await create("跨月选择","17",{date:month.slice(0,4)+"-04-17"});
  const ids=[photo,keep,solo,hidden,hiddenOnly].map(e=>e.id);
  const files=[photo.coverAssetId,solo.coverAssetId];
  if(!files[0]||!files[1]||files[0]===files[1]) throw Error("Missing distinct covers");
  const bytes=async id=>Array.from(new Uint8Array(await (await db.blobs.get(id)).blob.arrayBuffer()));
  const originals=await Promise.all(files.map(bytes));
  const prompts=[],errors=[];
  window.calQA={db,ids,files,prompts,errors,approve:false,create,state,
    remaining:async()=> (await db.events.bulkGet(ids)).map(Boolean),
    preserved:async()=>{
      for(const [i,id] of files.entries()){
        const url=state().assetUrls[id];
        if(!url || !await db.assets.get(id) || JSON.stringify(await bytes(id))!==JSON.stringify(originals[i])) return false;
        const img=new Image(); img.src=url; await img.decode();
        if(img.naturalWidth!==56) return false;
      }
      const refs=await db.assetRefs.where("assetId").anyOf(files).toArray();
      return refs.length===1 && refs[0].eventId===keep.id && refs[0].assetId===files[0] &&
        (await db.events.get(keep.id)).coverAssetId===files[0];
    }};
  window.confirm=text=>{prompts.push(text); const answer=calQA.approve;calQA.approve=false;return answer;};
  window.alert=text=>errors.push(text);
  return {month,ids,other};
}

async function run({navigate,send,js,click,shot}) {
  await navigate("/journal");
  const el=s=>"document.querySelector("+JSON.stringify(s)+")";
  const wait=(expr,name)=>until(()=>js(expr),name,100);
  const shown=(s,value=true)=>wait("!!"+el(s)+"==="+value,s+" visible "+value);
  const multi="[data-calendar-multi]",review="[data-calendar-review]",panel="[data-calendar-selection]";
  const apply="[data-calendar-apply]",close="[data-calendar-close]",cancel="[data-calendar-cancel]";
  const back=async()=>{
    assert.equal(await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))"),false);
    await sleep(210);
    assert.equal(await js("location.pathname"),"/journal","back stays on journal");
  };
  await shown(multi);
  const {month,ids,other}=await js("("+fixture.toString()+")()");
  const day=d=>'[data-day="'+month+'-'+d+'"]';
  const all='[data-calendar-month-select="'+month+'"]';
  const item=id=>'[data-calendar-item="'+id+'"]';
  const checked=()=>js(`Array.from(document.querySelectorAll('${panel} [data-calendar-item]:checked'),n=>n.dataset.calendarItem).sort()`);
  const resize=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:2,mobile:true});
    await sleep(270);
    assert.ok(await js("document.documentElement.scrollWidth<=innerWidth+1"),"page fits "+width);
  };
  async function point(s) {
    await shown(s);
    await js(el(s)+".scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})");
    await sleep(100);
    return js(`(()=>{const node=${el(s)},r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(!node.contains(document.elementFromPoint(x,y))) throw Error("Obscured "+node.outerHTML.slice(0,150));
      return {x,y,id:1}})()`);
  }
  const touch=(type,p)=>send("Input.dispatchTouchEvent",{type,touchPoints:p?[p]:[]});
  async function tap(s) {
    await touch("touchStart",await point(s));await touch("touchEnd");await sleep(100);
  }
  async function peek() {
    await touch("touchStart",await point(day("11")));
    try {
      await shown("[data-day-peek]");
      assert.ok(await js("!!"+el('[data-peek-event="'+ids[0]+'"]')));
      assert.ok(!await js(el("[data-day-peek]")+".textContent.includes('隐藏的记录')"));
    } finally { await touch("touchEnd"); }
    await shown("[data-day-peek]",false);
    await sleep(120);
    assert.ok(!await js("!!"+el("[data-journal-editor]")));
  }
  async function openReview(expected) {
    await tap(review);await shown(panel);await sleep(210);
    assert.deepEqual(await checked(),[...expected].sort());
    for(const id of ids.slice(3)) assert.ok(!await js("!!"+el(item(id))),"hidden record absent");
  }
  async function jump(monthNumber){
    await click("[data-calendar-jump-open]");await shown("[data-calendar-jump-go]");
    await js(`for(const [field,n] of [['year',${Number(month.slice(0,4))}],['month',${monthNumber}]]){
    const select=document.querySelector('[data-calendar-jump-'+field+']');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,String(n));
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }`);
    await click("[data-calendar-jump-go]");await sleep(320);
  }
  await jump(3); await shown(day("11"));
  await peek();
  await tap(multi);
  await peek();
  assert.ok(await js(el(review)+".disabled"),"preview cannot select a date");
  for (const d of ["13","14"]) assert.ok(await js(el(day(d))+".disabled"),"empty day disabled "+d);
  await tap(all);
  await shot("days");
  await openReview(ids.slice(0,3));
  await click(close);await shown(panel,false);await sleep(210);
  await tap(all);
  assert.ok(await js("!"+el(review)+"||"+el(review)+".disabled"),"month off");
  await tap(day("11"));await openReview(ids.slice(0,2));
  await click(close);await shown(panel,false);await sleep(210);
  await tap(cancel);await shown(multi);
  assert.deepEqual(await js("calQA.remaining()"),ids.map(()=>true));
  assert.deepEqual(await js("calQA.prompts"),[]);
  await tap(multi);await tap(day("12"));await openReview([ids[2]]);
  await click(close);await shown(panel,false);await sleep(210);
  await tap(day("11"));await openReview(ids.slice(0,3));
  await click(item(ids[1]));await sleep(110);
  assert.deepEqual(await checked(),[ids[0],ids[2]].sort());
  await shot("review");
  await click(close);await shown(panel,false);await sleep(210);
  await resize(844,390);
  await openReview([ids[0],ids[2]]);
  await back();
  await shown(panel,false);
  await shown(cancel);
  await openReview([ids[0],ids[2]]);
  await shot("landscape");
  await point(close);await tap(apply);
  await wait("calQA.prompts.length===1","final confirmation");
  assert.deepEqual(await js("calQA.remaining()"),ids.map(()=>true),"confirm cancelled");
  if(!await js("!!"+el(panel))) await openReview([ids[0],ids[2]]);
  assert.deepEqual(await checked(),[ids[0],ids[2]].sort());
  await js("calQA.approve=true");await tap(apply);
  await wait("calQA.prompts.length===2","confirmation accepted");
  await shown(panel,false);await shown(multi);
  assert.deepEqual(await js("calQA.remaining()"),[false,true,false,true,true]);
  assert.ok(await js("calQA.preserved()"),"shared and unlinked originals retained");
  await resize(390,844);
  await tap(multi);await tap(all);await openReview([ids[1]]);
  await click(close);await shown(panel,false);
  await resize(768,1024);
  await jump(4);
  await tap('[data-day="'+other.date+'"]');
  await openReview([ids[1],other.id]);
  await click(close);await shown(panel,false);
  await js("calQA.create('晚到的记录','11').then(row=>{calQA.late=row.id})");
  await openReview([ids[1],other.id]);
  assert.ok(!await js(el(item(await js("calQA.late")))+".checked"),"late arrival stays unchecked");
  await js("calQA.db.events.update(calQA.ids[1],{title:'外部改名'})");
  await tap(apply);
  await shown(panel+" [role=alert]");
  assert.equal(await js("calQA.prompts.length"),2,"stale selection cannot request deletion");
  assert.deepEqual(await js("calQA.remaining()"),[false,true,false,true,true]);
  assert.ok(await js("calQA.db.events.get("+JSON.stringify(other.id)+").then(Boolean)"));
  await click(close);await shown(panel,false);
  await shown(cancel);
  await back();
  await shown(multi);
  assert.equal(await js("location.pathname"),"/journal","back only leaves selection mode");
  await resize(320,640);await point(multi);
  assert.deepEqual(await js("calQA.errors"),[]);
  console.log("CALENDAR_SELECTION_PASS: day, month, hidden rows, partial, cancel, reopen, deletion, originals, preview, rotation, cross-month, late arrival, stale read, back");
}
browser(390,844,true,"calendar-selection",run).catch(e=>{console.error(e);process.exitCode=1;});
