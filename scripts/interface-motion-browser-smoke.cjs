// Run through AgentBrowserTests/Run.ps1 against a disposable local Vite origin.
const assert = require("node:assert/strict");
const { browser, sleep, until } = require("./explore-persistence-browser-smoke.cjs");
const reference = process.env.LW_REFERENCE === "1";
assert.ok(/^[1-9]\d{3,4}$/.test(process.env.LW_TEST_PORT) && +process.env.LW_TEST_PORT !== 5173);
async function run({ navigate, js, send, click, clickText, fill, shot }) {
  const wait = expression => until(() => js(expression), expression, 110);
  async function watch(path) {
    await navigate(path);
    await js(`(()=>{
      window.q = selector => document.querySelector(selector);
      window.samples = [];
      const seen = new WeakSet();
      function collect() {
        for (const a of document.getAnimations()) {
          const name = a.animationName || a.id;
          if (!name?.startsWith("lw-switch-") || seen.has(a)) continue;
          seen.add(a);
          samples.push({name, duration:a.effect.getTiming().duration});
        }
        requestAnimationFrame(collect);
      }
      collect();
    })()`);
  }
  async function expectMotion(name) {
    if (!reference) await wait("samples.some(s=>s.name==='lw-switch-"+name+"')");
    const samples = await js("window.samples.splice(0)");
    console.log(name, samples);
    assert.ok(samples.every(s=>s.duration>0 && s.duration<=220));
  }
  const settled = () => wait("!document.getAnimations().some(a=>(a.animationName||a.id)?.startsWith('lw-switch-'))");
  const tab = path => '[data-mobile-bottom-item="'+path+'"]';
  await watch("/");
  await wait("!!q('[data-home]')");
  await js("void(window.shell=q('.app-page'))");
  await click(tab("/journal"));
  await wait("!!q('[data-calendar-scroll]')");
  await expectMotion("page");
  assert.ok(await js("shell===q('.app-page')"));
  await click("[data-day][aria-current=date]");
  await wait("!!q('[data-journal-editor]')");
  await expectMotion("dialog");
  await settled();
  const title = "[data-journal-editor] input.journal-field";
  await fill(title,"草稿保留测试");
  await click("[data-journal-editor] [data-mode=card]");
  await wait("q('[data-journal-editor]').dataset.cardMode==='true'");
  await expectMotion("panel");
  await clickText(".journal-tabs button","照片");
  await clickText(".journal-tabs button","内容");
  await settled();
  assert.equal(await js("q("+JSON.stringify(title)+").value"),"草稿保留测试");
  await watch("/library");
  await wait("!!q('[data-memory-section=albums]')");
  await click("[data-memory-section=albums]");
  await expectMotion("panel");
  assert.equal(await js("q('[data-memory-section=albums]').getAttribute('aria-current')"),"page");
  await watch("/materials");
  await wait("!!q('[data-manager-tab=workflows]')");
  await click("[data-manager-tab=workflows]");
  await expectMotion("panel");
  await wait("!!q('[data-creative-recipes]')");
  await watch("/timeline");
  await js("import('/src/store.ts').then(({useAppStore})=>useAppStore.getState().setTimelineOrientation('horizontal'))");
  await wait("!!q('[data-mobile-open-card-library]')");
  await js("void(window.axis=q('[data-timeline-viewport]'))");
  await click("[data-mobile-open-card-library]");
  await wait("!!q('.material-box')");
  await expectMotion("shelf");
  await settled();
  await shot("shelf");
  await clickText(".material-box nav button","卡片");
  await expectMotion("panel");
  await wait("!!q('[data-card-preview]')");
  await click("[data-close-card-library]");
  await click("[data-mobile-tools-toggle]");
  await wait("!!q('.timeline-settings-tabs')");
  await settled();
  await js("samples.length=0");
  await clickText(".timeline-settings-tabs button","外观");
  await expectMotion("section");
  await click('[aria-label="关闭时间线设置"]');
  await wait("!q('[data-mobile-timeline-tools]')");
  await click("[data-mobile-enter-showcase]");
  await wait("!!q('[data-showcase-bar]')");
  await expectMotion("canvas");
  await settled();
  assert.ok(await js("axis===q('[data-timeline-viewport]')"));
  await shot("showcase");
  await click("[data-timeline-more=showcase]");
  await wait("!!q('[data-showcase-zoom]')");
  await settled();
  await js("samples.length=0");
  await click('[data-showcase-zoom="in"]');
  await sleep(250);
  assert.equal(await js("samples.length"),0,"zoom should not animate a screen change");
  await click("[data-timeline-options=showcase] > button:last-child");
  await wait("!q('[data-timeline-options]')");
  const layout = mode => js(`(()=>{const s=q('[data-memory-layout-select]');s.value='${mode}';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  for (const mode of ["single","wall","bottom"]) {
    await layout(mode);
    await wait("!!q('[data-memory-layout="+mode+"]')");
    await expectMotion("canvas");
  }
  await settled();
  await layout("single");
  await layout("wall");
  await layout("single");
  await wait("!!q('[data-memory-layout=single]')");
  await settled();
  assert.equal(await js("document.querySelectorAll('[data-memory-stage]').length"),1);
  assert.equal(await js("getComputedStyle(q('[data-showcase]')).opacity"),"1");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await wait("matchMedia('(prefers-reduced-motion:reduce)').matches");
  await js("samples.length=0");
  await layout("");
  await wait("!!q('[data-timeline-viewport]')");
  await click("[data-exit-showcase]");
  await wait("!!q('[data-mobile-open-card-library]')");
  await click("[data-mobile-open-card-library]");
  await sleep(120);
  await click("[data-close-card-library]");
  await click(tab("/journal"));
  await wait("!!q('[data-calendar-scroll]')");
  await click("[data-day][aria-current=date]");
  await wait("!!q('[data-journal-editor]')");
  await sleep(200);
  assert.deepEqual(await js("samples"),[],"reduced motion must skip all new transitions");
  console.log(reference?"Recorded baseline":"PASS routes, journal draft, library, materials, panels, timeline layouts, rapid changes, zoom and reduced motion");
}
browser(390,844,true,reference?"motion-before":"motion-after",run).catch(error=>{console.error(error);process.exitCode=1;});
