import { pressFeedback, releaseFeedback } from "./pressFeedback";

type Down = Pick<PointerEvent,"pointerId"|"pointerType"|"button"|"clientX"|"clientY"|"isPrimary">
  & {currentTarget: HTMLElement};
type DragActions = {
  scrollable: boolean;
  lift?: (x:number,y:number) => void;
  preview: (x:number,y:number) => void;
  finish: (action:"cancel"|"tap"|"drop",x:number,y:number,moved:boolean) => void;
};

// The pointer stays the drop target. Clamp only the floating preview, without a layout read.
export function positionMaterialPreview(el: HTMLElement, x:number, y:number) {
  el.style.transform="translate3d(clamp(4px, calc("+x+"px - 50%), calc(100vw - 100% - 4px)), max(4px, calc("+(y-16)+"px - 100%)), 0)";
}

/** Only the preview is sampled. A quick release always uses the final pointer position. */
export function createMaterialDrag() {
  let cancel: (()=>void) | undefined;
  function start(e: Down, actions: DragActions) {
    if (cancel || e.button!==0 || (e.pointerType && !e.isPrimary)) return;
    const {pointerId, pointerType, currentTarget:source, clientX:sx, clientY:sy} = e;
    const controller = new AbortController();
    const options = {capture:true,signal:controller.signal};
    let x=sx, y=sy, moved=false, frame:number|undefined;
    function finish(action:"cancel"|"tap"|"drop") {
      if (cancel!==abort) return;
      cancel=undefined;
      controller.abort();
      if (frame!==undefined) cancelAnimationFrame(frame);
      if (!moved) releaseFeedback(source);
      if (action==="cancel" && source.hasPointerCapture?.(pointerId)) source.releasePointerCapture(pointerId);
      actions.finish(action,x,y,moved);
    }
    function abort() { finish("cancel"); }
    function pointer(event:PointerEvent) {
      if (event.pointerId!==pointerId) return;
      if (event.type==="lostpointercapture" && event.target!==source) return;
      if (event.type==="pointercancel" || event.type==="lostpointercapture" || !source.isConnected) return abort();
      x=event.clientX;
      y=event.clientY;
      if (!moved && Math.hypot(x-sx,y-sy)>=6) {
        // The caption is a native scroll surface. The image and handle allow vertical drops.
        if (pointerType==="touch" && actions.scrollable && Math.abs(y-sy)>=Math.abs(x-sx)) return abort();
        moved=true;
        releaseFeedback(source);
        actions.lift?.(x,y);
      }
      if (event.type==="pointerup") return finish(moved?"drop":"tap");
      if (!moved || frame!==undefined) return;
      frame=requestAnimationFrame(()=>{
        frame=undefined;
        if (cancel!==abort) return;
        if (!source.isConnected) return abort();
        actions.preview(x,y);
      });
    }
    cancel=abort;
    pressFeedback(source);
    try { source.setPointerCapture(pointerId); } catch { /* Document listeners also handle synthetic pointers. */ }
    document.addEventListener("pointermove",pointer,options);
    document.addEventListener("pointerup",pointer,options);
    document.addEventListener("pointercancel",pointer,options);
    source.addEventListener("lostpointercapture",pointer,options);
    document.addEventListener("pointerdown",event=>{
      if (event.pointerId===pointerId) return;
      abort();
      event.stopPropagation();
      event.preventDefault();
    },options);
    document.addEventListener("keydown",event=>{if(event.key==="Escape")abort();},options);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)abort();},options);
    // A newly pressed tile blurs the previously focused control. Only a blur
    // of the window itself means the user left the application.
    window.addEventListener("blur",abort,{signal:controller.signal});
    window.addEventListener("pagehide",abort,{signal:controller.signal});
  }
  return {start, cancel:()=>cancel?.()};
}
