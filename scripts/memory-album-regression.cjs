// T11–T12. TypeScript modules run against a synthetic transactional store.
// In a split worktree LW_M2_SRC can point to the reviewed M2 source folder.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
function load(name, imports = {}, root = "src") {
  const text = fs.readFileSync(path.join(root, "lib/memory", name + ".ts"), "utf8");
  const code = ts.transpile(text, {module: ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020});
  const out = {};
  new Function("exports", "require", code)(out, id => {
    assert.ok(Object.hasOwn(imports,id), "unexpected dependency " + id);
    return imports[id];
  });
  return out;
}
const m2 = process.env.LW_M2_SRC || "src";
const schema = load("schema",{},m2);
const names = [...schema.memoryNames,"workspaces","collections","events","settings","assets","blobs","assetRefs","eventContentNodes"];
const db = {};
let seq = 0;
const clone = structuredClone;
const snapshot = () => Object.fromEntries(names.map(name=>[name,clone([...db[name].rows.values()])]));
for (const name of names) {
  const key = name==="settings"?"key":"id";
  const rows = new Map();
  const query = test=>({toArray:async()=>clone([...rows.values()].filter(test)),first:async()=>clone([...rows.values()].find(test))});
  db[name]={
    rows, get:async id=>clone(rows.get(id)), bulkGet:async ids=>ids.map(id=>clone(rows.get(id))),
    toArray:async()=>clone([...rows.values()]),
    put:async row=>{rows.set(row[key],clone(row));return row[key];},
    async add(row){assert.ok(!rows.has(row[key]));return this.put(row);},
    async bulkPut(items){for (const row of items) await this.put(row);},
    toCollection:()=>({primaryKeys:async()=>[...rows.keys()]}),
    where(index){
      const compound = index.startsWith("[");
      const keys = compound ? index.slice(1,-1).split("+") : [index];
      const match=(row,values)=>keys.every((field,i)=>row[field]===(compound?values[i]:values));
      return {
        equals:value=>query(row=>match(row,value)),
        anyOf:values=>query(row=>values.some(value=>match(row,value))),
        between:(min,max)=>query(row=>row[keys[0]]===min[0] && min[0]===max[0]),
        inAnyRange:ranges=>query(row=>ranges.some(([min,max])=>row[keys[0]]===min[0]&&min[0]===max[0])),
      };
    }
  };
}
db.transaction=async(mode,tables,run)=>{
  assert.ok(tables.every(Boolean));
  const before=snapshot();
  try {return await run();} catch(err) {
    for(const name of names){db[name].rows.clear();await db[name].bulkPut(before[name]);}
    throw err;
  }
};
const common={"../../db":{db,createId:name=>name+"_"+ ++seq},"./schema":schema};
const albums = load("albumRepository",{...common,"../eventPolicy":load("../eventPolicy"),"./usage":load("usage",{...common,"../assetUsage":{}},m2)});
const imports={...common,"./albumRepository":albums};
const lines = load("timelineRepository",{...imports,"../eventPolicy":load("../eventPolicy"),"./usage":load("usage",{...common,"../assetUsage":{}},m2)});
const tags = load("tagRepository",imports);
const space="w1";
const read=()=>albums.readShelf(space);
const first=async(table,id)=>db[table].get(id);
const photoIds=async id=>albums.albumPhotos(await read(),await first("albums",id)).map(row=>row.asset.id);
const eventIds=async id=>lines.timelineItems(await read(),await first("timelines",id)).map(row=>row.event.id);
const linkedIds=async id=>lines.boundAlbums(await read(),await first("timelines",id)).map(a=>a.id);

