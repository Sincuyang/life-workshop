const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript");
function load(name,imports){
  const source=fs.readFileSync("src/lib/"+name+".ts","utf8");
  const js=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const result={};
  new Function("exports","require",js)(result,id=>imports[id]??require(id));
  return result;
}
const studio=load("studio",{}),tree=load("lifeTree",{"./studio":studio});
const model=load("sharedMaterials",{"./studio":studio,"./lifeTree":tree});
let sequence=0;
const fresh=()=>"new-id-"+(++sequence);
const catalog=model.builtInRecipes();
assert.equal(catalog.length,tree.trees.length+3);
assert.equal(new Set(catalog.map(r=>r.id)).size,catalog.length);
for(const source of catalog){
  const before=JSON.stringify(source);
  const recipe=model.asWorkflow(source);
  const draft={
    layout:recipe.layout,title:"定制"+recipe.name,date:"2026-01-02",
    steps:recipe.steps.map((s,originIndex)=>({...s,originIndex,date:"2026-01-02",itemIds:["outfit"]}))
  };
  const work=model.makeWork(draft,fresh,source.board);
  const old=source.board.cards;
  assert.equal(work.cards.length,old.length);
  assert.equal(work.mode,source.board.mode);
  const remap=new Map(old.map((c,i)=>[c.id,work.cards[i].id]));
  for(const [i,c] of work.cards.entries()){
    assert.ok(!remap.has(c.id));
    assert.equal(c.parent,remap.get(old[i].parent));
    assert.deepEqual([c.x,c.y],[old[i].x,old[i].y]);
    assert.equal(c.branch?.part,old[i].branch?.part);
  }
  for(const [i,wire] of (source.board.wires??[]).entries())
    assert.deepEqual(work.wires[i],{from:remap.get(wire.from),to:remap.get(wire.to)});
  assert.ok(model.usedInWork([work],"outfit"));
  const payload=JSON.stringify(studio.blueprint(work));
  assert.ok(!payload.includes("materialIds"));
  assert.equal(studio.readBoard(payload).mode,work.mode);
  draft.steps[0].title="第二版";
  draft.steps.reverse();
  const revised=model.makeWork(draft,fresh,source.board);
  assert.equal(revised.cards.at(-1).title,"第二版");
  assert.notEqual(work.cards[0].title,"第二版");
  assert.equal(JSON.stringify(source),before);
}

const draft={layout:"目标成长树",title:"摄影计划",date:"2026-01-02",steps:[
  {title:"服装",date:"2026-01-01",glyph:"👔",note:"我的值",itemIds:["outfit"]},
  {title:"地点",date:"2026-01-02",glyph:"📍",note:"",itemIds:["place"]}
]};
const goal=model.makeWork(draft,fresh);
assert.equal(goal.treeTemplate,"目标成长树");
assert.equal(goal.treeMode,"自动生长");
assert.equal(goal.cards.length,4);
assert.ok(goal.cards[2].fields.some(f=>f.name==="实际进度"));
assert.equal(goal.cards[2].parent,goal.cards[1].id);
const members=model.workflowMembers(draft,fresh);
const saved={projects:[{members}]};
assert.ok(model.usedInWork(saved,"outfit"));
assert.ok(!model.usedInWork(saved,"absent"));
const selection=members[0].note;
draft.steps[0].itemIds.length=0;
const label=(name,archived=false)=>model.materialLabels(selection.materialIds,model.materialIndex([{id:"outfit",kind:"option",name,archived}]));
assert.equal(label("蓝衬衫"),"蓝衬衫");assert.equal(label("白衬衫",true),"白衬衫（已停用）");
assert.equal(model.materialLabels(selection.materialIds,new Map()),"素材已失效");
assert.equal(selection.description,"我的值");
for(const [key,payload] of [["lifeWorkshop.creativeRecipes.v1.a:b",{board:goal}],["lifeWorkshop.arrangement.v1.[]",saved]]){
  global.localStorage={length:1,key:()=>key,getItem:()=>JSON.stringify(payload)};
  assert.equal(model.localWorkUses("outfit"),true);
  assert.equal(model.localWorkUses("absent"),false);
}
console.log("PASS material links, historical notes, "+catalog.length+" creative workflows, remapped trees, wires and safe blueprint round trips");
