const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(file, dependencies = {}) {
  const mod = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync("src/lib/" + file + ".ts","utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module","exports","require",js)(mod, mod.exports, id => {
    assert(Object.hasOwn(dependencies,id), id);
    return dependencies[id];
  });
  return mod.exports;
}

const db = {};
const usage = load("memory/usage", {"../../db": {db}, "../assetUsage":load("assetUsage")});
function sources() {
  return {assets:[],events:[],refs:[],nodes:[],options:[],settings:[],schemes:[],themes:[],members:[],albums:[],albumAssets:[],tags:[],tagRelations:[]};
}
const assetId = "asset-1";
const get = rows=>usage.indexAssetUsage(rows).get(assetId) ?? [];
assert.equal(get(sources()).length,0);
const rows = sources();
rows.assets.push({id:assetId,eventId:"a"});
rows.events.push({id:"a",title:"甲",coverAssetId:assetId},{id:"b",title:"乙",coverAssetId:assetId});
rows.refs.push({id:"r1",eventId:"a",assetId},{id:"r2",eventId:"a",assetId,targetType:"event",targetId:"a"});
assert.equal(get(rows).length,2);
assert.ok(get(rows).find(r=>r.objectId==="a").attached);
assert.equal(get(rows).find(r=>r.objectId==="b").attached,false);
rows.nodes.push({id:"node",eventId:"a",title:"图集"});
rows.refs.push({id:"r3",eventId:"a",assetId,targetType:"contentNode",targetId:"node"});
for(const id of ["one","two"]) {
  rows.options.push({id,name:"同名选项",archived:id==="two"});
  rows.refs.push({id:"r-"+id,eventId:"",assetId,targetType:"libraryItem",targetId:id});
}
for (const target of ["one","two","node"]) assert.equal(get(rows).filter(r=>r.objectId===target).length,1);
assert.match(get(rows).find(r=>r.objectId==="two").label,/已停用/);
const board = id=>({id,name:"同名作品",cards:[
  {id:"c",title:"引用",source:{type:"asset",id:assetId},fileIds:[assetId,assetId]},
  {id:"b",title:"引用",source:{type:"asset",id:assetId}},
  {id:"ignored",source:{type:"event",id:assetId},photo:"data:image/png;base64,AA=="},
]});
rows.settings.push({key:"studio.v1.a",value:[board("first"),board("second")]});
assert.equal(get(rows).filter(r=>r.kind==="canvas").length,6);
const art={photo:assetId,node:{asset:assetId},overrides:{a:{asset:assetId},b:{asset:assetId}}};
rows.settings.push({key:"axis.art.v1.a",value:{list:[{id:"art",art}]}});
rows.schemes.push({id:"present",name:"展示",display:{background:{type:"image",imageAssetId:assetId},art}});
assert.equal(get(rows).filter(r=>r.kind==="art").length,8);
rows.themes.push({id:"t",name:"回收主题",deletedAt:"2025-01-01",cover:{targetType:"asset",targetId:assetId}});
rows.members.push({id:"m",themeId:"t",relationKey:"x",targetType:"asset",targetId:assetId});
assert.equal(get(rows).filter(r=>r.kind==="explore").length,2);
assert.equal(get({...rows,themes:[]}).filter(r=>r.kind==="invalid").length,1);
assert.equal(get({...rows,themes:[{...rows.themes[0],name:""}]}).filter(r=>r.kind==="explore").length,2);
assert.throws(()=>get({...rows,themes:[{id:"t",cover:rows.themes[0].cover}]}),/不可读/);
assert.throws(()=>get({...rows,members:[{id:"m",themeId:"t",targetType:"asset",targetId:assetId}]}),/不可读/);
assert.throws(()=>get({...rows,schemes:[{id:"s",display:"broken"}]}),/不可读/);
rows.members[0].removedAt="2025-02-01";
assert.equal(get(rows).filter(r=>r.kind==="explore").length,1);
rows.themes[0].purgedAt="2025-03-01";
assert.equal(get(rows).filter(r=>r.kind==="explore").length,0);
rows.refs.push({id:"r-corrupt",eventId:"a",targetType:"event",targetId:"b",assetId});
assert.equal(get(rows).filter(r=>r.kind==="invalid").length,1);
assert(!usage.directReference(rows.refs.at(-1)));
assert.throws(()=>get({...rows,settings:[{key:"studio.v1.bad",value:{}}]}),/不可读/);
assert.throws(()=>get({...rows,settings:[{key:"axis.art.v1.bad",value:null}]}),/不可读/);
global.localStorage={getItem:key=>key.endsWith("config.v1")?"configured":null};
assert.equal(usage.localRemovalAllowed(),false);
global.localStorage={getItem:key=>key.endsWith("baseline.v1")?"synced":null};
assert.equal(usage.localRemovalAllowed(),false);
global.localStorage={getItem:()=>{throw Error("blocked")}};
assert.equal(usage.localRemovalAllowed(),false);
console.log("PASS M1: cover, legacy, direct, node, options, same-name boards, art, Explore, invalid and unavailable sources");
