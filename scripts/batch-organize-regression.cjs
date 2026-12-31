// Real batch and album repositories, synthetic transactional tables only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(name, imports={}) {
  const text = fs.readFileSync("src/lib/memory/" + name + ".ts","utf8");
  const code = ts.transpile(text,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const out = {};
  new Function("exports","require",code)(out,id=>{
    assert.ok(Object.hasOwn(imports,id),"unexpected dependency " + id);
    return imports[id];
  });
  return out;
}
const schema = load("schema"), db = {};
const names = [...schema.memoryNames,"workspaces","collections","events","settings","assets","blobs","assetRefs","eventContentNodes"];
let rows = Object.fromEntries(names.map(name=>[name,new Map()]));
const clone = structuredClone;
let seq=0, failAlbum;
for (const name of names) {
  const all = () => [...rows[name].values()];
  const query = test => ({toArray:async()=>clone(all().filter(test))});
  db[name] = {
    get:async key=>clone(rows[name].get(key)),
    toArray:async()=>clone(all()),
    toCollection:()=>({primaryKeys:async()=>[...rows[name].keys()]}),
    async put(row) {
      if (name==="albums" && row.id===failAlbum) throw Error("quota");
      const id = name==="settings" ? row.key : row.id;
      rows[name].set(id,clone(row));
      return id;
    },
    async add(row) { assert.ok(!rows[name].has(row.id)); return this.put(row); },
    async bulkPut(items) { for (const item of items) await this.put(item); },
    where(index) {
      const keys = index.replace(/^\[|\]$/g,"").split("+");
      const match = (r,value)=>keys.every((k,i)=>r[k]===(keys.length===1?value:value[i]));
      return {
        equals:value=>query(r=>match(r,value)),
        anyOf:values=>query(r=>values.some(v=>match(r,v))),
        between:(lo,hi)=>query(r=>r[keys[0]]===lo[0] && lo[0]===hi[0]),
        inAnyRange:ranges=>query(r=>ranges.some(([lo,hi])=>r[keys[0]]===lo[0] && lo[0]===hi[0]))
      };
    }
  };
}
db.transaction = async (mode,tables,run)=>{
  assert.ok(tables.every(Boolean));
  const before = clone(rows);
  try { return await run(); }
  catch (err) { rows=before; throw err; }
};
const common = {"../../db":{db,createId:prefix=>prefix + "_" + ++seq},"./schema":schema};
const albums = load("albumRepository",{...common,"../eventPolicy":load("../eventPolicy"),
  "./usage":load("usage",{...common,"../assetUsage":{}})});
const batch = load("batchOrganize",{...common,"./albumRepository":albums});
const space="w1", select=(...ids)=>batch.readBatch(space,ids);
const organize = (snapshot,changes) => batch.organizeBatch(snapshot,
  {albumIds:[],addTags:"",removeTags:[],category:"",...changes});
