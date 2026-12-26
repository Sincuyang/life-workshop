import type {EventCategoryRecord,EventTemplateRecord,TemplateVersionRecord,TemplateNodeRecord} from "../../types";
import {cardTemplates,type CardTemplateDefinition,type CardTemplateId} from "./cardTemplates";

export function buildCatalog(categories:EventCategoryRecord[],templates:EventTemplateRecord[],versions:TemplateVersionRecord[],nodes:TemplateNodeRecord[]){
  const items=new Map<CardTemplateId,CardTemplateDefinition>();
  const sorted=[...categories].sort((a,b)=>a.sortOrder-b.sortOrder);
  function make(id:CardTemplateId,title:string,category?:EventCategoryRecord,version?:TemplateVersionRecord){
    const categoryName=category?.name??"未分类";
    const roots=version?nodes.filter(n=>n.templateVersionId===version.id&&n.parentId===null).sort((a,b)=>a.order-b.order):[];
    const structure=roots.map(n=>n.title).join(" · ");
    const hint=version?categoryName+" · v"+version.version:"直接创建分类事件";
    const create={title,description:"",eventType:"normal" as const,contentType:"mixed" as const,categoryId:category?.id,templateVersionId:version?.id,cardTint:category?.color};
    items.set(id,{id,name:title,categoryName,hint,structure,group:"basic",previewImage:"",create,
      previewEvent:{...cardTemplates[0].previewEvent,...create,id,category:categoryName,description:structure||hint,width:320,height:200}});
  }
  for(const c of sorted)make(`category:${c.id}`,c.name,c);
  for(const t of templates){
    if(t.status!=="active"||!t.publishedVersionId)continue;
    const v=versions.find(v=>v.id===t.publishedVersionId&&v.templateId===t.id&&v.state==="published");
    if(v)make(`published:${t.id}`,t.name,sorted.find(c=>c.id===t.categoryId),v);
  }
  return items;
}
