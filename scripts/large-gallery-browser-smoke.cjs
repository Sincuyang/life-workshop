// Isolated Vite only. Run via AgentBrowserTests/Run.ps1, with LW_TEST_PORT set.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");
assert.ok(process.env.LW_TEST_PORT && process.env.LW_TEST_PORT !== "5173");

async function run({js, navigate, click, send}) {
  await navigate("/timeline?mode=showcase");
  const wait = (query, name) => until(()=>js(query), name);
  await wait("!!document.querySelector('[data-memory-layout-select]')","showcase");
  async function layout(mode,rule) {
    await js(`(()=>{const node=document.querySelector('[data-memory-layout-select]');
      node.value='${mode}';node.dispatchEvent(new Event("change",{bubbles:true}))})()`);
    await wait(`document.querySelector('.mw')?.dataset.memoryLayout==='${mode}'`,mode);
    if(await js(`document.querySelector('.mw').dataset.rule!=='${rule}'`))
      await click(".mw-segment button:"+(rule==="strict"?"first":"last")+"-child");
    await sleep(240);
  }
  await layout("single","even");
  // Keep the fixture in this temporary Chrome profile. Reuse 32 different
  // source scenes to keep generation cheap but store 5,000 separate Blobs.
  const fixture=await js(`(async()=>{
    // HMR can serve a versioned store URL. Seed the exact modules used by
    // the page, never a second store that only sees the fixture offscreen.
    const loaded=path=>performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname===path).name;
    const {useAppStore}=await import(loaded("/src/store.ts")),{db}=await import(loaded("/src/db.ts"));
    const state=useAppStore.getState;
    const {AXIS}=await import('/src/features/timeline/coords.ts');
    const cold=state();
    if(cold.fixedCardZoom && cold.events.some(e=>Math.abs((e.y-AXIS.y)*cold.camera.zoom)>720))
      throw Error("legacy fixture must finish projecting before the first refresh");
    const seed=await state().createEvent({title:"沿途",date:"2020-01-05",occurrenceStatus:"occurred",
      category:"生活",description:"沿途风景",files:[],tags:[]});
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=768;
    const ctx=canvas.getContext('2d'), frames=[];
    for(let i=0;i<32;i++){
      ctx.fillStyle="hsl("+(i*25%360)+" 39% 75%)";ctx.fillRect(0,0,1024,768);
      ctx.fillStyle="#fff5c9";ctx.beginPath();ctx.arc(180+i*19,210,80,0,Math.PI*2);ctx.fill();
      for(let j=0;j<3;j++){
        ctx.beginPath();ctx.fillStyle=["#487d76","#2d5059","#183740"][j];ctx.moveTo(0,768);
        for(let x=0;x<=1024;x+=4)ctx.lineTo(x,410+j*104+84*Math.sin(x/173+i+j));
        ctx.lineTo(1024,768);ctx.fill();
      }
      frames.push(await new Promise(r=>canvas.toBlob(r,"image/jpeg",.9)));
    }
    let total=0;
    for(let chunk=0;chunk<6000;chunk+=300){
      const items=[],assets=[],files=[];
      for(let i=chunk;i<chunk+300;i++){
        const id="large-"+i, photo=i%6!==5;
        const date=new Date(Date.UTC(2001,0,1,i<4000?i*48:4000*48)).toISOString().slice(0,10);
        const glyph=["🌿","🚲","🌄","📷","⛺","🌊","🌸"][i%7];
        items.push({...seed,id,date,title:"第 "+i+" 站",contentType:photo?"image":"text",
          stickers:[{glyph}],coverAssetId:photo?id:undefined});
        if(!photo)continue;
        const blob=new Blob([frames[i%32]],{type:"image/jpeg"});total+=blob.size;
        assets.push({id,name:id+".jpg",kind:"image",type:blob.type,size:blob.size,
          category:"照片",tags:[],createdAt:seed.createdAt,eventId:id});
        files.push({id,blob});
      }
      await db.transaction("rw",db.assets,db.blobs,db.events,async()=>{
        await db.assets.bulkAdd(assets);await db.blobs.bulkAdd(files);await db.events.bulkAdd(items);
      });
    }
    const refresh=async()=>{
      const before=state().assetUrls;
      const start=performance.now();
      await state().refreshMarket();
      const ms=performance.now()-start, after=state().assetUrls;
      const ids=Object.keys(after).filter(id=>id.startsWith("large-"));
      return {ms:Math.round(ms),count:ids.length,changed:ids.filter(id=>before[id]!==after[id]).length};
    };
    const first=await refresh();
    window.gallery={state,db,frames,refresh,useAppStore};
    return {first,total};
  })()`);
  console.log("seed",JSON.stringify(fixture));
  assert.equal(fixture.first.count,5000);
  await wait("/\\/ 6\\d{3} 条/.test(document.querySelector('.mw small')?.textContent)","6000 entries on screen");
  await wait("!!document.querySelector('.mw-card img')?.naturalWidth","decoded cover");
  const refresh=await js("gallery.refresh()");
  console.log("refresh",JSON.stringify(refresh));
  await sleep(220);
  const slider="document.querySelector('input[aria-label=展示缩放]')";
  const changeZoom=v=>js(`(()=>{const el=${slider};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${v});el.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  const touch=(type,points=[])=>send("Input.dispatchTouchEvent",{type,touchPoints:points});
  // The sample workspace has singleton recent years. Start on a known
  // mid-year photo, so pan really exercises a populated row in either build.
  async function seek(){
    await click(".mw-date");
    await wait("!!document.querySelector('[role=dialog] input[name=date]')","date chooser");
    await sleep(240);
    await js(`(()=>{const d=document.querySelector('[role=dialog] input[name=date]');
      d.value='2008-07-07';d.dispatchEvent(new Event("input",{bubbles:true}));d.form.querySelector('button[type=submit]').click()})()`);
    await sleep(220);
    console.log("seek",await js(`[document.querySelector('.mw-date').textContent,document.querySelector('.mw small')?.textContent,document.querySelector('[role=dialog]')?.textContent.slice(0,55)]`));
    await wait("document.querySelector('.mw-date').textContent.includes('2008 . 07 . 07')","position at known date");
    await sleep(240);
  }
  for(const [mode,rule] of [["single","even"],["bottom","strict"],["wall","even"]]){
    await layout(mode,rule);
    await seek();
    if(rule==="strict")await changeZoom(120);
    await sleep(250);
    const {x,y}=await js(`(()=>{const r=document.querySelector('.mw-stage').getBoundingClientRect();
      return {x:r.left+r.width*.5,y:r.top+Math.min(165,r.height*.45)}})()`);
    const pair=d=>[{id:1,x:x-d,y},{id:2,x:x+d,y}];
    const start=await js(`+${slider}.value`);
    await js(`(()=>{let frame,last;const ms=[];const record=t=>{
      if(last)ms.push(t-last);last=t;frame=requestAnimationFrame(record)
    };frame=requestAnimationFrame(record);
    gallery.done=()=>{cancelAnimationFrame(frame);ms.sort((a,b)=>a-b);
      return {frames:ms.length,p95:+ms[Math.floor(ms.length*.95)]?.toFixed(1),over50:ms.filter(t=>t>50).length,
        cards:document.querySelectorAll(".mw-card").length,anchors:document.querySelectorAll("[data-memory-anchor]").length}
    }})()`);
    await touch("touchStart",pair(60));
    for(let i=1;i<=36;i++)await touch("touchMove",pair(60+Math.round(25*(1-Math.cos(i*Math.PI/12)))));
    await touch("touchEnd");
    const zoom=await js(`+${slider}.value`);
    const metrics=await js("gallery.done()");
    console.log(mode,rule,JSON.stringify({start,zoom,...metrics}));
    assert.ok(zoom>start && metrics.frames>4 && metrics.cards>0 && metrics.cards<50);
    const position=()=>js("+document.querySelector('[data-showcase-position] input').value");
    const pos=await position();
    await touch("touchStart",[{x,y}]);
    for(let i=1;i<=12;i++)await touch("touchMove",[{x:x-10*i,y}]);
    await touch("touchEnd");await sleep(190);
    assert.notEqual(await position(),pos,"pan "+mode);
    await wait("[...document.querySelectorAll('.mw-card img')].some(i=>i.naturalWidth>0)","photo "+mode);
  }
  await layout("single","even");
  const shown=await js(`(()=>{
    const el=document.querySelector('[data-memory-item] img');
    el.closest('button').click();
    return el.closest('[data-memory-item]').dataset.memoryItem.slice(6);
  })()`);
  await wait("!!document.querySelector('[role=dialog] img')?.naturalWidth","full-size photo");
  const changed=await js(`(async()=>{
    const {db,refresh,frames,state}=gallery;
    const id=${JSON.stringify(shown)},other=id==="large-1"?"large-2":"large-1";
    const old=state().assetUrls[id],stable=state().assetUrls[other];
    await db.blobs.put({id,blob:frames[1]});
    const single=await refresh();
    const url=state().assetUrls[id],img=new Image(); img.src=url;await img.decode();
    const replaced=old!==url && !await fetch(old).then(()=>true,()=>false);
    await db.blobs.delete(id);
    await refresh();
    const removed=!state().assetUrls[id] && !await fetch(url).then(()=>true,()=>false);
    await db.blobs.put({id,blob:frames[0]});
    const restored=await refresh();
    return {single,restored,replaced,removed,other:stable===state().assetUrls[other],
      events:state().events.filter(e=>e.id.startsWith("large-")).length};
  })()`);
  console.log("media",JSON.stringify(changed));
  assert.ok(changed.replaced && changed.removed && changed.events===6000 && changed.restored.count===5000);
  assert.equal(refresh.changed,0,"unmodified URLs should survive refresh");
  assert.ok(changed.other && changed.single.changed===1 && changed.restored.changed===1);
  await wait(`document.querySelector('[role=dialog] img')?.src===gallery.state().assetUrls[${JSON.stringify(shown)}] && document.querySelector('[role=dialog] img').naturalWidth>0`,"open image follows refresh");
  await click("[role=dialog]>button:last-child");
  await sleep(260);
  const retry = await js(`(async()=>{
    const {state,db,frames,refresh}=gallery;
    const prev=state().assetUrls;
    const original=URL.createObjectURL;
    let called=0,discarded="",failed=false;
    await db.blobs.bulkPut([{id:"large-3",blob:frames[4]},{id:"large-4",blob:frames[3]}]);
    URL.createObjectURL=blob=>{
      if (++called===2) throw Error("simulated allocation failure");
      return discarded=original.call(URL,blob);
    };
    try { await refresh() } catch { failed=true } finally { URL.createObjectURL=original }
    const valid=prev===state().assetUrls && await fetch(prev["large-3"]).then(r=>r.ok,()=>false);
    const released=!!discarded && !await fetch(discarded).then(()=>true,()=>false);
    return {failed,valid,released,reloaded:(await refresh()).changed};
  })()`);
  assert.deepEqual(retry,{failed:true,valid:true,released:true,reloaded:2});
  await click("[data-exit-showcase]");
  await wait("!!document.querySelector('[data-vertical-mounted] img')?.naturalWidth","phone vertical editor");
  const last='[data-vertical-event="large-0"]';
  await js(`document.querySelector('${last}').scrollIntoView({block:'center'})`);
  await wait(`!!document.querySelector('${last} img')?.naturalWidth`,"earliest photo");
  const visible=await js("[document.querySelectorAll('[data-vertical-event]').length,document.querySelectorAll('[data-vertical-mounted]').length]");
  console.log("vertical",visible);
  assert.ok(visible[0]>=6000 && visible[1]>0 && visible[1]<100);
  await js("gallery.state().setTimelineOrientation('horizontal')");
  await wait("!!document.querySelector('[data-timeline-viewport]')","classic");
  await js(`(async()=>{
    const {AXIS,dateToAxisX}=await import('/src/features/timeline/coords.ts');
    const vp=document.querySelector('[data-timeline-viewport]');
    const events=gallery.state().events.filter(e=>e.id.startsWith("large-")&&Number(e.id.slice(6))>=4000);
    const zoom=50,panX=vp.clientWidth/2-dateToAxisX(events[0].date)*zoom,panY=vp.clientHeight/2-AXIS.y*zoom;
    gallery.useAppStore.setState({events,camera:{zoom,panX,panY},fixedCardZoom:false,selectedEventId:null});
  })()`);
  const stack='[data-activity-bubble][data-stack-count="2000"]';
  await wait(`!!document.querySelector('${stack}')`,"same day stack");
  await click(stack);
  await wait("document.querySelectorAll('[data-activity-member]').length===40","bounded page");
  assert.equal(await js("document.querySelector('[data-activity-page]').options.length"),50);
  await js(`(()=>{const el=document.querySelector('[data-activity-page]');el.value='49';
    el.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await wait("!!document.querySelector('[data-activity-member=\"large-5999\"]')","last member");
  assert.ok(await js("document.querySelectorAll('[role=dialog] img').length<=40"));
  console.log("PASS 2000 records, pages 1 and 50, <=40 entries mounted");
  console.log("LARGE_GALLERY_PASS");
}
browser(390,844,true,"gallery",run).catch(e=>{console.error(e);process.exitCode=1;});
