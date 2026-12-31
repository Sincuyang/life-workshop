// Run on an isolated Vite port with the project's fresh-profile browser runner.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && +process.env.LW_TEST_PORT !== 5173);
const reference = process.env.LW_REFERENCE === "1";
async function run({navigate, js, send, click, shot, errors, snapshot}) {
  await send("Emulation.setFocusEmulationEnabled", {enabled:true});
  const size = async (width,height) => {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<1000});
    await sleep(220);
  };
  const wait = exp => until(()=>js(exp),exp);
  await navigate("/timeline?mode=showcase&layout=free");
  await wait("!!document.querySelector('[data-open-replay]')");
  await js(`(async()=>{
    const url=performance.getEntriesByType('resource').map(e=>e.name).find(n=>n.includes('/src/store.ts'));
    const store=(await import(url)).useAppStore;
    const {db}=await import('/src/db.ts');
    const s=store.getState(), seed=s.events.find(e=>e.collectionId===s.activeCollectionId);
    const pictures=s.events.map(e=>e.mockImage).filter(Boolean);
    if (!pictures.length) throw Error("fixture needs sample photos");
    window.recallStore=store;
    const events=['海风穿过松林','暮色里的小船','一封写给春天的信'].map((title,i)=>({...seed,
      id:'recall-test-'+i,title,date:'2024-03-0'+(i+1),occurrenceStatus:'occurred',archivePolicy:'memory',
      eventType:'normal',contentType:'mixed',mockImage:i===2?undefined:pictures[i%pictures.length],
      description:'傍晚的光落在水面，远处的山慢慢安静下来。',coverAssetId:undefined}));
    await db.events.bulkAdd(events);
    store.setState({events,importantEvents:[],assetRefs:[],assets:[],assetUrls:{}});
    window.box=q=>{const r=document.querySelector(q)?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(Math.round)};
    window.player=()=>document.querySelector('[data-replay]');
  })()`);
  await sleep(250);
  const original=await snapshot();
  await click("[data-open-replay]");
  await wait("!!document.querySelector('[data-replay-stage]')");
  const measure=async label=>{
    const rects=await js("['.rp-stage','.rp-gallery','.rp-copy','[data-replay-play]'].map(box)");
    console.log(label,JSON.stringify(rects));
    return rects;
  };
  const fold="[data-replay-controls]", play="[data-replay-play]";
  async function tap(q) {
    const [x,y,width,height]=await js("box("+JSON.stringify(q)+")");
    assert.ok(width>=44 && height>=44,q+" size");
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await sleep(150);
  }
  const checkControls=async folded=>{
    await wait("player().dataset.controls==='"+(folded?"folded":"open")+"'");
    await sleep(140);
    assert.ok(await js(`['[data-replay-controls]','[data-replay-play]'].every(q=>{
      const [x,y,w,h]=box(q),el=document.querySelector(q);
      return w>=44&&h>=44&&x>=0&&y>=0&&x+w<=innerWidth+1&&y+h<=innerHeight+1&&el.contains(document.elementFromPoint(x+w/2,y+h/2));
    })`),"transport should be reachable");
  };
  for(const [w,h] of [[390,844],[844,390],[820,1024],[1366,768],[320,568],[667,375],[568,320],[1024,820],[932,430]]){
    await size(w,h);
    await measure(w);
    if(w===390||w===844)await shot(String(w));
    if(reference)continue;
    await checkControls(false);
    await click(fold);
    await checkControls(true);
    const [,gallery,caption,transport]=await measure("folded "+w);
    if(w===390||w===844||w===320)await shot("folded-"+w);
    assert.ok(gallery[2]>=w-1&&gallery[3]>=h-65);
    assert.ok(caption[0]+caption[2]<=transport[0]+1);
    assert.ok(await js("box('.rp-read')[0]+box('.rp-read')[2]<=box('[data-replay-fit]')[0]+1"));
    if(w===390){
      const media=()=>js("getComputedStyle(document.querySelector('.rp-gallery img')).objectFit");
      const initial=await media();
      await tap("[data-replay-fit]");
      assert.equal(await media(),initial==="cover"?"contain":"cover");
      await tap("[data-replay-fit]");
      assert.equal(await media(),initial);
    }
    await click(fold);
    await checkControls(false);
  }
  if(reference)return;
  await size(844,390);
  await tap(play);
  await checkControls(true);
  await shot("playing");
  assert.equal(await js("player().dataset.playing"),"true");
  await tap(fold);
  await checkControls(false);
  await sleep(2750);
  await checkControls(false);
  await click(play);
  await checkControls(false);
  assert.equal(await js("player().dataset.playing"),"false");
  await tap(play);
  await checkControls(true);
  await size(390,844);
  await tap(play);
  await checkControls(false);
  assert.equal(await js("player().dataset.playing"),"false");
  const hKey=()=>send("Input.dispatchKeyEvent",{type:"keyDown",key:"h",code:"KeyH"});
  await hKey();
  await checkControls(true);
  await hKey();
  await checkControls(false);
  await size(844,390);
  for(const m of ["bottom","center","single","wall"]){
    await click("[data-replay-mode="+m+"]");
    await wait("document.querySelector('.rp-stage').dataset.layout==='"+m+"'");
    await click(fold);
    await checkControls(true);
    const [stage]=await measure(m);
    if(m==="wall")await shot("wall-folded");
    assert.ok(stage[2]===844&&stage[3]>=335);
    await click(fold);
    await checkControls(false);
  }
  await click('[data-replay-close]');
  await wait("!player()");
  assert.ok((await snapshot())===original,"view options must not write to the library");
  await js("recallStore.setState({events:[]})");
  await size(390,844);
  await click("[data-open-replay]");
  await wait("!!document.querySelector('.rp-empty')");
  await shot("empty");
  assert.equal(await js("!!document.querySelector('[data-replay-controls]')"),false);
  assert.equal(await js("document.querySelector('[data-replay-play]').disabled"),true);
  assert.deepEqual(errors.filter(Boolean),[]);
  console.log("PASS recall controls, image fit, touch, keyboard, rotation, empty state and source integrity");
}
browser(390,844,true,(reference?"before":"after")+"-recall",run).catch(e=>{console.error(e);process.exitCode=1;});