async function rejectUnchanged(snapshot,changes,reason) {
  const before=clone(rows);
  await assert.rejects(organize(snapshot,changes),reason);
  assert.deepEqual(rows,before,"a failed batch must leave all tables intact");
}
async function run() {
  await db.settings.put({key:"activeWorkspaceId",value:space});
  await db.workspaces.bulkPut([{id:space},{id:"w2"}]);
  await db.events.put({id:"event",workspaceId:space,title:"未改动",coverAssetId:"a"});
  await db.assetRefs.put({id:"ref",eventId:"event",assetId:"a",targetType:"event"});
  for (const id of ["a","b","c","missing"]) {
    const tags = id==="c"?Array.from({length:13},(_,i)=>String(i)):["保留","旧","保留"];
    await db.assets.put({id,kind:id==="b"?"video":"image",category:"其他",tags,updatedAt:"old"});
    if (id!=="missing") await db.blobs.put({id,bytes:new Uint8Array([42,88,255])});
  }
  const originals=clone(rows);
  const first=await albums.createAlbum(space,{name:"一"});
  const second=await albums.createAlbum(space,{name:"二"});
  const smart=await albums.createAlbum(space,{name:"动态",rule:{kind:"smart",tag:"旅行",category:"风景"}});
  const foreign={...albums.stamp("album"),name:"外部",workspaceId:"w2",sortKey:"1",sortMode:"manual"};
  await db.albums.put(foreign);
  await assert.rejects(select(),/请先选择/);
  await assert.rejects(select("a","missing"),/不可用/);
  const picked=await select("a","b","a");
  assert.deepEqual(picked.assets.map(a=>a.id),["a","b"]);
  assert.equal(picked.tagCounts.get("保留"),2);
  assert.equal(picked.albums.length,3);
  await rejectUnchanged(picked,{albumIds:[foreign.id]},/工作空间/);
  await rejectUnchanged(picked,{addTags:"旧",removeTags:["旧"]},/同时/);
  await rejectUnchanged(picked,{category:"未知"},/分类/);
  await rejectUnchanged(picked,{},/至少/);
  const combo={albumIds:[first.id,second.id,smart.id,first.id],addTags:" 旅行，#山、旅行",removeTags:["旧"],category:"风景"};
  failAlbum=second.id;
  await rejectUnchanged(picked,combo,/quota/);
  failAlbum=undefined;
  assert.deepEqual(await organize(picked,combo),{updated:2,links:4,changedAlbums:2});
  for (const id of ["a","b"]) {
    const asset=await db.assets.get(id);
    assert.deepEqual(asset.tags,["保留","保留","旅行","山"]);
    assert.equal(asset.category,"风景");
    assert.notEqual(asset.updatedAt,"old");
  }
  const shelf=await albums.readShelf(space);
  for (const album of [first,second,smart]) {
    assert.deepEqual(albums.albumPhotos(shelf,album).map(item=>item.asset.id),["a","b"]);
  }
  assert.equal(rows.albumAssets.size,4,"newly matching smart members must not be pinned");
  const current=await select("a","b");
  const stable=clone(rows);
  assert.deepEqual(await organize(current,combo),{updated:0,links:0,changedAlbums:0});
  assert.deepEqual(rows,stable);
  await rejectUnchanged(picked,combo,/素材已变化/);
  await organize(await select("a"),{removeTags:["旅行"]});
  assert.deepEqual(await organize(await select("a","b"),{albumIds:[smart.id]}),{updated:0,links:1,changedAlbums:1});
  assert.equal(rows.albumAssets.size,5,"only the nonmatching photo should become manual");
  await albums.removeAsset(space,smart.id,"b");
  const manual=await select("b");
  assert.equal((await organize(manual,{albumIds:[smart.id]})).links,1);
  const photos=albums.albumPhotos(await albums.readShelf(space),smart);
  assert.equal(photos.length,2);
  assert.ok(photos.every(({link})=>!link.automatic && !link.excluded && !link.removedAt));
  assert.equal(rows.albumAssets.size,6,"manual re-add must reuse an excluded pair");
  await rejectUnchanged(await select("b","c"),{addTags:"超限",albumIds:[second.id]},/12/);
  await organize(await select("c"),{category:"项目"});
  assert.deepEqual((await db.assets.get("c")).tags,originals.assets.get("c").tags);
  const old=await select("c");
  await db.assets.put({...await db.assets.get("c"),category:"文档"});
  await rejectUnchanged(old,{category:"人物"},/素材已变化/);
  const legacy=await db.assets.get("c");
  await db.assets.put({...legacy,tags:[null]});
  await assert.rejects(()=>select("c"),/历史标签/);
  assert.deepEqual((await db.assets.get("c")).tags,[null]);
  await db.assets.put(legacy);
  const stale=await select("c");
  await albums.editAlbum(space,await db.albums.get(first.id),{name:"重命名"},"manual");
  await rejectUnchanged(stale,{albumIds:[first.id],category:"学习"},/更新/);
  await albums.trashAlbum(space,await db.albums.get(second.id));
  await rejectUnchanged(stale,{albumIds:[second.id]},/不可用/);
  await db.settings.put({key:"activeWorkspaceId",value:"w2"});
  await rejectUnchanged(stale,{category:"风景"},/切换/);
  for (const key of ["blobs","events","assetRefs","tags","tagRelations"]) assert.deepEqual(rows[key],originals[key],key);
  console.log("Batch organize passed: mixed changes, rules, stale selection, workspace, rollback and original protection.");
}
run().catch(err=>{console.error(err);process.exitCode=1;});

