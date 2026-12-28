import { hiddenEvent } from "../lib/eventPolicy";
import {useEffect,useState} from "react";
import {liveQuery} from "dexie";
import {db} from "../db";
import {useAppStore} from "../store";
import {dayGap,nextAnnual,type Person} from "../lib/bonds";
import {useTodayKey} from "../lib/useTodayKey";
import {Dialog,DialogTitle,DialogDescription,DialogContent} from "./ui/dialog";
import {createId} from "../db";
import "./bonds.css";

export function usePeople(){
  const key="people:"+useAppStore(s=>s.activeCollectionId);
  const [data,set]=useState<{key:string;rows:Person[]}>();
  useEffect(()=>{
    const sub=liveQuery(()=>db.settings.get(key)).subscribe(r=>set({key,rows:(r?.value as Person[])??[]}));
    return ()=>sub.unsubscribe();
  },[key]);
  return {key,people:data?.key===key?data.rows:[]};
}
const fresh=():Person=>({id:createId("person"),name:"",kind:"朋友",avatar:"",met:"",wechat:"",birthday:"",love:"",next:"",place:"",stages:[]});
export function BondBook({value,change}:{value:string;change:(id:string)=>void}){
  return <Book value={value} change={change}/>;
}

export function PersonProfile({id,close}:{id:string;close:()=>void}){
  return <Book value={id} change={close} close={close}/>;
}

