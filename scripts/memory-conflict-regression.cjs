// T03/T06/T18. Run: node scripts/memory-conflict-regression.cjs [candidate-root]
// Real sync, backup and usage modules. Both clients, credentials, all storage and all network I/O are synthetic.
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict");
const { createHash, webcrypto } = require("node:crypto");
const { createRequire } = require("node:module");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const fixture = path.join(root, "scripts/portable-workspace-regression.cjs");
const source = fs.readFileSync(fixture, "utf8");
const projectRequire = createRequire(fixture);
const hash = value => createHash("sha256").update(value).digest("hex");
const origin = "https://mock.invalid", second = "https://next.invalid";

// Reuse the K69 in-memory tables and module loader, with independent localStorage, DB, auth,
// activeSync promises and transfer locks. Never expose the host's fetch or browser credentials.
function client(server, name) {
  const ctx = vm.createContext({
    module: {}, Error, Blob, Response, URL, crypto: webcrypto, TextEncoder, structuredClone, btoa, atob,
    require: id => id === "node:fs" ? {
      readFileSync: (file, encoding) => fs.readFileSync(path.resolve(root, file), encoding),
    } : projectRequire(id),
  });
  ctx.global = ctx;
  vm.runInContext(source, ctx, { filename: fixture });
  const c = ctx.module.exports;
  c.usage = vm.runInContext("load('lib/memory/usage', {'../../db':deps,'../assetUsage':load('lib/assetUsage')})", ctx);
  c.local = ctx.localStorage;
  c.name = name;
  c.requests = [];
  c.server = server;
  ctx.fetch = (url, init) => c.server.exchange(c, url, init);
  c.configure(false);
  c.run = (...args) => c.sync.syncCloudflare(...args);
  c.baseline = () => c.storage.get(c.sync.CLOUDFLARE_SYNC_BASELINE_KEY);
  c.writes = () => c.requests.filter(r => r.method !== "GET");
  return c;
}

// Mirrors the Worker's per-record CAS, immutable blob URLs, tombstone marker and pull cursor.
// Deliberately allows external pages and stale responses for compatibility/corruption drills.
function worker(endpoint = origin) {
  const log = [], files = new Map();
  const latest = (collection, id) => log.findLast(r => r.collection === collection && r.id === id);
  function append(collection, id, row, blobHash = null) {
    const payload = row === null ? null : JSON.stringify(row);
    log.push({ seq: log.length + 1, collection, id, payload, blobHash, deleted: row === null,
      contentHash: row === null ? "deleted" : hash(payload) });
  }
  async function exchange(c, url, { method = "GET", headers, body, cache, redirect }) {
    const u = new URL(url);
    assert.ok([origin, second].includes(u.origin));
    const req = { method, origin: u.origin, path: u.pathname, since: Number(u.searchParams.get("since")) };
    c.requests.push(req);
    if (c.offline) throw Error("offline");
    if (c.before && req.path!=="/v2/status") await c.before(req);
    assert.equal(headers.Authorization, "Bearer mock-token");
    assert.equal(cache,"no-store");
    assert.equal(redirect,"error");
    assert.equal(u.origin, endpoint, "secondary target must use its own isolated worker");
    if (u.pathname === "/v2/status") {
      assert.equal(method,"GET");
      assert.equal(body,undefined);
      assert.equal(u.search,"");
      const status={ok:true,cursor:log.length,records:log.length,blobs:files.size,protocolVersion:2, capabilities:{eventPolicy:1,legacyBlocked:true}, serverTime:new Date().toISOString()};
      return c.server.status ? c.server.status(status) : Response.json(status);
    }
    if (u.pathname.startsWith("/v2/blob/")) {
      const key = u.pathname.slice("/v2/blob/".length);
      if (method === "PUT") {
        assert.equal(hash(Buffer.from(await body.arrayBuffer())), key);
        const receipt={ok:true,sha256:key,size:body.size};
        if (c.rejectPut) return c.rejectPut(receipt);
        files.set(key, body);
        return Response.json(receipt);
      }
      assert.equal(method, "GET");
      if (!files.has(key)) return new Response("not_found", { status: 404 });
      return new Response(c.corrupt ? new Blob(["bad"], { type: "image/png" }) : files.get(key));
    }
    assert.equal(u.pathname, "/v2/changes");
    if (method === "GET") {
      const changes = log.slice(req.since, req.since + Math.min(200, c.limit || 200));
      const cursor = changes.at(-1)?.seq ?? req.since;
      return Response.json({ changes, cursor, hasMore: cursor < log.length });
    }
    assert.equal(method, "POST");
    const batch=JSON.parse(body).changes;
    if (c.rejectPost) return c.rejectPost(batch.length);
    const accepted = [];
    for (const change of batch) {
      const { collection, id, payload, deleted, baseHash, blobHash } = change;
      const old = latest(collection, id), digest = deleted ? "deleted" : hash(payload);
      if (old?.contentHash === digest && old.blobHash === blobHash) continue;
      if ((old?.contentHash ?? null) !== baseHash)
        return Response.json({ conflicts: [{ collection, id }] }, { status: 409 });
      if (collection==="events" && old && !old.deleted && !deleted) {
        const previous=JSON.parse(old.payload), next=JSON.parse(payload);
        if (["agendaPreference","archivePolicy","occurrenceStatus"].some(k=>k in previous && !(k in next)))
          return Response.json({error:"event_policy_required"},{status:400});
      }
      accepted.push({ collection, id, payload, deleted, blobHash, contentHash: digest });
    }
    for (const row of accepted) log.push({ ...row, seq: log.length + 1 });
    return Response.json({ accepted: accepted.length, cursor: log.length });
  }
  return { log, files, latest, append, exchange };
}

