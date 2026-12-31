// Run serially with AgentBrowserTests/Run.ps1 and an isolated Vite port.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^\d+$/.test(process.env.LW_TEST_PORT) && Number(process.env.LW_TEST_PORT) !== 5173);

async function seed() {
  const loaded = path => import(performance.getEntriesByType("resource").find(r => new URL(r.name).pathname === path).name);
  const {useAppStore} = await loaded("/src/store.ts"), {db} = await loaded("/src/db.ts");
  const state = useAppStore.getState;
  const date = offset => {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    return [day.getFullYear(), String(day.getMonth()+1).padStart(2,"0"), String(day.getDate()).padStart(2,"0")].join("-");
  };
  const canvas = document.createElement("canvas");
  canvas.width=6; canvas.height=3;
  canvas.getContext("2d").fillRect(0,0,6,3);
  const photo = new File([await new Promise(done=>canvas.toBlob(done))], "swipe.png", {type:"image/png"});
  const reminder = await state().createImportantEvent({title:"共享编号考试",kind:"exam",priority:"P0",startDate:date(1),description:""});
  const create = (title, offset, fields) => state().createEvent({
    title,date:date(offset),description:"",files:[],tags:[],category:"生活",occurrenceStatus:"pending",...fields,
  });
  // A currently active range sorts ahead of future sample plans. Separate
  // stores can have the same ID, so swiping one must not delete the other.
  const trip = await create("影像假期",-365,{requestId:reminder.id,eventType:"holiday",specialConfig:{endDate:date(2)},files:[photo]});
  const assetId = trip.coverAssetId;
  if (!assetId) throw Error("Fixture has no cover");
  const keeper = await create("保留相片的安排",2,{existingAssetIds:[assetId]});
  const pending = await create("过期待确认",-2);
  for (let i=0;i<14;i++) await create("滑动样例 "+i,i+4);
  const original = await photo.arrayBuffer();
  const log = [], alerts = [];
  window.qa = {state,db,log,alerts,accept:"",async intact() {
    const bytes = new Uint8Array(await (await db.blobs.get(assetId)).blob.arrayBuffer());
    const image = new Image();
    image.src=state().assetUrls[assetId];
    await image.decode();
    const refs = await db.assetRefs.where("assetId").equals(assetId).toArray();
    return bytes.length===original.byteLength && bytes.every((v,i)=>v===new Uint8Array(original)[i]) &&
      image.naturalWidth===6 && !!(await db.assets.get(assetId)) &&
      (await db.events.get(keeper.id))?.coverAssetId===assetId && refs.length===1 && refs[0].eventId===keeper.id;
  }};
  window.alert = text => alerts.push(text);
  window.confirm = text => {
    log.push(text);
    const yes = !!qa.accept && text.includes(qa.accept);
    qa.accept="";
    return yes;
  };
  return {id:trip.id,pending:pending.id};
}

