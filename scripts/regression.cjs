const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { createHash } = require("node:crypto");

function load(file, imports = {}, extra = "") {
  const code = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8") + extra,
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, name => imports[name]);
  return result;
}

process.env.TZ = "Asia/Shanghai";
const { localDateValue } = load("lib/localDate");
assert.equal(localDateValue(new Date("2026-12-25T16:01Z")), "2026-12-26");
const payloadLimits = load("sync/payload");
{
 const empty = payloadLimits.checkSyncRecordSave("studio.v1.probe", "", 0);
 const exact = payloadLimits.checkSyncRecordSave("studio.v1.probe", "x".repeat(payloadLimits.SYNC_RECORD_CHAR_LIMIT - empty.chars), 0);
 assert.equal(exact.chars, payloadLimits.SYNC_RECORD_CHAR_LIMIT);
 assert.equal(exact.overLimit, false);
 assert.equal(exact.allowed, true);
 const over = payloadLimits.checkSyncRecordSave("studio.v1.probe", "x".repeat(payloadLimits.SYNC_RECORD_CHAR_LIMIT - empty.chars + 1), 0);
 assert.equal(over.chars, payloadLimits.SYNC_RECORD_CHAR_LIMIT + 1);
 assert.equal(over.overLimit, true);
 assert.equal(over.allowed, false);
 assert.equal(payloadLimits.checkSyncRecordSave("studio.v1.probe", "x".repeat(payloadLimits.SYNC_RECORD_CHAR_LIMIT - empty.chars + 1), over.chars + 1).allowed, true);
 assert.equal(payloadLimits.checkSyncRecordSave("studio.v1.probe", "x".repeat(payloadLimits.SYNC_RECORD_CHAR_LIMIT - empty.chars + 1), over.chars).allowed, false);
}
const axis = load("features/timeline/coords");
let count = 0;
for (let time = Date.UTC(2000,0,1); time < Date.UTC(2101,0,1); time += 86400000) {
  const date = new Date(time).toISOString().slice(0,10);
  assert.equal(axis.axisXToDate(axis.dateToAxisX(date)), date);
  count++;
}
console.log("Date round trips passed:", count);

