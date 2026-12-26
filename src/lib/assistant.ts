import {skin,skins,layout,readBoard,blueprint,type Board,type Card,type Point} from "./studio";
import {parseAiReply} from "./aiImport";

export function extract(raw:string){
 const result=parseAiReply(raw,{repair:true});
 if(!result.ok)throw Error(result.error.message);
 const data=result.data;
 if(data.schemaVersion!==undefined&&data.schemaVersion!==1||data.schema!==undefined&&data.schema!=="life-workshop")throw Error("仅支持 life-workshop 版本 1");
 return data;
}
export function outline(board:Board,notes:boolean){
 return JSON.stringify({name:board.name,mode:board.mode,theme:board.style.name,cards:board.cards.map(({id,title,parent,icon,note,date})=>({id,title,parent,icon,...(notes?{note,date}:{})}))});
}
export function selectedContext(board:Board,selectedId:string|undefined,notes:boolean){
 if(!selectedId)return undefined;
 const byId=new Map(board.cards.map(c=>[c.id,c]));
 const selected=byId.get(selectedId);
 if(!selected)return undefined;
 const ancestors:{id:string;title:string}[]=[];
 const seen=new Set([selected.id]);
 let parent=selected.parent?byId.get(selected.parent):undefined;
 while(parent&&!seen.has(parent.id)){
  seen.add(parent.id);ancestors.unshift({id:parent.id,title:parent.title});
  parent=parent.parent?byId.get(parent.parent):undefined;
 }
 return {
  selected:{id:selected.id,title:selected.title,icon:selected.icon,parent:selected.parent,...(notes?{note:selected.note,date:selected.date,fields:selected.fields,progress:selected.branch?.progress}: {})},
  ancestors,
  children:board.cards.filter(c=>c.parent===selected.id).map(c=>({id:c.id,title:c.title})),
  childCount:board.cards.filter(c=>c.parent===selected.id).length,
 };
}
export interface CardGraphNode {id:string;title?:string;parent?:string}
export function validateCardGraph(cards:CardGraphNode[]){
 const byId=new Map<string,CardGraphNode>();
 for(const card of cards){
  if(!card.id)throw Error("卡片 ID 不能为空");
  if(byId.has(card.id))throw Error("卡片 ID 重复："+card.id);
  byId.set(card.id,card);
 }
 for(const card of cards){
  if(card.parent&&!byId.has(card.parent))throw Error("卡片「"+(card.title||card.id)+"」的 parent 指向不存在的编号 "+card.parent);
 }
 const visiting=new Set<string>(),done=new Set<string>();
 function walk(id:string,path:string[]){
  if(done.has(id))return;
  if(visiting.has(id)){
   const start=path.indexOf(id);
   throw Error("卡片 parent 存在循环依赖："+[...path.slice(start),id].join(" → "));
  }
  visiting.add(id);path.push(id);
  const parent=byId.get(id)?.parent;
  if(parent)walk(parent,path);
  path.pop();visiting.delete(id);done.add(id);
 }
 for(const card of cards)walk(card.id,[]);
}
function withinScope(cards:Map<string,Card>,id:string,scopeRootId:string){
 const seen=new Set<string>();
 let current=cards.get(id);
 while(current&&!seen.has(current.id)){
  if(current.id===scopeRootId)return true;
  seen.add(current.id);current=current.parent?cards.get(current.parent):undefined;
 }
 return false;
}
function placeNewNodes(cards:Card[],old:Map<string,Card>,mode:string){
 const byId=new Map(cards.map(c=>[c.id,c]));
 const placed=new Map<string,Point>([...old].map(([id,c])=>[id,{x:c.x,y:c.y}]));
 const pending=cards.filter(c=>!old.has(c.id));
 while(pending.length){
  const index=pending.findIndex(c=>!c.parent||old.has(c.parent)||placed.has(c.parent));
  if(index<0)break;
  const [card]=pending.splice(index,1);
  const anchor=card.parent?placed.get(card.parent):undefined;
  const siblingCount=[...placed.keys()].filter(id=>byId.get(id)?.parent===card.parent).length;
  let x:number,y:number;
  if(anchor&&mode==="人生树"){
   const side=siblingCount%2?1:-1,ring=Math.floor(siblingCount/2)+1;
   x=anchor.x+side*175*ring;y=anchor.y-155*ring;
  }else if(anchor){
   x=anchor.x+235;y=anchor.y+(siblingCount%3-1)*112;
  }else{
   const xs=[...placed.values()].map(p=>p.x);
   x=(xs.length?Math.max(...xs):0)+235;y=(placed.size%3-1)*112;
  }
  for(let attempt=0;attempt<80&&[...placed.values()].some(p=>Math.abs(p.x-x)<150&&Math.abs(p.y-y)<100);attempt++){
   if(anchor&&mode==="人生树"){
    const side=attempt%2?1:-1,ring=Math.floor(attempt/2)+2;
    x=anchor.x+side*175*ring;y=anchor.y-155*ring;
   }else{x+=48;y+=48}
  }
  placed.set(card.id,{x,y});
 }
 return cards.map(c=>{const p=placed.get(c.id);return !old.has(c.id)&&p?{...c,x:p.x,y:p.y}:c});
}
export function draftFromData(data:any,mode:string,theme:number,auto:boolean,icons:Map<string,string>,original?:Board,scopeRootId?:string,scopeStrategy:"subtree"|"selection"="subtree"){
 if(data.type&&data.type!=="canvas")throw Error("请使用画布蓝图，素材包请在工坊市场导入");
 const rows=data.cards??data.nodes;
 if(data.name!==undefined&&(typeof data.name!=="string"||!data.name.trim()))throw Error("请提供有效作品名");
 if(!Array.isArray(rows)||rows.length>500||(!rows.length&&!original))throw Error("需要 cards 列表，最多 500 张卡片");
 const old=new Map(original?.cards.map(c=>[c.id,c]));
 const edits=new Map<string,Card>();
 const removed=new Set<string>();
 if(data.remove!==undefined&&!Array.isArray(data.remove))throw Error("remove 应为编号列表");
 for(const id of data.remove??[]){
 if(!old.has(id))throw Error("找不到要删除的节点 "+id);
 removed.add(id);
 }
 const repairs:string[]=[];
 for(const [i,v] of rows.entries()){
 if(!v||typeof v!=="object"||Array.isArray(v))throw Error("第 "+(i+1)+" 张卡片格式错误，应为包含 id、title、parent 等字段的对象");
 const id=String(v.id??"auto-"+(i+1));
 if(!id||edits.has(id)||removed.has(id))throw Error("卡片 ID 重复："+id);
 if(!v.id&&old.has(id))throw Error("自动编号冲突 "+id);
 if(v.id==null)repairs.push("已补齐编号 "+id);
 const base=old.get(id);
 if(v.id!=null&&!["string","number"].includes(typeof v.id)||v.parent!=null&&v.parent!==""&&!["string","number"].includes(typeof v.parent))throw Error("节点编号应为文字或数字");
 const title=v.title??v.name??base?.title;
 if(typeof title!=="string"||!title.trim())throw Error("节点 "+id+" 缺少标题");
 const date=v.date??base?.date??"";
 if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error(title+" 的日期应为有效的 YYYY-MM-DD");
 const parent=v.parent===undefined?base?.parent:v.parent==null||v.parent===""?undefined:String(v.parent);
 if(v.note!==undefined&&typeof v.note!=="string")throw Error(title+" 的 note 应为文字");
 const match=auto?(icons.get(title)||Array.from(icons).find(([k])=>k.length>=2&&title.includes(k))?.[1]):undefined;
 edits.set(id,{...base,id,title,date,parent,icon:v.icon||base?.icon||match||"✦",note:v.note??base?.note??"",size:base?.size??1,x:base?.x??0,y:base?.y??0,fields:base?.fields,photo:base?.photo});
 }
 const cards=[...Array.from(old.values()).filter(c=>!removed.has(c.id)).map(c=>edits.get(c.id)??c),...Array.from(edits.values()).filter(c=>!old.has(c.id))];
 if(!cards.length||cards.length>500)throw Error("请保留 1 至 500 张卡片");
 validateCardGraph(cards);
 if(mode==="人生树"&&cards.filter(c=>!c.parent).length!==1)throw Error("人生树需要一个根节点，其他节点请指定 parent");
 const style=original?.style.name===skins[theme][0]?original.style:skin(theme);
 const wires=original?.wires?.filter(w=>!removed.has(w.from)&&!removed.has(w.to));
 const board=readBoard(JSON.stringify(blueprint({...original,wires,name:data.name??original?.name??"新作品",mode,style,cards})));
 const changes:string[]=[];
 const changedExisting=new Set<string>();
 for(const c of board.cards){
 const o=old.get(c.id);
 if(!o){changes.push("＋ "+c.title);continue}
  c.source=o.source;c.destination=o.destination;c.fileIds=o.fileIds;
  let changed=false;
 for(const k of ["title","icon","date","note","parent"] as const){
  if(c[k]!==o[k]){changed=true;changes.push(o.title+" · "+({title:"标题",icon:"图形",date:"日期",note:"正文",parent:"上级"})[k]+"　"+(o[k]||"空")+" → "+(c[k]||"空"))}
  }
  if(changed)changedExisting.add(c.id);
 }
 for(const id of removed)changes.push("删除 · "+old.get(id)!.title);
 if(scopeRootId){
  const finalById=new Map(board.cards.map(c=>[c.id,c]));
  if(!finalById.has(scopeRootId))throw Error("局部创作不能删除当前选中节点；请先确认整棵子树处理方式");
  if(scopeStrategy==="subtree"){
   for(const id of changedExisting)if(!withinScope(finalById,id,scopeRootId))throw Error("局部创作只能修改选中节点或其子树；本次涉及越界节点 "+id);
   for(const c of board.cards)if(!old.has(c.id)&&!withinScope(finalById,c.id,scopeRootId))throw Error("新增节点必须归属于选中节点的子树："+c.id);
   for(const id of removed)if(!withinScope(new Map(original?.cards.map(c=>[c.id,c])),id,scopeRootId))throw Error("只能删除选中节点或其子树中的节点："+id);
  }else{
   for(const id of changedExisting)if(id!==scopeRootId)throw Error("当前画布结构下，局部创作只能修改选中节点；本次涉及越界节点 "+id);
   for(const id of removed)if(id!==scopeRootId)throw Error("当前画布结构下，局部创作只能处理选中节点；不能删除其他节点 "+id);
   // Flat/ordered/free structures do not use parent as structural ownership, so new nodes need no parent.
  }
 }
 if(original){
 if(board.name!==original.name)changes.push(original.name+" → "+board.name);
 if(style.name!==original.style.name)changes.push(original.style.name+" → "+style.name);
 }
 const reflow=!original||original.mode!==mode||board.cards.some(c=>!old.has(c.id)||old.get(c.id)?.parent!==c.parent||mode==="时间轴"&&old.get(c.id)?.date!==c.date);
 if(reflow){
  if(original&&original.mode===mode){
   const newIds=new Set(board.cards.filter(c=>!old.has(c.id)).map(c=>c.id));
   if(newIds.size){
    board.cards=placeNewNodes(board.cards,old,mode);
    if(mode==="人生树"&&original.treeMode==="自由塑形")board.cards=board.cards.map(c=>newIds.has(c.id)?{...c,branch:{...c.branch,manual:{x:c.x,y:c.y}}}:c);
    changes.push("仅放置新增节点，原有节点位置保持");
   }else changes.push("保留原有节点位置，未自动重新排列");
  }else{board.cards=layout(board.cards,mode);if(original)changes.push("按"+mode+"重新排列卡片")}
 }
 const addedCards=board.cards.filter(c=>!old.has(c.id));
 const removedCards=[...removed].map(id=>old.get(id)!).filter(Boolean);
 return {board,changes,repairs,stats:{added:addedCards.length,modified:changedExisting.size,removed:removedCards.length,removedCards:removedCards.map(c=>({id:c.id,title:c.title}))}};
}
export function draft(raw:string,mode:string,theme:number,auto:boolean,icons:Map<string,string>,original?:Board){
 return draftFromData(extract(raw),mode,theme,auto,icons,original);
}
