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

export function MaterialsPage(){
  const [query,setQuery]=useSearchParams();
  const location=useLocation();
  const items=useAppStore(s=>s.contentLibraryItems);
  const categories=useAppStore(s=>s.eventCategories);
  const collection=useAppStore(s=>s.activeCollectionId);
  const builtins=useMemo(()=>builtInRecipes(),[]);
  const templates=useAppStore(s=>s.eventTemplates);
  // Keep old bookmarks, including query parameters, and activate the single navigation entry.
  if(location.pathname.replace(/\/$/,"")==="/content-library"){
    const next=new URLSearchParams(query);
    next.set("tab","library");
    return <Navigate replace to={"/materials?"+next+location.hash}/>;
  }
  const tabs=[
    ["browse","统一浏览"],["packages","联合素材包"],["workflows","创作工作流"],["library","内容库",items.filter(i=>i.kind==="option"&&!i.archived).length],
    ["categories","事件分类",categories.length],
    ["templates","事件模板",templates.filter(t=>t.status==="active").length],
    ["market","工坊市场"],["exchange","导入导出"]
  ] as const;
  const active=tabs.find(([key])=>key===query.get("tab"))?.[0]??(query.has("draft")?"templates":"browse");
  return <div className="flex h-full min-h-0 flex-col" data-materials-page>
    <div className="material-actions border-b bg-card">
      <nav aria-label="人生素材箱">
        {tabs.map(([key,label,count])=><button key={key} data-manager-tab={key} aria-pressed={active===key}
          className="aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>setQuery({tab:key})}>
          {label}{count!==undefined&&<span> · {count}</span>}</button>)}
      </nav>
      <div>
        <Link data-use-box to={"/timeline?box="+(active==="browse"||active==="packages"||active==="exchange"||active==="workflows"?"templates":active)}>去时间线使用</Link>
        <Link data-use-arrangement to="/studio?arrange=1&workflow=pick">生成时间编排</Link>
        <Link data-use-studio to="/studio?workflow=pick">生成画布作品</Link>
      </div>
    </div>
    <div data-materials-body className="min-h-0 flex-1">{active==="packages"?<WorkspacePack key={collection}/>:active==="browse"?
      <MaterialExplorer key={collection} builtins={builtins}><CreativeRecipes builtins={builtins}/></MaterialExplorer>:
      active==="workflows"?<CreativeRecipes builtins={builtins}/>:active==="library"?<ContentLibraryPage/>:active==="exchange"?<div className="flex h-full flex-col">
      <div className="shrink-0 border-b bg-card px-4 py-2 text-xs text-muted-foreground">此处导入素材与事件模板。
        <Link className="text-primary underline" to="/materials?tab=workflows">导入作品蓝图或导出创作工作流</Link>
      </div><div className="min-h-0 flex-1"><MaterialExchange/></div>
    </div>:active==="market"?<Market/>:active==="categories"?<CategoriesPage/>:<TemplatesPage/>}</div>
  </div>;
}
