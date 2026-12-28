// Node 20: node --experimental-websocket scripts/memory-storage-browser-smoke.cjs
// Requires the local dev server on the task port and uses a temporary Edge profile.
const { origin: appOrigin } = require("./run-verified-check.cjs").browserTarget();
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-memory-m2-"));
const edge = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--lang=zh-CN", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) { const value = await fn(); if (value) return value; await sleep(80); }
  throw Error("Timeout " + fn);
}
async function run() {
  const file = path.join(profile, "DevToolsActivePort");
  await until(() => fs.existsSync(file));
  const port = Number(fs.readFileSync(file, "utf8").split("\n")[0]);
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const result = JSON.parse(data);
    if (result.method === "Runtime.exceptionThrown") errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
    if (result.id) { pending.get(result.id)?.(result); pending.delete(result.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("CDP timeout " + method)), 30000);
    pending.set(++id, result => { clearTimeout(timer); result.error ? reject(Error(result.error.message)) : resolve(result.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || expression);
    return result.result.value;
  };
  try {
    await send("Runtime.enable");
    await send("Page.navigate",{url: appOrigin + "/mock/morning.svg"});
    await until(()=>js("location.pathname==='/mock/morning.svg' && document.readyState==='complete'"));
    const invoke = fn => js("(" + fn.toString() + ")()");
    console.log("T04", await invoke(upgrade));
    console.log("T05", await invoke(roundTrip));
    await send("Page.navigate",{url: appOrigin + "/backup"});
    await until(()=>js("!!document.querySelector('[data-check-originals]')"));
    await js("document.querySelector('[data-check-originals]').click()");
    await until(()=>js("!!document.querySelector('[data-memory-audit]')"));
    assert.match(await js("document.querySelector('[data-memory-audit]').textContent"),/疑似重复文件 1 组/);
    for (const [width,height,scale] of [[1366,860,1],[820,1024,1.25],[390,844,2],[844,390,2]]) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:scale,mobile:width<500});
      await js(`(async()=>{
        const {createBackup}=await import("/src/backup.ts");
        const {text}=await createBackup();
        const files=new DataTransfer();
        files.items.add(new File([text],"synthetic.lifeworkshop.json",{type:"application/json"}));
        const el=document.querySelector("[data-backup-file]");
        el.files=files.files; el.dispatchEvent(new Event("change",{bubbles:true}));
      })()`);
      await until(()=>js("!!document.querySelector('[data-backup-preview]')"));
      const fit=await js(`(()=>{
        const block=document.querySelector("[data-backup-preview]");
        const inventory=document.querySelector("[data-memory-inventory]");
        return {text:block.textContent,overflow:[block,inventory].map(el=>el.scrollWidth-el.clientWidth)};
      })()`);
      assert.match(fit.text,/1相册1独立时间线1标签8记忆关联/);
      assert.ok(fit.overflow.every(dx=>dx<=1),width + " overflow " + fit.overflow);
      for (const mode of ["replace","merge","replace","merge"]) {
        await js("document.querySelector('[data-restore-mode="+mode+"]').click()");
        await until(()=>js("document.querySelector('[data-restore-mode="+mode+"]').checked"));
      }
      await js("document.querySelector('[data-backup-preview] button').click()");
      await until(()=>js("!document.querySelector('[data-backup-preview]')"));
    }
    await js(`(()=>{
      const files=new DataTransfer(), el=document.querySelector("[data-backup-file]");
      files.items.add(new File(["not-json"],"bad.json")); el.files=files.files;
      el.dispatchEvent(new Event("change",{bubbles:true}));
    })()`);
    await until(()=>js("document.querySelector('[data-backup-message]')?.textContent.includes('JSON')"));
    assert.equal(await js("document.querySelector('[data-backup-preview]')"),null);
    assert.equal(await js("(async()=> (await import('/src/db.ts')).db.albums.count())()"),1);
    assert.deepEqual(errors, []);
    console.log("MEMORY_STORAGE_BROWSER_PASSED");
  } finally {
    await send("Browser.close").catch(() => {});
    ws.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await sleep(600);
  if (edge.exitCode === null) edge.kill();
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith("lw-memory-m2-")) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});

