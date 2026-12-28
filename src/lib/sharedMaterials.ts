import type { ContentLibraryItemRecord } from "../types";
import { grow, makeTree, trees, defaultsFor } from "./lifeTree";
import { layout, skin, modes, isNode, type Board, type Card } from "./studio";
import type { WorkflowDraft, WorkflowRecipe } from "./workflowDraft";
import type { Member } from "../features/arrangement/arrangement";

// Only IDs travel with a work. Resolve the current labels for display, never into an editable note.
export function materialIndex(items:ContentLibraryItemRecord[]) {
  return new Map(items.filter(i=>i.kind==="option").map(i=>[i.id,i]));
}

export function materialLabels(ids:string[]|undefined,index:ReturnType<typeof materialIndex>) {
  return ids?.map(id=>{
    const item=index.get(id);
    return !item?"素材已失效":item.name+(item.archived?"（已停用）":"");
  }).join(" · ")??"";
}

export function workflowMembers(draft:WorkflowDraft,makeId:()=>string):Member[] {
  return draft.steps.map(step=>({
    id:makeId(),positions:{},
    note:{title:step.title,date:step.date,description:step.note,glyph:step.glyph,materialIds:[...step.itemIds]}
  }));
}

export function workflowCanvas(draft:WorkflowDraft,makeId:()=>string) {
  const cards:Card[]=draft.steps.map((step,i)=>{
    const row=Math.floor(i/3);
    return {id:makeId(),title:step.title,date:step.date,note:step.note,icon:step.glyph,
      size:1,x:260*(row%2?2-i%3:i%3),y:row*255,materialIds:[...step.itemIds]};
  });
  const wires=cards.slice(1).map((card,i)=>({from:cards[i].id,to:card.id}));
  return {name:draft.title,mode:"自由画布",cards,wires};
}

export type Recipe = {id:string;board:Board};
export function builtInRecipes():Recipe[]{
  let count=0;
  const fresh=(title:string,icon:string):Card=>({title,icon,x:0,y:0,size:1,date:"",note:"",id:"step-"+(++count)});
  const tree=(name:string):Recipe=>({id:"recipe:"+name,board:{
    name,mode:"人生树",treeMode:"自动生长",treeTemplate:name,space:name==="目标成长树"?name:"人生树",
    style:skin(3),...makeTree(name,fresh)
  }});
  const route=(name:string,stages:string[],style:number):Recipe=>({
    id:"recipe:"+name,board:{name,mode:name,style:skin(style),
      cards:layout(stages.map((s,i)=>fresh(s,["✦","✎","♡"][i])),name)}
  });
  return [
    route("成长路线",["起步","实践","目标"],7),tree("目标成长树"),tree("摄影树"),
    route("旅程轴",["出发","途中","抵达"],2),tree("技能树"),tree("项目树"),
    route("故事册",["第一章","第二章","第三章"],1),
    ...trees.filter(t=>!["目标成长树","摄影树","技能树","项目树"].includes(t[1])).map(t=>tree(t[1]))
  ];
}

const recipeLayout=(b:Board)=>b.mode==="人生树"&&b.treeTemplate||b.mode;
const nodeList=(b:Board)=>b.cards.some(isNode)?b.cards.filter(isNode):b.cards;
export function asWorkflow({id,board}:Recipe):WorkflowRecipe {
  return {id,name:board.name,layout:recipeLayout(board),
    steps:nodeList(board).map(c=>({title:c.title||"素材",glyph:c.icon,note:c.note,
      date:/^\d{4}-\d\d-\d\d$/.test(c.date)?c.date:"",itemIds:c.materialIds}))};
}

