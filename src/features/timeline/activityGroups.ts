import type { TimelineEvent } from "../../types";
import { dateToAxisX } from "./coords";

export function activityGroups(events:TimelineEvent[],zoom:number,enabled:boolean){
  if(!enabled||zoom>=95)return {singles:events,groups:[]};
  const singles:TimelineEvent[]=[];
  const bins=new Map<number,TimelineEvent[]>();
  for(const e of events){
    if(e.eventType!=="activity"){singles.push(e);continue}
    const key=Math.floor(dateToAxisX(e.date)*zoom/104);
    const items=bins.get(key)??[];
    items.push(e);bins.set(key,items);
  }
  const groups:{key:number;x:number;items:TimelineEvent[]}[]=[];
  for(const [key,items] of bins){
    if(items.length<3){singles.push(...items);continue}
    items.sort((a,b)=>a.date.localeCompare(b.date)||(a.specialConfig?.clock??"").localeCompare(b.specialConfig?.clock??""));
    const mid=items.reduce((sum,e)=>sum+dateToAxisX(e.date)*zoom,0)/items.length;
    groups.push({key,x:Math.max(key*104+44,Math.min(key*104+60,mid)),items});
  }
  return {singles,groups};
}