const rows = new Map([["a", {id:"a", title:"first"}]]);
const settingRows = new Map();
const storage = new Map();
global.localStorage = { get length(){return storage.size}, key:i=>[...storage.keys()][i], removeItem:k=>storage.delete(k), getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v) };
const db = {
  exploreThemes: { toArray:async()=>[] }, exploreMemberships: { toArray:async()=>[] },
  blobs: { toArray:async()=>[] },
  transaction:async(_, tables, run)=>run(),
  table:name=>({
    count:async()=> name==="events" ? rows.size : name==="settings" ? settingRows.size : 0,
    toArray:async()=>name==="events" ? [...rows.values()] : name==="settings" ? [...settingRows.values()] : [],
    get:async id=>rows.get(id),
    put:async row=>rows.set(row.id,row),
    delete:async id=>rows.delete(id)
  })
};
const sync = load("sync/cloudflare", {
  "../lib/eventPolicy": load("lib/eventPolicy"),
  "../lib/memory/schema": load("lib/memory/schema"),
  "../db": { db },
  "../store": { useAppStore: { getState:()=>({ initialize:async()=>{} }) } },
  "../lib/portableWorkspace": load("lib/portableWorkspace", {"../db": { db }, "./exploreRecords": load("lib/exploreRecords"), "./studio": load("lib/studio", { yaml: require("yaml") }), "../sync/payload": payloadLimits }),
  "./payload": payloadLimits
}, "\nexport {runSync};");
const remote = [];
function publish(id,title) {
  const payload = JSON.stringify({id,title});
  remote.push({collection:"events",id,payload,deleted:false,
    contentHash:createHash("sha256").update(payload).digest("hex")});
}
let editDuringPull = false;
global.fetch = async (url, options) => {
  const request = new URL(url);
  assert.equal(request.origin, "https://example.invalid");
  if (request.pathname === "/v2/status") {
    assert.equal(options.method ?? "GET","GET");
    return Response.json({ok:true,cursor:remote.length,records:remote.length,blobs:0,protocolVersion:2, capabilities:{eventPolicy:1,legacyBlocked:true}, serverTime:new Date().toISOString()});
  }
  assert.equal(request.pathname, "/v2/changes");
  if (options.method === "POST") {
    const {changes} = JSON.parse(options.body);
    if (changes.some(change => !change.deleted && change.payload.length > 5_000_000)) {
      return Response.json({error:"invalid_changes"},{status:400});
    }
    if (!remote.length) {
      publish("b","another device");
      rows.set("a",{id:"a",title:"during upload"});
    }
    for (const change of changes) publish(change.id,JSON.parse(change.payload).title);
    return Response.json({accepted:changes.length,cursor:remote.length});
  }
  if (editDuringPull) rows.set("b",{id:"b",title:"keep me"});
  const since = Number(request.searchParams.get("since"));
  return Response.json({changes:remote.slice(since),cursor:remote.length,hasMore:false});
};
async function testSync() {
  const run = resolution=>sync.runSync({workerUrl:"https://example.invalid"},resolution);
  assert.equal((await run()).cursor,0);
  const second = await run();
  assert.equal(second.pushed,1);
  assert.equal(second.pulled,1);
  assert.equal(rows.get("b").title,"another device");
  assert.equal(JSON.parse(remote.at(-1).payload).title,"during upload");
  assert.equal((await run()).pushed,0);
  publish("b","updated remotely");
  editDuringPull = true;
  await assert.rejects(run(), /同步期间/);
  assert.equal(rows.get("b").title,"keep me");
  editDuringPull = false;
  assert.equal((await run()).status,"conflict");
  assert.equal((await run("cloud")).cursor,remote.length);
  assert.equal(rows.get("b").title,"updated remotely");
  rows.set("b",{id:"b",title:"local"});
  publish("b","remote");
  assert.equal((await run("local")).pushed,1);
  assert.equal(JSON.parse(remote.at(-1).payload).title,"local");
  const baselineBeforeOversize = localStorage.getItem(sync.CLOUDFLARE_SYNC_BASELINE_KEY);
  const remoteBeforeOversize = remote.length;
  settingRows.set("studio.v1.c1",{key:"studio.v1.c1",value:[{id:"board",name:"大画布",note:"x".repeat(5_000_000)}]});
  await assert.rejects(run(), /本机记录.*超过.*5,000,000.*上限/);
  assert.equal(remote.length,remoteBeforeOversize);
  assert.equal(localStorage.getItem(sync.CLOUDFLARE_SYNC_BASELINE_KEY),baselineBeforeOversize);
  settingRows.delete("studio.v1.c1");
  console.log("Concurrent sync and conflict resolution passed");
}
testSync().catch(error=>{console.error(error);process.exitCode=1;});

const { buildAdaptiveScale } = load("features/timeline/adaptiveScale", {"./coords":axis});
const close = (a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+" != "+b);
const modes = new Set();
for (const width of [320,390,844,1366,1920]) {
  const x = axis.dateToAxisX("2026-12-26");
  const initial = axis.yearView(width,600,"2026-12-26");
  close(initial.panX + x * initial.zoom, width/2);
  close(initial.panY + axis.AXIS.y * initial.zoom, 300);
  for (const zoom of [0.12,0.27,1,3,10,initial.zoom,28,75,200,720,900,3000,30000]) {
    const camera = {zoom,panX:width/2-x*zoom,panY:300-axis.AXIS.y*zoom};
    for (const anchor of [0,width/2,width]) {
      const next = axis.zoomAround(camera,1.8,anchor,212);
      close((anchor-camera.panX)/zoom,(anchor-next.panX)/next.zoom);
      close((212-camera.panY)/zoom,(212-next.panY)/next.zoom);
      if (zoom*1.8<=30000) {
        const back = axis.zoomAround(next,1/1.8,anchor,212);
        close(back.panX,camera.panX);
        close(back.panY,camera.panY);
      }
    }
    close(axis.cardVisualScale(zoom,true)*zoom,0.36);
    const size = axis.cardVisualScale(zoom,false)*zoom;
    assert.ok(size>=0.35999 && size<=0.82001);
    assert.ok(axis.nearAxis(axis.AXIS.y+20/zoom,zoom));
    assert.ok(!axis.nearAxis(axis.AXIS.y-24/zoom,zoom));
    for (const panX of [-1e10,1e10]) {
      const limited = axis.limitHorizontalPan({...camera,panX},width);
      assert.ok(limited.panX+axis.AXIS.endX*zoom>=95);
      assert.ok(limited.panX+axis.AXIS.startX*zoom<=width-95);
    }
    const scale = buildAdaptiveScale(zoom,x-width/2/zoom,x+width/2/zoom);
    modes.add(scale.mode);
    const last = new Map();
    for (const label of scale.labels) {
      const previous = last.get(label.offsetY);
      if (previous) assert.ok((label.x-previous.x)*zoom>10);
      last.set(label.offsetY,label);
    }
    if (zoom===initial.zoom) close(scale.pixelsPerYear,width);
  }
}
assert.equal(modes.size,6);
console.log("Camera, hit area, card sizes and all six scale modes passed");

