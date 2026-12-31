import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Search, FolderOpen, PanelsTopLeft, Route, CalendarPlus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppStore } from "../store";
import { recipeEvent, recipeShelf, saveRecipe, type CreativeRecipe } from "../lib/creativeRecipes";
import { indexMaterials, filterMaterials, kinds, optionBoard, singleOptionRecipe, workflowPath, canUse,
  type Entry, type Destination, type Filter } from "../lib/materialExplorer";
import { buildCatalog } from "../features/timeline/catalog";
import { localDateValue } from "../lib/localDate";
import { skin } from "../lib/studio";
import { LibraryThumbnail, useLibraryCovers } from "./MaterialPicker";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import "./materialExplorer.css";

const places = {timeline:"时间轴",arrangement:"时间编排",studio:"创作空间"};
const actions = {timeline:CalendarPlus,arrangement:Route,studio:PanelsTopLeft};
const destinations = Object.keys(places) as Destination[];
const filters = Object.keys(kinds) as Filter[];
const errorText=(reason:unknown)=>reason instanceof Error?reason.message:"操作失败，请重试。";

function Preview({row,collection,existing,cover,close}:{
  row:Entry;collection:string;existing?:CreativeRecipe;cover?:{url:string;video:boolean};close:()=>void;
}){
  const [action,setAction]=useState<Destination>();
  const [date,setDate]=useState(()=>localDateValue());
  const [title,setTitle]=useState(row.name);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const navigate=useNavigate();
  const column=useAppStore(s=>s.collections.find(c=>c.id===collection)?.name);
  const recipeId=row.item?existing?.id:row.id;
  async function submit(){
    if(!action||lock.current)return;
    lock.current=true;
    setBusy(true);
    setError("");
    try {
      const state=useAppStore.getState();
      if(state.activeCollectionId!==collection)throw Error("栏目已切换，请重新选择。");
      if(action==="timeline"){
        const t=row.kind==="option"?undefined:buildCatalog(state.eventCategories,state.eventTemplates,
          state.templateVersions,state.templateNodes).get(row.kind==="category"?`category:${row.id}`:`published:${row.id}`);
        if(!row.item&&(!t||t.create.templateVersionId!==row.version))throw Error("分类或模板已更改，请重新选择。");
        const event=await state.createEvent({...t?.create,title:title.trim(),date,category:t?.categoryName??"生活",
          libraryItemId:row.item?.id,description:"",files:[],tags:[]});
        state.selectEvent(event.id);
        navigate("/timeline");
      }else if(row.item){
        const shelf=recipeShelf(collection);
        const match=singleOptionRecipe(shelf.rows,row.item.id);
        if(shelf.error&&!match)throw Error(shelf.error);
        const id=match?.id??saveRecipe(collection,optionBoard(row.item,skin(3)));
        navigate(workflowPath(id,action));
      }
    }catch(reason){
      lock.current=false;
      setBusy(false);
      setError(errorText(reason));
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)close()}}>
    <DialogContent className="mx-preview" data-material-preview={row.key}>
      <DialogHeader>
        <DialogTitle>{row.name}</DialogTitle>
        <DialogDescription>{kinds[row.kind]} · {row.path.join(" / ")}</DialogDescription>
      </DialogHeader>
      <div className="mx-detail">
        {cover&&(cover.video?<video controls playsInline preload="metadata" src={cover.url}/>:<img alt={row.name} src={cover.url}/>)}
        {row.summary&&<p>{row.summary}</p>}
        {row.lines.length>0&&<><h3>{{option:"素材信息",recipe:"卡片预览",template:"步骤和字段",category:"关联模板"}[row.kind]}</h3>
          <ol>{row.lines.map((line,i)=><li key={i}>{line||"未命名"}</li>)}</ol></>}
        {row.kind==="recipe"&&<small>创作工作流可生成作品或编排，不会自动创建时间轴事件。</small>}
        {row.kind==="category"&&<small>选择日期后可以在此分类下新建事件。</small>}
        {existing&&!action&&<small>生成作品或编排时将复用本机工作流「{existing.board.name}」。</small>}
        {!row.available&&<p>这个工作流还没有卡片，请先在工作流中管理。</p>}
        <Link to={row.manage} className="mx-manage"><FolderOpen size={16}/>管理{kinds[row.kind]}</Link>
      </div>
      <div className="mx-actions">
        {!action?<div className="mx-choices">
          {destinations.filter(d=>canUse(row,d)).map(d=>{
            const Icon=actions[d];
            return d!=="timeline"&&recipeId?
              <Button key={d} asChild><Link data-material-to={d} to={workflowPath(recipeId,d)}><Icon size={16}/>{places[d]}</Link></Button>:
              <Button key={d} data-material-to={d} onClick={()=>setAction(d)}><Icon size={16}/>{places[d]}</Button>;
          })}
        </div>:<form onSubmit={e=>{e.preventDefault();void submit()}}>
          {action==="timeline"?<>
            <p>在「{column||"当前栏目"}」新建时间轴事件</p>
            <div className="mx-form">
              <label>事件标题<input required value={title} onChange={e=>setTitle(e.target.value)}/></label>
              <label>事件日期<input data-material-date required type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label>
            </div>
            {date&&date<localDateValue()&&<p data-material-review>过去的事件会进入待确认，确认已发生后才在日常时间轴显示。</p>}
          </>:<p>先将「{row.name}」保存为当前栏目的单步工作流，再前往{places[action]}填写。模板仅保存在本机，之后可重复使用。</p>}
          {error&&<p role="alert" className="text-destructive">{error}</p>}
          <div className="mx-choices">
            <Button type="button" variant="secondary" disabled={busy} onClick={()=>{setAction(undefined);setError("")}}>返回</Button>
            <Button type="submit" data-material-confirm disabled={busy||(action==="timeline"&&(!title.trim()||!date))}>
              {busy?"处理中…":action==="timeline"?"确认新增":"保存工作流并前往"}
            </Button>
          </div>
        </form>}
      </div>
    </DialogContent>
  </Dialog>;
}

