import { pressFeedback, releaseFeedback } from "../../lib/pressFeedback";

// Lock the first clear direction for the rest of the gesture. A parallel
// swipe browses the timeline, a perpendicular drag changes card placement.
export function axisIntent(along:number, across:number) {
  const a=Math.abs(along), b=Math.abs(across);
  if(Math.max(a,b)<7)return;
  return a>=b?"pan":"move";
}

export function createAxisPress() {
  let timer:number|undefined;
  let card:HTMLElement|undefined;
  function clear() {
    window.clearTimeout(timer);
    if(card)delete card.dataset.lwPress;
    card=undefined;
  }
  function release() {
    window.clearTimeout(timer);
    if(!card)return;
    releaseFeedback(card);
    card=undefined;
  }
  function begin(element:HTMLElement, action?:()=>void) {
    clear();
    card=element;
    pressFeedback(card);
    if(action)timer=window.setTimeout(()=>{
      release();
      action();
    },460);
  }
  return {begin,release,clear};
}
