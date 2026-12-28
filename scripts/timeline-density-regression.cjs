const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");


function load(file, imports = {}, extra = "") {
  const code = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8") + extra,
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, name => imports[name]);
  return result;
}

const axis=load("features/timeline/coords");
const state={fixedCardZoom:false,camera:{panY:0}};
const {activityGroups,stackLayout}=load("features/timeline/activityGroups",{"./coords":axis,"../../store":{useAppStore:{getState:()=>state}}});
function fixture(zoom,step=1,n=16) {
  return Array.from({length:n},(_,i)=>{
    const date='2027-01-'+String(1+i*step).padStart(2,'0');
    return Object.freeze({id:String(i),date,eventType:"normal",width:320,height:200,
      x:axis.dateToAxisX(date)-1.4,y:axis.AXIS.y+(i%3===0?3:-5)});
  });
}
const events=fixture(55);
const dense=activityGroups(events,55,true);
assert.ok(dense.groups.length>0 && dense.groups.length<=3,"dense dates should form compact groups");
assert.deepEqual(activityGroups(events,55,false).singles,events);
for (const zoom of [0.12,1,55,120,610,2200,30000]) {
  const rows=fixture(zoom);
  const {singles,groups}=activityGroups(rows,zoom,true);
  const all=singles.concat(groups.flatMap(g=>g.items));
  assert.deepEqual(all.map(e=>e.id).sort(),rows.map(e=>e.id).sort());
  if (zoom>=2200) assert.equal(groups.length+singles.length,16);
  for(const group of groups) {
    assert.ok(group.items.every(e=>Math.abs(axis.dateToAxisX(e.date)*zoom-group.x)<130));
  }
}

// Real screen extents, including one-sided placement with the axis near the edge.
let scenarios=0;
for (const fixed of [false,true]) for (const height of [188,320,400,640,840]) {
  for (const y of [80,height/2,height-80]) for (const zoom of [.12,1,55,95,610,1700,2200,30000]) {
    state.fixedCardZoom=fixed;
    state.camera.panY=y-axis.AXIS.y*zoom;
    global.document={querySelector:()=>({clientHeight:height})};
    const rows=fixture(zoom), {groups,singles}=activityGroups(rows,zoom,true);
    const layout=stackLayout(groups,zoom,y,height);
    const last=new Map();
    for (const g of layout) {
      assert.ok(g.room>=36);
      if(last.has(g.up)) assert.ok(g.x-last.get(g.up)>=139.999);
      last.set(g.up,g.x);
      const h=Math.min(138,g.room);
      const top=g.up?y-g.clearance-h:y+g.clearance;
      assert.ok(top>=0 && top+h<=height);
      if(g.items.length===1) assert.equal(g.x,axis.dateToAxisX(g.items[0].date)*zoom);
    }
    assert.deepEqual([...singles,...layout.flatMap(g=>g.items)].map(e=>e.id).sort(),rows.map(e=>e.id).sort());
    scenarios++;
  }
}
state.fixedCardZoom=true;
state.camera.panY=308-axis.AXIS.y;
global.document={querySelector:()=>({clientHeight:400})};
const card={...events[0],x:axis.dateToAxisX(events[0].date)-57.6,y:axis.AXIS.y+100};
const bottom=activityGroups([card],1,true);
assert.equal(bottom.groups.length,1);
assert.equal(stackLayout(bottom.groups,1,308,400)[0].up,true);
const ordinary={...card,y:axis.AXIS.y-125};
const lost={...card,id:"distant",date:"2090-01-01",x:ordinary.x-300};
assert.deepEqual(activityGroups([lost,ordinary],1,true).singles,[ordinary]);
assert.equal(activityGroups([{...lost,date:"invalid"}],1,true).singles.length,1);
const sameDay=Array.from({length:1000},(_,i)=>({...card,id:String(i)}));
assert.equal(activityGroups(sameDay,1,true).groups[0].items.length,1000);
delete global.document;
console.log("Timeline density OK",scenarios,"camera/height cases, fixed bottom edge, detached outlier, 1000 same day");

// Render the real stack markup with synthetic store data. No browser profile,
// persistent database or user assets are involved.
const React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const {resolveEventMedia}=load("features/timeline/eventMedia");
const display={...state,selectedEventId:"text",assets:[],assetUrls:{}};
const modules={
  react:React, "react/jsx-runtime":require("react/jsx-runtime"),
  "./eventMedia":{resolveEventMedia},
  "./coords":axis, "./activityGroups":{STACK_WIDTH:128,stackLayout},
  "../../store":{useAppStore:select=>select(display)},
  "../../components/ui/dialog":{Dialog:()=>null,DialogContent:"div",DialogTitle:"h2",DialogDescription:"p"},
  "../../lib/presentationSchemes":{resolvePresentationForTimeline:()=>({display:{content:{showImages:true}}})}
};
const jsx=ts.transpile(fs.readFileSync("src/features/timeline/ActivityBubbles.tsx","utf8"),{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX
});
const component={};
new Function("exports","require",jsx)(component,name=>modules[name]);
const photo={...card,id:"image",title:"Photo title",contentType:"image",mockImage:"sample.jpg"};
const note={...card,id:"text",title:"Unrelated title",contentType:"text"};
const {groups}=activityGroups([photo,note],1,true);
const html=renderToStaticMarkup(React.createElement(component.ActivityBubbles,{
  groups,camera:{zoom:1,panX:200-groups[0].x,panY:300-axis.AXIS.y},width:400,expand:()=>{}
}));
assert.match(html,/data-stack-count="2"/);
assert.match(html,/Photo title/);
assert.match(html,/sample.jpg/);
assert.doesNotMatch(html,/Unrelated title/);
console.log("React stack markup OK: thumbnail, corresponding label, count");
