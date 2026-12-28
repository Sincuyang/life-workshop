// Node 20: node --experimental-websocket scripts/studio-links-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-studio-links-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout " + fn);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file));
  const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const result = JSON.parse(data);
    if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 30000);
    pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || expression);
    return result.result.value;
  };
  try {
    await send("Runtime.enable");
    await send("Page.navigate", { url: appOrigin + "/studio" });
    await until(() => js(`!!document.querySelector('.boards')`));
    const result = await js(`(async()=>{
      const {db,createId}=await import('/src/db.ts');
      const {useAppStore}=await import('/src/store.ts');
      await useAppStore.getState().initialize();
      const collectionId=useAppStore.getState().activeCollectionId;
      const boardId=createId('board');
      await db.settings.put({key:'studio.v1.'+collectionId,value:[{id:boardId,name:'链接测试画布',mode:'自由画布',style:{name:'测试'},cards:[]}]});
      const base={date:'2026-12-26',files:[],tags:[],category:'未分类',position:{x:100,y:100,width:320,height:200}};
      const summary=await useAppStore.getState().createEvent({...base,title:'摘要原卡',description:'打开主题画布',studioId:boardId});
      const copy=await useAppStore.getState().duplicateEvent(summary.id);
      const originalAfterCopy=await db.events.get(summary.id);
      const copyInDb=await db.events.get(copy.id);
      const other=await useAppStore.getState().createEvent({...base,title:'另一条独立事件',description:'可被关联'});
      let conflict='';
      try{await useAppStore.getState().linkStudioEvent(other.id,boardId)}catch(error){conflict=String(error?.message||error)}
      const otherStill=await db.events.get(other.id);
      const detached=await useAppStore.getState().linkStudioEvent(summary.id,boardId,true);
      const linked=await useAppStore.getState().linkStudioEvent(other.id,boardId);
      const finalSummary=await db.events.get(summary.id);
      const finalOther=await db.events.get(other.id);
      return {boardId,summaryId:summary.id,copyId:copy.id,otherId:other.id,originalAfterCopyStudioId:originalAfterCopy?.studioId,copyOwnStudioId:Object.hasOwn(copy,'studioId'),copyInDbHasStudioId:Object.hasOwn(copyInDb||{},'studioId'),conflict,otherStillStudioId:otherStill?.studioId,detachedStudioId:detached?.studioId,linkedStudioId:linked?.studioId,finalSummaryStudioId:finalSummary?.studioId,finalOtherStudioId:finalOther?.studioId};
    })()`);
    console.log("STUDIO_LINKS_RESULT", JSON.stringify(result));
    assert.equal(result.originalAfterCopyStudioId, result.boardId);
    assert.equal(result.copyOwnStudioId, false);
    assert.equal(result.copyInDbHasStudioId, false);
    assert.match(result.conflict, /这幅作品已有人生时间线入口/);
    assert.equal(result.otherStillStudioId, undefined);
    assert.equal(result.detachedStudioId, undefined);
    assert.equal(result.linkedStudioId, result.boardId);
    assert.equal(result.finalSummaryStudioId, undefined);
    assert.equal(result.finalOtherStudioId, result.boardId);
    const assetResult = await js(`(async()=>{
      const {db,createId}=await import('/src/db.ts');
      const {useAppStore}=await import('/src/store.ts');
      const store=useAppStore;
      const collectionId=store.getState().activeCollectionId;
      const now='2026-12-26T00:00:00.000Z';
      async function addAsset(name){
        const id=createId('asset');
        await db.assets.put({id,kind:'image',name,type:'image/png',size:4,category:'未分类',tags:[],createdAt:now,updatedAt:now});
        await db.blobs.put({id,blob:new Blob([new Uint8Array([1,2,3,4])],{type:'image/png'})});
        return id;
      }
      const canvasAsset=await addAsset('画布引用.png');
      const fileAsset=await addAsset('附件引用.txt');
      const artAsset=await addAsset('艺术引用.png');
      const sharedAsset=await addAsset('共享引用.png');
      const orphanAsset=await addAsset('仅事件引用.png');
      const unusedAsset=await addAsset('可删除.png');
      const row=await db.settings.get('studio.v1.'+collectionId);
      const projects=row.value;
      projects.push({id:'board-usage',name:'引用保护画布',mode:'自由画布',style:{name:'测试'},cards:[
        {id:'card-asset',title:'图库引用',icon:'▧',note:'',date:'',size:1,x:0,y:0,source:{type:'asset',id:canvasAsset}},
        {id:'card-files',title:'附件引用',icon:'▤',note:'',date:'',size:1,x:20,y:0,fileIds:[fileAsset,sharedAsset]},
      ]});
      await db.settings.put({key:'studio.v1.'+collectionId,value:projects});
      await db.settings.put({key:'axis.art.v1.'+collectionId,value:{chosen:'scheme-usage',list:[{id:'scheme-usage',name:'引用保护方案',art:{photo:artAsset,node:{asset:artAsset},overrides:{sample:{asset:artAsset}}}}]}});
      await db.assetRefs.put({id:'ref-shared',assetId:sharedAsset,eventId:'${result.otherId}',role:'image',createdAt:now});
      await db.assetRefs.put({id:'ref-orphan',assetId:orphanAsset,eventId:'${result.otherId}',role:'image',createdAt:now});
      await store.getState().initialize();
      const blockedCanvas=await store.getState().deleteAsset(canvasAsset);
      const blockedFiles=await store.getState().deleteAsset(fileAsset);
      const blockedArt=await store.getState().deleteAsset(artAsset);
      const deletedUnused=await store.getState().deleteAsset(unusedAsset);
      await store.getState().deleteEvent('${result.otherId}');
      return {canvasAsset,fileAsset,artAsset,sharedAsset,orphanAsset,unusedAsset,blockedCanvas,blockedFiles,blockedArt,deletedUnused,canvasExists:!!(await db.assets.get(canvasAsset)),filesExist:!!(await db.assets.get(fileAsset)),artExists:!!(await db.assets.get(artAsset)),sharedExists:!!(await db.assets.get(sharedAsset)),orphanExists:(await db.assets.get(orphanAsset))?.name==='仅事件引用.png',orphanBytes:Array.from(new Uint8Array(await (await db.blobs.get(orphanAsset)).blob.arrayBuffer())),orphanReferences:await db.assetRefs.where("assetId").equals(orphanAsset).count(),unusedExists:!!(await db.assets.get(unusedAsset)),unusedBlobExists:!!(await db.blobs.get(unusedAsset)),eventDeleted:!(await db.events.get('${result.otherId}'))};
    })()`);
    console.log("ASSET_USAGE_RESULT", JSON.stringify(assetResult));
    assert.equal(assetResult.blockedCanvas, false);
    assert.equal(assetResult.blockedFiles, false);
    assert.equal(assetResult.blockedArt, false);
    assert.equal(assetResult.deletedUnused, true);
    assert.equal(assetResult.canvasExists, true);
    assert.equal(assetResult.filesExist, true);
    assert.equal(assetResult.artExists, true);
    assert.equal(assetResult.sharedExists, true);
    assert.equal(assetResult.orphanExists, true);
    assert.deepEqual(assetResult.orphanBytes,[1,2,3,4]);
    assert.equal(assetResult.orphanReferences,0);
    assert.equal(assetResult.unusedExists, false);
    assert.equal(assetResult.unusedBlobExists, false);
    assert.equal(assetResult.eventDeleted, true);
    await send("Page.navigate", { url: appOrigin + "/library?asset=" + assetResult.canvasAsset });
    await until(() => js(`!!document.querySelector('[data-asset-setting-refs]') && !!document.querySelector('[data-delete-asset]')`));
    const ui = await js(`(()=>{const button=document.querySelector('[data-delete-asset]');return {disabled:button.disabled,text:button.innerText,refs:document.querySelector('[data-asset-setting-refs]').innerText}})()`);
    console.log("ASSET_USAGE_UI", JSON.stringify(ui));
    assert.equal(ui.disabled, true);
    assert.match(ui.text, /仍有引用/);
    assert.match(ui.refs, /引用保护画布/);
    assert.match(ui.refs, /图库引用/);
    const deletion = await js(`(async()=>{
      const {db}=await import('/src/db.ts');
      const {useAppStore}=await import('/src/store.ts');
      const store=useAppStore;
      const originalCollection=store.getState().activeCollectionId;
      const keysFor=id=>['studio.v1.'+id,'axis.art.v1.'+id,'people:'+id,'profile:'+id];
      const workspace=await store.getState().createWorkspace('删除验证空间','','#123456');
      const first=store.getState().collections.find(c=>c.workspaceId===workspace.id);
      const second=await store.getState().createCollection(workspace.id,'待删除栏目','timeline');
      for(const key of keysFor(second.id))await db.settings.put({key,value:{sentinel:key}});
      const event=await store.getState().createEvent({title:'待删除事件',description:'',date:'2026-12-26',category:'未分类',tags:[],files:[]});
      const deletedCollection=await store.getState().deleteCollection(second.id);
      const secondKeysAfterDelete=await Promise.all(keysFor(second.id).map(async key=>!!(await db.settings.get(key))));
      const secondCollectionGone=!(await db.collections.get(second.id));
      const secondEventGone=!(await db.events.get(event.id));
      for(const key of keysFor(first.id))await db.settings.put({key,value:{sentinel:key}});
      const workspaceEvent=await store.getState().createEvent({title:'空间删除事件',description:'',date:'2026-12-26',category:'未分类',tags:[],files:[]});
      const deletedWorkspace=await store.getState().deleteWorkspace(workspace.id);
      const firstKeysAfterDelete=await Promise.all(keysFor(first.id).map(async key=>!!(await db.settings.get(key))));
      return {originalCollection,deletedCollection,deletedWorkspace,secondKeysAfterDelete,secondCollectionGone,secondEventGone,firstKeysAfterDelete,firstGone:!(await db.collections.get(first.id)),workspaceGone:!(await db.workspaces.get(workspace.id)),workspaceEventGone:!(await db.events.get(workspaceEvent.id)),originalStudioKept:!!(await db.settings.get('studio.v1.'+originalCollection))};
    })()`);
    console.log("DELETION_RESULT", JSON.stringify(deletion));
    assert.equal(deletion.deletedCollection, true);
    assert.equal(deletion.deletedWorkspace, true);
    assert.deepEqual(deletion.secondKeysAfterDelete, [false, false, false, false]);
    assert.equal(deletion.secondCollectionGone, true);
    assert.equal(deletion.secondEventGone, true);
    assert.deepEqual(deletion.firstKeysAfterDelete, [false, false, false, false]);
    assert.equal(deletion.firstGone, true);
    assert.equal(deletion.workspaceGone, true);
    assert.equal(deletion.workspaceEventGone, true);
    assert.equal(deletion.originalStudioKept, true);
    console.log("COLLECTION_DELETE_BROWSER_CHECK_PASSED");
    const coverEvent = await js(`(async()=>{
      const {useAppStore}=await import('/src/store.ts');
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#3c7a89';ctx.fillRect(0,0,64,48);ctx.fillStyle='#f6c453';ctx.fillRect(16,12,32,24);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const event=await useAppStore.getState().createEvent({title:'封面试拍事件',description:'完整正文',date:'2026-12-26',category:'未分类',tags:['快照'],files:[new File([blob],'cover.png',{type:'image/png'})],contentType:'mixed',specialConfig:{glyph:'📸',fields:{地点:'西湖',人物:'同行者'}}});
      return {id:event.id,coverAssetId:event.coverAssetId};
    })()`);
    assert.ok(coverEvent.coverAssetId);
    await send("Page.navigate", { url: appOrigin + "/studio" });
    await until(() => js(`!!document.querySelector('.work button')`), "studio work list");
    await js(`document.querySelector('.work button').click()`);
    await until(() => js(`!!document.querySelector('[data-scene]')`), "studio editor");
    await js(`(()=>{const b=[...document.querySelectorAll('.studio button')].find(b=>b.textContent.trim()==='素材箱');if(!b)throw Error('素材箱按钮缺失');b.click()})()`);
    await until(() => js(`!!document.querySelector('[aria-label="素材分组"]')`), "studio box");
    await js(`(()=>{const s=document.querySelector('[aria-label="素材分组"]');s.value='事件';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await until(() => js(`!!document.querySelector('[data-source="event-${coverEvent.id}"]')`), "event source row");
    await js(`(()=>{const b=[...document.querySelectorAll('.studio-box button')].find(b=>b.textContent.includes('引用原记录'));if(!b)throw Error('切到副本按钮缺失');b.click()})()`);
    const eventButton = `[data-source="event-${coverEvent.id}"]`;
    await until(() => js(`!!document.querySelector(${JSON.stringify(eventButton)})&&!document.querySelector(${JSON.stringify(eventButton)}).disabled`), "snapshot cover ready");
    await js(`document.querySelector(${JSON.stringify(eventButton)}).click()`);
    await until(() => js(`!!document.querySelector('[data-leaf][aria-label="封面试拍事件"] img[src^="data:image/"]')`), "snapshot card with embedded cover");
    const snapshotResult = await js(`(async()=>{const {db}=await import('/src/db.ts');const {useAppStore}=await import('/src/store.ts');const col=useAppStore.getState().activeCollectionId;const projects=(await db.settings.get('studio.v1.'+col))?.value||[];const card=projects.flatMap(p=>p.cards||[]).find(c=>c.title==='封面试拍事件');const leaf=document.querySelector('[data-leaf][aria-label="封面试拍事件"]');return {hasSource:Object.hasOwn(card||{},'source'),photo:(card||{}).photo?.slice(0,24),note:card?.note,fields:card?.fields,text:leaf?.innerText||''}})()`);
    console.log("SNAPSHOT_RESULT", JSON.stringify({...snapshotResult,photo:(snapshotResult.photo||'').slice(0,24)}));
    assert.equal(snapshotResult.hasSource, false);
    assert.match(snapshotResult.photo || "", /^data:image\/webp;base64,/);
    assert.equal(snapshotResult.note, "完整正文");
    assert.deepEqual(snapshotResult.fields, [{name:"地点",value:"西湖"},{name:"人物",value:"同行者"}]);
    assert.match(snapshotResult.text, /封面试拍事件/);
    console.log("EVENT_SNAPSHOT_BROWSER_CHECK_PASSED");
    assert.deepEqual(errors, []);
    console.log("ASSET_USAGE_BROWSER_CHECK_PASSED");
    console.log("STUDIO_LINKS_BROWSER_CHECK_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-studio-links-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
