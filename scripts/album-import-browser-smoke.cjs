// Run against a local Vite build using the existing fresh-profile browser harness.
const assert = require("node:assert/strict");
const {browser, until, sleep} = require("./explore-persistence-browser-smoke.cjs");

browser(390,844,true,"album-import", async ({send,js,navigate,click,fill,shot})=>{
  const wait = s => until(()=>js("!!document.querySelector("+JSON.stringify(s)+")"),s);
  const value = s => js("document.querySelector("+JSON.stringify(s)+").value");
  const data = expression => js("(async()=>{const {db}=await import('/src/db.ts');return "+expression+"})()");
  const counts = () => data("Promise.all([db.assets.count(),db.blobs.count(),db.events.count(),db.albumAssets.count(),db.assetRefs.count()])");
  const delta = (before,after) => after.map((v,i)=>v-before[i]);
  const album = "/library?section=albums";
  const resize = async (width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1,screenWidth:width,screenHeight:height});
    await sleep(250);
  };
  const choose = names=>js(`(async()=>{
    const input=document.querySelector('[data-album-file]');
    const dt=new DataTransfer(), canvas=document.createElement('canvas');
    canvas.width=64;canvas.height=48;const ctx=canvas.getContext('2d');
    for (const name of ${JSON.stringify(names)}) {
      ctx.fillStyle=name.startsWith('sea')?'#578ecc':name.startsWith('snow')?'#acaed4':name==='missing-type.png'?'#15ab98':'#af584c';ctx.fillRect(0,0,64,48);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const parts=name==='empty.png'?[]:name==='unknown.png'?['not an image']:[blob];
      dt.items.add(new File(parts,name,{type:['unknown.png','missing-type.png'].includes(name)?'':'image/png'}));
    }
    input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    return input.value;
  })()`);
  console.log((await send("Browser.getVersion")).product);
  await navigate(album);
  await wait("[data-album-create]");
  await click("[data-album-create]");await wait("[data-album-name]");
  await fill("[data-album-name]","冬日旅行");await click("[data-album-save]");
  await wait("[data-album-import]");
  const albumId = await js("document.querySelector('[data-album-detail]').dataset.albumDetail");
  const reopen = async()=>{
    await navigate(album);await wait("[data-open-album='"+albumId+"']");await click("[data-open-album='"+albumId+"']");
    await wait("[data-album-import]");
  };
  const base = await counts();
  assert.deepEqual(await js("(()=>{const e=document.querySelector('[data-album-file]');return [e.type,e.accept,e.multiple,e.hasAttribute('capture')]})()"),["file","image/*",true,false]);
  await shot("empty");
  for(const [w,h] of [[320,660],[390,844],[844,390],[767,900],[768,1024],[1280,800]]){
    await resize(w,h);
    assert.ok(await js(`['[data-album-import]','[data-album-add]'].every(s=>{
      const b=document.querySelector(s), r=b.getBoundingClientRect();
      return r.width>=44 && r.height>=44 && r.x>=0 && r.right<=innerWidth+1 && b.scrollWidth<=b.clientWidth+1
    })`),"buttons at "+w);
  }
  await resize(390,844);
  await js("document.querySelector('[data-album-file]').addEventListener('click',e=>{e.preventDefault();window.pickerClicked=true},{once:true})");
  await click("[data-album-import]");assert.equal(await js("window.pickerClicked"),true);
  await choose([]);assert.deepEqual(await counts(),base);
  await choose(["unknown.png"]); await wait("[data-album-result] [role=alert]");
  assert.deepEqual(await counts(),base);
  assert.equal(await choose(["sea.png","sea-copy.png","light.png","empty.png"]),"");
  await wait("[data-album-show-timeline]");
  await until(()=>js("document.querySelectorAll('[data-album-asset]').length===2"),"two album photos");
  const result=await js("document.querySelector('[data-album-result]').innerText");
  assert.match(result,/新增 2/);assert.match(result,/复用 1/);assert.match(result,/未完成 1/);
  const ids=await js("Array.from(document.querySelectorAll('[data-album-asset]'),e=>e.dataset.albumAsset)");
  assert.deepEqual(delta(base,await counts()),[2,2,0,2,0]);
  await shot("result");
  await choose(["sea.png","light.png"]);
  await until(()=>js("document.querySelector('[data-album-result]')?.innerText.includes('复用 2')"),"repeat import");
  assert.deepEqual(delta(base,await counts()),[2,2,0,2,0]);
  await click("[data-album-show-timeline]");await wait("[data-album-date]");
  assert.equal(await value("[data-album-date]"),"");
  assert.ok(await js("document.querySelector('[data-album-event-save]').disabled"));
  await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await until(()=>js("!document.querySelector('[data-album-timeline]')"),"cancel timeline");
  assert.deepEqual(delta(base,await counts()),[2,2,0,2,0]);
  await click("[data-memory-section=all]");
  for(const id of ids) await wait("[data-asset-id='"+id+"']");
  await reopen();
  await click("[data-view-asset='"+ids[0]+"']");await wait("[data-album-photo-timeline]");await click("[data-album-photo-timeline]");
  await wait("[data-album-date]");await fill("[data-album-title]","冬日海边");await fill("[data-album-date]","2025-01-12");
  await resize(844,390);
  await js("document.querySelector('[data-album-event-save]').scrollIntoView({block:'center'})");
  assert.ok(await js("(()=>{const b=document.querySelector('[data-album-event-save]').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.right<=innerWidth})()"));
  await shot("landscape");
  await js("(()=>{const b=document.querySelector('[data-album-event-save]');b.click();b.click()})()");
  await wait("[data-album-locate]");
  const record = await data("db.events.filter(e=>e.title==='冬日海边').first()");
  assert.equal(record.occurrenceStatus,"occurred");assert.equal(record.date,"2025-01-12");
  assert.equal(record.coverAssetId,ids[0]);assert.deepEqual(delta(base,await counts()),[2,2,1,2,1]);
  await click("[data-album-locate]");
  await wait("[data-event-card='"+record.id+"'],[data-vertical-event='"+record.id+"']");
  await resize(390,844);await reopen();
  await choose(["sea.png","light.png"]);await wait("[data-album-show-timeline]");
  await click("[data-album-show-timeline]");await wait("[data-album-link]");
  await click("[data-timeline-photo='"+ids[0]+"']");
  await click("[data-album-link]");
  await js(`(()=>{const e=document.querySelector('[data-album-target]');e.value=${JSON.stringify(record.id)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  // A different tab changes the target while the dialog is open.
  await data("db.events.update("+JSON.stringify(record.id)+",{archivePolicy:'hidden'})");
  await until(()=>js("document.querySelector('[data-album-event-save]').disabled"),"hidden target disabled");
  assert.equal(await js(`Array.from(document.querySelector('[data-album-target]').options).some(o=>o.value===${JSON.stringify(record.id)})`),false);
  await click("[data-album-event-save]");
  assert.deepEqual(delta(base,await counts()),[2,2,1,2,1]);
  await data("db.events.update("+JSON.stringify(record.id)+",{archivePolicy:'memory'})");
  await until(()=>js("!document.querySelector('[data-album-event-save]').disabled"),"visible target restored");
  await click("[data-album-event-save]");await wait("[data-album-locate]");
  assert.deepEqual(delta(base,await counts()),[2,2,1,2,2]);
  const refs=await data("db.assetRefs.where('eventId').equals("+JSON.stringify(record.id)+").toArray()");
  assert.deepEqual(refs.map(r=>r.assetId).sort(),[...ids].sort());
  await reopen();
  await click("[data-view-asset='"+ids[1]+"']");await wait("[data-album-photo-timeline]");await click("[data-album-photo-timeline]");
  await wait("[data-album-existing]");await click("[data-album-group]");
  await wait("[data-story-new],[data-story-pick]");
  assert.deepEqual(await js("history.state.usr.selection"),[ids[1]]);
  assert.deepEqual(delta(base,await counts()),[2,2,1,2,2]);
  await reopen();
  // Fail the album transaction after the original has been written. Retry the link only.
  await js(`(async()=>{const {db}=await import('/src/db.ts');
    window.rejectMember=()=>{throw Error('album write rejected')};
    db.albumAssets.hook('creating',window.rejectMember);
  })()`);
  await choose(["snow.png"]);await wait("[data-album-retry]");
  assert.deepEqual(delta(base,await counts()),[3,3,1,2,2]);
  await data("db.albumAssets.hook('creating').unsubscribe(window.rejectMember)");
  await click("[data-album-retry]");await wait("[data-album-show-timeline]");
  assert.deepEqual(delta(base,await counts()),[3,3,1,3,2]);
  // Simulate the store rejecting after the importer has reported durable IDs.
  await js(`(async()=>{const {useAppStore}=await import('/src/store.ts');
    const run=useAppStore.getState().importAssets;
    useAppStore.setState({importAssets:async files=>{
      useAppStore.setState({importAssets:run});await run(files);throw Error('refresh interrupted')
    }});
  })()`);
  await choose(["missing-type.png"]);
  await until(()=>js("document.querySelector('[data-album-result]')?.innerText.includes('列表刷新失败')"),"post-write failure");
  await wait("[data-album-show-timeline]");
  assert.deepEqual(delta(base,await counts()),[4,4,1,4,2]);
  const recovered=await data("db.assets.filter(a=>a.name==='missing-type.png').first()");
  assert.equal(recovered.kind,"image");assert.equal(recovered.type,"image/png");
  await wait("[data-album-asset='"+recovered.id+"']");
  await click("[data-remove-asset='"+recovered.id+"']");
  await until(()=>js("!document.querySelector('[data-album-show-timeline]')"),"removed item no longer selected");
  assert.ok(await data("db.blobs.get("+JSON.stringify(recovered.id)+").then(row=>row.blob.size>0)"));
  console.log("PASS: album import, cancel, partial failure, duplicate, original IDs, reload, library, timeline location, subset, attach, hidden target, independent selection, transaction retry, post-write refresh, six viewports");
}).catch(err=>{console.error(err);process.exitCode=1;});
