// Run with node scripts/playback-continuity-regression.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, filename) => {
  const code = ts.transpile(fs.readFileSync(filename, "utf8"), {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
  });
  mod._compile(code, filename);
};
const { atTime, makeReel, defaults } = require("../src/features/timeline/playbackPlan");
const { photoEntries, continuePlayback, locateAnchor } = require("../src/features/timeline/playbackContinuity");

const day = "2024-12-31", later = "2025-01-01";
const story = (id, date, ...photos) => ({
  id: "event:" + id, title: "journey " + id, kind: "event", date, text: "private text",
  media: photos.map(id => ({ id, title: "private title", url: "blob:" + id, kind: id === "clip" ? "video" : "image" })),
});
const a = story("A", day, "shared");
const b = story("B", day, "shared", "clip");
const c = story("C", later, "snow");
const d = story("D", "2025-02-11");
const source = [a, b, c, d];
const plan = (list, unit = "single", extra = {}) => makeReel(list, unit, { ...defaults(), ...extra }, "2025-12-31");
const base = plan(source), snapshot = JSON.stringify({ source, base });
const photos = photoEntries(source), slides = plan(photos);
const close = (x,y) => assert.ok(Math.abs(x-y) < .002, x+" ≠ "+y);
assert.deepEqual(photos.map(e=>e.id), ["media:shared", "media:clip", "media:snow"]);
assert.deepEqual(photos[0].photoSources.map(s=>s.entryId), [a.id,b.id]);
assert.deepEqual(photos.map(e=>e.date), [day,day,later]);
assert.equal(photos[1].media[0].kind,"video");
assert.doesNotMatch(JSON.stringify(photos), /private|journey/);
assert.deepEqual(photoEntries([d]), []);
assert.equal(photoEntries([story("u","","p")])[0].date,"");
assert.equal(photoEntries([story("old","1980-04-04","old")])[0].date,"1980-04-04");
assert.equal(locateAnchor(base,{entryId:b.id}),6000);
close(locateAnchor(base,{entryId:b.id,mediaId:"clip"}),9000);
assert.equal(locateAnchor(base,{date:later}),base.frames[2].startMs);

// B and A share both day and photo. A grouped frame alone cannot distinguish them.
for (const unit of ["day","week","month","quarter","year"]) {
  const group = plan(source,unit);
  for (const ms of [6000,7500,9000,10500]) {
    const there = continuePlayback(base,ms,group);
    assert.equal(there.anchor.entryId,b.id);
    const back = continuePlayback(group,there.ms,base,there.anchor);
    assert.equal(back.anchor.entryId,b.id);
    close(back.ms,ms);
  }
}
const before = continuePlayback(base,7500,slides);
close(before.ms,3000);
assert.equal(before.anchor.entryId,b.id);
const after = continuePlayback(slides,before.ms,base,before.anchor);
close(after.ms,7500);
const clip = continuePlayback(base,10500,slides);
assert.equal(clip.anchor.mediaId,"clip");
close(clip.ms,9000);
close(continuePlayback(slides,clip.ms,base,clip.anchor).ms,10500);

// A page turn, scrub or natural advance supersedes the old hint.
const week = plan(source,"week");
const grouped = continuePlayback(base,7500,week);
const lastPage = continuePlayback(week,8000,base,grouped.anchor);
assert.equal(lastPage.anchor.entryId,c.id);
assert.equal(atTime(base,lastPage.ms).frame.entries[0].id,c.id);
const other = continuePlayback(slides,slides.frames[2].startMs,base,before.anchor);
assert.equal(other.anchor.entryId,c.id);

// Layout changes and duration edits preserve position, including a travel gap and the endpoint.
for (const ms of [0,6500,9000,11680,12350,base.totalMs]) {
  close(continuePlayback(base,ms,plan(source)).ms,ms);
}
close(continuePlayback(base,3000,plan(source,"single",{singleSeconds:10})).ms,5000);
const reverse = plan(source,"single",{reverse:true});
assert.equal(continuePlayback(base,10500,reverse).ms,0);
assert.equal(continuePlayback(reverse,3500,base).ms,0);
assert.equal(continuePlayback(base,3400,plan([])).anchor,null);
assert.equal(locateAnchor(plan([]),{entryId:b.id}),0);

// A different event can carry the same original. Preserve identity across
// deduplication, then use the surviving event when the original story goes away.
const sharedLater = story("E",later,"shared");
const stories = plan([a,sharedLater]);
const sharedOnce = plan(photoEntries([a,sharedLater]));
const shared = continuePlayback(stories,stories.frames[1].startMs,sharedOnce);
assert.equal(shared.anchor.entryId,sharedLater.id);
assert.equal(shared.anchor.date,later);
assert.equal(continuePlayback(sharedOnce,shared.ms,stories,shared.anchor).ms,stories.frames[1].startMs);
assert.equal(continuePlayback(sharedOnce,shared.ms,plan([a]),shared.anchor).anchor.entryId,a.id);
assert.equal(continuePlayback(base,10500,plan([a,c,d])).anchor.entryId,a.id);
assert.equal(continuePlayback(base,10500,plan([c,d])).anchor.entryId,c.id);
assert.equal(continuePlayback(base,10500,plan([a,story("B",day,"shared"),c,d])).anchor.entryId,b.id);
// Removing one path to a shared photo must not silently change the current event.
const unlinked = plan([a,story("B",day,"clip"),c,d],"day");
const keptStory = continuePlayback(base,7500,unlinked);
assert.equal(keptStory.anchor.entryId,b.id);
assert.equal(keptStory.anchor.mediaId,"clip");
assert.equal(continuePlayback(unlinked,keptStory.ms,base,keptStory.anchor).anchor.entryId,b.id);
const text = story("text",day);
const withText = plan([a,text,c]), textGroup = plan([a,text,c],"week");
const textHint = continuePlayback(withText,7500,textGroup);
assert.equal(continuePlayback(textGroup,textHint.ms,withText,textHint.anchor).anchor.entryId,text.id);
assert.equal(continuePlayback(textGroup,7500,withText,textHint.anchor).anchor.entryId,c.id);
assert.equal(JSON.stringify({source,base}),snapshot);
console.log("Playback continuity passed: shared stories, photo pages, same-day groups, scrub, deletion, duration, reverse and immutability");
