// Pure calendar and geometry, plus storage and compare-and-set boundaries.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(file, imports={}) {
  const text=fs.readFileSync("src/features/arrangement/"+file+".ts","utf8");
  const js=ts.transpile(text,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const result={};
  new Function("exports","require",js)(result,id=>imports[id]);
  return result;
}
const a=load("arrangement",{"../timeline/coords":load("../timeline/coords")});
const {day,iso,rangeOf,resolveRows,overlaps,projection,home,frame,DAY}=a;
const linked={id:"one",date:"2024-02-28",updatedAt:"v1",workspaceId:"w",collectionId:"c",title:"test title",x:20};
const events=[linked,{...linked,id:"holiday",eventType:"holiday",date:"2024-02-29",specialConfig:{endDate:"2024-03-02"}}];
let updates=[],current={...linked},inTransaction=false;
const db={
  transaction:async(_mode,_table,body)=>{inTransaction=true;try{return await body()}finally{inTransaction=false}},
  events:{get:async()=>{assert.ok(inTransaction);return current},update:async(id,patch)=>{assert.ok(inTransaction);updates.push(patch);return 1}},
};
const store=new Map();
global.localStorage={getItem:key=>store.get(key)??null,setItem:(key,raw)=>store.set(key,raw)};
const decisions=load("../../lib/eventDecisions",{
  "../db":{db}, "../importantEvents":load("../../importantEvents"), "./eventPolicy":load("../../lib/eventPolicy"),
});
const notifications=[];
const model=load("projects",{
  "./arrangement":a,"../../db":{createId:id=>id,db},
  "../../lib/eventDecisions":{...decisions,notifyEventChange:ids=>{
    assert.equal(inTransaction,false,"notify only after commit");
    notifications.push(ids);
  }},
});
const p=model.project("项目",false,events);
const rows=resolveRows(p.members,events);
assert.equal(rows.length,2);
assert.equal(iso(day("2024-02-28")+1),"2024-02-29");
assert.equal(a.valid("2025-02-29"),false);
assert.equal(a.validEventDate("1999-12-31"),false);
assert.equal(a.validEventDate("2101-01-01"),false);
assert.equal(a.snapStep({...p,from:"2020-01-01",to:"2020-01-01"}),15);
assert.equal(a.valid("2024-04-31"),false);
assert.equal(rangeOf("2024-03-01","周").from,"2024-02-26");
assert.equal(rangeOf("2024-03-31","月",-1).to,"2024-02-29");
assert.equal(rangeOf("2024-03-31","季",1).from,"2024-04-01");
assert.equal(rangeOf("2024-02-29","年",-1).to,"2023-12-31");
assert.equal(rangeOf("2024-02-28","自定义",1,"2024-02-29").from,"2024-03-01");
assert.equal(rows[1].end-rows[1].start,3*DAY);
assert.ok(overlaps(rows[1],rangeOf("2024-03-02","日")));
assert.ok(!overlaps(rows[1],rangeOf("2024-03-03","日")));
assert.equal(resolveRows(p.members,[events[1]]).length,1);
assert.equal(resolveRows(p.members,[{...linked,date:"2025-05-05"}])[0].date,"2025-05-05");
for(const [period,expected] of [["日",15],["周",60],["月",1440]])assert.equal(a.snapTime(.75*expected,{...p,...rangeOf("2024-03-01",period)}),expected);
for(const vertical of [true,false])for(const mode of Object.keys(a.layouts))for(const side of [-1,0,1]){
  const project={...p,vertical,mode,side};
  const view=projection(project,850,home);
  assert.equal(view.k<0,vertical && mode==="long");
  const focus=view.time(430),zoom=view.scale(4,430);
  assert.ok(Math.abs(projection(project,850,zoom).at(focus)-430)<1e-5);
  assert.ok(Math.abs(projection(project,850,view.scale(4,430,478)).at(focus)-478)<1e-5);
  for (const width of [320,820,1440]){
    const {lo,hi,rail,boxes}=frame(project,rows,width,540);
    if(mode==="long")assert.ok(Math.abs(rail*2+lo+hi-(vertical?width:540))<.001);
    if(side)assert.ok(boxes.every(b=>Math.sign(b.offset)===side));
    assert.deepEqual(frame(project,rows,width,540).rail,rail);
  }
}
const denseRows=Array.from({length:120},(_,i)=>({...rows[0],member:{id:"d"+i,positions:{}}}));
const denseBoxes=frame(p,denseRows,380,460).boxes;
const dense=a.distribute(denseBoxes,false,()=>190,8,372);
assert.ok(dense.length<denseRows.length);
assert.equal(dense.flatMap(b=>b.group).length,denseRows.length);
assert.ok(dense.every(b=>b.anchor===190));
// Unequal dates and identical dates must both use card width plus the chosen gap.
const sourceBoxes=[0,1,2,3].map(i=>({...denseBoxes[i],w:100+i*30,h:90+i*12,
  row:{...denseBoxes[i].row,start:[0,1,1,5000][i]*DAY}}));
