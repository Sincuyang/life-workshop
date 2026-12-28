import type {Card} from "./studio";
import type {CanvasCapabilities} from "./canvasProfiles";

export type Scope =
  | {kind:"subtree"; root:string}
  | {kind:"section"; start:string; end:string}
  | {kind:"region"|"center"; anchor:string; radius:number};
export type Detail = "auto" | "full" | "title" | "symbol";
export type Camera = {x:number;y:number;z:number};
export type Snapshot = {camera:Camera;width:number;height:number};
export type Step = Snapshot & {scope:Scope;folds:string[];selected?:string};
export type Lens = {folds:string[];path:Step[];detail:Detail};
export const initialLens = ():Lens => ({folds:[],path:[],detail:"full"});

export function restoreCamera(saved:Snapshot,width:number,height:number):Camera {
  return {...saved.camera,x:saved.camera.x+(width-saved.width)/2,y:saved.camera.y+(height-saved.height)/2};
}
export function detailAt(level:Detail,scale:number){
  return level!=="auto"?level:scale<.35?"symbol":scale<.7?"title":"full";
}

// Ignore missing/cyclic links in the view only. Some legacy projects have several roots.
export function family(nodes:Card[]){
  const children=new Map<string,string[]>(), parent=new Map<string,string>();
  for(const n of nodes)children.set(n.id,[]);
  for(const n of nodes){
    if(!n.parent||!children.has(n.parent))continue;
    let ancestor:string|undefined=n.parent;
    while(ancestor && ancestor!==n.id)ancestor=parent.get(ancestor);
    if(ancestor===n.id)continue;
    parent.set(n.id,n.parent);
    children.get(n.parent)!.push(n.id);
  }
  function below(root:string){
    const ids=new Set<string>(),todo=[...(children.get(root)??[])];
    for(let i=0;i<todo.length;i++){
      const id=todo[i];
      ids.add(id);todo.push(...children.get(id)!);
    }
    return ids;
  }
  return {parent,children,below,roots:nodes.filter(c=>!parent.has(c.id)).map(c=>c.id)};
}
export function foldBranch(tree:ReturnType<typeof family>, folded:string[], id:string, action:"close"|"level"|"open"){
  const next=new Set(folded);
  if(action==="close"){
    if(tree.children.get(id)?.length)next.add(id);
  }else{
    next.delete(id);
    if(action==="open")for(const child of tree.below(id))next.delete(child);
    else for(const child of tree.children.get(id)??[])if(tree.children.get(child)?.length)next.add(child);
  }
  return [...next];
}
// A group crossing a visibility boundary must be edited as a whole.
export function partialGroup(cards:Card[], ids:string[], visible:ReadonlySet<string>){
  if(!ids.length || visible.size===cards.length)return false;
  const selected=new Set(ids), groups=new Set<string>();
  for(const card of cards)if(card.group&&selected.has(card.id))groups.add(card.group);
  return groups.size>0&&cards.some(card=>card.group&&groups.has(card.group)&&!visible.has(card.id));
}
export function sequence(nodes:Card[], dated:boolean){
  if(!dated)return nodes;
  const dateKey=(c:Card)=>/^\d{4}-\d{2}-\d{2}$/.test(c.date)&&Number.isFinite(Date.parse(c.date))&&new Date(c.date).toISOString().slice(0,10)===c.date?c.date:"~";
  return [...nodes].sort((a,b)=>dateKey(a)<dateKey(b)?-1:dateKey(a)>dateKey(b)?1:0);
}

export function projectView(cards:Card[], nodes:Card[], caps:CanvasCapabilities, lens:Lens){
  const order=sequence(nodes,caps.dated===true);
  const tree=family(caps.collapse?nodes:[]);
  const scope=lens.path[lens.path.length-1]?.scope;
  let visible=new Set(cards.map(c=>c.id));
  let valid=true;
  if(scope){
    if(scope.kind!==caps.focus) valid=false;
    else if(scope.kind==="subtree"){
      if(!tree.children.has(scope.root))valid=false;
      else visible=new Set([scope.root,...tree.below(scope.root)]);
    }else if(scope.kind==="section"){
      const a=order.findIndex(c=>c.id===scope.start), b=order.findIndex(c=>c.id===scope.end);
      if(a<0||b<0)valid=false;
      else visible=new Set(order.slice(Math.min(a,b),Math.max(a,b)+1).map(c=>c.id));
    }else{
      const center=cards.find(c=>c.id===scope.anchor);
      if(!center || !(scope.radius>0))valid=false;
      else visible=new Set(cards.filter(c=>Math.hypot(c.x-center.x,c.y-center.y)<=scope.radius).map(c=>c.id));
    }
  }
  const counts=new Map<string,number>();
  if(caps.collapse){
    for(const root of lens.folds){
      if(!visible.has(root))continue;
      const branch=tree.below(root);
      if(branch.size)counts.set(root,branch.size);
      for(const id of branch)visible.delete(id);
    }
  }
  const roots=scope?.kind==="subtree"&&valid?[scope.root]:tree.roots;
  const foldRoots=roots.filter(root=>visible.has(root)&&tree.children.get(root)?.length);
  return {visible,tree,order,counts,valid,foldRoots};
}

export function readLens(raw:string|null): {lens:Lens;frame?:Snapshot}{
  const fallback={lens:initialLens()};
  if(!raw)return fallback;
  try{
    const data=JSON.parse(raw);
    const ids=(xs:unknown)=>Array.isArray(xs)&&xs.every(x=>typeof x==="string");
    const frame=(s:Snapshot)=>s&&s.camera&&[s.camera.x,s.camera.y,s.camera.z,s.width,s.height].every(Number.isFinite)
      &&s.camera.z>=.005&&s.camera.z<=6&&s.width>0&&s.height>0;
    if(!frame(data.frame)||!ids(data.lens.folds)||!["auto","full","symbol","title"].includes(data.lens.detail)||
      !Array.isArray(data.lens.path)||!data.lens.path.every((s:Step)=>frame(s)&&ids(s.folds)&&s.scope&&typeof s.scope.kind==="string"))return fallback;
    return data;
  }catch{return fallback}
}
