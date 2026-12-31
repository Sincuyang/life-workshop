// Disposable browser profile only. Exercises actual Dexie writes. A synthetic image
// is delivered to the capture input; camera hardware is a separate device check.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");
const editor="[data-journal-editor]", picker="[data-journal-photo-picker]";
const save="[data-save-journal]", library="[data-journal-library]", confirm="[data-journal-photo-confirm]";
const title=editor+" input.journal-field", option=id=>'[data-journal-photo-option="'+id+'"]';

async function run({navigate,js,send,fill,click,shot}) {
  await navigate("/journal");
  const wait=(s,show=true)=>until(()=>js("!!document.querySelector("+JSON.stringify(s)+")==="+show),s);
  await wait("[data-calendar-scroll]");
  const setup=()=>js(`(async()=>{
    const {db}=await import('/src/db.ts');
    const {useAppStore:store}=await import('/src/store.ts');
    const image=async(name,color)=>{
      const c=document.createElement("canvas");c.width=120;c.height=160;
      const ctx=c.getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,120,160);
      return new File([await new Promise(r=>c.toBlob(r))],name+'.png',{type:'image/png'});
    };
    window.jtest={db,store,image};
    window.confirm=()=>true;
    return true;
  })()`);
  await setup();
  const inspect=expr=>js(`(async()=>{const {db,store,image}=window.jtest;return ${expr}})()`);
  const counts=()=>inspect("Promise.all([db.events.count(),db.assets.count(),db.blobs.count(),db.assetRefs.count()])");
  const record=id=>inspect("db.events.get("+JSON.stringify(id)+")");
  const refs=id=>inspect("db.assetRefs.where('eventId').equals("+JSON.stringify(id)+").toArray().then(rs=>rs.map(r=>r.assetId).sort())");
  const ids=await inspect(`(async()=>{
    await store.getState().importAssets([await image("orchid","#754589"),await image("lake","#0f766e"),await image("sun","#d98628")]);
    return ["orchid","lake","sun"].map(n=>store.getState().assets.find(a=>a.name===n+".png").id);
  })()`);
  const [a,b,c]=ids;
  const start=await counts();
  const today=await js("document.querySelector('[data-day][aria-current=date]').dataset.day");
  const day=await js("[...document.querySelectorAll('[data-day]')].map(x=>x.dataset.day).filter(x=>x<'"+today+"').at(-1)");
  assert.ok(day && day<today);
  const selectDate=async()=>{await click('[data-day="'+day+'"]');await wait(editor);};
  const setSize=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:2,mobile:true});await sleep(240);
  };
  const reachable=async selector=>{
    await wait(selector);
    await js("document.querySelector("+JSON.stringify(selector)+").scrollIntoView({block:'center'})");
    await sleep(110);
    assert.ok(await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect();
      return r.height>=40 && r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 &&
        el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));})()`),selector+" reachable");
  };
  const capture=(color="#005bbb")=>inspect(`(async()=>{
    const input=document.querySelector("[data-journal-camera]");
    const data=new DataTransfer();data.items.add(await image('capture',${JSON.stringify(color)}));
    input.files=data.files;input.dispatchEvent(new Event("change",{bubbles:true}));return true;
  })()`);
  const pick=async(...chosen)=>{
    await click(library);await wait(picker);
    for (const id of chosen) {await wait(option(id));await click(option(id));}
    await click(confirm);await wait(picker,false);
  };
  const saveDraft=async()=>{await click(save);await wait(editor,false);};
  const linked="[data-journal-linked]";
  await selectDate();
  assert.deepEqual(await js(`(()=>{
    const cam=document.querySelector('[data-journal-camera]'),files=document.querySelector('[data-journal-photos]');
    // Desktop Chrome does not expose HTMLMediaCapture even in touch emulation.
    return [cam.accept,cam.getAttribute("capture"),cam.multiple,files.multiple,files.hasAttribute('capture'),
      document.querySelector('[data-save-journal]').textContent,document.querySelector('[data-journal-occurred]').checked];
  })()`),["image/*","environment",false,true,false,"保存",false]);
  await reachable(library);
  await click(library);await wait(picker);
  await fill("[data-journal-photo-search]","orchid");await wait(option(b),false);
  await click(option(a));await fill("[data-journal-photo-search]","lake");
  await wait(option(b));await click(option(b));await reachable(confirm);
  await setSize(667,320);await reachable(confirm);await reachable(option(b));
  await shot("library-landscape");
  await click("[data-journal-photo-cancel]");await wait(picker,false);
  assert.equal(await js("document.querySelectorAll('[data-journal-linked]').length"),0);
  await pick(a,b);await wait(linked);
  await click(library);await wait(picker);
  assert.equal(await js("document.querySelectorAll('[data-journal-photo-option]').length"),1);
  await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await wait(picker,false);await wait(editor);
  await capture();await wait('img[alt="待添加照片"]');
  await click("[data-discard-journal]");await wait(editor,false);assert.deepEqual(await counts(),start);
  await setSize(390,844);
  await selectDate();await pick(a,b);
  await click('[aria-label="移除待关联照片"]');
  await click(editor+" [data-mode=card]");
  await wait('[data-journal-preview] img');
  await saveDraft();
  const id=await inspect("store.getState().selectedEventId");
  const first=await record(id);
  assert.equal(first.date,day);assert.equal(first.coverAssetId,b);
  assert.equal(first.occurrenceStatus,"pending");assert.deepEqual(await refs(id),[b]);
  assert.deepEqual(await counts(),[start[0]+1,start[1],start[2],start[3]+1]);
  await selectDate();await fill(title,"清晨的湖");await capture();
  await click(editor+" [data-mode=card]");
  await js("[...document.querySelectorAll('[data-journal-editor] .journal-tabs button')].find(e=>e.textContent==='照片').click()");
  await click(library);await wait(picker);
  assert.equal(await js("!!document.querySelector("+JSON.stringify(option(b))+")"),false);
  await click(option(a));await click(confirm);await wait(picker,false);await wait(linked);
  // Simulate deletion in another tab, then put back the test-only blob.
  await inspect(`(async()=>{window.tmpBlob=await db.blobs.get("${a}");await db.blobs.delete("${a}");return true;})()`);
  await click(save);await wait(editor+" [role=alert]");
  assert.deepEqual(await record(id),first);assert.deepEqual(await refs(id),[b]);
  assert.deepEqual(await counts(),[start[0]+1,start[1],start[2]-1,start[3]+1]);
  await wait(linked);await wait('img[alt="待添加照片"]');
  await inspect("db.blobs.put(window.tmpBlob)");
  await saveDraft();
  const changed=await record(id);
  assert.equal(changed.title,"清晨的湖");assert.equal(changed.occurrenceStatus,"pending");
  assert.equal(changed.coverAssetId,b);
  const linkedIds=await refs(id);
  assert.equal(linkedIds.length,3);assert.ok(linkedIds.includes(a)&&linkedIds.includes(b));
  assert.deepEqual(await counts(),[start[0]+1,start[1]+1,start[2]+1,start[3]+3]);
  await click("[data-journal-write-selected]");await wait(editor);
  await click("[data-journal-occurred]");await capture("#d98628");await pick(c);
  await saveDraft();
  const second=await inspect("store.getState().selectedEventId");
  assert.notEqual(second,id);assert.equal((await record(second)).occurrenceStatus,"occurred");
  assert.deepEqual(await refs(second),[c],"capture and library ID deduplicated");
  assert.deepEqual(await counts(),[start[0]+2,start[1]+1,start[2]+1,start[3]+4]);
  await navigate("/journal");await wait("[data-calendar-scroll]");await setup();
  assert.deepEqual(await refs(id),linkedIds);assert.deepEqual(await refs(second),[c]);
  assert.equal((await record(id)).title,"清晨的湖");
  console.log("PASS capture input, picker search, rotation, escape, cancel, draft, retry, status, shared IDs, reload");

  // Synthetic visible rows only. Do not persist the presentation fixtures.
  const peek="[data-day-peek]";
  async function hold(pictures,notes) {
    await inspect(`(async()=>{
      const today=document.querySelector('[data-day][aria-current=date]').dataset.day;
      const seed=await db.events.get(${JSON.stringify(id)});
      if(!seed)throw Error("fixture missing");
      const events=Array.from({length:${pictures+notes+1}},(_,i)=>({...seed,
        id:"peek-"+i, title:"记录 "+i,description:"当天的内容 "+i,date:today,
        coverAssetId:i<${pictures}? ${JSON.stringify(ids)}[i%3]:undefined,
        archivePolicy:i===${pictures+notes}?"hidden":"memory"}));
      store.setState({events,assetRefs:[]});
      return true;
    })()`);
    await sleep(160);
    await js(`document.querySelector('[data-day][aria-current=date]').dispatchEvent(new PointerEvent('pointerdown',
      {bubbles:true,pointerType:"touch",isPrimary:true,pointerId:7}))`);
    await wait(peek);
  }
  async function release() {
    await js("window.dispatchEvent(new PointerEvent('pointerup',{pointerId:7}))");
    await wait(peek,false);
  }
  await hold(0,1);
  assert.equal(await js("document.querySelectorAll('[data-peek-note]').length"),1);
  await release();
  await hold(1,0);
  assert.ok(await js("document.querySelector('[data-peek-photo] img').clientHeight>innerHeight*.6"));
  await release();
  await hold(0,4);
  assert.equal(await js("document.querySelectorAll('[data-peek-note]').length"),4);
  await release();
  for (const [w,h] of [[390,844],[667,320],[820,1180],[1180,820]]) {
    await setSize(w,h);await hold(2,3);
    assert.ok(await js(`(()=>{
      const els=[...document.querySelectorAll("[data-peek-event]")];
      return els.length===5 && new Set(els.map(el=>el.dataset.peekEvent)).size===5 &&
        !document.querySelector('[data-peek-event="peek-5"]') &&
        document.querySelectorAll("[data-peek-note]").length===3 &&
        els.every(el=>{const r=el.getBoundingClientRect();return r.height>15 && r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth+.5}) &&
        [...document.querySelectorAll("[data-peek-photo] img")].every(img=>img.clientHeight>90 && getComputedStyle(img).objectFit==="contain");
    })()`),w+" mixed day, all five records in view without hidden items");
    if(w===667)await shot("peek-landscape");
    await release();
  }
  await setSize(390,844);
  await hold(5,4);
  assert.equal(await js("document.querySelectorAll('[data-peek-photo]').length"),4);
  await wait('[data-peek-page="2"]');
  await wait('[data-peek-photo][data-peek-event="peek-4"]');
  await wait('[data-peek-note][data-peek-event="peek-8"]');
  await release();
  console.log("PASS single, list, mixed, overflow, hidden and release");
}
browser(390,844,true,"journal-media-"+Date.now(),run).catch(e=>{console.error(e);process.exitCode=1});
