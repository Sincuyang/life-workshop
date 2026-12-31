// Deterministic input and animation clock. No browser, storage or user records.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const pending = new Map();
let sequence = 0, now = 0;
const request = fn => { pending.set(sequence, fn); return sequence++; };
const cancel = id => pending.delete(id);
function tick(dt = 16) {
  now += dt;
  const work = [...pending.values()];
  pending.clear();
  for (const paint of work) paint(now);
}
function load(file, deps = {}) {
  const exports = {};
  const source = ts.transpile(fs.readFileSync("src/" + file + ".ts", "utf8"),
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  new Function("exports","require","requestAnimationFrame","cancelAnimationFrame",
    "performance","document","matchMedia",source)(
    exports, id => deps[id], request, cancel, { now: () => now }, { hidden: false }, () => ({ matches: false }));
  return exports;
}
const { createCanvasFrame, appendStroke, translateCards } = load("features/arrangement/canvasMotion");
const { projection, contentTrack } = load("features/arrangement/arrangement",
  { "../timeline/coords": load("features/timeline/coords") });
const { createTouchGlide } = load("lib/touchGlide");

// RAF handles can be zero. Flush must apply the release coordinate exactly once.
const frame = createCanvasFrame();
const seen = [];
for (let i=0; i<120; i++) frame.schedule(() => seen.push(i));
assert.equal(pending.size, 1);
assert.deepEqual(seen, []);
tick(7);
assert.deepEqual(seen, [119]);
frame.schedule(() => seen.push(120));
frame.schedule(() => seen.push(121));
frame.flush(); frame.flush(); tick();
assert.deepEqual(seen, [119, 121]);
frame.schedule(() => seen.push("discarded"));
frame.discard(); tick();
assert.deepEqual(seen, [119, 121]);
assert.equal(pending.size, 0);

// Moving a group uses original positions, honors locks and excludes hidden guides.
const cards = [
  { id:"a", x:30, y:50, branch:{ part:"leaf" } },
  { id:"b", x:48, y:74 },
  { id:"c", x:83, y:110 },
  { id:"hidden", x:81, y:52 },
].map(c => Object.freeze(c));
const visible = new Set(["a","b","c"]);
const move = (dx,dy,snap=false) => translateCards(cards,["a","b"],visible,cards[0],dx,dy,2.5,snap,c=>c.id==="a");
let preview;
for (let i=0; i<100; i++) frame.schedule(() => { preview=move(i,0); });
tick();
assert.equal(preview.cards[0].x, 30+99/2.5);
frame.schedule(() => { preview=move(127.5,5,true); }); frame.flush();
assert.deepEqual(preview.guides, { x:83 });
assert.deepEqual(preview.cards[0].branch.manual, {x:83,y:52});
assert.equal(preview.cards[0].branch.part, "leaf");
assert.equal(preview.cards[1].x, 101);
assert.equal(preview.cards[2], cards[2]);
assert.equal(cards[0].x, 30);
assert.equal(move(127.5,5).cards[0].x, 81);
assert.deepEqual(move(126.5,5,true).guides, {}); // exactly six screen pixels
assert.equal(translateCards([cards[0],{...cards[1],locked:true}],["a","b"],visible,cards[0],12,34,2,false), undefined);

// Coalescing the visual stroke must not coalesce the sampled path.
const path = [{x:0,y:0}];
let strokes = 0;
for (let i=1; i<=240; i++) {
  if (appendStroke(path,{x:i,y:0},2)) frame.schedule(() => strokes++);
}
assert(!appendStroke(path,{x:240.2,y:0},2));
assert(appendStroke(path,{x:240.2,y:0},2,true));
assert(!appendStroke(path,{x:240.2,y:0},2,true));
tick(8);
assert.equal(strokes,1);
assert.equal(path.length,242);
assert.equal(path.at(-1).x,240.2);
const full = Array.from({length:4096},(_,x)=>({x,y:1}));
assert(!appendStroke(full,{x:4100,y:1},1));
appendStroke(full,{x:4101,y:1},1,true);
assert.equal(full.length,4096);
assert.equal(full.at(-1).x,4101);

// Two unpainted wheel changes, a moving pinch center, and boundary clamps.
const project = {from:"2025-01-01",to:"2025-12-31",mode:"free",vertical:false};
const layout = c => projection(project,720,c);
let live = {pan:-135,zoom:2}, painted, renders = 0;
const anchor = layout(live).time(325);
for (const z of [2.5,3]) {
  live = layout(live).scale(z,325);
  frame.schedule(()=>{ painted=live; renders++; });
}
live = layout(live).scale(4,325,346);
frame.schedule(()=>{ painted=live; renders++; });
frame.flush(); tick();
assert.equal(renders,1);
assert(Math.abs(layout(painted).at(anchor)-346)<1e-6);
assert.equal(layout(painted).move(200).pan,0);

// Exercise the actual shared inertia clock against both arrangement boundaries.
const glide = createTouchGlide();
const track = contentTrack(cards.map(row=>({row,w:120,h:140})),true,320,16,{pan:0,zoom:1});
for (const [control,vertical] of [[layout(painted),false],[track,true]]) {
  const limit = control.move(-1e9).pan;
  assert(limit < 0);
  let pan = limit + 5;
  const step=(dx,dy)=>{
    const before=pan;
    pan=control.move(pan+(vertical?dy:dx)).pan;
    return pan!==before;
  };
  glide.begin(200,200); tick(12); glide.sample(145,145);
  assert(glide.release(step));
  tick(); tick();
  assert.equal(pan,limit);
  assert.equal(pending.size,0);
  glide.begin(60,60); tick(12); glide.sample(85,85);
  assert(glide.release(step)); tick();
  assert(pan>limit);
  const held=pan;
  glide.stop(); tick();
  assert.equal(pan,held);
  assert.equal(pending.size,0);
}
console.log("PASS frame coalescing and cancellation, final drag, locks, snap, ink, pinch, free/long glide clamps and interruption");
