// Run at the combined candidate root. These tests do not open a live database.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(name,deps) {
  const out = {};
  const source = fs.readFileSync("src/"+name,"utf8");
  const js = ts.transpile(source, {target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX});
  new Function("exports","require",js)(out,name=>Object.hasOwn(deps,name)?deps[name]:require(name));
  return out;
}
const timeline = "features/timeline/";
const session=load("lib/memory/session.ts",{"../eventPolicy":load("lib/eventPolicy.ts",{})});
const {pickLine}=load(timeline+"LineReplay.tsx",{
  "../../lib/memory/session":session,"../../lib/localDate":{},"../../lib/presentationSchemes":{},"./MemoryPlayer":{}
});
const {mediaKeys}=load(timeline+"sessionMedia.ts",{"./sessionSource":{}});
const space="demo",today="2026-08-07",stamp={workspaceId:space,sortKey:"a",updatedAt:today,createdAt:today};
const line={...stamp,id:"journey",name:"旅行"};
const events=["hidden","first","second","future","outside"].map((id,i)=>({
  ...stamp,id,occurrenceStatus:"occurred",archivePolicy:"memory",title:id,description:"private-"+id,coverAssetId:"shared",
  date:i===3?"2027-01-01":"2025-02-01"
}));
const originals=["shared","album-only"].map(id=>({...stamp,id,kind:"image",byteRevision:1,captureDay:"2024-01-02"}));
const links=events.slice(0,4).map((e,i)=>({...stamp,id:"link"+i,sortKey:String(i),eventId:e.id,timelineId:line.id}));
const data={shelf:{space,events,originals,timelines:[line],entries:links,
  albums:[{...stamp,id:"a",sortMode:"manual"}],
  bindings:[{...stamp,id:"binding",timelineId:line.id,albumId:"a"}],
  members:[{...stamp,id:"m",albumId:"a",assetId:"album-only"}]},refs:[]};
const before=JSON.stringify(data);
const visible=events.slice(1);
function scope(showImages,showDescription,subset=visible){
  return pickLine({data,line,visible:subset},{display:{content:{showImages,showDescription}}},today);
}
const initial=scope(true,true);
assert.deepEqual(initial.session.entries.map(e=>e.id),["event:first","event:second"]);
assert.deepEqual(initial.request.sources,[{kind:"timeline",id:"journey"}]);
assert.deepEqual(initial.session.entries.map(e=>e.media.map(m=>m.id)),[["shared"],["shared"]]);
assert.equal(initial.session.omitted.future,1);
assert.equal(scope(true,true,[]).session.entries.length,0);
assert.deepEqual(scope(false,false).session.entries.map(e=>[e.text,e.media]),[["",[]],["",[]]]);
const update={...data,shelf:{...data.shelf,entries:links.slice(1).filter(l=>l.eventId!=="second")
  .concat([{...stamp,id:"extra",timelineId:line.id,eventId:"outside"}])}};
const revalidated=session.recheckMemorySession(initial.session,session.storySessionInput(update,"next"),initial.request);
assert.equal(revalidated.invalidated,true);
assert.deepEqual(revalidated.session.entries.map(e=>e.id),["event:first"]);
assert.equal(session.recheckMemorySession(initial.session,null,initial.request).session.entries.length,0);
const failed=mediaKeys(originals,{shared:"blob:old"}).get("blob:old");
assert.ok(failed);
assert.equal(mediaKeys(originals,{shared:"blob:new"}).get("blob:new"),failed);
assert.notEqual(mediaKeys([{...originals[0],byteRevision:2}],{shared:"blob:changed"}).get("blob:changed"),failed);
assert.equal(JSON.stringify(data),before);
console.log("M5 line scope passed: filtered explicit members, no album expansion, no future, empty, privacy, live removal, frozen additions, revisions and no writes");
