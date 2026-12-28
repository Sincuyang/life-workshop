const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function load(name,imports={}){
 const result={};
 new Function("exports","require",ts.transpile(fs.readFileSync("src/"+name+".ts","utf8"),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(result,key=>imports[key]);
 return result;
}
const empty=()=>({contentLibraryItems:[],eventCategories:[],eventTemplates:[],templateVersions:[],templateNodes:[]});
const store=new Map();
let failAfter=Infinity;
global.localStorage={get length(){return store.size},key:i=>[...store.keys()][i],getItem:key=>store.get(key)??null,setItem(k,v){if(--failAfter===0)throw Error("quota");store.set(k,v)},removeItem:key=>store.delete(key)};
let rows=empty(),seq=0,abort=false;
const db={transaction:async(_,tables,run)=>{
 const before=structuredClone(rows);
 try{const result=await run();if(abort)throw Error("late abort");return result}catch(e){rows=before;throw e}
}};
for(const name of Object.keys(rows))db[name]={toArray:async()=>structuredClone(rows[name]),bulkAdd:async items=>{rows[name].push(...items)}};
const dbModule={db,createId:type=>"new-"+type+"-"+(++seq)};
const studio=load("lib/studio",{yaml:require("yaml")});
const recipes=load("lib/creativeRecipes",{"./studio":studio});
const material=load("lib/materialBundle",{"../db":dbModule});
const {planPack,exportPack,importPack}=load("lib/workspacePack",{"../db":dbModule,"./materialBundle":material,"./creativeRecipes":recipes,"./studio":studio});
const seed=load("contentDefaults").defaultContentEngine();
const source={...empty(),contentLibraryItems:seed.libraryItems,eventTemplates:seed.templates,templateNodes:seed.templateNodes,templateVersions:seed.templateVersions};
const options=source.contentLibraryItems.filter(x=>x.kind==="option");
assert(options.length>=2);
const board={mode:"自由画布",name:"拍摄安排",style:studio.skin(1),cards:options.slice(0,2).map(({id},i)=>({id:"leaf"+i,x:i*30,y:40,title:"准备",note:"",date:"",icon:"📷",size:1,materialIds:[id],source:{type:"event",id:"private-event"},fileIds:["private-file"],destination:"private-destination"}))};
const text=exportPack(source,source.eventTemplates.filter(t=>t.publishedVersionId).map(t=>t.id),[{board},{board:{...board,name:"第二份"}}]);
assert(!text.includes("private-event")&&!text.includes("private-destination")&&!text.includes("private-file"));
assert(!text.includes("materialIds")&&!text.includes(options[0].id));
assert.deepEqual(board.cards[0].materialIds,[options[0].id]);
const forged=JSON.parse(text);
for(const card of forged.recipes[0].board.cards)card.materialIds=["target-local"];
delete forged.recipes[0].links.leaf0;
const sanitized=planPack(JSON.stringify(forged),rows,[]);
assert.equal(sanitized.insert[0].cards[0].materialIds,undefined);
assert.deepEqual(sanitized.insert[0].cards[1].materialIds,[sanitized.add.contentLibraryItems.find(item=>item.name===options[1].name).id]);
assert.throws(()=>exportPack(source,[],[{board:{...board,cards:[{...board.cards[0],materialIds:["absent"]}]}}]),/失效素材/);
const initial=planPack(text,rows,[]);assert.equal(initial.insert.length,2);assert.equal(initial.summary.links,4);
assert.ok(initial.summary.workflows.length>0);
// Bundle validation limits apply only to the incoming file. Unrelated local data must stay local.
const large=empty();
large.contentLibraryItems=Array.from({length:5001},(_,i)=>({...options[0],id:"unrelated-"+i,
 name:"unrelated "+i,parentId:null,sortOrder:i,description:"L".repeat(500)}));
const separate=planPack(text,large,[]);
assert.deepEqual(separate.summary,initial.summary);
assert.equal(separate.insert[0].cards[0].materialIds[0],separate.add.contentLibraryItems.find(item=>item.name===options[0].name).id);
const orphan={...options[0],id:"unrelated-orphan",parentId:"absent-parent"};
assert.deepEqual(planPack(text,{...empty(),contentLibraryItems:[orphan]},[]).summary,initial.summary);
// Repeated names resolve by tree structure, not name alone. Distinct identical roots stay distinct.
const branch={...options[0],name:"Repeated",parentId:null,fields:[{id:"tone",label:"Tone",type:"text",required:false}],values:{tone:"red"}};
const twins={...empty(),contentLibraryItems:[{...branch,id:"from-a",sortOrder:0},{...branch,id:"from-b",sortOrder:1}]};
const pair=exportPack(twins,[],[{board:{...board,cards:[{...board.cards[0],materialIds:["from-a","from-b"]}]}}]);
const target={...empty(),contentLibraryItems:[{...branch,id:"wrong",sortOrder:0,values:{tone:"blue"}},
 {...branch,id:"same",sortOrder:1},{...branch,id:"suffix",sortOrder:2,name:"Repeated（2）"}]};
assert.deepEqual(planPack(pair,target,[]).insert[0].cards[0].materialIds,["same","suffix"]);
const bad=JSON.parse(text);bad.recipes[0].links.leaf0=[999999];
assert.throws(()=>planPack(JSON.stringify(bad),rows,[]),/素材包之外/);
assert.throws(()=>planPack("{}",rows,[]));
async function test(){
 failAfter=2;await assert.rejects(importPack(text,"A",initial.summary),/空间/);
 assert.equal(store.size,0);assert.deepEqual(rows,empty());
 failAfter=Infinity;abort=true;await assert.rejects(importPack(text,"A",initial.summary),/late abort/);
 assert.equal(store.size,0);assert.deepEqual(rows,empty());abort=false;
 await importPack(text,"A",initial.summary);
 const local=recipes.listRecipes("A");assert.equal(local.length,2);
 assert.equal(recipes.listRecipes("B").length,0);
 local[0].board.cards.forEach((c,i)=>{
  assert.notEqual(c.materialIds[0],options[i].id);
  assert.equal(rows.contentLibraryItems.find(row=>row.id===c.materialIds[0]).name,options[i].name);
 });
 assert.equal(planPack(text,rows,local).summary.count,0);
 await assert.rejects(importPack(text,"A",initial.summary),/内容已变化/);
 // Recreating an identical option under a different ID must invalidate a pending import.
 const before=structuredClone(rows);
 const preview=planPack(text,rows,[]);
 const linked=local[0].board.cards[0].materialIds[0];
 rows.contentLibraryItems.find(row=>row.id===linked).id="replacement";
 const changed=planPack(text,rows,[]);
 assert.deepEqual({...changed.summary,targets:[]},{...preview.summary,targets:[]});
 assert.notDeepEqual(changed.summary.targets,preview.summary.targets);
 await assert.rejects(importPack(text,"B",preview.summary),/内容已变化/);
 assert.equal(recipes.listRecipes("B").length,0);
 assert.equal(rows.contentLibraryItems.find(row=>row.id==="replacement").name,options[0].name);
 rows=before;
 const originalRoot=rows.contentLibraryItems.find(c=>!c.parentId);
 originalRoot.description+="changed";
 const conflict=planPack(text,rows,local);
 assert(conflict.summary.renamed.length>0);
 await importPack(text,"A",conflict.summary);
 assert.equal(planPack(text,rows,recipes.listRecipes("A")).summary.count,0);
 console.log("PASS joint pack: privacy, large destinations, reused ID drift, same-name trees, workflows, option remap, isolated shelf, validation, duplicate, conflict, rollback, stale preview");
}
test().catch(e=>{console.error(e);process.exitCode=1});
