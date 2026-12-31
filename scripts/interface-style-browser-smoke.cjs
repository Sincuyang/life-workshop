// Isolated Chrome only. The reference run can point to a separate, unchanged development server.
const assert = require("node:assert/strict");
const {browser,until,sleep} = require("./explore-persistence-browser-smoke.cjs");
const port=process.env.LW_TEST_PORT;
assert.ok(/^\d{4,5}$/.test(port)&&Number(port)!==5173);
const reference=process.env.LW_REFERENCE==="1";
async function check(width,height,touch) {
  const prefix=(reference?"before":"after")+"-ui-"+width;
  await browser(width,height,touch,prefix,async({navigate,click,js,shot,send})=>{
    async function verify(label,selector) {
      await until(()=>js('!!document.querySelector('+JSON.stringify(selector)+')'),label);
      await js("document.fonts.ready.then(()=>true)");
      await sleep(250);
      const facts=await js(`(()=>{
        const root=document.querySelector(${JSON.stringify(selector)});
        const rect=root.getBoundingClientRect();
        const off=[...root.querySelectorAll("button,a,select")].filter(el=>{
          const b=el.getBoundingClientRect();
          return b.width>0 && (b.left<rect.left-1||b.right>rect.right+1);
        }).map(el=>el.textContent.slice(0,22));
        return {off,width:document.documentElement.scrollWidth,innerWidth,
          fonts:[...document.fonts].filter(f=>f.status==="loaded").map(f=>f.family),
          height:rect.height};
      })()`);
      console.log(prefix,label,JSON.stringify(facts));
      if (width===390||width===1440&&label==="home"||width===320&&label==="journal") await shot(label);
      if(!reference){
        assert.equal(facts.width,facts.innerWidth,label+" page overflow");
        if (label!=="home") assert.deepEqual(facts.off,[],label+" controls fit");
        if (label==="home") {
          if(width!==375) assert.ok(facts.fonts.some(f=>f.includes("Workshop")), "local UI font in use");
          else assert.equal(facts.fonts.length,0,"fallback without bundled fonts");
          const nav=touch?"[data-mobile-bottom-nav]":"[data-desktop-sidebar] nav";
          assert.ok(await js(`document.querySelectorAll('${nav} [data-nav-glyph]').length>=3`),"nav glyphs");
          if(touch) assert.ok(await js("Array.from(document.querySelectorAll('[data-mobile-bottom-item]')).every(b=>b.clientHeight>=44)"));
        }
      }
    }
    if (width===375) {
      // Exercise system fallback without blocking unrelated resources or using external CDNs.
      await send("Page.enable");
      await send("Page.addScriptToEvaluateOnNewDocument",{source:`document.addEventListener('DOMContentLoaded',()=>{
        const style=document.createElement('style');
        style.textContent='.app-shell {--interface-type:system-ui,sans-serif!important}';
        document.head.appendChild(style);
      })`});
    }
    await navigate("/");
    await verify("home","[data-home]");
    if(touch) {
      assert.ok(await js(`(()=>{
        const actions=document.querySelector(".home-actions");
        const row=[...actions.children].filter(el=>el.getBoundingClientRect().width);
        return row.every(el=>el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().height>=44);
      })()`),"home actions visible");
    }
    if(touch) {
      await click('[data-mobile-bottom-item="/"]');
      await verify("drawer","[data-mobile-nav] aside");
      await click("[data-mobile-close]");
      await click('[data-mobile-bottom-item="/journal"]');
      await verify("journal","[data-journal] .journal-calendar-toolbar");
      await verify("tools","[data-journal] .journal-tools");
      await click("[data-mobile-menu]");
      await sleep(250);
      await click('[data-mobile-nav] a[href="/settings"]');
    } else await click('[data-desktop-sidebar] a[href="/settings"]');
    await verify("settings","[data-settings-page]");
    await click('[aria-label="应用外观"] button:last-child');
    await until(()=>js("document.documentElement.classList.contains('dark')"),"dark");
    await verify("dark","[data-settings-page]");
    if(touch&&width===390) {
      await click("[data-mobile-menu]");
      await verify("night-menu","[data-mobile-nav] aside");
      await send("Emulation.setDeviceMetricsOverride",{width:844,height:390,deviceScaleFactor:1,mobile:true});
      await verify("landscape","[data-mobile-nav] aside");
    }
  });
}
(async()=>{
  for(const [w,h,t] of [[390,844,true],[320,568,true],[375,812,true],[820,1180,true],[1440,900,false],[1280,800,false],[1160,780,false]])await check(w,h,t);
  console.log("UI_STYLE_PASS");
})().catch(e=>{console.error(e);process.exitCode=1});