const { buildHome } = load("lib/home",{"./eventPolicy":load("lib/eventPolicy")});
const item = (id, date, extra={}) => ({id, date, title:id, collectionId:"one", createdAt:date, ...extra});
const sample = [
  item("memory","2024-12-26",{coverAssetId:"photo",occurrenceStatus:"occurred"}),
  item("other","2025-12-26",{collectionId:"two",mockImage:"outside"}),
  item("today","2026-12-26",{occurrenceStatus:"occurred"}),
  item("future","2027-01-02",{mockImage:"future"}),
  item("done","2027-01-01",{specialConfig:{completed:true}}),
  item("annual","2020-02-29",{eventType:"anniversary",specialConfig:{yearly:true}}),
  item("hidden","2026-12-01",{contentType:"text",coverAssetId:"private"})
];
const home = buildHome(sample,"one",[
  {id:"over",startDate:"2025-12-25"},
  {id:"ongoing",startDate:"2026-12-25",endDate:"2026-12-30"}
],["photo","second","private"].map(id=>({id,kind:"image"})),[
  {assetId:"photo",eventId:"memory"},{assetId:"second",eventId:"memory"},
  {assetId:"private",eventId:"today",targetType:"contentNode"}
],{photo:"first",second:"second",private:"private"},"2026-12-26");
assert.deepEqual(home.memories.map(e=>e.id),["memory"]);
assert.deepEqual(home.moments.map(e=>e.url),["first","second"]);
assert.deepEqual(home.plans.map(p=>p.id),["ongoing","future","annual"]);
assert.equal(home.plans.at(-1).startDate,"2028-02-29");
assert.equal(home.recent[0].id,"today");
assert.equal(buildHome([],"none",[],[],[],{},"2026-12-26").moments.length,0);
console.log("Home collection scope, photos, memories and plans passed");

const { monthCells, adjacentMonth } = load("lib/calendar");
let totalCalendarDays = 0;
for (let year=2000; year<=2100; year++) {
  for (let number=1; number<=12; number++) {
    const month = year + "-" + String(number).padStart(2,"0");
    const cells = monthCells(month);
    assert.equal(cells.length%7,0);
    assert.ok(cells.length>=28 && cells.length<=42);
    const dates = cells.filter(Boolean);
    assert.equal(dates.length,new Date(Date.UTC(year,number,0)).getUTCDate());
    assert.equal(cells.indexOf(month+"-01"),new Date(Date.UTC(year,number-1,1)).getUTCDay());
    assert.equal(new Set(dates).size,dates.length);
    totalCalendarDays += dates.length;
  }
}
assert.equal(totalCalendarDays,36890);
assert.equal(adjacentMonth("2000-01",-1),"2000-01");
assert.equal(adjacentMonth("2100-12",1),"2100-12");
assert.equal(adjacentMonth("2026-12",1),"2027-01");
assert.equal(adjacentMonth("2027-01",-1),"2026-12");
console.log("Calendar month lengths, weekday offsets and year boundaries passed");

const { agesFor } = load("lib/life");
assert.equal(agesFor("2024-02-29","2025-02-27")[0].age,0);
assert.equal(agesFor("2024-02-29","2025-02-28")[0].age,1);
assert.equal(agesFor("2024-02-29","2028-02-29")[1].end,"2028-02-28");
assert.equal(agesFor("2004-12-26","2026-12-26").length,23);
assert.equal(agesFor("2004-12-26","2026-12-25")[0].age,21);
assert.equal(agesFor("2025-02-29","2026-12-25").length,0);
assert.equal(agesFor("2027-01-01","2026-12-25").length,0);

const library = load("features/timeline/materials", {"../../lib/bonds":load("lib/bonds"),"./cardTemplates":load("features/timeline/cardTemplates"),"../../lib/profile":load("lib/profile")});
assert.equal(new Set(library.symbols.map(t=>t.id)).size,library.symbols.length);
assert.ok(library.defaults.every(t=>t && t.create.specialConfig.glyph));
for(const t of library.symbols){
  assert.ok(t.name && t.create.specialConfig.glyph);
  assert.equal(library.lookup(t.id),t);
}
const customSymbol=library.material("自定义","🧋","下午茶");
assert.equal(library.lookup(customSymbol.id).name,"下午茶");
assert.equal(library.lookup("destination:长白山").create.specialConfig.landmark,"天池");
const places=library.symbols.filter(t=>t.create.eventType==="place").length;
console.log("Material checks passed:",library.categories.length,"groups,",library.symbols.length-places,"symbols,",places,"places");

