// Node-only camera work. To compare with the pre-viewport-projection implementation
// pass the path to its trusted local worktree as the first argument.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const state = { fixedCardZoom: true, camera: { panY: 0 } };
function source(root) {
  function load(file, deps = {}) {
    const src = fs.readFileSync(path.join(root, "src/features/timeline", file + ".ts"), "utf8");
    const out = {};
    const code = ts.transpile(src, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
    new Function("exports", "require", "document", code)(out, name => deps[name], { querySelector: () => ({ clientHeight: 620 }) });
    return out;
  }
  const coords = load("coords");
  const stats = { dates: 0, projected: 0 };
  const deps = {
    "./coords": { ...coords, dateToAxisX: date => { stats.dates++; return coords.dateToAxisX(date); },
      projectFixedCard: (...args) => { stats.projected++; return coords.projectFixedCard(...args); } },
    "../../store": { useAppStore: { getState: () => state } }
  };
  return { coords, stats, ...load("viewportCards", deps), ...load("activityGroups", deps) };
}
const current = source(path.resolve(__dirname, ".."));
const base = process.argv[2] && source(process.argv[2]);
const { AXIS, dateToAxisX } = current.coords;
const selected = new Set(["13", "55"]);
const zooms = [.12, 1, 20, 55, 90, 95, 180, 610, 2200, 30000];
const startZoom = 36;
function fixture(n) {
  return Array.from({ length: n }, (_, i) => {
    const day = (i * 7919) % 36524;
    const date = new Date(Date.UTC(2000, 0, 1 + day)).toISOString().slice(0, 10);
    return { id: String(i), date, eventType: i % 3 ? "normal" : "activity", specialConfig: { glyph: "☀" },
      coverAssetId: i % 3 ? "photo" + i : undefined, width: 320, height: 188,
      x: dateToAxisX(date) - 1.6, y: AXIS.y + (i % 2 ? 1.4 : -3.4) };
  });
}
function query(mod, events, i, kind) {
  const zoom = kind === "pan" ? startZoom : zooms[i % zooms.length];
  const panY = state.camera.panY = 310 - zoom * AXIS.y;
  if (kind === "group") return mod.activityGroups(events, zoom, true, startZoom);
  const panX = 195 - 1530 * zoom + (i % 8 - 4) * 40;
  const rows = mod === base && kind === "zoom" ? events.map(e => {
    mod.stats.projected++;
    return mod.coords.projectFixedCard(e, startZoom, zoom);
  }) : events;
  return mod.viewportCards(rows, { zoom, panX, panY }, 390, .36, selected, "75", "90", startZoom);
}
function bench(mod, events, kind) {
  const samples = [];
  for (let i = 0; i < 10; i++) query(mod, events, i, kind);
  mod.stats.dates = mod.stats.projected = 0;
  for (let i = 0; i < 50; i++) {
    const start = performance.now();
    query(mod, events, i, kind);
    samples.push(performance.now() - start);
  }
  samples.sort((a,b) => a-b);
  return { p50: +samples[24].toFixed(3), p95: +samples[47].toFixed(3), max: +samples[49].toFixed(3), ...mod.stats };
}
for (const n of [5000, 10000]) {
  const events = fixture(n);
  const copy = JSON.stringify(events);
  for (const kind of ["pan", "zoom", "group"]) {
    for (let i = 0; i < 10; i++) {
      const result = query(current, events, i, kind);
      if (kind === "group") {
        assert.equal(result.groups.reduce((total, g) => total + g.items.length, result.singles.length), n);
      } else {
        for (const id of ["13", "55", "75", "90"]) {
          const event = result.cards.find(e => e.id === id);
          if (kind === "pan") assert.equal(event, events[+id]);
          else assert.deepEqual(event, current.coords.projectFixedCard(events[+id], startZoom, zooms[i]));
        }
        assert.equal(result.links.at(-1).id, "75");
      }
      if (base) assert.deepEqual(result, query(base, events, i, kind));
    }
    if (base) console.log(n, kind, "baseline", bench(base, events, kind));
    const result = bench(current, events, kind);
    console.log(n, kind, "current", result);
    if (kind === "pan") assert.equal(result.dates, 0, "no repeated date parsing while panning");
    if (kind === "zoom") assert.ok(result.projected > 0 && result.projected < n * 50 / 2, "skip offscreen projections");
  }
  assert.equal(JSON.stringify(events), copy);
}

// A card and its anchor may be on opposite sides of the whole viewport.
const crossing = fixture(100);
const camera = { zoom: 72, panX: -1500 * 72, panY: 0 };
const view = () => current.viewportCards(crossing, camera, 390, .36, selected, null, null, startZoom);
const first = crossing[0];
Object.assign(first, { date: "2030-01-01", x: 3100 });
assert.ok(!view().cards.some(e => e.id === first.id));
assert.deepEqual(view().links.find(e => e.id === first.id), current.coords.projectFixedCard(first, startZoom, 72));
first.date = "2099-01-01";
assert.ok(!view().links.some(e => e.id === first.id), "edited date invalidates old anchor");

// An edit or a replacement must break any cached same-day ordering.
const stamps = ["14:00", "12:00", "09:00"].map((clock, i) => ({
  id: String(i), date: "2028-01-01", eventType: "activity", specialConfig: { clock }
}));
const order = () => current.activityGroups(stamps, 8, true).groups[0].items.map(e => e.id);
assert.deepEqual(order(), ["2", "1", "0"]);
stamps[0].specialConfig.clock = "08:00";
assert.deepEqual(order(), ["0", "2", "1"]);
stamps[0] = { ...stamps[0], id: "replacement" };
assert.deepEqual(order(), ["replacement", "2", "1"]);
stamps[0].date = "2050-01-01";
assert.equal(current.activityGroups(stamps, 8, true).singles.length, 3);

// At this zoom consecutive day spans overlap, but actual cards do not.
const chain = fixture(10000).map((event, i) => {
  const date = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
  return { ...event, date, x: dateToAxisX(date) - 1.6 };
});
state.camera.panY = 310 - 1700 * AXIS.y;
for (const mod of [base, current].filter(Boolean)) {
  const start = performance.now();
  const result = mod.activityGroups(chain, 1700, true, startZoom);
  console.log("10000 daily", mod === base ? "baseline" : "current", (performance.now() - start).toFixed(3), "ms");
  assert.deepEqual(result.singles, chain);
}
chain.at(-1).y = AXIS.y;
assert.equal(current.activityGroups(chain, 1700, true, startZoom).singles.length, 0,
  "a late collision still promotes the entire connected run");