for(const vertical of [true,false]){
  const size=box=>vertical?box.h:box.w;
  const track=a.contentTrack(sourceBoxes,vertical,320,18,home);
  track.items.slice(1).forEach((item,i)=>{
    assert.equal(item.anchor-track.items[i].anchor,18+(size(item)+size(track.items[i]))/2);
  });
  const base=track.items[1].anchor;
  const zoomed=a.contentTrack(sourceBoxes,vertical,320,18,track.scale(2,base));
  assert.equal(zoomed.items[1].anchor,base);
  const end=a.contentTrack(sourceBoxes,vertical,320,18,track.move(-99999));
  assert.equal(end.pan,end.minPan);
  assert.ok(end.items[3].center+size(end.items[3])/2<=320-(vertical?70:16));
  const closeUp=a.contentTrack(sourceBoxes,vertical,320,18,{pan:0,zoom:8});
  assert.equal(closeUp.items[0].anchor-size(closeUp.items[0])/2,16);
  const far=a.contentTrack(sourceBoxes,vertical,320,18,closeUp.move(-99999));
  assert.equal(far.items[3].anchor+size(far.items[3])/2,320-(vertical?70:16));
  const big=[...sourceBoxes];big[1]={...big[1],w:big[1].w+45,h:big[1].h+45};
  assert.equal(a.contentTrack(big,vertical,320,18,home).items[2].center,track.items[2].center+45);
}
assert.ok(!Object.hasOwn(a.layouts,"grid"));
const icons=[{...rows[0],title:"跑步",event:{eventType:"activity",specialConfig:{glyph:"🏃"},stickers:[{glyph:"🍎"},{glyph:"🍎"}]}},
  {...rows[1],title:"表演",event:{eventType:"activity",specialConfig:{glyph:"🎭"}}}];
assert.deepEqual(a.cardSymbols(icons),["🏃","🎭","🍎"]);
assert.deepEqual(a.cardSymbols([{title:"👨‍👩‍👧‍👦 家庭 🏠"}]),["👨‍👩‍👧‍👦","🏠"]);
const key=model.storageKey("w","c");
assert.notEqual(key,model.storageKey("w","d"));
const initial=model.loadBook(key,p);
assert.equal(store.size,0);
const saved=model.saveBook(key,initial,initial.value);
assert.ok(!saved.raw.includes("test title"));
assert.throws(()=>model.saveBook(key,initial,initial.value));
assert.deepEqual(model.loadBook(key,p).value,saved.value);
const old=JSON.parse(saved.raw);
old.projects[0].mode="grid";
old.projects[0].members[0].positions.gridH1={width:127};
store.set(key,JSON.stringify(old));
const legacy=model.loadBook(key,p);
assert.equal(legacy.error,undefined);
assert.equal(legacy.value.projects[0].mode,"free");
assert.equal(legacy.value.projects[0].members[0].positions.freeH1.width,127);
assert.equal(store.get(key),JSON.stringify(old),"reading a grid project must not mutate storage");
store.set(key,"bad json");
const broken=model.loadBook(key,p);
assert.throws(()=>model.saveBook(key,broken,broken.value));
assert.equal(store.get(key),"bad json");
store.set(key,saved.raw);
(async()=>{
  const move=()=>model.changeLinkedDate(linked,"2024-03-06","c",key,saved.raw);
  for (const bad of [{...linked,updatedAt:"v2"},{...linked,date:"2021-01-01"},{...linked,workspaceId:"elsewhere"},{...linked,collectionId:"other"},{...linked,eventType:"holiday"},undefined]){
    current=bad;
    assert.equal(await move(),false);
  }
  assert.equal(updates.length,0);
  assert.deepEqual(notifications,[]);
  current=linked;
  assert.equal(await move(),true);
  assert.deepEqual(notifications,[[linked.id]]);
  assert.equal(updates.length,1);
  assert.equal(updates[0].date,"2024-03-06");
  assert.deepEqual(Object.keys(updates[0]).sort(),["date","updatedAt"]);
  console.log("PASS arrangement calendar, projection, anchor zoom, layouts, scoped metadata, stale and deleted references");
})().catch(error=>{console.error(error);process.exitCode=1});
