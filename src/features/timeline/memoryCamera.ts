import { evenCardBox, anchoredLens, clamp, inverse, limits, nearest, type Lens, type MemoryRow, type Metrics } from "./memoryProjection";

/** Local to a single read-only view. Never publishes editor camera changes. */
export class MemoryCamera {
  lenses: Lens[];
  // A located photo may sit off-centre when the row is at its first or last page.
  focus?: number;
  active = 0;
  scroll = 0;
  constructor(public rows: MemoryRow[], public m: Metrics, public linked: boolean, focus?: string) {
    this.lenses = rows.map((row,i) => {
      const match = focus ? row.items.findIndex(item => item.id === focus) : -1;
      if (match >= 0) this.active = i;
      const index = match >= 0 ? match : m.strict ? Math.floor(row.items.length / 2) : (row.items.length-1)/2;
      return {center: m.strict ? row.items[index].u! : index, zoom: m.initial};
    });
    if (rows.length) {
      this.reveal(this.active);
      this.set(this.lens,focus && !m.strict && this.row.items[this.lens.center]?.id===focus ? this.lens.center : undefined);
    }
  }
  get lens() { return this.lenses[this.active]; }
  get row() { return this.rows[this.active]; }
  get maxScroll() { return Math.max(0,this.rows.length*this.m.rowHeight-this.m.height); }
  get index() { return this.focus ?? nearest(this.row.items, this.lens.center, this.m.strict); }
  activate(i:number) {
    if(this.active!==i)this.focus=undefined;
    this.active=i;
  }
  reveal(i: number) {
    this.activate(i);
    this.scroll = Math.min(this.maxScroll, i*this.m.rowHeight);
  }
  rowAt(y:number) {
    return clamp(Math.floor((this.scroll+y)/this.m.rowHeight),0,this.rows.length-1);
  }
  frame(i:number,next:Lens):Lens {
    const zoom=clamp(next.zoom,this.m.min,this.m.max);
    const [low,high]=limits(this.rows[i],this.m.strict);
    const box=evenCardBox(this.m,zoom);
    if(!box)return {center:clamp(next.center,low,high),zoom};
    // Pack to the viewport edge with a little room for the tilted corners.
    const inset=Math.min(high/2,Math.max(0,(this.m.width-box.width-36)/(2*zoom)));
    return {center:clamp(next.center,inset,high-inset),zoom};
  }
  set(next: Lens,focus?:number) {
    this.focus=focus;
    const apply = (i: number) => { this.lenses[i]=this.frame(i,next); };
    if (this.linked) this.rows.forEach((_,i)=>apply(i));
    else apply(this.active);
  }
  zoom(value: number, x=this.m.width/2, anchor=inverse(x,this.lens,this.m.width)) {
    const z = clamp(value,this.m.min,this.m.max);
    if(this.focus!==undefined && z===this.lens.zoom && Math.abs(anchor-inverse(x,this.lens,this.m.width))<1e-8)return;
    if(this.focus!==undefined && x===this.m.width/2) this.set({center:this.focus,zoom:z},this.focus);
    else this.set(anchoredLens(anchor,x,this.m.width,z,limits(this.row,this.m.strict)));
  }
  pan(delta:number, vertical:boolean) {
    if (vertical) {
      const old = this.scroll;
      this.scroll = clamp(old-delta,0,this.maxScroll);
      if(old!==this.scroll)this.activate(this.rowAt(Math.min(this.m.rowHeight*.65,this.m.height/2)));
      return old !== this.scroll;
    }
    const {center,zoom} = this.lens;
    const next={center:center-delta/zoom,zoom};
    if(!this.m.strict && this.frame(this.active,next).center===center)return false;
    this.set(next);
    return this.lens.center !== center;
  }
}

interface Point {x:number; y:number}
const distance = (a:Point,b:Point) => Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));

