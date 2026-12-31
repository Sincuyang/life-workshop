import { useState, type ReactNode } from "react";
import { Check, FileText, Film, Image, Plus, Search, Unlink, StickyNote, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { useCatalog } from "../timeline/useCatalog";
import type { CardTemplateDefinition } from "../timeline/cardTemplates";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";
import { resolveEventMedia } from "../timeline/eventMedia";
import { DAY, clock, day, iso, earliest, latest, validEventDate, periods, rangeOf, valid, type Member, type Project, type Range, type Row } from "./arrangement";

export function Sheet({title,hint,children,close,quick}:{title:string;hint:string;children:ReactNode;close:()=>void;quick?:boolean}) {
  return <Dialog open onOpenChange={open=>{if(!open)close()}}>
    <DialogContent className={"ar-sheet max-h-[88dvh] overflow-y-auto p-5"+(quick?" ar-quick":"")}>
      <DialogTitle className="pr-8 text-lg font-semibold">{title}</DialogTitle>
      <DialogDescription className="mb-4 mt-1 text-xs text-muted-foreground">{hint}</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>;
}

export function DateFields({range,set}:{range:Range;set:(r:Range)=>void}) {
  return <>
    <div className="ar-tabs">{periods.map(period=><button type="button" key={period}
      aria-pressed={range.period===period} onClick={()=>set(rangeOf(range.from,period,0,range.to))}>{period}</button>)}</div>
    <div className="ar-pair">{(["from","to"] as const).map(key=><label key={key}>{key==="from"?"开始日期":"结束日期"}
      <input required type="date" value={range[key]} onChange={e=>{
        if (valid(e.target.value)) set({from:range.from,to:range.to,period:"自定义",[key]:e.target.value});
      }}/></label>)}</div>
  </>;
}

export function Sources({p,events,rows,add,open,create,remove,newProject,workflow,saveTemplate,rename,switchTo,projects}:{
  p:Project;events:TimelineEvent[];rows:Row[];add:(id:string)=>void;open:(row:Row)=>void;
  create:(note:boolean)=>void;remove:(m:Member)=>void;newProject:()=>void;workflow:()=>void;saveTemplate:()=>void;rename:()=>void;
  switchTo:(id:string)=>void;projects:Project[];
}) {
  const [tab,setTab]=useState("全部记录");
  const [query,setQuery]=useState("");
  const assets=useAppStore(s=>s.assets), urls=useAppStore(s=>s.assetUrls);
  const linked=new Map(rows.map(r=>[r.member.id,r]));
  const sources=tab==="编排中" ? p.members.map(m=>{
    const row=linked.get(m.id);
    return { id:m.id, title:row?.title||"原件失效或日期无效", date:row?.date||"", event:row?.event, member:m };
  }) : events.map(event=>({id:event.id,title:event.title,date:event.date,event,member:linked.get(event.id)?.member}));
  const list=sources.filter(s=>(tab!=="照片与视频" || !!s.event?.coverAssetId || !!s.event?.mockImage) &&
    (s.title+" "+s.date).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="ar-sources">
    <div className="ar-row"><small>编排项目 · {p.members.length} 项</small><span className="ar-grow"/>
      <button onClick={rename} title="重命名项目"><Pencil size={15}/></button>
      <button data-new-project onClick={newProject} title="新建编排项目"><Plus size={18}/></button></div>
    <select aria-label="切换项目" className="ar-project" value={p.id} onChange={e=>switchTo(e.target.value)}>
      {projects.map(pr=><option key={pr.id} value={pr.id}>{pr.name}</option>)}
    </select>
    <div className="ar-row">
      <button className="ar-grow" data-arrange-workflow onClick={workflow}>套用工作流</button>
      <button className="ar-grow" data-arrange-save-workflow disabled={!p.members.length} onClick={saveTemplate}>另存为工作流</button>
    </div>
    <div className="ar-row ar-create">
      <button data-new-event className="ar-primary ar-grow" onClick={()=>create(false)}><Plus size={16}/>新建事件</button>
      <button data-new-note onClick={()=>create(true)}><StickyNote size={16}/>便签</button>
    </div>
    <strong>引用已有事件</strong>
    <small>当前栏目 · 资料库与总时间线共用原件</small>
    <div className="ar-tabs">{["全部记录","照片与视频","编排中"].map(t=>
      <button key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <label className="ar-search"><Search size={15}/><input type="search" aria-label="查找事件" placeholder="查找事件、日期…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="ar-list">
      {list.map(({event,id,title,date,member})=>{
        const row=linked.get(id);
        const media=event && resolveEventMedia(event,assets,urls);
        return <div className="ar-row" key={id}>
          <button data-source={id} draggable={!!event} onDragStart={e=>e.dataTransfer.setData("application/x-lw-event",id)}
            disabled={!date || !valid(date)} onClick={()=>row?open(row):add(id)}>
            <span>{media?.imageUrl?<img src={media.imageUrl} loading="lazy" alt=""/>:
              media?.videoUrl?<Film size={17}/>:member?.note?<StickyNote size={17}/>:event?.coverAssetId?<Image size={17}/>:<FileText size={17}/>}</span>
            <div><b>{title}</b><small>{date}</small></div>{row?<Check size={15}/>:date && <Plus size={15}/>}
          </button>
          {member && tab==="编排中" && <button title="移出编排" onClick={()=>remove(member)}><Unlink size={15}/></button>}
        </div>;
      })}
      {!list.length && <small>没有匹配的内容</small>}
    </div>
    <small>{rows.length<p.members.length?"有失效引用，可在「编排中」查看":"点选或拖入引用，保留原日期"}</small>
  </div>;
}

export function RecordForm({date,note,initial,template,save,close}:{date:string;note:boolean;initial?:Member;template?:CardTemplateDefinition;close:()=>void;
  save:(title:string,date:string,text:string,files:File[])=>Promise<void>}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const {resolveTemplate}=useCatalog();
  const input=template?.create;
  const description=template && !["mixed","multi-image","milestone"].includes(template.id)?input?.description:"";
  return <Sheet title={note ? initial?"编辑便签":"新建便签" : template?"新建 · "+template.name:"新建事件"}
    hint={note?"仅保存在本机的当前编排中。":"保存后写入当前栏目，在资料库和总时间线可见，并引用到编排。"} close={()=>{if(!busy)close()}}>
    <form onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      if(template){
        const now=resolveTemplate(template.id);
        if(!now || JSON.stringify(now.create)!==JSON.stringify(input))return setError("素材已更新或移除，请重新选择。");
      }
      const form=new FormData(e.currentTarget);
      const title=String(form.get("title")).trim(), value=String(form.get("date"));
      if(!title || !(note?valid(value):validEventDate(value))) return setError("请填写标题和有效日期。");
      setBusy(true);
      try {
        await save(title,value,String(form.get("text")).trim(),form.getAll("files").filter((f):f is File=>f instanceof File && !!f.size));
      } catch(error) { setError(error instanceof Error ? error.message : "保存失败，请稍后重试。");setBusy(false); }
    }}>
      <label>标题<input autoFocus required name="title" maxLength={120} defaultValue={initial?.note?.title??input?.title}/></label>
      <label>日期<input required type="date" min={note?undefined:earliest} max={note?undefined:latest} name="date" defaultValue={date}/></label>
      <label>内容<textarea name="text" defaultValue={initial?.note?.description??description} maxLength={5000}/></label>
      {template?.id==="holiday"&&<small>默认三天，可在原件中调整结束日期。</small>}
      {!note && <label>{template?.id==="image"?"选择照片":"照片或视频"}<input name="files" type="file" multiple
        required={template?.id==="image"} accept={template?.id==="image"?"image/*":"image/*,video/*"}/></label>}
      {error && <p role="alert">{error}</p>}
      <button className="ar-primary" disabled={busy}>{busy?"保存中…":note?"保存便签":"保存并引用"}</button>
    </form>
  </Sheet>;
}

export function Timing({row,save}:{row:Row;save:(m:Member)=>void}) {
  const [time,setTime]=useState(clock(row.start));
  const [duration,setDuration]=useState(String(row.member.duration||0));
  const end=day(row.date)*DAY+Number(time.slice(0,2))*60+Number(time.slice(3))+Number(duration);
  return <form className="ar-timing" onSubmit={e=>{
    e.preventDefault();
    save({...row.member,minute:Number(time.slice(0,2))*60+Number(time.slice(3)),duration:Number(duration)});
  }}>
    <small>编排时段仅在本项目生效，跟随原件日期移动。</small>
    <div className="ar-pair">
      <label>开始时刻<input required type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      <label>时长（分钟）<input required type="number" min={0} max={366*DAY} value={duration} onChange={e=>setDuration(e.target.value)}/></label>
    </div>
    {time && Number(duration)>0 && Number(duration)<=366*DAY && Number.isFinite(end) && <small>至 {iso(end/DAY)} {clock(end)}</small>}
    <button className="ar-primary">保存编排时段</button>
  </form>;
}
