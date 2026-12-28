// Requires Vite at the task Vite origin. Run: node --experimental-websocket scripts/journal-calendar-browser-smoke.cjs
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-journal-calendar-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const H = 360, TOTAL = 1212;
const pad = n => String(n).padStart(2, "0");
const indexOf = month => { const [y, m] = month.split("-").map(Number); return (y - 2000) * 12 + m - 1; };
const monthAt = top => Math.floor(top / H);
const fromIndex = index => { let y = 2000 + Math.floor(index / 12), m = index % 12 + 1; return `${y}-${pad(m)}`; };
const label = month => `${Number(month.slice(0, 4))}年${Number(month.slice(5))}月`;
async function until(fn, name, attempts = 220) { for (let i = 0; i < attempts; i += 1) { const value = await fn(); if (value) return value; await sleep(80); } throw Error("Timeout " + name); }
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
  const rectOf = selector => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,cx:r.left+r.width/2,cy:r.top+r.height/2,bottom:r.bottom,right:r.right}})()`);
  const click = async (selector, wait = 180, reveal = true) => { if (reveal) { await js(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:"center",inline:"center"})`); await sleep(80); } const r = await rectOf(selector); assert.ok(r, "missing " + selector); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.cx, y: r.cy, button: "left", clickCount: 1 }); await sleep(wait); };
  const setVal = async (selector, value, kind = "input") => js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing ${selector.replace(/"/g, "'")}");const proto=el.tagName==="SELECT"?HTMLSelectElement.prototype:el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(${JSON.stringify(kind)},{bubbles:true}));})()`).then(() => sleep(160));
  const state = () => js(`(()=>{const s=document.querySelector('[data-calendar-scroll]');if(!s)return null;const sr=s.getBoundingClientRect();const headings=[...document.querySelectorAll('[data-month-heading]')].map(el=>({month:el.dataset.monthHeading,index:Number(el.closest('[data-month-index]')?.dataset.monthIndex),top:el.closest('[data-month-index]')?.getBoundingClientRect().top}));const todayEl=document.querySelector('[data-calendar-scroll] [data-day][aria-current="date"]');const tr=todayEl?.getBoundingClientRect();const selected=[...document.querySelectorAll('[data-calendar-scroll] [data-day][aria-pressed="true"]')].map(el=>el.dataset.day);const journal=document.querySelector('.journal-page');return {top:s.scrollTop,height:s.clientHeight,scrollHeight:s.scrollHeight,header:document.querySelector('[data-calendar-current-month]')?.textContent.trim(),headings,selected,todayVisible:!!tr&&tr.top>=sr.top-1&&tr.bottom<=sr.bottom+1,todayPressed:todayEl?.getAttribute('aria-pressed'),todayLabel:todayEl?.getAttribute('aria-label'),todayRect:tr?{top:tr.top,bottom:tr.bottom,height:tr.height}:null,rect:{top:sr.top,bottom:sr.bottom,height:sr.height,cx:sr.left+sr.width/2,cy:sr.top+sr.height/2},touchAction:getComputedStyle(s).touchAction,overscroll:getComputedStyle(s).overscrollBehaviorY,overflow:getComputedStyle(s).overflowY,journalOverflow:getComputedStyle(journal).overflowY,windowScroll:window.scrollY,dialog:!!document.querySelector('[data-journal-editor]')}})()`);
  const setTop = async (top, expectedMonth) => { await js(`(()=>{const el=document.querySelector('[data-calendar-scroll]');el.scrollTop=${top};el.dispatchEvent(new Event('scroll',{bubbles:true}))})()`); await until(async () => { const s = await state(); return s.top === top && (!expectedMonth || s.header === label(expectedMonth)); }, "scroll " + top); await sleep(120); return state(); };
  const storeEvents = () => js(`(async()=>{const s=(await import(performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/store.ts')?.name || '/src/store.ts')).useAppStore.getState();return s.events.filter(e=>e.collectionId===s.activeCollectionId).map(e=>({id:e.id,title:e.title,date:e.date,description:e.description,eventType:e.eventType??'normal'}))})()`);
  const shot = async name => { const result = await send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/" + name, Buffer.from(result.data, "base64")); };
  try {
    await send("Runtime.enable"); await send("Page.bringToFront");
    await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: appOrigin + "/journal" });
    await until(() => js(`(()=>{const s=document.querySelector('[data-calendar-scroll]');return !!(s&&s.clientHeight>200&&s.scrollHeight>100000)})()`), "continuous calendar mounted");
    await sleep(350);
    const today = await js(`(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()`);
    const todayMonth = today.slice(0, 7), todayIndex = indexOf(todayMonth);
    let s = await state();
    assert.ok(s.scrollHeight >= TOTAL * H && s.scrollHeight <= TOTAL * H + s.height, "native scroll axis covers 2000-01 through 2100-12 with a small tail for aligning the last month");
    assert.equal(s.top, todayIndex * H, "initial native scroll aligns current month");
    assert.equal(s.header, label(todayMonth));
    assert.equal(s.todayVisible, true, "today cell is inside the viewport on initial open");
    assert.equal(s.todayPressed, "true"); assert.equal(s.selected[0], today);
    assert.ok(s.height > 300); assert.equal(s.overflow, "auto"); assert.equal(s.touchAction, "pan-y"); assert.equal(s.overscroll, "contain"); assert.equal(s.journalOverflow, "hidden");
    assert.ok(s.headings.length >= 2 && s.headings.length <= 7, "only a small virtualized month window is mounted");
    for (let i = 1; i < s.headings.length; i += 1) assert.equal(s.headings[i].index, s.headings[i - 1].index + 1, "mounted months are chronologically continuous");
    assert.equal(await js(`document.querySelectorAll('.journal-icon').length`), 0, "old previous/next month controls are gone");
    console.log("INITIAL", JSON.stringify({ today, header: s.header, months: s.headings.map(h => h.month), height: s.height }));
    await shot("journal-calendar-initial.png");

    // Direct continuous positions across years; heading follows actual native scroll geometry.
    for (const month of ["2024-12", "2025-01", "2025-02", "2025-12", "2026-01", "2027-01", "2099-12", "2100-01", "2100-12"]) {
      const top = indexOf(month) * H; s = await setTop(top, month);
      assert.equal(s.top, top); assert.equal(s.header, label(month)); assert.ok(s.headings.some(h => h.month === month));
      assert.ok(s.headings.length <= 7); assert.ok(s.selected.every(day => day === today), "scrolling never changes the selected day");
    }
    // A real mouse wheel moves the native scroller forward and backward, not the outer page.
    const baseMonth = "2025-01", baseTop = indexOf(baseMonth) * H;
    s = await setTop(baseTop, baseMonth); const wheelPoint = s.rect;
    await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: wheelPoint.cx, y: wheelPoint.cy, deltaX: 0, deltaY: 520 }); await sleep(800);
    let afterWheel = await state();
    assert.ok(afterWheel.top > s.top + 80, "mouse wheel scrolls calendar downward"); assert.ok(afterWheel.top < s.top + 1000, "one wheel gesture does not leap across many months");
    let wheelMonthIndex = Math.floor((afterWheel.top + Math.min(64, afterWheel.height * .25)) / H);
    assert.equal(afterWheel.header, label(fromIndex(wheelMonthIndex)), "heading follows wheel position");
    assert.ok(wheelMonthIndex - monthAt(s.top) >= 1 && wheelMonthIndex - monthAt(s.top) <= 4, "wheel moves a natural number of months");
    assert.equal(afterWheel.windowScroll, 0, "wheel is consumed inside calendar, outer page stays put");
    await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: wheelPoint.cx, y: wheelPoint.cy, deltaX: 0, deltaY: -520 }); await sleep(800);
    const afterBack = await state(); assert.ok(afterBack.top < afterWheel.top - 80, "wheel scrolls back upward");
    assert.equal(afterBack.header, label(fromIndex(Math.floor((afterBack.top + Math.min(64, afterBack.height * .25)) / H))));

    // Quick year-month jump to leap February 2028; selection stays untouched.
    await click("[data-calendar-jump-open]");
    await until(() => js(`!!document.querySelector('[data-calendar-jump]')`), "year-month jump dialog");
    await setVal("[data-calendar-jump-year]", "2028", "change"); await setVal("[data-calendar-jump-month]", "2", "change");
    await click("[data-calendar-jump-go]");
    await until(() => js(`!document.querySelector('[data-calendar-jump]')`), "jump dialog closed");
    await until(async () => (await state()).header === "2028年2月", "jump heading");
    s = await state(); assert.equal(s.top, indexOf("2028-02") * H); assert.equal(s.selected.length, 0, "jump alone does not select a date");
    const febInfo = await js(`(()=>{const block=document.querySelector('[data-month="2028-02"]');if(!block)return null;const days=[...block.querySelectorAll('[data-day]')].map(b=>b.dataset.day);return {month:block.dataset.month,days,heading:block.querySelector('[data-month-heading]').textContent,rows:block.querySelectorAll('.journal-calendar-grid > *').length}})()`);
    assert.equal(febInfo.month, "2028-02"); assert.equal(febInfo.days.length, 29); assert.equal(febInfo.days[0], "2028-02-01"); assert.equal(febInfo.days.at(-1), "2028-02-29"); assert.ok(!febInfo.days.includes("2028-02-30")); assert.equal(febInfo.rows, 42);
    assert.ok(await js(`!!document.querySelector('[data-month="2028-01"] [data-day="2028-01-31"]')`), "previous adjacent month is visibly continuous above leap February");
    assert.ok(await js(`!!document.querySelector('[data-month="2028-03"] [data-day="2028-03-01"]')`), "next adjacent month follows in the same virtual axis");
    await shot("journal-calendar-leap-february.png");
    const beforeEvents = await storeEvents(); assert.ok(!beforeEvents.some(e => e.date === "2028-02-29"), "fresh test data has no record on chosen leap day");
    const dayRect = await js(`(()=>{const r=document.querySelector('[data-day="2028-02-29"]').getBoundingClientRect(),s=document.querySelector('[data-calendar-scroll]').getBoundingClientRect();return {top:r.top,bottom:r.bottom,sTop:s.top,sBottom:s.bottom,height:r.height}})()`);
    assert.ok(dayRect.top >= dayRect.sTop && dayRect.bottom <= dayRect.sBottom, "chosen leap day is visible in viewport"); assert.ok(dayRect.height >= 36);

    // Select a date -> existing journal record form opens -> create -> persists exact date.
    await click('[data-day="2028-02-29"]', 320, false);
    await until(() => js(`!!document.querySelector('[data-journal-editor]')`), "journal editor opens from selected date");
    assert.match(await js(`document.querySelector('[data-journal-editor]').textContent`), /2028-02-29/);
    await setVal("[data-journal-editor] input.journal-field", "连续日历闰日记录");
    await setVal("[data-journal-editor] [data-diary]", "日期选择未偏移：创建于2028-02-29");
    await click("[data-save-journal]", 380);
    await until(() => js(`!document.querySelector('[data-journal-editor]')`), "new journal record saved");
    let events = await storeEvents(); const created = events.find(e => e.title === "连续日历闰日记录");
    assert.ok(created && created.date === "2028-02-29", "new event keeps exact leap-day date (no timezone offset)"); assert.equal(events.length, beforeEvents.length + 1);
    s = await state(); assert.equal(s.selected[0], "2028-02-29"); assert.equal(s.header, "2028年2月");
    assert.equal(await js(`document.querySelector('[data-day="2028-02-29"]').getAttribute('aria-pressed')`), "true");
    assert.ok(await js(`!!document.querySelector('[data-day="2028-02-29"] i') || !!document.querySelector('[data-day="2028-02-29"] b')`), "saved date gets an event marker inside its cell");
    // Reopen same date and edit through the normal journal flow.
    await click('[data-day="2028-02-29"]', 300, false);
    await until(() => js(`!!document.querySelector('[data-journal-editor]')`), "journal editor reopens existing record");
    assert.equal(await js(`document.querySelector('[data-journal-editor] input.journal-field').value`), "连续日历闰日记录");
    await setVal("[data-journal-editor] input.journal-field", "连续日历闰日记录 · 已编辑");
    await click("[data-save-journal]", 380);
    await until(() => js(`!document.querySelector('[data-journal-editor]')`), "existing journal record edited");
    events = await storeEvents(); const edited = events.find(e => e.id === created.id);
    assert.equal(events.length, beforeEvents.length + 1, "editing does not duplicate event"); assert.equal(edited.title, "连续日历闰日记录 · 已编辑"); assert.equal(edited.date, "2028-02-29");

    // Today only scrolls/reveals; it must not replace the selected leap day.
    await click("[data-calendar-today]", 450);
    assert.equal(await js(`!!document.querySelector('[data-journal-editor]')`), false, "today shortcut does not open or modify record");
    await until(async () => (await state()).header === label(todayMonth), "today heading");
    s = await state(); assert.equal(s.todayVisible, true, "today date is visible after shortcut"); assert.equal(s.todayPressed, "false", "today shortcut does not select today"); assert.equal(s.selected.length, 0, "previously selected leap day is offscreen but unchanged");
    // Browsing today must leave the selected date visible even if its cell is off screen.
    const selectedWrite = "[data-journal-write-selected]";
    const todayWrite = "[data-journal-write-today]";
    assert.match(await js(`document.querySelector('${selectedWrite}').innerText`), /2028-02-29/);
    const dismissDraft = async () => {
      for (const type of ["keyDown","keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key:"Escape", code:"Escape", windowsVirtualKeyCode:27 });
      }
      await until(() => js("!document.querySelector('[data-journal-editor]')"), "close blank draft");
    };
    await click(selectedWrite);
    assert.match(await js("document.querySelector('[data-journal-editor]').textContent"), /2028-02-29/);
    assert.equal(await js("document.querySelector('[data-journal-editor] input.journal-field').value"), "");
    await dismissDraft();
    assert.deepEqual(await storeEvents(), events);
    // Return to the prior month: the selected date is still marked; then explicitly clicking today selects it.
    await click("[data-calendar-jump-open]"); await until(() => js(`!!document.querySelector('[data-calendar-jump]')`), "jump reopen");
    await setVal("[data-calendar-jump-year]", "2028", "change"); await setVal("[data-calendar-jump-month]", "2", "change"); await click("[data-calendar-jump-go]");
    await until(async () => (await state()).header === "2028年2月" && !(await state()).dialog, "jump back"); await sleep(250);
    assert.equal(await js(`document.querySelector('[data-day="2028-02-29"]').getAttribute('aria-pressed')`), "true", "today shortcut preserved user's selected date");
    await click("[data-calendar-today]", 450);
    await click(`[data-calendar-scroll] [data-day="${today}"]`, 350, false);
    await until(() => js(`!!document.querySelector('[data-journal-editor]')`), "explicit today click opens form");
    assert.ok(await js(`document.querySelector('[data-day="${today}"]').getAttribute('aria-pressed')==='true'`), "explicit click selects today");
    assert.match(await js(`document.querySelector('[data-journal-editor]').textContent`), new RegExp(today));
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(250);
    assert.equal(await js(`!!document.querySelector('[data-journal-editor]')`), false);

    assert.equal(await js(`!!document.querySelector('${todayWrite}')`), false);
    await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
    await sleep(350);
    const other = await js(`[...document.querySelectorAll('[data-day]')].find(el=>el.dataset.day!=='${today}' && el.dataset.day.startsWith('${todayMonth}'))?.dataset.day`);
    assert.ok(other);
    await click(`[data-day="${other}"]`);
    await dismissDraft();
    await click("[data-calendar-today]", 450);
    for (const selector of [todayWrite, selectedWrite]) {
      const rect = await rectOf(selector);
      assert.ok(rect && await js(`(()=>{const el=document.querySelector('${selector}'), r=el.getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth && r.height>=44 && el.contains(document.elementFromPoint(${rect.cx},${rect.cy}));})()`));
    }
    await shot("journal-write-dates.png");
    await click(todayWrite);
    assert.match(await js("document.querySelector('[data-journal-editor]').textContent"), new RegExp(today));
    assert.equal(await js("document.querySelector('[data-journal-editor] input.journal-field').value"), "");
    await setVal("[data-journal-editor] input.journal-field", "今日独立记录");
    await click("[data-save-journal]", 380);
    await until(() => js("!document.querySelector('[data-journal-editor]')"), "today draft saved");
    const afterWrite = await storeEvents();
    assert.equal(afterWrite.length, events.length + 1);
    assert.equal(afterWrite.find(e => e.title === "今日独立记录")?.date, today);
    assert.deepEqual(afterWrite.find(e => e.id === edited.id), edited);
    // Mobile: same continuous native scroller, touch-sized days, real touch swipe drives months and inertia remains browser-native.
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true }); await sleep(700);
    s = await state(); assert.ok(s && s.height > 250, "mobile continuous calendar has a usable scroll viewport");
    assert.equal(s.touchAction, "pan-y"); assert.equal(s.overscroll, "contain");
    await click("[data-calendar-today]", 500); s = await state();
    const mobileDay = s.todayRect; assert.ok(mobileDay && mobileDay.height >= 38, "mobile date targets remain comfortably tappable"); assert.equal(s.todayVisible, true);
    await shot("journal-calendar-mobile.png");
    const touchStartTop = s.top;
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.rect.cx, y: s.rect.cy + 90, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
    for (let step = 1; step <= 7; step += 1) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: s.rect.cx, y: s.rect.cy + 90 - step * 27, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(20); }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(900);
    const afterTouch = await state();
    assert.ok(afterTouch.top > touchStartTop + 40, `real touch swipe upward scrolls content (${touchStartTop} → ${afterTouch.top})`);
    assert.equal(afterTouch.header, label(fromIndex(Math.floor((afterTouch.top + Math.min(64, afterTouch.height * .25)) / H))), "mobile heading stays synchronized after touch scroll");
    assert.equal(afterTouch.windowScroll, 0, "touch gesture stays inside calendar, not the outer page");
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.rect.cx, y: s.rect.cy - 80, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
    for (let step = 1; step <= 5; step += 1) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: s.rect.cx, y: s.rect.cy - 80 + step * 28, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(20); }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(700);
    assert.ok((await state()).top < afterTouch.top - 20, "reverse swipe scrolls upward on touch");
    await shot("journal-calendar-mobile-scrolled.png");
    assert.deepEqual(errors, []);
    console.log("JOURNAL_CALENDAR_BROWSER_CHECK_PASSED: native continuous months 2000–2100, bounded virtualization, year-crossing heading sync, wheel both directions, quick year-month jump, leap-day 29, create/edit through existing journal flow preserved dates, Today reveals without selecting, explicit today click opens form, mobile native touch swipe both directions");
  } catch (error) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" }).catch(() => null);
    if (screenshot) { fs.mkdirSync("artifacts/visual", { recursive: true }); fs.writeFileSync("artifacts/visual/journal-calendar-failure.png", Buffer.from(screenshot.data, "base64")); }
    throw error;
  } finally {
    if (errors.length) console.error(errors);
    await send("Browser.close").catch(() => {}); ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await sleep(650); if (edge.exitCode === null) edge.kill(); if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-journal-calendar-")) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { console.warn("Temporary Edge profile still in use"); } } });
