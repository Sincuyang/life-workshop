import {designs,duration,dayGap} from "../../lib/bonds";
import type {TimelineEvent,SpecialEventConfig} from "../../types";
import {useTodayKey} from "../../lib/useTodayKey";
import "./bondCard.css";

export function BondFields({config,onChange}:{config:SpecialEventConfig;onChange:(s:SpecialEventConfig)=>void}){
  const fields=config.fields??{},agenda=config.agenda??[];
  const [,name,labels]=designs.find(d=>d[1]===config.bond)??designs[2];
  return <div className="grid grid-cols-2 gap-2 text-xs">
    <select aria-label="情感模板" className="col-span-2 rounded-xl bg-muted p-3" value={name} onChange={e=>onChange({...config,bond:e.target.value,glyph:designs.find(d=>d[1]===e.target.value)?.[0]})}>{designs.map(([g,k])=><option value={k} key={k}>{g} {k}</option>)}</select>
    {(["clock","finish"] as const).map(k=><label key={k} className="grid gap-1">{k==="clock"?"开始":"结束（早于开始按次日）"}<input data-bond-time={k} type="time" className="min-w-0 rounded-lg bg-muted p-2" value={config[k]??""} onChange={e=>onChange({...config,[k]:e.target.value})}/></label>)}
    <span className="col-span-2">{duration(config.clock,config.finish)}</span>
    {labels.split(" ").map(k=><label key={k} className="grid min-w-0 gap-1">{k}<input data-bond-field={k} maxLength={100} className="min-w-0 rounded-lg bg-muted p-2" value={fields[k]??""} onChange={e=>onChange({...config,fields:{...fields,[k]:e.target.value}})}/></label>)}
    {agenda.map((row,i)=><div className="col-span-2 flex gap-1" key={i}>
      <input aria-label="活动时间" className="w-28 rounded-lg bg-muted px-1" type="time" value={row.time} onChange={e=>onChange({...config,agenda:agenda.map((v,j)=>j===i?{...v,time:e.target.value}:v)})}/>
      <input className="min-w-0 flex-1 rounded-lg bg-muted p-2" placeholder="例如：一起看电影" value={row.name} onChange={e=>onChange({...config,agenda:agenda.map((v,j)=>j===i?{...v,name:e.target.value}:v)})}/>
      <button type="button" aria-label="移除子活动" onClick={()=>onChange({...config,agenda:agenda.filter((_,j)=>j!==i)})}>×</button>
    </div>)}
    <button type="button" className="col-span-2 rounded-lg bg-muted p-2" onClick={()=>onChange({...config,agenda:[...agenda,{time:"",name:""}]})}>＋ 添加活动和时间</button>
  </div>;
}
export function BondCard({event:e,imageUrl,person}:{event:TimelineEvent;imageUrl?:string;person?:string}){
  const today=useTodayKey(),c=e.specialConfig??{},idx=Math.max(0,designs.findIndex(d=>d[1]===c.bond));
  const [glyph,name,keys]=designs[idx];
  const info=keys.split(" ").map(k=>c.fields?.[k]).filter(Boolean).join(" · ");
  const elapsed=dayGap(e.date,today);
  const caption=info||e.description||c.agenda?.map(a=>a.name).join(" · ")||person||"";
  const time=[c.clock,c.finish].filter(Boolean).join(" – ");
  const count=[0,1,7,12].includes(idx)?(elapsed<0?"还有 "+(-elapsed)+" 天":elapsed+" 天"):"";
  return <article className="bond-print" data-kind={idx}>
    <header><span>{glyph}　{person||name}</span><time>{e.date.replace(/-/g," · ")}</time></header>
    <div><strong>{e.title}</strong>{caption&&<p>{caption}</p>}</div>
    <aside>{imageUrl&&e.contentType!=="text"?<img src={imageUrl} alt="" draggable={false}/>:<i>{["✳","＋","•••","ʚɞ","♡","☾","✉","∞","♡","✧","▣","✈","✿","☂","❧","❦"][idx]}</i>}</aside>
    <footer><span>{time||name}</span><b>{duration(c.clock,c.finish)||count||(c.agenda?.length?c.agenda.length+" 项活动":e.mood?.emoji)}</b></footer>
  </article>;
}
