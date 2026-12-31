import { useId, useMemo } from "react";
import { Images, ListOrdered, Sparkles } from "lucide-react";
import { active, matchesAlbumRule, validAlbumRule, type AlbumRule } from "../../lib/memory/schema";
import type { Shelf } from "../../lib/memory/albumRepository";

const kinds = [
  ["manual","普通",Images], ["smart","智能",Sparkles], ["timeline","跟随时间线",ListOrdered],
] as const;

export function describeRule(rule:AlbumRule, shelf:Shelf) {
  if(rule.kind==="timeline") {
    const line=shelf.timelines.find(t=>t.id===rule.timelineId && active(t));
    return line ? "跟随「"+line.name+"」" : "来源时间线不可用，自动收录暂停";
  }
  const period=rule.from && rule.to ? rule.from+" 至 "+rule.to :
    rule.from ? "从 "+rule.from+" 起" : rule.to ? "截至 "+rule.to : "";
  return [rule.media==="image"?"照片":rule.media==="video"?"视频":"照片和视频",period,
    rule.tag && "#"+rule.tag,rule.category].filter(Boolean).join(" · ");
}

type Props = {
  shelf:Shelf; field:string; previous?:AlbumRule; rule?:AlbumRule; smart:AlbumRule;
  select:(kind:AlbumRule["kind"]|"manual")=>void;
  setLine:(id:string)=>void; update:(patch:Partial<AlbumRule>)=>void;
};

export function AlbumRules({shelf,field,previous,rule,smart,select,setLine,update}:Props) {
  const lines=shelf.timelines.filter(active);
  const hasLine=lines.some(t=>t.id===rule?.timelineId);
  return <div className="grid min-w-0 grid-cols-1 gap-3">
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-secondary p-1" role="group" aria-label="相册类型">
      {kinds.map(([value,label,Icon])=><button key={value} type="button" data-album-mode={value}
        aria-pressed={(rule?.kind ?? "manual")===value}
        className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
        onClick={()=>select(value)}><Icon size={18}/>{label}</button>)}
    </div>
    {rule?.kind==="smart" && <SmartFields shelf={shelf} field={field} rule={rule} smart={smart} update={update}/>}
    {rule?.kind==="timeline" && <div className="grid min-w-0 grid-cols-1 gap-2">
      <label className="grid min-w-0 grid-cols-1 gap-1">来源时间线
        <select className={field} data-rule-timeline value={hasLine?rule.timelineId:""} onChange={e=>setLine(e.target.value)} required>
          <option value="">请选择时间线</option>
          {lines.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <p className="text-xs leading-5 text-muted-foreground">{!lines.length?"请先在「独立时间线」创建一条时间线。":
        !hasLine && rule.timelineId?"原时间线已不可用，请重新选择。":"收录这条时间线中非隐藏事件的封面和附件，时间线里的事件保持不变。"}</p>
    </div>}
    {rule ? <p className="text-xs leading-5 text-muted-foreground">按拍摄日排序。自动收录会随来源更新，手动加入的素材会保留。</p> :
      previous && <p className="text-xs leading-5 text-muted-foreground">改为普通相册后，只保留手动加入和固定的素材。原件仍在资料库。</p>}
  </div>;
}

function SmartFields({shelf,field,rule,smart,update}:Pick<Props,"shelf"|"field"|"smart"|"update"> & {rule:AlbumRule}) {
  const list=useId();
  const choices=useMemo(()=>{
    const tags=new Set<string>(), categories=new Set<string>();
    for(const asset of shelf.originals) {
      if(asset.kind!=="image" && asset.kind!=="video") continue;
      if(typeof asset.category==="string" && asset.category) categories.add(asset.category);
      if(Array.isArray(asset.tags)) for(const tag of asset.tags) if(typeof tag==="string") tags.add(tag);
    }
    return {tag:[...tags].sort(),category:[...categories].sort()};
  },[shelf.originals]);
  const count=useMemo(()=>validAlbumRule(rule) && shelf.originals.reduce(
    (n,asset)=>n+Number(matchesAlbumRule(asset,rule)),0),[shelf.originals,rule]);
  return <div className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl bg-secondary/70 p-3">
    <label className="grid min-w-0 grid-cols-1 gap-1">素材类型
      <select className={field} data-rule-media value={rule.media ?? ""}
        onChange={e=>update({media:e.target.value==="image"?"image":e.target.value==="video"?"video":undefined})}>
        <option value="">照片和视频</option><option value="image">仅照片</option><option value="video">仅视频</option>
      </select>
    </label>
    <div className="grid min-w-0 grid-cols-1 gap-3 min-[400px]:grid-cols-2">
      {(["from","to"] as const).map(key=><label key={key} className="grid min-w-0 grid-cols-1 gap-1">
        {key==="from"?"拍摄起日":"拍摄止日"}
        <input type="date" className={field+" min-h-11 px-2"} data-rule-from={key==="from"||undefined}
          data-rule-to={key==="to"||undefined} value={rule[key] ?? ""} max="9999-12-31"
          onChange={e=>update({[key]:e.target.value})}/>
      </label>)}
      {(["tag","category"] as const).map(key=><label key={key} className="grid min-w-0 grid-cols-1 gap-1">
        {key==="tag"?"素材标签":"素材分类"}
        <input className={field} placeholder="不限" list={list+key} value={smart[key] ?? ""}
          data-rule-tag={key==="tag"||undefined} data-rule-category={key==="category"||undefined}
          onChange={e=>update({[key]:e.target.value})}/>
        <datalist id={list+key}>{choices[key].map(value=><option key={value} value={value}/>)}</datalist>
      </label>)}
    </div>
    {count===false ? <p role="alert" className="text-destructive">请检查拍摄日期，起日不能晚于止日。</p> :
      <p role="status" className="text-xs leading-5 text-muted-foreground">
        <b className="mr-1 text-primary" data-rule-matches>资料库中 {count} 份符合条件。</b>
        留空即不限，多项条件需同时满足。{(rule.from||rule.to) && "限日期时跳过拍摄日期不明的素材。"}
      </p>}
  </div>;
}
