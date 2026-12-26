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

/** Horizontal today marker: a quiet full-height guide behind cards plus a small screen-space badge. */
export function TodayMarkerHorizontal({today,x,width,variant="pill"}:{today:string;x:number;width:number;variant?:"pill"|"line"|"hidden"}){
 if(variant==="hidden"||!Number.isFinite(x)||width<=0)return null;
 const inView=x>=-0.5&&x<=width+0.5;
 const clampedX=Math.max(44,Math.min(Math.max(44,width-44),x));
 const rangeOut=today<"2000-01-01"||today>="2101-01-01";
 return <div data-today-marker="horizontal" data-date={today} data-in-view={inView} data-range-out={rangeOut||undefined} data-direction={inView?undefined:x<0?"past":"future"} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
  {inView&&<div data-today-line className="absolute bottom-0 top-0 z-[3] w-px bg-primary/45" style={{left:x,boxShadow:"0 0 0 1px hsl(var(--card) / .55)"}}/>}
  {variant!=="line"&&<div data-today-label className="absolute z-[29] flex items-center gap-1.5 rounded-full border border-primary/35 bg-card/95 px-2 py-1 text-[10px] font-semibold text-primary shadow-sm backdrop-blur" style={{left:clampedX,top:8,transform:"translateX(-50%)",whiteSpace:"nowrap"}}>
   {!inView&&<span aria-hidden="true">{x<0?"←":"→"}</span>}
   {inView&&<span data-today-dot className="h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-primary/20"/>}
   <span>今天</span><span className="font-normal opacity-65">{today.slice(5).replace("-","/")}</span>{rangeOut&&<span className="font-normal">· 范围外</span>}
  </div>}
 </div>;
}

/** Vertical today marker is an inserted chronological row, so it never covers an event card. */
export function TodayMarkerVertical({today,variant="pill"}:{today:string;variant?:"pill"|"line"|"hidden"}){
 if(variant==="hidden")return null;
 return <div data-vertical-today-marker data-today-marker="vertical" data-vertical-date={today} data-date={today} aria-label={"今天 "+today} className="mb-5 flex items-center gap-2 pl-7">
  <span data-today-dot className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary ring-4 ring-primary/15"/>
  {variant!=="line"&&<><span data-today-label className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">今天</span>
  <span className="text-[10px] text-muted-foreground">{today}</span></>}
  <span className="h-px min-w-3 flex-1 bg-primary/25"/>
 </div>;
}