export function bindMemoryGestures(el: HTMLElement, camera: MemoryCamera, paint: ()=>void) {
  const pointers = new Map<number,Point>();
  let origin:Point, last:Point, stamp=0, speed=0, dist=0, zoom=0, anchor=0;
  let direction: "x"|"y"|null=null, dragged=false, frame:number|undefined, draw=0;
  let pressed:Element|null=null;
  let left=0, top=0;
  const redraw = () => {
    if (!draw) draw = requestAnimationFrame(()=>{draw=0;paint();});
  };
  function releaseCard(){
    pressed?.removeAttribute("data-pressed");
    pressed=null;
  }
  function stop() {
    if(frame!==undefined)cancelAnimationFrame(frame);
    frame=undefined;
    speed=0;
  }
  function cancel() {
    stop();releaseCard();pointers.clear();direction=null;
    el.classList.remove("moving");
  }
  function begin(time:number) {
    const [a,b] = pointers.values();
    origin=last=a; stamp=time;speed=0;direction=null;
    if (b) {
      releaseCard();
      el.classList.add("moving");
      dragged=true;dist=distance(a,b);zoom=camera.lens.zoom;
      anchor=inverse((a.x+b.x)/2,camera.lens,camera.m.width);
      for(const id of pointers.keys()) el.setPointerCapture(id);
    }
  }
  const point = (e:PointerEvent) => ({x:e.clientX-left,y:e.clientY-top});
  function down(e:PointerEvent) {
    if(e.button!==0||pointers.size>=2)return;
    if(!pointers.size){
      // A touch that catches a moving photo should never open its detail dialog.
      dragged=frame!==undefined;
      const rect=el.getBoundingClientRect();
      left=rect.left;top=rect.top;
      if(!dragged && e.target instanceof Element){
        pressed=e.target.closest(".mw-anchor");
        pressed?.setAttribute("data-pressed","");
      }
      const row=camera.rowAt(e.clientY-top);
      if(row!==camera.active){camera.activate(row);redraw();}
    }
    stop();
    pointers.set(e.pointerId,point(e));begin(e.timeStamp);
  }
  function pan(a:Point,time:number) {
    if(!direction)return;
    const delta=a[direction]-last[direction];
    if(!delta)return;
    // Use input time, not the intervals at which a busy UI thread dispatched moves.
    const dt=Math.max(1,time-stamp);
    const weight=1-Math.exp(-dt/29);
    speed=clamp(speed+(delta/dt-speed)*weight,-3,3);
    stamp=time;last=a;
    if(camera.pan(delta,direction==="y"))redraw();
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
      releaseCard();
      direction=camera.m.wall && dy>dx?"y":"x";
      dragged=true;el.setPointerCapture(e.pointerId);el.classList.add("moving");
    }
    pan(a,e.timeStamp);
  }
  function end(e:PointerEvent) {
    if(!pointers.delete(e.pointerId))return;
    releaseCard();
    if(e.type==="pointercancel"){cancel();return;}
    if(pointers.size){begin(e.timeStamp);return;}
    el.classList.remove("moving");
    pan(point(e),e.timeStamp);
    if(!direction || e.timeStamp-stamp>=85 || Math.abs(speed)<.12 ||
      document.hidden || matchMedia("(prefers-reduced-motion:reduce)").matches)return;
    const vertical=direction==="y";
    let then=performance.now();
    function glide(t:number) {
      const dt=t-then;
      if(document.hidden || dt>120)return stop();
      // RAF can refer to a frame that started before pointerup. Zero elapsed
      // time is not an edge hit. Wait for a frame with real travel.
      if(dt>0){
        then=t;
        const decay=270, factor=Math.exp(-dt/decay);
        if(!camera.pan(speed*decay*(1-factor),vertical))return stop();
        speed*=factor;
        paint();
        if(frame===undefined || Math.abs(speed)<.025)return stop();
      }
      frame=requestAnimationFrame(glide);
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
      camera.activate(camera.rowAt(e.clientY-rect.top));
      if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))camera.pan(-(e.deltaX||e.deltaY)*factor,false);
      else camera.zoom(camera.lens.zoom*Math.exp(-clamp(e.deltaY*factor,-240,240)*(camera.m.strict?.0027:.00135)),e.clientX-rect.left);
    }
    redraw();
  }
  function click(e:MouseEvent){if(dragged&&e.detail){e.preventDefault();e.stopPropagation();}}
  const controller=new AbortController(),signal=controller.signal;
  el.addEventListener("pointerdown",down,{signal});
  el.addEventListener("pointermove",move,{signal});
  el.addEventListener("lostpointercapture",e=>{
    // Capture moving from a child card to the stage is part of a normal drag.
    if(e.target===el && pointers.has(e.pointerId))cancel();
  },{signal});
  el.addEventListener("wheel",wheel,{passive:false,signal});
  el.addEventListener("click",click,{capture:true,signal});
  window.addEventListener("pointerup",end,{signal});
  window.addEventListener("pointercancel",end,{signal});
  window.addEventListener("blur",cancel,{signal});
  window.addEventListener("pagehide", cancel, {signal});
  document.addEventListener("visibilitychange", cancel, {signal});
  return { stop:cancel, dispose:()=>{controller.abort();cancel();cancelAnimationFrame(draw);} };
}