const {activityGroups}=load("features/timeline/activityGroups",{"./coords":axis});
const stamps=["15:30","09:20","17:00"].map((clock,i)=>({date:"2026-12-01",id:String(i),eventType:"activity",specialConfig:{clock}}));
const pinRecord={date:"2026-12-01",id:"map",eventType:"place"};
const mixedRows=[...stamps,pinRecord];
const summary=activityGroups(mixedRows,15,true);
assert.deepEqual(summary.singles,[pinRecord]);
assert.deepEqual(summary.groups[0].items.map(e=>e.id),["1","0","2"]);
assert.equal(activityGroups(mixedRows,100,true).singles.length,4);
assert.equal(activityGroups(mixedRows,15,false).singles.length,4);
assert.deepEqual(mixedRows.map(e=>e.id),["0","1","2","map"]);
console.log("Activity aggregation, ordering and expansion passed");

const profileApi=load("lib/profile");
const student={...profileApi.blank,roles:["大学生","求职者"],major:"计算机科学与技术",end:"2027",courses:"数据库，数据库",plans:{"数据库 · 考试":{date:"2027-01-01"}}};
const studentDates=profileApi.milestones(student,"2026-12-26");
assert.equal(studentDates.filter(n=>n.title==="数据库 · 考试").length,1);
assert.equal(studentDates[0].days,6);
assert.equal(studentDates.find(n=>n.title==="大学毕业").days,undefined);
assert.ok(studentDates.some(n=>n.title==="毕业设计提交"));
const allRoles=profileApi.roles.flatMap(r=>library.packTemplates(r,student));
for(const t of allRoles)assert.equal(library.lookup(t.id).name,t.name);
console.log("Identity templates and milestones passed:",allRoles.length);

const bonds=load("lib/bonds");
assert.equal(bonds.duration("23:36","01:11"),"次日 · 1小时35分钟");
assert.equal(bonds.nextAnnual("2004-02-29","2027-01-01"),"2027-02-28");
assert.equal(library.bondCards.length,16);
assert.ok(library.bondSymbols.length>=200);
for(const t of [...library.bondCards,...library.bondSymbols])assert.equal(library.lookup(t.id),t);
console.log("Bond cards, symbols and timing passed",library.bondSymbols.length);

const {buildCatalog}=load("features/timeline/catalog",{"./cardTemplates":load("features/timeline/cardTemplates")});
const category={name:"旅行清单",id:"c",color:"#156482",sortOrder:0};
const model={name:"海边一天",id:"from",categoryId:"c",status:"active",publishedVersionId:"version"};
const version={id:"version",templateId:"from",version:2,state:"published"};
const catalog=buildCatalog([category],[model,{...model,id:"other",status:"archived"}],[version],[{templateVersionId:"version",parentId:null,title:"计划",order:0}]);
assert.equal(catalog.size,2);
assert.equal(catalog.get("category:c").create.categoryId,"c");
assert.equal(catalog.get("published:from").structure,"计划");
assert.equal(catalog.get("published:from").create.templateVersionId,"version");
assert.equal(buildCatalog([], [model],[{...version,state:"draft"}],[]).size,0);
assert.equal(buildCatalog([category],[{...model,status:"archived"}],[version],[]).size,1);
console.log("Catalog category binding, draft exclusion and published versions passed");

{
 const {decode,yaml}=load("lib/blueprint",{yaml:require("yaml")});
 const pack=decode("type: icon\nname: 微信聊天\nicon: 💬\ncategory: 情感互动");
 assert.equal(pack.categories[0].items[0].icon,"💬");
 const nested=decode(JSON.stringify({type:"eventTemplate",name:"旅途",category:"出行",fields:[{name:"回忆",type:"group",children:["地点",{name:"照片",type:"assets"}]}]}));
 assert.equal(nested.templates[0].fields[0].children[1].type,"assets");
 for(const p of [pack,nested])for(const format of [JSON.stringify,yaml])assert.deepEqual(decode(format(p)),p);
 for(const invalid of ["schemaVersion: 2","type: category\nname: abc\nitems: [x,x]","type: icon\nname: bad\nimage: https://example.com","x: &x [a]\ny: *x","type: icon\nname: a\nname: b"])assert.throws(()=>decode(invalid));
 let id=0;
 const {plan}=load("lib/market",{"../db":{db:{},createId:()=>String(++id)}});
 const first=plan(pack,[],[],{packs:[]},false);
 assert.equal(first.total,2);
 assert.equal(plan(pack,first.add,[],{packs:[first.entry]},false).total,0);
 assert.equal(plan(pack,first.add,[],{packs:[first.entry]},true).entry.icons[0].name,"微信聊天 (2)");
 const nodes=plan(nested,[],[],{packs:[]},false).records[0].nodes;
 assert.equal(nodes[1].parentId,nodes[0].id);
 console.log("Blueprint JSON/YAML round trips, validation, hierarchy and collisions passed");
}

