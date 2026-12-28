import type {
  ContentFieldType, ContentLibraryItemRecord, EventTemplateRecord,
  TemplateNodeRecord, TemplateVersionRecord,
} from "../types";

export type WorkflowDraft = {
  title:string;
  date:string;
  templateId:string;
  versionId:string;
  layout?:string;
  steps:{ title:string; date:string; note:string; glyph:string; itemIds:string[]; originIndex?:number }[];
};
export type WorkflowRecipe = {
  id:string;
  name:string;
  layout:string;
  steps:{title:string;glyph:string;note:string;date?:string;itemIds?:string[]}[];
};

export function workflowLayouts(recipes:WorkflowRecipe[]) {
  return [...new Set(["自由画布","成长路线","目标成长树","人生树","旅程轴","故事册","星系图","时间轴",
    ...recipes.map(r=>r.layout).filter(Boolean)])];
}

export type WorkflowField = {
  nodeId:string;
  label:string;
  depth:number;
  type:ContentFieldType | "section" | "choice" | "assets";
  required?:boolean;
  placeholder?:string;
  description?:string;
  group?:string;
  multiple?:boolean;
  allowCustom?:boolean;
  value:string;
  ids:string[];
};
export type WorkflowStep = {
  title:string; glyph:string; date:string; note:string; fields:WorkflowField[];
  originIndex?:number;
  itemIds?:string[];
};

export function publishedWorkflows(templates:EventTemplateRecord[], versions:TemplateVersionRecord[]) {
  const published = new Map(versions.filter(v=>v.state==="published").map(v=>[v.id,v.templateId]));
  return templates.filter(t=>t.status==="active" && t.publishedVersionId &&
    published.get(t.publishedVersionId)===t.id);
}

// Walk up to a live root even for a bound subgroup. Orphans and cycles are unavailable.
export function workflowOptions(items:ContentLibraryItemRecord[]) {
  const groups=new Map(items.filter(i=>!i.archived && i.kind==="group").map(i=>[i.id,i]));
  return items.filter(i=>i.kind==="option" && !i.archived).sort((a,b)=>a.sortOrder-b.sortOrder)
    .flatMap(item=>{
      const parents:ContentLibraryItemRecord[]=[];
      let id=item.parentId;
      while(id!==null) {
        const parent=groups.get(id);
        if(!parent || parents.includes(parent))return [];
        parents.unshift(parent);
        id=parent.parentId;
      }
      return [{item,parents}];
    });
}
export type WorkflowOptions=ReturnType<typeof workflowOptions>;
export function forGroup(options:WorkflowOptions,group?:string){
  return group?options.filter(o=>o.parents.some(p=>p.id===group)):options;
}

export function blankStep():WorkflowStep{
  return {title:"新步骤",glyph:"📌",date:"",note:"",fields:[]};
}

// Never recompute the source index after a reorder. A new step has no source card.
export function recipeSteps(recipe:WorkflowRecipe):WorkflowStep[] {
  return recipe.steps.map(({title,glyph,note,date,itemIds},originIndex)=>({
    title,glyph,note,date:date??"",originIndex,fields:[],itemIds:[...new Set(itemIds)],
  }));
}

// Steps follow root order. The flattened controls keep the hierarchy and a separate
// selection per choice. No references to mutable template values enter the form.
export function workflowSteps(versionId:string,nodes:TemplateNodeRecord[]):WorkflowStep[] {
  const tree=new Map<string|null,TemplateNodeRecord[]>();
  for(const node of nodes.filter(n=>n.templateVersionId===versionId).sort((a,b)=>a.order-b.order)){
    const siblings=tree.get(node.parentId)??[];
    siblings.push(node);
    tree.set(node.parentId,siblings);
  }
  const seen=new Set<string>();
  return (tree.get(null)??[]).map(root=>{
    const step={...blankStep(),title:root.title};
    function visit(n:TemplateNodeRecord,depth:number) {
      if(seen.has(n.id))return;
      seen.add(n.id);
      const c=n.config;
      const base={nodeId:n.id,depth,ids:[]};
      if(depth || n.kind!=="section" || c.description) {
        step.fields.push({...base,label:n.title,type:n.kind,description:c.description,
          required:c.required,placeholder:c.placeholder,group:c.libraryGroupId,
          multiple:c.multiple,allowCustom:c.allowCustom,value:String(n.values.value??"")});
      }
      for(const f of n.fields)step.fields.push({...base,depth:depth+1,label:f.label,
        type:f.type,required:f.required,placeholder:f.placeholder,value:String(n.values[f.id]??"")});
      for(const sub of tree.get(n.id)??[])visit(sub,depth+1);
    }
    visit(root,0);
    return step;
  });
}

export function toggleOption(field:WorkflowField,id:string):WorkflowField{
  const ids=field.ids.includes(id)?field.ids.filter(i=>i!==id):field.multiple?[...field.ids,id]:[id];
  return {...field,ids};
}

function validDate(date:string){
  const ms=Date.parse(date+"T00:00:00Z");
  return /^\d{4}-\d\d-\d\d$/.test(date) && date>="2000-01-01" && date<="2100-12-31" &&
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===date;
}

export function workflowDraft(title:string,date:string,templateId:string,versionId:string,
  steps:WorkflowStep[],options:WorkflowOptions,layout?:string):WorkflowDraft {
  if(!title.trim())throw Error("请填写计划名称。");
  if(!validDate(date))throw Error("请填写有效的计划日期。");
  if(!steps.length)throw Error("请至少保留一个步骤。");
  const validItems=new Set(options.map(o=>o.item.id));
  return {title:title.trim(),date,templateId,versionId,...(layout?{layout}:{}),steps:steps.map((step,index)=>{
    const prefix="第 "+(index+1)+" 步";
    if(!step.title.trim())throw Error(prefix+"需要填写名称。");
    if(step.date && !validDate(step.date))throw Error(prefix+"的日期无效。");
    const notes:string[]=[];
    const selected=new Set(step.itemIds);
    if(step.itemIds?.some(id=>!validItems.has(id)))throw Error(prefix+"的共享素材已失效，请移除后重选。");
    for(const f of step.fields){
      const value=f.value.trim();
      const label=prefix+"「"+f.label+"」";
      if(f.type==="choice"){
        const allowed=forGroup(options,f.group);
        if(f.ids.some(id=>!allowed.some(o=>o.item.id===id)))
          throw Error(label+"的选项已失效，请移除后重选。");
        if(!f.multiple && f.ids.length>1)throw Error(label+"只能选择一项。");
        f.ids.forEach(id=>selected.add(id));
      }
      if(f.required && f.type!=="section" && !value && !f.ids.length)
        throw Error("请填写"+label+"。");
      if(value && f.type==="number" && !Number.isFinite(Number(value)))throw Error(label+"需要填写数字。");
      if(value && f.type==="rating" && !/^[1-5]$/.test(value))throw Error(label+"请选择 1 至 5 星。");
      if(value && f.type==="link" && !/^https?:\/\/\S+$/i.test(value))throw Error(label+"请填写完整网址。");
      if(value && f.type!=="section"){
        const text=f.type==="boolean"?(value==="true"?"是":"否"):f.type==="rating"?value+" 星":value;
        notes.push(f.label+" · "+text);
      }
    }
    if(step.note.trim())notes.push(step.note.trim());
    return {title:step.title.trim(),date:step.date||date,note:notes.join("\n"),
      ...(step.originIndex===undefined?{}:{originIndex:step.originIndex}),
      glyph:step.glyph.trim()||"📌",itemIds:[...selected]};
  })};
}
