// Render the real legacy ArtDesk and ArtScene. No browser, user data, timers or writes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const today = "2025-03-05";
const urls = { cover: "blob:cover", bg: "blob:background", pin: "blob:pin", special: "blob:special" };
const assets = Object.keys(urls).map(id => ({ id, kind: "image", name: "asset-" + id }));
const store = { activeCollectionId: "here", events: [], assets, assetUrls: urls };
const people = [{ id: "person", avatar: "blob:avatar" }];
const container = ({ children }) => children;
const mocks = {
  "../store": { useAppStore: select => select(store) },
  "../db": {},
  "./BondBook": { usePeople: () => ({ people }) },
  "../lib/useTodayKey": { useTodayKey: () => today },
  "../features/timeline/sessionSource": { usePlaybackHistory: rows => rows },
  "../lib/localDate": { localDateValue: () => today },
  "./ui/dialog": { Dialog: container, DialogContent: container, DialogTitle: container, DialogDescription: container },
  "./artDesk.css": {},
};
const cache = new Map();
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const exports = {};
  cache.set(filename, exports);
  const js = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  new Function("exports", "require", js)(exports, id => {
    if (mocks[id]) return mocks[id];
    if (!id.startsWith(".")) return require(id);
    const base = path.resolve(path.dirname(filename), id);
    return load(fs.existsSync(base + ".ts") ? base + ".ts" : base + ".tsx");
  });
  return exports;
}
const { preset } = load(path.resolve("src/lib/axisArt.ts"));
const { ArtDesk } = load(path.resolve("src/components/ArtDesk.tsx"));
const art = preset(0);
art.photo = "bg";
art.node.asset = "pin";
art.overrides = { a: { asset: "special", radius: 27 }, b: { asset: "", marker: 13 } };
const source = { source: "here", name: "测试展示", art };
const hidden = { showImages: false, showDescription: false, categoryMode: "all", eventMode: "all", categoryIds: [], eventIds: [] };
const a = { occurrenceStatus:"occurred",archivePolicy:"memory",id: "a", title: "封面", description: "日记私文", collectionId: "here", date: "2025-03-03", coverAssetId: "cover", personId: "person" };
const b = { ...a, id: "b", title: "回退", coverAssetId: undefined, mockImage: "blob:fallback" };
const event = { ...a, id: "c", title: "今天", date: today };
const important = [{ id: "holiday", title: "节日", description: "事项私文", kind: "holiday", startDate: today }];
const events = [a, b, event];
const before = JSON.stringify({ source, hidden, events, important, assets, people, urls });
function render(extra = {}) {
  return renderToStaticMarkup(createElement(ArtDesk, { source, content: hidden, events, important, includeReminders:true, ...extra }));
}
const implicit = render({includeReminders:false,content:{...hidden,showDescription:true}});
assert.match(implicit,/1 \/ 3/);
assert.doesNotMatch(implicit,/事项私文|节日/);
const closed = render();
assert.ok(!/<(?:img|image)\b|blob:|私文/.test(closed), "hidden images, overrides, avatars or descriptions leaked");
assert.match(closed, /封面/);
assert.match(closed, /1 \/ 4/);
const open = render({ content: { ...hidden, showImages: true, showDescription: true } });
for (const token of ["blob:cover", "blob:avatar", "blob:fallback", "blob:background", "blob:pin", "blob:special", "日记私文"]) {
  assert.ok(open.includes(token), "fixture must exercise " + token);
}
assert.doesNotMatch(render({ events: [] }), /事项私文/);
assert.match(render({ events: [], content: { ...hidden, showDescription: true } }), /事项私文/);
assert.doesNotMatch(render({ content: { ...hidden, showImages: true } }), /私文/);
assert.doesNotMatch(render({ content: { ...hidden, showDescription: true } }), /blob:/);

const future = { ...a, occurrenceStatus:"pending", title: "未来计划", date: "2025-03-06" };
const expired = [{ ...important[0], startDate: "2025-02-29" }, { ...important[0], startDate: "2025-03-06" }];
const empty = render({ events: [future, { ...b, date: "" }, { ...a, collectionId: "other" }], important: expired });
assert.match(empty, /data-art-playback-empty/);
assert.match(empty, /data-playback-toggle[^>]*disabled/);
assert.doesNotMatch(empty, /未来计划|节日|示例|data-art-item|data-memory-playback|data-playback-caption/);
const design = render({ source: undefined, initialArt: art, onApply() {}, events: [], important: [] });
assert.match(design, /预览示例/);
assert.match(design, /data-art-apply/);
assert.doesNotMatch(design, /blob:/);
const legacy = render({ source: undefined });
assert.match(legacy, /保存方案/);
assert.doesNotMatch(legacy, /blob:|私文/);
const board = render({ content: undefined, boardItems: [{ id: "board", title: "未定日作品", date: "", note: "作品正文", photo: "blob:studio", type: "normal" }] });
assert.match(board, /未定日作品/);
assert.match(board, /blob:studio/);
assert.doesNotMatch(board, /日记私文|事项私文/);

const { safeArtPresentation, artPlaybackItems, collagePhotos } = load(path.resolve("src/components/artPlayback.ts"));
const { buildMemoryPlaybackPlan } = load(path.resolve("src/lib/memoryPlayback.ts"));
const p = { display: { art, content: hidden, background: { type: "image", imageAssetId: "bg", overlay: 10 } } };
const safe = safeArtPresentation(p);
assert.equal(safe.display.art.photo, "");
assert.equal(safe.display.art.node.asset, undefined);
assert.deepEqual(safe.display.art.overrides.a, { radius: 27 });
assert.equal(safe.display.art.overrides.b.marker, 13);
assert.deepEqual(safe.display.background, { type: "theme" });
assert.equal(p.display.background.imageAssetId, "bg");
const enabled = { display: { ...p.display, content: { ...hidden, showImages: true } } };
assert.equal(safeArtPresentation(enabled), enabled);
const sources = { events: [event, b, a, a, future], important, collection: "here", assets, urls, people, content: hidden, today };
const designPlans = artPlaybackItems({ ...sources, important: expired }, "futureDesign");
assert.deepEqual(designPlans.map(item => item.title), ["未来计划", "节日"]);
assert.ok(designPlans.every(item => !item.photo && !item.avatar && !item.note));
const shared = artPlaybackItems({ ...sources, content: enabled.display.content });
assert.equal(shared.length, 4);
assert.deepEqual(collagePhotos(shared).map(item => item.id), ["b", "a"]);
const items = artPlaybackItems(sources);
assert.deepEqual(items.map(item => item.id), ["b", "a", "c", "holiday"]);
for (const item of items) {
  assert.equal(item.note, "");
  for (const key of ["photo", "person", "avatar"]) assert.equal(item[key], undefined);
}
const week = buildMemoryPlaybackPlan(items, "week");
assert.equal(week.frames.length, 1);
assert.equal(week.frames[0].photoCount, 0);
assert.deepEqual(week.frames[0].itemIds, ["b", "a", "c", "holiday"]);
const stale = artPlaybackItems({ ...sources, content: enabled.display.content, events: [{ ...b, coverAssetId: "gone" }] });
assert.ok(!stale[0].photo, "expired cover must not revive a fallback");
assert.deepEqual(artPlaybackItems({ ...sources, content: { ...hidden, eventMode: "exclude", eventIds: ["b"] } }).map(i => i.id), ["a", "c", "holiday"]);
assert.equal(JSON.stringify({ source, hidden, events, important, assets, people, urls }), before);
console.log("PASS art playback: privacy, empty history, weekly projection, legacy editor, Studio and immutable presentation");
