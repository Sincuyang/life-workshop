import {parseDocument} from "yaml";
export const modes=["时间轴","人生树","旅程轴","自由画布","星系图","故事册","成长路线"];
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
export type Card={fields?:{name:string;value:string}[];id:string;title:string;icon:string;note:string;date:string;photo?:string;x:number;y:number;parent?:string;size:number};
export type Board={name:string;mode:string;cards:Card[];style:Style};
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
 const [x,y]=mode==="星系图"?[r*Math.cos(angle),r*Math.sin(angle)]:mode==="成长路线"?[i*207,-i*105]:mode==="时间轴"?[i*220,i%2?110:-110]:mode==="旅程轴"?[(row%2?2-col:col)*240,row*230+col%2*52]:mode==="故事册"?[i*275,0]:[col*210,row*185];
 return {...c,x,y,...out.get(c.id)};
 });
}
export function blueprint(board:Board){return {schema:"life-workshop",schemaVersion:1,type:"canvas",...board}}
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
 const {id,title,icon,note,date,photo,x,y,parent,size}=c;return {id,fields:c.fields?.map(({name,value})=>({name,value})),title,icon,note,date,photo,x,y,parent,size};
 });
 for(const c of cards){let id=c.parent,n=0;while(id){if(!ids.has(id)||++n>cards.length)throw Error("分支存在循环或缺少父节点");id=ids.get(id)}}
 return {name:p.name,mode:p.mode,cards,style:{...skin(0),...Object.fromEntries(Object.keys(skin(0)).map(k=>[k,s[k]]))}};
}
