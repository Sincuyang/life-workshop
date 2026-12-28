// T13. Pure source fixtures only. The isolated K76 branch can bind the
// previously approved dependency tree via LW_GROUPING_DEPS without copying it.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ts = require("typescript");
const deps = process.env.LW_GROUPING_DEPS || ".";
function load(root,name,imports={}) {
  const source=fs.readFileSync(path.join(root,"src",name+".ts"),"utf8");
  const compiled=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const out={};
  new Function("exports","require",compiled)(out,id=>{
    assert.ok(Object.hasOwn(imports,id),"Unexpected dependency of the pure grouping module: "+id);
    return imports[id];
  });
  return out;
}
const coords=load(deps,"features/timeline/coords");
const projection=load(deps,"features/timeline/memoryProjection",{"./coords":coords});
const metadata=load(deps,"lib/memory/import/metadata");
const {pendingReason,suggestGroups,editGroup,moveSelected,splitGroup,groupDecisions} =
  load(".","features/timeline/memoryGrouping",{
    "./coords":coords, "./memoryProjection":projection, "../../lib/memory/import/metadata":metadata,
  });
function photo(id,day,time,extra={}) {
  return Object.freeze({id,name:id+".jpg",type:"image/jpeg",kind:"image",size:23,category:"照片",tags:[],
    createdAt:"2026-03-03T00:00:00Z",captureDay:day,captureTime:time,timeSource:"exif",...extra});
}
const known = [
  photo("morning","2025-08-02","00:10",{captureOffset:"+12:00",captureInstant:"2025-08-01T12:10:00.000Z"}),
  photo("night","2025-08-01","23:55",{captureOffset:"-08:00",captureInstant:"2025-08-02T07:55:00.000Z"}),
  photo("unknown",undefined,undefined,{timeSource:"unknown"}),
];
const empty=new Set();
const groups=suggestGroups(known);
assert.deepEqual(groups.groups.map(group=>[group.date,group.assetIds]),[
  ["2025-08-01",["night"]],["2025-08-02",["morning"]],
],"saved calendar dates, not UTC instants or import times");
assert.deepEqual(groups.pending,["unknown"]);
assert.deepEqual(groupDecisions(groups,known,[],empty).flatMap(g=>g.assetIds),["night","morning"]);
const original=structuredClone(groups);
let draft=moveSelected(groups,new Set(["night"]),groups.groups[1].key);
assert.equal(draft.groups.length,1);
const target=draft.groups[0].key;
draft=moveSelected(draft,new Set(["unknown"]),target);
draft=editGroup(draft,target,{title:"  夜行  "});
assert.deepEqual(groupDecisions(draft,known,[],empty),
  [{date:"2025-08-02",title:"夜行",assetIds:["night","morning","unknown"]}]);
assert.deepEqual(groups,original,"original draft remains usable for undo and cancellation");
assert.equal(known[2].captureDay,undefined);
draft=editGroup(draft,target,{date:"2025-08-03"});
assert.equal(groupDecisions(draft,known,[],empty)[0].date,"2025-08-03");
assert.equal(known[0].captureDay,"2025-08-02");
assert.equal(known[1].captureDay,"2025-08-01");
assert.throws(()=>groupDecisions(editGroup(draft,target,{title:"   "}),known,[],empty),/标题/);
assert.throws(()=>groupDecisions(editGroup(draft,target,{date:"2025-02-29"}),known,[],empty),/日期/);
assert.throws(()=>groupDecisions(draft,known.slice(1),[],empty),/选片范围/);
assert.throws(()=>moveSelected(draft,new Set(["night"]),"deleted"),/目标分组/);