function pair() {
  const cloud = worker();
  return { cloud, a: client(cloud, "A"), b: client(cloud, "B") };
}
const file = "asset";
async function putFile(c, text = "one", rev = "1") {
  await c.db.assets.put({ id: file, kind: "image", type: "image/png", size: text.length, updatedAt: rev });
  await swapBytes(c, text);
}
const swapBytes = (c, text) => c.db.blobs.put({ id: file, blob: new Blob([text], { type: "image/png" }) });
const bytes = async c => (await c.db.blobs.get(file))?.blob.text();
async function synced(c, ...args) {
  const result = await c.run(...args);
  assert.equal(result.status, "synced");
  return result;
}
async function stop(c, reason, ...args) {
  const baseline = c.baseline(), writes = c.writes().length;
  let result, error;
  try { result = await c.run(...args); }
  catch (e) { error = e; }
  if (error) assert.match(error.message, reason);
  else {
    assert.equal(result?.status, "conflict", "unsafe sync reported success");
    assert.ok(result.conflicts.length);
  }
  assert.equal(c.baseline(), baseline, "unresolved sync advanced its baseline");
  assert.equal(c.writes().length, writes, "unsafe sync sent data");
}

const checks = [];
const check = (name, run) => checks.push({ name, run });
check("first pull with matching metadata and distinct bytes must stop before uploading", async () => {
  const { a, b, cloud } = pair();
  await putFile(a); await synced(a);
  await putFile(b, "two");
  assert.deepEqual(await a.db.assets.get(file), await b.db.assets.get(file));
  await stop(b, /原件|素材|字节|摘要|校验|冲突/);
  assert.equal(b.baseline(), undefined);
  assert.equal(await bytes(b), "two");
  assert.equal(cloud.files.size, 1);
  assert.ok(cloud.files.has(hash("one")));
});

check("first upload pairs metadata and bytes from the same read transaction", async () => {
  const { a, b, cloud } = pair();
  await putFile(a);
  const old = await a.db.assets.get(file);
  const next = { ...old, updatedAt: "2", byteRevision: 1, contentHash: hash("two") };
  const transaction = a.db.transaction.bind(a.db);
  let replaced = false;
  a.db.transaction = async (mode, tables, fn) => {
    const result = await transaction(mode, tables, fn);
    if (mode === "r" && !replaced) {
      // Another tab commits a same-size replacement after the first snapshot closes.
      assert.deepEqual(await a.db.assets.get(file), old);
      assert.equal(await bytes(a), "one");
      assert.equal(a.requests.length, 0);
      await transaction("rw", ["assets", "blobs"], async () => {
        await a.db.assets.put(next);
        await swapBytes(a, "two");
      });
      replaced = true;
    }
    return result;
  };
  assert.equal((await synced(a)).uploadedBlobs, 1);
  assert.ok(replaced, "concurrent replacement did not run");
  assert.equal((await synced(b)).downloadedBlobs, 1);
  assert.deepEqual(await b.db.assets.get(file), old);
  assert.equal(await bytes(b), "one", "legacy metadata was paired with a newer original");
  assert.deepEqual([...cloud.files.keys()], [hash("one")]);
  assert.equal(cloud.latest("assets", file).blobHash, hash("one"));
  assert.equal(a.sync.loadCloudflareSyncBaseline().blobs[file], hash("one"));
  const baseline = a.baseline(), requests = a.requests.length;
  await assert.rejects(a.run(), /新版素材字段/);
  assert.equal(a.requests.length, requests);
  assert.equal(a.baseline(), baseline);
  assert.deepEqual(await a.db.assets.get(file), next);
  assert.equal(await bytes(a), "two");
});

check("confirmed legacy remote file replacement, no echoes or duplicate upload", async () => {
  const { a, b, cloud } = pair();
  await putFile(a); await synced(a); await synced(b);
  assert.equal(await bytes(b), "one");
  await putFile(a, "two", "2");
  const upload = await synced(a);
  assert.equal(upload.uploadedBlobs, 1);
  assert.equal(upload.pushed, 1);
  const download = await synced(b);
  assert.equal(download.downloadedBlobs, 1);
  assert.equal(download.pulled, 1);
  assert.equal(await bytes(b), "two");
  assert.equal(b.sync.loadCloudflareSyncBaseline().blobs[file], hash("two"));
  assert.equal((await synced(b)).pushed, 0);
  assert.equal(b.writes().length, 0);
  assert.equal(cloud.log.length, 2);
});

check("reject corrupt same-sized download", async () => {
  const { a, b } = pair();
  await putFile(a); await synced(a);
  b.corrupt = true;
  await stop(b, /原件|素材|字节|摘要|校验/);
  assert.equal(await b.db.assets.count(), 0);
  assert.equal(await bytes(b), undefined);
  b.corrupt = false;
  assert.equal((await synced(b)).downloadedBlobs, 1);
  assert.equal(await bytes(b), "one");
});

