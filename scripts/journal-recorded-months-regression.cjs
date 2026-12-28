const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, filename) => {
  mod._compile(ts.transpile(fs.readFileSync(filename, "utf8"), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  }), filename);
};
const { recordedMonths } = require("../src/features/journal/recordedMonths");
const { monthFromIndex, CALENDAR_TOTAL_MONTHS } = require("../src/lib/calendar");
const days = new Map([
  ["2024-02-29", [1, 2]], ["2024-02-08", [3]], ["2000-01-01", [4]],
  ["2023-02-29", [5]], ["2100-02-29", [6]], ["2024-02-00", [7]],
  ["1999-12-31", [8]], ["2101-01-01", [9]], ["", [10]], ["2025-01-01", []],
]);
const photos = new Map([["2024-02-29", [1]], ["2100-12-31", [2]], ["2024-02-01", [3]]]);
const snapshot = JSON.stringify([...days, ...photos]);
assert.deepEqual(recordedMonths(new Map(), new Map()), []);
assert.deepEqual(recordedMonths(days, photos), [
  { month: "2100-12", first: "2100-12-31", count: 1 },
  { month: "2024-02", first: "2024-02-01", count: 3 },
  { month: "2000-01", first: "2000-01-01", count: 1 },
]);
assert.equal(JSON.stringify([...days, ...photos]), snapshot);
const all = new Map(Array.from({ length: CALENDAR_TOTAL_MONTHS }, (_, i) => [monthFromIndex(i) + "-01", [1]]));
assert.equal(recordedMonths(all, all).length, 1212);
console.log("Recorded months passed: unique days, studio-only photos, invalid dates, leap days and 1212 months");
