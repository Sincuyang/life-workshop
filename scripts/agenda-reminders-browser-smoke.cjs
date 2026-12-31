// Run serially through AgentBrowserTests/Run.ps1, with an isolated LW_TEST_PORT.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && Number(process.env.LW_TEST_PORT)!==5173);

// Only this temporary CDP page sees the simulated local time. Real timers and
// performance.now() still run normally, including during React and Dexie work.
function clock() {
  const RealDate = window.Date;
  let offset = 0;
  const now = () => RealDate.now()+offset;
  window.Date = new Proxy(RealDate, {
    get(target,key) { return key==="now" ? now : Reflect.get(target,key); },
    apply() { return new RealDate(now()).toString(); },
    construct(target,args) { return Reflect.construct(target,args.length?args:[now()]); },
  });
  window.advanceAgendaClock = (value, before = 0) => {
    offset = new RealDate("2036-03-12T"+value+":00").getTime()-RealDate.now()-before;
    window.dispatchEvent(new Event("focus"));
  };
  advanceAgendaClock("08:00");
}

// JS side only. This deliberately does not claim a device notification was sent.
function mockAndroid() {
  window.androidBridge={};
  const state=window.testNotifications={allowed:false,requests:0,precise:false,items:null};
  const methods=["status","enable","precisionSettings","replace"].map(name=>({name,rtype:"promise"}));
  window.Capacitor={
    PluginHeaders:[{name:"LifeReminders", methods}],
    async nativePromise(plugin,method,args) {
      if(plugin!=="LifeReminders") throw Error("Unexpected plugin "+plugin);
      if(method==="enable") state.allowed=++state.requests>1;
      if(method==="precisionSettings") state.precise=true;
      if(method==="replace") state.items=args.items;
      return {allowed:state.allowed,precise:state.precise};
    }
  };
}