{
 const {modes,skins,skin,layout,blueprint,readBoard,axisLayout,duplicateSelection,afterRemoval,wireAnchor,pinDateValue}=load("lib/studio",{yaml:require("yaml")});
 const root={id:"root",title:"入学",note:"",date:"2023-09-01",icon:"🎓",x:0,y:0,size:1};
 const branch={...root,id:"b",parent:"root",date:"2027-06-01"};
 for(const mode of modes)for(const i of skins.keys()){
 const cards=layout([root,branch],mode);
 assert.notDeepEqual([cards[0].x,cards[0].y],[cards[1].x,cards[1].y]);
 const b=blueprint({mode,name:"毕业",style:skin(i),cards});
 for(const format of [JSON.stringify,require("yaml").stringify]){
 const copy=readBoard(format(b));assert.equal(copy.cards[1].parent,"root");assert.equal(copy.style.name,skins[i][0]);
 }
 for(const parent of ["b","missing"])assert.throws(()=>readBoard(JSON.stringify({...b,cards:[root,{...branch,parent}]})));
 }
 const extras={...branch,locked:true,opacity:.35,rotation:120,group:"a",layer:7,video:"data:video/webm;base64,AA==",crop:{left:5,right:10,top:0,bottom:0}};
 const art={...root,id:"art",kind:"arrow",color:"#123456",points:[{x:-13,y:-5},{x:13,y:5}]};
 const source={mode:"自定义轴",id:"private",name:"合成",topic:"摄影记录",axisLabel:"难度",style:skin(3),ticks:false,background:"data:image/png;base64,AA==",cards:[extras,root,art],wires:[{from:"root",to:"b"}]};
 const raw=blueprint(source);
 assert(!("id" in raw));
 for(const format of [JSON.stringify,require("yaml").stringify]){
  const parsed=readBoard(format(raw));
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)),JSON.parse(JSON.stringify((({id,...b})=>b)(source))));
 }
 for(const patch of [{wires:[{from:"root",to:"gone"}]},{background:"https://example.org"},{ticks:0},{start:"2027-02-29"}]){
  assert.throws(()=>readBoard(JSON.stringify({...raw,...patch})));
 }
 for(const patch of [{opacity:2},{video:"data:text/plain;base64,AA=="},{crop:{left:85,right:50,top:0,bottom:0}},{kind:"arrow",points:[]}]){
  assert.throws(()=>readBoard(JSON.stringify({...raw,cards:[{...extras,...patch},root]})));
 }
 assert.equal(axisLayout(source.cards,"时间轴")[0].id,"root");
 assert.equal(axisLayout(source.cards,"自定义轴")[0].id,"b");
 assert.equal(axisLayout(source.cards,"时间轴")[2].x,art.x);
 let n=0;
 const copied=duplicateSelection(source.cards,source.wires,()=>"copy"+n++,{x:40,y:40});
 assert.equal(copied.cards[0].parent,copied.cards[1].id);
 assert.notEqual(copied.cards[0].group,"a");
 assert.equal(copied.wires[0].to,copied.cards[0].id);
 assert.equal(copied.cards[0].y,40);
 const manualCard={...root,id:"manual",branch:{at:.5,manual:{x:5,y:9}}};
 const copiedManual=duplicateSelection([manualCard],[],()=>"copy-manual",{x:40,y:-20});
 assert.deepEqual(copiedManual.cards[0].branch.manual,{x:45,y:-11});
 assert.deepEqual(manualCard.branch.manual,{x:5,y:9});
 assert.equal(copiedManual.cards[0].branch.at,.5);
 assert.equal(pinDateValue("1990-01-01"),"2000-01-01");
 assert.equal(pinDateValue("2150-06-01"),"2100-12-31");
 assert.equal(pinDateValue("2026-12-26"),"2026-12-26");
 const remaining=afterRemoval(source,new Set(["root"]));
 assert.equal(remaining.cards[0].parent,undefined);
 assert.equal(remaining.wires.length,0);
 const box={width:120,height:40};
 assert.equal(wireAnchor(root,{x:300,y:0},box).x,66);
 assert.equal(wireAnchor({...root,rotation:90},{x:300,y:0},box).x,26);
 assert.equal(wireAnchor({...root,size:2},{x:0,y:200},box).y,46);
 console.log(modes.length+" studio layouts, nine styles, canvas round trips, media, order, copying and invalid input passed");
}

