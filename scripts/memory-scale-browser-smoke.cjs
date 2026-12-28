// T18. PowerShell: $env:LW_TEST_PORT='5205'; node --experimental-websocket scripts/memory-scale-browser-smoke.cjs
// Fresh, local Edge profiles. No existing user DB, credentials, service control or external resources.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

const port = Number(process.env.LW_TEST_PORT);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535 && port !== 5173, "Specify an isolated LW_TEST_PORT");
const origin = "http://127.0.0.1:" + port;
const out = path.resolve(__dirname, "../artifacts/test-results", Date.now() + "-memory-scale");
const cases = { "1000": 1000, "10000": 10000, "50000": 50000, media: 1000 };
const selected = process.env.LW_SCALE_CASE ? [process.env.LW_SCALE_CASE] : Object.keys(cases);
assert.ok(selected.every(k => Object.hasOwn(cases,k)), "Unknown LW_SCALE_CASE");
const metrics = { width:1440, height:900, mobile:false, deviceScaleFactor:1 };
const report = {
  origin, started:new Date().toISOString(), metrics, platform:os.platform(), cpu:os.cpus()[0].model,
  cores:os.cpus().length, ramBytes:os.totalmem(), node:process.version, scenarios:[], errors:[],
  conditions:"Headless Edge, software rendering, Asia/Shanghai, fresh browser process per cold navigation, HTTP cache disabled. Local Vite server may be warm.",
  units:"ms and bytes. Heap and origin storage are sampled. Image loads and explicit decode() calls are observed separately, not native decoder threads.",
};
fs.mkdirSync(out,{recursive:true});
const save = () => fs.writeFileSync(path.join(out,"report.json"),JSON.stringify(report,null,2));
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,label,timeout=30000) {
  const end=Date.now()+timeout;
  do { const value=await fn(); if(value) return value; await sleep(45); } while(Date.now()<end);
  throw Error("Timed out: "+label);
}

async function browser(profile,seed,run) {
  const file=path.join(profile,"DevToolsActivePort");
  const previous=fs.existsSync(file)?fs.readFileSync(file,"utf8"):"";
  const edge = spawn(process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",[
    "--headless=new","--disable-gpu","--disable-background-mode","--disable-background-networking",
    "--no-first-run","--lang=zh-CN","--window-size=1440,900","--enable-precise-memory-info",
    "--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--user-data-dir="+profile,"--remote-debugging-port=0","about:blank",
  ],{stdio:"ignore",windowsHide:true,env:{...process.env,TEMP:profile,TMP:profile,TMPDIR:profile}});
  let ws,send;
  try {
    await new Promise((resolve,reject)=>{edge.once("spawn",resolve);edge.once("error",reject);});
    const debug=await wait(()=>{
      const text=fs.existsSync(file)?fs.readFileSync(file,"utf8"):"";
      return text!==previous && text.includes("/devtools/browser/") && Number(text.split("\n")[0]);
    },"isolated Edge");
    const tabs=await (await fetch("http://127.0.0.1:"+debug+"/json")).json();
    const tab=tabs.find(t=>t.type==="page"&&t.url==="about:blank");
    assert.ok(tab,"missing isolated tab");
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let serial=0;
    const pending=new Map();
    send=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++serial;
      const timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},90000);
      pending.set(id,msg=>{
        clearTimeout(timer);pending.delete(id);
        if(msg.error) reject(Error(method+" "+msg.error.message)); else resolve(msg.result);
      });
      ws.send(JSON.stringify({id,method,params}));
    });
    ws.onmessage=({data})=>{
      const m=JSON.parse(data),p=m.params;
      if(m.id) pending.get(m.id)?.(m);
      if(m.method==="Runtime.exceptionThrown") report.errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text);
      if(m.method==="Runtime.consoleAPICalled"&&p.type==="error") report.errors.push(p.args.map(a=>a.value??a.description).join(" "));
      if(m.method==="Fetch.requestPaused") {
        const id={requestId:p.requestId};
        const url=new URL(p.request.url);
        let action;
        if(seed && url.href===origin+"/__scale_fixture__") {
          action=send("Fetch.fulfillRequest",{...id,responseCode:200,responseHeaders:[{name:"Content-Type",value:"text/html"}],
            body:Buffer.from("<!doctype html><title>scale fixture</title>").toString("base64")});
        } else if(url.origin===origin) action=send("Fetch.continueRequest",id);
        else {report.errors.push("Blocked non-local request");action=send("Fetch.failRequest",{...id,errorReason:"BlockedByClient"});}
        action.catch(e=>report.errors.push(e.message));
      }
    };
    async function js(fn,...args) {
      const expression="("+fn.toString()+")(..."+JSON.stringify(args)+")";
      const value=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
      if(value.exceptionDetails) throw Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);
      return value.result.value;
    }
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Network.setCacheDisabled",{cacheDisabled:true});
    await send("Fetch.enable",{patterns:[{urlPattern:"http://*"},{urlPattern:"https://*"}]});
    await send("Emulation.setDeviceMetricsOverride",metrics);
    await send("Emulation.setTimezoneOverride",{timezoneId:"Asia/Shanghai"});
    await send("Page.bringToFront");
    report.browser=(await send("Browser.getVersion")).product;
    return await run({send,js});
  } finally {
    if(send && ws?.readyState===1) await send("Browser.close").catch(e=>report.errors.push(e.message));
    ws?.close();
    if(edge.pid && edge.exitCode===null)
      await wait(()=>edge.exitCode!==null,"Edge shutdown",15000).catch(e=>{edge.kill();throw e;});
  }
}