check("legacy local bytes changed under the same metadata", async () => {
  const { a, b } = pair();
  await putFile(a); await synced(a); await synced(b);
  await swapBytes(b, "two");
  await stop(b, /原件|素材|字节|摘要|校验/);
  assert.equal(await bytes(b), "two");
  assert.equal(await bytes(a), "one");
});

check("a second tab replaces only bytes while the remote file is downloading", async () => {
  const { a, b } = pair();
  await putFile(a); await synced(a); await synced(b);
  await putFile(a, "two", "2"); await synced(a);
  b.before = async req => {
    if (req.path.startsWith("/v2/blob/")) await swapBytes(b, "new");
  };
  await stop(b, /原件|素材|字节|摘要|校验|变化/);
  assert.equal(await bytes(b), "new");
  assert.equal((await b.db.assets.get(file)).updatedAt, "1");
});

check("legacy remote with unchanged row hash and different file", async () => {
  const { a, b, cloud } = pair();
  await putFile(a); await synced(a); await synced(b);
  const old = cloud.latest("assets", file);
  cloud.files.set(hash("two"), new Blob(["two"], { type: "image/png" }));
  cloud.append("assets", file, JSON.parse(old.payload), hash("two"));
  await stop(b, /原件|素材|字节|摘要|校验|冲突/);
  assert.equal(await bytes(b), "one");
});

const row = title => ({ id: "event", title, workspaceId: "w", collectionId: "c" });
const title = async c => (await c.db.events.get("event"))?.title;
const authorized = c => c.sync.loadCloudflareSyncConfig().portableScope;
const syncCursor = c => c.sync.loadCloudflareSyncBaseline().cursor;

check("event policies fail closed on old sync clients, inbound and outbound", async () => {
  for(const policy of [{archivePolicy:"hidden"},{agendaPreference:"exclude"},{occurrenceStatus:"cancelled"}]) {
    const {a,b,cloud}=pair();
    // A deployed v1 Worker has the legacy status shape and no v2 capability.
    cloud.status = ({ok,cursor,records,blobs,serverTime})=>Response.json({ok,cursor,records,blobs,serverTime});
    const item={...row("protected"),...policy};
    await a.db.events.put(item);
    await stop(a,/近期安排和回忆归档/);
    assert.equal(await title(a),"protected");
    cloud.append("events","event",item);
    await stop(b,/近期安排和回忆归档/);
    assert.equal(await title(b),undefined);
    for (const c of [a,b]) assert.deepEqual(c.requests.map(r=>[r.method,r.path]),[["GET","/v2/status"]]);
    assert.deepEqual(await a.db.events.get("event"),item);
    assert.deepEqual(JSON.parse(cloud.latest("events","event").payload),item);
  }
});

const policyRow = title => ({ ...row(title), date:"2025-04-17", agendaPreference:"exclude",
  archivePolicy:"hidden", occurrenceStatus:"cancelled" });
check("v2 both directions preserve event policy and never confirm unmarked records", async () => {
  const {a,b,cloud}=pair();
  const initial=policyRow("hidden");
  const legacy={...row("old"),id:"legacy"};
  await a.db.events.put(initial); await a.db.events.put(legacy);
  assert.equal((await synced(a)).pushed,2);
  assert.deepEqual(a.requests.map(r=>[r.method,r.path]),[
    ["GET","/v2/status"],["GET","/v2/changes"],["POST","/v2/changes"]]);
  assert.equal((await synced(b)).pulled,2);
  assert.deepEqual(await b.db.events.get("event"),initial);
  assert.deepEqual(await b.db.events.get("legacy"),legacy);
  const edited={...initial,title:"confirmed",agendaPreference:"include",archivePolicy:"memory",occurrenceStatus:"occurred"};
  await b.db.events.put(edited);
  assert.equal((await synced(b)).pushed,1);
  assert.deepEqual(JSON.parse(cloud.latest("events","event").payload),edited);
  assert.equal((await synced(a)).pulled,1);
  assert.deepEqual(await a.db.events.get("event"),edited);
  assert.equal((await synced(b)).pushed,0);
  assert.equal(cloud.log.length,3);
  assert.deepEqual(a.requests.filter(r=>r.path==="/v2/status").map(r=>r.method),["GET","GET"]);
  assert.deepEqual(b.requests.filter(r=>r.path==="/v2/status").map(r=>r.method),["GET","GET","GET"]);
});