export function MaterialExplorer({builtins}:{builtins:CreativeRecipe[]}){
  const collection=useAppStore(s=>s.activeCollectionId);
  const categories=useAppStore(s=>s.eventCategories);
  const templates=useAppStore(s=>s.eventTemplates);
  const versions=useAppStore(s=>s.templateVersions);
  const nodes=useAppStore(s=>s.templateNodes);
  const items=useAppStore(s=>s.contentLibraryItems);
  const cover=useLibraryCovers();
  const [revision,refresh]=useState(0);
  const shelf=useMemo(()=>recipeShelf(collection),[collection,revision]);
  const {rows,paths}=useMemo(()=>indexMaterials({items,categories,templates,versions,nodes,builtins,local:shelf.rows}),
    [items,categories,templates,versions,nodes,builtins,shelf]);
  const [kind,filter]=useState<Filter>("all");
  const [query,search]=useState("");
  const [where,destination]=useState<Destination|"">("");
  const [group,selectGroup]=useState("");
  const [key,show]=useState("");
  const [limit,more]=useState(8);
  useEffect(()=>{
    const reload=()=>{refresh(v=>v+1);show("")};
    const changed=(e:StorageEvent)=>{if(!e.key||e.key.startsWith("lifeWorkshop.creativeRecipes.v1."))reload()};
    window.addEventListener("storage",changed);
    window.addEventListener(recipeEvent,reload);
    return ()=>{window.removeEventListener("storage",changed);window.removeEventListener(recipeEvent,reload)};
  },[]);
  const result=useMemo(()=>filterMaterials(rows,query,kind,where,group),[rows,query,kind,where,group]);
  const preview=result.find(r=>r.key===key);
  const filtered=!!(query||where||group||kind!=="all");
  function reset(){filter("all");search("");destination("");selectGroup("");more(8)}
  return <div className="mx-root scrollbar-thin" data-material-explorer>
    <section className="mx-library">
      <header>
        <div><h2>素材与工作流</h2><p>找一份素材或工作流，预览后选择用在哪里。</p></div>
        <label className="mx-search"><Search size={18}/><input type="search" aria-label="搜索素材和工作流"
          data-material-search placeholder="搜索名称、分组、步骤或字段" value={query} onChange={e=>{search(e.target.value);more(12)}}/></label>
      </header>
      <div className="mx-filters">
        <div role="group" aria-label="按类型筛选">{filters.map(k=><button key={k} type="button"
          data-material-filter={k} aria-pressed={kind===k} onClick={()=>{filter(k);selectGroup("");more(12)}}>{kinds[k]}</button>)}</div>
        <div>
          {kind!=="category"&&paths.size>0&&<select aria-label="素材分组" data-material-group
            value={group} onChange={e=>{selectGroup(e.target.value);more(12)}}>
            <option value="">全部分组</option>{[...paths].map(([id,label])=><option key={id} value={id}>{label}</option>)}
          </select>}
          <select aria-label="按用途筛选" data-material-destination value={where} onChange={e=>{destination(e.target.value as Destination|"");more(12)}}>
            <option value="">全部用途</option>{destinations.map(d=><option key={d} value={d}>{places[d]}</option>)}
          </select>
          {filtered&&<button className="mx-reset" data-material-reset onClick={reset}>清除筛选</button>}
        </div>
      </div>
      {shelf.error&&<p role="alert" className="text-destructive">{shelf.error}</p>}
      <div className="mx-count"><span role="status">共 {result.length} 项</span>
        <Link to="/materials?tab=exchange">导入素材与事件模板</Link>
      </div>
      {result.length?<div className="mx-grid">{result.slice(0,limit).map(row=>
        <button type="button" key={row.key} data-material-entry={row.key} onClick={()=>show(row.key)}>
          {row.item?<LibraryThumbnail item={row.item} cover={cover(row.id)}/>:<span className="mx-symbol" aria-hidden>{row.icon}</span>}
          <span className="mx-meta"><small>{kinds[row.kind]} · {row.path.join(" / ")}</small><strong>{row.name}</strong>
            <span>{row.summary||row.lines[0]||"查看详情"}</span></span><ChevronRight size={16}/>
        </button>)}</div>:<div className="mx-empty">没有匹配的内容，请换个关键词或清除筛选。</div>}
      {result.length>limit&&<Button data-material-more variant="secondary" onClick={()=>more(n=>n+24)}>查看更多（还有 {result.length-limit} 项）</Button>}
    </section>
    {preview&&<Preview key={key} row={preview} collection={collection} cover={preview.item?cover(preview.id):undefined}
      existing={preview.item?singleOptionRecipe(shelf.rows,preview.id):undefined} close={()=>show("")}/>}
  </div>;
}
