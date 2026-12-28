// Run from the project root with node scripts/memory-session-regression.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const code = ts.transpile(fs.readFileSync("src/lib/memory/session.ts", "utf8"),
  { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020 });
const api = {};
const policy = {};
new Function("exports",ts.transpile(fs.readFileSync("src/lib/eventPolicy.ts","utf8"),
  {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(policy);
new Function("exports","require", code)(api, id=>{assert.equal(id,"../eventPolicy");return policy;});
const { resolveMemorySession: resolve, recheckMemorySession: recheck, frameMedia } = api;

const space = "w", day = "2024-02-29";
const source = (kind,id) => ({kind,id});
const album = source("album","a"), line = source("timeline","t"), event = source("event","e");
const loose = id => source("media",id);
const options = {space,asOfDay:"2026-12-28",placement:"axis",sources:[album,line,event,loose("p")],
  showTitles:true,showDescriptions:true,showImages:true};
const photo = (id,captureDay=day) => ({id,kind:"image",byteRevision:1,captureDay,name:"SECRET_FILENAME"});
const story = (id,date=day) => ({id,date,occurrenceStatus:"occurred",archivePolicy:"memory",workspaceId:space,title:"Story "+id,description:"SECRET_BODY",
  mockImage:"SECRET_URL",personId:"SECRET_PERSON",updatedAt:day,coverAssetId:"p"});
const link = (eventId,sortKey) => ({id:"link"+eventId,eventId,sortKey,timelineId:"t"});
const member = (assetId,sortKey) => ({id:"pic"+assetId,assetId,sortKey,albumId:"a"});
const input = {
  space,version:"1",albums:[{workspaceId:space,id:"a",sortMode:"manual"}], timelines:[{id:"t",workspaceId:space}],
  originals:[photo("p","2022-02-01"),photo("q"),{...photo("v"),kind:"video"},photo("secret"),
    photo("future","2027-01-01"),photo("old","1999-12-31"),photo("unknown",""),photo("bad","2025-02-29")],
  members:[member("q","2"),member("p","1"),{...member("secret","3"),removedAt:day}],
  entries:[link("e","2"),link("e2","1"),{...link("removed","3"),removedAt:day}],
  events:[story("e"),story("e2"),story("removed"),story("future","2026-12-29"),{...story("other"),workspaceId:"x"}],
  refs:[
    {eventId:"e",assetId:"p",id:"r0"},
    {eventId:"e",assetId:"secret",targetType:"libraryItem",id:"r1"},
    {eventId:"e",assetId:"v",targetType:"contentNode",targetId:"n",id:"r2"},
    {eventId:"e2",assetId:"secret",targetType:"contentNode",targetId:"n",id:"r3"},
    {eventId:"e2",assetId:"secret",targetType:"event",targetId:"e",id:"r4"},
  ],
  nodes:[{id:"n",eventId:"e"}],
  important:[{id:"e",title:"Reminder",description:"SECRET_PLAN",updatedAt:day,startDate:day}],
};
const run = (patch={}, data=input) => resolve(data,{...options,...patch});
const ids = s => s.entries.map(e=>e.id);
const files = s => frameMedia(s.entries).map(f=>f.id);
const before = JSON.stringify([input, options]);
const mixed = run();
assert.deepEqual(ids(mixed),["media:q","event:e2","event:e"]);
assert.deepEqual(mixed.entries[2].sources,["timeline:t","event:e"]);
assert.deepEqual(mixed.entries[2].media.map(m=>m.id),["p","v"]);
assert.deepEqual(files(mixed),["q","p","v"]);
assert.deepEqual(new Set(frameMedia(mixed.entries)[1].sources),new Set(["event:e","timeline:t","album:a","media:p"]));
assert.deepEqual(ids(run({mediaOnly:true})),["media:q","media:p","media:v"]);
assert.deepEqual(ids(run({sources:[album,album,loose("p")]})),["media:p","media:q"]);
assert.deepEqual(ids(run({sources:[line]})),["event:e2","event:e"]);
assert.deepEqual(ids(run({sources:[event,source("important","e")]})),["event:e","important:e"]);
assert.deepEqual(ids(run({sources:[event,album],excludeEvents:["e"]})),["media:p","media:q"]);
assert.deepEqual(files(run({excludeMedia:["p"]})),["q","v"]);
assert.deepEqual(files(run({mediaKinds:["image"]})),["q","p"]);
assert.deepEqual(ids(run({eventTypes:["memory"]})),["media:p","media:q"]);
assert.deepEqual(ids(run({from:day,to:day})),["media:q","event:e2","event:e"]);
assert.deepEqual(ids(run({to:"2023-01-01"})),["media:p"]);
assert.deepEqual(ids(run({sources:[line]}, {...input,timelines:[{id:"t",workspaceId:"x"}]})),[]);
assert.deepEqual(ids(run({sources:[album]}, {...input,albums:[{...input.albums[0],deletedAt:day}]})),[]);
assert.deepEqual(ids(run({sources:[source("event","other")]})),[]);
assert.deepEqual(ids(run({sources:[loose("p")]}, {...input,originals:[]})),[]);
for (const result of [run({sources:[album]}),run({sources:[loose("p")]}),run({mediaOnly:true}),
  run({showImages:false,showDescriptions:false,sources:[line,source("important","e")]})]) {
  assert.doesNotMatch(JSON.stringify(result),/SECRET/);
}
assert.deepEqual(files(run({showImages:false})),[]);
assert.deepEqual(ids(run({showTitles:false,showDescriptions:false,showImages:false})),[]);
assert.equal(run({sources:[]}).empty,"notSelected");
assert.equal(run({},null).empty,"readFailed");
assert.equal(run({space:"other"}).empty,"readFailed");
assert.equal(run({sources:[source("event","future"),loose("future")]}).empty,"futureOnly");
assert.equal(run({sources:[loose("unknown")]}).empty,"undatedOnly");
assert.equal(run({sources:[loose("old")]}).omitted.outsideAxis,1);
assert.equal(run({sources:[loose("bad")]}).omitted.invalidDate,1);
assert.throws(()=>run({asOfDay:"2025-02-29"}),RangeError);
assert.throws(()=>run({from:day,to:"2020-03-01"}),RangeError);
const special = {sources:[loose("unknown"),loose("old"),loose("p")],reverse:true};
assert.deepEqual(ids(run({...special,placement:"calendar",allowUndatedTail:true})),["media:p","media:old"]);
assert.deepEqual(ids(run({...special,placement:"card",allowUndatedTail:true})),["media:p","media:old","media:unknown"]);
assert.deepEqual(ids(run({...special,placement:"manual"})),["media:p","media:old","media:unknown"]);
assert.deepEqual(ids(run({...special,placement:"manual",from:day})),[]);
assert.equal(JSON.stringify([input,options]),before);
console.log("M5 selection: scoped sources, privacy, date policy, path and frame deduplication passed");

const refresh = (changes,opts=options,session=mixed) => recheck(session,{...input,version:"2",...changes},opts);
const added = refresh({entries:[...input.entries,link("removed","0")]});
assert.equal(added.invalidated,false);
assert.deepEqual(added.session.entries,mixed.entries);
assert.equal(added.session.version,"2");
const noLine = refresh({timelines:[]});
assert.deepEqual(ids(noLine.session),["media:q","event:e"]);
assert.deepEqual(noLine.session.entries[1].sources,["event:e"]);
assert.ok(noLine.invalidated);
const replaced = refresh({originals:input.originals.map(a=>a.id==="p"?{...a,byteRevision:2}:a)});
assert.ok(replaced.invalidated);
assert.deepEqual(files(replaced.session),["q","v"]);
const revoked = refresh({originals:[]});
assert.ok(revoked.invalidated);
assert.deepEqual(files(revoked.session),[]);
assert.deepEqual(ids(recheck(mixed,null,options).session),[]);
assert.deepEqual(ids(refresh({space:"other"},{...options,space:"other"}).session),[]);
const hidden = refresh({},{...options,showImages:false,showDescriptions:false});
assert.equal(hidden.invalidated,true);
assert.doesNotMatch(JSON.stringify(hidden.session),/SECRET/);
assert.deepEqual(files(refresh({},options,hidden.session).session),[]);
assert.equal(JSON.stringify([input,options]),before);
console.log("M5 recheck: removal, revocation, hidden fields, replacement, stable order and explicit refresh passed");

// Membership is frozen before deduplication. Disappearing events cannot erase
// a separately chosen photo. Newly added events cannot steal its date either.
for (const mediaOnly of [false,true]) {
  const opts={...options,mediaOnly,sources:[line,loose("p")]};
  const emptyLine={...input,entries:[]};
  const initial=resolve(emptyLine,opts);
  const changed=recheck(initial,input,opts);
  assert.equal(changed.invalidated,false);
  assert.deepEqual(changed.session.entries,initial.entries);
  const removed=recheck(resolve(input,opts),emptyLine,opts);
  assert.deepEqual(removed.session.entries,initial.entries);
  assert.equal(removed.invalidated,true);
  const linked={...input,events:[{...story("e"),coverAssetId:undefined}],refs:[]};
  const restored=recheck(resolve(linked,opts),input,opts);
  assert.deepEqual(restored.session.entries,resolve(linked,opts).entries);
}
console.log("Frozen membership: independent media paths and dates survive membership changes");

// The M4 repository already validates node ownership in its read transaction.
// A raw query without owners must not infer that relationship.
const {nodes,refs,important,version,...shelf}=input;
const raw={...shelf,version,refs};
assert.deepEqual(files(run({sources:[event]},raw)),["p"]);
const scoped=api.storySessionInput({shelf,refs:refs.slice(0,3),people:{person:"SECRET_PERSON"}},version);
assert.deepEqual(files(run({sources:[event]},scoped)),["p","v"]);
assert.doesNotMatch(JSON.stringify(run({sources:[event],showDescriptions:false},scoped)),/SECRET/);
const stripped=run({sources:[event],showDescriptions:false,showImages:false});
assert.equal(stripped.members[0].text,"");
assert.deepEqual(stripped.members[0].media,[]);
const onlyAlbum={...options,sources:[album]};
const newOrder={...input,members:[member("q","1"),member("p","2")],
  originals:[photo("q"),photo("p")]};
const ordered=resolve(newOrder,onlyAlbum);
assert.deepEqual(ids(ordered),["media:q","media:p"]);
assert.deepEqual(ids(recheck(ordered,{...newOrder,members:input.members},onlyAlbum).session),ids(ordered));
const unknown={...newOrder,originals:[photo("q",""),photo("p","")]};
assert.deepEqual(ids(resolve(unknown,{...onlyAlbum,placement:"manual",reverse:true})),ids(ordered));
const changedAsset={...input,originals:[photo("q"),{...photo("p"),byteRevision:3}]};
const swap=recheck(resolve(input,onlyAlbum),changedAsset,onlyAlbum);
assert.deepEqual(ids(swap.session),["media:q"]);
assert.ok(swap.invalidated);
assert.deepEqual(ids(recheck(swap.session,input,onlyAlbum).session),["media:q"]);
assert.deepEqual(ids(resolve(input,onlyAlbum)),["media:p","media:q"]);
assert.deepEqual(ids(run({sources:[line],eventTypes:[]})),[]);
assert.equal(run({sources:[album]}, {...input,members:[]}).empty,"filtered");
assert.deepEqual(files(run({sources:[line]}, {...input,refs:[],originals:[photo("p"),{...photo("q"),eventId:"e"}]})),["p","q"]);
console.log("M4 adapter, node ownership, hidden member projections, ordering and legacy attachments passed");
