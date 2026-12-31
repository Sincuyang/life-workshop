// Run against an isolated Vite instance with LW_TEST_PORT and a fresh CDP profile.
const assert = require("node:assert/strict");
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && +process.env.LW_TEST_PORT !== 5173);
const { browser, sleep, until } = require("./explore-persistence-browser-smoke.cjs");

async function run({ navigate, js, send, shot, fill }) {
  const wait = exp => until(() => js(exp), exp, 150);
  const touch = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: x == null ? [] : [{ x, y, id: 1 }] });
  async function tapPoint(x, y) {
    await touch("touchStart", x, y);
    await touch("touchEnd");
    await sleep(280);
  }
  async function hit(selector) {
    const rect = await js(`(() => {
      const node = q(${JSON.stringify(selector)});
      if (!node) return null;
      const { x, y, width, height } = node.getBoundingClientRect();
      const cx = x + width / 2, cy = y + height / 2;
      return { cx, cy, width, height, reachable: node.contains(document.elementFromPoint(cx, cy)) };
    })()`);
    assert.ok(rect && rect.reachable && rect.width >= 43.5 && rect.height >= 43.5, selector + " " + JSON.stringify(rect));
    return rect;
  }
  const tap = async selector => {
    const { cx, cy } = await hit(selector);
    await tapPoint(cx, cy);
  };
  async function rotate(width, height) {
    await send("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: true, screenWidth: width, screenHeight: height,
      screenOrientation: width > height ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 },
    });
    await sleep(580);
  }
  await navigate("/timeline?mode=showcase");
  // Clone a local sample in memory so even a tall phone has enough dated rows for a real drag.
  await js(`(async () => {
    const { useAppStore } = await import("/src/store.ts");
    const { normalizePresentation } = await import("/src/lib/presentationSchemes.ts");
    window.q = s => document.querySelector(s);
    window.rect = s => q(s)?.getBoundingClientRect();
    window.visible = s => [...document.querySelectorAll(s)].some(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 &&
        r.left < innerWidth && r.right > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    });
    window.state = useAppStore.getState;
    window.axis = layout => useAppStore.setState(s => ({
      timelineOrientation: layout,
      presentations: s.presentations.map(p => normalizePresentation({...p, display: {...p.display, layout}}))
    }));
    const sample = state().events.find(e => e.title);
    if (!sample) throw Error("Missing local sample events");
    useAppStore.setState({ events: Array.from({length:24}, (_,i) => ({
      ...sample, id:"test-day-"+i, title:"测试记录 " + (i+1), date:"2025-11-"+String(i+1).padStart(2, "0")
    })) });
    axis("vertical");
    state().setTheme("dark");
  })()`);
  const portrait = async () => {
    await wait("visible('.timeline-navigator-vertical [data-timeline-nav-track]')");
    await sleep(640);
    await shot("portrait");
    const toggle = await hit("[data-dock-toggle]");
    const track = await hit(".timeline-navigator-vertical [data-timeline-nav-track]");
    assert.ok(await js(`(() => {
      const rail = rect('[data-showcase-bar]'), view = rect('[data-vertical-timeline]');
      const slider = rect('.timeline-navigator-vertical');
      return rail.left >= innerWidth * .75 && rail.right <= innerWidth+1 &&
        slider.left >= innerWidth * .75 && slider.right <= innerWidth+1 &&
        Math.abs(rail.left + rail.width/2 - slider.left - slider.width/2) < 8 &&
        (rail.bottom <= slider.top+1 || rail.top >= slider.bottom-1) &&
        view.top <= 1 && view.height >= innerHeight-1 && view.width >= innerWidth * .75 &&
        !visible('.app-shell > div > header,[data-mobile-bottom-nav],[data-timeline-position]') &&
        document.documentElement.scrollWidth <= innerWidth;
    })()`), "portrait controls must share one right column and free both bars");
    assert.ok(Math.abs(toggle.cx - track.cx) < 8 && track.height >= 72);
    const pos = () => js("Number(q('.timeline-navigator-vertical [data-timeline-nav-track]').ariaValueNow)");
    const scroll = () => js("q('[data-vertical-day]').getBoundingClientRect().top");
    const { cx, cy, height } = track;
    await touch("touchStart", cx, cy);
    await sleep(100);
    const first = await pos(), top = await scroll();
    for (let i = 1; i <= 5; i++) {
      await touch("touchMove", cx, cy + height * .07 * i);
      await sleep(25);
    }
    await touch("touchEnd");
    await sleep(240);
    assert.ok(await pos() > first + 18 && await scroll() < top - 100, "drag must scroll the actual dated records");
    await tap("[data-dock-toggle]");
    await wait("visible('[data-dock-panel]')");
    await shot("navigation");
    await hit('[data-mobile-bottom-item="/journal"]');
    await tap("[data-jump-date]");
    await wait("visible('[role=dialog] input[type=date]')");
    await fill('[role=dialog] input[type=date]', "2025-11-12");
    await tap('[role=dialog] button[type=submit]');
    await sleep(610);
    assert.ok(await js(`visible('[data-vertical-day="2025-11-12"]') && !visible('[data-dock-panel],[role=dialog]')`));
  };
  await portrait();

  const active = "!!q('.app-shell[data-content-only]')";
  const tools = [
    "[data-dock-toggle]", "[data-timeline-fullscreen]", "[data-dock-panel]", "[data-timeline-position]",
    "[data-mobile-bottom-nav]", "[data-timeline-navigator]", "[data-mobile-timeline-toolbar]",
    "[data-vertical-tools]", "[data-vertical-important-section]", "[data-showcase-bar]", "[data-vertical-add-event]",
    "[data-vertical-open-card-library]", ".mw-controls", ".ar-free-tools", ".ar-zoom",
    ".ar-reveal", ".app-shell > div > header", "[data-close-card-library]",
    ".mw-rowmenu", ".mw-scroll", ".mw-recenter", "[data-vertical-range]", "[data-column-summary]"
  ].join(",");
  async function leave(method) {
    if (method === "back") {
      assert.equal(await js("window.dispatchEvent(new Event('lifeworkshop:back',{cancelable:true}))"), false);
    } else if (method === "escape") {
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      }
    } else {
      const point = await js(`(() => {
        for (let y=12; y<innerHeight-12; y+=28) for (let x=12; x<innerWidth-12; x+=32) {
          const target = document.elementFromPoint(x,y);
          if (target?.closest('[data-timeline-viewport]') &&
              !target.closest('button,[role=button],input,select,[data-event-id],[data-event-card],svg')) return {x,y};
        }
      })()`);
      assert.ok(point, "no blank space to restore controls");
      await tapPoint(point.x, point.y);
    }
    await wait("!" + active);
    await sleep(320);
  }
  async function inspect(name, selector, exit) {
    await wait("visible(" + JSON.stringify(selector) + ")");
    await sleep(360);
    const snapshot = () => js(`({
      url:location.href, orientation:state().timelineOrientation, layout:q('[data-memory-layout-select]')?.value,
      event:state().selectedEventId, presentation:state().activePresentationId,
      events:state().events.map(item=>[item.id,item.date,item.title])
    })`);
    const before = await snapshot();
    await tap("[data-timeline-fullscreen]");
    await wait(active);
    await sleep(380);
    const result = await js(`(() => {
      const r = rect(${JSON.stringify(selector)});
      return {
        size: r && [r.x,r.y,r.width,r.height].map(Math.round),
        full: r && r.x <= 1 && r.y <= 1 && r.right >= innerWidth-1 && r.bottom >= innerHeight-1,
        chrome: ${JSON.stringify(tools)}.split(",").filter(visible),
      };
    })()`);
    console.log(name, result);
    if (name === "edit-horizontal" || name === "show-vertical") await shot(name);
    assert.ok(result.full, name + " must fill the viewport");
    assert.deepEqual(result.chrome, [], name + " must hide all controls");
    if (name === "edit-horizontal") {
      const start = await js("state().camera.panX");
      await touch("touchStart", 540, 76);
      for (let i = 1; i <= 6; i++) {
        await touch("touchMove", 540 - i * 16, 76);
        await sleep(32);
      }
      await sleep(170);
      await touch("touchEnd");
      await sleep(220);
      assert.ok(await js(active) && Math.abs(await js("state().camera.panX") - start) > 70, "pan in fullscreen without exiting");
    }
    await leave(exit);
    await hit("[data-timeline-fullscreen]");
    assert.deepEqual(await snapshot(), before, name + " must restore mode and preserve records");
    assert.equal(await js("visible('[role=dialog],[data-dock-panel]')"), false);
  }

  await rotate(844, 390);
  await inspect("show-vertical", "[data-vertical-timeline]", "back");
  await tap("[data-exit-showcase]");
  await wait("visible('[data-vertical-tools]') && !q('[data-showcase-bar]')");
  await inspect("edit-vertical", "[data-vertical-timeline]", "escape");
  await js("axis('horizontal')");
  await inspect("edit-horizontal", "[data-timeline-viewport]", "tap");
  await tap("[data-mobile-enter-showcase]");
  await wait("visible('[data-showcase-bar]')");
  await inspect("show-horizontal", "[data-timeline-viewport]", "tap");
  for (const mode of ["bottom", "single", "wall", "free"]) {
    await js(`(() => {
      const s = q('[data-memory-layout-select]');
      s.value = "${mode}";
      s.dispatchEvent(new Event("change",{ bubbles:true }));
    })()`);
    await wait(`q('[data-memory-layout-select]').value === "${mode}"`);
    await inspect("show-" + mode, mode === "free" ? ".ar-stage" : "[data-memory-stage]", "back");
  }
  await rotate(360, 800);
  assert.equal(await js("q('[data-memory-layout-select]').value"), "free");
  await tap("[data-dock-toggle]");
  await tap('[data-mobile-bottom-item="/journal"]');
  await wait("location.pathname === '/journal' && visible('.journal-tools')");
  assert.equal(await js(active), false);
  console.log("PASS portrait right rail, drag, date jump, page switch, landscape fullscreen, Back, Escape, blank tap and rotation");
}

browser(360, 800, true, "timeline-focus", run).catch(error => { console.error(error); process.exitCode = 1; });

