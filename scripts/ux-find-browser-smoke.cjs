// Vite only. Isolated Edge profile, synthetic search rows and local sync receipts.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");

async function journeys({ js, navigate, click, fill, send }) {
  const wait = (expr, label) => until(() => js(expr), label, 125);
  const query = 'input[placeholder^="搜索标题"]';
  await navigate("/search?focus=1");
  await js(`(async()=>{
    const {useAppStore:store} = await import("/src/store.ts");
    const state = store.getState(), seed=state.events.find(e=>e.collectionId===state.activeCollectionId);
    const rows=Array.from({length:32},(_,i)=>({...seed,id:"result"+i, title:"Find-private-"+i,
      eventType:"normal",tags:["0find"],archivePolicy:i===31?"hidden":"memory",occurrenceStatus:"occurred",
      date:"2008-03-"+String(i%28+1).padStart(2,"0"),x:-200000-i*800,y:80}));
    store.setState({events:rows,favorites:rows.slice(0,29).map(e=>"event:"+e.id)});
  })()`);
  await fill(query, "Find-private");
  await click('[data-search-type="event"]');
  await click('[data-search-tag="0find"]');
  await click("[data-favorite-filter]");
  const filters = `document.querySelector('${query}')?.value==='Find-private' &&
    document.querySelector('[data-search-type="event"]').classList.contains('bg-accent') &&
    document.querySelector('[data-search-tag="0find"]').classList.contains('bg-accent') &&
    document.querySelector('[data-favorite-filter]').classList.contains('bg-amber-50') &&
    document.querySelectorAll('[data-search-key]').length===29`;
  await wait(filters, "all four filters");
  const list = `document.querySelector('${query}').closest('.overflow-auto')`;
  await js(list + ".scrollTop=560");
  await sleep(100);
  assert.equal(await js(list + ".scrollTop"), 560);
  for (const axis of ["horizontal","vertical"]) {
    await js(`(async()=>{const {useAppStore}=await import('/src/store.ts');await useAppStore.getState().setTimelineOrientation('${axis}')})()`);
    await click('[data-search-key="event:result26"] [data-open-result]');
    const selector = axis === "horizontal" ? "[data-timeline-viewport]" : "[data-vertical-timeline] .overflow-y-auto";
    const selected = axis === "horizontal" ? '[data-event-card="result26"][data-selected="true"]' : '[data-vertical-event="result26"].ring-2';
    await wait(`(()=>{
      const card=document.querySelector('${selected}')?.getBoundingClientRect();
      const view=document.querySelector('${selector}')?.getBoundingClientRect();
      return !!(view && card && card.width>0 && card.left<view.right && card.right>view.left && card.top<view.bottom && card.bottom>view.top);
    })()`, axis+" selected record visible").catch(async error => {
      console.error(await js(`(async()=>{
        const s=(await import('/src/store.ts')).useAppStore.getState();
        return {url:location.pathname,route:history.state?.usr,orientation:s.timelineOrientation,
          selected:s.selectedEventId, view:s.activeTimelineViewId, camera:s.camera,
          card:document.querySelector('[data-event-card="result26"]')?.getBoundingClientRect().toJSON(),
          screen:document.querySelector('${selector}')?.getBoundingClientRect().toJSON(),
          ids:[...document.querySelectorAll('[data-selected="true"]')].map(e=>e.dataset.eventCard)};
      })()`));
      throw error;
    });
    assert.equal(await js(`(async()=>{const {useAppStore}=await import('/src/store.ts');return useAppStore.getState().events.find(e=>e.id==='result26').x})()`), -220800);
    await js("history.back()");
    await wait(filters + " && " + list + ".scrollTop===560", axis+" return preserves query, filters and offset");
    assert.equal(await js(`location.search==='?focus=1' && document.activeElement!==document.querySelector('${query}')`),true);
  }
  await js(`(async()=>{
    const {useAppStore:s}=await import('/src/store.ts');
    const views=s.getState().timelineViews;
    s.setState({timelineViews:[...views,{...views[0],id:"filterOnly",tags:["different-tag"]}]});
    await s.getState().selectTimelineView("filterOnly");
  })()`);
  await click('[data-search-key="event:result26"] [data-open-result]');
  await wait(`!!document.querySelector('[data-event-entry]')`, "filtered record opens directly");
  assert.deepEqual(await js(`(async()=>{
    const s=(await import('/src/store.ts')).useAppStore.getState(),{db}=await import('/src/db.ts');
    return [s.editingEventId,s.activeTimelineViewId,(await db.settings.get('activeTimelineViewId')).value];
  })()`),["result26","filterOnly","filterOnly"]);
  console.log("Search passed: private filters, back twice, both orientations and excluded-by-view details.");

  await navigate("/explore");
  const fixture = await js(`(async()=>{
    const {useAppStore}=await import('/src/store.ts');
    const {createExploreTheme,addExploreMembers}=await import('/src/lib/exploreRepository.ts');
    const state=useAppStore.getState(),ws=state.activeWorkspaceId,plan=state.importantEvents.at(-1);
    const files=Array.from({length:12},(_,i)=>new File(['Note'+i],'find'+i+'.txt',{type:'text/plain'}));
    await state.importAssets(files);
    const id=await createExploreTheme(ws,{name:"Find 00",description:""});
    const assets=useAppStore.getState().assets.map(a=>({kind:'asset',id:a.id}));
    await addExploreMembers(ws,id,[{kind:'plan',id:plan.id},...assets]);
    for(let i=1;i<10;i++) await createExploreTheme(ws,{name:"Find 0"+i,description:""});
    return {id,title:plan.title};
  })()`);
  const banner = `document.querySelector('.explore-preview-banner')?.innerText`;
  await wait(banner + `?.includes("扩展同步未开启")`, "disabled sync");
  await js(`(async()=>{
    const c=await import('/src/sync/cloudflare.ts');
    localStorage.setItem(c.CLOUDFLARE_SYNC_CONFIG_KEY,JSON.stringify({workerUrl:"https://example.invalid",token:"placeholder",deviceId:"demo",portableScope:"test"}));
    window.dispatchEvent(new Event("storage"));
  })()`);
  await wait(banner + `?.includes("服务支持与云端保存状态未确认")`, "no capability receipt");
  await js(`(async()=>{
    const c=await import('/src/sync/cloudflare.ts'), syncedAt="2025-05-08T00:00:00.000Z";
    localStorage.setItem(c.CLOUDFLARE_SYNC_BASELINE_KEY,JSON.stringify({portableScope:"test",syncedAt}));
    localStorage.setItem(c.CLOUDFLARE_SYNC_LAST_KEY,JSON.stringify({status:"synced",syncedAt}));
    window.dispatchEvent(new Event("life-workshop:sync-status"));
  })()`);
  await wait(banner + `?.includes("上次成功于")`, "matching previous sync only");
  await fill(".explore-search input","Find");
  await js(`(()=>{const el=document.querySelector(".explore-sort select");el.value='name';el.dispatchEvent(new Event("change",{bubbles:true}))})()`);
  const explore = `document.querySelector('[data-explore-page]')`;
  await wait(`document.querySelectorAll('[data-explore-theme]').length===10`, "ten themes");
  await js(explore + ".scrollTop=380");
  await sleep(120);
  await click('[data-explore-theme="'+fixture.id+'"]');
  await wait(`document.querySelector('[data-explore-theme-open]')?.dataset.exploreThemeOpen===${JSON.stringify(fixture.id)} && !!document.querySelector('[data-explore-view="plan"]')`, "requested theme mounted");
  await click('[data-explore-view="plan"]');
  await wait(`document.querySelector('[data-explore-view="plan"]')?.getAttribute('aria-selected')==='true' && !!document.querySelector('.explore-plan-row button')`, "plan view ready");
  await click('.explore-plan-row button');
  await wait(`document.querySelector('[data-important-title]')?.value===${JSON.stringify(fixture.title)}`, "exact plan");
  await send("Input.dispatchKeyEvent", { type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27 });
  await wait(`!document.querySelector('[data-important-title]')`, "close plan");
  await click('[data-explore-view="content"]');
  await wait(`document.querySelectorAll('.explore-content-row').length===12`, "attachments");
  await js(explore + ".scrollTop=440");
  await sleep(100);
  await click(".explore-content-row");
  // The URL updates before React replaces Explore. Going back during that
  // interval can match the previous DOM and miss the actual return journey.
  await wait("location.pathname==='/library' && !!document.querySelector('[data-asset-detail]') && !document.querySelector('[data-explore-page]')", "open attachment details");
  await js("history.back()");
  await wait(`document.querySelector('[data-explore-theme-open]')?.dataset.exploreThemeOpen===${JSON.stringify(fixture.id)} && document.querySelector('[data-explore-view="content"]')?.getAttribute('aria-selected')==='true' && ${explore}.scrollTop===440`, "restore detail and scroll");
  await click(".explore-back");
  await wait(`document.querySelector('.explore-search input')?.value==='Find' && document.querySelector('.explore-sort select').value==='name' && ${explore}.scrollTop===380`, "restore shelf query, sort and scroll");
  console.log("Explore passed: extension state, exact plan, detail and shelf return.");
}
browser(390,844,true,"find",journeys).catch(error=>{ console.error(error); process.exitCode=1; });
