// Run without IndexedDB or a real user profile. Browser tests exercise the actual Dexie transaction.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function unit(name,deps={}) {
  const module={exports:{}};
  const {outputText} = ts.transpileModule(fs.readFileSync("src/lib/"+name+".ts","utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  new Function("exports","require",outputText)(module.exports,id=>{
    assert.ok(id in deps, "Unexpected import: "+id);
    return deps[id];
  });
  return module.exports;
}
const rules=unit("eventPolicy");
const {eventPolicy:pick,newEventPolicy,validateDecision}=rules;
const today="2026-12-28", yesterday="2026-12-27", tomorrow="2026-12-29";
const fresh = newEventPolicy();
assert.deepEqual(fresh,{agendaPreference:"auto",archivePolicy:"memory",occurrenceStatus:"pending"});
let count=0;
for(const date of [yesterday,today,tomorrow])
for(const archivePolicy of ["memory","ordinary","hidden"])
for(const agendaPreference of ["auto","include","exclude"])
for(const occurrenceStatus of ["pending","occurred","notOccurred","cancelled"]) {
  const e=Object.freeze({date,agendaPreference,archivePolicy,occurrenceStatus});
  const v=pick(e,today), real=occurrenceStatus==="occurred", active=occurrenceStatus==="pending";
  const normal=archivePolicy!=="hidden", opted=agendaPreference!=="exclude";
  assert.equal(v.agenda, normal && active && opted && date>=today);
  assert.equal(v.overdue, normal && active && opted && date<today);
  assert.equal(v.history, real && archivePolicy==="memory" && date<=today);
  assert.equal(v.daily,date<today ? v.history : normal && (active || real && date===today));
  assert.equal(v.review,date<today && active);
  assert.equal(v.conflict,date>today && (real || occurrenceStatus==="notOccurred"));
  if(v.conflict) assert.throws(()=>validateDecision(e,today));
  else validateDecision(e,today);
  count++;
}
assert.equal(count,108);
const old=Object.freeze({date:yesterday});
assert.ok(pick(old,today).legacy && pick(old,today).daily && !pick(old,today).history);
for (const bad of [{date:"2025-02-29"},{date:yesterday,archivePolicy:"null"},{date:yesterday,occurrenceStatus:"bad"}]) {
  const p=pick(bad,today);
  assert.equal(p.phase,"invalid");
  assert.ok(!p.agenda && !p.daily && !p.history && !p.overdue);
}
const annual={date:"2024-02-29",specialConfig:{yearly:true},eventType:"anniversary",occurrenceStatus:"occurred"};
assert.equal(pick(annual,today).nextDate,"2028-02-29");
assert.ok(pick(annual,today).agenda);
assert.ok(!pick({...annual,specialConfig:{yearly:true,completed:true}},today).agenda);
const holiday={...fresh,date:yesterday,eventType:"holiday",specialConfig:{endDate:tomorrow}};
assert.ok(pick(holiday,today).agenda && !pick(holiday,tomorrow).review);
assert.ok(pick(holiday,"2026-12-30").review);
const {buildDuplicateEvent}=unit("studioLinks");
const source={id:"abc",date:yesterday,title:"来源",occurrenceStatus:"occurred",archivePolicy:"hidden",agendaPreference:"exclude"};
const duplicate=buildDuplicateEvent(source,"copy",today);
assert.equal(duplicate.archivePolicy,"hidden");
assert.equal(duplicate.occurrenceStatus,"pending");
assert.equal(duplicate.agendaPreference,"auto");
const {buildHome}=unit("home",{"./eventPolicy":rules});
const home=buildHome([old,{...fresh,id:"1",date:tomorrow},{...fresh,id:"1",date:tomorrow},source]
  .map(e=>({...e,collectionId:"a"})),"a",[{id:"1",startDate:tomorrow}],[],[],{},today);
assert.deepEqual(home.plans.map(p=>p.global),[true,false]);
assert.equal(home.recent.length,0);
assert.equal(home.legacyCount,1);
const all=new Map([["a",{...old,id:"a",updatedAt:yesterday}],["b",{...fresh,date:tomorrow,id:"b",updatedAt:yesterday}]]);
const db={transaction:async(_mode,_table,cb)=>cb(),events:{
  bulkGet:async ids=>ids.map(id=>all.get(id)),bulkPut:async rows=>rows.forEach(e=>all.set(e.id,e))
}};
const {decideEvents,reschedule}=unit("eventDecisions",{"../db":{db},"../importantEvents":{localDateKey:()=>today},"./eventPolicy":rules});
(async()=>{
  const rows=()=>[...all.values()];
  const before=rows();
  const mark={occurrenceStatus:"occurred"};
  await assert.rejects(decideEvents(rows(),["a","b"],mark));
  assert.deepEqual(rows(),before);
  const undo=await decideEvents(rows(),["a","a"],mark);
  assert.ok(pick(all.get("a"),today).history);
  await assert.rejects(decideEvents(before,["a"],{archivePolicy:"ordinary"}));
  await undo();
  assert.equal(Object.hasOwn(all.get("a"),"occurrenceStatus"),false);
  await assert.rejects(undo());
  const stale=await decideEvents(rows(),["a","b"],{agendaPreference:"exclude"});
  await decideEvents(rows(),["b"],{archivePolicy:"hidden"});
  await assert.rejects(stale());
  assert.equal(all.get("a").agendaPreference,"exclude");
  assert.equal(all.get("b").archivePolicy,"hidden");
  global.window={confirm:()=>false};
  assert.equal(reschedule(source,tomorrow),null);
  global.window.confirm=()=>true;
  assert.deepEqual(reschedule(source,tomorrow),{occurrenceStatus:"pending"});
  assert.deepEqual(reschedule({...source,occurrenceStatus:"pending"},tomorrow),{});
  console.log("108 combinations, legacy, invalid, recurrence, duplication, rescheduling, atomic review and stale undo passed");
})().catch(err=>{console.error(err);process.exitCode=1;});
