import {MaterialImportFlow} from "../components/MaterialImportHint";
import {WorkspacePack} from "../components/WorkspacePack";
import {useMemo} from "react";
import {Market} from "./Market";
import {ContentLibraryPage} from "./ContentLibraryPage";
import {MaterialExplorer} from "../components/MaterialExplorer";
import {CreativeRecipes} from "../components/CreativeRecipes";
import {builtInRecipes} from "../lib/sharedMaterials";
import {MaterialExchange} from "../components/MaterialExchange";
import {Link,Navigate,useLocation,useSearchParams} from "react-router-dom";
import {CategoriesPage} from "./CategoriesPage";
import {TemplatesPage} from "./TemplatesPage";
import {useAppStore} from "../store";
import "./materialsPage.css";
import {useViewChange} from "../components/useViewChange";

export function MaterialsPage(){
  const [query,setQuery]=useSearchParams();
  const location=useLocation();
  const items=useAppStore(s=>s.contentLibraryItems);
  const categories=useAppStore(s=>s.eventCategories);
  const collection=useAppStore(s=>s.activeCollectionId);
  const builtins=useMemo(()=>builtInRecipes(),[]);
  const templates=useAppStore(s=>s.eventTemplates);
  const manage=[
    ["library","内容库",items.filter(i=>i.kind==="option"&&!i.archived).length],
    ["categories","事件分类",categories.length],
    ["templates","事件模板",templates.filter(t=>t.status==="active").length],
    ["market","工坊市场"],["exchange","导入导出 · 素材与事件模板"]
  ] as const;
  const manager=manage.find(([key])=>key===query.get("tab"))?.[0];
  const active=manager??(["packages","workflows","browse"].find(key=>key===query.get("tab"))??(query.has("draft")?"templates":"browse"));
  const materialContent=useViewChange(active);
  // Keep old bookmarks, including query parameters, and activate the single navigation entry.
  if(location.pathname.replace(/\/$/,"")==="/content-library"){
    const next=new URLSearchParams(query);
    next.set("tab","library");
    return <Navigate replace to={"/materials?"+next+location.hash}/>;
  }
  const tab=(key:string,label:string)=><button data-manager-tab={key} aria-pressed={active===key}
    className="aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>setQuery({tab:key})}>{label}</button>;
  return <MaterialImportFlow key={collection}><div className="flex h-full min-h-0 flex-col" data-materials-page>
    <div className="material-actions border-b bg-card">
      <nav aria-label="人生素材箱">
        {tab("browse","浏览")}
        {tab("workflows","生成作品")}
        <Link data-use-box to={"/timeline?box="+(["library","categories","market"].includes(active)?active:"templates")}>创建事件</Link>
        {tab("packages","搬移整包")}
      </nav>
      <select aria-label="整理素材与导入导出" value={manage.some(([key])=>key===active)?active:""}
        onChange={e=>setQuery({tab:e.target.value})}>
        <option value="" disabled>整理与导入导出</option>
        {manage.map(([key,label,count])=><option key={key} value={key} data-manager-tab={key}>
          {label}{count!==undefined?" · "+count:""}</option>)}
      </select>
    </div>
    <div ref={materialContent} data-materials-body className="min-h-0 flex-1">{active==="packages"?<WorkspacePack key={collection}/>:active==="browse"?
      <MaterialExplorer builtins={builtins}/>:
      active==="workflows"?<CreativeRecipes builtins={builtins}/>:active==="library"?<ContentLibraryPage/>:active==="exchange"?<div className="flex h-full flex-col">
      <div className="shrink-0 border-b bg-card px-4 py-2 text-xs text-muted-foreground">此处导入素材与事件模板。
        <Link className="text-primary underline" to="/materials?tab=workflows">导入作品蓝图或导出创作工作流</Link>
      </div><div className="min-h-0 flex-1"><MaterialExchange/></div>
    </div>:active==="market"?<Market/>:active==="categories"?<CategoriesPage/>:<TemplatesPage/>}</div>
  </div></MaterialImportFlow>;
}