async function run({navigate,send,js,click}) {
  const wait = (expression,name) => until(()=>js(expression),name,100);
  const node = selector => "document.querySelector("+JSON.stringify(selector)+")";
  const touch = (type,p) => send("Input.dispatchTouchEvent",{type,touchPoints:p?[{id:1,...p}]:[]});
  async function point(selector, rx=.5) {
    await wait("!!"+node(selector),selector);
    await js(node(selector)+".scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})");
    await sleep(70);
    return js(`(()=>{const el=${node(selector)},r=el.getBoundingClientRect(),x=r.left+r.width*${rx},y=r.top+r.height/2;
      if(!el.contains(document.elementFromPoint(x,y)))throw Error("Obscured "+el.outerHTML.slice(0,160));
      return {x,y}})()`);
  }
  async function tap(selector) {
    await touch("touchStart",await point(selector));
    await touch("touchEnd");
    await sleep(110);
  }
  async function drag({x,y},dx,dy) {
    await touch("touchStart",{x,y});
    for(let i=1;i<=7;i++) {
      await touch("touchMove",{x:x+dx*i/7,y:y+dy*i/7});
      await sleep(16);
    }
    await touch("touchEnd");
    await sleep(250);
  }
  async function reveal(row) {
    const before = await js("qa.log.length");
    await drag(await point(row,.62),-132,3);
    assert.equal(await js(node(row)+"?.dataset.open"),"true",row+" was not opened");
    assert.equal(await js("qa.log.length"),before,"swipe must not request deletion");
    assert.equal(await js("!!document.querySelector('[data-event-entry]')"),false);
  }
  async function remove(row,title) {
    await reveal(row);
    await js("qa.accept="+JSON.stringify(title));
    await tap(row+" [data-agenda-delete]");
    await wait("!"+node(row),"row removed "+title);
    assert.ok((await js("qa.log.at(-1)")).includes(title));
  }
  await navigate("/");
  await wait("!!document.querySelector('[data-agenda-open]')","home");
  const {id,pending} = await js("("+seed.toString()+")()");
  const home = '#home-plans [data-agenda-swipe="event:'+id+'"]';
  const dialog = "[data-agenda-dialog]";
  const alarm = dialog+' [data-agenda-swipe="important:'+id+'"]';
  const review = dialog+' [data-review-row="'+pending+'"] [data-agenda-swipe]';
  await reveal(home);
  await tap(home+" [data-agenda-delete]");
  assert.equal(await js(node(home)+".dataset.open"),"false");
  assert.match(await js("qa.log[0]"),/影像假期.*\n.*原件保留/);
  assert.ok(await js("qa.db.events.get("+JSON.stringify(id)+").then(Boolean)"));
  await remove(home,"影像假期");
  assert.equal(await js("qa.db.events.get("+JSON.stringify(id)+").then(Boolean)"),false);
  assert.ok(await js("qa.intact()"),"original image and second event retained");
  await tap("[data-agenda-open]");
  await wait("!!"+node(alarm),"same ID global reminder retained");
  await sleep(300);
  assert.equal(await js(node(alarm)+".querySelector('[data-plan]').dataset.kind"),"exam");
  assert.equal(await js(node(alarm)+".querySelector('[data-priority]').dataset.priority"),"P0");
  await remove(alarm,"共享编号考试");
  assert.match(await js("qa.log.at(-1)"),/全局重要事项/);
  assert.equal(await js("qa.db.importantEvents.get("+JSON.stringify(id)+").then(Boolean)"),false);
  await click(dialog+" header button:last-child");
  await tap(review+" input");
  assert.ok(await js("!!document.querySelector('[data-review-batch]') && !"+node(review+" [data-agenda-delete]")));
  await tap(review+" input");
  await remove(review,"过期待确认");
  assert.equal(await js("qa.db.events.get("+JSON.stringify(pending)+").then(Boolean)"),false);
  await click(dialog+" header button:first-child");
  await wait("!!"+node(dialog+" [data-plan]"),"plans returned");
  const scroll = node(dialog+" > div");
  const start = await js(`(()=>{const el=${scroll};el.scrollTop=0;
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height*.72;
    if(!document.elementFromPoint(x,y)?.closest("[data-agenda-swipe]"))throw Error("Vertical gesture missed agenda row");
    return {x,y}})()`);
  await drag(start,4,-152);
  assert.ok(await js(scroll+".scrollTop>40"),"native vertical scrolling");
  assert.ok(await js("!document.querySelector('[data-agenda-swipe][data-open=true]')"));
  assert.equal(await js("qa.log.length"),4,"unexpected confirmation");
  assert.deepEqual(await js("qa.alerts"),[]);
  assert.ok(await js("qa.intact()"));
  console.log("AGENDA_SWIPE_PASS: phone home, cancel, global, overdue, checkbox, scroll, same ID, original photo and second event");
}
browser(390,844,true,"agenda-swipe",run).catch(e=>{console.error(e);process.exitCode=1;});
