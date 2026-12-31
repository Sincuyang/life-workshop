// Run with node scripts/memory-picker-regression.cjs [combined candidate root].
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(process.argv[2] || ".", "src");
function load(file, imports = {}) {
  const out = {};
  const js = ts.transpile(fs.readFileSync(path.join(root,file),"utf8"), {
    target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
  });
  new Function("exports","require",js)(out, n => Object.hasOwn(imports,n) ? imports[n] : require(n));
  return out;
}
const timeline = (file,deps) => load("features/timeline/"+file,deps);
const coords = timeline("coords.ts");
const projection = timeline("memoryProjection.ts", {"./coords":coords});
const plan = timeline("playbackPlan.ts",{"./coords":coords,"./memoryProjection":projection,
  "../../lib/memoryPlayback":load("lib/memoryPlayback.ts")});
const policy = load("lib/eventPolicy.ts");
const session = load("lib/memory/session.ts",{"../eventPolicy":policy});
const {currentUrls,playerEntries,selectedReel} = timeline("sessionSource.ts", {
  "../../lib/eventPolicy":policy, "../../db":{}, "../../importantEvents":{}, "../../lib/memory/playbackShelf":{},
  "../../lib/memory/session":session, "./playbackPlan":plan,
});
const {MemoryPicker} = timeline("MemoryPicker.tsx", {
  "../../components/ui/dialog":{DialogTitle:"h2",DialogDescription:"p"},
  "../../lib/memory/session":session, "./memoryPicker.css":{},
});
const space="demo", today="2026-12-01", day="2024-03-02";
const stamp={workspaceId:space,createdAt:day,updatedAt:day,sortKey:"a"};
const originals=[day,"1998-10-01",undefined].map((captureDay,i)=>({
  ...stamp,id:"p"+i,kind:"image",name:"影像"+i,captureDay,byteRevision:1,
}));
const shelf={space,workspaceName:"旅行",
  albums:[{...stamp,id:"a",name:"沿路的风景",coverAssetId:"p0",sortMode:"manual"}],
  timelines:[{...stamp,id:"t",name:"我的路线"}],originals,
  members:originals.map(a=>({...stamp,id:"m"+a.id,albumId:"a",assetId:a.id})),
  entries:[{...stamp,id:"l",timelineId:"t",eventId:"e"}],
  events:[{...stamp,occurrenceStatus:"occurred",archivePolicy:"memory",id:"e",date:day,title:"到达山顶",description:"正文",coverAssetId:"p0"}],
};
const input=session.storySessionInput({shelf,refs:[]},"one");
const library={shelf,input,important:[]};
const initial={space,asOfDay:today,sources:[],placement:"card",showImages:true,showDescriptions:true,showTitles:true};
const urls=currentUrls(library,originals,{p0:"blob:zero",p1:"blob:old",p2:"blob:tail",foreign:"blob:denied"});
assert.equal(urls.foreign,undefined);
assert.equal(currentUrls(library,[{...originals[0],byteRevision:2}],urls).p0,undefined);
assert.deepEqual(Object.keys(currentUrls(null,originals,urls)),[]);
function render(request, picked, available = urls) {
  return renderToStaticMarkup(React.createElement(MemoryPicker,{library,urls:available,initial:request,picked,apply(){},cancel(){}}));
}
const empty=render(initial);
assert.match(empty,/请先选择/);
assert.match(empty,/data-pick-apply="true" disabled/);
assert.match(empty,/沿路的风景/);
assert.match(empty,/blob:zero/);
assert.equal((empty.match(/data-pick-tab=/g)||[]).length,5);
assert.doesNotMatch(render({...initial,showImages:false}),/blob:|照片与视频|核对影像/);
assert.match(render({...initial,from:today,to:day}),/开始日期不能晚于结束日期/);
const request={...initial,sources:[{kind:"timeline",id:"t"},{kind:"event",id:"e"}]};
const selected=session.resolveMemorySession(input,request);
assert.equal(selected.entries.length,1);
assert.match(render(initial,{request,session:selected}),/播放 1 条/);
assert.match(render(initial,{request,session:selected}),/恢复默认/);
const movie={...request,mediaOnly:true,allowUndatedTail:true,sources:[...request.sources,{kind:"album",id:"a"}]};
const resolved=session.resolveMemorySession(input,movie);
assert.equal(resolved.entries.length,3);
const unloaded=render(movie,undefined,{});
assert.match(unloaded,/3 个影像尚未载入/);
assert.match(unloaded,/data-pick-apply="true" disabled/);
assert.match(render(movie,undefined,{p0:urls.p0}),/播放 1 条/);
const list=playerEntries(resolved,urls,new Set());
assert.equal(list.length,3);
assert.equal(playerEntries(resolved,urls,new Set(["blob:zero"])).length,2);
assert.equal(playerEntries(resolved,{},new Set()).length,0);
assert.doesNotMatch(JSON.stringify(resolved),/blob:/);
assert.equal(session.resolveMemorySession(input,{...movie,excludeMedia:["p0"]}).entries.length,2);
for (const layout of ["card","bottom","center","single","wall"]) for(const unit of Object.keys(plan.units)){
  for (const reverse of [false,true]){
    const reel=selectedReel(list,layout,unit,{...plan.defaults(),reverse},today);
    const extra=layout==="card"&&unit==="single";
    assert.equal(reel.frames.length,extra?3:1);
    assert.equal(reel.excluded,extra?0:2);
    if(extra){
      assert.deepEqual(reel.frames.map(f=>f.start),reverse?[day,"1998-10-01","日期未知"]:["1998-10-01",day,"日期未知"]);
      assert.equal(reel.totalMs,18000);
      assert.equal(plan.atTime(reel,12001).frame.start,"日期未知");
      const dated={...reel,frames:reel.frames.filter(f=>f.entries[0].date)};
      assert.equal(plan.frameAtDate(dated,"1998-10-01").start,"1998-10-01");
    }
  }
}
console.log("M5 picker SSR, selection, privacy, stale URLs, dedup, date seek and 60 playback combinations passed");