check("v2 capability is required on every run, including retry with an existing baseline", async () => {
  const {a,b,cloud}=pair();
  await a.db.events.put(policyRow("original")); await synced(a); await synced(b);
  await a.db.events.put(policyRow("upstream")); await synced(a);
  await b.db.events.put({id:"local",title:"keep"});
  await putFile(b);
  const initial = b.baseline(), previousLog=structuredClone(cloud.log);
  for(const status of [
    ()=>new Response("not_found",{status:404}),
    ()=>new Response(null,{status:405}),
    ()=>new Response(null,{status:426}),
    ()=>new Response("<html>unsupported</html>"),
    ()=>Response.json(null),
    s=>Response.json({...s,ok:false}),
    s=>Response.json({...s,protocolVersion:"2"}),
    s=>Response.json({...s,capabilities:null}),
    s=>Response.json({...s,capabilities:{eventPolicy:1}}),
    s=>Response.json({...s,capabilities:{eventPolicy:1,legacyBlocked:false}}),
    s=>Response.json({...s,capabilities:{eventPolicy:"1",legacyBlocked:true}}),
  ]) {
    cloud.status=status;
    const sent=b.requests.length;
    await assert.rejects(b.run("local"),/近期安排和回忆归档/);
    assert.deepEqual(b.requests.slice(sent).map(r=>[r.method,r.path]),[["GET","/v2/status"]]);
    assert.equal(b.baseline(),initial);
    assert.equal(await title(b),"original");
    assert.equal((await b.db.events.get("local")).title,"keep");
    assert.equal(await bytes(b),"one");
    assert.deepEqual(cloud.log,previousLog);
    assert.equal(cloud.files.size,0);
  }
  delete cloud.status;
  const recovered=await synced(b);
  assert.equal(recovered.pulled,1);
  assert.equal(recovered.uploadedBlobs,1);
  assert.equal(await title(b),"upstream");
});

check("failed v2 handshake keeps authentication and rate-limit handling",async()=>{
  const {a,cloud}=pair();
  await a.db.events.put(policyRow("safe"));
  cloud.status=()=>Response.json({error:"unauthorized"},{status:401});
  await assert.rejects(a.run(),/unauthorized/);
  cloud.status=()=>new Response("slow down",{status:429,headers:{"Retry-After":"7200"}});
  const earliest=Date.now()+7200000;
  await assert.rejects(a.run(),/Cloudflare 已限流/);
  assert.ok(Number(a.storage.get("life-workshop:auto-sync-after"))>=earliest);
  assert.deepEqual(a.requests.map(r=>r.path),["/v2/status","/v2/status"]);
  assert.equal(a.baseline(),undefined);
  assert.equal(cloud.log.length,0);
});

check("remote policy is checked for identity, integrity and data loss without a conflict",async()=>{
  const {a,b,cloud}=pair();
  const original=policyRow("confirmed");
  await a.db.events.put(original); await synced(a); await synced(b);
  const baseline=b.baseline();
  cloud.append("events","event",row("stripped"));
  await assert.rejects(b.run(),/丢失事件策略/);
  cloud.append("events","event",{...original,id:"mismatch"});
  await assert.rejects(b.run(),/编号与内容不一致/);
  cloud.append("events","event",original);
  cloud.latest("events","event").payload=JSON.stringify({...original,archivePolicy:"memory"});
  await assert.rejects(b.run(),/云端事件摘要校验失败/);
  assert.deepEqual(await b.db.events.get("event"),original);
  assert.equal(b.baseline(),baseline);
  assert.equal(b.writes().length,0);
});

check("malformed event policy never uploads, applies, or advances a baseline", async () => {
  const {a,b,cloud}=pair();
  for(const patch of [{agendaPreference:false},{archivePolicy:null},{occurrenceStatus:"done"},{archivePolicy:["hidden"]}]) {
    const malformed={...policyRow("bad"),...patch};
    await a.db.events.put(malformed);
    await assert.rejects(a.run(),/事件策略无效/);
    assert.equal(a.requests.length,0);
    assert.equal(a.baseline(),undefined);
    assert.deepEqual(await a.db.events.get("event"),malformed);
    cloud.append("events","event",malformed);
    const before=b.requests.length;
    await assert.rejects(b.run("local"),/事件策略无效/);
    assert.deepEqual(b.requests.slice(before).map(r=>r.path),["/v2/status","/v2/changes"]);
    assert.equal(b.writes().length,0);
    assert.equal(await title(b),undefined);
    assert.equal(b.baseline(),undefined);
  }
});

check("an explicit local or cloud resolution cannot erase any event policy field", async () => {
  const {a,b,cloud}=pair();
  const original=policyRow("protected");
  for (const k of ["archivePolicy","occurrenceStatus","agendaPreference"]) {
    const stripped={...original,title:"old edit"};
    delete stripped[k];
    await a.db.events.put(original);
    cloud.append("events","event",stripped);
    await assert.rejects(a.run("cloud"),/丢失事件策略/);
    assert.deepEqual(await a.db.events.get("event"),original);
    await b.db.events.put(stripped);
    cloud.append("events","event",original);
    await assert.rejects(b.run("local"),/丢失事件策略/);
    assert.deepEqual(await b.db.events.get("event"),stripped);
    assert.deepEqual(JSON.parse(cloud.latest("events","event").payload),original);
    for(const c of [a,b]){
      assert.equal(c.writes().length,0);
      assert.equal(c.baseline(),undefined);
    }
  }
});

check("no pull delta: stale local writer cannot clear policies with an otherwise valid CAS",async()=>{
  const {a,b,cloud}=pair();
  const original=policyRow("protected");
  await a.db.events.put(original); await synced(a); await synced(b);
  const baseline=b.baseline(), before=b.requests.length;
  assert.equal(syncCursor(b),cloud.log.length);
  const stripped=row("unaware client");
  await b.db.events.put(stripped);
  await assert.rejects(b.run("local"),/丢失事件策略/);
  assert.deepEqual(b.requests.slice(before).map(r=>[r.method,r.path]),[
    ["GET","/v2/status"],["GET","/v2/changes"],["POST","/v2/changes"]]);
  assert.equal(b.baseline(),baseline);
  assert.equal(cloud.log.length,1);
  assert.deepEqual(JSON.parse(cloud.latest("events","event").payload),original);
  assert.deepEqual(await b.db.events.get("event"),stripped);
});

