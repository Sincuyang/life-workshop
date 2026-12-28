// T06 uses the same CAS Worker double and real portable transfer adapter as K69.
const assert = require("node:assert/strict");
const { db, schema, sync, storage, configure, remote, snapshot, switchTo, blank, backup, seed } =
  require("./portable-workspace-regression.cjs");
const requests = [];
const worker = global.fetch;
global.fetch = (url, options) => {
  requests.push({url, method:options?.method ?? "GET"});
  return worker(url,options);
};
const baseline = sync.CLOUDFLARE_SYNC_BASELINE_KEY;
async function blocked(error) {
  const before = requests.length, local = snapshot();
  await assert.rejects(sync.syncCloudflare(),error);
  assert.equal(requests.length,before,"no exchange before compatibility checks");
  assert.deepEqual(snapshot(),local,"read failure must not mutate baseline or data");
}

async function verify() {
  configure(false);
  for (const key of schema.memoryNames) {
    await db[key].put({id:"local"});
    await blocked(/尚不支持独立相册/);
    await db[key].clear();
  }
  storage.set(baseline,JSON.stringify({cursor:19,records:{"albums:old":"known","events:missing":"known"}}));
  await blocked(/阻止删除/);
  storage.set(baseline,JSON.stringify({cursor:19,records:{"assets:gone":"known"}}));
  await blocked(/阻止向云端/);
  storage.set(baseline,JSON.stringify({cursor:19,records:{"events:one":"known","events:two":"known"}}));
  await blocked(/整批删除/);
  storage.delete(baseline);
  await db.assets.put({id:"lost"});
  await blocked(/缺少本地素材原件/);
  await db.assets.put({id:"lost",captureDay:"2026-12-28"});
  await blocked(/新版素材字段/);
  await db.assets.clear();
  await db.events.put({id:"a",title:"original"});
  const read = db.events.toArray;
  db.events.toArray = async()=>[];
  await blocked(/未完整读取/);
  db.events.toArray = read;

  assert.equal((await sync.syncCloudflare()).pushed,1);
  const a = snapshot();
  switchTo(blank);
  configure(false);
  await sync.syncCloudflare();
  assert.equal((await db.events.get("a")).title,"original");
  await db.events.delete("a");
  await sync.syncCloudflare();
  assert.equal(remote.at(-1).deleted,true);
  assert.equal(sync.loadCloudflareSyncBaseline().records["events:a"],"deleted");
  switchTo(a);
  await db.events.put({id:"a",title:"offline edit"});
  const before=remote.length;
  const result=await sync.syncCloudflare();
  assert.equal(result.status,"conflict");
  assert.deepEqual(result.conflicts,[{collection:"events",id:"a"}]);
  assert.equal(remote.length,before);
  assert.equal((await db.events.get("a")).title,"offline edit");
  await sync.syncCloudflare("cloud");
  assert.equal(await db.events.get("a"),undefined);
  assert.equal(sync.loadCloudflareSyncBaseline().records["events:a"],"deleted");
  assert.equal((await sync.syncCloudflare()).pushed,0);
  const pos=sync.loadCloudflareSyncBaseline().cursor;
  remote.push({seq:remote.length+1,collection:"albums",id:"unknown",deleted:true,contentHash:"deleted"});
  await assert.rejects(sync.syncCloudflare(),/未支持的集合/);
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,pos);
  assert.equal(requests.at(-1).method,"GET");
  sync.saveCloudflareSyncConfig("https://other.invalid","other");
  assert.equal(storage.has(baseline),false);
  assert.equal(sync.loadCloudflareSyncBaseline().cursor,0);
  switchTo(blank);
  configure(false);
  await seed();
  const input = await backup.createBackup();
  await backup.restoreBackup(input.backup,"replace");
  await blocked(/已覆盖恢复/);
  assert.ok(remote.every(r=>!schema.memoryNames.includes(r.collection) || r.id==="unknown"));
  console.log("T06 PASSED: local-only, partial reads, two clients, offline conflict, tombstones, target switch and restore pause");
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