// Remap internal IDs on every use. Freehand strokes and decorations are not form fields.
export function makeWork(draft:WorkflowDraft,makeId:()=>string,original?:Board):Board {
  const target=draft.layout||"自由画布";
  const base=workflowCanvas(draft,makeId);
  const tree=trees.find(t=>t[1]===target);
  const mode=tree?"人生树":modes.includes(target)?target:"自由画布";
  const same=original&&recipeLayout(original)===target;
  const old=original?nodeList(original):[];
  const ids=new Map<string,string>();
  const origins=draft.steps.map((s,i)=>{
    const before=s.originIndex===undefined?undefined:old[s.originIndex];
    if(before)ids.set(before.id,base.cards[i].id);
    return before;
  });
  const nodes=new Set(old);
  const decorations=original?.cards.filter(c=>!nodes.has(c))??[];
  decorations.forEach(c=>ids.set(c.id,makeId()));
  const remap=(c:Card)=>({...c,id:ids.get(c.id)!,parent:c.parent?ids.get(c.parent):undefined});
  const preserve=same&&old.length===base.cards.length&&origins.every((c,i)=>c===old[i]);
  const cards=base.cards.map((step,i):Card=>{
    const before=origins[i];
    if(!before)return step;
    const c={...remap(before),...step};
    if(preserve)return {...c,x:before.x,y:before.y,size:before.size};
    return {...c,size:before.size,branch:same?c.branch:undefined,parent:same?c.parent:undefined};
  });
  const extras=decorations.map(remap);
  if(cards.length+extras.length>500)throw Error("工作流最多生成 500 张卡片，请精简步骤。");
  const wires=original?.wires?.flatMap(w=>{
    const from=ids.get(w.from),to=ids.get(w.to);
    return from&&to?[{from,to}]:[];
  });
  if(preserve)return {...original,name:draft.title,cards:[...cards,...extras],wires};
  if(mode==="人生树"){
    const name=tree?.[1]??"人生成长树";
    let nodes=cards;
    if(!same){
      const root:Card={id:makeId(),title:draft.title,date:draft.date,icon:"🌱",x:0,y:0,size:1,note:"",branch:{part:"种子"}};
      const trunk:Card={...root,id:makeId(),parent:root.id,title:name,icon:"🪵",branch:{part:"树干"}};
      nodes=[root,trunk,...cards.map(c=>({...c,parent:trunk.id,branch:{part:"主枝"},fields:c.fields??defaultsFor(name)}))];
    }else{
      const trunk=nodes.find(c=>c.branch?.part==="树干");
      for(const c of nodes)if(!c.branch){
        c.branch={part:"主枝"};c.parent=trunk?.id;c.fields??=defaultsFor(name);
      }
    }
    if(nodes.length+extras.length>500)throw Error("树形工作流需要为根和树干留出空间，请减少步骤。");
    return {name:draft.title,mode,treeMode:"自动生长",treeTemplate:name,space:name==="目标成长树"?name:"人生树",
      style:original?.style??skin(3),cards:[...grow(nodes),...extras],wires};
  }
  const ordered=mode==="自由画布"?cards:layout(cards,mode);
  return {name:draft.title,mode,style:original?.style??skin(mode==="成长路线"?7:3),cards:[...ordered,...extras],
    wires:mode==="自由画布"?(original?wires:base.wires):undefined};
}

// A reference in either editor must protect the item just like an event selection.
export function usedInWork(value:unknown,id:string) {
  const projects=Array.isArray(value)?value:(value as {projects?:unknown})?.projects;
  if(!Array.isArray(projects))return false;
  return projects.some(p=>
    (Array.isArray(p?.cards)&&p.cards.some((c:Card)=>c?.materialIds?.includes(id))) ||
    (Array.isArray(p?.members)&&p.members.some((m:Member)=>m?.note?.materialIds?.includes(id))));
}

export function localWorkUses(id:string) {
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    const recipe=key?.startsWith("lifeWorkshop.creativeRecipes.v1.");
    if(!key || !(recipe || key.startsWith("lifeWorkshop.arrangement.v1.")))continue;
    const data=localStorage.getItem(key);
    if(!data?.includes(id))continue;
    try { const value=JSON.parse(data); if(usedInWork(recipe?[value.board]:value,id))return true }
    catch { return true } // An unreadable project is not proof that deletion is safe.
  }
  return false;
}
