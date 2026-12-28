// Run against an isolated Vite preview with LW_TEST_PORT and Node 20+ --experimental-websocket.
// Synthetic events are stored only in a new, throwaway Edge profile.
const { origin } = require("./run-verified-check.cjs").browserTarget();
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-event-manager-"));
  const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0",
    "--disable-background-timer-throttling", "--user-data-dir=" + profile, "about:blank",
  ], { windowsHide: true, stdio: "ignore" });
  let ws, send, launchError;
  edge.on("error", error => { launchError = error; });
  try {
    const file = path.join(profile, "DevToolsActivePort");
    for (let i=0; i<200 && !fs.existsSync(file) && !launchError; i++) await sleep(80);
    if (launchError) throw launchError;
    const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
    const tab = (await (await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page");
    ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ ws.onopen=resolve; ws.onerror=reject; });
    const pending = new Map(), errors = [];
    let seq = 0;
    ws.onmessage = ({data}) => {
      const msg = JSON.parse(data);
      if (msg.method === "Runtime.exceptionThrown")
        errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); }
    };
    send = (method, params={}) => new Promise((resolve,reject) => {
      const id = ++seq;
      const timer = setTimeout(()=>reject(Error("CDP timeout "+method)), 45000);
      pending.set(id,msg=>{
        clearTimeout(timer);
        if (msg.error) reject(Error(msg.error.message)); else resolve(msg.result);
      });
      ws.send(JSON.stringify({id,method,params}));
    });
    async function js(expression) {
      const result = await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    async function visit(tab, width, height) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<600});
      await send("Page.navigate",{url:origin+"/timeline?manage="+tab});
      const marker = '[data-manager-tab="'+tab+'"][aria-pressed=true]';
      for(let i=0; i<220; i++) {
        if(await js("!!document.querySelector("+JSON.stringify(marker)+") && !location.search.includes('manage=')")) return;
        await sleep(80);
      }
      throw Error("No "+tab+" manager: "+await js("document.body.innerText.slice(-400)"));
    }
    await send("Runtime.enable");
    await send("Page.bringToFront");
    await visit("all",1366,850);
    console.log(await js("("+exercise.toString()+")()"));
    await visit("hidden",390,844);
    console.log(await js("("+afterReload.toString()+")()"));
    assert.deepEqual(errors,[]);
    console.log("EVENT_MANAGER_BROWSER_PASSED");
  } finally {
    if (ws?.readyState===1 && send) await send("Browser.close").catch(()=>{});
    ws?.close();
    for(let i=0; i<25 && edge.exitCode===null; i++) await sleep(80);
    if (edge.exitCode===null && !launchError) edge.kill();
    if (path.dirname(profile)===os.tmpdir() && path.basename(profile).startsWith("lw-event-manager-")) {
      try { fs.rmSync(profile,{recursive:true,maxRetries:4}); }
      catch (error) { console.warn("Retained temporary profile",profile,error.message); }
    }
  }
}