async function run({navigate, js, send, click, clickText, fill, shot}) {
  const day="2036-03-12", important="提醒检查·考试", regular="提醒检查·写生";
  const title="[data-important-title]", picker="[data-important-picker]";
  const entry="[data-event-entry]", eventTitle=entry+' input[maxlength="60"]';
  const on="[data-reminder-on]", time="[data-reminder-time]", lead="[data-reminder-lead]";
  const due="[data-due-reminder]", dismiss="[data-reminder-dismiss]";
  const node=s=>"document.querySelector("+JSON.stringify(s)+")";
  const wait=(expr,label)=>until(()=>js(expr),label,130);
  const shown=(s,yes=true)=>wait("!!"+node(s)+"?.getClientRects().length==="+yes,s+" visible "+yes);
  async function position(s) {
    await shown(s);
    await js(node(s)+".scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})");
    await sleep(120);
    return js(`(()=>{const e=${node(s)},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(r.left< -1||r.right>innerWidth+1||!e.contains(document.elementFromPoint(x,y)))
        throw Error("Control obscured: "+e.outerHTML.slice(0,150));
      return {x,y,id:1}})()`);
  }
  async function tap(s) {
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[await position(s)]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await sleep(170);
  }
  async function choose(s,value) {
    await js(`(()=>{const select=${node(s)};
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(select,${JSON.stringify(value)});
      select.dispatchEvent(new Event("change",{bubbles:true}));})()`);
    await wait(node(s)+".value==="+JSON.stringify(value),"select "+value);
  }
  async function openImportant() {
    await clickText("#home-plans button","重要事项");
    await shown(title);
    await wait(node(picker)+".value==='new'&&"+node("[data-important-start]")+".value==='"+day+"'","new reminder");
    await sleep(240);
  }
  async function enable(at,minutes) {
    await shown(on);
    assert.equal(await js(node(on)+".checked"),false,"reminders default off");
    await shown(time,false); await shown(lead,false);
    await click(on);
    await position(time); await position(lead);
    const options=await js("Array.from("+node(lead)+".options,o=>o.value)");
    for (const v of ["0","10","30","60","1440"]) assert.ok(options.includes(v),"lead "+v);
    await fill(time,at); await choose(lead,minutes);
    await settings(at,minutes);
  }
  async function settings(at,minutes) {
    await shown(time);
    assert.deepEqual(await js("["+node(on)+".checked,"+node(time)+".value,"+node(lead)+".value]"),
      [true,at,minutes],"saved reminder settings");
  }
  async function advance(value,expected) {
    await js("advanceAgendaClock("+JSON.stringify(value)+")");
    if(expected) {
      await shown(due);
      assert.ok((await js(node(due)+".textContent")).includes(expected),"wrong due reminder at "+value);
      await tap(dismiss);
      await shown(due,false);
      await js("window.dispatchEvent(new Event('focus'))");
    }
    await sleep(550);
    assert.ok(!await js("!!"+node(due)),"unexpected or repeated reminder at "+value);
  }
  async function saveEvent() {
    await tap(entry+' button[type="submit"]');
    await shown(entry,false);
    await sleep(220);
  }
  async function editRegular() {
    await tap("[data-agenda-open]");
    await shown("[data-agenda-dialog]");
    await js(`(()=>{const row=[...document.querySelectorAll('[data-agenda-dialog] [data-plan]')].find(e=>e.textContent.includes('${regular}'));
      if(!row)throw Error("Missing ordinary plan");row.click()})()`);
    await wait(node(eventTitle)+"?.value==="+JSON.stringify(regular),"ordinary plan reopened");
    await sleep(250);
  }

  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+clock.toString()+")()"});
  await navigate("/");
  assert.equal(await js("typeof window.advanceAgendaClock"),"function","clock installed");
  assert.equal(await js("new Date().getFullYear()"),2036,"isolated test clock");
  await shown("#home-plans");
  await openImportant();
  await fill(title,important);
  await enable("09:10","10");
  await shot("important-reminder");
  await tap("[data-save-important]");
  await wait(node(picker)+".value!=='new' && !"+node("[data-save-important]")+".disabled","important saved");
  const id=await js(node(picker)+".value");
  const old=await js("performance.timeOrigin");
  await send("Page.reload",{ignoreCache:true});
  await sleep(400);
  await wait("performance.timeOrigin!=="+old+"&&!!"+node("#home-plans"),"home reloaded");
  await openImportant();
  await choose(picker,id);
  await wait(node(title)+".value==="+JSON.stringify(important),"important item restored");
  await settings("09:10","10");
  await clickText('[role="dialog"] form button',"关闭");
  await shown(title,false);
  await advance("08:59");
  await advance("09:00",important);
  await advance("09:01");

  await tap("[data-write-record]");
  await shown(eventTitle);
  await fill(eventTitle,regular);
  await fill(entry+' input[type="date"]',day);
  await enable("10:30","30");
  await shot("event-reminder");
  await saveEvent();
  await editRegular();
  await settings("10:30","30");
  await fill(time,"11:00");
  await saveEvent();
  await editRegular();
  await settings("11:00","30");
  await clickText(entry+" button","取消");
  await shown(entry,false);
  await advance("10:00");
  await advance("10:29");
  await advance("10:30",regular);
  await advance("10:31");
  await editRegular();
  await fill(time,"12:00");
  await saveEvent();
  await editRegular();
  await settings("12:00","30");
  await click(on);
  await shown(time,false);
  await saveEvent();
  await editRegular();
  assert.equal(await js(node(on)+".checked"),false,"disabled persisted");
  await clickText(entry+" button","取消");
  await shown(entry,false);
  await advance("11:30");
  // Only the isolated browser's synthetic IndexedDB is touched. Simulate a
  // change from another view, then let the real timer cross the due minute.
  await js(`(async()=>{
    const {db}=await import("/src/db.ts");
    const {savePreference}=await import("/src/features/reminders/device.ts");
    const original=await db.importantEvents.get(${JSON.stringify(id)});
    const event=(await db.events.toArray()).find(e=>e.title===${JSON.stringify(regular)});
    if (!original || !event) throw Error("missing fixtures");
    const removed={...original,id:"test-removed",title:"已删除提醒"};
    const hidden={...event,id:"test-hidden",title:"私密安排"};
    const other={...event,id:original.id,title:"同编号事件"};
    await db.importantEvents.put(removed);
    await db.events.bulkPut([hidden,other]);
    const pref={time:"12:00",lead:0};
    for(const e of [original,removed])savePreference("important",e,pref);
    for(const e of [hidden,other])savePreference("event",e,pref);
    window.advanceAgendaClock("11:58");
  })()`);
  await sleep(350);
  await js(`(async()=>{
    const {db}=await import("/src/db.ts");
    await db.importantEvents.delete("test-removed");
    await db.events.update("test-hidden",{archivePolicy:"hidden"});
  })()`);
  await wait("!localStorage.getItem('lifeWorkshop.deviceReminders.v1')?.includes('test-removed')","deleted rule cleaned up without reload");
  await js("advanceAgendaClock('12:00',2200)");
  await sleep(550);
  await shown(due,false);
  await shown(due);
  const text=await js(node(due)+".textContent");
  assert.ok(text.includes(important)&&text.includes("同编号事件"),"two sources in a single popup");
  assert.ok(!text.includes("私密安排")&&!text.includes("已删除提醒"),"hidden and deleted reminders suppressed");
  await shot("due");
  await tap(dismiss);
  await shown(due,false);
  console.log("TIMER_PASS: real minute boundary, same-id pair, deletion and hidden event suppression");
  console.log("AGENDA_REMINDERS_PASS: phone, default off, persistence, important and regular due, dismissal, reschedule, disable");

  await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+mockAndroid.toString()+")()"});
  await navigate("/");
  await wait("window.testNotifications?.items?.length===2","bridge receives current pair after reload");
  assert.equal(await js("testNotifications.requests"),0,"no automatic permission prompt");
  await openImportant();
  await click(on);
  const button="[data-reminder-field] button";
  await wait(node(button)+"?.disabled===false","permission action ready");
  await click(button);
  await wait(node("[data-reminder-field]")+".textContent.includes('允许通知')","denial shown");
  await click(button);
  await wait(node(button)+"?.textContent.includes('设置准时')","normal notifications available");
  await click(button);
  await wait("testNotifications.precise","explicit settings request");
  await js("window.dispatchEvent(new Event('focus'))");
  await wait(node("[data-reminder-field]")+".textContent.includes('已开启本机系统通知和准时提醒')","permission refreshed");
  await click(on);
  await clickText('[role="dialog"] form button',"关闭");
  await shown(title,false);
  await advance("12:00");
  assert.equal(await js("testNotifications.items.length"),2,"no cancelled draft scheduled");
  await js(`(async()=>{
    const {db}=await import("/src/db.ts");
    await db.events.update(${JSON.stringify(id)},{occurrenceStatus:"cancelled"});
    await db.importantEvents.delete(${JSON.stringify(id)});
  })()`);
  await wait("testNotifications.items?.length===0","bridge cancels disabled or deleted records");
  console.log("MOCK_BRIDGE_PASS: user permission action, denial, grant, precision, no double popup, cancellation");
}

browser(390,844,true,"agenda-reminders",run).catch(error=>{console.error(error);process.exitCode=1;});
