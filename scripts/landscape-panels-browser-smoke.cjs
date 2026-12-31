// LW_TEST_PORT=<isolated Vite port> node --experimental-websocket scripts/landscape-panels-browser-smoke.cjs
// --measure reports the old layout, including inaccessible controls. Normal runs enforce reachability.
const assert = require("node:assert/strict");
const { browser, until, sleep } = require("./explore-persistence-browser-smoke.cjs");
const baseline = process.argv.includes("--measure");

async function runPanels({ js, navigate, send, shot }, width, height) {
  const wait = (selector, present = true) => until(() => js(`!!document.querySelector(${JSON.stringify(selector)}) === ${present}`), selector);
  const capture = async name => {
    if (process.argv.includes("--shots")) await shot(name);
  };
  const prefix = width + "x" + height;
  // Inspect the point used for tapping, including clipping by a scroll parent.
  async function hit(selector, reveal = false) {
    await wait(selector);
    const query = "document.querySelector(" + JSON.stringify(selector) + ")";
    if (reveal) await js(query + ".scrollIntoView({block:'center',inline:'nearest'})");
    await sleep(90);
    return js(`(()=>{
      const el=${query}, r=el.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      return {x,y,h:r.height,ok:r.height>0 && r.width>0 && r.top>=-1 && r.bottom<=innerHeight+1 &&
        r.left>=-1 && r.right<=innerWidth+1 && el.contains(document.elementFromPoint(x,y))};
    })()`);
  }
  async function tap(selector, reveal = true) {
    const point = await hit(selector, reveal);
    if (baseline) {
      if (!point.ok) console.log(prefix, "baseline unreachable", selector);
      await js(`document.querySelector(${JSON.stringify(selector)}).click()`);
    } else {
      assert.ok(point.ok, prefix + " obscured " + selector + " " + JSON.stringify(point));
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: point.x, y: point.y }] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await sleep(180);
  }
  async function measure(name, selector, first, last, floor) {
    await wait(selector);
    const query = "document.querySelector(" + JSON.stringify(selector) + ")";
    await js(query + ".scrollTop=0");
    const top = await hit(first);
    const info = await js(`(()=>{
      const el=${query}, box=el.getBoundingClientRect();
      let top=Math.max(0,box.top), bottom=Math.min(innerHeight,box.bottom);
      for(let p=el.parentElement;p;p=p.parentElement){
        if(getComputedStyle(p).overflowY==="visible") continue;
        const clip=p.getBoundingClientRect();
        top=Math.max(top,clip.top);
        bottom=Math.min(bottom,clip.bottom);
      }
      const visible=Math.max(0,bottom-top);
      el.scrollTop=el.scrollHeight;
      return {height:Math.round(visible), width:el.clientWidth, overflowX:el.scrollWidth-el.clientWidth,
        scroll:el.scrollTop, max:el.scrollHeight-el.clientHeight};
    })()`);
    const bottom = await hit(last);
    console.log(prefix, name, JSON.stringify({...info,first:top.ok,last:bottom.ok}));
    if (!baseline) {
      assert.ok(info.height >= floor, prefix + " " + name + " needs at least " + floor + "px");
      assert.ok(info.overflowX <= 1 && Math.abs(info.scroll-info.max) <= 1, name + " clipped");
      assert.ok(top.ok && bottom.ok, name + " unreachable " + JSON.stringify({top,bottom}));
    }
    await js(query + ".scrollTop=0");
  }
  await navigate("/timeline");
  await wait("[data-mobile-tools-toggle], [data-vertical-toolbar]");
  if (await js("!!document.querySelector('[data-vertical-toolbar]')")) {
    await tap("[data-timeline-orientation-control] button:last-child");
  }
  await tap("[data-mobile-tools-toggle]");
  await wait("[data-mobile-timeline-tools]");
  await capture("tools");
  await measure("timeline", "[data-mobile-timeline-tools] > div:nth-child(3)",
    '[data-mobile-orientation="vertical"]', '[data-mobile-timeline-tools] [data-manage-events]',height*.57);
  await tap('[aria-label="关闭时间线设置"]',false);
  await wait("[data-mobile-timeline-tools]",false);

  await navigate("/timeline?mode=showcase");
  await wait("[data-showcase-bar]");
  const selected = async () => {
    if (baseline) return js("document.querySelector('[data-showcase-scheme]').value");
    await tap("[data-timeline-more=showcase]");
    await wait("[data-showcase-scheme]");
    const value = await js("document.querySelector('[data-showcase-scheme]').value");
    await tap("[data-timeline-options=showcase] > button:last-child",false);
    await wait("[data-timeline-options=showcase]",false);
    return value;
  };
  const before = await selected();
  await tap("[data-open-presentation]");
  const studio = "[data-presentation-studio]";
  await wait("[data-presentation-name]");
  await capture("presentation");
  await measure("schemes", studio+" aside", "[data-new-scheme]", "[data-save-as-presentation]",height*.57);
  await measure("editor", studio+" aside + div", "[data-presentation-name]", "[data-show-images]",height*.57);
  await js(`(()=>{const s=document.querySelector('[data-design-jump]');s.value='content';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  const jump = await hit("[data-content-category-mode]");
  if (!baseline) assert.ok(jump.ok,"jump to content");
  await tap('[data-preset-style="art"]');
  await wait("[data-apply-art]");
  await capture("art-preset");
  await tap("[data-art-design]");
  await wait(".art-settings");
  await capture("art-desk");
  await measure("art", ".art-settings", ".art-themes button", '.art-settings > label:last-child input[type="checkbox"]',height*.42);
  await tap(".art-tools footer button:first-of-type",false);
  await wait(".art-settings",false);
  await tap(studio+" > div:last-of-type button:first-of-type",false);
  await wait(studio,false);
  assert.equal(await selected(),before,"cancel preserved the applied scheme");

  await tap("[data-open-replay]");
  await tap("[data-replay-settings]");
  await wait("[data-replay-apply]");
  await capture("player");
  await measure("playback", ".rp-panel:has(.replay-settings)", '[name="playbackSpeed"]', "[data-replay-apply]",height*.70);
  await tap(".rp-panel > button:last-child",false);
  await wait("[data-replay-apply]",false);
  await tap("[data-replay-events]");
  await wait("[data-event-range]");
  await capture("events");
  const results = "[data-event-range] > .overflow-y-auto";
  await measure("events",results,results+" [data-range-item]",results+" > label:last-of-type [data-range-item]",height*.40);
  if (!baseline) {
    for (const selector of ['[aria-label="事件来源"]','[aria-label="搜索事件"]',"[data-range-future]","[data-play-range]"]) {
      assert.ok((await hit("[data-event-range] "+selector)).ok, "event scope " + selector);
    }
    assert.equal(await js("document.querySelector('[data-play-checked]').disabled"),true,"no event chosen yet");
    await tap(results+" [data-range-item]",false);
    assert.equal(await js("document.querySelector('[data-play-checked]').disabled"),false,"event picked");
    assert.ok((await hit("[data-play-checked]")).ok, "enabled play selected is reachable");
  }
  await tap(".rp-panel > button:last-child",false);
  await wait("[data-event-range]",false);
  await tap("[data-replay-close]");
  await wait("[data-replay-close]",false);
}

module.exports = { runPanels };
if (require.main === module) (async()=>{
  for (const [w,h] of [[667,320],[844,390]]) {
    const label = (baseline ? "before" : "after") + "-panels-" + w;
    await browser(w,h,true,label,driver=>runPanels(driver,w,h));
  }
  console.log(baseline ? "LANDSCAPE_PANELS_MEASURED" : "LANDSCAPE_PANELS_PASSED");
})().catch(error=>{ console.error(error); process.exitCode=1; });
