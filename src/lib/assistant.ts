import {parseDocument} from "yaml";
import {skin,skins,layout,readBoard,blueprint,type Board,type Card} from "./studio";

export function extract(raw:string){
 if(raw.length>2000000)throw Error("内容过长，请分批导入");
 const blocks=Array.from(raw.matchAll(/```(?:json|ya?ml)?[ \t]*\r?\n([\s\S]*?)```/gi));
 if(blocks.length>1)throw Error("检测到多个代码块，请只保留一个");
 let text=(blocks[0]?.[1]??raw).trim().replace(/^\uFEFF/,"");
 const start=text.indexOf("{"),end=text.lastIndexOf("}");
 if(!blocks.length&&start>=0&&end>start&&!/^[\w-]+\s*:/m.test(text.slice(0,start)))text=text.slice(start,end+1);
 const doc=parseDocument(text,{uniqueKeys:true});
 if(doc.errors.length||doc.warnings.length)throw Error((doc.errors[0]??doc.warnings[0]).message);
 const data=doc.toJS({maxAliasCount:0});
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("未找到有效的蓝图对象，请粘贴 JSON 或 YAML");
 if(data.schemaVersion!==undefined&&data.schemaVersion!==1||data.schema!==undefined&&data.schema!=="life-workshop")throw Error("仅支持 life-workshop 版本 1");
 return data;
}
export function outline(board:Board,notes:boolean){
 return JSON.stringify({name:board.name,mode:board.mode,theme:board.style.name,cards:board.cards.map(({id,title,parent,icon,note,date})=>({id,title,parent,icon,...(notes?{note,date}:{})}))});
}
export function draft(raw:string,mode:string,theme:number,auto:boolean,icons:Map<string,string>,original?:Board){
 const data=extract(raw);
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
 if(!v||typeof v!=="object")throw Error("第 "+(i+1)+" 张卡片格式错误");
 const id=String(v.id??"auto-"+(i+1));
 if(!id||edits.has(id)||removed.has(id)||(!v.id&&old.has(id)))throw Error("编号冲突 "+id);
 if(v.id==null)repairs.push("已补齐编号 "+id);
 const base=old.get(id);
 if(typeof v.id==="object"||typeof v.parent==="object"&&v.parent!==null)throw Error("节点编号应为文字或数字");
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