async function upgrade() {
  const check = (ok, what) => { if (!ok) throw Error(what); };
  const {db} = await import("/src/db.ts");
  const Dexie = Object.getPrototypeOf(db.constructor);
  const old = new Dexie("life-workshop");
  old.version(11).stores({
      events: "id, date, updatedAt, workspaceId, collectionId, categoryId, templateVersionId",
      assets: "id, kind, category",
      assetRefs: "id, assetId, eventId, targetType, targetId",
      presentations: "id, builtIn, updatedAt",
      workspaces: "id, updatedAt",
      collections: "id, workspaceId, type",
      contentRelations: "id, sourceEventId, targetType, targetId",
      eventCategories: "id, sortOrder, name",
      contentBlocks: "id, eventId, type, order",
      eventTemplates: "id, status, categoryId, publishedVersionId",
      templateVersions: "id, templateId, state, version",
      templateNodes: "id, templateVersionId, parentId, kind, order",
      contentLibraryItems: "id, parentId, kind, archived, sortOrder",
      eventContentNodes: "id, eventId, templateVersionId, templateNodeId, parentId, kind, order",
      importantEvents: "id, startDate, endDate, kind, priority, updatedAt",
      timelineViews: "id, builtIn, sortOrder, updatedAt",
      activityIntervals: "id, eventId, startTime, endTime, updatedAt",
      exploreThemes: "id, workspaceId, updatedAt, archivedAt, deletedAt, sortKey",
      exploreMemberships: "id, &relationKey, themeId, workspaceId, targetType, targetId, updatedAt, removedAt, [themeId+sortKey]",
      blobs: "id",
      settings: "key",
    });
  await old.open();
  const version = old.backendDB().version;
  await old.workspaces.add({id:"w",name:"旧空间"});
  await old.collections.add({id:"c",name:"历史栏目",workspaceId:"w"});
  await old.events.bulkAdd([{id:"e",title:"日记",collectionId:"c",date:"2026-01-01",coverAssetId:"a"},
    {id:"e2",title:"另一条",collectionId:"c",date:"2026-02-01"}]);
  await old.assets.bulkAdd([{id:"a",eventId:"e",size:3},{id:"b",size:3},{id:"zero",size:1}]);
  await old.blobs.bulkAdd(["a","b","zero","orphan"].map(id=>({id,blob:new Blob([new Uint8Array(
    id==="orphan" ? [8,9] : id==="zero" ? [42] : [0,2,255])],{type:"image/png"})})));
  await old.assetRefs.bulkAdd([{id:"r",eventId:"e",assetId:"a"},{id:"r2",eventId:"e",assetId:"a"},
    {id:"bad",eventId:"gone",assetId:"b"}]);
  await old.settings.add({key:"seeded",value:true});
  async function snapshot(conn) {
    const files = [];
    for (const {id,blob} of await conn.table("blobs").toArray())
      files.push([id,blob.type,Array.from(new Uint8Array(await blob.arrayBuffer()))]);
    return JSON.stringify([files,...await Promise.all(["events","assets","assetRefs","workspaces","collections","settings"]
      .map(k=>conn.table(k).toArray()))]);
  }
  const original = await snapshot(old);
  old.close();
  let hit=false, aborted=false, failed=false;
  const create = IDBDatabase.prototype.createObjectStore;
  try {
    IDBDatabase.prototype.createObjectStore = function(name,...rest) {
      const store = create.call(this,name,...rest);
      if (this.name==="life-workshop" && name==="albums" && store.transaction.mode==="versionchange") {
        hit=true;
        store.transaction.addEventListener("abort",()=>{aborted=true;});
        store.transaction.abort();
      }
      return store;
    };
    await db.open();
  } catch { failed=true; }
  finally { IDBDatabase.prototype.createObjectStore=create; db.close(); }
  for (let i=0; hit && !aborted && i<100; i++) await new Promise(resolve=>setTimeout(resolve,10));
  check(hit && failed && aborted,"upgrade not interrupted " + [hit,failed,aborted]);
  const raw = await new Promise((resolve,reject)=>{
    const op=indexedDB.open("life-workshop");
    op.onsuccess=()=>resolve(op.result); op.onerror=()=>reject(op.error);
  });
  check(raw.version===version && !raw.objectStoreNames.contains("albums"),"schema rollback");
  raw.close();
  await old.open();
  check(await snapshot(old)===original,"rollback bytes");
  old.close();
  for (let i=0;i<2;i++) {
    await db.open();
    check(db.verno===12 && (await snapshot(db))===original,"upgrade data");
    check(!(await db.albums.count()) && !(await db.timelines.count()),"automatic conversion");
    db.close();
  }
  await db.open();
  const {inspectOriginals,readTimelineEvents} = await import("/src/lib/memory/compatibility.ts");
  const audit=await inspectOriginals();
  check(audit.unknownTime===3 && audit.repeated.length===2 && audit.orphaned.join()==="orphan"
    && audit.unresolved.join()==="ref:bad" && audit.duplicates[0].join()==="a,b","inventory "+JSON.stringify(audit));
  check(await snapshot(db)===original,"audit must not write");
  check((await readTimelineEvents({kind:"collection",id:"c"})).length===2,"legacy projection");
  return {version, aborted, retry:db.verno, audit};
}

