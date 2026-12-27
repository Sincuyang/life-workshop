import { anchoredLens, clamp, inverse, limits, nearest, type Lens, type MemoryRow, type Metrics } from "./memoryProjection";

/** Local to a single read-only view. Never publishes editor camera changes. */
export class MemoryCamera {
  lenses: Lens[];
  active = 0;
  scroll = 0;
  constructor(public rows: MemoryRow[], public m: Metrics, public linked: boolean, focus?: string) {
    this.lenses = rows.map((row,i) => {
      const match = focus ? row.items.findIndex(item => item.id === focus) : -1;
      if (match >= 0) this.active = i;
      const index = match >= 0 ? match : Math.floor(row.items.length / 2);
      return {center: m.strict ? row.items[index].u! : index, zoom: m.initial};
    });
    if (rows.length) {
      this.reveal(this.active);
      this.set(this.lens);
    }
  }
  get lens() { return this.lenses[this.active]; }
  get row() { return this.rows[this.active]; }
  get maxScroll() { return Math.max(0,this.rows.length*this.m.rowHeight-this.m.height); }
  get index() { return nearest(this.row.items, this.lens.center, this.m.strict); }
  reveal(i: number) {
    this.active = i;
    this.scroll = Math.min(this.maxScroll, i*this.m.rowHeight);
  }
  rowAt(y:number) {
    return clamp(Math.floor((this.scroll+y)/this.m.rowHeight),0,this.rows.length-1);
  }
  set(next: Lens) {
    const apply = (i: number) => {
      const [low,high] = limits(this.rows[i],this.m.strict);
      this.lenses[i] = {center:clamp(next.center,low,high),zoom:clamp(next.zoom,this.m.min,this.m.max)};
    };
    if (this.linked) this.rows.forEach((_,i)=>apply(i));
    else apply(this.active);
  }
  zoom(value: number, x=this.m.width/2, anchor=inverse(x,this.lens,this.m.width)) {
    const z = clamp(value,this.m.min,this.m.max);
    this.set(anchoredLens(anchor,x,this.m.width,z,limits(this.row,this.m.strict)));
  }
  pan(delta:number, vertical:boolean) {
    if (vertical) {
      const old = this.scroll;
      this.scroll = clamp(old-delta,0,this.maxScroll);
      this.active = this.rowAt(Math.min(this.m.rowHeight*.65,this.m.height/2));
      return old !== this.scroll;
    }
    const {center,zoom} = this.lens;
    this.set({center:center-delta/zoom,zoom});
    return this.lens.center !== center;
  }
}

interface Point {x:number; y:number}
const distance = (a:Point,b:Point) => Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));

export function bindMemoryGestures(el: HTMLElement, camera: MemoryCamera, paint: ()=>void) {
  const pointers = new Map<number,Point>();
  let origin:Point, last:Point, stamp=0, speed=0, dist=0, zoom=0, anchor=0;
  let direction: "x"|"y"|null=null, dragged=false, frame=0, draw=0;
  const redraw = () => {
    if (!draw) draw = requestAnimationFrame(()=>{draw=0;paint();});
  };
  function stop() { cancelAnimationFrame(frame); speed=0; }
  function cancel() {
    stop();pointers.clear();direction=null;
    el.classList.remove("moving");
  }
  function begin() {
    const [a,b] = pointers.values();
    origin=last=a; stamp=performance.now();speed=0;direction=null;
    if (b) {
      dragged=true;dist=distance(a,b);zoom=camera.lens.zoom;
      anchor=inverse((a.x+b.x)/2,camera.lens,camera.m.width);
      for(const id of pointers.keys()) el.setPointerCapture(id);
    }
  }
  const point = (e:PointerEvent) => {
    const rect=el.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  };
  function down(e:PointerEvent) {
    if(e.button!==0||pointers.size>=2)return;
    stop();
    const p=point(e);
    if(!pointers.size){dragged=false;camera.active=camera.rowAt(p.y);redraw();}
    pointers.set(e.pointerId,p);begin();
  }
  function move(e:PointerEvent) {
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,point(e));
    const [a,b]=pointers.values();
    if(b) {
      camera.zoom(zoom*distance(a,b)/dist,(a.x+b.x)/2,anchor);
      redraw();return;
    }
    if(!direction) {
      const dx=Math.abs(a.x-origin.x),dy=Math.abs(a.y-origin.y);
      const delta=Math.max(dx,dy);
      if(delta<7 || (camera.m.wall && delta<14 && delta<Math.min(dx,dy)*1.25))return;
      direction=camera.m.wall && dy>dx?"y":"x";
      dragged=true;el.setPointerCapture(e.pointerId);el.classList.add("moving");
    }
    const now=performance.now(), delta=a[direction]-last[direction];
    speed=clamp(.35*speed+.65*delta/Math.max(1,now-stamp),-3,3);
    stamp=now;last=a;
    camera.pan(delta,direction==="y");redraw();
  }
  function end(e:PointerEvent) {
    if(!pointers.delete(e.pointerId))return;
    if(e.type==="pointercancel"){cancel();return;}
    if(pointers.size){begin();return;}
    el.classList.remove("moving");
    if(!direction || performance.now()-stamp>=85 || Math.abs(speed)<.05 || matchMedia("(prefers-reduced-motion:reduce)").matches)return;
    const vertical=direction==="y";
    let then=performance.now();
    function glide(t:number) {
      const f=Math.exp(-clamp(t-then,0,50)/270);then=t;
      const moved=camera.pan(speed*270*(1-f),vertical);
      speed*=f;paint();
      if(moved&&Math.abs(speed)>.012)frame=requestAnimationFrame(glide);
    }
    frame=requestAnimationFrame(glide);
  }
  function wheel(e:WheelEvent){
    e.preventDefault();if(pointers.size)return;
    stop();
    const rect=el.getBoundingClientRect(),factor=e.deltaMode?16:1;
    if(camera.m.wall&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&Math.abs(e.deltaY)>=Math.abs(e.deltaX)){
      camera.pan(-e.deltaY*factor,true);
    }else{
      camera.active=camera.rowAt(e.clientY-rect.top);
      if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))camera.pan(-(e.deltaX||e.deltaY)*factor,false);
      else camera.zoom(camera.lens.zoom*Math.exp(-clamp(e.deltaY*factor,-240,240)*.0027),e.clientX-rect.left);
    }
    redraw();
  }
  function click(e:MouseEvent){if(dragged&&e.detail){e.preventDefault();e.stopPropagation();}}
  const controller=new AbortController(),signal=controller.signal;
  el.addEventListener("pointerdown",down,{signal});
  el.addEventListener("pointermove",move,{signal});
  el.addEventListener("wheel",wheel,{passive:false,signal});
  el.addEventListener("click",click,{capture:true,signal});
  window.addEventListener("pointerup",end,{signal});
  window.addEventListener("pointercancel",end,{signal});
  window.addEventListener("blur",cancel,{signal});
  return { stop:cancel, dispose:()=>{controller.abort();cancel();cancelAnimationFrame(draw);} };
}