// These functions run inside the isolated browser. Keep fixture and integrity reads outside the measured intervals.
async function seedFixture(n,media) {
  if((await indexedDB.databases()).length) throw Error("Refusing to seed a nonempty browser profile");
  const {db,ensureSeeded,DEFAULT_WORKSPACE_ID:workspaceId,DEFAULT_COLLECTION_ID:collectionId,DEFAULT_CATEGORY_ID:categoryId}
    =await import("/src/db.ts");
  await ensureSeeded();
  const existingEvents=await db.events.count();
  const now="2025-01-01T00:00:00.000Z",stamp={createdAt:now,updatedAt:now,revision:1};
  const line={...stamp,id:"scale_line",name:"T18",workspaceId,sortKey:"000000000001"};
  const dates=i=>new Date(Date.UTC(2000,0,1)+Math.round(i*36889/(n-1))*86400000).toISOString().slice(0,10);
  const key=i=>String(i).padStart(6,"0");
  const files=[],covers=new Map();
  if(media) {
    const canvas=document.createElement("canvas");
    let random=73;
    for(let i=0;i<16;i++) {
      canvas.width=i<4?2048:256;canvas.height=i<4?1536:192;
      const ctx=canvas.getContext("2d"),pixels=ctx.createImageData(canvas.width,canvas.height);
      for(let j=0;j<pixels.data.length;j++) {
        random=(Math.imul(random,1664525)+1013904223)>>>0;
        pixels.data[j]=j%4===3?255:random>>>24;
      }
      ctx.putImageData(pixels,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
      if(!blob || (i<4 && blob.size<1024*1024)) throw Error("Invalid synthetic JPEG");
      const id="scale_asset_"+key(i);
      files.push({id,blob});
      if(i%2===0) covers.set(Math.round(i*(n-1)/14),id);
    }
  }
  const started=performance.now();
  await db.transaction("rw",[db.timelines,db.events,db.timelineEvents,db.assets,db.assetRefs,db.blobs],async()=>{
    await db.timelines.add(line);
    for(let offset=0;offset<n;offset+=2000) {
      const events=[],links=[],refs=[];
      for(let i=offset;i<Math.min(offset+2000,n);i++) {
        const id="scale_event_"+key(i),coverAssetId=covers.get(i);
        events.push({id,workspaceId,collectionId,categoryId,title:"记录 "+i,description:"合成样本",date:dates(i),tags:[],
          category:"生活",x:450,y:250,width:310,height:192,createdAt:now,updatedAt:now,
          ...(coverAssetId?{coverAssetId,contentType:"image"}:{contentType:"text"})});
        links.push({...stamp,id:"scale_link_"+key(i),timelineId:line.id,eventId:id,sortKey:String(i+1).padStart(12,"0")});
        if(coverAssetId) refs.push({id:"scale_ref_"+key(i),eventId:id,assetId:coverAssetId,role:"image",createdAt:now});
      }
      await db.events.bulkAdd(events);
      await db.timelineEvents.bulkAdd(links);
      if(refs.length) await db.assetRefs.bulkAdd(refs);
    }
    if(media) {
      // The other rows intentionally exercise metadata only. No fake original or event reference is created for them.
      await db.assets.bulkAdd(Array.from({length:10000},(_,i)=>({id:"scale_asset_"+key(i),kind:"image",type:"image/jpeg",
        name:"scale-"+i+".jpg",size:files[i]?.blob.size??0,category:"照片",tags:[],createdAt:now,updatedAt:now})));
      await db.blobs.bulkAdd(files);
    }
  });
  return {existingEvents,events:n,seedWriteMs:performance.now()-started,metadata:media?10000:0,blobSizes:files.map(f=>f.blob.size),
    linked:[...covers.values()],targets:[0,.9,.1,.8,.2,.7,.3,.6,.4,1].map(f=>dates(Math.round((n-1)*f)))};
}

// The scale fixture starts with pre-alignment positions. The real store
// migrates x once. Prove this exact migration before cold navigation instead
// of conflating a first-run upgrade with writes from browsing the story.
async function initializeFixture() {
  const {db}=await import("/src/db.ts");
  const {useAppStore}=await import("/src/store.ts");
  const {FIXED_CARD_SCREEN_SCALE,dateToAxisX}=await import("/src/features/timeline/coords.ts");
  const key="fixedCardHorizontalAlignmentVersion";
  if(await db.settings.get(key)) throw Error("Unexpected fixture alignment state");
  const {zoom}=(await db.settings.get("timelineCameraV3")).value;
  const original=await db.events.toArray();
  const expected=original.map(row=>({...row,x:dateToAxisX(row.date)-(row.width*FIXED_CARD_SCREEN_SCALE)/(2*zoom)}));
  const aligned=expected.filter((row,i)=>row.x!==original[i].x).length;
  const start=performance.now();
  await useAppStore.getState().initialize();
  const durationMs=performance.now()-start;
  if(!useAppStore.getState().ready || (await db.settings.get(key))?.value!==2) throw Error("Fixture startup incomplete");
  const actual=await db.events.toArray();
  if(!aligned || JSON.stringify(actual)!==JSON.stringify(expected))
    throw Error("Unexpected event mutation during initial card alignment");
  const bytes=new TextEncoder().encode(JSON.stringify(expected));
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  return {aligned,version:2,durationMs,expected:{count:expected.length,sha256}};
}

async function integrity() {
  const {db}=await import("/src/db.ts");
  const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const data={};
  for(const key of ["events","timelineEvents","timelines","assets","assetRefs"]) {
    const rows=await db[key].toArray();
    data[key]={count:rows.length,sha256:await hash(new TextEncoder().encode(JSON.stringify(rows)))};
  }
  data.files=[];
  for(const {id,blob} of await db.blobs.toArray()) data.files.push([id,blob.size,await hash(await blob.arrayBuffer())]);
  return data;
}

function instrument() {
  let phase="cold",liveBytes=0,decodes=0;
  const live=new Map(),loads=new Set(),ids=new WeakMap(),reads={},frames={};
  const peak={urls:0,urlBytes:0,heap:0,imagesLoading:0,explicitDecodes:0,cards:0};
  const meter=()=>reads[phase]??=( {blobRows:0,blobBytes:0,unlinked:0,eventRows:0,assetRows:0,urlsCreated:0,urlsRevoked:0,operations:{}} );
  for(const proto of [IDBObjectStore.prototype,IDBIndex.prototype]) {
    for(const method of ["get","getAll","getAllRecords","openCursor"]) {
      const original=proto[method];
      if(!original) continue;
      proto[method]=function(...args) {
        const table=this.objectStore?.name??this.name;
        const request=original.apply(this,args);
        if(!["blobs","assets","events"].includes(table)) return request;
        const bucket=meter(),op=table+"."+method;
        bucket.operations[op]=(bucket.operations[op]||0)+1;
        request.addEventListener("success",()=>{
          const result=request.result;
          if(!result) return;
          const rows=Array.isArray(result)?result:[result];
          if(table==="events") bucket.eventRows+=rows.length;
          if(table==="assets") bucket.assetRows+=rows.length;
          if(table==="blobs") for(const row of rows) {
            const file=row?.blob?row:row?.value;
            if(!file?.blob) continue;
            ids.set(file.blob,file.id);
            bucket.blobRows++;bucket.blobBytes+=file.blob.size;
            // Odd-numbered fixtures have no cover or membership.
            if(Number(file.id.split("_").at(-1))%2===1) bucket.unlinked++;
          }
        });
        return request;
      };
    }
  }
  const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
  URL.createObjectURL=function(blob){
    const url=create.call(URL,blob),size=blob.size||0;
    live.set(url,{size,id:ids.get(blob)});liveBytes+=size;
    peak.urls=Math.max(peak.urls,live.size);peak.urlBytes=Math.max(peak.urlBytes,liveBytes);
    meter().urlsCreated++;return url;
  };
  URL.revokeObjectURL=function(url){
    liveBytes-=live.get(url)?.size??0;
    if(live.delete(url)) meter().urlsRevoked++;
    return revoke.call(URL,url);
  };
  const decode=HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode=function(){
    peak.explicitDecodes=Math.max(peak.explicitDecodes,++decodes);
    return decode.call(this).finally(()=>decodes--);
  };
  const perf=window.scale={reads,frames,peak,first:null,errors:0};
  const finish=e=>{if(loads.delete(e.target)&&e.type==="error") perf.errors++;};
  document.addEventListener("load",finish,true);
  document.addEventListener("error",finish,true);
  new MutationObserver(changes=>{
    for(const change of changes) {
      const img=change.target;
      if(img.tagName==="IMG"&&img.src.startsWith("blob:")&&!img.complete) loads.add(img);
    }
    peak.imagesLoading=Math.max(peak.imagesLoading,loads.size);
  }).observe(document,{subtree:true,attributes:true,attributeFilter:["src"]});
  let last;
  function sample(t) {
    const count=document.querySelectorAll("[data-story-first]").length;
    if(perf.first===null && count && document.querySelector("[data-story-viewport]").clientWidth>0)
      requestAnimationFrame(()=>{perf.first??=performance.now();});
    peak.cards=Math.max(peak.cards,count);
    peak.heap=Math.max(peak.heap,performance.memory.usedJSHeapSize);
    if(last && phase!=="idle") (frames[phase]??=[]).push(t-last);
    last=t;
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  perf.phase=p=>{phase=p;last=undefined;meter();};
  perf.snapshot=async()=>({
    heap:performance.memory.usedJSHeapSize,storage:(await navigator.storage.estimate()).usage,
    dom:document.querySelectorAll("*").length,urls:live.size,urlBytes:liveBytes,
    unlinkedUrls:[...live.values()].filter(x=>x.id&&Number(x.id.split("_").at(-1))%2===1).length,
    images:document.querySelectorAll("[data-story-viewport] img").length,...window.frameState(),
  });
  window.frameState=()=>{
    const v=document.querySelector("[data-story-viewport]");
    if(!v) return {};
    const box=v.getBoundingClientRect(),center=+v.dataset.center,zoom=+v.dataset.zoom;
    const cards=[...v.querySelectorAll("[data-story-first]")];
    const anchors=v.querySelectorAll("[data-story-anchor]");
    if(cards.length!==anchors.length || cards.length>2*(Math.ceil(box.width/265)+2)) throw Error("Unbounded card count");
    let total=0;
    for(const card of cards) {
      const rect=card.getBoundingClientRect(),id=card.dataset.storyFirst;
      const anchor=v.querySelector('[data-story-anchor="'+id+'"]');
      const cx=+anchor.getAttribute("cx");
      if(rect.right<box.left-7 || rect.left>box.right+7 || Math.abs(cx-(rect.left+rect.width/2-box.left))>1)
        throw Error("Card outside projection buffer or detached from anchor: "+id);
      total+=Number(card.dataset.storyGroup??1);
    }
    return {center,zoom,cards:cards.length,total,width:box.width,viewportDom:v.querySelectorAll("*").length,
      focused:document.querySelector("[data-story-current]")?.dataset.storyCurrent};
  };
}

// Independent index probe. It is intentionally separate from the application's measured viewport path.
async function queryWindow() {
  const {db}=await import("/src/db.ts");
  const ms=[];
  let records;
  for(let i=0;i<12;i++) {
    const start=performance.now();
    const rows=await db.events.where("date").between("2050-01-01","2050-12-31",true,true).toArray();
    ms.push(performance.now()-start);
    if(!rows.length||rows.some(e=>e.date.slice(0,4)!=="2050")||(records!==undefined&&records!==rows.length))
      throw Error("Incorrect 2050 index window");
    records=rows.length;
  }
  return {ms,records};
}

const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))));
function summary(times) {
  const sorted=times.slice().sort((a,b)=>a-b);
  return {samples:times.length,p50:sorted[Math.ceil(times.length*.5)-1],p95:sorted[Math.ceil(times.length*.95)-1],max:sorted.at(-1)};
}
async function measure({send,js},result) {
  const fixture=result.fixture;
  await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+instrument.toString()+")()"});
  await send("Page.navigate",{url:origin+"/timeline?memory=1&line=scale_line"});
  try {
    result.firstUsableMs=await wait(async()=>{
      const probe=await js(()=>({
        ready:document.readyState,measuring:!!window.scale,first:window.scale?.first,route:location.pathname,
        viewport:!!document.querySelector("[data-story-viewport]"),
      }));
      if(probe.ready==="complete"&&probe.route==="/timeline"&&!probe.measuring) throw Error("Instrumentation unavailable");
      if(report.errors.length) throw Error(report.errors.at(-1));
      return probe.first;
    },"rendered story timeline",90000);
  } catch(e) {
    result.startFailure=await js(()=>({ready:document.readyState,measuring:!!window.scale,
      route:location.pathname,counts:window.scale?.reads,state:document.body?.innerText.slice(0,320)}));
    console.error(result.startFailure);
    throw e;
  }
  const snapshot=()=>js(()=>scale.snapshot());
  result.cold=await snapshot();
  assert.equal(result.cold.total,fixture.events,"fit must include all timeline members");
  assert.equal(await js(()=>document.querySelector("[data-story-count]").textContent),
    "共 "+fixture.events+" 件 · 显示 "+fixture.events+" · 不可用 0");
  console.log(result.name,"first usable",result.firstUsableMs,"cards",result.cold.cards);
  save();
  const phase=p=>js(p=>scale.phase(p),p);
  await phase("queryProbe");
  const query=await js(queryWindow);
  result.indexProbe={...summary(query.ms),records:query.records};
  await phase("idle");
  const rect=await js(()=>{
    const r=document.querySelector("[data-story-viewport]").getBoundingClientRect();
    return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};
  });
  const mouse=(type,x)=>send("Input.dispatchMouseEvent",{type,x,y:rect.y,button:"left",buttons:type==="mouseReleased"?0:1,clickCount:1});
  async function stage(name,run) {
    await phase(name);
    const start=performance.now();
    await run();
    await js(frames);
    const durationMs=performance.now()-start;
    await phase("idle");
    result[name]={durationMs,...await snapshot()};
    save();
  }
  await stage("zoom",async()=>{
    for(let i=0;i<24;i++) {
      await send("Input.dispatchMouseEvent",{type:"mouseWheel",...rect,deltaX:0,deltaY:-130});
      await sleep(16);
    }
  });
  assert.ok(result.zoom.zoom>result.cold.zoom*100,"wheel failed to reach detail scale");
  await stage("drag",async()=>{
    await mouse("mousePressed",rect.x);
    for(let i=1;i<=36;i++) { await mouse("mouseMoved",rect.x+i*8);await sleep(16); }
    await mouse("mouseReleased",rect.x+288);
  });
  assert.ok((result.zoom.center-result.drag.center)*result.drag.zoom>250,"drag lost input");
  const jumps=[];
  await stage("jumps",async()=>{
    for(const date of fixture.targets) {
      const ms=await js(async date=>{
        const {dateToAxisX}=await import("/src/features/timeline/coords.ts");
        const input=document.querySelector("[data-story-date]"),start=performance.now();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,date);
        input.dispatchEvent(new Event("input",{bubbles:true}));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const state=frameState();
        if(Math.abs(state.center-dateToAxisX(date))*state.zoom>1||!state.cards)
          throw Error("Jump lost target "+date+" "+JSON.stringify(state));
        return performance.now()-start;
      },date);
      jumps.push(ms);
    }
  });
  result.jumpLatency=summary(jumps);
  assert.equal(result.jumps.focused,"scale_event_"+String(fixture.events-1).padStart(6,"0"));
  await stage("fit",()=>js(()=>document.querySelector("[data-story-zoom=fit]").click()));
  assert.equal(result.fit.total,fixture.events);
  if(fixture.metadata) {
    await wait(()=>js(()=>[...document.querySelectorAll("[data-story-viewport] img")].some(e=>e.complete&&e.naturalWidth>0)),"image preview");
    for(const p of ["refresh1","refresh2"]) {
      await stage(p,()=>js(async()=>{
        const url=performance.getEntriesByType("resource").map(r=>r.name).find(u=>new URL(u).pathname==="/src/store.ts");
        const store=(await import(url)).useAppStore;
        if(!store.getState().ready) throw Error("Wrong store instance");
        await store.getState().refreshMarket();
      }));
    }
    await stage("leave",async()=>{
      await js(()=>document.querySelector('[aria-label="返回资料库"]').click());
      await wait(()=>js(()=>location.pathname==="/library"&&!document.querySelector("[data-story-viewport]")),"leave timeline");
    });
  }
  const samples=await js(()=>({reads:scale.reads,peak:scale.peak,frames:scale.frames,imageErrors:scale.errors}));
  result.reads=samples.reads;
  result.peak=samples.peak;
  result.peak.storage=Math.max(...Object.values(result).map(v=>v?.storage||0));
  result.frameTimes=Object.fromEntries(Object.entries(samples.frames).map(([k,v])=>[k,summary(v)]));
  const actions=["zoom","drag","jumps","fit"];
  result.interactionFrames=summary(actions.flatMap(p=>samples.frames[p]??[]));
  result.interactionBlobRows=actions.reduce((sum,p)=>sum+samples.reads[p].blobRows,0);
  result.after=await js(integrity);
  save();
  assert.deepEqual(result.after,result.before,"Source metadata, membership or original bytes changed");
  assert.equal(samples.imageErrors,0,"Failed image load");
  assert.ok(result.interactionFrames.samples>30,"Frame sampling interrupted");
  assert.ok(result.peak.cards<=2*(Math.ceil(result.cold.width/265)+2),"Viewport exceeded its card budget");
  assert.equal(result.interactionBlobRows,0,"Originals read during gestures");
  if(fixture.metadata) {
    assert.ok(result.refresh2.urls<=result.refresh1.urls && result.leave.urls<=result.refresh2.urls,"URL leases grew");
    result.offscreenCost={coldUnlinkedReads:result.reads.cold.unlinked,refreshUnlinkedReads:result.reads.refresh2.unlinked,
      activeAfterLeave:result.leave.urls};
  }
}

