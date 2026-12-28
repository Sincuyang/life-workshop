import {parseDocument} from "yaml";
export const modes=["时间轴","人生树","旅程轴","自由画布","星系图","故事册","成长路线","自定义轴"];
export const skins=[
 ["流光渐变","#6155db","#12bab7","#f2f3fb"],
 ["复古胶片","#393631","#b18453","#f5ebd8"],
 ["地铁线路","#dc4242","#0078ae","#eef2f4"],
 ["藤蔓生长","#237759","#9ab844","#edf5e8"],
 ["星空轨迹","#999aff","#f7c588","#111733"],
 ["铁路轨道","#474e59","#ad7255","#e4e8e9"],
 ["手绘墨迹","#23282c","#78867a","#f4f2eb"],
 ["河流曲线","#146bba","#39cfc0","#e3f6fa"],
 ["复古卷轴","#894027","#d5a349","#f5e2bb"]
];
export function skin(i:number){
 const [name,a,b,bg]=skins[i];
 return {name,a,b,bg,width:[5,13,7,4,3,7,5,14,10][i],glow:i===4?9:0,shape:([3,7,6].includes(i)?"曲线":i===2?"折线":"直线"),texture:["实线","胶片","车站","叶片","星点","枕木","墨迹","水纹","双线"][i],dot:6};
}
export type Style=ReturnType<typeof skin>;
export type Point={x:number;y:number};
export type Source={type:"event"|"person"|"asset"|"board";id:string};
export type Branch={
 part?:string;meaning?:string;bend?:number;width?:number;angle?:number;at?:number;
 manual?:Point;rating?:number;planned?:boolean;progress?:number;
};
export type Crop={left:number;right:number;top:number;bottom:number};
export type Card=Point & {
 fields?:{name:string;value:string}[];id:string;title:string;icon:string;note:string;date:string;photo?:string;parent?:string;size:number;
 kind?:"text"|"sticker"|"ink"|"arrow"|"photo";video?:string;crop?:Crop;
 rotation?:number;opacity?:number;locked?:boolean;layer?:number;group?:string;
 points?:Point[];color?:string;
 materialIds?:string[];source?:Source;destination?:string;branch?:Branch;fileIds?:string[];
};
export type Wire={from:string;to:string};
export function wireAnchor(card:Card,target:Point,box?:{width:number;height:number}):Point{
 if(!box)return card;
 const dx=target.x-card.x,dy=target.y-card.y;
 const angle=(card.rotation??0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
 const horizontal=Math.abs(dx*cos+dy*sin),vertical=Math.abs(dy*cos-dx*sin);
 const t=Math.min(.49,(box.width*card.size/2+6)/(horizontal||1e-9),(box.height*card.size/2+6)/(vertical||1e-9));
 return {x:card.x+dx*t,y:card.y+dy*t};
}
export type Board={name:string;mode:string;cards:Card[];style:Style;
 space?:string;treeMode?:"自动生长"|"自由塑形";treeTemplate?:string;
 topic?:string;start?:string;end?:string;axisLabel?:string;ticks?:boolean;background?:string;wires?:Wire[]};
export const isAxis=(mode:string)=>mode==="时间轴"||mode==="自定义轴";
export const isNode=(c:Card)=>!["ink","arrow","text","sticker"].includes(c.kind??"");
export const PIN_DATE_MIN="2000-01-01",PIN_DATE_MAX="2100-12-31";
export function pinDateValue(value:string){
 return value<PIN_DATE_MIN?PIN_DATE_MIN:value>PIN_DATE_MAX?PIN_DATE_MAX:value;
}
export function axisLayout(cards:Card[],mode:string){
 const nodes=layout(cards.filter(isNode),mode);
 return [...nodes.map((c,i)=>({...c,y:(i%2?1:-1)*Math.max(130,c.size*146)})),...cards.filter(c=>!isNode(c))];
}
export function afterRemoval(board:Board,ids:Set<string>){
 const old=new Map(board.cards.map(c=>[c.id,c]));
 const cards=board.cards.filter(c=>!ids.has(c.id)).map(c=>{
  let parent=c.parent;
  while(parent&&ids.has(parent))parent=old.get(parent)?.parent;
  return parent===c.parent?c:{...c,parent};
 });
 return {cards,wires:board.wires?.filter(w=>!ids.has(w.from)&&!ids.has(w.to))};
}
export function duplicateSelection(cards:Card[],wires:Wire[],makeId:()=>string,delta:Point){
 const ids=new Map(cards.map(c=>[c.id,makeId()]));
 const groups=new Map([...new Set(cards.map(c=>c.group).filter(Boolean))].map(g=>[g,makeId()]));
 return {
  cards:cards.map(c=>{
   const branch=c.branch?.manual?{...c.branch,manual:{x:c.branch.manual.x+delta.x,y:c.branch.manual.y+delta.y}}:c.branch;
   return {...c,id:ids.get(c.id)!,x:c.x+delta.x,y:c.y+delta.y,
    parent:c.parent?ids.get(c.parent):undefined,group:groups.get(c.group),...(c.branch?{branch}:{})};
  }),
  wires:wires.filter(w=>ids.has(w.from)&&ids.has(w.to)).map(w=>({from:ids.get(w.from)!,to:ids.get(w.to)!}))
 };
}
export function layout(cards:Card[],mode:string){
 const list=mode==="时间轴"?[...cards].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")):cards;
 const out=new Map<string,{x:number;y:number}>();
 let next=0;
 function branch(p:Card,d:number):number{
 const kids=list.filter(c=>c.parent===p.id);
 const xs=kids.map(k=>branch(k,d+1));
 const x=xs.length?(xs[0]+xs[xs.length-1])/2:next++*210;
 out.set(p.id,{x,y:d*196});return x;
 }
 if(mode==="人生树")list.filter(c=>!c.parent).forEach(c=>branch(c,0));
 return list.map((c,i)=>{
 const row=Math.floor(i/3),col=i%3,k=Math.max(1,Math.min(8,list.length-1)),angle=2*Math.PI*(i-1)/k,r=i?300*(1+Math.floor((i-1)/8)):0;
 const [x,y]=mode==="星系图"?[r*Math.cos(angle),r*Math.sin(angle)]:mode==="成长路线"?[i*207,-i*105]:isAxis(mode)?[i*220,i%2?110:-110]:mode==="旅程轴"?[(row%2?2-col:col)*240,row*230+col%2*52]:mode==="故事册"?[i*275,0]:[col*210,row*185];
 return {...c,x,y,...out.get(c.id)};
 });
}
export function blueprint(board:Board){
 const {id,cards,...data}=board as Board & {id?:string};
 // References belong to the local collection. Never resolve foreign IDs on import.
 return {schema:"life-workshop",schemaVersion:1,type:"canvas",...data,
  cards:cards.map(({source,destination,fileIds,materialIds,...card})=>card)};
}
const inRange=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
const imageData=(v:string)=>typeof v==="string"&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(v);
function extras(c:Card){
 const {kind,video,rotation,opacity,locked,layer,group,points,color,crop}=c;
 if(kind!==undefined&&!["text","sticker","ink","arrow","photo"].includes(kind)
  ||rotation!==undefined&&!inRange(rotation,-180,180)||opacity!==undefined&&!inRange(opacity,0,1)
  ||locked!==undefined&&typeof locked!=="boolean"||layer!==undefined&&!inRange(layer,-1e6,1e6)
  ||group!==undefined&&typeof group!=="string"||color!==undefined&&(typeof color!=="string"||!/^#[a-f0-9]{6}$/i.test(color))
  ||video!==undefined&&(typeof video!=="string"||!/^data:video\/(mp4|webm|ogg);base64,[a-zA-Z0-9+/]+=*$/.test(video)))throw Error("元素属性或视频格式有误");
 if(crop!==undefined&&(!crop||![crop.left,crop.top,crop.right,crop.bottom].every(n=>inRange(n,0,95))||crop.left+crop.right>95||crop.top+crop.bottom>95))throw Error("裁剪范围有误");
 if(points!==undefined||kind==="ink"||kind==="arrow"){
  if(!Array.isArray(points)||points.length<2||points.length>4096||points.some(p=>!inRange(p?.x,-1e6,1e6)||!inRange(p?.y,-1e6,1e6)))throw Error("手绘路径有误");
 }
 return {kind,video,rotation,opacity,locked,layer,group,color,branch:readBranch(c.branch),points:points?.map(({x,y})=>({x,y})),
  crop:crop&&{left:crop.left,top:crop.top,right:crop.right,bottom:crop.bottom}};
}
function readBranch(branch?:Branch){
 if(branch===undefined)return;
 if(!branch||typeof branch!=="object"||Array.isArray(branch))throw Error("树枝设置无效");
 const {part,meaning,bend,width,angle,at,manual,rating,planned,progress}=branch;
 if([part,meaning].some(t=>t!==undefined&&typeof t!=="string")||
  bend!==undefined&&!inRange(bend,-200,200)||width!==undefined&&!inRange(width,1,64)||
  angle!==undefined&&!inRange(angle,-180,180)||at!==undefined&&!inRange(at,0,1)||
  manual!==undefined&&(!inRange(manual?.x,-1e6,1e6)||!inRange(manual?.y,-1e6,1e6))||
  rating!==undefined&&!inRange(rating,0,5)||progress!==undefined&&!inRange(progress,0,100)||
  planned!==undefined&&typeof planned!=="boolean")throw Error("树枝设置无效");
 return {part,meaning,bend,width,angle,at,manual:manual&&{x:manual.x,y:manual.y},rating,planned,progress};
}
export function readBoard(text:string):Board{
 if(new TextEncoder().encode(text).length>24000000)throw Error("画布超过 24 MB");
 const doc=parseDocument(text,{uniqueKeys:true});
 if(doc.errors.length||doc.warnings.length)throw Error("蓝图格式有误");
 const p=doc.toJS({maxAliasCount:0});
 if(p?.schema!=="life-workshop"||p.schemaVersion!==1||p.type!=="canvas"||!modes.includes(p.mode)||!Array.isArray(p.cards)||p.cards.length>500||!p.name?.trim())throw Error("需要版本 1 的画布蓝图，最多 500 张卡片");
 const s=p.style;
 if(!skins.some(t=>t[0]===s.name)||![s.a,s.b,s.bg].every(v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v))||![s.width,s.glow,s.dot].every(n=>Number.isFinite(n)&&n>=0&&n<=24)||!["直线","折线","曲线"].includes(s.shape)||!skins.some((_,i)=>skin(i).texture===s.texture))throw Error("主题设置错误");
 const ids=new Map<string,string>();
 const cards:Card[]=p.cards.map((c:Card)=>{
 if(!c.id||ids.has(c.id)||![c.id,c.title,c.note,c.date,c.icon,c.parent??""].every(v=>typeof v==="string")||![c.x,c.y,c.size].every(n=>Number.isFinite(n)&&Math.abs(n)<1e6)||c.size<.5||c.size>2||c.photo!=null&&(typeof c.photo!=="string"||!/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(c.photo)))throw Error("卡片编号、坐标或图片无效");
 ids.set(c.id,c.parent||"");
 if(c.fields!==undefined&&(!Array.isArray(c.fields)||c.fields.length>1500||c.fields.some(f=>typeof f?.name!=="string"||typeof f?.value!=="string")))throw Error("字段格式有误");
 const {id,title,icon,note,date,photo,x,y,parent,size}=c;return {id,fields:c.fields?.map(({name,value})=>({name,value})),title,icon,note,date,photo,x,y,parent,size,...extras(c)};
 });
 for(const c of cards){let id=c.parent,n=0;while(id){if(!ids.has(id)||++n>cards.length)throw Error("分支存在循环或缺少父节点");id=ids.get(id)}}
 const {topic,start,end,axisLabel,ticks,background,wires}=p as Board;
 if([topic,axisLabel,start,end].some(v=>v!==undefined&&typeof v!=="string")
  ||[start,end].some(d=>d&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||isNaN(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))
  ||start&&end&&start>end||ticks!==undefined&&typeof ticks!=="boolean"
  ||background!==undefined&&!imageData(background))throw Error("主题信息有误");
 if(wires!==undefined&&(!Array.isArray(wires)||wires.length>2000||wires.some(w=>!ids.has(w?.from)||!ids.has(w?.to)||w.from===w.to)))throw Error("连接节点有误");
 const {space,treeMode,treeTemplate}=p as Board;
 if([space,treeTemplate].some(v=>v!==undefined&&typeof v!=="string")||treeMode!==undefined&&!["自动生长","自由塑形"].includes(treeMode))throw Error("空间类型无效");
 return {name:p.name,mode:p.mode,cards,space,treeMode,treeTemplate,topic,start,end,axisLabel,ticks,background,wires:wires?.map(({from,to})=>({from,to})),style:{...skin(0),...Object.fromEntries(Object.keys(skin(0)).map(k=>[k,s[k]]))}};
}
