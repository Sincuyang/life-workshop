import {useShelf} from "../../lib/market";
import {material} from "./materials";
import {useMemo} from "react";
import {useAppStore} from "../../store";
import {buildCatalog} from "./catalog";
import {lookup} from "./materials";
import type {CardTemplateId} from "./cardTemplates";

export function useCatalog(){
  const categories=useAppStore(s=>s.eventCategories);
  const templates=useAppStore(s=>s.eventTemplates);
  const versions=useAppStore(s=>s.templateVersions);
  const nodes=useAppStore(s=>s.templateNodes);
  const shelf=useShelf();
  const items=useMemo(()=>{
    const map=buildCatalog(categories,templates,versions,nodes);
    for(const pack of shelf.packs)for(const icon of pack.icons){
      const cat=categories.find(c=>c.id===icon.categoryId);
      const id:CardTemplateId=`market:${icon.id}`;
      const t=material("工坊",icon.icon,icon.name);
      const create={...t.create,categoryId:cat?.id,...(icon.image?{eventType:"normal" as const,mockImage:icon.image}: {})};
      map.set(id,{...t,id,hint:cat?.name??pack.pack.name,categoryName:cat?.name,previewImage:icon.image??"",create,previewEvent:{...t.previewEvent,...create,id}});
    }
    return map;
  },[categories,templates,versions,nodes,shelf]);
  return {items,resolveTemplate:(id:CardTemplateId)=>items.get(id)??lookup(id)};
}
