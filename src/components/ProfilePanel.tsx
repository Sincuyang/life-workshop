import {useEffect,useState} from "react";
import {liveQuery} from "dexie";
import {db} from "../db";
import {useAppStore} from "../store";
import {activeRoles,blank,milestones,roles,type Plan,type Profile} from "../lib/profile";
import {useTodayKey} from "../lib/useTodayKey";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "./ui/dialog";

export function useProfile(){
  const id=useAppStore(s=>s.activeCollectionId);
  const key="profile:"+id;
  const [record,setRecord]=useState<{key:string;value:Profile}>();
  useEffect(()=>{
    const sub=liveQuery(()=>db.settings.get(key)).subscribe(row=>setRecord({key,value:(row?.value as Profile)??blank}));
    return ()=>sub.unsubscribe();
  },[key]);
  return {key,profile:record?.key===key?record.value:blank};
}
export function ProfilePanel({compact=false,strip=false}:{compact?:boolean;strip?:boolean}){
  const {key,profile}=useProfile();
  const [open,setOpen]=useState(false),[draft,set]=useState(profile),[page,tab]=useState("身份");
  const [error,fail]=useState("");
  const today=useTodayKey();
  const list=milestones(profile,today).filter(n=>!n.plan.hidden&&!n.plan.done&&n.role!=="已保留");
  const start=(section:string)=>{set(profile);tab(section);fail("");setOpen(true)};
  function patch(title:string,update:Plan){
    set({...draft,plans:{...draft.plans,[title]:{...draft.plans[title],...update}}});
  }
  const selected=activeRoles(draft);
  return <>
    {strip?(profile.roles.length>0&&list.length>0&&<div data-profile-strip className="flex shrink-0 gap-2 overflow-x-auto border-b bg-card px-2 py-1">
      {list.slice(0,5).map(n=><button key={n.title} className="flex shrink-0 items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs" onClick={()=>start("节点")}>
        <span>{n.title}</span><strong className="text-primary">{n.status}</strong>
      </button>)}
    </div>):compact?<button className="rounded-lg bg-muted px-2 py-1 text-xs" onClick={()=>start("身份")}>设置身份</button>:
    <section className="rounded-2xl border bg-card p-4" data-profile-panel>
      <div className="flex items-center justify-between gap-2">
        <button data-open-profile className="min-w-0 truncate text-left text-sm font-semibold" onClick={()=>start("身份")}>{profile.roles.length?activeRoles(profile).join(" · ")+" ✎":"设置人生档案"}</button>
        <button data-open-nodes className="shrink-0 text-xs text-primary" onClick={()=>start(profile.roles.length?"节点":"身份")}>关键倒计时 ›</button>
      </div>
      {!profile.roles.length?<p className="mt-2 text-xs text-muted-foreground">选择身份，自动整理关键日期和专属卡片。</p>:
      <div className="mt-3 grid gap-2 sm:grid-cols-3">{list.slice(0,3).map(n=><button key={n.title} onClick={()=>start("节点")} className="rounded-xl bg-muted p-3 text-left">
        <span className="block truncate text-sm">{n.plan.top?"★ ":""}{n.title}</span>
        <strong className={"block py-1 text-lg "+(n.days!==undefined&&n.days>=0&&n.days<8?"text-orange-600":"text-primary")}>{n.status}</strong>
        <small className="text-muted-foreground">{n.plan.date?n.plan.date+" · "+(n.plan.source||"自定"):"未确认具体日期"}</small>
      </button>)}</div>}
    </section>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4">
        <DialogTitle>我的人生档案</DialogTitle>
        <DialogDescription>按当前项目保存。启用同步后，档案会随设置同步。日期由你确认，系统不自动读取教务通知。</DialogDescription>
        <div className="flex gap-1">{["身份","节点","归档"].map(v=><button key={v} data-profile-tab={v} onClick={()=>tab(v)} aria-pressed={page===v} className="flex-1 rounded-xl bg-muted py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground">{v}</button>)}</div>
        {page==="身份"?<>
          <button data-cs-profile className="rounded-xl bg-teal-800 p-3 text-sm text-white" onClick={()=>set({...draft,roles:["大学生","计算机专业","求职者",...draft.roles.filter(r=>!(["大学生","计算机专业","求职者"] as string[]).includes(r))],major:"计算机科学与技术"})}>套用「计算机大学生 · 求职」</button>
          <div className="flex flex-wrap gap-1">{roles.map(r=><button key={r} aria-pressed={draft.roles.includes(r)} onClick={()=>set({...draft,roles:draft.roles.includes(r)?draft.roles.filter(v=>v!==r):[...draft.roles,r]})} className="rounded-lg border px-2 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground">{draft.roles[0]===r?"主 · ":""}{r}</button>)}</div>
          <p className="text-xs text-muted-foreground">首选为主要身份。大学生填写计算机相关专业会自动推荐计算机素材。</p>
          {([["school","学校"],["major","专业"],["start","入学年份"],["end","预计毕业年份"],["courses","待考课程（逗号分隔）"],["company","目标企业"],["job","目标岗位"],["project","常用项目"]] as const).map(([field,label])=><label key={field} className="grid gap-1 text-xs">{label}
            <input data-profile-field={field} maxLength={field==="start"||field==="end"?4:160} className="h-10 rounded-lg border bg-background px-3 text-sm" value={draft[field]} onChange={e=>{
              const v=e.target.value;set({...draft,[field]:v,...(field==="start"&&v.length===4&&!draft.end?{end:String(Number(v)+4)}:{})});
            }}/>
          </label>)}
          <button className="text-sm text-primary" onClick={()=>tab("节点")}>查看推荐节点（{selected.length} 个身份） ›</button>
        </>:<>
          {milestones(draft,today).filter(n=>(!!n.plan.hidden||!!n.plan.done||n.role==="已保留")===(page==="归档")).map(({title,plan,status,role})=><div key={title} className="grid gap-2 rounded-xl border p-3">
            <strong className="text-sm">{title} · {status}</strong>
            <div className="flex gap-1">
              <input aria-label={title} type="date" min="2000-01-01" max="2100-12-31" className="h-10 min-w-0 flex-1 rounded-lg bg-muted px-2" value={plan.date??""} onChange={e=>patch(title,{date:e.target.value})}/>
              <select aria-label="日期来源" className="rounded-lg bg-muted text-xs" value={plan.source??"自定"} onChange={e=>patch(title,{source:e.target.value})}><option>自定</option><option>官方通知（手录）</option></select>
            </div>
            <div className="flex items-center gap-3 text-xs"><span className="mr-auto">{role}</span>
              <button onClick={()=>patch(title,{top:!plan.top})}>{plan.top?"取消置顶":"置顶"}</button>
              <button onClick={()=>patch(title,{hidden:!plan.hidden})}>{plan.hidden?"显示":"隐藏"}</button>
              <button onClick={()=>patch(title,{done:!plan.done})}>{plan.done?"重新开启":"完成"}</button>
            </div>
          </div>)}
          <p className="text-xs text-muted-foreground">{page==="归档"?"切换回原身份后，对应节点会重新出现。":"填入日期后显示天数，未公布日期可以留空。"}</p>
        </>}
        <div className="sticky bottom-0 bg-card py-2">
          {error&&<p role="alert">{error}</p>}
          <button data-save-profile className="w-full rounded-xl bg-primary py-3 text-sm text-primary-foreground" onClick={async()=>{
            if([draft.start,draft.end].some(y=>y&&(!/^\d{4}$/.test(y)||Number(y)<1900||Number(y)>2100))||draft.start&&draft.end&&draft.end<draft.start){fail("请核对入学和毕业年份");return}
            if(Object.values(draft.plans).some(p=>p.date&&(p.date<"2000-01-01"||p.date>"2100-12-31"))){fail("节点日期应在 2000 至 2100 年内");return}
            try{await db.settings.put({key,value:draft});setOpen(false)}catch{fail("保存失败，请重试")}
          }}>保存档案与节点</button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
