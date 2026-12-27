const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
const code = ts.transpile(fs.readFileSync("src/lib/memoryPlayback.ts", "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
const exported = {};
new Function("exports", "require", code)(exported, require);
const { buildMemoryPlaybackPlan, locateMemoryPlayback, memoryPlaybackStartForItem, memoryWeekRange, formatMemoryPlaybackTime, MEMORY_PLAYBACK_UNIT_MS } = exported;
const items = [
  { id: "a", date: "2025-03-03", title: "周一早晨", photo: "blob:a" },
  { id: "b", date: "2025-03-03", title: "同一天的第二件事", photo: "blob:b" },
  { id: "c", date: "2025-03-04", title: "文字记录" },
  { id: "d", date: "2025-03-09", title: "周日照片", photo: "blob:d" },
  { id: "e", date: "2025-03-10", title: "下一周", photo: "blob:e" },
  { id: "u", date: "", title: "未定日期", photo: "blob:u" },
  { id: "bad", date: "2025-02-29", title: "无效日期" },
];
const snapshot = JSON.stringify(items);

// Single mode: one event/photo per tick, including consecutive same-day events. Their date anchor never changes.
const single = buildMemoryPlaybackPlan(items, "single");
assert.equal(single.totalMs, items.length * MEMORY_PLAYBACK_UNIT_MS);
assert.equal(single.frames.length, items.length);
assert.deepEqual(single.frames.map(f => f.itemIds), items.map(i => [i.id]));
assert.equal(single.frames[0].dateLabel, "2025-03-03");
assert.equal(single.frames[1].dateLabel, "2025-03-03");
assert.notEqual(single.frames[0].id, single.frames[1].id);
assert.equal(single.frames[2].dateLabel, "2025-03-04");
assert.equal(single.frames[0].photoCount, 1); assert.equal(single.frames[2].photoCount, 0);
assert.equal(single.frames[5].dateLabel, "未定日期"); assert.equal(single.frames[6].dateLabel, "2025-02-29");
assert.equal(locateMemoryPlayback(single, 0).frame.itemIds[0], "a");
assert.equal(locateMemoryPlayback(single, 3199).frame.itemIds[0], "a");
assert.equal(locateMemoryPlayback(single, 3200).frame.itemIds[0], "b");
assert.equal(locateMemoryPlayback(single, 3200).offsetMs, 0);
assert.equal(locateMemoryPlayback(single, 4000).frame.itemIds[0], "b");
assert.equal(locateMemoryPlayback(single, 4000).frame.dateStart, "2025-03-03");
assert.equal(locateMemoryPlayback(single, 6400).frame.itemIds[0], "c");
assert.equal(locateMemoryPlayback(single, 6400).frame.dateLabel, "2025-03-04");
assert.equal(memoryPlaybackStartForItem(single, "b"), 3200);
assert.equal(memoryPlaybackStartForItem(single, "missing"), 0);
// Clock boundaries: clamp both ends, stop on the last item, never wrap to the first during autoplay.
const beforeEnd = locateMemoryPlayback(single, single.totalMs - 1);
assert.equal(beforeEnd.frame.itemIds[0], "bad"); assert.equal(beforeEnd.ended, false); assert.ok(beforeEnd.frameProgress > .99);
const end = locateMemoryPlayback(single, single.totalMs);
assert.equal(end.ended, true); assert.equal(end.frame.itemIds[0], "bad"); assert.equal(end.offsetMs, single.unitMs);
assert.equal(end.frameProgress, 1); assert.equal(end.overallProgress, 1);
assert.equal(locateMemoryPlayback(single, single.totalMs + 999999).ended, true);
assert.equal(locateMemoryPlayback(single, -50).frameIndex, 0);
assert.equal(locateMemoryPlayback(single, NaN).offsetMs, 0);

// Monday-to-Sunday weeks, including year boundaries and complete ranges even when photos only exist mid-week.
assert.deepEqual(memoryWeekRange("2025-03-05"), { start: "2025-03-03", end: "2025-03-09" });
assert.deepEqual(memoryWeekRange("2025-01-01"), { start: "2024-12-30", end: "2025-01-05" });
assert.equal(memoryWeekRange("2025-02-29"), null); assert.equal(memoryWeekRange(""), null);
const week = buildMemoryPlaybackPlan(items, "week");
assert.equal(week.frames.length, 4); // two event weeks + two individual undated/invalid items
assert.equal(week.frames[0].id, "week:2025-03-03");
assert.deepEqual(week.frames[0].itemIds, ["a", "b", "c", "d"]);
assert.equal(week.frames[0].dateStart, "2025-03-03"); assert.equal(week.frames[0].dateEnd, "2025-03-09");
assert.equal(week.frames[0].dateLabel, "2025-03-03 — 2025-03-09");
assert.equal(week.frames[0].photoCount, 3); // a,b,d collage; c remains a text-only member of the same week
assert.equal(week.frames[1].id, "week:2025-03-10"); assert.deepEqual(week.frames[1].itemIds, ["e"]);
assert.equal(week.frames[2].id, "undated:u"); assert.equal(week.frames[3].id, "undated:bad");
assert.equal(locateMemoryPlayback(week, 0).frame.id, week.frames[0].id);
assert.equal(locateMemoryPlayback(week, 3199).frameIndex, 0);
assert.equal(locateMemoryPlayback(week, 3200).frame.id, week.frames[1].id);
assert.equal(locateMemoryPlayback(week, week.totalMs).frame.id, week.frames[3].id);
assert.equal(locateMemoryPlayback(week, week.totalMs).ended, true);
assert.equal(memoryPlaybackStartForItem(week, "c"), 0);
assert.equal(memoryPlaybackStartForItem(week, "e"), 3200);
// Plan construction is pure and does not mutate source records.
assert.equal(JSON.stringify(items), snapshot);
assert.equal(items[0].photo, "blob:a");
assert.equal(buildMemoryPlaybackPlan([], "single").frames.length, 0);
assert.equal(locateMemoryPlayback(buildMemoryPlaybackPlan([], "week"), 0), null);
assert.equal(formatMemoryPlaybackTime(0), "00:00"); assert.equal(formatMemoryPlaybackTime(61350), "01:01");
console.log("Memory playback regression passed: single photos, same-day consecutive events, cross-day/cross-year weeks, Monday-Sunday range, undated isolation, continuous seek boundaries, end/restart source clock and non-mutation");

// Showcase adds variable frame lengths without changing the ArtDesk clock contract.
{
  const load = (file, imports={}) => {
    const out = {};
    const compiled = ts.transpile(fs.readFileSync("src/features/timeline/"+file+".ts","utf8"),
      {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
    new Function("exports","require",compiled)(out, name=>imports[name]);
    return out;
  };
  const coords = load("coords");
  const projection = load("memoryProjection", {"./coords":coords});
  const { atTime, defaults, frameAtDate, makeReel, readEntries, timeAtX } = load("playbackPlan", {
    "./coords":coords, "./memoryProjection":projection, "../../lib/memoryPlayback":exported,
  });
  const { hangingPlan, ropeMotion, rowColumn } = load("ropePlaybackPlan", {"./memoryProjection":projection});
  const dates = ["2024-02-29","2024-02-29","2024-03-01","2024-03-05","2024-04-23","2025-01-01","2025-02-29","","2099-01-01"];
  const raw = dates.map((date,i)=>({date,id:String(i),title:"record "+i,description:"diary",coverAssetId:i<2?"photo":undefined}));
  const before = JSON.stringify(raw);
  const source = readEntries(raw, [], [{id:"photo",kind:"image"},{id:"clip",kind:"video"}],
    [{eventId:"0",assetId:"photo"},{eventId:"0",assetId:"clip"}], {photo:"img",clip:"film"},true,true,new Set());
  const plan = (unit,patch={})=>makeReel(source,unit,{...defaults(),...patch},"2025-12-31");
  const first = plan("single",{overrides:{"event:0":2}});
  assert.equal(first.excluded,3);
  assert.equal(first.frames[0].media.length,2);
  assert.equal(atTime(first,2000).frameIndex,1);
  assert.equal(atTime(first,2000).center,atTime(first,1000).center);
  assert.equal(atTime(first,Infinity).frameIndex,0);
  assert.equal(atTime(first,first.totalMs).ended,true);
  assert.equal(plan("single",{visualOnly:true}).frames.length,2);
  assert.equal(plan("single",{kinds:["video"]}).frames.length,1);
  assert.equal(plan("single",{kinds:[]}).frames.length,0);
  assert.equal(plan("day").frames.length,5);
  assert.equal(plan("week").frames[0].start,"2024-02-26");
  assert.equal(plan("week").frames[0].media.length,2);
  assert.equal(plan("week",{weekStart:"range"}).frames[0].end,"2024-03-06");
  assert.equal(plan("month").frames[0].end,"2024-02-29");
  assert.equal(plan("quarter").frames[0].entries.length,4);
  assert.equal(plan("year").frames.length,2);
  assert.equal(plan("single",{from:"2024-03-01",to:"2024-03-31"}).frames.length,2);
  assert.equal(frameAtDate(first,"2024-03-03").start,"2024-03-05");
  assert.equal(plan("single",{gap:"real",perDay:2}).frames[4].endMs-
    plan("single",{gap:"real",perDay:2}).frames[4].startMs,6000+252*2000);
  const limited = plan("single",{gap:"limit",limit:3}).frames[4];
  assert.equal(limited.endMs-limited.startMs,9000);
  for(const unit of ["single","day","week","month","quarter","year"]) for(const reverse of [false,true]) {
    const reel = plan(unit,{reverse});
    for(const mode of ["single","wall"]) for(const rule of ["even","strict"]) for(const group of ["type","sequence","year"]) {
      const rope = hangingPlan(reel, {mode,rule,group},new Map([["event:1","旅行"],["event:3","旅行"]]));
      assert.deepEqual(rope.rows.flatMap(r=>r.indices).sort((a,b)=>a-b),reel.frames.map((_,i)=>i));
      if(mode==="single")assert.equal(rope.rows.length,1);
      if(mode==="wall" && reel.frames.length>1)assert.ok(rope.rows.length>1);
      reel.frames.forEach((frame,i)=>{
        const {row,column,u}=rope.positions[i];
        assert.equal(rowColumn(rope,row,i),column);
        assert.equal(rope.rows[row].indices[column],i);
        assert.equal(u,rule==="strict"?(frame.fromX+frame.toX)/2:column);
        const motion=ropeMotion(rope,atTime(reel,frame.startMs));
        assert.equal(motion.blend,0);
        assert.equal(motion.from,rope.positions[i]);
        assert.equal(motion.to,rope.positions[Math.min(i+1,reel.frames.length-1)]);
        if(i<reel.frames.length-1)assert.ok(ropeMotion(rope,atTime(reel,frame.endMs-.01)).blend>.999);
      });
    }
    let prev=atTime(reel,0).center;
    for(let i=1; i<=128;i++){
      const elapsed = reel.totalMs*i/128;
      const x = atTime(reel,elapsed).center;
      assert.ok(reverse ? x<=prev+1e-8 : x>=prev-1e-8, unit+" monotone");
      const roundTrip = atTime(reel,timeAtX(reel,x,0)).center;
      assert.ok(Math.abs(x-roundTrip)<.0001,unit+" camera round-trip "+(roundTrip-x));
      prev=x;
    }
  }
  assert.equal(JSON.stringify(raw),before);
  const spanning = makeReel(["2024-12-30","2025-01-02"].map((date,i)=>({...source[i],date})), "week", defaults(), "2025-12-31");
  const grouped = hangingPlan(spanning,{mode:"wall",group:"year",rule:"even"},new Map());
  assert.equal(grouped.rows.length,1);
  assert.deepEqual(grouped.rows[0].indices,[0]);
  assert.equal(spanning.frames[0].entries.length,2);
  assert.equal(hangingPlan(first,{mode:"single",rule:"strict"},new Map()).rows[0].stacks[0].end,1);
  console.log("Rope playback passed: calendar integrity, all units, row projection, strict stacks, reverse & transitions");
  console.log("Showcase playback passed: periods, overrides, history, references, gap duration and camera inversion");
}
