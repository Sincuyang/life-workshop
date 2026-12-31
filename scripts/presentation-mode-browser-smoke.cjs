// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/presentation-mode-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-presentation-mode-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, attempts = 200) { for (let i = 0; i < attempts; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + label); }
async function run() {
  const activeFile = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(activeFile), "DevTools port");
  const port = Number(fs.readFileSync(activeFile, "utf8").split("\n")[0]);
  const tab = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = ({ data }) => { const message = JSON.parse(data); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description); if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" ")); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 45000); pending.set(++id, message => { clearTimeout(timer); message.error ? reject(Error(message.error.message)) : resolve(message.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { let result; try { result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }); } catch (error) { console.error("JS_EVAL_FAILED", expression.slice(0, 700)); throw error; } if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression); return result.result.value; };
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2}})()`);
  const click = async (selector, wait = 160) => { await js(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:"center",inline:"center"})`); await sleep(80); const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await sleep(wait); };
  const setVal = async (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing ${selector.replace(/"/g, "'")}");const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(140));
  const snap = () => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return {presentations:s.presentations,active:s.activePresentationId,defaults:s.presentationDefaults,collection:s.activeCollectionId,view:s.activeTimelineViewId,orientation:s.timelineOrientation,eventCount:s.events.length}})()`);
  const saved = async id => (await snap()).presentations.find(item => item.id === id);
  const reload = async () => {
    // CDP acknowledges Page.reload before the old document necessarily disappears.
    const previous = await js("performance.timeOrigin");
    await send("Page.reload", { ignoreCache: true });
    await until(() => js(`performance.timeOrigin !== ${previous} && document.readyState === "complete" && !!document.querySelector('[data-showcase]')`), "fresh showcase document");
  };
  const shot = async name => { const result = await send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/" + name, Buffer.from(result.data, "base64")); };
  const rawEqual = () => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const now=s.events.map(e=>({id:e.id,title:e.title,description:e.description,date:e.date,categoryId:e.categoryId,x:e.x,y:e.y,width:e.width,height:e.height,coverAssetId:e.coverAssetId}));const value=JSON.stringify(now);const old=JSON.parse(window.__lwRawSnapshot||'[]');const diffs=[];for(const before of old){const after=now.find(e=>e.id===before.id);if(!after){diffs.push({id:before.id,deleted:true});continue}for(const key of Object.keys(before))if(before[key]!==after[key])diffs.push({id:before.id,key,before:before[key],after:after[key]})}return {same:value===window.__lwRawSnapshot,count:s.events.length,diffs:diffs.slice(0,12)}})()`);
  try {
    await send("Runtime.enable"); await send("Page.bringToFront");
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/timeline" });
    await until(() => js(`!!document.querySelector('[data-timeline-viewport]')`), "edit timeline");
    await until(() => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return s.ready&&s.events.length>0})()`), "store ready");
    await sleep(900);
    assert.ok(await js(`!!document.querySelector('[data-canvas-toolbar]')`), "existing edit toolbar remains present");
    assert.equal(await js(`!!document.querySelector('[data-showcase-bar]')`), false);
    const initial = await snap(); const initialCount = initial.presentations.length; const collectionId = initial.collection, viewId = initial.view;
    const targets = await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return s.events.filter(e=>e.collectionId===s.activeCollectionId&&(e.eventType??"normal")==="normal"&&(e.contentType??"text")==="text"&&e.description.trim()).slice(0,3).map(e=>({id:e.id,title:e.title,description:e.description,date:e.date}))})()`);
    assert.ok(targets.length >= 2, "fixture needs at least two normal text events with descriptions");
    await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();window.__lwRawSnapshot=JSON.stringify(s.events.map(e=>({id:e.id,title:e.title,description:e.description,date:e.date,categoryId:e.categoryId,x:e.x,y:e.y,width:e.width,height:e.height,coverAssetId:e.coverAssetId})));})()`);
    const editCard = await js(`(()=>{const vp=document.querySelector('[data-timeline-viewport]').getBoundingClientRect();for(const card of document.querySelectorAll('[data-event-card]')){const r=card.getBoundingClientRect();if(r.left>vp.left+30&&r.right<vp.right-30&&r.top>vp.top+30&&r.bottom<vp.bottom-30&&r.width>60&&r.height>60)return {id:card.dataset.eventCard,x:r.left+r.width*.5,y:r.top+r.height*.5}}return null})()`);
    assert.ok(editCard, "edit mode has an unobstructed event card");
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: editCard.x, y: editCard.y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: editCard.x, y: editCard.y, button: "left", clickCount: 1 }); await sleep(220);
    assert.equal(await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return s.selectedEventId})()`), editCard.id, "existing event selection still works before showcase");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(120);

    // Edit-mode quick preview uses the same studio and live draft, without persisting or abandoning the editor layout on cancel.
    await js(`([...document.querySelectorAll('button')].find(b=>b.getAttribute('title')==='画布设置')).click()`); await sleep(180);
    await js(`([...document.querySelectorAll('button')].find(b=>b.getAttribute('title')==='编辑组件与展示方案')).click()`); await sleep(300);
    await until(() => js(`!!document.querySelector('[data-presentation-studio]')`), "edit preview studio");
    await click('[data-new-scheme]', 220);
    await setVal('[data-presentation-name]', '编辑模式临时预览'); await setVal('[data-display-layout]', 'vertical', 'change');
    await until(() => js(`!!document.querySelector('[data-vertical-timeline]')`), "edit preview shows drafted layout");
    assert.equal((await snap()).presentations.length, initialCount, "edit preview draft is not persisted");
    await js(`([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('完成并返回画布'))).click()`); await sleep(350);
    await until(() => js(`!!document.querySelector('[data-timeline-viewport]')`), "cancelled edit preview restores horizontal layout");
    assert.equal((await snap()).orientation, "horizontal"); assert.equal((await snap()).presentations.length, initialCount);

    // Independent display mode entry.
    await click('[data-enter-showcase]', 450);
    assert.match(await js(`location.search`), /mode=showcase/);
    await until(() => js(`!!document.querySelector('[data-showcase-bar]') && !!document.querySelector('[data-showcase]')`), "showcase stage");
    assert.equal(await js(`!!document.querySelector('[data-canvas-toolbar]')`), false, "editing toolbar is not rendered in showcase");
    assert.equal(await js(`!!document.querySelector('[data-event-inspector]')`), false, "editing inspector is absent in showcase");
    assert.equal(await js(`!!document.querySelector('[data-mobile-timeline-toolbar]')`), false);
    assert.ok(await js(`!!document.querySelector('[data-timeline-viewport]')`), "showcase reuses actual timeline canvas");

    // Open scheme studio and create a new scheme with immediate unsaved preview.
    await click('[data-open-presentation]', 350);
    await until(() => js(`!!document.querySelector('[data-presentation-studio]')`), "presentation studio");
    assert.match(await js(`document.querySelector('[data-presentation-studio]').textContent`), /组件与展示方案/);
    assert.equal(await js(`document.querySelectorAll('[data-presentation-studio] [data-preset-id]').length`), initialCount);
    await click('[data-new-scheme]', 250);
    await setVal('[data-presentation-name]', '简约现代 · 清晨');
    await click('[data-preset-style="modern"]', 220);
    await setVal('[data-display-background]', 'solid', 'change');
    await setVal('[data-bg-color]', '#e8f1f5');
    let now = await snap();
    assert.equal(now.presentations.length, initialCount, "preview draft is not persisted before save");
    assert.equal(now.active, initial.active);
    assert.equal(await js(`document.querySelector('[data-showcase]').dataset.presentationId`), "draft");
    assert.match(await js(`document.querySelector('[data-showcase]').style.backgroundColor`), /232, 241, 245/);
    await click('[data-save-presentation]', 400);
    await until(async () => (await snap()).presentations.some(item => item.name === '简约现代 · 清晨' && item.id !== "preset_rainbow"), "new scheme persisted");
    now = await snap(); const schemeA = now.presentations.find(item => item.name === '简约现代 · 清晨');
    assert.ok(schemeA && !schemeA.builtIn); assert.equal(now.active, schemeA.id);
    assert.equal(schemeA.collectionId, collectionId); assert.equal(schemeA.timelineViewId, viewId);
    assert.equal(schemeA.display.version, 1); assert.equal(schemeA.display.preset, "modern"); assert.equal(schemeA.display.layout, "horizontal");
    assert.deepEqual(schemeA.display.background, { type: "solid", color: "#e8f1f5" });
    assert.equal(schemeA.display.axis.tickStyle, "short"); assert.equal(schemeA.display.content.showDescription, true);
    const ASnapshot = JSON.stringify(schemeA);
    await shot("presentation-studio-desktop.png");

    // Save As clones edited draft into an independent scheme; source stays byte-for-byte unchanged.
    await click('[data-preset-style="magazine"]', 220);
    await setVal('[data-display-layout]', 'vertical', 'change');
    await setVal('[data-save-as-name]', '编辑杂志 · 竖向');
    await click('[data-save-as-presentation]', 400);
    await until(async () => (await snap()).presentations.some(item => item.name === '编辑杂志 · 竖向'), "save as new scheme");
    now = await snap(); const schemeBInitial = now.presentations.find(item => item.name === '编辑杂志 · 竖向');
    assert.ok(schemeBInitial && schemeBInitial.id !== schemeA.id); assert.equal(now.active, schemeBInitial.id);
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === schemeA.id)), ASnapshot, "save-as never overwrites the source scheme");
    assert.equal(schemeBInitial.display.preset, "magazine"); assert.equal(schemeBInitial.display.layout, "vertical");
    assert.equal(schemeBInitial.collectionId, collectionId); assert.equal(schemeBInitial.timelineViewId, viewId);
    const BId = schemeBInitial.id;
    await until(() => js(`!!document.querySelector('[data-vertical-timeline]')`), "scheme layout switches to vertical");
    assert.equal((await snap()).orientation, "vertical");

    // Edit draft into the richer album scheme; none of these preview changes touch saved records until Save Current.
    await setVal('[data-presentation-name]', '照片纪念册 · 竖向');
    await click('[data-preset-style="album"]', 220);
    await setVal('[data-bg-from]', '#fff7ed'); await setVal('[data-bg-to]', '#f5d0b5');
    await setVal('[data-axis-node]', 'diamond', 'change');
    await setVal('[data-axis-tick]', 'minimal', 'change');
    await setVal('[data-axis-today]', 'line', 'change');
    await setVal('[data-card-border]', 'subtle', 'change');
    await setVal('[data-card-gap]', '20');
    await setVal('[data-content-event-mode]', 'include', 'change');
    for (const target of targets.slice(0, 2)) await click(`[data-event-option="${target.id}"]`, 180);
    await click('[data-show-description]', 180); await click('[data-show-date]', 180);
    const beforeSaveB = await snap();
    const stillOldB = beforeSaveB.presentations.find(item => item.id === BId);
    assert.equal(stillOldB.display.preset, "magazine", "style drafts stay local before Save Current");
    assert.equal(stillOldB.name, '编辑杂志 · 竖向');
    assert.equal(await js(`document.querySelector('[data-showcase]').dataset.presentationId`), BId);
    assert.equal(await js(`!!document.querySelector('[data-vertical-timeline]')`), true);
    assert.match(await js(`document.querySelector('[data-showcase]').style.backgroundImage`), /linear-gradient/);
    await click('[data-save-presentation]', 400);
    await until(async () => (await snap()).presentations.find(item => item.id === BId)?.display?.preset === "album" && (await snap()).presentations.find(item => item.id === BId)?.name === '照片纪念册 · 竖向', "Save Current persists only B");
    now = await snap(); const schemeB = now.presentations.find(item => item.id === BId);
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === schemeA.id)), ASnapshot, "Save Current on B leaves A untouched");
    assert.equal(schemeB.display.preset, "album"); assert.equal(schemeB.display.layout, "vertical");
    assert.equal(schemeB.display.background.type, "gradient"); assert.equal(schemeB.display.background.from, "#fff7ed"); assert.equal(schemeB.display.background.to, "#f5d0b5");
    assert.equal(schemeB.display.axis.nodeStyle, "diamond"); assert.equal(schemeB.display.axis.tickStyle, "minimal"); assert.equal(schemeB.display.axis.todayStyle, "line");
    assert.equal(schemeB.display.card.border, "subtle"); assert.equal(schemeB.display.card.gap, 20);
    assert.equal(schemeB.display.content.eventMode, "include"); assert.deepEqual([...schemeB.display.content.eventIds].sort(), targets.slice(0, 2).map(t => t.id).sort());
    assert.equal(schemeB.display.content.showDescription, false); assert.equal(schemeB.display.content.showDate, false);
    const BSnapshot = JSON.stringify(schemeB);
    await setVal('[data-display-layout]', 'horizontal', 'change'); await sleep(350);
    await setVal('[data-content-event-mode]', 'all', 'change'); await sleep(350);
    assert.ok(await js(`!!document.querySelector('[data-timeline-scale-overlay] [data-node-style="diamond"]')`), "diamond node style renders in horizontal preview");
    await setVal('[data-content-event-mode]', 'include', 'change'); await sleep(180);
    for (const target of targets.slice(0, 2)) await click(`[data-event-option="${target.id}"]`, 180);
    await setVal('[data-display-layout]', 'vertical', 'change'); await sleep(350);
    await until(() => js(`document.querySelectorAll('[data-vertical-timeline] [data-event-card]').length===2`), "scheme content filter restricts displayed events");
    const renderedB = await js(`(()=>{const r=document.querySelector('[data-vertical-timeline]');const cards=[...r.querySelectorAll('[data-event-card]')];return {ids:cards.map(c=>c.dataset.eventCard),descriptions:r.querySelectorAll('[data-smart-description]').length,media:cards.map(c=>c.dataset.cardMedia),style:cards[0]?.dataset.cardStyle,density:cards[0]?.dataset.density,border:cards[0]?.style.borderWidth,bg:cards[0]?.style.backgroundColor,radius:cards[0]?.style.borderRadius,nodeStyles:[...document.querySelectorAll('[data-node-style]')].map(n=>n.dataset.nodeStyle),todayLabel:!!document.querySelector('[data-vertical-today-marker] [data-today-label]'),todayRow:!!document.querySelector('[data-vertical-today-marker]')}})()`);
    assert.deepEqual([...renderedB.ids].sort(), targets.slice(0, 2).map(t => t.id).sort());
    assert.equal(renderedB.descriptions, 0, "showDescription=false hides normal card descriptions");
    assert.equal(renderedB.style, "elevated"); assert.equal(renderedB.density, "airy"); assert.equal(renderedB.border, "1px");
    assert.equal(renderedB.todayLabel, false, "today style line omits pill while retaining today row");
    assert.equal(renderedB.todayRow, true);
    await js(`([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('完成并返回画布'))).click()`); await sleep(350);
    await shot("presentation-showcase-album-vertical.png");
    await click('[data-open-presentation]', 350);
    await until(() => js(`!!document.querySelector('[data-presentation-studio]')`), "studio reopened");

    // Modify the shared raw event: both saved schemes still see the latest title, configs unchanged.
    const targetId = targets[0].id;
    await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();const {db}=await import('/src/db.ts');s.updateEventFields(${JSON.stringify(targetId)},{title:'展示模式数据联动验证'});await db.events.update(${JSON.stringify(targetId)},{title:'展示模式数据联动验证',updatedAt:new Date().toISOString()});await s.refreshMarket();})()`);
    await until(() => js(`document.querySelector('[data-vertical-timeline] [data-event-card="${targetId}"]')?.textContent.includes('展示模式数据联动验证')`), "vertical showcase reflects raw event edit");
    assert.equal(JSON.stringify((await snap()).presentations.find(item => item.id === BId)), BSnapshot, "editing a raw event does not alter scheme config");
    await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();window.__lwRawSnapshot=JSON.stringify(s.events.map(e=>({id:e.id,title:e.title,description:e.description,date:e.date,categoryId:e.categoryId,x:e.x,y:e.y,width:e.width,height:e.height,coverAssetId:e.coverAssetId})));})()`);

    // Duplicate copies current draft into a new independent custom scheme; rename + hide images + save copy only.
    await click('[data-duplicate-presentation]', 400);
    await until(async () => (await snap()).presentations.length === initialCount + 3, "duplicate persisted");
    now = await snap(); const schemeCInitial = now.presentations.find(item => !item.builtIn && ![schemeA.id, BId].includes(item.id));
    const CId = schemeCInitial.id; assert.equal(now.active, CId); assert.match(schemeCInitial.name, /照片纪念册 · 竖向 副本/);
    assert.deepEqual(schemeCInitial.display, { ...schemeB.display, content: { ...schemeB.display.content } });
    await setVal('[data-presentation-name]', '照片纪念册 · 无图备份');
    await click('[data-show-images]', 180);
    await click('[data-save-presentation]', 400);
    await until(async () => (await snap()).presentations.find(item => item.id === CId)?.name === '照片纪念册 · 无图备份' && (await snap()).presentations.find(item => item.id === CId)?.display?.content?.showImages === false, "copy renamed and saved independently");
    now = await snap(); const schemeC = now.presentations.find(item => item.id === CId);
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === BId)), BSnapshot, "editing copy does not touch source B");
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === schemeA.id)), ASnapshot, "A remains independent");
    assert.equal(schemeC.display.content.showImages, false); assert.equal(schemeC.builtIn, false);
    assert.equal(await js(`[...document.querySelectorAll('[data-vertical-timeline] [data-event-card]')].every(card=>card.dataset.cardMedia==='none')`), true, "hide-images affects render only");

    // Unsaved preview reverts on close; saved configuration and raw data do not change.
    await setVal('[data-display-background]', 'solid', 'change');
    await setVal('[data-bg-color]', '#ff00aa');
    assert.match(await js(`document.querySelector('[data-showcase]').style.backgroundColor`), /255, 0, 170/);
    assert.equal((await saved(CId)).display.background.type, "gradient", "preview is not persisted before Save");
    await js(`([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('完成并返回画布'))).click()`); await sleep(350);
    await until(() => js(`!document.querySelector('[data-presentation-studio]')`), "studio closed");
    assert.match(await js(`document.querySelector('[data-showcase]').style.backgroundImage`), /linear-gradient/, "closing studio reverts unsaved preview");
    assert.equal(JSON.stringify((await saved(CId)).display.background), JSON.stringify(schemeC.display.background));
    const rawCheck = await rawEqual(); if(!rawCheck.same) console.error("RAW_DIFF", JSON.stringify(rawCheck.diffs));
    assert.equal(rawCheck.same, true, "scheme create/save/preview/close never mutates raw events");

    // Delete copy: events remain; original schemes/configs remain.
    await click('[data-open-presentation]', 300);
    await click('[data-delete-presentation]', 450);
    await until(async () => !(await snap()).presentations.some(item => item.id === CId), "copy deleted");
    now = await snap();
    assert.equal(now.eventCount, initial.eventCount, "deleting scheme never deletes events");
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === BId)), BSnapshot);
    assert.equal(JSON.stringify(now.presentations.find(item => item.id === schemeA.id)), ASnapshot);
    // Deleting active C should fall back without disturbing source data.
    assert.ok(now.presentations.some(item => item.id === now.active));

    // Switch back to A: config, horizontal layout, all raw events and new title are visible.
    await click(`[data-preset-id="${schemeA.id}"]`, 450);
    await until(async () => (await snap()).active === schemeA.id && await js(`!!document.querySelector('[data-timeline-viewport]')`), "switch to A");
    await sleep(350);
    assert.equal(await js(`document.querySelector('[data-showcase]').dataset.presentationId`), schemeA.id);
    assert.match(await js(`document.querySelector('[data-showcase]').style.backgroundColor`), /232, 241, 245/);
    assert.ok((await js(`document.querySelectorAll('[data-event-card]').length`)) > 2, "A's own content rules show the full set again");
    assert.ok(await js(`document.querySelector('[data-event-card="${targetId}"]').textContent.includes('展示模式数据联动验证')`), "A sees shared event update");
    assert.equal(await js(`document.querySelector('[data-timeline-scale-overlay] [data-axis-color]').getAttribute('stop-color')`), "#2f6f8f");
    assert.ok(await js(`!!document.querySelector('[data-today-label]')`), "default today pill visible for horizontal scheme A");

    // Default is separate from active selection: mark B default, leave A active, reload and re-enter.
    await click(`[data-preset-id="${BId}"]`, 500);
    await click('[data-default-presentation]', 350);
    now = await snap(); assert.equal(now.defaults[collectionId], BId);
    assert.ok(await js(`!!document.querySelector('[data-default-badge]')`));
    await click(`[data-preset-id="${schemeA.id}"]`, 450);
    now = await snap(); assert.equal(now.active, schemeA.id); assert.equal(now.defaults[collectionId], BId);
    await js(`([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('完成并返回画布'))).click()`); await sleep(250);
    assert.equal((await rawEqual()).same, true, "all scheme management preserves raw event fields");

    // Reload preserves saved schemes, defaults, active selection and query-driven mode.
    await reload();
    await until(() => js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();return !!(s.ready&&document.querySelector('[data-showcase]'))})()`), "reload showcase");
    await sleep(800);
    await js(`(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();window.__lwRawSnapshot=JSON.stringify(s.events.map(e=>({id:e.id,title:e.title,description:e.description,date:e.date,categoryId:e.categoryId,x:e.x,y:e.y,width:e.width,height:e.height,coverAssetId:e.coverAssetId})));})()`);
    now = await snap();
    assert.ok(now.presentations.some(item => item.id === schemeA.id)); assert.ok(now.presentations.some(item => item.id === BId)); assert.ok(!now.presentations.some(item => item.id === CId));
    assert.deepEqual(now.presentations.find(item => item.id === schemeA.id), JSON.parse(ASnapshot), "A full config restored after reopen");
    assert.deepEqual(now.presentations.find(item => item.id === BId), JSON.parse(BSnapshot), "B full config restored after reopen");
    assert.equal(now.defaults[collectionId], BId);
    await until(async () => (await snap()).active === BId, "default scheme is chosen when entering showcase");
    assert.equal(await js(`document.querySelector('[data-showcase]').dataset.presentationId`), BId);
    assert.equal((await snap()).orientation, "vertical");
    assert.ok(await js(`!!document.querySelector('[data-showcase-bar] [data-showcase-default]')`));
    await until(() => js(`!!document.querySelector('[data-vertical-timeline]')`), "vertical restored");
    assert.equal(await js(`document.querySelectorAll('[data-vertical-timeline] [data-event-card]').length`), 2, "content filter restored after reopen");
    assert.ok(await js(`document.querySelector('[data-event-card="${targetId}"]').textContent.includes('展示模式数据联动验证')`));
    assert.equal(await js(`!!document.querySelector('[data-event-inspector]')`), false);

    // Mobile display: same scheme/data, touch-sized showcase controls, usable studio, vertical native scroll.
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true }); await sleep(650);
    await until(() => js(`!!document.querySelector('[data-showcase-bar]') && !!document.querySelector('[data-vertical-timeline]')`), "mobile showcase");
    const mobile = await js(`(()=>{const bar=document.querySelector('[data-showcase-bar]');const b=bar.getBoundingClientRect();const sizes=[...bar.querySelectorAll('button[data-exit-showcase],button[data-open-presentation],button[data-showcase-zoom],select[data-showcase-scheme],select[data-memory-layout-select],button[data-open-replay],button[data-timeline-more=showcase]')].map(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height}});return {rect:b.toJSON(),sizes,noMobileEdit:!document.querySelector('[data-mobile-timeline-toolbar]'),cards:document.querySelectorAll('[data-vertical-timeline] [data-event-card]').length,fits:bar.scrollWidth<=bar.clientWidth+1}})()`);
    assert.ok(mobile.rect.left >= -1 && mobile.rect.right <= 391, "showcase bar stays inside mobile viewport");
    assert.ok(mobile.sizes.length >= 5, "expected return, layout, playback, configuration and more");
    assert.ok(mobile.sizes.every(size => size.w >= 43.5 && size.h >= 43.5), "mobile showcase buttons/select are touch-sized: " + JSON.stringify(mobile.sizes));
    assert.equal(mobile.noMobileEdit, true); assert.equal(mobile.cards, 2); assert.equal(mobile.fits, true);
    await shot("presentation-showcase-mobile.png");
    await click('[data-timeline-more=showcase]', 250);
    assert.ok(await js("(()=>{const s=document.querySelector('[data-timeline-options] [data-showcase-scheme]');return s.offsetWidth>=44 && s.offsetHeight>=44 && s.value==="+JSON.stringify(BId)+"})()"), "selected scheme is touch accessible in More");
    await click('[data-timeline-options] > button:last-child', 250);
    await click('[data-open-presentation]', 350);
    const mobileDialog = await js(`(()=>{const d=document.querySelector('[data-presentation-studio]');if(!d)return null;const r=d.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,viewport:innerWidth,scrollOverflow:d.scrollWidth-d.clientWidth,hasSave:!!d.querySelector('[data-save-presentation]'),hasAs:!!d.querySelector('[data-save-as-presentation]'),hasName:!!d.querySelector('[data-presentation-name]')}})()`);
    assert.ok(mobileDialog && mobileDialog.left >= 0 && mobileDialog.right <= 391 && mobileDialog.width <= 390);
    assert.ok(mobileDialog.scrollOverflow <= 1, "presentation studio does not overflow horizontally on mobile");
    assert.ok(mobileDialog.hasSave && mobileDialog.hasAs && mobileDialog.hasName);
    await setVal('[data-design-jump]', 'image', 'change');
    assert.ok(await js("(()=>{const group=document.querySelector('[data-presentation-group=image]').getBoundingClientRect();return group.top>0 && group.top<innerHeight-80})()"), "mobile image section reached");
    await js(`([...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('完成并返回画布'))).click()`); await sleep(200);

    // Return to edit mode: toolbar/inspector return, mobile editing controls restored, no schema-side effects.
    await click('[data-exit-showcase]', 450);
    await until(() => js(`!location.search.includes('mode=showcase') && !!document.querySelector('[data-canvas-toolbar], [data-mobile-timeline-toolbar], [data-vertical-toolbar]') && !document.querySelector('[data-showcase-bar]') && !document.querySelector('[data-showcase]')`), "return to edit");
    assert.ok(await js(`!!document.querySelector('[data-event-inspector]')`), "editing inspector restored");
    assert.equal((await snap()).active, BId, "returning edit keeps selected scheme only as presentation, not data changes");
    const after = await rawEqual(); assert.equal(after.count, initial.eventCount, "no events created/deleted by scheme operations or reload");
    // Reuse the same original events and toolbar for art variants.
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/timeline?mode=showcase" });
    await until(() => js("!!document.querySelector('[data-open-presentation]')"), "art showcase");
    await sleep(600);
    // The legacy demo cards have no occurrence status. Art playback needs a confirmed memory.
    await js("(async()=>{const s=(await import('/src/store.ts')).useAppStore.getState();await s.createEvent({title:'艺术轴回忆',description:'已确认的播放样本',date:'2025-11-09',category:'未分类',tags:[],files:[],occurrenceStatus:'occurred',archivePolicy:'memory'})})()");
    const original = await js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()");
    const closeStudio = () => click('[data-presentation-studio]>button:last-child', 300);
    await click('[data-open-presentation]');
    await click('[data-preset-id="preset_rainbow"]', 350);
    await click('[data-preset-style="art"]');
    assert.ok(await js("document.querySelector('[data-save-presentation]').disabled"));
    await click('[data-new-scheme]');
    await click('[data-preset-style="art"]');
    await setVal('[data-presentation-name]', '艺术河流');
    await setVal('[data-display-layout]', 'horizontal', 'change');
    await click('[data-art-design]');
    await click('.art-themes button:nth-child(3)');
    await click('[data-art-apply]');
    await setVal('[data-axis-thickness]', '19');
    await click('[data-save-presentation]', 500);
    const river = await saved((await snap()).active);
    assert.equal(river.display.art.theme, 2);
    assert.equal(river.display.art.width, 19);
    assert.ok(await js("!!document.querySelector('[data-art-axis=\"2\"] [data-art-track]')"));
    await setVal('[data-art-theme]', '4', 'change');
    await setVal('[data-display-layout]', 'vertical', 'change');
    await setVal('[data-save-as-name]', '艺术竖轴');
    await click('[data-save-as-presentation]', 450);
    const vertical = await saved((await snap()).active);
    assert.notEqual(vertical.id, river.id);
    assert.equal(vertical.display.art.theme, 4);
    assert.ok(await js("!!document.querySelector('[data-vertical-timeline] [data-art-axis]')"));
    await click('[data-duplicate-presentation]', 450);
    const copyId = (await snap()).active;
    assert.notEqual(copyId, vertical.id);
    await setVal('[data-axis-color]', '#116c5d');
    await click('[data-save-presentation]', 400);
    assert.equal((await saved(copyId)).display.art.stops[0].color, "#116c5d");
    assert.deepEqual(await saved(vertical.id), vertical);
    assert.deepEqual(await saved(river.id), river);
    await click('[data-default-presentation]', 400);
    await closeStudio();
    // Touch stays enabled for the large-screen art tests, including after a reload.
    const showOptions = () => click('[data-timeline-more=showcase]',250);
    const hideOptions = () => click('[data-timeline-options=showcase] > button:last-child',250);
    await showOptions();
    await setVal('[data-showcase-scheme]', river.id, 'change');
    await until(() => js("!!document.querySelector('[data-screen-axis][data-art-axis]')"), "horizontal art");
    await click('[data-art-play]');
    assert.ok(await js("!!document.querySelector('.art-desk [data-art-scene]')"));
    await click('.art-desk>button:last-child');
    await showOptions();
    await setVal('[data-showcase-scheme]', 'preset_rainbow', 'change');
    assert.equal(await js("!!document.querySelector('[data-art-axis],[data-art-play]')"), false);
    await hideOptions();
    await reload();
    await until(() => js("!!document.querySelector('[data-vertical-timeline] [data-art-axis]')"), "art default reload");
    assert.equal((await snap()).active, copyId);
    assert.deepEqual(await saved(river.id), river);
    assert.equal(await js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()"), original);
    // The primary action must commit the preview even without a separate Save click.
    await showOptions();
    await setVal('[data-showcase-scheme]', 'preset_rainbow', 'change');
    await hideOptions();
    const builtInBefore = await saved('preset_rainbow');
    const countBefore = (await snap()).presentations.length;
    await click('[data-open-presentation]');
    await click('[data-preset-style="art"]');
    await setVal('[data-art-theme]', '2', 'change');
    await click('[data-apply-art]', 450);
    const applied = await snap();
    assert.equal(applied.presentations.length, countBefore + 1);
    assert.deepEqual(await saved('preset_rainbow'), builtInBefore);
    assert.equal((await saved(applied.active)).display.art.theme, 2);
    assert.equal(await js("document.querySelector('[data-art-axis]')?.dataset.artAxis"), "2");
    await showOptions();
    assert.equal(await js("document.querySelector('[data-showcase-scheme]').value"), applied.active);
    await hideOptions();
    await click('[data-open-presentation]');
    await setVal('[data-art-theme]', '6', 'change');
    await click('[data-apply-art]', 450);
    assert.equal((await snap()).presentations.length, countBefore + 1);
    assert.equal((await saved(applied.active)).display.art.theme, 6);
    assert.equal(await js("document.querySelector('[data-art-axis]')?.dataset.artAxis"), "6");
    await click('[data-open-presentation]');
    await setVal('[data-art-theme]', '1', 'change');
    await closeStudio();
    assert.equal(await js("document.querySelector('[data-art-axis]')?.dataset.artAxis"), "6");
    assert.equal(await js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()"), original);
    console.log("Art variants, native axes, immersive playback, switch, isolation, default and reload passed");
    await showOptions();
    await setVal('[data-showcase-scheme]', 'preset_rainbow', 'change');
    await hideOptions();
    const baseline = await js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()");
    const layout = mode => setVal('[data-memory-layout-select]',mode,'change');
    const rule = () => js("document.querySelector('.mw')?.dataset.rule");
    const zoomLevel = () => js("document.querySelector('.mw-controls input').value");
    const resize = async (width,height) => {
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=820});
      await sleep(300);
      assert.ok(await js("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.mw-stage').clientHeight>90"));
    };
    await layout("bottom");
    assert.equal(await rule(),"strict");
    await click('.mw-controls [title="适配本行"]');
    assert.ok(await js("!!document.querySelector('.mw-cord line[x1]')"));
    const beforeZoom=await zoomLevel();
    const box=await rectOf('.mw-stage');
    const mouse=(type,x,y,extra={})=>send('Input.dispatchMouseEvent',{type,x,y,...extra});
    await mouse('mouseWheel',box.cx,box.cy,{deltaX:0,deltaY:-120});
    await sleep(200);
    assert.notEqual(await zoomLevel(),beforeZoom);
    const dateText = () => js("document.querySelector('.mw-date').textContent");
    const beforeDrag=await dateText();
    await mouse('mousePressed',box.cx,box.cy,{button:'left',clickCount:1});
    await mouse('mouseMoved',box.cx-114,box.cy,{buttons:1});
    await sleep(100);
    await mouse('mouseReleased',box.cx-114,box.cy,{button:'left'});
    await sleep(250);
    assert.notEqual(await dateText(),beforeDrag);
    await click('.mw-date');
    await setVal('input[name=date]','2026-01-03');
    await click('[role=dialog] button[type=submit]');
    assert.match(await dateText(),/2026 . 01 . 03/);
    await click('.mw-segment button:last-child');
    for(const mode of ['bottom','single','wall']){
      await layout(mode);
      assert.equal(await rule(),"even");
      assert.ok(await js("!!document.querySelector('.mw-card')"));
      if(mode!=="bottom")assert.ok(await js("!!document.querySelector('.mw-clip')"));
      if(mode==="single")await shot("memory-single.png");
      await click('.mw-segment button:first-child');
      assert.equal(await rule(),"strict");
      assert.ok(await js("!!document.querySelector('[data-memory-anchor]')"));
      await click('.mw-segment button:last-child');
    }
    await click('[data-open-presentation]');
    await click('[data-apply-memory]',450);
    const wallId=(await snap()).active;
    assert.notEqual(wallId,'preset_rainbow');
    assert.equal((await saved(wallId)).display.memory.mode,'wall');
    assert.ok(!(await saved('preset_rainbow')).display?.memory);
    await click('[data-open-presentation]');
    await click('[data-default-presentation]');
    await closeStudio();
    await reload();
    await until(()=>js("document.querySelector('.mw')?.dataset.memoryLayout==='wall'"),"wall restored");
    await resize(820,1024);
    await resize(390,844);
    await shot("memory-mobile.png");
    const wallStage=await rectOf('.mw-stage');
    const scrollTop=async()=> (await rectOf('.mw-lane')).y;
    const top0=await scrollTop();
    await mouse("mouseWheel",wallStage.cx,wallStage.cy,{deltaY:105,deltaX:0});
    await sleep(200);
    assert.ok((await scrollTop())<top0);
    await mouse("mouseWheel",wallStage.cx,wallStage.cy,{deltaY:-105,deltaX:0});
    await sleep(200);
    await click(".mw-card");
    assert.ok(await js("!!document.querySelector('[role=dialog] img')"));
    await click("[role=dialog]>button:last-child");
    await click(".mw-rowmenu button");
    assert.ok(await js("!!document.querySelector('[role=dialog] .mw-settings')"));
    await click("[role=dialog]>button:last-child");
    await resize(844,390);
    await layout("single");
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    const pinchBox=await rectOf(".mw-stage");
    const touch=(type,d)=>send("Input.dispatchTouchEvent",{type,touchPoints:d?[-1,1].map((sign,id)=>({id,x:pinchBox.cx+sign*d,y:pinchBox.cy})):[]});
    const prePinch=Number(await zoomLevel());
    await touch("touchStart",45);
    await touch("touchMove",90);
    await touch("touchEnd");
    await sleep(200);
    assert.ok(Number(await zoomLevel())>prePinch);
    await resize(1440,900);
    await layout("");
    await until(()=>js("!!document.querySelector('[data-timeline-viewport],[data-vertical-timeline]')"),"classic restored");
    assert.equal(await js("(async()=>JSON.stringify((await import('/src/store.ts')).useAppStore.getState().events))()"),baseline);
    console.log("Memory layouts, rules, wheel, drag, date, copy, reload, mobile, pinch and unchanged events passed");
    assert.deepEqual(errors, []);
    console.log("PRESENTATION_MODE_BROWSER_CHECK_PASSED: independent showcase + reusable canvas, default entry, draft live preview/revert, create/save-current/save-as/rename/copy/delete/switch/default, independent A/B configs sharing raw events, content/axis/card/background/vertical effects, event edit reflected, persistence after reload, mobile 390px UI, return to edit");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/presentation-mode-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-presentation-mode-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