async function main() {
  console.log(out);
  const page=await fetch(origin+"/timeline",{redirect:"error",signal:AbortSignal.timeout(10000)});
  assert.ok(page.ok && (await page.text()).includes("/src/main.tsx"),"Expected an isolated local Vite preview");
  for(const name of selected) {
    const profile=fs.mkdtempSync(path.join(out,"scale-profile-"));
    const result={name};
    report.scenarios.push(result);
    try {
      await browser(profile,true,async({send,js})=>{
        await send("Page.navigate",{url:origin+"/__scale_fixture__"});
        await wait(()=>js(()=>document.title==="scale fixture"),"local fixture origin");
        result.fixture=await js(seedFixture,cases[name],name==="media");
        result.seeded=await js(integrity);
        result.alignment=await js(initializeFixture);
        result.before=await js(integrity);
        assert.notEqual(result.before.events.sha256,result.seeded.events.sha256);
        assert.equal(result.before.events.count,result.seeded.events.count);
        assert.deepEqual({...result.seeded,events:result.alignment.expected},result.before,
          "Membership, assets or file bytes changed while aligning legacy positions");
        assert.equal(result.before.events.count,cases[name]+result.fixture.existingEvents);
        assert.equal(result.before.timelineEvents.count,cases[name]);
        assert.equal(result.before.assets.count,result.fixture.metadata);
        assert.equal(result.before.files.length,result.fixture.blobSizes.length);
      });
      console.log(name,"seeded",result.fixture.seedWriteMs);
      save();
      await browser(profile,false,client=>measure(client,result));
      result.passed=true;
      console.log(name,"frames",result.interactionFrames,"gesture blob reads",result.interactionBlobRows,result.offscreenCost??"");
    } catch(e) {
      result.passed=false;
      result.error=e.stack;
      console.error(name,result.error);
    } finally {
      save();
      if(path.dirname(profile)===out&&path.basename(profile).startsWith("scale-profile-"))
        await fs.promises.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:250});
    }
  }
}
main().catch(e=>{report.errors.push(e.stack);console.error(e);}).finally(()=>{
  report.exitCode=process.exitCode=report.errors.length || report.scenarios.some(s=>!s.passed)?1:0;
  report.completed=new Date().toISOString();
  console.log("T18",report.scenarios.map(s=>[s.name,s.passed]),report.errors,report.exitCode);
  save();
});
