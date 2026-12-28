// T14. Read-only geometry against the actual Timeline calendar and lens helpers.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
function load(file,deps={}){
  const text=fs.readFileSync("src/features/timeline/"+file+".ts","utf8");
  const out={};
  new Function("exports","require",ts.transpile(text,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(out,key=>{
    assert.ok(Object.hasOwn(deps,key), "unexpected runtime import "+key);
    return deps[key];
  });
  return out;
}
const coords=load("coords");
const p=load("memoryProjection",{"./coords":coords});
const story=load("storyProjection",{"./coords":coords,"./memoryProjection":p});
const point=(id,date,key=id,clock,media={})=>({
  event:{id,date,title:id,description:"",x:411,y:66,width:330,height:207,specialConfig:clock?{clock}:undefined},
  sortKey:key,source:"Synthetic",count:0,...media,
});
const input=[
  point("last","2100-12-31","2"),point("early","2000-01-01","7"),
  point("a","2024-02-29","3"),point("b","2024-02-29","3"),
  point("afternoon","2024-02-29","0","15:45",{imageUrl:"photo"}),
  point("morning","2024-02-29","8","08:00"),point("video","2024-02-29","1",undefined,{videoUrl:"film"}),
  point("undated","","4"),point("bad","2100-02-29","6"),
  point("old","1999-12-31","5"),point("future","2101-01-01","9"),
];
const before=JSON.stringify(input);
const strict=story.indexStory(input,"strict");
assert.deepEqual(strict.points.map(r=>r.id),["early","morning","afternoon","video","a","b","last"]);
assert.deepEqual(strict.outside.map(e=>e.event.id),["undated","bad","old","future"]);
assert.equal(new Set(strict.points.slice(1,6).map(r=>r.u)).size,1,"one shared leap-day anchor");
assert.equal(strict.nextPhoto[1],2);
assert.equal(strict.nextVideo[1],3);
assert.equal(strict.points[0].u,coords.AXIS.startX);
assert.equal(strict.points.at(-1).u,p.lastDateX);
const even=story.indexStory(input,"even");
assert.deepEqual(even.points.map(r=>r.id),["afternoon","video","last","a","b","undated","old","bad","early","morning","future"]);
assert.ok(even.points.every((r,i)=>r.u===i));
assert.equal(story.indexStory([],"strict").points.length,0);
assert.equal(story.focusStory(story.indexStory([],"strict"),{center:42,zoom:3}),-1);
assert.equal(story.indexStory(input.slice(7),"strict").points.length,0);
const near=(a,b,limit=1e-6)=>assert.ok(Math.abs(a-b)<=limit,"expected "+a+" near "+b);
function localDate(date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
const former=process.env.TZ;
for(const zone of ["Asia/Shanghai","America/New_York","Europe/Paris"]){
  process.env.TZ=zone;
  const local=load("coords"), math=load("memoryProjection",{"./coords":local});
  const dates=["2000-01-01","2024-03-09","2024-03-10","2024-03-11","2024-03-31","2024-11-03","2024-11-04","2100-12-31"];
  for(const date of dates)assert.equal(local.axisXToDate(math.datePosition(date)),date,zone+" calendar");
  const span=math.datePosition(dates[3])-math.datePosition(dates[2]);
  near(span/math.dayWidth,zone==="America/New_York"?23/24:1);
}
if(former===undefined)delete process.env.TZ;else process.env.TZ=former;
const dense=Array.from({length:15000},(_,i)=>point("row-"+i,localDate(new Date(2015,0,1+Math.floor(i/5))),String(i).padStart(6,"0")));
const sameDay=story.indexStory(Array.from({length:4000},(_,i)=>point(String(i),"2026-12-31")),"strict");
assert.equal(sameDay.buckets.day.length,1);
assert.equal(sameDay.buckets.day[0].end,3999);
const indices=["strict","even"].map(rule=>story.indexStory(dense,rule));
let runs=0;
for(const [width,height] of [[320,344],[390,596],[844,148],[820,849],[1180,531],[1440,630]]){
  for(const direction of ["horizontal","vertical"]){
    const sparseFrame=story.storyFrame(strict,direction,width,height);
    const far={center:p.datePosition("2060-02-29"),zoom:sparseFrame.max};
    const sparseGroups=story.groupStory(strict,sparseFrame,"event",story.collisionZoom(far.zoom));
    assert.equal(story.storyWindow(strict,sparseFrame,sparseGroups,far,-1).length,0,"a gap stays empty");
    assert.ok(story.focusStory(strict,far)>=0,"the nearest event remains locatable");
    const grouped=story.storyWindow(strict,sparseFrame,sparseGroups,{center:strict.points[1].u,zoom:far.zoom},1);
    assert.equal(grouped[0].group.end-grouped[0].group.start+1,5);
    assert.equal(grouped[0].point.id,"afternoon","prefer photo over video or text");
    const stepped=story.storyWindow(strict,sparseFrame,sparseGroups,{center:strict.points[1].u,zoom:far.zoom,selected:"b"},5);
    assert.equal(stepped[0].point.id,"b","explicit same-day navigation takes precedence over cover");
    assert.equal(story.focusStory(strict,{center:strict.points[1].u,zoom:far.zoom},"b"),5);
    for(const index of indices){
      const frame=story.storyFrame(index,direction,width,height);
      const mid=index.points[7522].u;
      const seen=new Set();
      for(const zoom of [frame.min,frame.fit.zoom,(frame.min+frame.max)*.5,frame.max,...(frame.even?[]:[1/p.dayWidth,10/p.dayWidth,108/p.dayWidth])]){
        const lens={center:mid,zoom};
        const level=story.storyLevel(frame,zoom);
        seen.add(level);
        const groups=story.groupStory(index,frame,level,story.collisionZoom(zoom));
        let first=0;
        for(const g of groups){assert.equal(g.start,first);first=g.end+1;}
        assert.equal(first,index.points.length);
        const anchor=frame.length*.43;
        const world=p.inverse(anchor,lens,frame.length);
        const pinched=story.moveStory(frame,lens,anchor,anchor+14,1.31);
        if(pinched.center>frame.bounds[0]&&pinched.center<frame.bounds[1])
          near(p.project(world,pinched,frame.length),anchor+14);
        const dragged=story.moveStory(frame,lens,anchor,anchor-17);
        if(dragged.center<frame.bounds[1]) near(p.project(mid,dragged,frame.length),frame.length/2-17);
        const rows=story.storyWindow(index,frame,groups,lens,7522);
        assert.ok(rows.length<50,"render bounded to viewport");
        const right=[-Infinity,-Infinity];
        for(const {box,position,group} of rows){
          const cardCenter=frame.vertical?box.top+box.height/2:box.left+box.width/2;
          const point=index.points[group.start];
          near(cardCenter,position);
          near(cardCenter,p.project(frame.even?group.start:coords.dateToAxisX(point.date),lens,frame.length));
          const start=frame.vertical?box.top:box.left;
          const span=frame.vertical?box.height:box.width;
          const lane=frame.lanes===1?0:group.lane;
          assert.ok(start-right[lane]>=10,"adjacent cards must not intersect");
          right[lane]=start+span;
          assert.ok(frame.vertical?box.left>=0&&box.left+box.width<=width:box.top>=0&&box.top+box.height<=height);
        }
        runs++;
      }
      if(!frame.even)assert.deepEqual([...seen].sort(),["day","event","month","year"]);
      assert.equal(story.moveStory(frame,frame.fit,0,1e9).center,frame.bounds[0]);
      assert.equal(story.moveStory(frame,frame.fit,0,-1e9).center,frame.bounds[1]);
    }
  }
}
assert.equal(JSON.stringify(input),before,"projection never edits source data");
console.log("T14 story projection passed:",runs,"geometry cases, 3 time zones, shared anchors, boundaries, grouping, source immutability.");
