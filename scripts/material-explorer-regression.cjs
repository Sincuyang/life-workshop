const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");

function load(file,imports={}) {
  const js=ts.transpile(fs.readFileSync("src/"+file+".ts","utf8"),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const out={};
  new Function("exports","require",js)(out,id=>{assert.ok(imports[id],id);return imports[id]});
  return out;
}
const {indexMaterials,filterMaterials,canUse,workflowPath,singleOptionRecipe,optionBoard}=load("lib/materialExplorer",{
  "./workflowDraft":load("lib/workflowDraft")
});
const {defaultContentEngine}=load("contentDefaults");
const seed=defaultContentEngine("2026-01-01T12:00:00.000Z");
function option(id,parentId,name,kind="option") {
  return {id,parentId,name,kind,sortOrder:0,fields:[],values:{},description:"",archived:false};
}
const items=[
  option("root",null,"摄影","group"),option("sub","root","棚拍","group"),
  {...option("one","sub","白色衬衣"),fields:[{id:"color",label:"面料"}],values:{color:"棉质"}},
  {...option("hide",null,"隐藏","group"),archived:true},option("bad","hide","失效"),
  option("lost","missing","无效"),option("loop","loop","循环","group"),option("bad2","loop","失效"),
  {...option("old",null,"停用"),archived:true}
];
const template=seed.templates.find(t=>t.id==="tpl_photo");
const board=optionBoard(items[2],{name:"藤蔓生长"});
const recipe={id:"recipe:user:one",board};
const data={items,templates:[template,{...template,id:"draft"},{...template,id:"hidden",status:"archived"}],
  versions:seed.templateVersions,nodes:seed.templateNodes,categories:[{id:"one",name:"摄影"}],
  local:[recipe],builtins:[{...recipe,id:"recipe:empty",board:{...board,cards:[]}}]};
data.nodes=data.nodes.map(n=>n.templateVersionId===template.publishedVersionId&&n.kind==="choice"?
  {...n,config:{...n.config,libraryGroupId:"sub"}}:n);
const before=JSON.stringify(data);
const {rows,paths}=indexMaterials(data);
assert.equal(paths.get("sub"),"摄影 / 棚拍");
assert.deepEqual(rows.filter(r=>r.kind==="option").map(r=>r.id),["one"]);
assert.deepEqual(rows.filter(r=>r.kind==="template").map(r=>r.id),[template.id]);
assert.equal(filterMaterials(rows,"","template","arrangement","root")[0]?.id,template.id,"template bound to descendant group");
assert.equal(filterMaterials(rows,"","recipe","studio","sub")[0]?.id,recipe.id,"recipe references matching material");
assert.equal(filterMaterials(rows,"棉质  摄影","all","studio","root")[0]?.name,"白色衬衣");
assert.equal(filterMaterials(rows,"棚拍","option","timeline","sub").length,1);
assert.equal(filterMaterials(rows,"成片","template","arrangement")[0]?.version,template.publishedVersionId);
assert.equal(filterMaterials(rows,"白色衬衣","recipe","studio")[0]?.id,recipe.id);
assert.equal(filterMaterials(rows,"","recipe","timeline").length,0);
assert.equal(filterMaterials(rows,"","category","arrangement").length,0);
assert.equal(filterMaterials(rows,"","category","timeline")[0]?.name,"摄影");
assert.equal(filterMaterials(rows,"","recipe","studio").length,1);
assert.equal(filterMaterials(rows,"摄影","all","")[0]?.kind,"category","exact name outranks group");
assert.equal(new Set(filterMaterials(rows,"","all","").slice(0,4).map(row=>row.kind)).size,4);
assert.equal(filterMaterials(rows,"不存在","all","").length,0);
assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
assert.equal(canUse(rows.find(r=>r.id==="recipe:empty"),"studio"),false);
assert.equal(workflowPath("recipe:foo&bar","arrangement"),"/studio?arrange=1&workflow=recipe%3Afoo%26bar");
assert.equal(workflowPath("abc","studio"),"/studio?workflow=abc");
assert.equal(singleOptionRecipe([recipe],"one"),recipe);
assert.equal(singleOptionRecipe([recipe],"two"),undefined);
assert.equal(singleOptionRecipe([{...recipe,board:{...board,cards:[...board.cards,...board.cards]}}],"one"),undefined);
assert.deepEqual(board.cards[0].materialIds,["one"]);
assert.equal(JSON.stringify(data),before,"index or lookup mutated source records");
console.log("PASS material explorer · catalog, visibility, combined filters, preview, targets and reuse");