// A request may reach an older service after a successful status handshake.
// HTTP 200 alone does not prove that the original or its event was stored.
const legacyOk = () => Response.json({ok:true,service:"life-workshop-cloudflare-sync"});
for (const method of ["PUT","POST"]) {
  check("upload receipt: invalid " + method + " response stops before later writes and keeps the baseline", async () => {
    const {a,b,cloud}=pair();
    await a.db.events.put({...row("anchor"),id:"anchor"});
    await synced(a); await synced(a);
    const baseline=a.baseline(), previousLog=structuredClone(cloud.log);
    assert.ok(baseline && syncCursor(a)===1);
    const item={...policyRow("confirmed"),coverAssetId:file};
    await a.db.events.put(item);
    await putFile(a);
    // 101 records force a second POST if the client accepts the bad first receipt.
    if (method==="POST") for (let i=0;i<99;i++)
      await a.db.events.put({...row("extra"),id:"extra-"+i});
    const invalid=method==="PUT" ? [
      legacyOk, ()=>new Response("not json"),
      ({sha256,size})=>Response.json({sha256,size}),
      r=>Response.json({...r,ok:false}),
      r=>Response.json({...r,ok:"true"}),
      ({ok,size})=>Response.json({ok,size}),
      ({ok,sha256})=>Response.json({ok,sha256}),
      r=>Response.json({...r,sha256:hash("two")}),
      r=>Response.json({...r,size:r.size+1}),
      r=>Response.json({...r,size:String(r.size)}),
    ] : [
      legacyOk, ()=>new Response("not json"),
      ()=>Response.json({cursor:1}),
      ()=>Response.json({accepted:1}),
      ...[-1,0.5,"1",null,Number.MAX_SAFE_INTEGER+1].map(accepted=>()=>Response.json({accepted,cursor:150})),
      count=>Response.json({accepted:count+1,cursor:150}),
      // One row has been pulled already. An insert must advance beyond it.
      ()=>Response.json({accepted:1,cursor:1}),
      ()=>Response.json({accepted:0,cursor:0}),
      ...[-1,0.5,"1",null,Number.MAX_SAFE_INTEGER+1].map(cursor=>()=>Response.json({accepted:1,cursor})),
    ];
    const inject=method==="PUT"?"rejectPut":"rejectPost";
    for (const [i,respond] of invalid.entries()) {
      a[inject]=respond;
      const start=a.requests.length;
      await assert.rejects(a.run(),/回执/,method+" case "+i);
      const expected=[["GET","/v2/status"],["GET","/v2/changes"],["PUT","/v2/blob/"+hash("one")]];
      if (method==="POST") expected.push(["POST","/v2/changes"]);
      assert.deepEqual(a.requests.slice(start).map(r=>[r.method,r.path]),expected);
      assert.equal(a.baseline(),baseline);
      assert.deepEqual(cloud.log,previousLog);
      assert.equal(cloud.files.size,method==="PUT"?0:1);
      assert.deepEqual(await a.db.events.get("event"),item);
      assert.equal(await bytes(a),"one");
    }
    delete a[inject];
    const retry=await synced(a);
    assert.equal(retry.uploadedBlobs,1);
    assert.equal(retry.pushed,method==="PUT"?2:101);
    assert.deepEqual(JSON.parse(cloud.latest("events","event").payload),item);
    assert.equal(cloud.latest("assets",file).blobHash,hash("one"));
    assert.equal(await cloud.files.get(hash("one")).text(),"one");
    await synced(b);
    assert.deepEqual(await b.db.events.get("event"),item);
    assert.equal(await bytes(b),"one");
  });
}

check("upload receipt: retry after a committed POST with a lost receipt accepts zero without duplication",async()=>{
  const {a,b,cloud}=pair();
  const item={...policyRow("kept"),coverAssetId:file};
  await a.db.events.put(item); await putFile(a);
  const receipts=[], exchange=cloud.exchange, baseline=a.baseline();
  cloud.exchange=async(c,url,init)=>{
    const response=await exchange(c,url,init);
    if(init.method!=="POST")return response;
    receipts.push(await response.clone().json());
    // The first request committed successfully. Only its response body is lost.
    return receipts.length===1 ? new Response(null,{status:200}) : response;
  };
  await assert.rejects(a.run(),/回执/);
  assert.equal(a.baseline(),baseline);
  assert.deepEqual(receipts,[{accepted:2,cursor:2}]);
  assert.equal(cloud.log.length,2);
  const committed=structuredClone(cloud.log);
  assert.equal((await synced(a)).pushed,0);
  assert.deepEqual(receipts,[{accepted:2,cursor:2},{accepted:0,cursor:2}]);
  assert.deepEqual(cloud.log,committed);
  assert.equal(syncCursor(a),2);
  assert.equal(cloud.files.size,1);
  await synced(b);
  assert.deepEqual(await b.db.events.get("event"),item);
  assert.equal(await bytes(b),"one");
});

