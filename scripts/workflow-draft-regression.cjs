const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function read(name) {
  const code = ts.transpile(fs.readFileSync("src/" + name + ".ts", "utf8"),
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const output = {};
  new Function("exports", code)(output);
  return output;
}

const {defaultContentEngine}=read("contentDefaults");
const {publishedWorkflows, workflowSteps, workflowOptions, forGroup, toggleOption,
  workflowDraft, blankStep, recipeSteps, workflowLayouts}=read("lib/workflowDraft");
const seed=defaultContentEngine("2025-07-01T00:00:00.000Z");
const before=JSON.stringify(seed);
const {templates, templateVersions, templateNodes, libraryItems}=seed;
const photo=templates.find(t=>t.id==="tpl_photo");
const published=publishedWorkflows(templates,templateVersions);
assert(published.some(t=>t.id===photo.id));
assert.deepEqual(publishedWorkflows([{...photo,status:"archived"}],templateVersions),[]);
assert.deepEqual(publishedWorkflows([photo],[{id:photo.publishedVersionId,templateId:"other",state:"published"}]),[]);
assert.deepEqual(publishedWorkflows([photo],templateVersions.map(v=>({...v,state:"draft"}))),[]);

const steps=workflowSteps(photo.publishedVersionId,[...templateNodes].reverse());
assert.deepEqual(steps.map(s=>s.title),["服化道","拍摄方案","拍摄地点","成片"]);
const style=steps[0], inner=style.fields.findIndex(f=>f.nodeId==="tn_photo_tops");
assert.equal(style.fields[inner].depth,2);
assert.equal(style.fields[inner].group,"lib_photo_tops");
const added=[
  {id:"g",kind:"group",name:"上衣细分",parentId:"lib_photo_tops",sortOrder:0},
  {id:"shirt",kind:"option",name:"衬衫原名",parentId:"g",sortOrder:1},
  {id:"gone",kind:"option",name:"已归档",parentId:"g",archived:true},
  {id:"bad",kind:"option",name:"丢失父组",parentId:"missing"},
  {id:"cycle",kind:"group",name:"环形",parentId:"cycle"},
  {id:"loop",kind:"option",name:"不应显示",parentId:"cycle"}
];
const options=workflowOptions([...libraryItems,...added]);
assert(!options.some(o=>["gone","bad","loop"].includes(o.item.id)));
assert.equal(forGroup(options,"g").length,1);
assert.deepEqual(forGroup(options,"lib_photo_tops").find(o=>o.item.id==="shirt").parents.map(p=>p.id),
  ["lib_photo_tops","g"]);
assert(!forGroup(options,"lib_photo_bottoms").some(o=>o.item.id==="shirt"));
style.fields[inner]=toggleOption(style.fields[inner],"shirt");
style.fields[inner]=toggleOption(style.fields[inner],"lib_polo");
const single=toggleOption({...style.fields[inner],multiple:false},"lib_knit");
assert.deepEqual(single.ids,["lib_knit"]);
assert.deepEqual(toggleOption(single,"lib_knit").ids,[]);
style.fields[inner].value="袖口卷两次";
steps[1].fields.find(f=>f.nodeId==="tn_photo_mood").value="阴天柔光";
steps[1].date="2024-03-01";
const extra={...blankStep(),title:"调色",note:"分两版导出",glyph:"🎨"};
const generate=(sheet,opts=options,date="2024-02-29")=>
  workflowDraft(" 春日人像 ",date,photo.id,photo.publishedVersionId,sheet,opts);
const result=generate([steps[1],style,extra]);
assert.equal(result.title,"春日人像");
assert.equal(result.templateId,photo.id);
assert.equal(result.versionId,photo.publishedVersionId);
assert.deepEqual(result.steps.map(s=>s.title),["拍摄方案","服化道","调色"]);
assert.deepEqual(result.steps.map(s=>s.date),["2024-03-01","2024-02-29","2024-02-29"]);
assert.equal(result.steps[2].glyph,"🎨");
assert.match(result.steps[0].note,/阴天柔光/);
assert.match(result.steps[1].note,/袖口卷两次/);
assert.deepEqual(result.steps[1].itemIds,["shirt","lib_polo"]);
assert.doesNotMatch(result.steps[1].note,/衬衫原名|Polo/);
const renamed=workflowOptions([...libraryItems,...added].map(i=>i.id==="shirt"?{...i,name:"新名称"}:i));
assert.deepEqual(generate([style],renamed),generate([style]));
const unavailable=workflowOptions([...libraryItems,...added].map(i=>i.id==="g"?{...i,archived:true}:i));
assert.throws(()=>generate([style],unavailable),/失效/);
assert.throws(()=>generate([style],options,"2023-02-29"),/日期/);
assert.throws(()=>generate([]),/至少/);
assert.throws(()=>generate([{...extra,title:"  "}]),/名称/);
assert.throws(()=>generate([{...extra,date:"2101-01-01"}]),/日期/);

const custom=workflowSteps("custom",[{
  id:"a",templateVersionId:"custom",parentId:null,order:0,title:"训练",kind:"number",
  config:{required:true},values:{rating:4,ok:false},
  fields:[{id:"rating",type:"rating",label:"难度"},{id:"ok",type:"boolean",label:"完成"}]
}]);
assert.throws(()=>generate(custom),/训练/);
custom[0].fields[0].value="0";
assert.equal(generate(custom).steps[0].note,"训练 · 0\n难度 · 4 星\n完成 · 否");
custom[0].fields[0].value="NaN";
assert.throws(()=>generate(custom),/数字/);
assert.equal(JSON.stringify(seed),before,"templates and original library records must be unchanged");

const recipe={id:"recipe:tree",name:"目标成长树",layout:"目标成长树",steps:[
  {title:"学摄影",glyph:"📷",note:"记录初衷",itemIds:["lib_polo","lib_polo","gone"]},
  {title:"选设备",glyph:"🔍",note:"准备镜头"},
  {title:"户外拍摄",glyph:"🍃",note:"约上朋友",date:"2024-03-08"}
]};
const original=JSON.stringify(recipe);
const layouts=workflowLayouts([recipe,{...recipe,layout:"我的布局"}]);
assert.deepEqual(layouts,["自由画布","成长路线","目标成长树","人生树","旅程轴","故事册","星系图","时间轴","我的布局"]);
const tree=recipeSteps(recipe);
assert.deepEqual(tree[0].itemIds,["lib_polo","gone"]);
assert.notStrictEqual(tree[0].itemIds,recipe.steps[0].itemIds);
assert.throws(()=>workflowDraft("企划","2024-02-28",recipe.id,"",tree,options),/共享素材已失效/);
tree[0].itemIds.splice(1,1);
const revised=[tree[2],blankStep(),tree[0]];
revised[0].title="春日外拍";
revised[0].glyph="🌸";
revised[0].itemIds=["shirt","lib_polo"];
const createTree=(opts,layout)=>workflowDraft("新企划","2024-02-28",recipe.id,"",revised,opts,layout);
const made=createTree(options,"成长路线");
assert.equal(made.templateId,recipe.id);
assert.equal(made.versionId,"");
assert.equal(made.layout,"成长路线");
assert.deepEqual(made.steps.map(s=>s.originIndex),[2,undefined,0]);
assert(!Object.hasOwn(made.steps[1],"originIndex"));
assert(!Object.hasOwn(createTree(options),"layout"));
assert.equal(made.steps[0].glyph,"🌸");
assert.equal(made.steps[0].title,"春日外拍");
assert.equal(made.steps[0].date,"2024-03-08");
assert.equal(made.steps[0].note,"约上朋友");
assert.equal(made.steps[1].date,"2024-02-28");
assert.deepEqual(made.steps[0].itemIds,["shirt","lib_polo"]);
assert.deepEqual(made.steps[2].itemIds,["lib_polo"]);
assert.deepEqual(createTree(renamed,"成长路线"),made);
assert.throws(()=>createTree(unavailable),/共享素材已失效/);
assert.equal(JSON.stringify(recipe),original,"creative workflows are immutable source data");
console.log("PASS creative workflows · layout choices, immutable origins and linked material IDs");
console.log("PASS workflow drafts · published versions, nested options, defaults, overrides, step order, dates and invalid references");
