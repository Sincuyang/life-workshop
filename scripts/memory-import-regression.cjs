// Synthetic files, in-memory stores and a deterministic decoder. No private DB or network.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const ts = require("typescript");
function load(path, imports) {
  const text = fs.readFileSync("src/lib/memory/" + path + ".ts","utf8");
  const code = ts.transpile(text,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const out = {};
  new Function("exports","require",code)(out,id=>{
    assert.ok(Object.hasOwn(imports,id),"Missing import "+id);
    return imports[id];
  });
  return out;
}

let next = 0, quota, failProgress = false;
const storage = new Map();
global.localStorage = {
  get length(){ return storage.size; },
  key:i=>[...storage.keys()][i],
  getItem:key=>storage.get(key) ?? null,
  setItem(key,value){
    if (failProgress) throw new DOMException("full","QuotaExceededError");
    storage.set(key,value);
  },
  removeItem:key=>storage.delete(key),
};
const dexie = {};
function table() {
  return {
    rows:new Map(),
    async get(id){ return structuredClone(this.rows.get(id)); },
    async toArray(){ return structuredClone([...this.rows.values()]); },
    async count(){ return this.rows.size; },
    async bulkGet(ids){ return Promise.all(ids.map(id=>this.get(id))); },
    where(index) {
      assert.equal(index,"[contentHash+size]");
      return {equals:([hash,size])=>({
        primaryKeys:async()=>[...this.rows.values()].filter(r=>r.contentHash===hash && r.size===size).map(r=>r.id),
      })};
    },
    async put(row){
      if (row.blob?.size === quota && quota !== undefined) throw new DOMException("full","QuotaExceededError");
      this.rows.set(row.id,structuredClone(row));
    },
    async bulkAdd(rows){
      for (const row of rows) {
        assert.ok(!this.rows.has(row.id),"must not overwrite a stored ID");
        await this.put(row);
      }
    },
  };
}
const db = {
  assets:table(), blobs:table(),
  async transaction(mode,assets,blobs,run) {
    assert.equal(mode,"rw"); assert.equal(assets,this.assets); assert.equal(blobs,this.blobs);
    const before = structuredClone([assets.rows,blobs.rows]);
    dexie.currentTransaction = { db, mode:"readwrite", storeNames:["assets","blobs"] };
    try { return await run(); }
    catch(error) { [assets.rows,blobs.rows]=before; throw error; }
    finally { dexie.currentTransaction = undefined; }
  },
};
const deps = {db,createId:prefix=>prefix+"_"+(++next)};
const digestBytes = async bytes => {
  assert.ok(!dexie.currentTransaction,"hashing must finish before the transaction");
  return createHash("sha256").update(bytes).digest("hex");
};
let parsing = 0;
const media = load("mediaRepository",{
  "../../db":deps, dexie:{default:dexie}, "./archive":{digestBytes},
  "./import/metadata":{
    async readCapture(file) {
      parsing++;
      assert.ok(!dexie.currentTransaction,"metadata must not hold a write lock");
      if (file.type==="image/bad") throw Error("decode failed");
      return {timeSource:"unknown"};
    },
    replaceCapture(old,parsed){
      const {captureDay,capturePrevious,captureRevision,orientation,...rest}=old;
      return {...rest,...parsed};
    },
  },
});
const thumbs = load("import/thumbnail",{"../../../db":deps});
const queue = load("import/queue",{"../../../db":deps,"../mediaRepository":media,"./thumbnail":thumbs});
const file = (bytes,name="memory.jpg",type="image/jpeg")=>new File([bytes],name,{type});
const tx = fn => db.transaction("rw",db.assets,db.blobs,fn);
const commit = list => tx(()=>media.commitMedia(list));
const bytesOf = async id => (await db.blobs.get(id)).blob.text();
const replace = async (id,f) => {
  const prepared=await media.prepareReplacement(id,f);
  return tx(()=>media.replaceMedia(id,f,prepared));
};
function reset() {
  storage.clear();
  db.assets.rows.clear();
  db.blobs.rows.clear();
  quota=undefined;
}
async function testImport() {
  reset();
  const chosen = [file("photo"),file("photo","renamed.jpg"),file("other"),file("note","n.pdf","application/pdf")];
  const prepared = await media.prepareMedia(chosen);
  assert.equal(prepared.length,3);
  assert.deepEqual(prepared[0].indices,[0,1]);
  assert.equal(prepared[2].asset.kind,"document");
  assert.equal(prepared[0].asset.contentHash,await digestBytes("photo"));
  assert.equal(prepared[0].asset.captureDay,undefined);
  assert.equal(prepared[0].asset.timeSource,"unknown");
  assert.equal(db.assets.rows.size,0,"cancelling a draft must not leave originals");
  await assert.rejects(media.commitMedia(prepared),/事务/);
  prepared[0].reused=true;
  await assert.rejects(commit(prepared),media.MediaConflict);
  assert.equal(db.assets.rows.size,0);
  prepared[0].reused=false;
  await commit(prepared);
  assert.equal(db.assets.rows.size,3);
  const countBefore=parsing;
  const repeat=await media.prepareMedia([file("photo","renamed.jpg")]);
  assert.equal(parsing,countBefore,"re-use must preserve capture corrections");
  assert.ok(repeat[0].reused);
  assert.equal(repeat[0].asset.id,prepared[0].asset.id);
  assert.equal(repeat[0].asset.name,"memory.jpg");
  await commit(repeat);
  assert.equal(db.blobs.rows.size,3);
  const first=await media.prepareMedia([file("new")]);
  const second=await media.prepareMedia([file("new")]);
  await commit(first);
  await assert.rejects(commit(second),media.MediaConflict);
  const winner=await media.prepareMedia([file("new")]);
  assert.equal(winner[0].asset.id,first[0].asset.id);
  db.assets.rows.get(winner[0].asset.id).byteRevision++;
  await assert.rejects(commit(winner),media.MediaConflict);
  assert.equal(db.blobs.rows.size,4);
  const rollback=await media.prepareMedia([file("must rollback")]);
  await assert.rejects(tx(async()=>{ await media.commitMedia(rollback); throw Error("event failed"); }), /event failed/);
  assert.equal(db.assets.rows.size,4);
  assert.equal(db.blobs.rows.size,4);
}
async function testLegacy() {
  reset();
  const legacy={id:"old",kind:"image",type:"image/jpeg",name:"old.jpg",category:"纪念",size:3,tags:["收藏"],
    createdAt:"2020-01-01",timeSource:"manual",captureDay:"1999-10-01",capturePrevious:{},orientation:6};
  await db.assets.put(legacy);
  await assert.rejects(media.prepareMedia([file("abc")]),/缺少原件/);
  await db.blobs.put({id:"old",blob:file("abc")});
  const reused=await media.prepareMedia([file("abc","other.jpg")]);
  await commit(reused);
  assert.ok(reused[0].reused);
  assert.deepEqual(reused[0].asset,legacy);
  assert.deepEqual(await db.assets.get("old"),legacy);
  assert.deepEqual(await replace("old",file("abc")),legacy);
  const other=await media.prepareMedia([file("abd")]);
  await commit(other);
  assert.equal(db.assets.rows.size,2,"same length and name is not proof of equality");
  await assert.rejects(media.prepareReplacement("old",file("abd")),/已有素材/);
  const staleFile=file("bbb");
  const stale=await media.prepareReplacement("old",staleFile);
  const changed=await replace("old",file("def"));
  assert.equal(changed.byteRevision,1);
  assert.equal(changed.captureDay,undefined);
  assert.equal(changed.orientation,undefined);
  assert.equal(changed.createdAt,legacy.createdAt);
  assert.equal(changed.category,legacy.category);
  assert.deepEqual(changed.tags,legacy.tags);
  assert.equal(await bytesOf("old"),"def");
  await assert.rejects(tx(()=>media.replaceMedia("old",staleFile,stale)),media.MediaConflict);
  quota=4;
  await assert.rejects(replace("old",file("ABCD")),/full/);
  assert.equal(await bytesOf("old"),"def");
  assert.deepEqual(await db.assets.get("old"),changed);
  await db.blobs.put({id:"old",blob:file("xyz")});
  await assert.rejects(media.prepareMedia([file("def")]),/摘要/);
  assert.equal(await bytesOf("old"),"xyz");
}
async function testQueue() {
  reset();
  assert.deepEqual(await queue.importBatch([]),[]);
  const selection=[file("one"),file("one","renamed.jpg"),file("two"),file("x","bad.jpg","image/bad")];
  const updates=[];
  const result=await queue.importBatch(selection,rows=>updates.push(rows));
  assert.deepEqual(result.map(r=>r.status),["added","reused","added","added"]);
  assert.equal(result[0].assetId,result[1].assetId);
  assert.notEqual(result[0].assetId,result[2].assetId);
  assert.match(result[3].warning,/拍摄信息/);
  assert.ok(updates[0].every(row=>row.status==="pending"));
  assert.equal(storage.size,0);
  reset();
  const controller = new AbortController();
  const interrupted=await queue.importBatch(selection,rows=>{
    if (rows[0].status==="added") controller.abort();
  },controller.signal);
  assert.deepEqual(interrupted.map(r=>r.status),["added","cancelled","cancelled","cancelled"]);
  assert.equal(queue.readPendingImports().length,3);
  const retry=await queue.importBatch(selection.slice(1));
  assert.deepEqual(retry.map(r=>r.status),["reused","added","added"]);
  assert.equal(queue.readPendingImports().length,0);
  reset();
  quota=2;
  const files=[file("a"),file("bb"),file("ccc")];
  const partial=await queue.importBatch(files);
  assert.deepEqual(partial.map(r=>r.status),["added","failed","pending"]);
  assert.equal(db.assets.rows.size,1);
  assert.equal(db.blobs.rows.size,1);
  assert.equal(queue.readPendingImports().length,2);
  await queue.importBatch(files.slice(1));
  assert.equal(queue.readPendingImports().length,2,"failed retries should not multiply pending files");
  quota=undefined;
  const resume=await queue.importBatch(files);
  assert.deepEqual(resume.map(r=>r.status),["reused","added","added"]);
  assert.equal(queue.readPendingImports().length,0);
  failProgress=true;
  const blocked=await queue.importBatch([file("dddd")]);
  assert.match(blocked[0].warning,/无法保存进度/);
  assert.equal(blocked[0].status,"added");
  failProgress=false;
  const limit=25*1024*1024;
  const boundary=await queue.importBatch([file(""),file(new Uint8Array(limit)),file(new Uint8Array(limit+1))]);
  assert.deepEqual(boundary.map(row=>row.status),["failed","added","failed"]);
  assert.match(boundary[0].error,/空/);
  assert.match(boundary[2].error,/25 MiB/);
  const decode=thumbs.ensureThumbnail;
  thumbs.ensureThumbnail=async()=>{throw Error("decoder terminated");};
  const [item]=await queue.importBatch([file("preserved","private/path/photo.jpg")]);
  assert.equal(item.name,"photo.jpg");
  assert.equal(item.status,"added");
  assert.match(item.warning,/预览暂不可用/);
  assert.equal(await bytesOf(item.assetId),"preserved");
  thumbs.ensureThumbnail=decode;
}
async function testDismiss() {
  reset();
  const key = "lifeWorkshop.memory.import.v1.";
  const [saved,empty] = await queue.importBatch([file("keep"),file("")]);
  assert.equal(empty.status,"failed");
  const abort = new AbortController();
  abort.abort();
  await queue.importBatch([file("cancelled")],undefined,abort.signal);
  const mark = name => {
    const id=key+name+".0";
    storage.set(id,JSON.stringify({key:id,started:1,index:0,result:{status:"pending",size:5,name}}));
    return id;
  };
  mark("interrupted");
  const other=mark("another-tab");
  storage.set(key+"active.another-tab",String(Date.now()+60_000));
  storage.set("lifeWorkshop.untouched","other");
  storage.set(key+"malformed","not JSON");
  const active=queue.importBatch([file("still importing","active.jpg")]);
  queue.dismissPendingImports();
  assert.deepEqual(queue.readPendingImports().map(row=>row.name),["another-tab","active.jpg"]);
  assert.ok(storage.has(other));
  assert.equal((await active)[0].status,"added");
  storage.set(key+"active.another-tab",String(Date.now()-1));
  queue.dismissPendingImports();
  queue.dismissPendingImports();
  assert.deepEqual(queue.readPendingImports(),[]);
  assert.equal(storage.get("lifeWorkshop.untouched"),"other");
  assert.equal(storage.get(key+"malformed"),"not JSON");
  assert.equal(db.assets.rows.size,2);
  assert.equal(db.blobs.rows.size,2);
  assert.equal(await bytesOf(saved.assetId),"keep");
}
async function testPreview() {
  reset();
  const decodes=[];
  const created=[],revoked=[];
  const urls=global.URL;
  global.URL={createObjectURL:()=>String(created.push("url")),revokeObjectURL:url=>revoked.push(url)};
  global.document={createElement(kind) {
    if (kind==="canvas") return {getContext:()=>({drawImage(){}}),toBlob:callback=>decodes.push(callback)};
    const tag = new EventTarget();
    tag.naturalWidth=800;
    tag.naturalHeight=600;
    tag.removeAttribute=()=>{};
    if (kind==="video") { tag.videoWidth=320;tag.load=()=>{}; }
    Object.defineProperty(tag,"src",{set(){ tag.dispatchEvent(new Event(kind==="video"?"error":"load")); }});
    return tag;
  }};
  try {
    const [video]=await queue.importBatch([file("broken","bad.mp4","video/mp4")]);
    assert.equal(video.status,"added");
    assert.match(video.warning,/预览暂不可用/);
    assert.equal(await bytesOf(video.assetId),"broken");
    const original=await media.prepareMedia([file("before")]);
    await commit(original);
    const id=original[0].asset.id;
    const old=thumbs.ensureThumbnail(id);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(decodes.length,1);
    await replace(id,file("after"));
    const fresh=thumbs.ensureThumbnail(id);
    await new Promise(resolve=>setImmediate(resolve));
    decodes[1](new Blob(["current"]));
    assert.equal(await (await fresh).text(),"current");
    decodes[0](new Blob(["stale"]));
    assert.equal(await old,undefined,"a late decoder must not publish the previous bytes");
    assert.equal(await (await thumbs.ensureThumbnail(id)).text(),"current");
    assert.equal(decodes.length,2,"current thumbnail should be reused");
    assert.equal(created.length,revoked.length,"all temporary URLs must be revoked");
  } finally { global.URL=urls;delete global.document; }
}
(async()=>{
  await testImport();
  await testLegacy();
  await testQueue();
  await testDismiss();
  await testPreview();
  console.log("MEMORY_IMPORT_REGRESSION_PASSED");
})().catch(error=>{console.error(error);process.exitCode=1;});
