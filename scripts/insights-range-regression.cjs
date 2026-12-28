// Run in a standalone Node process. All fixtures use local calendar dates.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, filename) => {
  mod._compile(ts.transpile(fs.readFileSync(filename, "utf8"), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  }), filename);
};
const { analyzeTimeAllocation, analyzeMood } = require("../src/analytics/timeAnalysis");

const RealDate = Date;
let now = "2024-04-01T12:00:00";
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return new RealDate(now).getTime(); }
};
const event = date => ({ id: date, date, category: "study", mood: { valence: 0.5 }, focusScore: 0.75 });
const span = (startTime, endTime) => ({ eventId: "2024-04-01", startTime, endTime });
try {
  for (const [range, first, previous] of [
    ["30", "2024-03-03", "2024-03-02"],
    ["90", "2024-01-03", "2024-01-02"],
    ["365", "2023-04-03", "2023-04-02"],
  ]) {
    const events = [previous, first, "2024-04-01", "2024-04-02"].map(event);
    const intervals = [
      span(previous + "T23:30", first + "T00:15"),
      span(previous + "T22:00", first + "T00:00"),
      span("2024-04-01T23:45", "2024-04-02T01:00"),
      span("2024-04-02T00:00", "2024-04-02T02:00"),
      span("bad", "2024-04-01T10:00"),
      span("2024-04-01T10:00", "2024-04-01T09:00"),
    ];
    const snapshot = JSON.stringify([events, intervals]);
    const stats = analyzeTimeAllocation(events, intervals, range);
    assert.equal(stats.totalMinutes, 30, range + " day window");
    assert.equal(stats.intervalCount, 2);
    assert.equal(stats.averageMinutes, 15);
    assert.equal(stats.categories[0].minutes, 30);
    assert.equal(stats.heatmap.flat().reduce((a,b) => a+b), 0.5);
    assert.equal(stats.focusSlots[0].minutes, 15);
    assert.equal(stats.focusSlots[5].minutes, 15);
    assert.equal(stats.focusSampleCount, 2);
    assert.equal(stats.moodSampleCount, 2);
    const mood = analyzeMood(events, range);
    assert.equal(mood.categories[0].count, 2);
    assert.equal(mood.points.length, Number(range));
    assert.equal(mood.points[0].date, first);
    assert.equal(mood.points.at(-1).date, "2024-04-01");
    assert.equal(mood.points.reduce((n, p) => n + p.count, 0), 2);
    assert.equal(JSON.stringify([events, intervals]), snapshot);
  }
  const events = ["2023-01-01", "2024-04-01", "2024-04-02"].map(event);
  assert.equal(analyzeMood(events, "all").categories[0].count, 2);
  assert.equal(analyzeTimeAllocation(events, [], "all").focusSampleCount, 2);
  now = "2024-04-02T00:01:00";
  assert.equal(analyzeMood(events, "all").categories[0].count, 3);
  assert.equal(analyzeTimeAllocation(events, [], "30").moodSampleCount, 2);
  for (const day of ["2024-03-10", "2024-11-03"]) {
    now = day + "T12:00:00";
    const start = day + "T00:00", end = day + "T04:00";
    const expected = (Date.parse(end) - Date.parse(start)) / 60000;
    const stats = analyzeTimeAllocation(events, [span(start, end)], "30");
    assert.equal(stats.totalMinutes, expected);
    assert.equal(stats.focusSlots[0].minutes, expected);
  }
  console.log("Insights ranges passed:", Intl.DateTimeFormat().resolvedOptions().timeZone);
} finally {
  global.Date = RealDate;
}
