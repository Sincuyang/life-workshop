// node --experimental-websocket scripts/memory-m3-browser-smoke.cjs --collections
// Uses the M3 runner's fresh profile, fixtures and error trap. Never use a personal database.
module.exports = async ({visit,invoke,js,send,size,shot,setup}) => {
  await size(1260,840);
  await visit("/library?section=import","[data-import-input]");
  await invoke(setup);
  await invoke(async()=>{
    const {db,state,check,wait,el,choose,photo}=window.test;
    const count=await db.events.count(), f=await photo("#165158","湖.png");
    choose("[data-import-input]",[f,f,await photo("#8b4141","云.png"),await photo("#393b5c","花.png")]);
    await wait(()=>!state().importing&&el("[data-import-summary]"),"import");
    check(state().importProgress.map(r=>r.status).join()==="added,reused,added,added","reused");
    check(await db.blobs.count()===3&&await db.events.count()===count,"originals and events");
    const files=await db.assets.toArray(), space=state().activeWorkspaceId;
    const {saveCorrections}=await import("/src/lib/memory/import/correction.ts");
    await saveCorrections(files.slice(0,2),{mode:"set",day:"2025-08-05"});
    await state().refreshMarket();
    await wait(()=>el('[data-import-month="2025-08"] strong')?.innerText==="2","month");
    check(el('[data-import-month="待补日期"] strong')?.innerText==="1","undated");
    const {createAlbum}=await import("/src/lib/memory/albumRepository.ts");
    await createAlbum(space,{name:"旅行"});await createAlbum(space,{name:"夏日"});
    const {createTimeline,addEvents}=await import("/src/lib/memory/timelineRepository.ts");
    const line=await createTimeline(space,{name:"湖畔"});
    const event=state().events.find(e=>!e.deletedAt && e.archivePolicy!=="hidden");
    await state().attachAsset(event.id,files[0].id);
    await addEvents(space,line.id,[event.id]);
    await wait(()=>el("[data-organize-asset]"),"tiles");
    el("[data-organize-asset]").scrollIntoView({block:"center"});
  });
  const rects=await js('Array.from(document.querySelectorAll("[data-organize-asset]"),e=>e.getBoundingClientRect().toJSON())');
  const x=rects[0].x+12,y=rects[0].y+22,end=rects[1].x+12;
  await send("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",buttons:1,x,y,clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseMoved",button:"left",buttons:1,x:end,y:y+30});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",buttons:0,x:end,y:y+30,clickCount:1});
  await invoke(async()=>{
    const {wait,click,check,el}=window.test;
    const count=()=>document.querySelectorAll('[data-organize-asset][aria-pressed=true]').length;
    await wait(()=>count()===2,"marquee");
    await click("[data-select-range]");await click("[data-organize-asset]");
    await click("[data-organize-asset]:nth-child(3)");
    check(count()===3,"add range, including a selected endpoint");
    await click('[data-import-month="2025-08"]');
    check(count()===2&&!el("[data-organize-asset]:nth-child(3)"),"focus month");
  });
  await size(390,844);await shot("collection-month");
  await invoke(async()=>{
    const {db,click,set,wait,el}=window.test;
    await click("[data-open-batch-organize]");
    for(const a of await db.albums.toArray()) await click('[data-organize-album="'+a.id+'"]');
    await click("[data-organize-section=tags]");await set("[data-organize-add-tags]","海边，日落 日落");
    await click("[data-organize-section=category]");await set("[data-organize-category]","旅行");
    await wait(()=>!el("[data-organize-apply]").disabled,"apply");
  });
  async function fit(){
    const {check,el}=window.test;
    await new Promise(r=>setTimeout(r,280));
    const button=el("[data-organize-apply]")||el("[data-album-save]");
    const r=button.getBoundingClientRect();
    check(document.documentElement.scrollWidth<=innerWidth+1,"page width "+innerWidth);
    check(r.top>=0&&r.bottom<=innerHeight+1&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      "action "+innerWidth+" "+JSON.stringify(r));
  }
  for(const dim of [[320,680],[844,390],[820,1050],[390,844]]){await size(...dim);await invoke(fit);}
  await shot("collection-batch");
  await invoke(async()=>{
    const {db,wait,el,click,check,set}=window.test;
    await click("[data-organize-apply]");await wait(()=>!el("[data-batch-organize]"),"commit");
    const files=await db.assets.toArray();
    check(files.filter(a=>a.tags.join()==="海边,日落"&&a.category==="旅行").length===2,"metadata");
    check(await db.albumAssets.count()===4&&await db.blobs.count()===3,"four links only");
    await click("[data-memory-section=albums]");await click("[data-album-create]");
    await click("[data-album-mode=smart]");await set("[data-album-name]","海边的日落");
    await set("[data-rule-tag]","海边");await set("[data-rule-from]","2025-08-05");
  });
  for(const dim of [[320,680],[844,390],[820,1050],[390,844]]){await size(...dim);await invoke(fit);}
  await shot("collection-rule");
  await invoke(async()=>{
    const {click,set,wait,db,check,el}=window.test;
    await click("[data-album-save]");
    await wait(()=>document.querySelectorAll("[data-album-asset]").length===2,"smart");
    check(await db.albumAssets.count()===4,"no persisted auto links");
    await click("[data-remove-asset]");
    await wait(()=>document.querySelectorAll("[data-album-asset]").length===1,"exclude");
    await click("[data-album-back]");await click("[data-album-create]");
    await click("[data-album-mode=timeline]");await set("[data-album-name]","湖畔自动相册");
    await set("[data-rule-timeline]",(await db.timelines.toArray())[0].id);
    await click("[data-album-save]");await wait(()=>el("[data-album-asset]"),"follow");
    check(document.querySelectorAll("[data-album-asset]").length===1,"one event photo");
  });
  await visit("/library","[data-library-multi]");
  await invoke(setup);
  await invoke(async()=>{
    const {click,db,wait,el,check}=window.test;
    const files=await db.assets.toArray();
    await click("[data-library-multi]");await click('[data-asset-id="'+files[0].id+'"]');
    await click("[data-open-batch-organize]");await click("[data-organize-section=tags]");
    await click('[data-organize-remove-tag="日落"]');await click("[data-organize-apply]");
    await wait(()=>!el("[data-batch-organize]"),"library commit");
    check((await db.assets.get(files[0].id)).tags.join()==="海边","remove tag");
    await click("[data-memory-section=albums]");
    const smart=(await db.albums.toArray()).find(a=>a.rule?.kind==="smart");
    await click('[data-open-album="'+smart.id+'"]');await click("[data-show-excluded]");
    await wait(()=>el("[data-restore-excluded]"),"exclusion after refresh");
  });
  await shot("collection-excluded");
  await invoke(async()=>{
    const {db,state,click,wait,check}=window.test;
    const {createBackup,restoreBackup,inspectBackupText}=await import("/src/backup.ts");
    const {readShelf,albumPhotos,excludedPhotos}=await import("/src/lib/memory/albumRepository.ts");
    const space=state().activeWorkspaceId;
    // An old workspace-level event may have no column. A merge must not
    // attach it to the first column of a different workspace.
    const source=await readShelf(space);
    const line=source.timelines[0], follow=source.albums.find(a=>a.rule?.kind==="timeline");
    const legacySpace="ws-legacy-second";
    await db.workspaces.add({...await db.workspaces.get(space),id:legacySpace,name:"旧工作空间"});
    await db.events.add({...source.events[0],id:"old-event",workspaceId:legacySpace,collectionId:undefined,
      title:"无栏目旧事件",archivePolicy:"memory",coverAssetId:source.originals[0].id});
    await db.timelines.add({...line,id:"old-line",workspaceId:legacySpace});
    await db.timelineEvents.add({...source.entries[0],id:"old-entry",timelineId:"old-line",eventId:"old-event"});
    await db.albums.add({...follow,id:"old-album",workspaceId:legacySpace,rule:{kind:"timeline",timelineId:"old-line"}});
    const input=await inspectBackupText((await createBackup()).text);
    await click("[data-restore-excluded]");
    await wait(()=>document.querySelectorAll("[data-album-asset]").length===2,"restore exclusion");
    await restoreBackup(input,"merge");
    const lines=await db.timelines.toArray(), follows=(await db.albums.toArray()).filter(a=>a.rule?.kind==="timeline");
    check(follows.length===4&&new Set(follows.map(a=>a.rule.timelineId)).size===4&&
      follows.every(a=>lines.some(l=>l.id===a.rule.timelineId&&l.workspaceId===a.workspaceId)),"merge remap");
    const legacy=(await db.events.toArray()).find(e=>e.title==="无栏目旧事件"&&e.id!=="old-event");
    check(legacy && !legacy.collectionId && legacy.workspaceId!==legacySpace,"no cross-workspace fallback");
    await db.settings.put({key:"activeWorkspaceId",value:legacy.workspaceId});
    const second=await readShelf(legacy.workspaceId);
    check(second.events.some(e=>e.id===legacy.id)&&albumPhotos(second,second.albums[0])[0]?.asset.id===legacy.coverAssetId,
      "legacy album still resolves");
    await inspectBackupText((await createBackup()).text);
    await restoreBackup(input,"replace");
    const shelf=await readShelf(space), smart=shelf.albums.find(a=>a.rule?.kind==="smart");
    check(excludedPhotos(shelf,smart).length===1&&albumPhotos(shelf,smart).length===1,"restore rule");
    check(await db.blobs.count()===3&&await db.assets.count()===3,"original count");
  });
  console.log("Month, box, range, multi-album, tags, category, smart, follow, reload, merge, replace");
  if (process.argv.includes("--collections-scale")) {
    await visit("/library?section=import","[data-import-input]");
    await invoke(setup);
    await invoke(async()=>{
      const {db,state,check}=window.test;
      const {importBatch}=await import("/src/lib/memory/import/queue.ts");
      const {createAlbum}=await import("/src/lib/memory/albumRepository.ts");
      const {photo}=window.test;
      const before=await db.blobs.count(), events=await db.events.count(), start=performance.now();
      const files=[];
      for(let i=0;i<1000;i++) files.push(await photo("rgb("+(i%256)+","+Math.floor(i/256)*50+",147)","样本"+i+".png"));
      files.push(files[0],files[999]);
      const original=db.assets.toArray;
      let scans=0,updates=0;
      db.assets.toArray=function(...args){scans++;return original.apply(this,args);};
      window.largeRun=(async()=>{
        let rows;
        try { rows=await importBatch(files,()=>updates++); }
        finally {db.assets.toArray=original;}
        check(rows.filter(r=>r.status==="added").length===1000&&rows.slice(-2).every(r=>r.status==="reused"),
          "large import "+JSON.stringify(rows.filter(r=>!r.assetId).slice(0,2)));
        check(await db.blobs.count()===before+1000&&await db.events.count()===events,"originals, no events");
        check(scans<5&&updates<1000,"bounded scans and updates "+scans+" "+updates);
        const album=await createAlbum(state().activeWorkspaceId,{name:"千张样本"},rows.map(r=>r.assetId));
        window.largeResult={album:album.id,scans,updates,ms:Math.round(performance.now()-start)};
      })().catch(e=>window.largeResult={error:String(e)});
    });
    for(let i=0;i<240&&!await js("!!window.largeResult");i++)await new Promise(r=>setTimeout(r,500));
    console.log("Synthetic 320x240 PNG",await js("window.largeResult"));
    await invoke(async()=>{
      const {check,click,set,wait,el,db}=window.test;
      check(window.largeResult?.album,window.largeResult?.error||"batch timeout");
      await click("[data-memory-section=albums]");
      await click('[data-open-album="'+window.largeResult.album+'"]');
      const page='[data-album-page="相册素材"]';
      await wait(()=>el(page)?.options.length===42,"pagination");
      const items=()=>Array.from(document.querySelectorAll("[data-album-asset]"));
      check(items().length===24,"page limit");
      const last=items()[23].dataset.albumAsset;
      items()[23].querySelector('[data-move-asset="1"]').click();
      await wait(()=>items().length===24&&!items().some(i=>i.dataset.albumAsset===last),"move across pages");
      if(el(page).value!=="1")await set(page,"1");
      check(items()[0].dataset.albumAsset===last,"ordering");
      await set(page,"41");
      check(items().length===16&&await db.blobs.count()===1003,"final page");
    });
  }
};