const events=[
  Object.freeze({id:"e1",collectionId:"another-column",date:"2021-02-28",title:"以前的旅行"}),
  Object.freeze({id:"e2",collectionId:"current",date:"2026-11-01",title:"我的秋天"}),
];
const memberIds=new Set(["e2"]);
draft=editGroup(draft,target,{eventId:"e1"});
const linked=groupDecisions(draft,known,events,memberIds)[0];
assert.deepEqual(linked,{eventId:"e1",title:"以前的旅行",date:"2021-02-28",addToLine:false,assetIds:["night","morning","unknown"]});
draft=editGroup(draft,target,{addToLine:true});
assert.equal(groupDecisions(draft,known,events,memberIds)[0].addToLine,true);
assert.equal(memberIds.has("e1"),false);
assert.equal(events[0].collectionId,"another-column");
assert.throws(()=>groupDecisions(draft,known,events.slice(1),memberIds),/事件已不可用/);
const changed=editGroup(editGroup(draft,target,{eventId:"e2"}),target,{eventId:"e1"});
assert.equal(groupDecisions(changed,known,events,memberIds)[0].addToLine,false,"consent is per destination");
assert.equal(groupDecisions(draft,known,events,new Set(["e1"]))[0].addToLine,false);
const separate=splitGroup(draft,target);
assert.equal(separate.groups.length,3);
assert.equal(separate.groups.filter(g=>g.eventId).length,1,"a split must not silently repeat an existing link");
assert.throws(()=>groupDecisions(editGroup(separate,separate.groups[1].key,{eventId:"e1"}),known,events,memberIds),/同一事件/);
const moved=moveSelected(draft,new Set(["unknown","morning"]),"pending");
assert.deepEqual(moved.pending,["morning","unknown"]);
assert.deepEqual(groupDecisions(moved,known,events,memberIds)[0].assetIds,["night"]);
const manual=moveSelected(moved,new Set(["unknown"]),"new");
assert.equal(manual.groups[1].date,"","unknown cannot inherit a fabricated event day");
assert.throws(()=>groupDecisions(manual,known,events,memberIds),/日期/);
const attached=editGroup(manual,manual.groups[1].key,{eventId:"e2"});
assert.equal(groupDecisions(attached,known,events,memberIds)[1].date,events[1].date);
assert.equal(groupDecisions(moveSelected(draft,new Set(["morning"]),"new"),known,events,memberIds).length,2);

const sameDay=[
  photo("day","2024-02-29",undefined,{capturePrecision:"day"}),
  photo("z","2024-02-29","09:10:00.100"),
  photo("a","2024-02-29","09:10:00.1"),
  photo("early","2024-02-29","09:10"),
  photo("night","2024-02-29","23:59:59.999999999"),
  photo("manual","2024-02-29","01:00",{timeSource:"manual",captureOriginal:{captureDay:"2007-01-01"}}),
];
assert.deepEqual(suggestGroups([...sameDay,sameDay[0]]).groups[0].assetIds,["manual","early","z","a","night","day"]);
const bad=[
  photo("none",undefined),photo("unknown","2025-01-01",undefined,{timeSource:"unknown"}),
  photo("invalid","2023-02-29"),photo("malformed","2025-08-01","24:01"),
  photo("offset","2025-08-01","18:20",{captureOffset:"+16:00"}),
  photo("before","1999-12-31"),photo("after","2101-01-01"),
];
assert.equal(suggestGroups(bad).groups.length,0);
assert.equal(suggestGroups(bad).pending.length,bad.length);
assert.equal(pendingReason(bad[0]),"无可靠拍摄日期");
assert.equal(pendingReason(bad[2]),"拍摄时间无效");
assert.equal(pendingReason(bad[5]),"超出时间轴范围");
assert.throws(()=>groupDecisions(suggestGroups(bad),bad,[],empty),/建立分组/);
assert.deepEqual(suggestGroups([photo("end","2100-12-31"),photo("start","2000-01-01")])
  .groups.map(g=>g.date),["2000-01-01","2100-12-31"]);
console.log("MEMORY_GROUPING_REGRESSION_PASSED");