{
 const studio=load("lib/studio",{yaml:require("yaml")});
 const {trees,grow,parentsFor,limbsFor,onLimb,nearestBranch,makeTree,movesTreeNode}=load("lib/lifeTree",{"./studio":studio});
 const {readBoard,blueprint,skin}=studio;
 let id=0;
 const make=(title,icon)=>({id:String(++id),title,icon,x:0,y:0,size:1,date:"",note:""});
 for(const [,name] of trees){
  const data=makeTree(name,make),nodes=data.cards;
  const limbs=limbsFor(nodes);
  assert.equal(nodes.length,limbs.length);
  assert.equal(parentsFor(nodes,nodes[0]).length,name==="双生情感树"?4:0);
  assert.equal(parentsFor([...nodes,{...nodes[0],id:"sticker-test",kind:"sticker"}],nodes[0]).some(c=>c.kind==="sticker"),false);
  assert.equal(movesTreeNode([...nodes,{...nodes[0],id:"sticker-test",kind:"sticker"}],["sticker-test"],true),false);
  assert.equal(movesTreeNode(nodes,[nodes[1].id],true),true);
  assert.equal(movesTreeNode(nodes,[nodes[1].id],false),false);
  const halfway=onLimb(limbs[1],.5);
  assert.equal(nearestBranch(limbs,halfway,.1).limb.card.id,nodes[1].id);
  const root={...nodes[0],branch:{manual:{x:135,y:27}},source:{id:"sensitive",type:"event"},fileIds:["sensitive"],destination:"sensitive"};
  nodes[0]=root;
  const manual=grow(grow(nodes,false),true);
  assert.equal(manual[0].x,135);assert.equal(manual[0].y,27);
  const text=JSON.stringify(blueprint({...data,treeTemplate:name,treeMode:"自由塑形",style:skin(3),name,mode:"人生树"}));
  assert(!text.includes("sensitive"));
  assert.equal(readBoard(text).treeTemplate,name);
 }
 const {preset,pathFor,along,themes,shapes,lanes,season,modes,colorsFor,usesDynamicNodeColors}=load("lib/axisArt");
 const records=[{date:"2026-07-01",type:"place"},{date:"2026-10-01",type:"normal"}];
 assert.deepEqual(["03","06","09","12"].map(m=>season("2026-"+m+"-01")),[0,1,2,3]);
 for(const theme of themes.keys()){
  const base=preset(theme);
  for(const palette of [0,1,2,3,4])assert.equal(usesDynamicNodeColors(palette),false);
  for(const palette of [5,6,7,8,9,10,11])assert.equal(usesDynamicNodeColors(palette),true);
  for(const shape of shapes.keys())for(let lane=0;lane<lanes(shape);lane++){
   const points=pathFor({...base,shape},lane);
   for(const t of [0,.02,.5,.98,1]){
    const {x,y}=along(points,t);
    assert(Number.isFinite(x)&&Number.isFinite(y));
   }
  }
  for(const palette of modes.keys())assert(colorsFor({...base,palette},records,[]).every(s=>s.color&&s.at>=0&&s.at<=100));
 }
 console.log("Tree templates, branch geometry, local references, art paths, palettes and seasons passed");
}
{
 const yaml=require("yaml"),studio=load("lib/studio",{yaml});
 const aiImport=load("lib/aiImport",{yaml});
 const {draft,extract,outline}=load("lib/assistant",{yaml,"./studio":studio,"./aiImport":aiImport});
 const run=(v,base)=>draft(typeof v==="string"?v:JSON.stringify(v),"人生树",3,true,new Map([["学习","📖"]]),base).board;
 const before=run("生成完成\n```yaml\nname: 大学\ncards:\n  - id: a\n    title: 学习\n```\n说明");
 assert.equal(before.cards[0].icon,"📖");
 before.cards[0].note="private";before.cards[0].photo="data:image/png;base64,YQ==";
 before.cards[0].fields=[{name:"名字",value:"secret"}];
 assert.doesNotMatch(outline(before,false),/private|secret|base64/);
 const after=run({cards:[{id:"b",title:"实习",parent:"a"}]},before);
 assert.deepEqual(after.cards[0].fields,before.cards[0].fields);
 assert.equal(after.cards[0].photo,before.cards[0].photo);
 assert.equal(before.cards.length,1);
 assert.equal(extract('结果如下： {"name":"作品",} 完成').name,"作品");
 for(const item of [{id:"b",parent:"b"},{date:"2027-02-29",parent:"a"},{parent:"missing"}])assert.throws(()=>run({cards:[{title:"新节点",...item}]},before));
 console.log("Assistant extraction, privacy, copy edits, dates and cycles passed");
}

