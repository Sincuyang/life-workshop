import {Market} from "./Market";
import {Link,useSearchParams} from "react-router-dom";
import {CategoriesPage} from "./CategoriesPage";
import {TemplatesPage} from "./TemplatesPage";
import {useAppStore} from "../store";
import "./materialsPage.css";

export function MaterialsPage(){
  const [query,setQuery]=useSearchParams();
  const active=query.get("tab")==="market"?"market":query.get("tab")==="categories"?"categories":"templates";
  const categories=useAppStore(s=>s.eventCategories);
  const templates=useAppStore(s=>s.eventTemplates);
  return <div className="flex h-full min-h-0 flex-col" data-materials-page>
    <div className="flex shrink-0 flex-wrap items-center gap-1 border-b bg-card p-2">
      {(["categories","templates","market"] as const).map(t=><button key={t} data-manager-tab={t} aria-pressed={active===t} className="h-10 rounded-lg px-3 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>setQuery({tab:t})}>{t==="market"?"工坊市场":t==="categories"?"事件分类 · "+categories.length:"事件模板 · "+templates.filter(t=>t.status==="active").length}</button>)}
      <Link data-use-box className="ml-auto rounded-lg bg-secondary px-3 py-3 text-xs font-medium" to={"/timeline?box="+active}>去时间线使用 ›</Link>
    </div>
    <div className="min-h-0 flex-1">{active==="market"?<Market/>:active==="categories"?<CategoriesPage/>:<TemplatesPage/>}</div>
  </div>;
}
