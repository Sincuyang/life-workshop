// Deterministic timing and geometry. No browser or persistent data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const pending = new Map();
let now = 0, id = 0;
const window = {
  setTimeout(fn, delay) { pending.set(++id, { fn, due: now + delay }); return id; },
  clearTimeout(key) { pending.delete(key); }
};
function tick(ms) {
  now += ms;
  for (const [key, item] of [...pending]) {
    if (item.due <= now && pending.delete(key)) item.fn();
  }
}
function load(file, deps = {}) {
  const source = fs.readFileSync("src/" + file + ".ts", "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  const result = {};
  new Function("exports", "require", "window", js)(result, name => deps[name], window);
  return result;
}
const { axisIntent, createAxisPress } = load("features/arrangement/axisGesture", {
  "../../lib/pressFeedback": load("lib/pressFeedback")
});
const { prepareContentTrack, frame, place } = load("features/arrangement/arrangement", {
  "../timeline/coords": load("features/timeline/coords")
});

assert.equal(axisIntent(-3, 5), undefined);
assert.equal(axisIntent(37, -16), "pan");
assert.equal(axisIntent(-18, 18), "pan");
assert.equal(axisIntent(5, -26), "move");
const press = createAxisPress();
const card = { dataset: {} };
let actions = 0;
const hold = () => press.begin(card, () => actions++);
hold();
assert.equal(card.dataset.lwPress, "active");
tick(120);
press.release();
assert.equal(card.dataset.lwPress, "release");
hold();
tick(350);
assert.equal(card.dataset.lwPress, "active", "stale feedback did not clear the next press");
assert.equal(actions, 0);
press.clear();
tick(500);
assert.equal(actions, 0, "a cancelled hold cannot fire a delayed command");
assert.equal(card.dataset.lwPress, undefined);
hold();
tick(500);
assert.equal(actions, 1);
press.release();
tick(500);
assert.equal(actions, 1, "lifting after a long press does not fire a second action");
assert.equal(pending.size, 0);
press.begin(card);
tick(900);
assert.equal(actions, 1, "preview has no editing action");
press.clear();

const project = { mode: "long", side: 1, vertical: false };
const saved = { width: 136, height: 115, offset: .43 };
const member = { id: "old", positions: { freeH1: { ...saved } } };
const row = { member, title: "Test", start: 1 };
const legacy = frame(project, [row], 890, 580, true);
assert.equal(legacy.boxes[0].w, saved.width);
assert.equal(legacy.boxes[0].offset, saved.offset * legacy.room);
const edit = place(member, project, { width: 124 });
const updated = frame(project, [{ ...row, member: edit }], 890, 580, true);
assert.equal(updated.boxes[0].w, 124);
assert.equal(updated.boxes[0].h, saved.height);
assert.deepEqual(edit.positions.freeH1, saved, "editing the long axis never overwrites the old free position");
assert.deepEqual(member.positions, { freeH1: saved });

const boxes = Array.from({ length: 10000 }, (_, i) => ({ row: { id: i }, w: 67 + i % 116, h: 48 + i % 93 }));
for (const vertical of [true, false]) {
  const projectTrack = prepareContentTrack(boxes, vertical, 390, 24);
  for (const zoom of [1, 1.7, 8]) for (const pan of [0, -1724, -829173, -1e9]) {
    const track = projectTrack({ zoom, pan });
    const visible = track.slice(-600, 990);
    assert.ok(visible.length > 0 && visible.length < 20);
    assert.deepEqual(visible, track.items.filter(item => item.anchor >= -600 && item.anchor <= 990));
    assert.equal(track.pan, Math.max(track.minPan, pan));
  }
}
console.log("PASS axis direction, press/cancel/preview, legacy free placement and 24 visible slices of 10,000 cards");
