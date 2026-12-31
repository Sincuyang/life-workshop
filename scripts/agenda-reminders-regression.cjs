const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(file, deps = {}) {
  const output = ts.transpileModule(fs.readFileSync("src/" + file + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const exports = {};
  new Function("exports", "require", output.outputText)(exports, id => {
    assert.ok(deps[id], "unexpected dependency: " + id);
    return deps[id];
  });
  return exports;
}
const { planReminder, reminderAt, grace } = load("features/reminders/plan", {
  "../../importantEvents": load("importantEvents"),
  "../../lib/eventPolicy": load("lib/eventPolicy")
});
const day = "2030-01-01";
const now = new Date("2029-12-30T10:00:00").getTime();
const rule = { id:"event:x", owner:"created", time:"09:00", lead:0, since:now };
const row = { id:"x", title:"安排", createdAt:"created", date:day, occurrenceStatus:"pending" };
const item = { id:"x", title:"考试", createdAt:"created", startDate:day };
const plan = (fields = {}, pref = {}, at = now) => planReminder({ ...rule, ...pref }, { ...row, ...fields }, at);
assert.equal(plan().at, +new Date(day + "T09:00"));
assert.equal(planReminder(rule, item, now), undefined);
assert.equal(planReminder({...rule,id:"important:x"},item,now).title,"考试");
for (const patch of [
  {archivePolicy:"hidden"}, {agendaPreference:"exclude"}, {occurrenceStatus:"cancelled"},
  {occurrenceStatus:"notOccurred"}, {occurrenceStatus:"occurred"}, {specialConfig:{completed:true}},
  {date:"2030-02-29"}, {date:"2028-09-10"}, {createdAt:"replaced"}, {agendaPreference:"bad"}
]) assert.equal(plan(patch), undefined, JSON.stringify(patch));
for (const value of ["24:00", "09:61", "", "7:15"]) assert.ok(Number.isNaN(reminderAt(day,value,0)));
for (const lead of [-1, 1.5, 1441, NaN]) assert.ok(Number.isNaN(reminderAt(day,"08:00",lead)));
const deadline = (minutes) => ({eventType:"deadline",specialConfig:{dueTime:"00:15",reminderMinutes:minutes}});
assert.equal(plan(deadline(0)),undefined);
assert.equal(plan(deadline(30)).at,+new Date("2029-12-31T23:45"));
assert.equal(plan({eventType:"countdown", specialConfig:{targetTime:"10:15"}}).time,"10:15");
assert.equal(plan({eventType:"activity", specialConfig:{clock:"12:15"}}).time,"12:15");
assert.equal(plan({}, {lead:1440}).at,+new Date("2029-12-31T09:00"));
assert.equal(plan({}, {since:plan().at+1}),undefined);
assert.equal(plan({}, {}, plan().at+grace+1),undefined);
const annual = {eventType:"anniversary",date:"2024-02-29",specialConfig:{yearly:true},occurrenceStatus:"occurred"};
assert.equal(plan(annual).day,"2032-02-29");
assert.equal(plan(annual,{},+new Date("2032-02-29T23:00")).day,"2036-02-29");
console.log("PASS local times, source identities, policy, cancellation, annual leap days, clocks, across midnight and old alarms");
