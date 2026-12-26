import { useEffect, useState } from "react";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";
import { lookup, symbols } from "./materials";
import type { CardTemplateId } from "./cardTemplates";
import { addDaysToDateKey } from "./cardTemplates";

type Part={id:CardTemplateId;clock:string};
type Kit={name:string;parts:Part[]};
function kit(name:string,items:string[]):Kit{
  return {name,parts:items.map(row=>{
    const [clock,title]=row.split(" ");
    return {clock,id:symbols.find(t=>t.name===title)!.id};
  })};
}
const presets=[
  kit("上学日",["07:30 起床","08:00 早餐","08:30 地铁","09:00 上课","12:00 午饭","13:00 午睡","14:00 学习","18:00 回家"]),
  kit("工作日",["08:00 早餐","08:30 通勤","09:00 上班","12:00 午饭","18:00 下班"]),
  kit("休息日",["10:00 起床","12:00 吃大餐","15:00 看电影","18:00 散步"]),
  kit("旅行日",["08:00 出发","10:00 打卡","11:00 拍照","12:00 聚餐","18:00 日落"])
];
const storage="life.box.kits";
function saved():Kit[]{
  try{
    const rows=JSON.parse(localStorage.getItem(storage)??"[]");
    return rows.filter((k:Kit)=>k.name && k.parts.length && k.parts.every(p=>lookup(p.id)?.create.eventType==="activity"));
  }catch{return []}
}
export function BatchPanel({day,custom}:{day:string;custom:CardTemplateId[]}){
  const [kits,setKits]=useState(saved);
  const [name,setName]=useState("");
  const [parts,setParts]=useState<Part[]>([]);
  const [key,setKey]=useState("");
  const [week,setWeek]=useState(0);
  const [dates,setDates]=useState<string[]>([day]);
  const [message,setMessage]=useState("");
  const [last,setLast]=useState<TimelineEvent[]>([]);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setDates([day]);setWeek(0);setMessage("")},[day]);
  const options=[...custom.map(id=>lookup(id)!),...symbols.filter(t=>t.create.eventType==="activity")];
  const matches=options.filter(t=>!key||t.name.includes(key)||t.hint.includes(key));
  const count=parts.length*dates.length;
  const monday=addDaysToDateKey(day,-((new Date(day+"T00:00Z").getUTCDay()+6)%7)+week*7);
  function useKit(k:Kit){setName(k.name);setParts(k.parts);setMessage("")}
  function save(){
    if(!name.trim()||!parts.length)return;
    if(kits.some(k=>k.name===name.trim())&&!window.confirm("覆盖本机已有的同名组合？"))return;
    const next=[{name:name.trim(),parts},...kits.filter(k=>k.name!==name.trim())];
    try{localStorage.setItem(storage,JSON.stringify(next));setKits(next);setMessage("组合已保存在本机")}catch{setMessage("本机存储空间不足")}
  }
  async function submit(undo=false){
    if(busy)return;
    setBusy(true);
    try{
      const state=useAppStore.getState();
      if(undo){
        await state.undoStamps(last);setLast([]);setMessage("已撤销上一批");return;
      }
      const rows=await state.stampActivities(dates.flatMap(date=>parts.map(p=>{
        const t=lookup(p.id)!;
        return {title:t.name,glyph:t.create.specialConfig!.glyph!,clock:p.clock,group:t.hint,date};
      })));
      setLast(rows);setMessage("已保存 "+rows.length+" 条活动");setDates([]);
    }catch(e){setMessage(e instanceof Error?e.message:"操作失败")}
    finally{setBusy(false)}
  }
  return <div className="batch-panel">
    <div className="flex flex-wrap gap-1">{[...presets,...kits].map((k,i)=><button key={i} onClick={()=>useKit(k)}>{i>=presets.length?"★ ":""}{k.name}</button>)}<button onClick={()=>useKit({name:"",parts:[]})}>清空组合</button></div>
    {kits.some(k=>k.name===name)&&<button onClick={()=>{
      if(!window.confirm("删除本机组合？已添加到时间轴的活动会保留。"))return;
      const next=kits.filter(k=>k.name!==name);
      try{localStorage.setItem(storage,JSON.stringify(next));setKits(next);setName("");setMessage("组合已删除")}catch{setMessage("删除失败")}
    }}>删除已保存的组合</button>}
    <input type="search" aria-label="搜索组合活动" placeholder="搜索并添加活动" value={key} onChange={e=>setKey(e.target.value)}/>
    <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">{matches.slice(0,key?100:20).map(t=><button key={t.id} data-part={t.name} onClick={()=>{setParts([...parts,{id:t.id,clock:""}]);setKey("")}}>{t.create.specialConfig?.glyph}{t.name}</button>)}</div>
    {parts.map((p,i)=><div key={i} className="flex items-center gap-2"><span className="flex-1 truncate">{lookup(p.id)?.create.specialConfig?.glyph} {lookup(p.id)?.name}</span>
      <input aria-label="活动时间" type="time" value={p.clock} onChange={e=>setParts(parts.map((x,j)=>i===j?{...x,clock:e.target.value}:x))}/>
      <button aria-label="移除活动" onClick={()=>setParts(parts.filter((_,j)=>j!==i))}>×</button></div>)}
    <div className="flex gap-1"><input className="min-w-0 flex-1" value={name} maxLength={18} placeholder="命名后可复用" onChange={e=>setName(e.target.value)}/><button disabled={!parts.length||!name.trim()} onClick={save}>保存组合</button></div>
    <div className="flex items-center justify-between"><button disabled={monday<="2000-01-01"} onClick={()=>setWeek(week-1)}>上一周</button>{monday}<button disabled={monday>="2100-12-25"} onClick={()=>setWeek(week+1)}>下一周</button></div>
    <div className="grid grid-cols-7 gap-1">{[..."一二三四五六日"].map((label,i)=>{
      const d=addDaysToDateKey(monday,i);
      return <button key={d} data-stamp-date={d} aria-pressed={dates.includes(d)} disabled={d<"2000-01-01"||d>"2100-12-31"} onClick={()=>setDates(dates.includes(d)?dates.filter(x=>x!==d):[...dates,d].sort())}>{label}<br/>{d.slice(-2)}</button>;
    })}</div>
    <div>{dates.join(" · ")||"请选择日期"} {dates.length>0&&<button onClick={()=>setDates([])}>清空日期</button>}</div>
    <div className="flex gap-2"><button data-save-batch className="flex-1" disabled={!count||count>100||busy} onClick={()=>submit()}>盖章 · {count} 条{count>100?"（最多100条）":""}</button>
      {last.length>0&&<button data-undo-batch disabled={busy} onClick={()=>submit(true)}>撤销上一批</button>}</div>
    <div role="status">{message}</div>
  </div>;
}
