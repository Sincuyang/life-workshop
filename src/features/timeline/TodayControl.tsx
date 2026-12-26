import {useState} from "react";
import {LocateFixed} from "lucide-react";
const spans=[[365,"一年"],[91,"一季度"],[30,"一个月"],[7,"一周"]] as const;
const key="life.timeline.todaySpan";
export function TodayControl({locate}:{locate:(days:number)=>void}){
 const [days,setDays]=useState(()=>{
 try{return spans.find(([n])=>n===Number(localStorage.getItem(key)))?.[0]??365}catch{return 365}
 });
 return <div className="inline-flex shrink-0 items-center rounded-lg border bg-background text-xs">
 <button type="button" data-today-button title="以今天为中心定位" className="flex h-9 items-center gap-1 rounded-l-lg px-2 hover:bg-secondary" onClick={()=>locate(days)}><LocateFixed size={15}/>今天</button>
 <select aria-label="回到今天的时间跨度" className="h-9 rounded-r-lg border-l bg-background px-1" value={days} onChange={e=>{
 const n=spans.find(([v])=>v===+e.target.value)![0];setDays(n);
 try{localStorage.setItem(key,String(n))}catch{/* Use this session only. */}
 locate(n);
 }}>{spans.map(([n,text])=><option value={n} key={n}>{text}</option>)}</select>
 </div>
}
