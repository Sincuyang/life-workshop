// Node 20: node --experimental-websocket scripts/portable-workspace-browser-smoke.cjs
// A new browser profile, loopback Vite and an in-memory fetch double only.
const { spawn } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const assert = require("node:assert/strict");
const port = Number(process.env.LW_TEST_PORT || 5239);
const root = "http://127.0.0.1:" + port;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lw-portable-"));
const browser = spawn(process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
  "--headless=new", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "about:blank",
], {windowsHide:true,stdio:"ignore"});
async function until(get) {
  for (let i=0;i<420;i++) {
    const result = await get();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve,150));
  }
  throw Error("Timeout " + get);
}
async function scenario() {
  const {db} = await import("/src/db.ts");
  const {useAppStore} = await import("/src/store.ts");
  const {saveRecipe,listRecipes} = await import("/src/lib/creativeRecipes.ts");
  const {project,loadBook,saveBook,storageKey} = await import("/src/features/arrangement/projects.ts");
  const {skin} = await import("/src/lib/studio.ts");
  const {createBackup,inspectBackupText,restoreBackup} = await import("/src/backup.ts");
  const {createExploreTheme} = await import("/src/lib/exploreRepository.ts");
  const {exploreMembershipId,exploreRelationKey} = await import("/src/lib/exploreRecords.ts");
  const {syncCloudflare,saveCloudflareSyncConfig,loadCloudflareSyncConfig,loadCloudflareSyncBaseline} = await import("/src/sync/cloudflare.ts");
  const {transferPrefix} = await import("/src/lib/portableWorkspace.ts");
  const {activeWorkspaceId:w,activeCollectionId:c}=useAppStore.getState();
  function check(value,why) {if (!value) throw Error(why);}
  const evt = await db.events.where("collectionId").equals(c).first();
  check(evt, "Missing test fixture");
  const m = (await db.contentLibraryItems.toArray()).find(i=>i.kind==="option");
  const board = { name:"测试计划", style:skin(3), mode:"成长路线", cards:[
    {id:"n",x:10,y:10,title:"测试卡",note:"",icon:"",size:1,date:"",materialIds:[m.id]},
  ]};
  const id = saveRecipe(c, board);
  const key = storageKey(w,c);
  const work = project("测试编排", false, [evt]);
  saveBook(key, loadBook(key,work), { version:1, active:work.id, projects:[work] });
  const cover = {kind:"event",id:evt.id};
  const themeId = await createExploreTheme(w,{name:"测试主题",description:"",cover});
  const ref = {targetType:"event",targetId:evt.id,accessScope:"workspace",sourceWorkspaceId:w};
  const relationKey = exploreRelationKey(themeId,ref);
  const rid = await exploreMembershipId(relationKey);
  const member = {schemaVersion:1,id:rid,themeId,workspaceId:w,...ref,relationKey,addedAt:"now",updatedAt:"now",sortKey:"1",origin:"picker"};
  await db.exploreMemberships.put(member);
  localStorage.setItem("unrelated", "preserved");
  const {text} = await createBackup();
  const input = await inspectBackupText(text);
  check(input.formatVersion===7,"backup version");
  check(input.stats.recipes===1 && input.stats.themes===1 && input.stats.memberships===1 && input.stats.arrangements===1,"backup counts");
  const injected = Storage.prototype.setItem;
  const before = await db.collections.count();
  Storage.prototype.setItem = function(k,v) {
    if (k.startsWith("lifeWorkshop.creativeRecipes.v1.")) throw new DOMException("forced","QuotaExceededError");
    return injected.call(this,k,v);
  };
  let rejected=false;
  try {await restoreBackup(input,"merge");} catch(e){rejected=String(e).includes("forced");}
  finally {Storage.prototype.setItem=injected;}
  check(rejected && (await db.collections.count())===before && (await db.exploreThemes.count())===1,"IDB rollback");
  check(Object.keys(localStorage).filter(k=>k.startsWith("lifeWorkshop.arrangement.v1.")).length===1,"local rollback");
  await restoreBackup(input,"merge");
  const other = (await db.exploreThemes.toArray()).find(r=>r.id!==themeId);
  check(other && other.cover.targetId!==evt.id && other.workspaceId!==w,"cover remap");
  const copy = await db.exploreMemberships.where("themeId").equals(other.id).first();
  check(copy.id === await exploreMembershipId(exploreRelationKey(other.id,copy)) && copy.targetId===other.cover.targetId,"relation remap");
  const event = await db.events.get(copy.targetId);
  const recipe = listRecipes(event.collectionId)[0];
  check(recipe.id!==id && recipe.board.cards[0].materialIds[0]!==m.id && !!await db.contentLibraryItems.get(recipe.board.cards[0].materialIds[0]),"material remap");
  const book = loadBook(storageKey(event.workspaceId,event.collectionId),work);
  check(!book.error && book.value.projects[0].members[0].id === event.id,"arrangement remap");
  await restoreBackup(input,"replace");
  check((await db.exploreThemes.count())===1 && listRecipes(event.collectionId).length===0 && listRecipes(c)[0].id===id,"replace");
  check(localStorage.getItem("unrelated")==="preserved","storage boundary");
  const remote=[];
  const seen=[];
  const originalFetch=window.fetch;
  window.fetch=async(url,req={})=>{
    const path=new URL(url,location.href);
    if (path.origin===location.origin) return originalFetch(url,req);
    check(path.origin==="https://mock.invalid","forbidden network");
    seen.push(req.method || "GET");
    if (path.pathname==="/v2/status") {
      check((req.method||"GET")==="GET"&&!req.body,"unexpected status request");
      return Response.json({ok:true,cursor:remote.length,records:remote.length,blobs:0,protocolVersion:2, capabilities:{eventPolicy:1,legacyBlocked:true}, serverTime:new Date().toISOString()});
    }
    if (path.pathname.startsWith("/v2/blob/")) {
      check(req.method==="PUT","unexpected blob request");
      const digest=await crypto.subtle.digest("SHA-256",await req.body.arrayBuffer());
      const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
      check(path.pathname==="/v2/blob/"+sha256,"blob digest");
      return Response.json({ok:true,sha256,size:req.body.size});
    }
    check(path.pathname==="/v2/changes","route");
    if (req.method==="POST"){
      for(const row of JSON.parse(req.body).changes) {
        const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(row.payload));
        const contentHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
        remote.push({...row,contentHash,seq:remote.length+1});
      }
      return Response.json({cursor:remote.length,accepted:JSON.parse(req.body).changes.length});
    }
    return Response.json({changes:remote.slice(Number(path.searchParams.get("since"))),cursor:remote.length,hasMore:false});
  };
  saveCloudflareSyncConfig("https://mock.invalid","only-a-mock");
  localStorage.removeItem("life-workshop:auto-sync-after");
  window.dispatchEvent(new Event("online"));
  for(let i=0;i<100&&!loadCloudflareSyncBaseline().syncedAt;i++) await new Promise(resolve=>setTimeout(resolve,100));
  check(remote.length>0 && !remote.some(row=>row.id.startsWith(transferPrefix)),"first automatic run must not upload extensions");
  history.pushState({}, "", "/sync");
  window.dispatchEvent(new PopStateEvent("popstate"));
  for(let i=0;i<50&&!document.querySelector("[data-sync-portable]");i++) await new Promise(resolve=>setTimeout(resolve,100));
  const toggle=document.querySelector("[data-sync-portable]");
  check(toggle?.textContent.includes("启用扩展同步"),"scope control missing");
  const previousConfirm=window.confirm;
  let prompt="";
  window.confirm = message => {prompt=message;return false;};
  toggle.click();
  check(prompt.includes("https://mock.invalid") && prompt.includes("回收站") && !loadCloudflareSyncConfig().portableScope,"cancelled prompt");
  window.confirm = ()=>true;
  toggle.click();
  window.confirm = previousConfirm;
  await new Promise(resolve=>setTimeout(resolve,100));
  check(loadCloudflareSyncConfig().portableScope && toggle.textContent.includes("停止扩展同步"),"consent missing");
  const first=await syncCloudflare();
  check(first.status==="synced","first sync");
  const shared=remote.filter(row=>row.id.startsWith(transferPrefix));
  check(shared.length===4 && shared.every(row=>row.collection==="settings"),"wire compatibility");
  const again=await syncCloudflare();
  check(again.pushed===0 && again.pulled===0,"second sync was not idle");
  await restoreBackup(input,"replace");
  const prior=seen.length;
  localStorage.removeItem("life-workshop:auto-sync-after");
  window.dispatchEvent(new Event("online"));
  await new Promise(resolve=>setTimeout(resolve,300));
  check(prior===seen.length,"automatic upload after replace");
  const next=await syncCloudflare(undefined,true);
  check(next.status==="synced" && !localStorage.getItem("lifeWorkshop.transfer.pauseAfterRestore"),"manual resume");
  const recipeRow = shared.find(row=>row.id.includes("creativeRecipes"));
  const changed = JSON.parse(recipeRow.payload);
  changed.value.board.name="模拟另一设备";
  const {stableStringify}=await import("/src/sync/payload.ts");
  const data=stableStringify(changed);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data));
  const contentHash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  remote.push({...recipeRow,payload:data,contentHash,seq:remote.length+1});
  localStorage.removeItem("life-workshop:auto-sync-after");
  window.dispatchEvent(new Event("online"));
  for(let i=0;i<80&&listRecipes(c)[0].board.name!==changed.value.board.name;i++)
    await new Promise(resolve=>setTimeout(resolve,100));
  check(listRecipes(c)[0].board.name===changed.value.board.name,"automatic pull");
  check(loadCloudflareSyncBaseline().cursor===remote.length,"cursor");
  return {version:input.formatVersion,backup:input.stats,portableRows:shared.length,automatic:true,consent:true};
}

async function run(){
  const file=path.join(profile,"DevToolsActivePort");
  await until(()=>fs.existsSync(file));
  const local=Number(fs.readFileSync(file,"utf8").split("\n")[0]);
  const tab=(await (await fetch("http://127.0.0.1:"+local+"/json")).json()).find(t=>t.type==="page");
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let id=0;
  const pending=new Map();
  ws.onmessage=e=>{
    const row=JSON.parse(e.data);
    if(pending.has(row.id)){pending.get(row.id)(row);pending.delete(row.id);}
  };
  function send(method,params={}){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Timeout "+method)),60000);
      pending.set(++id,row=>{clearTimeout(timer);row.error?reject(Error(row.error.message)):resolve(row.result);});
      ws.send(JSON.stringify({id,method,params}));
    });
  }
  async function js(expression) {
    const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  try {
    await send("Page.navigate",{url:root+"/backup"});
    await until(()=>js("!!document.querySelector('[data-export-backup]')"));
    const result=await js("("+scenario.toString()+")()");
    assert.ok(result.automatic);
    console.log("PORTABLE_BROWSER_PASSED",JSON.stringify(result));
  } finally {ws.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>browser.kill());
