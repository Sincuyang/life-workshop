// Pure checks + optional structural budgets for the installed life-touch.cjs JSONL.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
const vm = require("node:vm");
function moduleAt(name, env={}) {
  const js=ts.transpile(fs.readFileSync("src/"+name+".ts","utf8"), {
    target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS
  });
  const ctx={exports:{},...env};
  vm.runInNewContext(js,ctx);
  return ctx.exports;
}
function coast(rate, interrupt=false) {
  let now=0, frame, calls=0, distance=0, done=0;
  const {createTouchGlide}=moduleAt("lib/touchGlide", {
    requestAnimationFrame:cb=>{frame=cb;return 1;}, cancelAnimationFrame:()=>{frame=null;},
    performance:{now:()=>now}, matchMedia:()=>({matches:false}), document:{hidden:false}
  });
  const glide=createTouchGlide();
  glide.begin(0,0);
  for (now=10;now<=100;now+=10) glide.sample(now,0);
  assert.ok(glide.release(dx=>{distance+=dx;return true;},()=>done++));
  while (frame && calls++ < rate*2) {
    const step=frame;
    frame=null;
    step(now+=1000/rate);
    if (interrupt && calls===2) glide.begin(10,10);
  }
  assert.equal(done,1);assert.equal(frame,null);
  if(interrupt) assert.equal(calls,2);
  return distance;
}
const runs=[60,90,120,144].map(hz=>coast(hz));
assert.ok(Math.max(...runs)-Math.min(...runs)<1 && runs[0]>150);
assert.ok(coast(60,true)<runs[0]);
const coords=moduleAt("features/timeline/coords");
const {viewportCards}=moduleAt("features/timeline/viewportCards",{require:()=>coords});
const date="2025-03-04", origin=coords.dateToAxisX(date);
const e={date,x:origin+3,y:coords.AXIS.y-4,width:100,height:70};
const projected=coords.projectFixedCard(e,15,50);
assert.ok(Math.abs((projected.x-origin)*50-45)<1e-6);
assert.ok(Math.abs((projected.y-coords.AXIS.y)*50+60)<1e-6);
const items=Array.from({length:1000},(_,i)=>({...e,id:String(i),x:origin+i*150}));
const win=viewportCards(items,{zoom:1,panX:-origin,panY:0},400,1,new Set(["80"]),"75","90");
assert.ok(win.cards.length<12 && ["0","1","2","80","75","90"].every(id=>win.cards.some(c=>c.id===id)));
assert.equal(win.links.length,1000,"date endpoint remains in view");
assert.equal(win.links.at(-1).id,"75");
assert.equal(viewportCards(items,{zoom:1,panX:1000,panY:0},400,1,new Set(),null,null).links.length,0);
console.log("Glide distances (60/90/120/144 Hz)",runs,"viewport and projection passed");
function read(path) {
  const parsed=fs.readFileSync(path,"utf8").replace(/^\uFEFF/,"").trim().split(/\r?\n/).filter(l=>l.startsWith("{")).map(l=>JSON.parse(l));
  const [meta,...rows]=parsed;
  assert.ok(meta?.rounds>=1 && meta.events>=300 && meta.browser.startsWith("Chrome/"));
  assert.equal(rows.length,meta.rounds*12,"incomplete probe log");
  return {meta,rows};
}
const inputs=process.argv.slice(2);
const baseline=inputs[0]==="--baseline" ? read(inputs.splice(0,2)[1]) : null;
if(baseline) assert.ok(inputs.length,"candidate log required");
for(const path of inputs) {
  const {meta,rows}=read(path);
  const cases=new Set();
  for(const row of rows){
    assert.ok(Number.isFinite(row.p95) && row.p95>0 && row.over50>=0);
    const key=[row.width,row.height,row.round,row.kind,row.fixed].join("/");
    assert.ok(!cases.has(key),key);
    cases.add(key);
    assert.ok(row.camera>0 && row.inputs>=36 && row.frames>=4,key);
    assert.ok(row.arrays<=(row.kind==="pinch" && row.fixed ? 1 : 0),"event churn "+key);
    assert.ok(row.notify<=row.camera+1,"duplicate store updates "+key);
    assert.ok(row.App===0 && row.AppShell<=1,"root render "+key);
  }
  for(let n=1;n<=meta.rounds;n++) for(const size of ["390/844","844/390","820/1180","1180/820"])
    for(const type of ["pinch/true","pinch/false","pan/true"]) assert.ok(cases.has(size+"/"+n+"/"+type),size+" "+n+" "+type);
  console.log(path,rows.length,"gestures within structural budgets");
  if (baseline) {
    // Only compare like-for-like probes on the same host. Allow jitter on cheap frames.
    assert.deepEqual(meta,baseline.meta,"different build conditions");
    for (const gesture of ["pinch","pan"]) {
      const metrics=data=>{
        const subset=data.filter(r=>r.kind===gesture);
        const sum=k=>subset.reduce((total,r)=>total+r[k],0);
        return {p95:sum("p95")/subset.length, longRate:sum("over50")/sum("frames")};
      };
      const a=metrics(baseline.rows), b=metrics(rows);
      assert.deepEqual(rows.filter(r=>r.kind===gesture).map(r=>[r.width,r.height,r.dpr,r.fixed,!!r.samples]).sort(),
        baseline.rows.filter(r=>r.kind===gesture).map(r=>[r.width,r.height,r.dpr,r.fixed,!!r.samples]).sort());
      console.log(gesture,"mean of gesture P95 and fraction over 50ms",a,b);
      assert.ok(b.p95<=Math.max(a.p95*1.2,a.p95+3),gesture+" P95 regression");
      assert.ok(b.longRate<=a.longRate+.05,gesture+" long-frame regression");
    }
  }
}
