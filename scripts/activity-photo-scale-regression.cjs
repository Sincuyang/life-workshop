// Exercise the actual stack JSX and callbacks without a browser, database or media files.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const jsx = require("react/jsx-runtime");
const { renderToStaticMarkup } = require("react-dom/server");
let controls, opened, expanded = 0, list;
const capture = make => (tag, props, key) => {
  if (tag === "button" || tag === "select") controls.push(props);
  return make(tag, props, key);
};
const modules = {
  react: React,
  "react/jsx-runtime": {...jsx, jsx:capture(jsx.jsx), jsxs:capture(jsx.jsxs)},
  "../../components/ui/dialog": {DialogContent:"section", DialogTitle:"h2", DialogDescription:"p"},
  "../../store": {useAppStore:{getState:()=>({openEditEvent:id=>{opened=id;}})}},
  "./activityGroups": {STACK_WIDTH:128},
};
const file = "src/features/timeline/ActivityBubbles.tsx";
const code = ts.transpileModule(fs.readFileSync(file,"utf8")+"\nexport { StackBubble, StackList };", {
  fileName:file, compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}
}).outputText;
const components = {};
new Function("exports","require",code)(components, name=>modules[name] ?? {});
const render = (name, props) => {
  controls = [];
  return renderToStaticMarkup(React.createElement(components[name], props));
};
const find = label => controls.find(c=>c.children===label);
const events = Object.freeze(Array.from({length:4003}, (_,i)=>Object.freeze({
  id:"record-"+i, title:"照片 "+i, date:"2026-12-29", image:"sample-"+i+".jpg",
})));
const change = value=>{list=value;};
const imageOf = event=>event.image;
const bubble = {
  left:100, y:245, row:{items:events,up:true,clearance:38,room:160},
  selected:"record-4002", imageOf, open:change
};
const cover = render("StackBubble",bubble);
assert.match(cover,/data-stack-count="4003"/);
assert.match(cover,/src="sample-4002.jpg"/);
assert.match(cover,/4003 条记录，照片 4002/);
const open = controls[0].onClick;
const page = (get=imageOf)=>render("StackList",{list,imageOf:get,change,expand:()=>expanded++});
const members = ()=>controls.filter(c=>c["data-activity-member"]);
const jump = value=>controls.find(c=>c["data-activity-page"]).onChange({target:{value:String(value)}});

open();
const visited = [];
for (let i=0; i<101; i++) {
  const reads = [];
  const html = page(event=>{reads.push(event.id);return imageOf(event);});
  const ids = members().map(c=>c["data-activity-member"]);
  assert.ok(ids.length>0 && ids.length<=40);
  assert.deepEqual(reads,ids,"only resolve the current page");
  assert.equal((html.match(/loading="lazy" decoding="async"/g) ?? []).length,ids.length);
  assert.match(html,/时间线记录 · 4003 条/);
  assert.equal(find("上一页").disabled,i===0);
  assert.equal(find("下一页").disabled,i===100);
  visited.push(...ids);
  if (i<100) find("下一页").onClick();
}
assert.deepEqual(visited,events.map(e=>e.id));
find("上一页").onClick();
page();
assert.equal(members()[0]["data-activity-member"],"record-3960");
jump(100);
page();
members()[2].onClick();
assert.equal(opened,"record-4002");
assert.equal(list,undefined);
open();
assert.doesNotMatch(page(()=>""),/<img/);
assert.equal(members()[0]["data-activity-member"],"record-0");
find("展开时间轴上的全部图形").onClick();
assert.equal(expanded,1);
assert.equal(list,undefined);

const icons = ["📍","📍","🎨","🌄","⭐"].map((glyph,i)=>({
  ...events[i], eventType:"activity", specialConfig:{glyph}
}));
const small = render("StackBubble",{...bubble,row:{...bubble.row,items:icons},imageOf:()=>""});
assert.match(small,/📍 🎨 🌄/);
assert.doesNotMatch(small,/⭐|<img/);
controls[0].onClick();
assert.match(page(()=>""),/日常活动 · 5 条/);
assert.equal(members().length,5);
assert.equal(find("下一页"),undefined);
console.log("PASS 4003 same-day photos, 101 bounded pages, cover, ordering, direct jump, original ID, hidden images, expand and glyphs");