async function roundTrip() {
  const {db} = await import("/src/db.ts");
  const {inspectBackupText,createBackup,restoreBackup} = await import("/src/backup.ts");
  const {readMemory,digestBytes} = await import("/src/lib/memory/archive.ts");
  const {readTimelineEvents} = await import("/src/lib/memory/compatibility.ts");
  const {queryAssetUsage,removeUnusedOriginal} = await import("/src/lib/memory/usage.ts");
  const check=(ok,what)=>{if(!ok) throw Error(what);};
  const reject=async(fn,pattern)=>{
    try {await fn();} catch(e) { if (pattern.test(e.message)) return; throw e; }
    throw Error("Expected failure " + pattern);
  };
  const hash=p=>digestBytes(new TextEncoder().encode(JSON.stringify(p)));
  const before=await createBackup();
  await reject(()=>restoreBackup(before.backup,"merge"),/缺少素材记录/);
  check((await db.blobs.get("orphan")).blob.size===2,"isolated unowned file");
  // T04 debris belongs to this temporary fixture only.
  await db.blobs.delete("orphan");
  await db.assetRefs.delete("bad");
  await db.timelineViews.put({id:"view",name:"视图",categoryIds:[]});
  await db.presentations.put({id:"scheme",name:"方案"});
  const stamp="2026-02-28T12:00:00.000Z";
  const shared={createdAt:stamp,updatedAt:stamp,revision:1};
  const entity={...shared,name:"同名",workspaceId:"w",sortKey:"1"};
  await db.albums.add({...entity,id:"album",coverAssetId:"b",sortMode:"manual"});
  await db.albumAssets.add({...shared,id:"aa",albumId:"album",assetId:"b",sortKey:"1"});
  await reject(()=>db.albumAssets.add({...shared,id:"dup",albumId:"album",assetId:"b",sortKey:"2"}),/Constraint|unique|constraint/);
  await db.timelines.add({...entity,id:"line",defaultViewId:"view",defaultPresentationId:"scheme"});
  await db.timelineEvents.bulkAdd([{...shared,id:"te",timelineId:"line",eventId:"e",sortKey:"1"},
    {...shared,id:"gone",timelineId:"line",eventId:"lost",sortKey:"2",removedAt:stamp}]);
  await db.timelineAlbums.add({...shared,id:"ta",timelineId:"line",albumId:"album",sortKey:"1"});
  await db.tags.add({...shared,id:"t",displayName:"A",normalizedName:"a",scopeKey:"global"});
  await db.tagRelations.bulkAdd(Object.entries({asset:"b",album:"album",event:"e",timeline:"line"})
    .map(([targetType,targetId])=>({...shared,id:"tag-"+targetType,tagId:"t",targetType,targetId})));
  const {sources}=await queryAssetUsage("b");
  check(sources.length===2 && sources.some(s=>s.kind==="album"&&s.cover&&s.attached)
    && !await removeUnusedOriginal("b"),"M1 ownership");
  check((await readTimelineEvents({kind:"timeline",id:"line"})).map(r=>r.id).join()==="e","timeline projection");
  await db.assetRefs.add({id:"keyed",eventId:"e2",assetId:"a",directKey:["e2","a"]});
  const {backup,text}=await createBackup(), input=await inspectBackupText(text);
  check(input.stats.albums===1 && input.stats.memoryLinks===8 && input.stats.attachments===3,"backup counts");
  const intact=async()=>check((await createBackup()).backup.checksum===backup.checksum,"rollback lost data");
  for (const alter of [
    p=>delete p.memory.timelineAlbums, p=>p.memory.albums[0].coverAssetId="zero",
    p=>p.memory.albumAssets.push({...p.memory.albumAssets[0],id:"dup"}),
    p=>p.memory.timelineEvents[0].removedAt="not-time",p=>p.memory.tagRelations[0].targetType="other",
    p=>p.blobs[0].base64="AAAA", p=>p.blobs.pop(), p=>p.assets.push(p.assets[0]),
    p=>{p.workspaces.push({id:"w2"});p.collections[0].workspaceId="w2";}
  ]) {
    const bad=structuredClone(input);
    alter(bad.payload);
    bad.checksum=await hash(bad.payload);
    await reject(()=>restoreBackup(bad,"replace"),/校验|备份/);
    await intact();
  }
  const legacy=structuredClone(input);
  delete legacy.payload.memory;
  legacy.formatVersion=6;
  legacy.payload.assetRefs=legacy.payload.assetRefs.filter(r=>!r.directKey);
  legacy.payload.blobs.forEach(b=>delete b.sha256);
  legacy.checksum=await hash(legacy.payload);
  const v6=await inspectBackupText(JSON.stringify(legacy));
  await reject(()=>restoreBackup(v6,"replace"),/旧版备份缺少记忆表/);
  await intact();

  const original=db.blobs.bulkPut;
  let injected=false;
  db.blobs.bulkPut=async function(...args) {
    await original.apply(this,args);
    injected=true;
    throw Error("synthetic transaction abort");
  };
  try {await reject(()=>restoreBackup(input,"replace"),/synthetic/);}
  finally {db.blobs.bulkPut=original;}
  check(injected,"rollback hook"); await intact();

  const merged=await restoreBackup(input,"merge");
  const m=await readMemory();
  const album=m.albums.find(a=>a.id!=="album"), line=m.timelines.find(t=>t.id!=="line");
  const tag=m.tags.find(t=>t.id!=="t"), ev=(await readTimelineEvents({kind:"timeline",id:line.id}))[0];
  check(merged.albums===1 && m.albums.length===2 && tag.normalizedName!=="a","copy + tag collision");
  check(album.workspaceId===line.workspaceId && line.workspaceId===ev.workspaceId && ev.id!=="e","workspace boundary");
  check(line.defaultPresentationId!=="scheme" && !!await db.presentations.get(line.defaultPresentationId)
    && line.defaultViewId!=="view" && !!await db.timelineViews.get(line.defaultViewId),"view + scheme");
  check(!!m.timelineAlbums.find(r=>r.timelineId===line.id && r.albumId===album.id),"timeline album");
  check(!!m.timelineEvents.find(r=>r.timelineId===line.id && r.removedAt===stamp && r.eventId!=="lost"),"removed link");
  const target={asset:album.coverAssetId,album:album.id,event:ev.id,timeline:line.id};
  const labels=m.tagRelations.filter(r=>r.tagId===tag.id);
  check(labels.length===4 && labels.every(r=>target[r.targetType]===r.targetId),"tag remapping");
  check(album.coverAssetId!=="b" && !!m.albumAssets.find(r=>r.albumId===album.id && r.assetId===album.coverAssetId),"cover");
  check((await db.assets.get(ev.coverAssetId)).eventId===ev.id,"legacy owner");
  check((await db.assetRefs.toArray()).some(r=>r.directKey && r.assetId===ev.coverAssetId && r.directKey[0]===r.eventId
    && r.directKey[1]===r.assetId && r.eventId!=="e2"),"canonical key");
  await inspectBackupText((await createBackup()).text);
  await restoreBackup(v6,"merge");
  check((await db.albums.count())===2 && (await db.workspaces.count())===3,"old append");
  await restoreBackup(input,"replace");
  db.close(); await db.open();
  await intact();
  const bytes=async id=>Array.from(new Uint8Array(await (await db.blobs.get(id)).blob.arrayBuffer())).join();
  check(await bytes("a")==="0,2,255" && await bytes("b")==="0,2,255" && await bytes("zero")==="42","reopened bytes");
  return {version:input.formatVersion, links:input.stats.memoryLinks,rollback:injected};
}
