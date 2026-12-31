// Drive the real read-only camera and its listeners without relying on wall-clock timing.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");

const scripts = new Map();
function load(file, globals) {
  if (!scripts.has(file)) {
    const js = ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
    scripts.set(file, new vm.Script(js, { filename: file }));
  }
  const exports = {};
  const local = name => load(path.resolve(path.dirname(file), name + ".ts"), globals);
  scripts.get(file).runInNewContext({ ...globals, exports, require: local });
  return exports;
}

function setup({ mode = "single", rule = "even", reduced = false } = {}) {
  let now = 100, id = 0;
  const frames = new Map();
  const stage = Object.assign(new EventTarget(), {
    classList: { add() {}, remove() {} }, closest: () => null,
    setPointerCapture() {}, hasPointerCapture: () => true, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 })
  });
  const window = new EventTarget();
  const globals = {
    window, document: Object.assign(new EventTarget(), { hidden: false }), AbortController,
    Element: EventTarget, HTMLElement: EventTarget, performance: { now: () => now },
    matchMedia: () => ({ matches: reduced }),
    requestAnimationFrame: fn => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: key => frames.delete(key)
  };
  const root = path.resolve(__dirname, "../src/features/timeline");
  const { MemoryCamera, bindMemoryGestures } = load(path.join(root, "memoryCamera.ts"), globals);
  const { memoryMetrics } = load(path.join(root, "memoryProjection.ts"), globals);
  const metrics = memoryMetrics(390, 540, { mode, rule, size: 100, gap: 46, rowGap: 38 });
  const rows = Array.from({ length: mode === "wall" ? 8 : 1 }, (_, r) => ({
    key: String(r), items: Array.from({ length: 40 }, (_, i) => ({ id: r + ":" + i, u: 1300 + i * 10 }))
  }));
  const camera = new MemoryCamera(rows, metrics, false);
  const binding = bindMemoryGestures(stage, camera, () => {});
  function pointer(type, x, y) {
    const e = Object.assign(new Event("pointer" + type), {
      button: 0, pointerId: 1, pointerType: "touch", clientX: x, clientY: y, isPrimary: true
    });
    Object.defineProperty(e, "timeStamp", { value: now });
    (type === "up" || type === "cancel" ? window : stage).dispatchEvent(e);
  }
  function tick(ms, skew = 0) {
    now += ms;
    for (const [key, fn] of [...frames]) if (frames.delete(key)) fn(now + skew);
  }
  function fling({ vertical = false, hold = 0, cancel = false } = {}) {
    pointer("down", 280, 200);
    let x, y;
    for (let i = 1; i <= 5; i++) {
      tick(12);
      x = 280 - i * (vertical ? 4 : 18);
      y = 200 - i * (vertical ? 18 : 4);
      pointer("move", x, y);
    }
    tick(hold || 2);
    pointer(cancel ? "cancel" : "up", x, y);
  }
  function settle(hz = 60) {
    for (let i = 0; frames.size && i < 3 * hz; i++) tick(1000 / hz);
    assert.equal(frames.size, 0, "RAF must become idle");
    binding.dispose();
  }
  const position = () => camera.lenses[0].center * camera.lenses[0].zoom;
  return { camera, position, tick, fling, pointer, settle };
}

for (const mode of ["bottom", "single", "wall"]) for (const rule of ["even", "strict"]) {
  test(mode + " " + rule + ": stale first RAF cannot stop a flick", () => {
    const s = setup({ mode, rule });
    const start = s.position();
    s.fling();
    const release = s.position();
    assert.ok(Math.abs(release - start - 90) < 1e-5, "one-to-one pan");
    // A frame already in progress can have a timestamp equal to or earlier than pointerup.
    s.tick(0, rule === "even" ? -3 : 0);
    s.settle();
    assert.ok(s.position() > release + 30, "flick should travel after release");
    assert.equal(s.camera.scroll, 0, "horizontal drag must not scroll rows");
  });
}

test("wall: vertical coast leaves every row's horizontal lens untouched", () => {
  const s = setup({ mode: "wall" });
  const before = JSON.stringify(s.camera.lenses);
  s.fling({ vertical: true });
  assert.equal(s.camera.scroll, 90);
  s.settle();
  assert.ok(s.camera.scroll > 120);
  assert.equal(JSON.stringify(s.camera.lenses), before);
});

test("60 Hz and 120 Hz travel the same distance and decelerate", () => {
  function distance(hz) {
    const s = setup();
    s.fling();
    const from = s.position();
    const segment = () => {
      const start = s.position();
      for (let i = 0; i < hz / 10; i++) s.tick(1000 / hz);
      return s.position() - start;
    };
    const first = segment(), second = segment();
    assert.ok(first > second && second > 0);
    s.settle(hz);
    return s.position() - from;
  }
  assert.ok(Math.abs(distance(60) - distance(120)) < 1, "refresh-rate drift exceeds one pixel");
});

test("touch catches an active glide, release without movement does not restart it", () => {
  const s = setup();
  s.fling();
  const release = s.position();
  s.tick(16);
  const caught = s.position();
  assert.ok(caught > release);
  s.pointer("down", 180, 180);
  s.tick(16);
  s.pointer("up", 180, 180);
  s.settle();
  assert.equal(s.position(), caught);
});

for (const options of [{ hold: 200 }, { cancel: true }, { reduced: true }]) {
  test("no glide " + JSON.stringify(options), () => {
    const s = setup(options);
    const start = s.position();
    s.fling(options);
    const release = s.position();
    assert.ok(release > start, "direct dragging remains enabled");
    s.settle();
    assert.equal(s.position(), release);
  });
}

test("coast stops at the last card", () => {
  const s = setup();
  const end = s.camera.frame(0, { ...s.camera.lens, center: Infinity });
  s.camera.set({ ...end, center: end.center - 105 / end.zoom });
  s.fling();
  assert.ok(s.camera.lens.center < end.center);
  s.settle();
  assert.equal(s.camera.lens.center, end.center);
});
