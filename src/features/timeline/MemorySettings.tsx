import "./memoryPhotoReadability.css";
import type { MemoryLayout, RopeStyle } from "../../types";

export const memoryModes = {bottom:"底部时间轴",single:"单绳照片",wall:"多绳照片墙"};

export function Range({label,value,min,max,change}:{label:string;value:number;min:number;max:number;change:(v:number)=>void}){
  return <label>{label}<input type="range" aria-label={label} value={value} min={min} max={max} onChange={e=>change(+e.target.value)}/><output>{value}</output></label>;
}
export function RopeFields({style,update}:{style:RopeStyle;update:(p:Partial<RopeStyle>)=>void}){
  return <>
    <label>绳索颜色<input type="color" value={style.color||"#926f49"} onChange={e=>update({color:e.target.value})}/>
      <button type="button" className="text-primary" onClick={()=>update({color:""})}>跟随主题</button></label>
    <Range label="粗细" min={1} max={9} value={style.weight} change={weight=>update({weight})}/>
    <Range label="弧度（0 为直线）" min={0} max={20} value={style.bend} change={bend=>update({bend})}/>
    <Range label="不透明度" min={15} max={100} value={style.opacity} change={opacity=>update({opacity})}/>
    <label>夹子<select value={style.clip} onChange={e=>update({clip:e.target.value as RopeStyle["clip"]})}>
      <option value="wood">木质</option><option value="metal">金属</option><option value="simple">简约</option><option value="none">隐藏</option>
    </select></label>
    {style.clip!=="none"&&<>
      <Range label="夹子大小" min={60} max={130} value={style.clipSize} change={clipSize=>update({clipSize})}/>
      <label>夹子颜色<input type="color" value={style.clipColor} onChange={e=>update({clipColor:e.target.value})}/></label>
    </>}
  </>;
}
const photoDensities = [
  { label: "多看几张", size: 90, gap: 16 },
  { label: "均衡", size: 100, gap: 30 },
  { label: "突出照片", size: 120, gap: 24 },
] as const;

export function MemorySettings({value,change}:{value:MemoryLayout;change:(v:MemoryLayout)=>void}){
  const update=(p:Partial<MemoryLayout>)=>change({...value,...p});
  return <section className="mw-settings mt-3 rounded-xl border bg-background p-3 text-xs" data-memory-settings>
    <label>排列规则<select data-memory-rule value={value.rule} onChange={e=>update({rule:e.target.value as MemoryLayout["rule"]})}>
      <option value="strict">严格时间比例</option><option value="even">均匀排列</option>
    </select></label>
    <p className="text-muted-foreground">{value.rule==="strict"?"按真实日期定位，密集记录叠放。未定日期的素材可从目录打开。":"按时间顺序等距摆放，间距不代表天数。未定日期的素材排在最后。"}</p>
    {value.rule==="even" && <div className="mw-density-options" role="group" aria-label="照片排布">
      {photoDensities.map(({label,size,gap})=><button key={label} type="button"
        aria-pressed={value.size===size && value.gap===gap}
        onClick={()=>update({size,gap})}>{label}</button>)}
    </div>}
    <Range label="照片大小" min={65} max={135} value={value.size} change={size=>update({size})}/>
    <Range label={value.rule==="even"?"卡片间距":"聚合留白"} min={16} max={120} value={value.gap} change={gap=>update({gap})}/>
    {value.mode==="wall"&&<>
      <label>分绳规则<select value={value.group} onChange={e=>update({group:e.target.value as MemoryLayout["group"]})}>
        <option value="year">按年份</option><option value="type">按内容类型</option><option value="sequence">每六条一组</option>
      </select></label>
      <label>{value.rule==="strict"?"各行同步到同一日期":"各行同步到同一序号"}<input type="checkbox" checked={value.linked} onChange={e=>update({linked:e.target.checked})}/></label>
      <Range label="行间距" min={20} max={105} value={value.rowGap} change={rowGap=>update({rowGap})}/>
      <p className="text-muted-foreground">在照片墙点行名可单独设置绳索。{Object.keys(value.rows).length>0&&<button className="text-primary" onClick={()=>update({rows:{}})}>清除所有行覆盖</button>}</p>
    </>}
    {value.mode==="bottom"?<label>连接线<select value={value.links} onChange={e=>update({links:e.target.value as MemoryLayout["links"]})}>
      <option value="solid">实线</option><option value="dashed">虚线</option><option value="none">隐藏</option>
    </select></label>:<details><summary>绳索、夹子与倾斜</summary>
      <Range label="倾斜上限" min={0} max={5} value={value.tilt} change={tilt=>update({tilt})}/>
      <RopeFields style={value.rope} update={p=>update({rope:{...value.rope,...p}})}/>
    </details>}
    <details><summary>相纸、时间标记与额外内容</summary>
      <Range label="相纸边框" min={3} max={18} value={value.rim} change={rim=>update({rim})}/>
      {value.rule==="even"&&<label>年份分隔<input type="checkbox" checked={value.years} onChange={e=>update({years:e.target.checked})}/></label>}
      <label>标出重要日期<input type="checkbox" checked={value.highlight} onChange={e=>update({highlight:e.target.checked})}/></label>
      <label>额外展示重要事项（全局）<input type="checkbox" checked={value.includeImportant} onChange={e=>update({includeImportant:e.target.checked})}/></label>
      <label>加入全局资料库未关联的照片和视频<input type="checkbox" checked={value.includeUnplaced} onChange={e=>update({includeUnplaced:e.target.checked})}/></label>
      <p className="text-muted-foreground">额外内容独立于当前栏目记录筛选。图片与视频开关仍然生效。</p>
    </details>
  </section>;
}
