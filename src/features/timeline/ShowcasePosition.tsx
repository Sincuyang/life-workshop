export function ShowcasePosition({start,end,position,seek,label,onDate}:{
  start:number;end:number;position:number;seek:(next:number)=>void;label?:string;onDate?:()=>void;
}) {
  const span=end-start;
  const ratio=span>0?Math.min(1,Math.max(0,(position-start)/span)):0;
  return <div data-showcase-position className="flex shrink-0 items-center gap-3 bg-card/90 px-4 text-xs text-muted-foreground">
    {onDate ? <button type="button" className="min-h-11 font-medium text-primary" onClick={onDate}>跳日期</button> : <span>位置</span>}
    <input type="range" aria-label="展示位置" aria-valuetext={label || Math.round(ratio*100)+"%"}
      min={0} max={10000} step={1} value={Math.round(10000*ratio)} disabled={span<=0}
      style={{["--seek-progress" as string]:ratio*100+"%",height:"clamp(32px, 6dvh, 44px)",flex:1,minWidth:0,touchAction:"none",padding:0,accentColor:"hsl(var(--primary))"}}
      onChange={e=>seek(start+span*e.currentTarget.valueAsNumber/10000)}/>
    <span className="min-w-9 text-right tabular-nums">{Math.round(ratio*100)}%</span>
  </div>;
}