{
 const {buildDuplicateEvent,findStudioSummaryConflict}=load("lib/studioLinks");
 const original={id:"ev-original",title:"长".repeat(60),description:"摘要正文",date:"2026-12-26",category:"未分类",tags:[],x:3390,y:1490,width:320,height:200,coverAssetId:"asset-1",studioId:"board-1",collectionId:"col-1",createdAt:"2026-01-01T00:00:00.000Z",updatedAt:"2026-01-01T00:00:00.000Z"};
 const copy=buildDuplicateEvent(original,"ev-copy","2026-12-26T00:00:00.000Z");
 assert.equal(Object.hasOwn(copy,"studioId"),false);
 assert.equal(original.studioId,"board-1");
 assert.equal(copy.id,"ev-copy");
 assert.equal(copy.title,"长".repeat(52)+" · 副本");
 assert.equal(copy.x,3080);
 assert.equal(copy.y,1300);
 assert.equal(copy.coverAssetId,"asset-1");
 assert.equal(copy.createdAt,"2026-12-26T00:00:00.000Z");
 assert.equal(findStudioSummaryConflict([original,{...original,id:"ev-other",studioId:"board-2"}], "ev-new", "board-1", "col-1").id,"ev-original");
 assert.equal(findStudioSummaryConflict([original], "ev-original", "board-1", "col-1"), undefined);
 assert.equal(findStudioSummaryConflict([original,{...original,id:"ev-other",collectionId:"col-2"}], "ev-new", "board-1", "col-1").id,"ev-original");
 assert.equal(findStudioSummaryConflict([{...original,studioId:"board-2"}], "ev-new", "board-1", "col-1"), undefined);
 console.log("Studio summary links: duplicate is independent and conflicts are scoped to one collection and board");
}

{
 const {eventSnapshotCard}=load("lib/eventSnapshot");
 const event={id:"evt-source",title:"图库封面事件",description:"完整正文",date:"2026-12-26",category:"未分类",tags:["不应进入快照"],x:0,y:0,width:320,height:200,createdAt:"",updatedAt:"",coverAssetId:"asset-cover",mockImage:"data:image/png;base64,AA==",specialConfig:{glyph:"📸",fields:{地点:"西湖",人物:"同行者"}}};
 const withCover=eventSnapshotCard(event,"data:image/webp;base64,BB==");
 assert.equal(withCover.title,"图库封面事件");
 assert.equal(withCover.icon,"📸");
 assert.equal(withCover.note,"完整正文");
 assert.equal(withCover.date,"2026-12-26");
 assert.equal(withCover.photo,"data:image/webp;base64,BB==");
 assert.deepEqual(withCover.fields,[{name:"地点",value:"西湖"},{name:"人物",value:"同行者"}]);
 assert.equal(Object.hasOwn(withCover,"source"),false);
 assert.equal(Object.hasOwn(withCover,"tags"),false);
 assert.equal(eventSnapshotCard({...event,mockImage:"/mock/coast.svg"}).photo,undefined);
 const bare=eventSnapshotCard({...event,specialConfig:{}});
 assert.equal(bare.icon,"◷");
 assert.equal(bare.fields,undefined);
 assert.equal(eventSnapshotCard({...event}).photo,"data:image/png;base64,AA==");
 console.log("Event snapshot copies text, glyph, structured fields and embedded/data cover without links");
}