check("isolated clients, offline rejoin after deletion, tombstone prevents replay", async () => {
  const { a, b, cloud } = pair();
  await a.db.events.put(row("base"));
  const first = a.run();
  assert.equal(a.run(), first, "simultaneous clicks must share one request");
  assert.equal((await first).pushed, 1);
  assert.equal(await title(b), undefined);
  assert.equal((await synced(b)).pulled, 1);
  b.offline = true;
  await b.db.events.put(row("offline"));
  await stop(b, /offline/);
  await a.db.events.delete("event");
  await synced(a);
  assert.equal(cloud.latest("events", "event").deleted, true);
  b.offline = false;
  const cursor = syncCursor(b), writes = b.writes().length;
  const conflict = await b.run();
  assert.equal(conflict.status, "conflict");
  assert.deepEqual(Array.from(conflict.conflicts, c => c.collection + ":" + c.id), ["events:event"]);
  assert.equal(syncCursor(b), cursor);
  assert.equal(b.writes().length, writes);
  assert.equal(await title(b), "offline");
  await synced(b, "cloud");
  assert.equal(await title(b), undefined);
  assert.equal(b.sync.loadCloudflareSyncBaseline().records["events:event"], "deleted");
  assert.equal((await synced(b)).pushed, 0);
  assert.equal(cloud.log.length, 2);
});

check("two real sync instances race after GET, 409 and explicit local reconciliation", async () => {
  const { a, b, cloud } = pair();
  await a.db.events.put(row("base")); await synced(a); await synced(b);
  await a.db.events.put(row("A"));
  await b.db.events.put(row("B"));
  const cursor = syncCursor(b);
  b.before = async req => {
    if (req.method === "POST") { b.before = null; await synced(a); }
  };
  const conflict = await b.run();
  assert.equal(conflict.status, "conflict");
  assert.equal(conflict.conflicts[0].id, "event");
  assert.equal(syncCursor(b), cursor);
  assert.equal(await title(b), "B");
  assert.equal(JSON.parse(cloud.latest("events", "event").payload).title, "A");
  assert.equal((await b.run()).status, "conflict");
  assert.equal((await synced(b, "local")).pushed, 1);
  assert.equal((await synced(a)).pulled, 1);
  assert.equal(await title(a), "B");
  assert.equal(cloud.log.length, 3);
});

check("late local record change rolls back earlier remote writes, then retry converges", async () => {
  const { a, b } = pair();
  await a.db.events.put(row("base")); await synced(a); await synced(b);
  await a.db.collections.put({ id: "c", workspaceId: "w" });
  await a.db.events.put(row("remote")); await synced(a);
  b.before = async () => { b.before = null; await b.db.events.put(row("tab")); };
  await stop(b, /本地记录发生变化/);
  assert.equal(await title(b), "tab");
  assert.equal(await b.db.collections.count(), 0);
  assert.equal((await b.run()).status, "conflict");
  await synced(b, "cloud");
  assert.equal(await title(b), "remote");
  assert.equal(await b.db.collections.count(), 1);
});

check("offline owner, new references, stale replacement confirmation and unreadable reference table", async () => {
  const { a, b } = pair();
  await putFile(a); await synced(a); await synced(b);
  b.offline = true;
  assert.equal(await b.usage.removeUnusedOriginal(file), false);
  b.storage.delete(b.sync.CLOUDFLARE_SYNC_CONFIG_KEY);
  assert.ok(b.baseline());
  assert.equal(await b.usage.removeUnusedOriginal(file), false);
  const local = client(worker(), "local-only");
  local.sync.clearCloudflareSyncConfig();
  await putFile(local);
  const staleSources = (await local.usage.queryAssetUsage(file)).sources;
  await local.db.events.put(row("new owner"));
  await local.db.assetRefs.put({ id: "ref", assetId: file, eventId: "event" });
  await assert.rejects(local.usage.withConfirmedUsage(file, staleSources, () => swapBytes(local, "bad")), /使用位置已变动/);
  assert.equal(await local.usage.removeUnusedOriginal(file), false);
  await local.db.assetRefs.delete("ref");
  const read = local.db.albumAssets.toArray;
  local.db.albumAssets.toArray = async () => { throw Error("incomplete reference read"); };
  await assert.rejects(local.usage.removeUnusedOriginal(file), /incomplete reference read/);
  local.db.albumAssets.toArray = read;
  assert.equal(await bytes(local), "one");
  assert.equal(await bytes(b), "one");
  assert.equal(await local.usage.removeUnusedOriginal(file), true);
  assert.equal(await bytes(local), undefined);
});

check("offline old-client original deletion blocked both ways", async () => {
  const { a, b, cloud } = pair();
  await putFile(a); await synced(a); await synced(b);
  await a.db.assets.delete(file); await a.db.blobs.delete(file);
  const sent = a.requests.length;
  await stop(a, /阻止向云端/);
  assert.equal(a.requests.length, sent);
  cloud.append("assets", file, null);
  await stop(b, /保留本地素材/);
  assert.equal(await bytes(b), "one");
  assert.equal(await b.db.assets.count(), 1);
});

