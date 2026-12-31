// Run with node scripts/media-batch-regression.cjs. In-memory data only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const ts = require("typescript");

function load(path, deps) {
  const src = fs.readFileSync("src/lib/memory/"+path+".ts","utf8");
  const code = ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const out = {};
  new Function("exports","require",code)(out,id=>{
    assert.ok(Object.hasOwn(deps,id),id);
    return deps[id];
  });
  return out;
}

const storage = new Map(), listeners = new Set();
global.localStorage = {
  get length(){return storage.size;},key: i=>[...storage.keys()][i],
  getItem: key=>storage.get(key) ?? null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k),
};
const mutations = {subscribe:f=>listeners.add(f),unsubscribe:f=>listeners.delete(f)};
const dexie = {on:{storagemutated:mutations}};
const rows = new Map(), blobs = new Map(), keys = new Map();
let reads, inspected, writes, scans, serial = 0, winner, deny;
const digest = data=>createHash("sha256").update(data).digest("hex");
const file = data=>new File([data],"same.txt",{type:"text/plain"});
const copy = obj=>structuredClone(obj);
function emit(id) {
  const change={d:1,from:id,to:id};
  for (const f of listeners) f({"idb://test/assets/":change,"idb://test/assets/:dels":change});
}
function insert(asset,blob) {
  rows.set(asset.id,copy(asset));
  blobs.set(asset.id,{id:asset.id,blob});
  if (asset.contentHash) {
    const key=asset.contentHash+":"+asset.size;
    keys.set(key,[...(keys.get(key)??[]),asset.id]);
  }
  emit(asset.id);
}
function seed(id,bytes,extra={}) {
  insert({id,size:Buffer.byteLength(bytes),kind:"document",name:"saved.txt",...extra},file(bytes));
}
function reset() {
  assert.equal(listeners.size,0,"batch leaked a subscription");
  storage.clear(); rows.clear(); blobs.clear(); keys.clear();
  reads=inspected=writes=scans=0;
  deny=winner=undefined;
}
let staged;
const db = {
  name:"test",
  assets:{
    toArray:async()=>{scans++; inspected+=rows.size; return copy([...rows.values()]);},
    count:async()=>rows.size, bulkGet:async ids=>ids.map(id=>copy(rows.get(id))),
    where(index) {
      assert.equal(index,"[contentHash+size]");
      return {equals:([hash,size])=>({primaryKeys:async()=>[...(keys.get(hash+":"+size)??[])]})};
    },
    bulkAdd:async items=>{assert.equal(items.length,1);staged=items[0];},
  },
  blobs:{
    get:async id=>{reads++; return blobs.get(id);},
    bulkGet:async ids=>ids.map(id=>blobs.get(id)),
    bulkAdd:async items=>{
      assert.equal(items.length,1);
      assert.equal(items[0].id,staged.id);
      assert.ok(!rows.has(staged.id));
      if (++writes===deny) throw new DOMException("quota","QuotaExceededError");
      insert(staged,items[0].blob);
    },
  },
  async transaction(mode,a,b,run) {
    assert.equal(mode,"rw"); assert.equal(a,db.assets); assert.equal(b,db.blobs);
    if (winner) {const apply=winner;winner=undefined;apply();}
    dexie.currentTransaction={db,mode:"readwrite",storeNames:["assets","blobs"]};
    try {return await run();} finally {dexie.currentTransaction=undefined;}
  },
};
const deps = {db,createId:prefix=>prefix+(++serial)};
const media = load("mediaRepository",{
  "../../db":deps,dexie:{default:dexie},
  "./archive":{digestBytes:async bytes=>{assert.ok(!dexie.currentTransaction);return digest(bytes);}},
  "./import/metadata":{readCapture:async()=>({timeSource:"unknown"})},
});
const queue = load("import/queue",{"../../../db":deps,"../mediaRepository":media,"./thumbnail":{}});
async function scale() {
  reset();
  for (let i=0;i<2000;i++) seed("s"+i,"old-"+i,{contentHash:digest("old-"+i),byteRevision:1});
  const inputs=Array.from({length:256},(_,i)=>file("new-"+i));
  inputs.push(file("old-82"),file("new-126"));
  const updates=[];
  const now=Date.now;
  // Synchronous, fast storage. Count work rather than compare wall clock on different machines.
  Date.now=()=>123456789;
  let result;
  try { result=await queue.importBatch(inputs,list=>updates.push(list)); }
  finally { Date.now=now; }
  console.log({inputs:inputs.length,scans,inspected,reads,writes,progress:updates.length,
    progressRows:updates.reduce((n,u)=>n+u.length,0)});
  assert.equal(result.length,inputs.length);
  assert.ok(result.slice(0,256).every(r=>r.status==="added"));
  assert.equal(result[256].assetId,"s82");
  assert.equal(result[257].assetId,result[126].assetId);
  assert.equal(rows.size,2256);
  assert.equal(blobs.size,2256);
  assert.equal(reads,2,"only matching candidate blobs must be hashed");
  assert.equal(storage.size,0);
  assert.ok(updates[0].every(r=>r.status==="pending"));
  assert.equal(updates[1].filter(r=>r.assetId).length,1);
  assert.ok(updates.every(u=>u.length===inputs.length));
  assert.deepEqual(updates.at(-1),result);
  assert.equal(scans,1,"one metadata scan per stable batch");
  assert.equal(inspected,2000);
  assert.ok(updates.length<=22,"progress was not coalesced");
}
async function guards() {
  reset();
  seed("old","abc",{captureDay:"1999-09-09"});
  seed("unknown","def",{size:undefined});
  const legacy=await queue.importBatch([file("abc"),file("def"),file("xyz")]);
  assert.deepEqual(legacy.map(r=>r.status),["reused","reused","added"]);
  assert.equal(legacy[0].assetId,"old");
  assert.equal(legacy[1].assetId,"unknown");
  assert.equal(rows.get("old").captureDay,"1999-09-09");
  reset();
  winner=()=>seed("other","shared",{contentHash:digest("shared"),byteRevision:1});
  const [concurrent]=await queue.importBatch([file("shared")]);
  assert.equal(concurrent.assetId,"other");
  assert.equal(rows.size,1);
  reset();
  seed("legacy","old");
  const replaced=await queue.importBatch([file("one"),file("replaced")],list=>{
    if (list[0].assetId && !list[1].assetId) seed("legacy","replaced");
  });
  assert.equal(replaced[1].assetId,"legacy","same-count external legacy update");
  reset();
  // Another tab won twice. Re-read once, then report a conflict rather than
  // silently trusting stale IDs or inserting a duplicate.
  winner=()=>{
    seed("racer1","r1");
    winner=()=>seed("racer2","r2");
  };
  const blocked=await queue.importBatch([file("other"),file("r1")]);
  assert.deepEqual(blocked.map(r=>r.status),["failed","reused"]);
  assert.match(blocked[0].error,/其他页面/);
  assert.equal(blocked[1].assetId,"racer1");
  assert.equal(blobs.size,2);
  reset();
  // A stale hash or missing original must block reuse, never create another original.
  seed("corrupt","wrong",{contentHash:digest("right"),byteRevision:2});
  seed("absent","missing");
  blobs.delete("absent");
  const invalid=await queue.importBatch([file("right"),file("missing")]);
  assert.ok(invalid.every(row=>row.status==="failed"));
  assert.match(invalid[0].error,/摘要/);
  assert.match(invalid[1].error,/缺少原件/);
  assert.equal(writes,0);
  reset();
  const abort=new AbortController();
  const interrupted=await queue.importBatch([file("a"),file("b"),file("c")],list=>{
    if(list[0].assetId) abort.abort();
  },abort.signal);
  assert.deepEqual(interrupted.map(r=>r.status),["added","cancelled","cancelled"]);
  assert.equal(queue.readPendingImports().length,2);
  assert.equal(blobs.size,1);
  reset();
  deny=2;
  const selected=[file("a"),file("bb"),file("ccc")];
  const partial=await queue.importBatch(selected);
  assert.deepEqual(partial.map(r=>r.status),["added","failed","pending"]);
  assert.equal(blobs.size,1);
  assert.equal(queue.readPendingImports().length,2);
  const retried=await queue.importBatch(selected);
  assert.deepEqual(retried.map(r=>r.status),["reused","added","added"]);
  assert.equal(retried[0].assetId,partial[0].assetId);
  assert.equal(blobs.size,3);
  assert.equal(storage.size,0);
  reset();
}
async function slowProgress() {
  const original=Date.now;
  let clock=1000;
  Date.now=()=>clock;
  const states=[];
  try {
    const inputs=[file("one"),file("two"),file("three")];
    const read=inputs[1].arrayBuffer.bind(inputs[1]);
    inputs[1].arrayBuffer=()=>{clock+=105;return read();};
    const result=await queue.importBatch(inputs,progress=>{
      states.push(progress.filter(x=>x.assetId).length);
      progress[0].status="failed"; // callbacks cannot modify stored or later results
    });
    assert.deepEqual(states,[0,1,2,3],"a slow file must publish a progress update");
    assert.ok(result.every(row=>row.status==="added"));
  } finally { Date.now=original; }
  reset();
}
(async()=>{await scale();await guards();await slowProgress();console.log("MEDIA_BATCH_REGRESSION_PASSED");})()
  .catch(error=>{console.error(error);process.exitCode=1;});