{
 const {findSettingsAssetUsage}=load("lib/assetUsage");
 const usage=findSettingsAssetUsage([
  {key:"studio.v1.col-a",value:[{name:"画布甲",cards:[
   {title:"图库卡片",source:{type:"asset",id:"asset-1"}},
   {title:"附件卡片",fileIds:["asset-2","asset-2",""]},
   {title:"事件引用",source:{type:"event",id:"asset-ignored"}},
   {title:"嵌入图",photo:"data:image/png;base64,AA=="},
  ]}]},
  {key:"axis.art.v1.col-a",value:{chosen:"scheme-a",list:[{id:"scheme-a",name:"方案甲",art:{
   photo:"asset-1",node:{asset:"asset-3"},overrides:{evt1:{asset:"asset-4"},evt2:{fill:"#fff"},evt3:{asset:"asset-3"}},
  }}]}},
  {key:"studio.v1.broken",value:"ignored"},{key:"profile:col-a",value:{school:"ignored"}},
 ]);
 assert.equal(usage.get("asset-1").length,2);
 assert.equal(usage.get("asset-2").length,1);
 assert.equal(usage.get("asset-3").length,1);
 assert.equal(usage.get("asset-4").length,1);
 assert.equal(usage.has("asset-ignored"),false);
 assert.equal(usage.get("asset-2")[0].kind,"canvas");
 assert.equal(usage.get("asset-4")[0].kind,"art");
 assert.match(usage.get("asset-1")[0].label,/主题画布「画布甲」/);
 assert.match(usage.get("asset-4")[0].label,/时间轴设计「方案甲」/);
 const savedUsage=findSettingsAssetUsage([], [{id:"p",name:"艺术轴",display:{
   background:{type:"image",imageAssetId:"bg"},art:{photo:"bg",node:{asset:"node"},overrides:{e:{asset:"other"}}}
 }}]);
 for(const id of ["bg","node","other"])assert.deepEqual(savedUsage.get(id).map(item=>item.key),["presentation:p"]);
 console.log("Settings asset usage covers canvas references, attachments and timeline art with deduplication");
}

{
 const {collectionSettingKeys}=load("lib/collectionSettings");
 assert.deepEqual(collectionSettingKeys("col-x"),["studio.v1.col-x","axis.art.v1.col-x","people:col-x","profile:col-x","relationship-network.v1.col-x"]);
 assert.equal(new Set(collectionSettingKeys("col-x")).size,5);
 console.log("Collection deletion removes only its five scoped settings keys");
}

{
 const {photoSize,resizePhoto}=load("features/timeline/photoSize");
 for(const [w,h] of [[1600,900],[900,1600],[512,512],[400,4200],[6000,680]]){
 const a=photoSize(w,h,320);
 for(const handle of ["e","s","se"])for(const d of [-500,10,600]){
 const b=resizePhoto(a.width,a.height,d,d,handle);
 assert.ok(Math.abs(b.width/b.height-w/h)<1e-7);
 assert.ok(Math.max(b.width,b.height)<=520.001);
 }
 }
 console.log("Original photo ratio and all resize handles passed");
}

for(const days of [365,91,30,7]){
 const w=1060,date="2026-12-26",cam=axis.yearView(w,600,date,days);
 assert.ok(Math.abs(axis.dateToAxisX(date)*cam.zoom+cam.panX-w/2)<.001);
 assert.ok(Math.abs(axis.axisXToTime((w-cam.panX)/cam.zoom)-axis.axisXToTime(-cam.panX/cam.zoom)-days*86400000)<1);
}
console.log("All four today spans are centered");

async function testServiceWorkerCacheScope() {
 const vm = require("node:vm");
 const source = fs.readFileSync("public/service-worker.js", "utf8");
 const cacheName = source.match(/const CACHE_NAME = "([^"]+)"/)[1];
 const existing = new Map([[cacheName, {}], ["life-workshop-shell-v2", {}], ["other-app-cache-v1", {}]]);
 let activate;
 const deleted = [];
 const self = {
  location: { origin: "https://life-workshop.example" },
  addEventListener: (type, listener) => { if (type === "activate") activate = listener; },
  skipWaiting: () => undefined,
  clients: { claim: () => undefined },
 };
 const caches = {
  keys: async () => [...existing.keys()],
  delete: async key => { deleted.push(key); return existing.delete(key); },
 };
 vm.runInNewContext(source, { self, caches, URL, Response }, { filename: "public/service-worker.js" });
 assert.equal(typeof activate, "function");
 let pending;
 activate({ waitUntil: promise => { pending = promise; } });
 await pending;
 assert.deepEqual(deleted, ["life-workshop-shell-v2"]);
 assert.deepEqual([...existing.keys()].sort(), [cacheName, "other-app-cache-v1"].sort());
 console.log("Service worker only removes obsolete life-workshop caches and preserves same-origin other apps");
}
testServiceWorkerCacheScope().catch(error => { console.error(error); process.exitCode = 1; });