async function verify() {
  await db.settings.put({key:"activeWorkspaceId",value:space});
  await db.workspaces.bulkPut([{id:space,name:"A"},{id:"w2",name:"private workspace"}]);
  await db.collections.bulkPut([{id:"c1",workspaceId:space},{id:"c2",workspaceId:space},{id:"c3",workspaceId:"w2"}]);
  await db.events.bulkPut([
    {id:"e1",collectionId:"c1",date:"2025-12-07",title:"first",coverAssetId:"a"},
    {id:"e2",collectionId:"c2",workspaceId:space,date:"2022-11-23",title:"second"},
    {id:"e3",collectionId:"c3",workspaceId:"w2",title:"private event"},
    {id:"bad",collectionId:"c3",workspaceId:space,title:"private mismatch"},
  ]);
  for(const id of ["a","b","c","d","empty","legacy"]){
    await db.assets.put({id,name:id,captureDay:({a:"2026-01-01",c:"2019-05-14"})[id],eventId:id==="legacy"?"e2":undefined});
    if(id!=="empty")await db.blobs.put({id,bytes:[0,3,255]});
  }
  await db.assetRefs.bulkPut([
    {id:"r",eventId:"e1",assetId:"a"},{id:"r2",eventId:"e2",assetId:"a"},
    {id:"r3",eventId:"e1",assetId:"b",targetType:"contentNode",targetId:"n1"},
    {id:"r4",eventId:"e2",assetId:"c",targetType:"event",targetId:"e2"},
    {id:"r5",eventId:"e2",assetId:"d",targetType:"libraryItem",targetId:"option"},
    {id:"r6",eventId:"e1",assetId:"empty"},{id:"r7",eventId:"e2",assetId:"d",targetType:"contentNode",targetId:"n1"},
  ]);
  await db.eventContentNodes.put({id:"n1",eventId:"e1"});
  const foreign={...albums.stamp("foreign"),name:"private album",workspaceId:"w2",sortKey:"1",sortMode:"manual"};
  await db.albums.put(foreign);
  const original=snapshot();
  assert.ok(!JSON.stringify(await read()).includes("private"));
  await assert.rejects(albums.readShelf("w2"),/切换/);
  await assert.rejects(albums.createAlbum(space,{name:"   "}),/名称/);
  await assert.rejects(albums.createAlbum(space,{name:"rollback"},["a","empty"]),/不可用/);
  assert.deepEqual(snapshot(),original,"failed member import leaves no new album");
  const a=await albums.createAlbum(space,{name:"album"},["a","b","b","c"]);
  const b=await albums.createAlbum(space,{name:"album"},["a","b","c"],"capture");
  assert.equal(await albums.addAssets(space,a.id,["a","a"]),0);
  assert.deepEqual(await photoIds(a.id),["a","b","c"]);
  assert.deepEqual(await photoIds(b.id),["c","a","b"]);
  const aLinks=(await read()).members.filter(m=>m.albumId===a.id);
  await albums.moveAsset(space,a,aLinks[1].id,-1);
  await albums.setCover(space,await db.albums.get(a.id),"c");
  await assert.rejects(albums.editAlbum(space,a,{name:"stale"},"manual"),/更新/);
  await assert.rejects(albums.setCover(space,b,"d"),/有效成员/);
  assert.equal(albums.coverOf(await read(),await db.albums.get(a.id)).id,"c");
  assert.deepEqual(await photoIds(a.id),["b","a","c"]);
  assert.deepEqual(await photoIds(b.id),["c","a","b"]);
  await albums.removeAsset(space,a.id,"c");
  assert.equal((await db.albums.get(a.id)).coverAssetId,undefined);
  assert.equal(albums.coverOf(await read(),await db.albums.get(a.id)).id,"b");
  await albums.addAssets(space,a.id,["c"]);
  assert.equal((await read()).members.length,6);
  assert.ok(schema.active(await db.albumAssets.get(aLinks[2].id)));
  const one=await lines.createTimeline(space,{name:"travel"});
  const two=await lines.createTimeline(space,{name:"second"});
  await assert.rejects(lines.linkAlbum(space,one.id,foreign.id,true),/工作空间/);
  assert.equal(await lines.linkAlbum(space,one.id,a.id,true),true);
  assert.equal(await lines.linkAlbum(space,one.id,a.id,true),false);
  assert.deepEqual(await linkedIds(one.id),[a.id]);
  assert.deepEqual(await eventIds(one.id),[]);
  assert.deepEqual((await db.events.toArray()),original.events);
  await assert.rejects(lines.addEvents(space,one.id,["e1","bad"]),/有效事件/);
  await assert.rejects(lines.addEvents(space,one.id,["e3"]),/有效事件/);
  assert.deepEqual(await eventIds(one.id),[]);
  for(const line of [one,two]) {
    assert.equal(await lines.addEvents(space,line.id,["e1","e2","e2"]),2);
    assert.equal(await lines.addEvents(space,line.id,["e2"]),0);
  }
  const entry=(await read()).entries.find(row=>row.timelineId===two.id&&row.eventId==="e2");
  await lines.moveEvent(space,await db.timelines.get(two.id),entry.id,-1);
  assert.deepEqual(await eventIds(one.id),["e1","e2"]);
  assert.deepEqual(await eventIds(two.id),["e2","e1"]);
  const snap=await lines.snapshotAlbum(space,await db.timelines.get(one.id));
  assert.equal(snap.name,one.name);
  assert.deepEqual(await photoIds(snap.id),["a","b","c","legacy"]);
  assert.deepEqual(await linkedIds(one.id),[a.id]);
  const target={type:"album",id:a.id}, other={type:"timeline",id:one.id};
  const tag=await tags.addTag(space,target,"  Café ");
  assert.equal((await tags.addTag(space,target,"CAFE\u0301")).id,tag.id);
  await tags.addTag(space,other,"café");
  const taken=await tags.addTag(space,target,"weekend");
  await assert.rejects(tags.renameTag(space,taken,"CAFÉ"),/同名/);
  await tags.renameTag(space,tag,"holiday");
  assert.deepEqual(tags.labelsFor(await read(),other).map(t=>t.displayName),["holiday"]);
  await tags.unlinkTag(space,target,tag.id);
  assert.equal(tags.labelsFor(await read(),target).length,1);
  await tags.addTag(space,target,"holiday");
  assert.equal(db.tagRelations.rows.size,3);
  assert.equal(db.tags.rows.size,2);
  assert.deepEqual((await read()).labels.filter(l=>l.tagId===tag.id).map(l=>l.targetId),[a.id,one.id]);
  console.log("T11 passed: shared members, stable IDs, independent order and cover, scope, normalized tags and snapshot.");
  await albums.trashAlbum(space,await db.albums.get(a.id));
  assert.deepEqual(await linkedIds(one.id),[]);
  assert.deepEqual(await photoIds(a.id),[]);
  assert.deepEqual(await photoIds(b.id),["c","a","b"]);
  await albums.removeAsset(space,a.id,"b");
  await lines.linkAlbum(space,one.id,a.id,false);
  await albums.restoreAlbum(space,await db.albums.get(a.id));
  assert.deepEqual(await linkedIds(one.id),[]);
  assert.deepEqual(await photoIds(a.id),["a","c"]);
  assert.deepEqual(await photoIds(snap.id),["a","b","c","legacy"]);
  await lines.linkAlbum(space,one.id,a.id,true);
  assert.equal(db.timelineAlbums.rows.size,1);
  await lines.trashTimeline(space,await db.timelines.get(one.id));
  assert.deepEqual(await eventIds(one.id),[]);
  assert.deepEqual(await linkedIds(one.id),[]);
  await lines.removeEvent(space,one.id,"e1");
  await lines.restoreTimeline(space,await db.timelines.get(one.id));
  assert.deepEqual(await linkedIds(one.id),[a.id]);
  assert.deepEqual(await eventIds(one.id),["e2"]);
  assert.deepEqual(await eventIds(two.id),["e2","e1"]);
  for(const table of ["events","assets","assetRefs","blobs","collections","workspaces","eventContentNodes"])
    assert.deepEqual(snapshot()[table],original[table],"unexpected original write "+table);
  await albums.trashAlbum(space,await db.albums.get(a.id));
  await lines.trashTimeline(space,await db.timelines.get(one.id));
  db.events.rows.delete("e2");db.blobs.rows.delete("a");
  assert.equal(await albums.restoreAlbum(space,await db.albums.get(a.id)),1);
  assert.equal(await lines.restoreTimeline(space,await db.timelines.get(one.id)),1);
  assert.deepEqual(await eventIds(one.id),[]);
  assert.deepEqual(await photoIds(a.id),["c"]);
  await db.settings.put({key:"activeWorkspaceId",value:"w2"});
  await assert.rejects(albums.addAssets(space,a.id,["d"]),/切换/);
  console.log("T12 passed: bind/unbind, soft deletion, removal during recovery, missing targets, no original edits.");
}
async function verifyRepair(){
  // Separate synthetic library. Use the real M2 backup validator as the oracle.
  for(const table of names)db[table].rows.clear();
  const archive = load("archive",common,m2);
  const checkArchive = async()=>archive.validateMemory({
    ...snapshot(),memory:await archive.readMemory(),contentRelations:[],eventCategories:[],contentBlocks:[],
    eventTemplates:[],templateVersions:[],templateNodes:[],contentLibraryItems:[],importantEvents:[],
    activityIntervals:[],timelineViews:[],presentations:[],
  });
  await db.workspaces.bulkPut([{id:space,name:"A"},{id:"w2",name:"B"}]);
  const a=await albums.createAlbum(space,{name:"recover"});
  const t=await lines.createTimeline(space,{name:"recover"});
  await lines.linkAlbum(space,t.id,a.id,true);
  const live=(await db.timelineAlbums.toArray())[0];
  const label=await tags.addTag(space,{type:"album",id:a.id},"recover");
  await tags.addTag(space,{type:"timeline",id:t.id},"recover");
  const labels=await db.tagRelations.toArray();
  const now=new Date().toISOString();
  await db.tags.put({...label,deletedAt:now});
  await albums.trashAlbum(space,await db.albums.get(a.id));
  await lines.trashTimeline(space,await db.timelines.get(t.id));
  const elsewhere={...t,id:"elsewhere",workspaceId:"w2"};
  await db.timelines.add(elsewhere);
  const brokenLine={...live,id:"broken",timelineId:"gone"};
  const wrongSpace={...live,id:"wrong",timelineId:elsewhere.id};
  const removed={...live,id:"unlinked",timelineId:"old",removedAt:now};
  await db.timelineAlbums.bulkPut([brokenLine,wrongSpace,removed]);
  const missingTag=labels.map(row=>({...row,id:"bad-"+row.id,tagId:"gone"}));
  await db.tagRelations.bulkPut(missingTag);
  await assert.rejects(checkArchive(),/时间线相册/);
  assert.equal(await albums.restoreAlbum(space,await db.albums.get(a.id)),3);
  for(const row of [brokenLine,wrongSpace]) assert.ok((await db.timelineAlbums.get(row.id)).removedAt);
  assert.deepEqual(await db.timelineAlbums.get(removed.id),removed);
  assert.deepEqual(await db.timelineAlbums.get(live.id),live,"recycled line remains restorable");
  await assert.rejects(checkArchive(),/标签目标/);
  await albums.trashAlbum(space,await db.albums.get(a.id));
  assert.equal(await lines.restoreTimeline(space,await db.timelines.get(t.id)),1);
  assert.deepEqual(await db.timelineAlbums.get(live.id),live,"recycled album remains restorable");
  for(const row of labels)assert.deepEqual(await db.tagRelations.get(row.id),row,"recycled tag remains restorable");
  for(const row of missingTag)assert.ok((await db.tagRelations.get(row.id)).removedAt);
  await checkArchive();
  await db.tags.put(label);
  assert.equal(await albums.restoreAlbum(space,await db.albums.get(a.id)),0);
  assert.deepEqual(await linkedIds(t.id),[a.id]);
  assert.equal(tags.labelsFor(await read(),{type:"album",id:a.id})[0].id,label.id);
  await checkArchive();
  console.log("T12 backup passed: interrupted edges retired, recycled peers and explicit removals preserved.");
}
async function verifyRules() {
  for (const table of names) db[table].rows.clear();
  await db.workspaces.bulkPut([{id:space},{id:"other"}]);
  const file={id:"p",kind:"image",tags:["SEA"],category:"旅行",captureDay:"2025-04-02"};
  const files=[file,{...file,id:"v",kind:"video"},{...file,id:"u",captureDay:undefined},
    {...file,id:"x",category:"其他"},{...file,id:"gone"}];
  await db.assets.bulkPut(files);
  await db.blobs.bulkPut(files.slice(0,-1).map(({id})=>({id,bytes:[7]})));
  const rule={kind:"smart",media:"image",from:"2025-04-02",to:"2025-04-02",tag:"sea",category:"旅行"};
  const smart=await albums.createAlbum(space,{name:"sea",rule});
  assert.deepEqual(await photoIds(smart.id),["p"]);
  assert.equal((await db.albumAssets.toArray()).length,0,"computed members are not writes");
  await db.assets.put({...file,tags:[null]});
  assert.deepEqual(await photoIds(smart.id),[],"a malformed legacy tag must not break the shelf");
  await db.assets.put({...file,tags:[null,"Sea"]});
  assert.deepEqual(await photoIds(smart.id),["p"]);
  await db.assets.put({...file,tags:["city"]});
  assert.deepEqual(await photoIds(smart.id),[]);
  await db.assets.put(file);
  await albums.removeAsset(space,smart.id,"p");
  assert.deepEqual(await photoIds(smart.id),[]);
  assert.deepEqual(albums.excludedPhotos(await read(),smart).map(a=>a.id),["p"]);
  await albums.restoreExcluded(space,smart.id,"p");
  assert.deepEqual(await photoIds(smart.id),["p"]);
  await albums.setCover(space,await first("albums",smart.id),"p");
  await db.assets.put({...file,tags:[]});
  assert.deepEqual(await photoIds(smart.id),["p"],"pin persists");
  await albums.addAssets(space,smart.id,["x","x"]);
  assert.equal((await photoIds(smart.id)).length,2);
  const before=snapshot();
  await assert.rejects(albums.createAlbum(space,{name:"bad",rule:{...rule,to:"2025-02-30"}}));
  const follow={kind:"timeline",timelineId:"foreign"};
  await assert.rejects(albums.createAlbum(space,{name:"bad",rule:follow}));
  assert.deepEqual(snapshot(),before);
  const line=await lines.createTimeline(space,{name:"sea line"});
  const album=await albums.createAlbum(space,{name:"follow",rule:{...follow,timelineId:line.id}});
  assert.deepEqual(await photoIds(album.id),[]);
  const event={id:"e",workspaceId:space,date:"2025-04-02",coverAssetId:"v"};
  await db.events.put(event);
  await db.assetRefs.bulkPut([{id:"ref",assetId:"p",eventId:"e"},{id:"opt",assetId:"u",eventId:"e",targetType:"libraryItem"}]);
  await lines.addEvents(space,line.id,["e"]);
  assert.deepEqual(await photoIds(album.id),["p","v"]);
  await db.events.put({...event,archivePolicy:"hidden"});
  assert.deepEqual(await photoIds(album.id),[]);
  await db.events.put(event);
  await albums.removeAsset(space,album.id,"v");
  await lines.trashTimeline(space,await first("timelines",line.id));
  assert.deepEqual(await photoIds(album.id),[]);
  await lines.restoreTimeline(space,await first("timelines",line.id));
  assert.deepEqual(await photoIds(album.id),["p"]);
  await lines.removeEvent(space,line.id,"e");
  assert.deepEqual(await photoIds(album.id),[]);
  assert.deepEqual(await db.events.get("e"),event);
  assert.deepEqual(snapshot().blobs,before.blobs);
  assert.deepEqual(snapshot().assets,before.assets);
  assert.ok((await db.albumAssets.toArray()).every(m=>!m.automatic && !m.id.startsWith("[")));
  console.log("Rules passed: date, tags, categories, missing bytes, auto follow, exclusions, visibility, pinning and original IDs.");
}
verify().then(verifyRepair).then(verifyRules).catch(error=>{console.error(error);process.exitCode=1;});
