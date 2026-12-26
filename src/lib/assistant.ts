import {skin,skins,layout,readBoard,blueprint,type Board,type Card} from "./studio";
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
export function draftFromData(data:any,mode:string,theme:number,auto:boolean,icons:Map<string,string>,original?:Board){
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
 for(const c of board.cards){
 const o=old.get(c.id);
 if(!o){changes.push("＋ "+c.title);continue}
  c.source=o.source;c.destination=o.destination;c.fileIds=o.fileIds;
 for(const k of ["title","icon","date","note","parent"] as const){
 if(c[k]!==o[k])changes.push(o.title+" · "+({title:"标题",icon:"图形",date:"日期",note:"正文",parent:"上级"})[k]+"　"+(o[k]||"空")+" → "+(c[k]||"空"));
 }
 }
 for(const id of removed)changes.push("删除 · "+old.get(id)!.title);
 if(original){
 if(board.name!==original.name)changes.push(original.name+" → "+board.name);
 if(style.name!==original.style.name)changes.push(original.style.name+" → "+style.name);
 }
 const reflow=!original||original.mode!==mode||board.cards.some(c=>!old.has(c.id)||old.get(c.id)?.parent!==c.parent||mode==="时间轴"&&old.get(c.id)?.date!==c.date);
 if(reflow){board.cards=layout(board.cards,mode);if(original)changes.push("按"+mode+"重新排列卡片")}
 return {board,changes,repairs};
}
export function draft(raw:string,mode:string,theme:number,auto:boolean,icons:Map<string,string>,original?:Board){
 return draftFromData(extract(raw),mode,theme,auto,icons,original);
}
