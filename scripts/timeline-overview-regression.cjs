const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
const cache = new Map();
function load(file, imports = {}) {
  if (cache.has(file)) return cache.get(file);
  const result = {}; cache.set(file, result);
  const code = ts.transpile(fs.readFileSync("src/" + file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  new Function("exports", "require", code)(result, name => imports[name] ?? load(name.replace(/^\.\//, "") + ".ts"));
  return result;
}
const coords = load("features/timeline/coords.ts");
const overview = load("features/timeline/timelineOverview.ts", { "./coords": coords });
const { AXIS, FIXED_CARD_SCREEN_SCALE, dateToAxisX } = coords;
const { timelineCardScreenScale, deriveTimelineOverviewProjection, reprojectTimelineXY, timelineRelativeExtents, fitTimelineOverview, TIMELINE_OVERVIEW_INSETS, OVERVIEW_MIN_ZOOM, OVERVIEW_MAX_FIT_ZOOM, TIMELINE_AXIS_HALF_HEIGHT } = overview;
const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const card = (id, date, x, y, width = 320, height = 200) => ({ id, date, x, y, width, height });
const cards = [
  card("a", "2025-01-01", 800, 120, 320, 200),
  card("b", "2026-06-15", 1400, 960, 480, 330),
  card("c", "2028-02-29", 2500, 520, 260, 150),
  card("d", "2030-12-31", 1900, 1100, 390, 270),
];

// Renderer-equivalent card rectangles for checking not just the fit function's own extents.
function renderedBounds(projection, camera, axisHalfHeight = TIMELINE_AXIS_HALF_HEIGHT) {
  const rects = [];
  if (projection.mode === "free") {
    const scale = timelineCardScreenScale(camera.zoom, false);
    for (const c of projection.cards) {
      const left = camera.panX + c.x * camera.zoom, top = camera.panY + c.y * camera.zoom;
      rects.push({ id: c.id, left, top, right: left + c.width * scale, bottom: top + c.height * scale });
    }
  } else {
    for (const c of projection.cards) {
      const left = camera.panX + c.anchorX * camera.zoom + c.offsetX, top = camera.panY + AXIS.y * camera.zoom + c.offsetY;
      rects.push({ id: c.id, left, top, right: left + c.width, bottom: top + c.height });
    }
  }
  const axisY = camera.panY + AXIS.y * camera.zoom;
  rects.push({ id: "axis", left: camera.panX + AXIS.startX * camera.zoom - 12, top: axisY - axisHalfHeight, right: camera.panX + AXIS.endX * camera.zoom + 12, bottom: axisY + axisHalfHeight });
  return rects;
}
function checkFitted(bounds, viewport, options = {}) {
  const insets = { ...TIMELINE_OVERVIEW_INSETS, ...(options.insets ?? {}) };
  const left = Math.min(...bounds.map(r => r.left)), right = Math.max(...bounds.map(r => r.right)), top = Math.min(...bounds.map(r => r.top)), bottom = Math.max(...bounds.map(r => r.bottom));
  assert.ok(left >= insets.left - 1e-4, `left ${left} >= inset ${insets.left}`); assert.ok(right <= viewport.width - insets.right + 1e-4, `right ${right} <= ${viewport.width - insets.right}`);
  assert.ok(top >= insets.top - 1e-4, `top ${top} >= ${insets.top}`); assert.ok(bottom <= viewport.height - insets.bottom + 1e-4, `bottom ${bottom} <= ${viewport.height - insets.bottom}`);
  const availableW = viewport.width - insets.left - insets.right, availableH = viewport.height - insets.top - insets.bottom;
  assert.ok(close((left + right) / 2, insets.left + availableW / 2, .002), "content is horizontally centered in usable viewport"); assert.ok(close((top + bottom) / 2, insets.top + availableH / 2, .002), "content is vertically centered in usable viewport");
}

// Actual renderer scale and reprojection invariant.
assert.equal(FIXED_CARD_SCREEN_SCALE, .36);
assert.equal(timelineCardScreenScale(45, true), .36);
assert.equal(timelineCardScreenScale(.08, true), .36, "fixed card screen scale does not depend on zoom");
for (const [zoom, expected] of [[.08, .36], [.3, .36], [.3130434782608695, .36], [.45, .5175], [.7130434782608695, .82], [1, .82], [45, .82]]) assert.ok(close(timelineCardScreenScale(zoom, false), expected, 1e-9), `free scale ${zoom}`);
for (const event of cards) {
  const original = deriveTimelineOverviewProjection([event], true, 45).cards[0];
  for (const next of [20, 1, .4, .08, 30]) {
    const projected = reprojectTimelineXY(event, 45, next);
    assert.ok(close((projected.x - dateToAxisX(event.date)) * next, original.offsetX, 1e-5), "fixed x offset remains invariant after reprojection");
    assert.ok(close((projected.y - AXIS.y) * next, original.offsetY, 1e-5), "fixed y offset remains invariant after reprojection");
    // What EventCard renders after store reprojection equals fixed projection extents.
    const screen = renderedBounds(deriveTimelineOverviewProjection([{ ...event, ...projected }], true, next), { zoom: next, panX: 0, panY: 0 });
    assert.ok(close(screen[0].right - screen[0].left, event.width * .36, 1e-4));
    assert.ok(close(screen[0].bottom - screen[0].top, event.height * .36, 1e-4));
    assert.ok(close(screen[0].left, dateToAxisX(event.date) * next + original.offsetX, 1e-4));
    assert.ok(close(screen[0].top, AXIS.y * next + original.offsetY, 1e-4));
  }
}

// Free-scale fit across dimensions, sizes, card counts and desktop/mobile viewports.
const viewports = [[1440, 900], [1100, 760], [390, 844], [320, 568]];
for (const [width, height] of viewports) {
  for (const events of [[], [cards[0]], cards, Array.from({ length: 100 }, (_, i) => card("n" + i, `20${20 + i % 8}-0${1 + i % 9}-15`, 300 + (i * 73) % 2700, 80 + (i * 137) % 1080, 260 + (i * 31) % 260, 150 + (i * 17) % 210))]) {
    const projection = deriveTimelineOverviewProjection(events, false, 1);
    const result = fitTimelineOverview(projection, { width, height });
    assert.ok(result); assert.ok(result.camera.zoom >= OVERVIEW_MIN_ZOOM - 1e-9 && result.camera.zoom <= OVERVIEW_MAX_FIT_ZOOM + 1e-9);
    if (events.length < 100 && width >= 390) assert.equal(result.fullyVisible, true, `normal free content fits ${width}x${height}, cards=${events.length}`);
    if (!result.fullyVisible) { assert.equal(result.camera.zoom, OVERVIEW_MIN_ZOOM); assert.equal(result.limiting, "readability"); }
    assert.ok(Object.values(result.camera).every(Number.isFinite));
    const actual = renderedBounds(projection, result.camera);
    if (result.fullyVisible) checkFitted(actual, { width, height });
    else {
      const ins = TIMELINE_OVERVIEW_INSETS;
      assert.ok(close((Math.min(...actual.map(r => r.left)) + Math.max(...actual.map(r => r.right))) / 2, ins.left + (width - ins.left - ins.right) / 2, .002));
      assert.ok(close((Math.min(...actual.map(r => r.top)) + Math.max(...actual.map(r => r.bottom))) / 2, ins.top + (height - ins.top - ins.bottom) / 2, .002));
    }
    const ext = timelineRelativeExtents(projection, result.camera.zoom);
    assert.ok(close(result.camera.panX + ext.minLeft, Math.min(...actual.map(r => r.left)), .002)); assert.ok(close(result.camera.panX + ext.maxRight, Math.max(...actual.map(r => r.right)), .002));
    if (result.fullyVisible && result.camera.zoom < OVERVIEW_MAX_FIT_ZOOM - 1e-6) {
      const grow = fitTimelineOverview(projection, { width, height });
      assert.ok(grow && grow.camera.zoom === result.camera.zoom, "deterministic result");
      // Raising zoom by 0.5% must violate at least one dimension (otherwise binary search stopped early).
      const bigger = timelineRelativeExtents(projection, result.camera.zoom * 1.005);
      assert.ok(bigger.width > width - TIMELINE_OVERVIEW_INSETS.left - TIMELINE_OVERVIEW_INSETS.right + 1e-4 || bigger.height > height - TIMELINE_OVERVIEW_INSETS.top - TIMELINE_OVERVIEW_INSETS.bottom + 1e-4, "maximal feasible zoom");
    }
  }
}

// Fixed mode: correct invariants when it can fit, and honest centered readability clamp when it cannot.
const fixedAnchored = [
  card("f1", "2025-01-01", dateToAxisX("2025-01-01") + 80, AXIS.y - 180, 320, 200),
  card("f2", "2026-06-15", dateToAxisX("2026-06-15") - 60, AXIS.y + 90, 480, 330),
  card("f3", "2028-02-29", dateToAxisX("2028-02-29") + 40, AXIS.y - 100, 260, 150),
  card("f4", "2030-12-31", dateToAxisX("2030-12-31") - 30, AXIS.y + 80, 390, 270),
];
const fixedFit = fitTimelineOverview(deriveTimelineOverviewProjection(fixedAnchored, true, 1), { width: 1440, height: 900 });
assert.ok(fixedFit && fixedFit.fullyVisible); assert.ok(fixedFit.camera.zoom <= 1);
checkFitted(renderedBounds(deriveTimelineOverviewProjection(fixedAnchored, true, 1), fixedFit.camera), { width: 1440, height: 900 });
const farAtReference45 = deriveTimelineOverviewProjection(cards, true, 45);
const fixedImpossible = fitTimelineOverview(farAtReference45, { width: 1440, height: 900 });
assert.equal(fixedImpossible.fullyVisible, false, "large invariant offsets may be mathematically impossible in fixed mode");
assert.equal(fixedImpossible.camera.zoom, OVERVIEW_MIN_ZOOM);
assert.equal(fixedImpossible.limiting, "readability");
const impossibleExt = timelineRelativeExtents(farAtReference45, fixedImpossible.camera.zoom);
assert.ok(impossibleExt.height > 900 - 92 || impossibleExt.width > 1440 - 48);
assert.ok(Math.abs((fixedImpossible.extents.minLeft + fixedImpossible.extents.maxRight) / 2 - (24 + (1440 - 48) / 2)) < 1e-6, "unfit content is still centered, not sent offscreen");
assert.ok(Math.abs((fixedImpossible.extents.minTop + fixedImpossible.extents.maxBottom) / 2 - (68 + (900 - 92) / 2)) < 1e-6);

// Free-scale Overview can fit the same far-off fixed data because offsets become world-scalable after switching policy.
const sameDataFree = fitTimelineOverview(deriveTimelineOverviewProjection(cards, false, 45), { width: 1440, height: 900 });
assert.ok(sameDataFree && sameDataFree.fullyVisible, "free policy fits content that fixed policy cannot");
assert.ok(sameDataFree.camera.zoom > OVERVIEW_MIN_ZOOM);
checkFitted(renderedBounds(deriveTimelineOverviewProjection(cards, false, 45), sameDataFree.camera), { width: 1440, height: 900 });
const mobileFar = fitTimelineOverview(deriveTimelineOverviewProjection(cards, false, 45), { width: 390, height: 844 });
assert.ok(mobileFar && mobileFar.fullyVisible); checkFitted(renderedBounds(deriveTimelineOverviewProjection(cards, false, 45), mobileFar.camera), { width: 390, height: 844 });
assert.equal(fitTimelineOverview(deriveTimelineOverviewProjection([], false, 1), { width: 0, height: 900 }), null);
assert.equal(fitTimelineOverview(deriveTimelineOverviewProjection([], false, 1), { width: 40, height: 40 }), null, "insets larger than viewport is unusable");
assert.equal(fitTimelineOverview(deriveTimelineOverviewProjection([], false, 1), { width: 800, height: 600 }, { minZoom: 0 }), null);
assert.equal(fitTimelineOverview(deriveTimelineOverviewProjection([], false, 1), { width: 800, height: 600 }, { minZoom: 2, maxZoom: 1 }), null);
console.log("Timeline overview regression passed: renderer-equivalent free/fixed projections, fixed reprojection offsets, fit matrix for desktop/mobile and 0–100 cards, maximal zoom/center residual, impossible fixed content readability clamp, free-scale recovery");
