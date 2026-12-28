import type { ContentLibraryItemRecord as Item, EventCategoryRecord as Category, EventTemplateRecord as Template,
  TemplateNodeRecord, TemplateVersionRecord } from "../types";
import type { CreativeRecipe } from "./creativeRecipes";
import type { Board } from "./studio";
import { publishedWorkflows, workflowOptions, workflowSteps } from "./workflowDraft";

export const kinds = { all:"全部", option:"共享素材", template:"事件模板", recipe:"创作工作流", category:"事件分类" };
export type Filter = keyof typeof kinds;
export type Destination = "timeline"|"arrangement"|"studio";
export type Entry = {
  key:string; id:string; kind:Exclude<Filter,"all">; name:string; path:string[];
  summary:string; lines:string[]; keywords:string; icon:string; manage:string;
  recipe?:CreativeRecipe; item?:Item; version?:string; available:boolean; groupIds:string[];
};
export type ExplorerData = {
  items:Item[]; categories:Category[]; templates:Template[]; versions:TemplateVersionRecord[];
  nodes:TemplateNodeRecord[]; builtins:CreativeRecipe[]; local:CreativeRecipe[];
};
const normalize=(s:string)=>s.normalize("NFKC").toLocaleLowerCase();
export function indexMaterials({items,categories,templates,versions,nodes,builtins,local}:ExplorerData) {
  const rows:Entry[]=[];
  function add(row:Omit<Entry,"key"|"keywords">) {
    const keywords=normalize([row.name,...row.path,row.summary,kinds[row.kind],...row.lines].join(" "));
    rows.push({...row,key:row.kind+":"+row.id,keywords});
  }
  const options=workflowOptions(items);
  const names=new Map(options.map(({item})=>[item.id,item.name]));
  const paths=new Map<string,string>();
  const groupChain=new Map<string,string[]>();
  const optionGroups=new Map<string,string[]>();
  const published=publishedWorkflows(templates,versions);
  const groups=new Map(items.filter(i=>i.kind==="group"&&!i.archived).map(g=>[g.id,g.name]));
  const categoryNames=new Map(categories.map(c=>[c.id,c.name]));
  for(const {item,parents} of options){
    const path=parents.map(p=>p.name);
    const ids=parents.map(p=>p.id);
    optionGroups.set(item.id,ids);
    parents.forEach((g,i)=>{
      if(paths.has(g.id))return;
      paths.set(g.id,path.slice(0,i+1).join(" / "));
      groupChain.set(g.id,ids.slice(0,i+1));
    });
    add({id:item.id,item,name:item.name,kind:"option",path:path.length?path:["未分组"],summary:item.description,
      groupIds:ids,icon:"🏷️",available:true,manage:"/materials?tab=library",
      lines:item.fields.map(f=>f.label+" · "+String(item.values[f.id]??"未填写"))});
  }
  for(const t of published) {
    const version=t.publishedVersionId!;
    const steps=workflowSteps(version,nodes);
    const groupIds=[...new Set(steps.flatMap(s=>s.fields.flatMap(f=>f.group?groupChain.get(f.group)??[f.group]:[])))];
    const lines=steps.map(s=>[s.title,...s.fields.map(f=>f.label+(f.group?"（"+(groups.get(f.group)||"分组已失效")+"）":""))]
      .filter((v,i,a)=>v&&a.indexOf(v)===i).join(" · "));
    add({id:t.id,name:t.name,version,kind:"template",path:[categoryNames.get(t.categoryId??"")??"未分类"],
      icon:"📝",available:true,groupIds,summary:t.description,lines,manage:"/materials?tab=templates&draft="+encodeURIComponent(t.id)});
  }
  for(const {shelf,origin} of [{shelf:local,origin:"我的模板"},{shelf:builtins,origin:"内置模板"}]){
    for(const recipe of shelf){
      const {id,board}=recipe;
      const groupIds=[...new Set(board.cards.flatMap(c=>c.materialIds?.flatMap(mid=>optionGroups.get(mid)??[])??[]))];
      const lines=board.cards.map(c=>[c.icon,c.title,c.note,...(c.materialIds??[]).map(mid=>names.get(mid)??"素材已失效")].filter(Boolean).join(" "));
      add({id,name:board.name,recipe,kind:"recipe",icon:board.cards[0]?.icon||"🧩",
        path:[origin,board.treeTemplate||board.mode],summary:board.style.name+" · "+board.cards.length+" 张卡片",
        lines,groupIds,manage:"/materials?tab=workflows",available:!!board.cards.length});
    }
  }
  for(const c of categories) {
    const lines=published.filter(t=>t.categoryId===c.id).map(t=>t.name);
    add({id:c.id,name:c.name,kind:"category",icon:"📂",summary:lines.length+" 份已发布模板",lines,
      path:[c.builtIn?"内置分类":"自定义分类"],groupIds:[],available:true,manage:"/materials?tab=categories"});
  }
  return {rows,paths};
}

export function canUse(row:Entry,where:Destination) {
  if(!row.available)return false;
  return where==="timeline"?row.kind!=="recipe":row.kind!=="category";
}
export function filterMaterials(rows:Entry[],text:string,kind:Filter,where:Destination|"",group=""){
  const terms=normalize(text).trim().split(/\s+/);
  const matches=rows.filter(r=>(kind==="all"||r.kind===kind)&&(!where||canUse(r,where))&&
    (!group||r.groupIds.includes(group))&&terms.every(term=>r.keywords.includes(term)));
  // Exact titles outrank incidental matches in a group path or a workflow step.
  const target=normalize(text).trim();
  if(target){
    const rank=(r:Entry)=>normalize(r.name)===target?0:normalize(r.name).includes(target)?1:2;
    return matches.sort((a,b)=>rank(a)-rank(b));
  }
  if(kind!=="all")return matches;
  const types=["option","template","recipe","category"] as const;
  const lists=types.map(k=>matches.filter(r=>r.kind===k));
  const mixed:Entry[]=[];
  for(let i=0;mixed.length<matches.length;i++)for(const list of lists)if(list[i])mixed.push(list[i]);
  return mixed;
}

export function workflowPath(id:string,where:Exclude<Destination,"timeline">){
  return "/studio?"+(where==="arrangement"?"arrange=1&":"")+"workflow="+encodeURIComponent(id);
}
export function singleOptionRecipe(recipes:CreativeRecipe[],id:string) {
  return recipes.find(r=>r.board.cards.length===1&&r.board.cards[0].materialIds?.length===1&&r.board.cards[0].materialIds[0]===id);
}
export function optionBoard(item:Item,style:Board["style"]):Board {
  return {name:item.name,mode:"自由画布",style,cards:[{
    id:"material-step",title:item.name,icon:"🏷️",date:"",note:"",x:0,y:0,size:1,materialIds:[item.id],
  }]};
}
