// Pure probes against the actual list helpers. No DOM, database or user files.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function helpers(path, names, bindings = {}) {
  const source = ts.createSourceFile(path, fs.readFileSync("src/" + path, "utf8"), ts.ScriptTarget.Latest, true);
  const functions = source.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
  assert.equal(functions.length, names.length, "Missing list helper in " + path);
  const code = functions.map(node => node.getText(source)).join("\n") + "\nreturn {" + names.join(",") + "};";
  const js = ts.transpile(code, {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS});
  return new Function("exports", ...Object.keys(bindings), js)({}, ...Object.values(bindings));
}

// Native scroll offsets can fall between groups or equal the bottom edge exactly.
const { firstVisibleDay, nearestDay } = helpers("features/timeline/VerticalTimeline.tsx", ["firstVisibleDay", "nearestDay"]);
let reads = 0;
const rows = Array.from({length:4096}, (_,i) => ({
  bottom:i * 50,
  getBoundingClientRect() { reads++; return { bottom:this.bottom }; },
}));
assert.equal(firstVisibleDay([], 0), undefined);
for (const top of [-1, 0, .25, 525, 175072, 204750, 300000]) {
  reads = 0;
  assert.equal(firstVisibleDay(rows, top), rows.find(row => row.bottom > top) ?? rows.at(-1));
  assert.ok(reads <= 13, "scroll must not scan all day rectangles");
}
reads = 0;
assert.equal(firstVisibleDay(rows, 175072), rows[3502]);
console.log("Vertical: day 3502 of 4096,", reads, "geometry reads (linear scan 3503)");
const dates = ["2028-03-02","2028-02-29","2028-02-29","2028-02-25"].map((date,i) =>
  ({dataset:i === 1 ? { verticalDate:date } : { verticalDay:date }}));
assert.equal(nearestDay([], "2028-02-25"), undefined);
assert.equal(nearestDay(dates, "2028-02-29"), dates[1]);
assert.equal(nearestDay(dates, "2028-03-01"), dates[0]);
assert.equal(nearestDay(dates, "2028-02-26"), dates[3]);

// Preserve prefix preference, tie order, multi-token matching, tags and favorites.
const { buildSearchIndex, searchIndex } = helpers("pages/SearchPage.tsx", ["buildSearchIndex", "searchIndex"]);
const items = Array.from({length:600}, (_,i) => ({
  key:"k"+i, title:i%3 ? "Spring 旅行 "+i : "上海 "+i, subtitle:i%4 ? "城市" : "SPRING",
  meta:"2028年", tags:i%5 ? ["朋友"] : ["家人"], updatedAt:"2028-02-0"+(i%9+1),
  type:["event","asset","workspace","collection"][i%4],
}));
const snapshot = JSON.stringify(items);
const index = buildSearchIndex(items);
const favorites = new Set(items.filter((_,i) => i%2).map(row => row.key));
for (const query of ["","spring","旅行","朋友 spring","城市 2028","xxxx"]) {
  for (const type of ["all","event","asset"]) for (const tag of ["","家人"]) for (const keys of [null,favorites]) {
    const expected = items.filter(item => (type === "all" || item.type === type) &&
      (!keys || keys.has(item.key)) && (!tag || item.tags.includes(tag)) &&
      query.split(" ").every(word => [item.title,item.subtitle,item.meta,...item.tags].join(" ").toLowerCase().includes(word)))
      .sort((a,b) => Number(b.title.toLowerCase().startsWith(query)) - Number(a.title.toLowerCase().startsWith(query))
        || b.updatedAt.localeCompare(a.updatedAt));
    assert.deepEqual(searchIndex(index,query,type,tag,keys), expected);
  }
}
assert.equal(JSON.stringify(items), snapshot);

// Cross-check the optimized lookup against the actual unindexed media and record readers.
const { resolveEventMedia } = helpers("features/timeline/eventMedia.ts", ["resolveEventMedia"]);
const entries = {};
const library = ts.transpile(fs.readFileSync("src/lib/libraryEntries.ts","utf8"),
  {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS});
new Function("exports", "require", library)(entries, id => {
  if (id === "../features/timeline/eventMedia") return {resolveEventMedia};
  assert.equal(id, "../features/timeline/specialEvents");
  return {specialEventTypeMeta:{activity:{label:"日常活动"}}};
});
const { buildLibraryEntries } = helpers("pages/AssetLibraryPage.tsx", ["buildLibraryEntries"], entries);
let idReads = 0;
const assets = Array.from({length:512}, (_,i) => ({
  get id(){ idReads++; return "a"+i; }, name:"素材"+i, createdAt:"2028-02-29", kind:i%2 ? "image" : "video",
}));
const urls = Object.fromEntries(assets.map((item,i) => [item.id,"blob:test-"+i]));
const events = Array.from({length:516}, (_,i) => ({ id:"e"+i, title:"记录"+i, collectionId:i===0?"outside":"here",
  eventType:i%7 ? "normal" : "activity", coverAssetId:"a"+i, mockImage:"fallback", contentType:i===5?"text":"mixed", date:"2028-02-29" }));
idReads = 0;
const expected = events.slice(1).map(e => entries.recordEntry(e, assets, urls));
const scanReads = idReads;
idReads = 0;
const actual = buildLibraryEntries(events, "here", assets, urls);
const indexedReads = idReads;
assert.deepEqual(actual.slice(assets.length), expected);
assert.equal(actual[assets.length - 1].asset, assets.at(-1));
assert.ok(indexedReads < 10 * (assets.length + events.length), "cover lookup should scale linearly");
console.log("Library: asset ID reads", scanReads, "unindexed records vs", indexedReads, "indexed including files");

// The same File can appear more than once. Only release when its last preview leaves the draft.
const revoked = [];
let created = 0;
const { syncPreviewUrls } = helpers("pages/JournalPage.tsx", ["syncPreviewUrls"], {
  URL:{createObjectURL:()=> "temp-"+(++created),revokeObjectURL:url=>revoked.push(url)},
});
const pool = new Map(), a = {}, b = {};
assert.deepEqual(syncPreviewUrls(pool,[a]), ["temp-1"]);
assert.deepEqual(syncPreviewUrls(pool,[a,b,a]), ["temp-1","temp-2","temp-1"]);
assert.deepEqual(syncPreviewUrls(pool,[b,a]), ["temp-2","temp-1"]);
assert.deepEqual(revoked, []);
assert.deepEqual(syncPreviewUrls(pool,[b]), ["temp-2"]);
assert.deepEqual(revoked, ["temp-1"]);
syncPreviewUrls(pool, []);
syncPreviewUrls(pool, []);
assert.deepEqual(revoked, ["temp-1","temp-2"]);
assert.equal(pool.size,0);
console.log("PASS native list anchors, search parity, library covers and draft URL lifetime");