// For an old workspace the picker must hide empty sources and hidden dates.
const legacy = renderToStaticMarkup(React.createElement(MemoryPicker, {
  library:{...library,rules:{showDate:false},shelf:{...shelf,albums:[],timelines:[]}},
  urls,initial,apply(){},cancel(){},
}));
assert.equal((legacy.match(/data-pick-tab=/g)||[]).length,3);
assert.match(legacy,/到达山顶/);
assert.doesNotMatch(legacy,/2024-03-02/);

async function shelfBoundary() {
  const index = values => ({where:key=>{
    assert.equal(key,"assetId");
    return {anyOf:ids=>({uniqueKeys:async()=>values.filter(id=>ids.includes(id)),
      toArray:async()=>values.filter(id=>ids.includes(id)).map(assetId=>({id:"edge-"+assetId,assetId,
        albumId:assetId==="foreignAlbum"?"other":"a",removedAt:"2026-01-01",ruleOnly:assetId==="loose"}))})};
  }});
  const db = {
    transaction:async (mode,_,read)=>{assert.equal(mode,"r");return read();},
    assetRefs:index(["elsewhere"]),albumAssets:index(["foreignAlbum","loose","restored","elsewhere"]),
    events:{toArray:async()=>[{coverAssetId:"foreignCover"}]},
  };
  const records = ["loose","elsewhere","foreignAlbum","foreignCover","restored"].map(id=>({...originals[0],id}));
  const {readPlaybackShelf} = load("lib/memory/playbackShelf.ts", {
    "../eventPolicy":policy,"./session":session,"../../db":{db},"../../importantEvents":{localDateKey:()=>today},
    "../presentationSchemes":{filterPresentationEvents:rows=>rows},
    "./schema":{active:row=>!row.removedAt && !row.deletedAt},
    "./groupingRepository":{readStoryShelf:async()=>({refs:[],shelf:{
      ...shelf,originals:[...originals,...records],
      members:[...shelf.members,...records.map(a=>({id:"edge-"+a.id,revision:3,albumId:shelf.albums[0].id,assetId:a.id,automatic:true}))],
      events:[...shelf.events,{id:"later",date:"2099-03-04"}],
    }})},
  });
  const visible = await readPlaybackShelf(space);
  assert.deepEqual(visible.events.map(e=>e.id),["e"]);
  assert.deepEqual(visible.originals.map(a=>a.id),["p0","p1","p2","loose","restored"]);
  assert.deepEqual((await readPlaybackShelf(space,{showImages:false})).originals,[]);
  assert.deepEqual((await readPlaybackShelf(space,{eventMode:"include"})).originals.map(a=>a.id),["p0"]);
  console.log("Legacy picker, album membership and loose import privacy passed");
}
shelfBoundary().catch(error=>{console.error(error);process.exitCode=1});
