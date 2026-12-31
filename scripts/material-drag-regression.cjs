// Synthetic pointer delivery only. No browser profile, project data or timers.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
const {getEventListeners}=require("node:events");
// A child blur can only reach a window listener installed in capture mode.
class TestWindow extends EventTarget {
  addEventListener(type,listener,options) {
    if(type==="blur")this.capturesBlur=options===true || !!options?.capture;
    super.addEventListener(type,listener,options);
  }
  focusTile() {
    if(this.capturesBlur)this.dispatchEvent(new Event("blur"));
  }
}
const document=new EventTarget(), window=new TestWindow(), source=new EventTarget();
const frames=new Map(), timers=new Map();
let token=0;
window.setTimeout=cb=>{timers.set(++token,cb);return token;};
window.clearTimeout=id=>timers.delete(id);
function load(file,deps={}) {
  const code=ts.transpileModule(fs.readFileSync("src/lib/"+file+".ts","utf8"),{
    compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}
  }).outputText;
  const out={};
  new Function("exports","require","window","document","requestAnimationFrame","cancelAnimationFrame",code)(
    out,name=>deps[name],window,document,cb=>{frames.set(++token,cb);return token;},id=>frames.delete(id));
  return out;
}
const {createMaterialDrag,positionMaterialPreview}=load("materialDrag",{"./pressFeedback":load("pressFeedback")});
const drag=createMaterialDrag();
const log=[];
source.dataset={};source.style={};source.isConnected=true;
source.setPointerCapture=id=>{source.capture=id;};
source.hasPointerCapture=id=>source.capture===id;
source.releasePointerCapture=()=>{source.capture=undefined;};
function fire(type,x=10,y=20,props={}) {
  const target=type==="lostpointercapture"?source:["blur","pagehide"].includes(type)?window:document;
  const event=Object.assign(new Event(type,{cancelable:true}),{pointerId:7,clientX:x,clientY:y},props);
  target.dispatchEvent(event);
  return event;
}
function start(scrollable=false,props={}) {
  drag.start({pointerId:7,pointerType:"touch",isPrimary:true,button:0,currentTarget:source,clientX:10,clientY:20,...props},{
    scrollable,lift:()=>log.push("lift"),
    preview:(x,y)=>log.push(["move",x,y]),
    finish:(action,x,y,moved)=>log.push([action,x,y,moved])
  });
}
function flush() {
  const callbacks=[...frames.values()];frames.clear();
  callbacks.forEach(cb=>cb());
}
function reset(){
  for(const target of [document,window,source])
    for(const type of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture","keydown","visibilitychange","pagehide","blur"])
      assert.equal(getEventListeners(target,type).length,0,"stale listener "+type);
  assert.equal(frames.size,0);
  timers.forEach(cb=>cb());timers.clear();
  assert.equal(source.dataset.lwPress,undefined);
  log.length=0;
}
start(false,{isPrimary:false});start(false,{button:2});
assert.equal(log.length,0);reset();
start();
assert.equal(source.dataset.lwPress,"active");
fire("pointermove",13,23);fire("pointerup",13,23);
assert.deepEqual(log,[["tap",13,23,false]]);reset();

start(true);fire("pointermove",11,57);fire("pointerup",11,57);
assert.deepEqual(log,[["cancel",11,57,false]],"scrolling a caption never places an item");reset();
start();window.focusTile();
assert.deepEqual(log,[],"a search field losing focus to the pressed tile must not cancel a drag");
fire("pointermove",10,45);
assert.equal(source.dataset.lwPress,"release");
for(let i=0;i<100;i++)fire("pointermove",10,46+i);
assert.equal(frames.size,1);flush();
fire("pointermove",40,90);fire("pointerup",42.75,88.125);flush();
assert.deepEqual(log,["lift",["move",10,145],["drop",42.75,88.125,true]]);reset();
start(true,{pointerType:"mouse"});fire("pointerup",90,220);
assert.deepEqual(log,["lift",["drop",90,220,true]],"no move frame required");reset();

for(const interrupt of [
  ()=>fire("pointercancel"), ()=>fire("lostpointercapture"), ()=>fire("blur"), ()=>fire("pagehide"),
  ()=>fire("keydown",0,0,{key:"Escape"}), ()=>drag.cancel(),
  ()=>assert.equal(fire("pointerdown",0,0,{pointerId:8}).defaultPrevented,true),
  ()=>{source.isConnected=false;flush();source.isConnected=true;},
  ()=>{document.hidden=true;fire("visibilitychange");document.hidden=false;}
]){
  start();fire("pointermove",99,43);interrupt();flush();fire("pointerup",99,43);
  assert.deepEqual(log,["lift",["cancel",99,43,true]]);reset();
}
source.setPointerCapture=()=>{throw Error("unsupported");};
start(true,{pointerType:"",isPrimary:false});
fire("pointerup",12,25,{pointerId:8});fire("pointermove",55,25);flush();fire("pointerup",57,27);
assert.deepEqual(log,["lift",["move",55,25],["drop",57,27,true]]);reset();
positionMaterialPreview(source,20,30);
assert.match(source.style.transform,/translate3d.*20px.*14px/);
console.log("PASS material drag taps, touch scroll, coalesced motion, exact drops, interruption and listener cleanup");