check("normal replacement in another tab during pull preserves the new revision", async () => {
  const { a, b } = pair();
  await putFile(a); await synced(a); await synced(b);
  await putFile(a, "two", "2"); await synced(a);
  b.before = async req => {
    if (!req.path.startsWith("/v2/blob/")) return;
    await putFile(b, "new", "3");
    await b.db.assets.put({ ...await b.db.assets.get(file), byteRevision: 3, contentHash: hash("new") });
  };
  await stop(b, /变化|原件|素材/);
  assert.equal(await bytes(b), "new");
  assert.equal((await b.db.assets.get(file)).byteRevision, 3);
  await stop(b, /新版素材字段/);
});

check("old cache opt-out, explicit grant, target and credential switches", async () => {
  const { a, b, cloud } = pair();
  await a.seed(); await synced(a);
  const prefix = "lifeWorkshop.transfer.v1.";
  const recipe = cloud.log.find(r => r.id.startsWith(prefix + "lifeWorkshop.creativeRecipes.v1."));
  assert.ok(recipe);
  const key = recipe.id.slice(prefix.length);
  await b.db.settings.put(JSON.parse(recipe.payload)); // older client cached an unsupported envelope
  await synced(b);
  assert.equal(b.storage.has(key), false);
  assert.equal(b.writes().length, 0);
  b.configure(true);
  await synced(b);
  assert.ok(b.storage.has(key));
  assert.equal(await b.db.settings.get(recipe.id), undefined);
  assert.ok(authorized(b));
  const next = worker(second);
  b.sync.saveCloudflareSyncConfig(second, "mock-token");
  b.server = next;
  assert.equal(authorized(b), undefined);
  assert.equal(b.baseline(), undefined);
  await synced(b);
  assert.ok(next.log.length > 0);
  assert.ok(next.log.every(r => !r.id.startsWith(prefix) && !r.deleted), "extensions require a new grant");
  assert.equal(b.requests.find(r => r.origin === second && r.path==="/v2/changes").since, 0);
  b.sync.saveCloudflareSyncConfig(second, "changed");
  assert.equal(b.baseline(), undefined);
  assert.equal(b.sync.loadLastCloudflareSyncResult(), null);
  assert.equal(authorized(b), undefined);
});

check("grant revoked by another tab while pulling blocks uploads and activation", async () => {
  const { a, b } = pair();
  await a.seed(); await synced(a);
  b.configure(true); await b.db.events.put({ id: "local" });
  b.before = async () => {
    b.before = null;
    const key = b.sync.CLOUDFLARE_SYNC_CONFIG_KEY;
    const config = JSON.parse(b.storage.get(key));
    delete config.portableScope;
    b.storage.set(key, JSON.stringify(config));
  };
  await stop(b, /授权已更改/);
  assert.equal(await b.db.exploreThemes.count(), 0);
  assert.equal(await b.db.events.count(), 1);
});

check("restore pauses until explicit acknowledgment and retains pause through conflicts", async () => {
  const { a, b, cloud } = pair();
  await a.db.workspaces.put({ id: "w", name: "synthetic" });
  await a.db.collections.put({ id: "c", workspaceId: "w" });
  await a.db.events.put(row("before")); await synced(a); await synced(b);
  const initial = (await a.backup.createBackup()).backup;
  await b.db.events.put(row("after")); await synced(b);
  await a.backup.restoreBackup(initial, "replace");
  const sent = a.requests.length;
  assert.equal(a.baseline(), undefined);
  await stop(a, /已覆盖恢复/);
  assert.equal(a.requests.length, sent);
  assert.equal((await a.run(undefined, true)).status, "conflict");
  await stop(a, /已覆盖恢复/);
  await synced(a, "cloud", true);
  assert.equal(await title(a), "after");
  assert.equal((await synced(a)).pushed, 0);
  assert.ok(cloud.log.every(r => !r.deleted));
});

check("unsupported local memory collections and fields never leave the client", async () => {
  const { a } = pair();
  await a.db.events.put(row("unsent"));
  for (const key of a.schema.memoryNames) {
    await a.db[key].put({ id: "removed", removedAt: "2024-01-01" });
    await stop(a, /不支持独立相册/);
    await a.db[key].clear();
  }
  await a.db.assetRefs.put({ id: "attachment", directKey: ["event", file] });
  await stop(a, /新版素材字段/);
  await a.db.assetRefs.clear();
  await putFile(a);
  await a.db.assets.put({ ...await a.db.assets.get(file), captureRevision: 1 });
  await stop(a, /新版素材字段/);
  assert.equal(a.requests.length, 0);
  assert.equal(a.sync.loadLastCloudflareSyncResult(), null);
});

// A legacy client can re-enter sync("local") after a conflict. That decision
// must not grant permission to overwrite fields the client cannot represent.
for (const collection of ["assets", "assetRefs"]) {
  check("keep-local must not erase new fields in " + collection, async () => {
    const { a, b, cloud } = pair();
    const id = collection === "assets" ? file : "link";
    await putFile(a);
    await a.db.events.put(row("initial"));
    await a.db.assetRefs.put({ id: "link", eventId: "event", assetId: file });
    await synced(a); await synced(b);
    const base = await b.db[collection].get(id);
    if (collection === "assets") await putFile(b, "two", "local");
    else await b.db.assetRefs.delete(id);
    const local = await b.db[collection].get(id);
    const upstream = collection === "assets"
      ? { ...base, captureDay: "2024-01-01", captureRevision: 2 }
      : { ...base, directKey: ["event", file], sortKey: "1" };
    cloud.append(collection, id, upstream, collection === "assets" ? hash("one") : null);
    const previousLog = structuredClone(cloud.log);
    const baseline = b.baseline();
    const before = b.writes().length;
    await stop(b, /新版素材字段/);
    await stop(b, /新版素材字段/, "local");
    await stop(b, /新版素材字段/, "cloud");
    assert.equal(b.writes().length, before);
    assert.equal(b.baseline(), baseline);
    assert.deepEqual(cloud.log, previousLog);
    assert.deepEqual(JSON.parse(cloud.latest(collection, id).payload), upstream);
    assert.deepEqual(await b.db[collection].get(id), local);
    assert.equal(await bytes(b), collection === "assets" ? "two" : "one");
    assert.equal(cloud.files.size, 1);
  });
}