function Book({value,change,close}:{value:string;change:(id:string)=>void;close?:()=>void}){
  const {key,people}=usePeople();
  const [original,setOriginal]=useState<Person>();
  const today=useTodayKey();
  const [open,setOpen]=useState(!!close),[draft,setDraft]=useState<Person|null>(()=>close&&!value?fresh():null),[filter,setFilter]=useState("全部"),[error,setError]=useState("");
  const [masked,mask]=useState(false);
  const [view,setView]=useState(value);
  const {events,activeCollectionId,assetUrls,assets,openEditEvent}=useAppStore();
  const person=people.find(p=>p.id===view);
  const rows=person?events.filter(e=>!hiddenEvent(e)&&e.collectionId===activeCollectionId&&e.personId===person.id).sort((a,b)=>a.date.localeCompare(b.date)||(a.specialConfig?.clock??"").localeCompare(b.specialConfig?.clock??"")):[];
  const selected=people.find(p=>p.id===value);
  const photos=rows.filter(e=>e.coverAssetId&&assetUrls[e.coverAssetId]&&assets.some(a=>a.id===e.coverAssetId&&a.kind==="image"));
  const first=(...names:string[])=>rows.find(e=>names.includes(e.specialConfig?.bond??"")||names.includes(e.title))?.date;
  async function save(p:Person){
    try{
      await db.transaction("rw",db.settings,db.collections,async()=>{
        if(!await db.collections.get(activeCollectionId))throw Error("conflict");
        const old=((await db.settings.get(key))?.value as Person[])??[];
        if(JSON.stringify(old.find(a=>a.id===p.id))!==JSON.stringify(original))throw Error("conflict");
        await db.settings.put({key,value:[...old.filter(a=>a.id!==p.id),{...p,name:p.name.trim(),stages:p.stages.filter(s=>s.date&&s.name.trim()).sort((a,b)=>a.date.localeCompare(b.date))}]});
      });
      setView(p.id);change(p.id);setDraft(null);setOriginal(undefined);setError("");mask(false);
    }catch(e){setError(e instanceof Error&&e.message==="conflict"?"档案已变更，请关闭后重新打开，当前修改未保存":"保存失败，请检查本机空间")}
  }
  async function avatar(file:File){
    try{
      const img=await createImageBitmap(file),size=Math.min(img.width,img.height);
      const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
      canvas.getContext("2d")!.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,128,128);img.close();
      setDraft(old=>old?{...old,avatar:canvas.toDataURL("image/jpeg",.82)}:null);
    }catch{setError("图片无法读取，请换一张")}
  }
  const reminders:string[]=[];
  if(person){
    const met=person.met||first("初遇","初次认识");
    const wx=person.wechat||first("添加微信","初次添加微信");
    const since=person.love||first("恋爱","正式在一起");
    for(const [label,date] of [["认识",met],["加微信",wx],["首次聊天",first("微信聊天","第一次聊天","微信聊天增进感情")],["首次约会",first("约会","第一次约会")],["在一起",since]]){
      if(!date)continue;
      const days=dayGap(date,today);
      reminders.push(label+(days>=0?"已 "+days+" 天":"还有 "+(-days)+" 天"));
      if(days>0&&(label==="在一起"||label==="认识"))reminders.push(label+"周年 · "+dayGap(today,nextAnnual(date,today))+" 天后");
    }
    if(since&&since<=today)for(const d of [100,520])if(dayGap(since,today)<=d)reminders.push("恋爱 "+d+" 天 · 还有 "+(d-dayGap(since,today))+" 天");
    if(person.birthday)reminders.push("生日 · "+dayGap(today,nextAnnual(person.birthday,today))+" 天后");
    if(person.next>=today)reminders.push("再见面 · "+dayGap(today,person.next)+" 天后");
  }
  return <div className="bond-select">
    {!close&&<>
    <select aria-label="素材关联人物" value={selected?.id??""} onChange={e=>change(e.target.value)}>
      <option value="">不关联人物</option>{people.map(p=><option key={p.id} value={p.id}>{p.name} · {p.kind}</option>)}
    </select>
    <button data-bond-book onClick={()=>{setError("");setFilter("全部");setOriginal(undefined);setView(selected?.id||people[0]?.id||"");setDraft(people.length?null:fresh());setOpen(true)}}>{selected?.avatar&&<img src={selected.avatar} alt=""/>}我们之间 ＋</button>
    </>}
    <Dialog open={open} onOpenChange={next=>{if(!next)close?.();setOpen(next)}}>
      <DialogContent className="bond-book max-h-[88dvh] overflow-y-auto p-4">
        <DialogTitle>{draft?"人物档案":"我们之间"}</DialogTitle>
        <DialogDescription>可用昵称。档案和照片随项目设置备份，开启同步后也会同步。遮挡仅影响当前窗口。</DialogDescription>
        {error&&<p role="alert">{error}</p>}
        {draft?<form onSubmit={e=>{e.preventDefault();if(draft.name.trim())void save(draft)}}>
          <label>昵称<input data-person-name required maxLength={30} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <label>关系<select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value})}>{["朋友","喜欢的人","恋人","家人","同学","同事","伴侣","其他"].map(k=><option key={k}>{k}</option>)}</select></label>
          <label>头像<input type="file" accept="image/*" onChange={e=>{if(e.target.files?.[0])void avatar(e.target.files[0])}}/></label>
          {draft.avatar&&<button type="button" onClick={()=>setDraft({...draft,avatar:""})}>移除头像</button>}
          {([["met","认识日期"],["wechat","添加微信"],["birthday","生日"],["love","在一起日期"],["next","下次见面"]] as const).map(([k,label])=><label key={k}>{label}<input type="date" max={k==="next"?"2100-12-31":today} value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}
          <label>认识地点<input value={draft.place} onChange={e=>setDraft({...draft,place:e.target.value})}/></label>
          {draft.stages.map((s,i)=><div key={i} className="flex gap-1">
            <input type="date" aria-label="阶段开始" value={s.date} onChange={e=>setDraft({...draft,stages:draft.stages.map((a,j)=>i===j?{...a,date:e.target.value}:a)})}/>
            <input placeholder="如：逐渐熟悉" value={s.name} onChange={e=>setDraft({...draft,stages:draft.stages.map((a,j)=>i===j?{...a,name:e.target.value}:a)})}/>
            <button type="button" onClick={()=>setDraft({...draft,stages:draft.stages.filter((_,j)=>i!==j)})}>×</button>
          </div>)}
          <button type="button" onClick={()=>setDraft({...draft,stages:[...draft.stages,{date:today,name:""}]})}>＋ 关系阶段</button>
          <button data-save-person className="berry" disabled={!draft.name.trim()}>{close?"保存档案":"保存并关联"}</button>
        </form>:<>

          <div className="flex gap-1 overflow-auto">
            {!masked&&people.map(p=><button key={p.id} aria-pressed={p===person} onClick={()=>{setView(p.id);setFilter("全部")}}>{p.name}</button>)}
            <button onClick={()=>{setOriginal(undefined);setDraft(fresh())}}>＋ 新人物</button>
            <button className="ml-auto" onClick={()=>mask(!masked)}>{masked?"显示":"遮挡"}</button>
          </div>
          {person&&!masked&&<>
            <div className="bond-hero">
              {person.avatar&&<img className="h-14 w-14 rounded-full" src={person.avatar} alt=""/>}
              <strong>{person.name} · {person.kind}</strong><p>{person.place}　{rows.length} 条记录 · {photos.length} 张封面</p>
              <div className="mt-2 flex gap-2"><button onClick={()=>{setOriginal(person);setDraft(person)}}>修改档案</button>
              <button className="berry" onClick={()=>{change(person.id);setOpen(false)}}>{close?"返回关系网络":"关联此人"}</button></div>
            </div>
            <div className="flex flex-wrap gap-1">{reminders.map(r=><span key={r} className="rounded-xl bg-muted p-2 text-xs">{r}</span>)}</div>
            <div className="flex gap-1 overflow-auto">{["全部","聊天","约会","旅行","礼物","照片"].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{k}</button>)}</div>
            {!rows.length&&<p className="text-sm">选中此人后，从素材箱拖出图形或卡片即可记录。</p>}
            {rows.filter(e=>filter==="全部"||(filter==="照片"?photos.includes(e):[e.title,e.specialConfig?.bond,...e.tags].some(v=>v?.includes(filter)))).map(e=>{
              const stage=person.stages.filter(s=>s.date<=e.date).slice(-1)[0];
              return <button data-bond-record className="flex items-center gap-2 text-left" key={e.id} onClick={()=>{setOpen(false);close?.();openEditEvent(e.id)}}>
                {photos.includes(e)?<img className="h-14 w-14 rounded-xl object-cover" src={assetUrls[e.coverAssetId!]} alt=""/>:<span className="text-xl">{e.specialConfig?.glyph||"♡"}</span>}
                <span className="min-w-0 flex-1"><strong className="block truncate">{e.title} {stage&&"· "+stage.name}</strong>{e.date} {e.specialConfig?.clock}
                {e.specialConfig?.agenda?.map((a,i)=><span key={i} className="block truncate">{a.time} {a.name}</span>)}</span>
              </button>
            })}
          </>}
        </>}
      </DialogContent>
    </Dialog>
  </div>;
}
