import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Film, FolderHeart, Image as Photo, Layers, Search, Sparkles, X } from "lucide-react";
import { DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { frameMedia, resolveMemorySession, type SessionRequest } from "../../lib/memory/session";
import type { Library, Picked } from "./sessionSource";
import "./memoryPicker.css";

type Source = SessionRequest["sources"][number];
const tabs = {album:"相册",timeline:"时间线",event:"事件",media:"照片与视频",important:"重要事项"};
const icons = {album:FolderHeart,timeline:Layers,event:CalendarDays,media:Photo,important:Sparkles};
const keyOf = (s:Source) => s.kind+":"+s.id;
const empty = {notSelected:"请先选择想播放的内容",readFailed:"读取失败，请重新打开",futureOnly:"所选内容都在未来",
  undatedOnly:"所选影像没有日期，可开启无日期尾组",filtered:"筛选后没有可播放的内容"};
type Props = {
  library: Library; urls: Record<string,string>; initial:SessionRequest; picked?: Picked;
  requestPreview?:(ids:string[])=>void;
  chooseEvents?:()=>void;
  apply:(value:Picked|null,preview?:boolean)=>void; cancel:()=>void;
};

export function MemoryPicker({library,urls,initial,picked,apply,cancel,requestPreview,chooseEvents}:Props) {
  const {shelf,important,input} = library;
  const [draft,set] = useState(picked?.request ?? initial);
  const [tab,choose] = useState<Source["kind"]>(shelf.albums.some(a=>!a.deletedAt) ? "album" : "event");
  const [query,search] = useState("");
  const [limit,more] = useState(40);
  const [review,showReview] = useState(false);
  const update = (patch:Partial<SessionRequest>)=>set(v=>({...v,...patch}));
  const selected = useMemo(()=>new Set(draft.sources.map(keyOf)),[draft.sources]);
  const invalid = !!(draft.from && draft.to && draft.from>draft.to);
  const session = useMemo(()=>invalid ? null : resolveMemorySession(input,draft),[input,draft,invalid]);
  const files = useMemo(()=>frameMedia(session?.entries ?? []),[session]);
  const excluded = new Set(draft.excludeMedia);
  const shown = new Set([...files.map(f=>f.id),...excluded]);
  const visual = initial.showImages;
  const showDate = library.rules?.showDate !== false;
  const choices = useMemo(()=>{
    const items:{source:Source;label:string;hint:string;image?:string;video?:boolean}[]=[];
    const covers = new Map(shelf.albums.map(a=>[a.id,a.coverAssetId]));
    const validCovers = new Set(shelf.members.filter(m=> !m.removedAt && !m.deletedAt && !m.purgedAt &&
      covers.get(m.albumId)===m.assetId).map(m=>m.albumId));
    for (const a of shelf.albums) if (!a.deletedAt && !a.purgedAt)
      items.push({source:{kind:"album",id:a.id},label:a.name,hint:"相册",image:validCovers.has(a.id)?a.coverAssetId:undefined});
    for (const t of shelf.timelines) if (!t.deletedAt && !t.purgedAt)
      items.push({source:{kind:"timeline",id:t.id},label:t.name,hint:"时间线"});
    // Scheduled records can explain an empty selection, never preview a future cover.
    for (const e of shelf.events) {
      const future=e.date > draft.asOfDay;
      items.push({source:{kind:"event",id:e.id},label:e.title||"未命名事件",
        hint:future ? "未来 · 不参与回忆" : showDate ? e.date : "",image:future ? undefined : e.coverAssetId});
    }
    if (visual) for (const a of shelf.originals) if (a.kind==="image"||a.kind==="video")
      items.push({source:{kind:"media",id:a.id},label:a.name||"未命名影像",hint:showDate ? a.captureDay||"日期未知" : "",image:a.id,video:a.kind==="video"});
    for (const e of important)
      items.push({source:{kind:"important",id:e.id},label:e.title,hint:showDate ? e.startDate+" · 全局提醒" : "全局提醒"});
    return items;
  },[shelf,important,visual,showDate,draft.asOfDay]);
  const lookup = new Map(choices.map(row=>[keyOf(row.source),row]));
  const q = query.trim().toLocaleLowerCase();
  const rows = choices.filter(row=>(review ? row.source.kind==="media" && shown.has(row.source.id) : row.source.kind===tab)
    && (!q || (row.label+" "+row.hint).toLocaleLowerCase().includes(q)));
  function switchTab(kind:Source["kind"],review=false) {
    choose(kind); showReview(review); more(40); search("");
  }
  function toggle(source:Source) {
    const k = keyOf(source);
    if (review) {
      if (excluded.has(source.id)) excluded.delete(source.id); else excluded.add(source.id);
      update({excludeMedia:[...excluded]});
    } else update({sources:selected.has(k)?draft.sources.filter(s=>keyOf(s)!==k):[...draft.sources,source]});
  }
  const count = session?.entries.filter(e=>e.title.trim() || e.text.trim() || e.media.some(m=>urls[m.id])).length ?? 0;
  const missing = files.filter(f=>!urls[f.id]).length;
  const reasons = session?.omitted;
  const routes = new Map(files.map(file=>[file.id,file.sources.map(s=>lookup.get(s)?.label).filter(Boolean).join("、")]));
  const previewKey=JSON.stringify(visual ? Array.from(new Set([...files.map(m=>m.id),...rows.slice(0,limit).flatMap(r=>r.image?[r.image]:[])])) : []);
  useEffect(()=>{ requestPreview?.(JSON.parse(previewKey)); },[requestPreview,previewKey]);
  const Icon = icons[tab];
  return <section className="mp-pick" data-memory-picker>
    <header>
      <DialogTitle>选择回忆</DialogTitle>
      {chooseEvents && <button className="text-sm font-medium text-primary" onClick={chooseEvents}>全部事件与分组筛选 →</button>}
      <DialogDescription>{shelf.workspaceName} · 当前空间各栏目与全局事项，仅用于本次播放</DialogDescription>
    </header>
    <div className="mp-body">
      <div className="mp-catalog">
        <nav aria-label="内容来源">{(Object.keys(tabs) as Source["kind"][]).map(k=>
          (k!=="album"||shelf.albums.length>0) && (k!=="timeline"||shelf.timelines.length>0) && (k!=="media"||visual) && <button key={k} data-pick-tab={k} aria-pressed={!review&&k===tab}
            onClick={()=>switchTab(k)}>{tabs[k]}</button>)}</nav>
        <label className="mp-search"><Search size={16}/><input type="search" value={query} aria-label="搜索回忆"
          placeholder={"搜索"+(review?"已选影像":tabs[tab])+"、日期"} onChange={e=>{search(e.target.value);more(40)}}/></label>
        {review && <button className="mp-review" onClick={()=>switchTab("media")}>正在核对影像 · 取消勾选将从所有来源排除　返回</button>}
        <div className="mp-rows" key={tab+review+query}>
          {!rows.length && <div className="mp-nothing"><Icon size={28}/>{q?"没有匹配项":review?"没有影像":"暂无"+tabs[tab]}</div>}
          {rows.slice(0,limit).map(({source,label,hint,image,video})=>{
            const checked = review ? !excluded.has(source.id) : selected.has(keyOf(source));
            return <button key={keyOf(source)} data-pick-id={keyOf(source)} aria-pressed={checked} onClick={()=>toggle(source)}>
              <span className="mp-thumb">{visual && image && urls[image] && !video
                ? <img alt="" loading="lazy" src={urls[image]}/> : video ? <Film size={18}/> : <Icon size={18}/>}</span>
              <span><b>{label}</b><small>{hint}</small>{review&&<small data-pick-path>{checked ? "来自 "+(routes.get(source.id)||label) : "已从所有来源排除"}</small>}</span>
              <i>{checked && <Check size={14}/>}</i>
            </button>;
          })}
          {limit<rows.length && <button onClick={()=>more(limit+40)}>查看更多（还有 {rows.length-limit} 项）</button>}
        </div>
      </div>
      <aside>
        <div className="mp-summary"><b>已选 {draft.sources.length} 项</b><button onClick={()=>update({sources:[],excludeMedia:[]})}>清空</button></div>
        <div className="mp-tags">{draft.sources.map(s=><button key={keyOf(s)} onClick={()=>update({sources:draft.sources.filter(v=>keyOf(v)!==keyOf(s))})}>
          <span>{lookup.get(keyOf(s))?.label||"已失效"}</span><X size={13}/></button>)}</div>
        <button className="mp-return" onClick={()=>{set(initial);switchTab("event")}}>使用当前展示范围</button>
        <div className="mp-dates">{(["from","to"] as const).map(k=><label key={k}>{k==="from"?"开始日期":"结束日期"}
          <input type="date" max={draft.asOfDay} value={draft[k]??""} onChange={e=>update({[k]:e.target.value})}/></label>)}</div>
        {visual && <>
          <label><input type="checkbox" checked={!!draft.mediaOnly} onChange={e=>update({mediaOnly:e.target.checked})}/>只看影像，重复原件只播一次</label>
          <label><input type="checkbox" checked={!!draft.allowUndatedTail} onChange={e=>update({allowUndatedTail:e.target.checked})}/>无日期影像放在单卡片末尾</label>
          <button className="mp-return" onClick={()=>switchTab("media",true)}>核对影像 · {files.length} 个{excluded.size>0 && "（已排除 "+excluded.size+" 个）"}</button>
        </>}
        {initial.showDescriptions && !draft.mediaOnly && <label><input type="checkbox" checked={draft.showDescriptions}
          onChange={e=>update({showDescriptions:e.target.checked})}/>显示正文</label>}
        {!visual && <small>当前展示方案已隐藏影像</small>}
        <small role="status">{invalid?"开始日期不能晚于结束日期":session?.empty?empty[session.empty]:
          [missing && ("有 "+missing+" 个影像尚未载入，请刷新后重试"), reasons?.future && "未来 "+reasons.future, reasons?.undated && "日期未知 "+reasons.undated,
            reasons?.invalidDate && "日期无效 "+reasons.invalidDate, reasons?.unavailable && "失效 "+reasons.unavailable,
            reasons?.filtered && "已筛除 "+reasons.filtered].filter(Boolean).join(" · ")}</small>
      </aside>
    </div>
    <footer>
      {picked && <button onClick={()=>apply(null)}>恢复默认</button>}
      <button onClick={cancel}>取消</button>
      <button data-pick-preview disabled={!count} onClick={()=>session&&apply({request:draft,session},true)}>预览</button>
      <button className="mp-go" data-pick-apply disabled={!count} onClick={()=>session&&apply({request:draft,session})}>
        播放 {count} 条</button>
    </footer>
  </section>;
}
