// Node 20: node --experimental-websocket scripts/studio-smoke.cjs [baseline]
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const {spawn}=require("node:child_process");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),assert=require("node:assert/strict");
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"lw-studio-"));
const baseline=process.argv[2]==="baseline";
const expanded=process.argv[2]==="spaces";
const dir=path.join("artifacts/visual",baseline?"studio-before":expanded?"studio-spaces":"studio-after");
fs.mkdirSync(dir,{recursive:true});
const edge=spawn(process.env.EDGE_PATH||"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",[
 "--headless=new","--disable-gpu","--no-first-run","--lang=zh-CN","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"
],{windowsHide:true,stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
 for(let i=0;i<120;i++){const result=await fn();if(result)return result;await sleep(80)}
 throw Error("Timeout "+fn);
}
async function run(){
 const file=path.join(profile,"DevToolsActivePort");
 await until(()=>fs.existsSync(file));
 const port=Number(fs.readFileSync(file,"utf8").split("\n")[0]);
 const tab=(await (await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page");
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let id=0;
 const pending=new Map(),errors=[];
 ws.onmessage=({data})=>{
  const result=JSON.parse(data);
  if(result.method==="Runtime.exceptionThrown")errors.push(result.params.exceptionDetails.exception?.description);
  if(result.id){pending.get(result.id)?.(result);pending.delete(result.id)}
 };
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("CDP timeout "+method+" "+(params.expression??"").slice(0,110))),75000);
  pending.set(++id,r=>{clearTimeout(timer);r.error?reject(Error(r.error.message)):resolve(r.result)});
  ws.send(JSON.stringify({id,method,params}));
 });
 const js=async expression=>{
  const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||expression);
  return r.result.value;
 };
 const size=async(width,height,mobile=false)=>{
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
  await send("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await sleep(200);
 };
 const shot=async name=>{
  await sleep(250);
  const started=Date.now();
  let result;
  try{result=await send("Page.captureScreenshot",{format:"png"})}catch(error){throw Error("Screenshot "+name+" failed after "+(Date.now()-started)+"ms: "+(error.message||error))}
  const {data}=result;
  fs.writeFileSync(path.join(dir,name+".png"),Buffer.from(data,"base64"));
 };
 const wait=selector=>until(()=>js("!!document.querySelector("+JSON.stringify(selector)+")"));
 try{
  await send("Runtime.enable");
  await send("Emulation.setTimezoneOverride",{timezoneId:"Asia/Shanghai"});
  await size(1440,900);
  await send("Page.navigate",{url:appOrigin + "/studio"});
  await wait(".boards");
  await shot("lobby-1440");
  await size(390,844,true);
  await shot("lobby-390");
  if(baseline)return;
  const click=async selector=>{await wait(selector);await js("document.querySelector("+JSON.stringify(selector)+").click()");await sleep(85)};
  const button=async (text,scope=".studio")=>{
   const found=await js(`(()=>{const b=[...document.querySelectorAll('${scope} button')].find(b=>b.innerText.trim()===${JSON.stringify(text)}&&!b.disabled);if(b)b.click();return !!b})()`);
   assert(found,"Missing button "+text+" in "+scope);
   await sleep(90);
  };
  const set=async (selector,value)=>{
   await js(`(()=>{const input=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event("input",{bubbles:true}))})()`);
   await sleep(80);
  };
  const point=async selector=>js(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  const mouse=(type,p)=>send("Input.dispatchMouseEvent",{...p,type,button:"left",clickCount:1,buttons:type==="mouseReleased"?0:1});
  const press=async (selector,delta)=>{
   const at=await point(selector);
   await mouse("mousePressed",at);
   if(delta){await sleep(25);for(let i=1;i<=4;i++){await mouse("mouseMoved",{x:at.x+delta.x*i/4,y:at.y+delta.y*i/4});await sleep(20)}}
   await mouse("mouseReleased",delta?{x:at.x+delta.x,y:at.y+delta.y}:at);
   await sleep(140);
  };
  const count=selector=>js("document.querySelectorAll("+JSON.stringify(selector)+").length");
  const fitPage=async()=>assert(await js("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('.studio.editor,.studio footer,.topic-create')].every(el=>el.scrollWidth<=el.clientWidth+1)"));
  const reload=async()=>{await sleep(200);await send("Page.reload");await sleep(600);await wait("[data-scene]");await sleep(150)};
  if(expanded){
   await require("./creative-checks.cjs")({js,click,button,set,point,press,mouse,count,fitPage,reload,wait,until,size,shot,sleep,send});
   assert.deepEqual(errors,[]);
   console.log("Creative checks passed");return;
  }
  await send("Page.reload");await sleep(700);
  await click(".new-topic");
  assert.equal(await count(".topic-types button"),12);
  await shot("topics-390");
  await click(".topic-types button");
  await set(".topic-create form input","旅行回归");
  await set(".topic-dates label:first-child input","2027-01-10");
  await set(".topic-dates label:nth-child(2) input","2027-01-15");
  await shot("wizard-390");await fitPage();
  await click(".topic-create .next");
  await wait("[data-topic-axis]");await sleep(200);
  assert.equal(await count("[data-topic-tick]"),5);
  await fitPage();await shot("trip-390");
  const boardUrl=await js("location.href");
  assert(boardUrl.includes("?board="));
  await button("人生时间线");await click(".pin-board button");
  await wait("[data-timeline-page]");await sleep(500);
  if(!await count("[data-vertical-event]"))await button("竖向排列","body");
  await wait("[data-vertical-event]");
  const eventId=await js('new URLSearchParams(location.search).get("studioCard")');
  assert(eventId);await sleep(500);await shot("vertical-390");
  await click('[data-vertical-event="'+eventId+'"]');
  await wait("[data-topic-axis]");assert.equal(await js("location.href"),boardUrl);
  await reload();
  assert.equal(await count("[data-leaf]"),5);
  console.log("Dated preset and vertical return passed");
  await size(1440,900);
  await reload();
  await shot("trip-1440");
  await button("人生时间线");await click(".pin-board button");
  await wait("[data-timeline-page]");await sleep(350);
  if(await count("[data-vertical-event]"))await button("横向排列","body");
  await wait("[data-timeline-viewport]");await sleep(500);
  await send("Page.reload");await sleep(1000);
  const summary='[data-event-card="'+eventId+'"]';
  await wait(summary);await sleep(500);await shot("horizontal-1440");
  assert.equal(await js('document.querySelectorAll("[data-event-card]").length>0'),true);
  await press(summary);await wait("[data-topic-axis]");
  assert.equal(await js("location.href"),boardUrl);
  console.log("Horizontal return passed");
  await button("‹ 作品");
  await click(".new-topic");await click(".topic-types button:nth-child(2)");
  await set(".topic-dates input","作品顺序");
  await click(".topic-create .next");await wait("[data-topic-axis]");await sleep(200);
  await press('[aria-label="城市夜景"]');await button("后移一站");
  assert.equal(await js('document.querySelector("[data-leaf]").ariaLabel'),"海边摄影");
  await button("布局");await button("隐藏刻度");await button("完成");
  await reload();assert.equal(await count("[data-topic-tick]"),0);
  await shot("custom-1440");
  console.log("Custom order and tick visibility passed");
  await button("‹ 作品");await click(".new-topic");await click(".topic-types button:last-child");await click(".topic-create .next");
  await wait("[data-scene]");await sleep(250);
  assert.equal(await count("[data-leaf]"),0);
  await button("插入");await button("文本框","aside");await set('[aria-label="标题"]',"第一张");
  await button("完成");await press('[data-kind="text"]',{x:-230,y:-100});
  await button("插入");await button("✨","aside");await button("多选");
  await press('[data-kind="text"]');assert.equal(await count('[data-leaf][aria-pressed=true]'),2);
  await button("连接");await button("组合");await button("复制");await button("粘贴");
  assert.equal(await count("[data-wire]"),2);
  assert.equal(await count("[data-leaf]"),4);
  await button("结束多选 2");
  const textBefore=await point('[data-kind="text"]'),starBefore=await point('[data-kind="sticker"]');
  await press('[data-kind="text"]',{x:-65,y:-80});
  const textAfter=await point('[data-kind="text"]'),starAfter=await point('[data-kind="sticker"]');
  assert(Math.abs(textAfter.x-textBefore.x+65)<1&&Math.abs(starAfter.y-starBefore.y+80)<1);
  await button("撤销");await button("插入");await button("手绘箭头");
  await press("[data-scene]",{x:148,y:130});
  await wait('[data-kind="arrow"]');
  await shot("free-1440");await reload();
  assert.equal(await count("[data-wire]"),2);
  assert.equal(await count("[data-leaf]"),5);
  console.log("Free canvas, group, clipboard, links, arrow and refresh passed");
  await button("插入");await button("照片","aside");
  const media=selector=>js(`(async()=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext("2d");
    ctx.fillStyle='#6D77BF';ctx.fillRect(0,0,180,150);
    ctx.fillStyle='#FAAC44';ctx.fillRect(180,0,120,150);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    const input=document.querySelector('${selector}'),dt=new DataTransfer();
    dt.items.add(new File([blob],"test.png",{type:"image/png"}));input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));
  })()`);
  await media('input[aria-label="添加照片"]');
  await wait(".leaf.photo img");
  await click(".leaf-settings details summary");
  await set('[aria-label="裁剪左"]',"20");await set('[aria-label="旋转"]',"45");
  await set('.leaf-settings input[step=".05"][min="0"]',"0.6");
  await button("置顶","aside");await button("锁定","aside");await button("完成");
  await button("主题");await media('input[aria-label="背景图片"]');await sleep(450);
  await reload();
  assert(await js('document.querySelector(".scene").style.backgroundImage.includes("data:image/")'));
  assert(await js('document.querySelector(".leaf.photo").style.transform.includes("45deg")'));
  assert.equal(await js('document.querySelector(".leaf.photo").style.opacity'),"0.6");
  assert.equal(await js('document.querySelector(".leaf.photo img").style.left'),"-25%");
  const locked=await point(".leaf.photo");
  await press(".leaf.photo",{x:105,y:85});
  assert.deepEqual(await point(".leaf.photo"),locked);
  await button("主题");await button("移除背景","aside");await button("完成");
  console.log("Image upload, crop, rotation, background, opacity and lock passed");
  await button("插入");await button("视频","aside");
  await js(`(async()=>{
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   const stream=canvas.captureStream(10),recorder=new MediaRecorder(stream,{mimeType:"video/webm"});
   const result=new Promise(resolve=>recorder.ondataavailable=e=>resolve(e.data));
   recorder.start();ctx.fillStyle="#148775";ctx.fillRect(0,0,300,150);
   await new Promise(resolve=>setTimeout(resolve,300));recorder.stop();
   const dt=new DataTransfer();dt.items.add(new File([await result],"test.webm",{type:"video/webm"}));
   stream.getTracks().forEach(t=>t.stop());
   const input=document.querySelector('input[accept^="video"]');
   input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));
  })()`);
  await wait("aside video");
  await until(()=>js("document.querySelector('aside video').readyState>=1"));
  await button("完成");await reload();
  assert(await js("document.querySelector('.scene').innerText.includes('▶ 视频')"));
  console.log("Synthetic WebM metadata and reload passed");
  for(const [w,h] of [[844,390],[767,850],[768,850],[1024,768],[390,844]]){
   await size(w,h,w<900);await fitPage();
  }
  await reload();await button("插入");await shot("insert-390");await button("完成");
  const touch=(type,touchPoints)=>send("Input.dispatchTouchEvent",{type,touchPoints});
  const before=await js("document.querySelector('.camera').innerText");
  await touch("touchStart",[{x:100,y:220,id:1},{x:220,y:220,id:2}]);
  await touch("touchMove",[{x:65,y:230,id:1},{x:265,y:230,id:2}]);await sleep(100);
  await touch("touchEnd",[]);await sleep(250);
  assert.notEqual(await js("document.querySelector('.camera').innerText"),before);
  await button("‹ 作品");await click('[aria-label="切换主题"]');
  await click(".new-topic");await shot("topics-dark-390");
  await click(".topic-types button");await click(".topic-modes button:last-child");
  await click(".topic-create .next");await wait(".leaf.topic-note");await fitPage();
  await shot("preset-dark-390");
  await size(1440,900);await reload();
  await shot("preset-dark-1440");
  await button("蓝图");await button("导入为新画布","aside");
  await wait(".leaf.topic-note");
  assert.equal(await count("[data-leaf]"),7);
  await button("‹ 作品");await wait(".work");
  assert.equal(await count(".work"),5);
  console.log("Touch zoom, viewport widths, free preset and blueprint copy passed");
  await click(".new-topic");await click(".topic-types button:last-child");await click(".topic-create .next");await wait("[data-scene]");
  await button("插入");await button("文本框","aside");await set('[aria-label="标题"]',"上限哨兵");
  const rowLength=()=>js(`(async()=>{const {db}=await import('/src/db.ts');const {useAppStore}=await import('/src/store.ts');const row=await db.settings.get('studio.v1.'+useAppStore.getState().activeCollectionId);return JSON.stringify(row).length})()`);
  await until(()=>js(`(async()=>{const {db}=await import('/src/db.ts');const {useAppStore}=await import('/src/store.ts');const row=await db.settings.get('studio.v1.'+useAppStore.getState().activeCollectionId);return row?.value?.some(p=>p.cards?.some(c=>c.title==="上限哨兵"))})()`));
  const beforeLimit=await rowLength();
  assert(beforeLimit<5000000,"Guard fixture must start below the sync limit");
  await js(`(()=>{const input=document.querySelector('[aria-label="标题"]');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,"x".repeat(5000000));input.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await sleep(350);
  const notice=await js(`document.querySelector('[role="status"]')?.innerText??""`);
  assert(notice.includes("未保存"),"Expected the save-blocked notice, got: "+notice);
  assert.equal(await js(`document.querySelector('[aria-label="标题"]').value`),"上限哨兵");
  assert.equal(await rowLength(),beforeLimit);
  console.log("Studio payload limit guard passed");
  assert.deepEqual(errors,[]);
  console.log("Studio smoke passed");
 }catch(error){
  await shot("failure");console.error(await js("document.body.innerText.slice(-450)"));throw error;
 }finally{
  if(errors.length)console.error(errors);
  await send("Browser.close").catch(()=>{});
  ws.close();
 }
}
run().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{
 await sleep(650);
 if(edge.exitCode===null)edge.kill();
 if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith("lw-studio-")){
  try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3})}catch{console.warn("Temporary Edge profile still in use")}
 }
});
