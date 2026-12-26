const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(file, imports = {}) {
  const code = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", code)(result, name => imports[name]);
  return result;
}
const coords = load("features/timeline/coords");
const nav = load("features/timeline/timelineNavigation", { "./coords": coords });
const content = coords.AXIS.endX - coords.AXIS.startX;

const hidden = nav.timelineNavigationMetrics(content, content + 1, 500);
assert.equal(hidden.visible, false, "content that fits must not show a meaningless navigator");
assert.equal(hidden.maxOffset, 0);
const metrics = nav.timelineNavigationMetrics(2000, 500, 750);
assert.equal(metrics.visible, true);
assert.equal(metrics.maxOffset, 1500);
assert.equal(metrics.progress, 0.5);
assert.equal(metrics.viewportRatio, 0.25);
assert.equal(nav.timelineNavigationMetrics(2000, 500, -200).offset, 0);
assert.equal(nav.timelineNavigationMetrics(2000, 500, 9999).offset, 1500);
assert.equal(nav.timelineNavigationMetrics(0, 500, 0).visible, false);
assert.equal(nav.timelineNavigationMetrics(1000, 0, 0).visible, false);

const fitZoom = (1000 - 84) / content;
changing: {
  const fit = nav.horizontalNavigationMetrics({ zoom: fitZoom, panX: 0, panY: 0 }, 1000);
  assert.equal(fit.visible, false, "reset/overview view shows the complete time axis");
}
const camera = { zoom: 1, panX: -(coords.AXIS.startX + 500), panY: 123 };
const horizontal = nav.horizontalNavigationMetrics(camera, 1000);
assert.equal(horizontal.visible, true);
assert.equal(horizontal.contentSize, content);
assert.equal(horizontal.viewportSize, 1000);
assert.equal(horizontal.offset, 500);
assert.equal(horizontal.progress, 500 / (content - 1000));
const roundTrip = nav.horizontalCameraForOffset(camera, 1000, 500);
assert.equal(roundTrip.panX, camera.panX);
assert.equal(roundTrip.panY, 123);
assert.equal(nav.horizontalNavigationMetrics(roundTrip, 1000).offset, 500);
const farBefore = { ...camera, panX: coords.AXIS.startX * 30 };
assert.equal(nav.horizontalNavigationMetrics(farBefore, 1000).offset, 0);
const farAfter = { ...camera, panX: -100000 };
assert.equal(nav.horizontalNavigationMetrics(farAfter, 1000).progress, 1);
assert.equal(nav.horizontalNavigationMetrics(nav.horizontalCameraForOffset(camera, 1000, -100), 1000).offset, 0);
assert.equal(nav.horizontalNavigationMetrics({ zoom: 2, panX: -(coords.AXIS.startX + 500) * 2, panY: 0 }, 1000).viewportSize, 500);
assert.ok(nav.horizontalNavigationMetrics({ zoom: 2, panX: -(coords.AXIS.startX + 500) * 2, panY: 0 }, 1000).viewportRatio < horizontal.viewportRatio, "zooming in must shrink the viewport indicator ratio");
const step = nav.navigationStep(metrics, 1);
assert.ok(step > metrics.offset);
assert.equal(step, metrics.offset + metrics.viewportSize * 0.12);
assert.equal(nav.navigationStep(metrics, -1, 100), 0);
assert.equal(nav.navigationStep(metrics, 1, 100), metrics.maxOffset);

const today = coords.dateToAxisX("2026-12-27");
assert.ok(today > coords.AXIS.startX && today < coords.AXIS.endX);
assert.ok(coords.dateToAxisX("2026-12-28") > today);
assert.equal(coords.dateToAxisX("1990-01-01"), coords.AXIS.startX, "out-of-range today is clamped to a reasonable position");
assert.ok(Math.abs(coords.dateToAxisX("2200-01-01") - coords.AXIS.endX) < 1, "far-future today stays safely at the right boundary");
console.log("Timeline navigation math passed: real scroller/camera normalization, hidden overview when content fits, drag round-trip, zoom ratio, arrow step clamps and today coordinates");
