// Render the real lane against synthetic events; no browser, persistence or media downloads.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

function load(file, deps={}) {
  const code = ts.transpileModule(fs.readFileSync("src/features/timeline/"+file,"utf8"), {
    fileName:file, compilerOptions:{jsx:ts.JsxEmit.ReactJSX, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS},
  }).outputText;
  const out={};
  new Function("exports","require",code)(out,name=>deps[name]??require(name));
  return out;
}
const coords=load("coords.ts");
const projection=load("memoryProjection.ts",{"./coords":coords});
const {MemoryLane,memoryGlyphs}=load("MemoryLane.tsx",{
  "./memoryProjection":projection,
  "./adaptiveScale":load("adaptiveScale.ts",{"./coords":coords}),
  "../../presentations":{presentationGradients:{forest:["#123456"]}},
  "../../lib/axisArt":{},
});

const raw=[
  {id:"a",title:"出发",eventType:"activity",specialConfig:{glyph:"✈️"},stickers:[{glyph:"🌲"},{glyph:"✈️"},{glyph:"🎵"}]},
  {id:"b",title:"山顶",eventType:"place",specialConfig:{glyph:"🏔️"}},
  {id:"c",title:"拍摄",stickers:[{glyph:"📷"}]},
];
const snapshot=JSON.stringify(raw);
assert.deepEqual(memoryGlyphs(raw[0]),["✈️","🌲","🎵"]);
assert.deepEqual(memoryGlyphs({title:"活动",eventType:"activity"}),["⭐"]);
assert.deepEqual(memoryGlyphs({title:"普通记录"}),[]);
assert.deepEqual(memoryGlyphs({title:"👩🏽‍💻 新项目 🇨🇳"}),["👩🏽‍💻","🇨🇳"]);
const date="2026-01-03", u=projection.datePosition(date);
const rows=raw.map(e=>({id:e.id,title:e.title,text:"记录",date,u,glyphs:memoryGlyphs(e)}));
const before=JSON.stringify(rows);
function render(mode,items,showImages=true,width=1200,rule="strict") {
  const config={mode,rule,size:100,gap:36,rim:6,rowGap:38,rows:{},rope:{
    bend:4,weight:2,opacity:100,clip:"none",clipSize:100},tilt:0};
  const m=projection.memoryMetrics(width,600,config);
  const scheme={theme:"forest",accentColor:"#116c5d",display:{axis:{thickness:2},image:{radius:6},
    content:{showImages,showDate:true,showDescription:true},card:{radius:8}}};
  return renderToStaticMarkup(React.createElement(MemoryLane,{scheme,config,m,top:0,active:true,
    row:{items,key:"row",label:"日常"},lens:{center:rule==="strict"?u:0,zoom:m.initial}}));
}
for(const mode of ["bottom","single","wall"]) {
  const pure={...rows[0],glyphOnly:true,glyphs:["✈️"]};
  for(const items of [[pure],[pure,rows[1],rows[2]]]){
    const icons=render(mode,items);
    assert.match(icons,/aria-label="出发/);
    assert.match(icons,/title="2026-01-03 · 出发"/);
    assert.doesNotMatch(icons,/<strong>|>记录<|>出发</);
    assert.ok(icons.includes(items.length===1?'data-glyphs="✈️"':'data-glyphs="✈️🏔️📷"'));
    if(items.length>1)assert.match(icons,/3 条/);
    const fallback=render(mode,items,false);
    assert.match(fallback,/<strong>出发<\/strong>/);
    assert.doesNotMatch(fallback,/data-glyphs/);
  }
  const one=render(mode,[rows[1]]);
  assert.match(one,/data-glyphs="🏔️"/);
  assert.match(one,/2026 . 01 . 03/);
  const multi=render(mode,rows);
  assert.match(multi,/data-glyphs="✈️🏔️📷"/);
  assert.match(multi,/<sup>\+2<\/sup>/);
  assert.match(multi,/3 条/);
  const dense=render(mode,rows,true,320);
  assert.match(dense,/data-glyphs="✈️🏔️"/);
  assert.match(dense,/<sup>\+3<\/sup>/);
  const withPhoto=[{...rows[0],imageUrl:"sample.jpg"}];
  const photo=render(mode,withPhoto,true,1200,"even");
  assert.match(photo,/src="sample.jpg"/);
  assert.match(photo,/data-glyphs="✈️🌲🎵"/);
  const hidden=render(mode,withPhoto,false);
  assert.doesNotMatch(hidden,/data-glyphs|sample.jpg|✈️/);
  assert.match(hidden,/出发/);
}
assert.equal(JSON.stringify(rows),before);
assert.equal(JSON.stringify(raw),snapshot);
console.log("PASS memory glyphs: source, stacks, compact, media, date, hidden, non-mutation across three layouts");
