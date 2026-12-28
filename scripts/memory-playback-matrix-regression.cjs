// T16. Run with node scripts/memory-playback-matrix-regression.cjs.
// Render the actual stage without a browser. Gestures and geometry need separate checks.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
process.env.NODE_ENV = "production";
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// Process-local loader for the project's TS and TSX modules.

for (const ext of [".ts", ".tsx"]) {
  require.extensions[ext] = (mod, fileName) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(fileName, "utf8"), {
      fileName, compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
      },
    });
    mod._compile(outputText, fileName);
  };
}
// Register CSS last so RopePlayback resolves to TSX on case-insensitive systems.
require.extensions[".css"] = () => {};
const { PlaybackStage } = require("../src/features/timeline/PlaybackStage");
const { makeReel, atTime, defaults, units } = require("../src/features/timeline/playbackPlan");
const { hangingPlan } = require("../src/features/timeline/ropePlaybackPlan");
const { memoryLayout, normalizePresentation } = require("../src/lib/presentationSchemes");
const { builtInPresentations } = require("../src/presentations");
// SSR never runs ResizeObserver. Seed only the initial stage size so the virtual
// rope rows render. Keep the component's real state hook and visibility logic.
const useState = React.useState;
function renderStage(props) {
  React.useState = initial => useState(initial?.width === 1 && initial?.height === 1
    ? { width: 1024, height: 768 } : initial);
  try {
    return renderToStaticMarkup(React.createElement(PlaybackStage, props));
  } finally {
    React.useState = useState;
  }
}
const today = "2025-12-31";
const scheme = normalizePresentation(builtInPresentations(today)[0]);
const categories = new Map([["a", "trip"], ["b", "home"], ["c", "home"], ["d", "trip"]]);
function entry(id, date, photo) {
  return { id, date, title: id, text: "", kind: "event",
    media: [{ id: photo, title: photo, kind: "image", url: "blob:" + photo }] };
}
const source = [
  entry("a", "2024-12-31", "shared"), entry("b", "2024-12-31", "shared"),
  entry("c", "2025-01-01", "new"), entry("d", "2025-05-01", "spring"),
  entry("future", "2026-01-01", "hidden"),
];
const before = JSON.stringify(source);
// Explicit calendar boundaries keep expectations independent of the implementation.
const dec = ["2024-12-31", "2024-12-31"];
const jan = ["2025-01-01", "2025-01-01", "c"];
const may = ["2025-05-01", "2025-05-01", "d"];
const expected = {
  single: [[...dec, "a"], [...dec, "b"], jan, may],
  day: [[...dec, "ab"], jan, may],
  week: [["2024-12-30", "2025-01-05", "abc"], ["2025-04-28", "2025-05-04", "d"]],
  month: [["2024-12-01", dec[1], "ab"], [jan[0], "2025-01-31", "c"], [may[0], "2025-05-31", "d"]],
  quarter: [["2024-10-01", dec[1], "ab"], [jan[0], "2025-03-31", "c"], ["2025-04-01", "2025-06-30", "d"]],
  year: [["2024-01-01", dec[1], "ab"], [jan[0], today, "cd"]],
};
assert.deepEqual(Object.keys(units).sort(), Object.keys(expected).sort());
let renders = 0;
for (const [unit, groups] of Object.entries(expected)) {
  for (const reverse of [false, true]) {
    const reel = makeReel(source, unit, { ...defaults(), reverse, gap: "skip" }, today);
    const ordered = reverse ? [...groups].reverse() : groups;
    const hold = unit === "single" ? 6000 : 10000;
    let elapsed = 0;
    assert.equal(reel.frames.length, ordered.length, unit);
    for (const [i, [start, end, ids]] of ordered.entries()) {
      const frame = reel.frames[i];
      const photos = new Set(source.filter(e => ids.includes(e.id)).map(e => e.media[0].id));
      assert.deepEqual([frame.start, frame.end, frame.entries.map(e => e.id).join("")], [start, end, ids], unit);
      assert.deepEqual(frame.media.map(m => m.id), [...photos], unit);
      assert.equal(frame.startMs, elapsed);
      assert.equal(atTime(reel, elapsed).frameIndex, i);
      elapsed += hold;
      if (ordered[i + 1] && ordered[i + 1][0] !== start) elapsed += 1200;
      assert.equal(frame.endMs, elapsed);
    }
    assert.equal(reel.totalMs, elapsed);
    assert.equal(atTime(reel, elapsed).frameIndex, ordered.length - 1);
    for (const layout of ["card", "center", "bottom", "single", "wall"]) {
      const rope = ["single", "wall"].includes(layout) ? memoryLayout(layout) : undefined;
      const label = [unit, reverse ? "reverse" : "forward", layout].join("/");
      if (rope) {
        const pins = hangingPlan(reel, rope, categories).rows.flatMap(row => row.indices);
        assert.deepEqual(pins.sort((a, b) => a - b), ordered.map((_, i) => i), label);
      }
      for (const [i, frame] of reel.frames.entries()) {
        const time = frame.startMs + hold / 2;
        const moment = atTime(reel, time);
        assert.equal(moment.hold, 0.5, label);
        const html = renderStage({
          layout, rope, scheme, categories, reel, moment, elapsed: time,
          playing: false, speed: 1, showDate: true, fit: "contain",
        });
        assert.ok(html.includes('data-layout="' + layout + '"'), label);
        const slides = html.match(/<div [^>]*data-replay-date="[^"]+"[^>]*>/g) || [];
        assert.equal(slides.length, 1, label);
        // Same-day events a and b share both the date and the photo.
        if (unit === "single") {
          const current = html.slice(html.indexOf(slides[0]));
          assert.equal(current.match(/<h2>([^<]*)<\/h2>/)?.[1].trim(), ordered[i][2], label);
        }
        for (const [key, value] of Object.entries({
          "replay-date": ordered[i][0], entries: ordered[i][2].length, media: frame.media.length,
        })) assert.ok(slides[0].includes('data-' + key + '="' + value + '"'), label);
        if (rope) {
          const active = html.match(/<div [^>]*data-current="true"[^>]*>/g) || [];
          assert.equal(active.length, 1, label);
          assert.ok(active[0].includes('data-pin="' + i + '"'), label);
        }
        assert.equal(html.includes("blob:hidden"), false, label);
        renders++;
      }
    }
  }
}
assert.equal(JSON.stringify(source), before);
console.log("T16 passed: 5 layouts x 6 units x 2 directions,", renders, "static stage renders");
