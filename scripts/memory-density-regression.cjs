// Geometry in the read-only viewer, independent of browser zoom or asset data.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
function load(file,deps={}) {
  const src=fs.readFileSync("src/features/timeline/"+file+".ts","utf8");
  const out={};
  new Function("exports","require",ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(out,name=>deps[name]??require(name));
  return out;
}
const p=load("memoryProjection",{"./coords":load("coords")});
const {MemoryCamera}=load("memoryCamera",{"./memoryProjection":p});
const row={key:"events",items:Array.from({length:48},(_,i)=>({id:String(i),u:Math.floor(i/3)}))};
let count=0;
for(const [width,height] of [[320,205],[390,555],[844,174],[820,815],[1366,545],[1440,684],[1920,880]]){
  for(const mode of ["single","wall","bottom"])for(const size of [65,100,135])for(const gap of [16,46,120]){
    const config={mode,size,gap,rowGap:38,rule:"even"};
    const m=p.memoryMetrics(width,height,config);
    const cam=new MemoryCamera([row],m,false);
    const px=width*.42,anchor=p.inverse(px,cam.lens,width);
    assert.ok(m.min<=m.initial&&m.initial<=m.max);
    const packed=p.pack(row.items,false,m.lanes,1);
    assert.equal(packed.length,row.items.length);
    let previous=0;
    for(const zoom of [m.min,(m.min+m.initial)/2,m.initial,(m.initial+m.max)/2,m.max]){
      cam.zoom(zoom,px);
      assert.ok(Math.abs(p.project(anchor,cam.lens,width)-px)<1e-6);
      const box=p.evenCardBox(m,zoom);
      assert.ok(box.width>=previous&&box.width>=134&&box.height>=88,JSON.stringify({m,box}));
      assert.ok(box.gap>=9.99&&box.gap<=58,JSON.stringify({m,box}));
      assert.ok(Math.abs(p.project(m.lanes,cam.lens,width)-p.project(0,cam.lens,width)-box.width-box.gap)<1e-6);
      if(m.lanes>1)assert.ok(zoom>=box.width/2+4.99);
      if(width>=1200)assert.ok(zoom<width*.37);
      previous=box.width;
      count++;
    }
    for(const i of [0,row.items.length-1]){
      const edge=new MemoryCamera([row],m,false,row.items[i].id);
      assert.equal(edge.index,i);
      for(const z of [m.initial,m.min,m.max]){
        edge.zoom(z);
        assert.equal(edge.index,i);
        assert.equal(edge.pan(i?-30:30,false),false);
        assert.equal(edge.index,i,"pushing past the boundary preserves focus");
        const x=p.project(i,edge.lens,width),w=p.evenCardBox(m,z).width;
        assert.ok(Math.abs((i?width-x:x)-w/2-18)<1e-6);
      }
    }
    if(m.wall){
      const last={key:"last",items:[{id:"tail",u:1}]};
      const wall=new MemoryCamera([row,last],m,false,"tail");
      wall.scroll=wall.maxScroll;
      assert.equal(wall.pan(-200,true),false);
      assert.equal(wall.row,last);
      assert.equal(wall.focus,0);
    }
    const pair=new MemoryCamera([{...row,items:row.items.slice(0,2)}],m,false);
    assert.equal(pair.lens.center,.5);
    const strict=p.memoryMetrics(width,height,{...config,rule:"strict"});
    assert.equal(p.evenCardBox(strict,strict.initial),null);
    assert.equal(strict.max,160/p.dayWidth);
    assert.ok(p.pack(row.items,true,strict.lanes,1).length<row.items.length);
  }
}
console.log("PASS",count,"even layouts: readable bounds, gutter, staggered anchors, strict isolation, zoom focus");

// Oracle advances one date at a time. Optimized packing must preserve absolute
// lane parity, every duplicate date and the exact spacing boundary.
function sequential(items,lanes,distance){
  const ends=Array(lanes).fill(-Infinity), stacks=[];
  for (const [i,{u}] of items.entries()){
    let lane=-1;
    for(let j=0;j<lanes;j++){
      const n=(i+j)%lanes;
      if(u-ends[n]>=distance){lane=n;break;}
    }
    if(lane<0 || items[i-1]?.u===u) stacks.at(-1).end=i;
    else {
      ends[lane]=u;
      stacks.push({start:i,end:i,lane,u});
    }
  }
  return stacks;
}
const dense=Array.from({length:10000},(_,i)=>({u:i<3000?1:Math.floor(i/4)+(i%4===3?.125:0)}));
for(const lanes of [1,2,3]){
  for(const distance of [0,.125,1,1.125,44,3000])
    assert.deepEqual(p.pack(dense,true,lanes,distance),sequential(dense,lanes,distance));
  const all=p.pack(dense,false,lanes,1);
  for(const center of [0,1.25,4999.875,9999]) for(const zoom of [.5,90,212.5]){
    const lens={center,zoom};
    assert.deepEqual(p.visibleEven(dense.length,lanes,lens,390,230),p.visibleStacks(all,lens,390,230));
  }
}
console.log("PASS 10000 entries: strict / even packing and viewport equivalence");