// A digest authenticates the downloaded bytes, not their association with the
// metadata row. The archive reader rejects a size mismatch after import.
check("local truncated original must not be uploaded", async () => {
  const { b, cloud } = pair();
  await putFile(b);
  await swapBytes(b, "on");
  await stop(b, /原件|素材|字节|大小|校验/);
  assert.equal(await bytes(b), "on");
  assert.equal((await b.db.assets.get(file)).size, 3);
  assert.equal(cloud.files.size, 0);
  assert.equal(cloud.log.length, 0);
});

for (const reuse of [false, true]) {
  check("size mismatch cannot replace a valid original: " + (reuse ? "reuse" : "download"), async () => {
    const { a, b, cloud } = pair();
    await putFile(a); await synced(a); await synced(b);
    const current = await b.db.assets.get(file);
    const replacement = reuse ? "one" : "ok";
    if (!reuse) cloud.files.set(hash(replacement), new Blob([replacement], { type: current.type }));
    cloud.append("assets", file, { ...current, size: 4, updatedAt: "2" }, hash(replacement));
    await stop(b, /原件|素材|大小|字节|校验/);
    assert.equal(await bytes(b), "one");
    assert.deepEqual(await b.db.assets.get(file), current);
  });
}

check("legacy asset with omitted size remains readable", async () => {
  const { a, b } = pair();
  await putFile(a);
  const legacy = await a.db.assets.get(file);
  delete legacy.size;
  await a.db.assets.put(legacy);
  await synced(a); await synced(b);
  assert.equal(await bytes(b), "one");
  assert.deepEqual(await b.db.assets.get(file), legacy);
});

check("damaged remote link payload cannot reassign the original", async () => {
  const { a, b, cloud } = pair();
  await putFile(a);
  await a.db.events.put(row("initial"));
  await a.db.events.put({ ...row("unrelated"), id: "other" });
  await a.db.assetRefs.put({ id: "link", eventId: "event", assetId: file });
  await synced(a); await synced(b);
  const current = await b.db.assetRefs.get("link");
  cloud.append("assetRefs", "link", { ...current, updatedAt: "2" });
  cloud.latest("assetRefs", "link").payload = JSON.stringify({ ...current, updatedAt: "2", eventId: "other" });
  await stop(b, /关联|引用|素材|摘要|校验/);
  assert.deepEqual(await b.db.assetRefs.get("link"), current);
  assert.equal(await bytes(b), "one");
});

check("unknown remote collection in second page and stale unsupported baseline", async () => {
  for (const deleted of [false, true]) {
    const { a, b, cloud } = pair();
    await a.db.events.put(row("remote")); await synced(a);
    cloud.append("futureMemory", "new", deleted ? null : { id: "new" });
    b.limit = 1;
    await putFile(b);
    await stop(b, /未支持的集合/);
    assert.deepEqual(b.requests.map(r=>r.path),["/v2/status","/v2/changes","/v2/changes"]);
    assert.deepEqual(b.requests.filter(r=>r.path==="/v2/changes").map(r => r.since), [0, 1]);
    assert.equal(await title(b), undefined);
    assert.equal(b.sync.loadLastCloudflareSyncResult(), null);
    b.storage.set(b.sync.CLOUDFLARE_SYNC_BASELINE_KEY, JSON.stringify({ cursor: 3, records: { "futureMemory:new": "old" } }));
    await stop(b, /已阻止删除/);
    assert.equal(b.requests.length, 3);
    assert.equal(cloud.files.size, 0);
  }
});

check("legacy client receives an unsupported field or loses its local collection", async () => {
  const { a, b, cloud } = pair();
  await a.db.events.put(row("first"));
  await a.db.events.put({ id: "second" }); await synced(a);
  await a.db.events.clear();
  await stop(a, /已阻止整批删除/);
  cloud.append("assets", file, { id: file, captureDay: "2024-01-01" }, hash("one"));
  await stop(b, /新版素材字段/);
  assert.equal(await b.db.events.count(), 0);
  assert.equal(b.sync.loadLastCloudflareSyncResult(), null);
  assert.deepEqual(b.requests.map(r => r.path), ["/v2/status", "/v2/changes"]);
});

(async () => {
  let failures = 0;
  for (const { name, run } of checks) {
    try { await run(); console.log("PASS", name); }
    catch (e) { failures++; console.error("FAIL", name, e.stack ?? e); }
  }
  console.log("Simulated memory conflicts: %d/%d passed", checks.length - failures, checks.length);
  if (failures) process.exitCode = 1;
})();