async function exercise() {
  const {db} = await import("/src/db.ts");
  const {useAppStore} = await import(performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname==="/src/store.ts")?.name || "/src/store.ts");
  const {AXIS,dateToAxisX} = await import("/src/features/timeline/coords.ts");
  const state=useAppStore.getState;
  const q=s=>document.querySelector(s);
  const check=(ok,why)=>{if(!ok)throw Error(why);};
  const wait=async(fn,why)=>{
    for(let i=0;i<250;i++) {
      if (await fn()) return;
      await new Promise(resolve=>setTimeout(resolve,35));
    }
    throw Error(why+": "+document.body.innerText.slice(-350));
  };
  const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const click=async s=>{
    await wait(()=>q(s)?.matches(":enabled"),"button "+s);
    q(s).click();
    await paint();
  };
  await wait(()=>state().ready,"store");
  for (const [id,archivePolicy,agendaPreference] of [
    ["manager-a","memory","exclude"],["manager-b","ordinary","include"],["manager-private","hidden","auto"]
  ]) {
    await state().createEvent({requestId:id,title:id,date:"2020-02-19",description:"keep "+id,files:[],tags:["scope"],
      category:"生活",archivePolicy,agendaPreference,occurrenceStatus:id==="manager-private"?"occurred":"pending"});
  }
  const ids=["manager-a","manager-b","manager-private"];
  const snapshot=async()=>JSON.stringify((await db.events.bulkGet(ids)).map(({updatedAt,...row})=>row));
  const before=await snapshot();
  const camera=JSON.stringify(state().camera);
  const row=id=>'[data-manager-row="'+id+'"]';
  await click("[data-manager-tab=pending]");
  check(!q(row(ids[2])),"hidden occurred record must not be a pending plan");
  for(const id of ids.slice(0,2)) await click(row(id)+" input[type=checkbox]");
  const prompts=[];
  window.confirm=text=>{prompts.push(text);return prompts.length===2;};
  await click("[data-manager-apply]");
  check(prompts.length===1 && prompts[0].includes("manager-a") && prompts[0].includes("manager-b") &&
    await snapshot()===before && !q("[data-manager-undo]"),"cancelled batch must be a no-op");
  await click("[data-manager-apply]");
  await wait(()=>q("[data-manager-undo]") && !q(row(ids[0])) && !q(row(ids[1])),"post-confirmation projection");
  const expected=JSON.parse(before);
  expected[0].occurrenceStatus=expected[1].occurrenceStatus="occurred";
  check(JSON.stringify(expected)===await snapshot(),"batch must change only occurrence status and version");
  await click("[data-manager-undo]");
  await wait(()=>!q("[data-manager-undo]") && q(row(ids[0])) && q(row(ids[1])),"restored pending list");
  check(await snapshot()===before,"undo must restore all three records");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  await wait(()=>!q("[data-event-manager]"),"exit management");
  check(JSON.stringify(state().camera)===camera,"temporary manager moved camera");
  for(const id of ids) check(!q('[data-event-card="'+id+'"]'),"ineligible daily event "+id);

  const viewport=q("[data-timeline-viewport]");
  const rect=viewport.getBoundingClientRect();
  const day="2018-05-12", zoom=1;
  const midday = (dateToAxisX(day) + dateToAxisX("2018-05-13")) / 2;
  state().setCamera({zoom,panX:rect.width/2-midday,panY:rect.height/2-AXIS.y});
  await paint();
  for(const status of ["pending","occurred"]) {
    const eventInit={pointerType:"mouse",pointerId:42,button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,bubbles:true};
    viewport.dispatchEvent(new PointerEvent("pointerdown",eventInit));
    window.dispatchEvent(new PointerEvent("pointerup",eventInit));
    await wait(()=>q("[data-quick-create]"),"axis quick-create");
    const input=q("[data-quick-create] input"), title="manager-quick-"+status;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,title);
    input.dispatchEvent(new Event("input",{bubbles:true}));
    await click('[data-quick-create] button[value="'+status+'"]');
    await wait(()=>!q("[data-quick-create]"),"submit quick "+status);
    const records=(await db.events.toArray()).filter(e=>e.title===title);
    check(records.length===1 && records[0].date===day && records[0].occurrenceStatus===status,"quick status "+status);
    const card='[data-event-card="'+records[0].id+'"]';
    if (status==="pending") {
      check(q("[data-pending-notice]") && !q(card) && !q('[data-activity-bubble][aria-label*="manager-quick-pending"]'),
        "pending should not silently enter history or a collapsed group");
      await click("[data-pending-notice] button:first-of-type");
      await wait(()=>q("[data-manager-tab=pending][aria-pressed=true]") && q(row(records[0].id)),"pending shortcut");
      document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
      await wait(()=>!q("[data-event-manager]"),"exit pending");
    } else {
      // Near-axis cards can be rendered as compact groups even with a single member.
      // Exercise the real drill-down before asserting the original card by event ID.
      const bubble='[data-activity-bubble][aria-label*="manager-quick-occurred"]';
      await wait(()=>q(card) || q(bubble),"confirmed quick item in visible projection");
      if (!q(card)) {
        check(q(bubble).dataset.stackCount==="1" && q(bubble).getAttribute("aria-label").includes(day),
          "same-day pending record must not inflate the compact group");
        await click(bubble);
        await wait(()=>q('[role="dialog"]'),"compact group detail");
        const detail=q('[role="dialog"]');
        check(detail.innerText.includes(title) && detail.innerText.includes(day) &&
          !detail.innerText.includes("manager-quick-pending"),"group membership and date");
        const expand=[...detail.querySelectorAll("button")].find(b=>b.textContent==="展开时间轴上的全部图形");
        check(expand,"expand compact group");
        expand.click();
        await wait(()=>!q('[role="dialog"]'),"return to expanded axis");
      }
      await wait(()=>q(card),"confirmed quick card visible");
      check(!q('[data-event-card="'+state().events.find(e=>e.title==="manager-quick-pending").id+'"]'),
        "expanded axis must also exclude pending event");
    }
  }
  return "desktop manager: cancellation, batch, undo, exact policy restoration, daily exclusions, quick actions";
}

async function afterReload() {
  for(let i=0; i<150 && !document.querySelector('[data-manager-row="manager-private"]'); i++) {
    await new Promise(resolve=>setTimeout(resolve,35));
  }
  const box=document.querySelector("[data-event-manager]");
  if (!box.querySelector('[data-manager-row="manager-private"] [data-manager-edit]') ||
    box.querySelector('[data-manager-row="manager-a"],[data-manager-row="manager-b"]')) throw Error("hidden scope after reload");
  const rect=box.getBoundingClientRect();
  if (rect.left<0 || rect.right>innerWidth+1 || rect.bottom>innerHeight+1 || rect.top<0 || box.scrollWidth>box.clientWidth+1)
    throw Error("manager overflow on phone");
  const {db}=await import("/src/db.ts");
  const rows=await db.events.bulkGet(["manager-a","manager-b","manager-private"]);
  if (rows[0].occurrenceStatus!=="pending" || rows[1].occurrenceStatus!=="pending" || rows[2].archivePolicy!=="hidden")
    throw Error("undo or hidden status lost after reload");
  return "mobile hidden-only list: edit available, undo persisted, no overflow";
}

run().catch(error=>{console.error(error);process.exitCode=1;});
