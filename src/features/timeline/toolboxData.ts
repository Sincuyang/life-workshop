import {lookup,symbols,bondCards,bondSymbols,identityTemplate,packTemplates} from "./materials";
import {cardTemplates,type CardTemplateId,type CardTemplateDefinition} from "./cardTemplates";
import {splitItems,type Role,type Profile} from "../../lib/profile";
export function saved(key:string):CardTemplateId[]{
  try{
    const values=JSON.parse(localStorage.getItem("life.box."+key)??"[]");
    return Array.isArray(values)?values.filter(id=>typeof id==="string" && (id.startsWith('market:')||id.startsWith('published:')||id.startsWith('category:')||lookup(id as CardTemplateId))):[];
  }catch{return []}
}
export function writeIds(key:string,values:CardTemplateId[]){
  try {localStorage.setItem("life.box."+key,JSON.stringify(values))}catch{ /* keep session state */ }
}


export function toolboxData(items:Map<CardTemplateId,CardTemplateDefinition>,profile:Profile,order:Role[],mine:CardTemplateId[],custom:CardTemplateId[]){
 const resolve=(ids:CardTemplateId[])=>ids.map(id=>items.get(id)??lookup(id)).filter((t):t is CardTemplateDefinition=>!!t);
   const personalized=order.flatMap(r=>packTemplates(r,profile));
  const courses=splitItems(profile.courses).map(course=>identityTemplate("大学生","📝",course+" · 考试",{"课程":course,"学校":profile.school}));
  const all=[...new Map([...items.values(),...courses,...personalized,...bondCards,...bondSymbols,...resolve(mine),...symbols,...resolve(custom),...cardTemplates].map(t=>[t.id,t])).values()];
 return {resolve,all,courses,personalized};
}