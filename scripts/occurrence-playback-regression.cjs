// Synthetic rows only. Exercise the actual session, mixer, art, and card filters.
const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
require.extensions[".ts"] = (module, file) => module._compile(ts.transpile(
  fs.readFileSync(file, "utf8"), {target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}),file);
const { resolveMemorySession, recheckMemorySession, playbackOriginal } = require("../src/lib/memory/session");
const { artPlaybackItems, boardHistory } = require("../src/components/artPlayback");
const { readEntries, makeReel, defaults, units } = require("../src/features/timeline/playbackPlan");
const { photoEntries } = require("../src/features/timeline/playbackContinuity");
const { eventPolicy } = require("../src/lib/eventPolicy");
const today = "2026-09-04", date = "2025-02-10";
const media = (id,captureDay) => ({id,kind:"image",captureDay,byteRevision:1});
const originals = [media("shared","2024-08-07"),media("future","2027-01-01"),media("unknown"),media("private",date)];
const allowed = {id:"ok",collectionId:"column",workspaceId:"ws",date,occurrenceStatus:"occurred",archivePolicy:"memory",
  title:"OK",description:"safe",updatedAt:today,coverAssetId:"shared"};
const denied = [
  {occurrenceStatus:undefined,archivePolicy:undefined},{occurrenceStatus:"pending"},{occurrenceStatus:"cancelled"},
  {occurrenceStatus:"notOccurred"},{archivePolicy:"ordinary"},{archivePolicy:"hidden"},{archivePolicy:"invalid"},
  {date:"2027-01-01"},{date:"2025-02-29"},{eventType:"holiday",specialConfig:{endDate:"2026-09-05"}},
].map((patch,i)=>({...allowed,id:"x"+i,title:"RESTRICTED_"+i,description:"PRIVATE",coverAssetId:"private",...patch}));
const events = [allowed,...denied];
const request = {space:"ws",asOfDay:today,placement:"card",showImages:true,showTitles:true,showDescriptions:true,
  sources:[{kind:"timeline",id:"line"},...events.map(e=>({kind:"event",id:e.id}))]};
const data = {space:"ws",version:"1",events,originals,refs:[{id:"r",assetId:"future",eventId:"ok"}],
  timelines:[{id:"line",workspaceId:"ws"}],entries:events.map((e,i)=>({id:"l"+i,sortKey:String(i),timelineId:"line",eventId:e.id})),
  albums:[{id:"a",workspaceId:"ws",sortMode:"manual"}],members:[{id:"m",albumId:"a",assetId:"shared",sortKey:"0"}],
  important:[{id:"ok",title:"Reminder",startDate:date,description:"independent",updatedAt:today}]};
const snapshot=JSON.stringify(data);
const session = resolveMemorySession(data,request);
assert.deepEqual(session.entries.map(e=>e.id),["event:ok"]);
assert.deepEqual(session.entries[0].media.map(m=>m.id),["shared"]);
assert.doesNotMatch(JSON.stringify(session.entries),/RESTRICTED|PRIVATE|Reminder|private|future/);
assert.deepEqual(resolveMemorySession(data,{...request,mediaOnly:true}).entries.map(e=>e.id),["media:shared"]);
const explicit = {...request,sources:[...request.sources,{kind:"important",id:"ok"},{kind:"album",id:"a"}]};
const withdrawn = {...data,events:[{...allowed,archivePolicy:"hidden"},...denied]};
const check = recheckMemorySession(resolveMemorySession(data,explicit),withdrawn,explicit);
assert.equal(check.invalidated,true);
assert.deepEqual(check.session.entries.map(e=>e.id),["media:shared","important:ok"]);
assert.equal(check.session.entries[0].date,"2024-08-07");
assert.equal(check.session.entries[0].title,"");
assert.doesNotMatch(JSON.stringify(check.session.entries),/RESTRICTED|PRIVATE|OK|event:ok/);
assert.deepEqual(recheckMemorySession(session,withdrawn,request).session.entries,[]);
assert.deepEqual(recheckMemorySession(session,data,{...request,asOfDay:"2024-01-01"}).session.entries,[]);
assert.deepEqual(resolveMemorySession(data,{...request,sources:[{kind:"media",id:"unknown"}]}).entries,[]);
assert.equal(resolveMemorySession(data,{...request,allowUndatedTail:true,sources:[{kind:"media",id:"unknown"}]}).entries[0].date,null);
const urls = Object.fromEntries(originals.map(a=>[a.id,"blob:"+a.id]));
const art = {events,collection:"column",assets:originals,urls,people:[],important:[],today};
assert.deepEqual(artPlaybackItems(art).map(i=>i.id),["ok"]);
const colliding=artPlaybackItems({...art,important:data.important});
assert.deepEqual(colliding.map(i=>i.id),["ok","important:ok"]);
assert.equal(colliding[1].reminderId,"ok");
const lateCover={...allowed,coverAssetId:"future",mockImage:"blob:private"};
assert.ok(!artPlaybackItems({...art,events:[lateCover]})[0].photo);
const board = events.map(e=>({...e,source:{type:"event",id:e.id}}));
assert.deepEqual(boardHistory([...board,{id:"plan",planned:true},{id:"future",source:{type:"asset",id:"future"}},
  {id:"missing",source:{type:"event",id:"gone"}},{id:"manual",date:""}],events,originals,today).map(e=>e.id),["ok","manual"]);
assert.deepEqual(boardHistory(board,withdrawn.events,originals,today),[]);
const approved = events.filter(e=>eventPolicy(e,today).history);
const available = originals.filter(a=>playbackOriginal(a,today));
const source = readEntries(approved,[],available,data.refs,urls,true,true,new Set());
assert.deepEqual(source[0].media.map(m=>m.id),["shared"]);
assert.deepEqual(readEntries([lateCover],[],available,[],urls,true,true,new Set())[0].media,[]);
for(const group of Object.keys(units)) for (const list of [source,photoEntries(source)]) {
  const reel=makeReel(list,group,defaults(),today);
  assert.equal(reel.frames.length,1);
  assert.doesNotMatch(JSON.stringify(reel),/RESTRICTED|PRIVATE|Reminder|blob:private|blob:future/);
}
assert.equal(JSON.stringify(data),snapshot);
console.log("PASS R3C: event eligibility, revocation, explicit reminders, shared origins, future media, six clocks, photos and board playback.");
