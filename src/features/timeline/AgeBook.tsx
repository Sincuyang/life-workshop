import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { liveQuery } from "dexie";
import { Cake, ChevronLeft, Plus, Star } from "lucide-react";
import { db } from "../../db";
import { useAppStore } from "../../store";
import { agesFor, type AgeSpan } from "../../lib/life";
import { eventPolicy } from "../../lib/eventPolicy";
import { useTodayKey } from "../../lib/useTodayKey";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { dateToAxisX, AXIS } from "./coords";
import type { CameraState } from "../../types";
import "./lifeCards.css";

export function AgeBook({camera, width, compact=false}: {camera?:CameraState; width?:number;compact?:boolean}) {
  const { events, assets, activeCollectionId, collections, openEditEvent, openCreateOnDate, assetUrls } = useAppStore();
  const today = useTodayKey();
  const [birth,setBirth] = useState("");
  const [value,setValue] = useState("");
  const [open,setOpen] = useState(false);
  const [settings,setSettings] = useState(false);
  const [age,setAge] = useState<number|null>(null);
  const [query,setQuery] = useState("");
  const [recordedOnly,setRecordedOnly] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const returnAge = useRef<number|null>(null);
  const [error,setError] = useState("");
  useEffect(()=>{
    const sub=liveQuery(()=>db.settings.get("lifeBirthday")).subscribe(record=>setBirth(String(record?.value ?? "")));
    return ()=>sub.unsubscribe();
  },[]);
  const spans = useMemo(()=>agesFor(birth,today),[birth,today]);
  const grouped = useMemo(()=>{
    const groups = new Map<number,typeof events>();
    if (!open || !spans.length) return groups;
    const byYear = new Map(spans.map(s=>[s.start.slice(0,4),s]));
    for (const e of events) {
      if(e.collectionId!==activeCollectionId || e.date<birth || !eventPolicy(e,today).daily)continue;
      const year=e.date.slice(0,4);
      const found=byYear.get(year);
      const span=found && e.date>=found.start ? found : byYear.get(String(Number(year)-1));
      if(!span || e.date>span.end)continue;
      const list=groups.get(span.age)??[];
      list.push(e);groups.set(span.age,list);
    }
    for(const list of groups.values())list.sort((a,b)=>a.date.localeCompare(b.date));
    return groups;
  },[spans,events,activeCollectionId,open,birth,today]);
  const imageIds = useMemo(()=>new Set(open ? assets.filter(a=>a.kind==="image").map(a=>a.id) : []),[assets,open]);
  const selected = spans.find(item=>item.age===age);
  const records = selected ? grouped.get(selected.age)??[] : [];
  const search = query.trim();
  const visible = spans.filter(span => {
    if (recordedOnly && !grouped.has(span.age)) return false;
    if (!search) return true;
    // A calendar year can include the months on either side of a birthday.
    if (/^\d{4}$/.test(search)) {
      return span.start.slice(0,4) <= search && search <= span.end.slice(0,4) && search <= today.slice(0,4);
    }
    return /^\d{1,3}$/.test(search) && Number(search) === span.age;
  });
  function resetFilters() {
    setQuery("");
    setRecordedOnly(false);
  }
  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!open || !panel) return;
    if (settings || age !== null) {
      panel.scrollTop = 0;
    } else if (returnAge.current !== null) {
      const tile = panel.querySelector<HTMLButtonElement>(`[data-age="${returnAge.current}"]`);
      tile?.focus({preventScroll:true});
      tile?.scrollIntoView({block:"center"});
      returnAge.current = null;
    }
  }, [open,age,settings]);
  function enter(span?:AgeSpan) {
    resetFilters();
    returnAge.current = null;
    setValue(birth);setError("");setSettings(!spans.length);setAge(span?.age??null);setOpen(true);
  }
  async function save(next:string) {
    if(next && !agesFor(next,today).length){setError("请填写真实的出生日期，不能晚于今天。");return;}
    try {
      if(next) await db.settings.put({key:"lifeBirthday",value:next});
      else await db.settings.delete("lifeBirthday");
      resetFilters();
      setBirth(next);setSettings(false);setAge(null);setError("");
      if(!next)setOpen(false);
    } catch {setError("生日保存失败，请重试。");}
  }
  const low="2000-01-01";
  const high="2100-12-31";
  const start=selected && selected.start>low ? selected.start : low;
  const end=selected && selected.end<high ? selected.end : high;
  const [entryDate,setEntryDate]=useState("");
  useEffect(()=>{setEntryDate(today>=start&&today<=end?today:start);},[start,end,today]);
  return <>
    {camera ? spans.filter(s=>s.start>=low && s.start<=high).map(span=>{
      const x=camera.panX+dateToAxisX(span.start)*camera.zoom;
      if (x<0 || x>(width??0) || (camera.zoom<2.6 && span.age%5!==0) || (camera.zoom<.55 && span.age%20!==0)) return null;
      return <button key={span.age} data-age-marker={span.age} onPointerDown={e=>e.stopPropagation()} onClick={()=>enter(span)}
        className="age-marker" style={{left:x,top:camera.panY+AXIS.y*camera.zoom-58}}>{span.age} 岁</button>;
    }) : <button data-age-book className="age-entry" aria-label="岁数卡片" onClick={()=>enter()}><Cake size={17}/>{!compact && (spans.length?spans[0].age+" 岁":"岁数卡")}</button>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent ref={dialog} data-age-book-dialog className="overflow-y-auto p-5">
        <DialogTitle className="flex items-center gap-2 pr-9">
          {(selected || (settings && spans.length>0)) && <button aria-label="返回岁数卡" onClick={()=>{setAge(null);setSettings(false);setError("");}}><ChevronLeft size={21}/></button>}
          {settings?"设置生日":selected?selected.age+" 岁":"我的岁数卡"}
        </DialogTitle>
        <DialogDescription>{settings?"生日用于计算周岁。修改或清除生日不会删除记录。":selected?selected.start+" 至 "+selected.end:collections.find(c=>c.id===activeCollectionId)?.name+" · 点击岁数回看这一年"}</DialogDescription>
        {settings ? <form className="mt-5 grid gap-4" onSubmit={e=>{e.preventDefault();void save(value);}}>
          <input data-birth-date required aria-label="生日" type="date" min="1900-01-01" max={today} className="h-12 w-full min-w-0 rounded-xl border bg-background px-3" value={value} onChange={e=>setValue(e.target.value)}/>
          <p className="text-xs leading-5 text-muted-foreground">所有栏目共用生日，各自展示记录。生日随本地备份保存，开启云同步后也会同步。闰日生日在平年按 2 月 28 日计算。</p>
          {error && <p role="alert">{error}</p>}
          <Button type="submit">生成岁数卡</Button>
          {birth && <Button type="button" variant="ghost" onClick={()=>{if(confirm("清除生日并隐藏岁数卡？原有记录会保留。"))void save("");}}>清除生日</Button>}
        </form> : selected ? <div className="mt-4 grid gap-3">
          {start<=end ? <div className="flex items-center gap-2">
            <input type="date" aria-label="补记日期" className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2" min={start} max={end} value={entryDate} onChange={e=>setEntryDate(e.target.value)}/>
            <Button disabled={!entryDate||entryDate<start||entryDate>end} onClick={()=>{setOpen(false);openCreateOnDate(entryDate);}}><Plus size={15}/>添加事件</Button>
          </div> : <p className="text-sm text-muted-foreground">原时间轴从 2000 年开始，这一岁暂不能补记。</p>}
          {!records.length && <p className="py-8 text-center text-sm text-muted-foreground">这一岁还没有记录</p>}
          {records.map(e=><button className="flex items-center gap-3 rounded-xl bg-muted p-3 text-left" key={e.id} data-age-record onClick={()=>{setOpen(false);openEditEvent(e.id);}}>
            {e.eventType==="memory"&&<Star size={16}/>}
            <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{e.title}</strong><span className="text-xs text-muted-foreground">{e.date} {e.mood?.emoji}</span></span>
          </button>)}
        </div> : <>
          <div className="my-3 grid gap-2">
            <div className="flex items-center gap-2">
              <input type="search" inputMode="numeric" data-age-query aria-label="查找周岁或年份"
                placeholder="输入周岁或年份" value={query} onChange={e=>setQuery(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"/>
              <Button variant="secondary" className="h-11 px-3" onClick={()=>{setValue(birth);setSettings(true);}}>修改生日</Button>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input data-age-recorded type="checkbox" checked={recordedOnly}
                  onChange={e=>setRecordedOnly(e.target.checked)} className="h-4 w-4 accent-primary"/>
                只看有记录
              </label>
              <span role="status">{visible.length} 张卡片</span>
              {(query || recordedOnly) && <button type="button" data-age-reset onClick={resetFilters}
                className="min-h-11 px-1 font-medium text-primary">重置</button>}
            </div>
          </div>
          {!visible.length && <p className="py-6 text-center text-sm text-muted-foreground">
            {search ? "没有匹配的岁数卡，试试其他周岁或年份。" : "当前栏目还没有对应的记录。"}
          </p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{visible.map(span=>{
            const items=grouped.get(span.age)??[];
            const photo=items.find(e=>e.contentType!=="text" && e.coverAssetId && imageIds.has(e.coverAssetId));
            const cover=photo?.coverAssetId ? assetUrls[photo.coverAssetId] : items.find(e=>e.contentType!=="text" && e.mockImage && !e.coverAssetId)?.mockImage;
            return <button data-age={span.age} key={span.age} className="age-tile" onClick={()=>{
              returnAge.current = span.age;
              setAge(span.age);
            }}>
              {cover && <img src={cover} alt=""/>}
              <span><strong>{span.age}</strong> 岁</span><small>{span.start.slice(0,4)} 年起 · {items.length} 条</small>
            </button>;
          })}</div>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
