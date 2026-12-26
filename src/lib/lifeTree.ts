import {isNode,type Card,type Point,type Branch} from "./studio";

export const parts=[
 ["种子","🌱","故事的起点"],["树干","🪵","主要发展过程"],["主枝","🌿","主要方向"],["分枝","🌱","细分方向"],
 ["叶子","🍃","普通事件"],["花朵","🌸","特别瞬间"],["果实","🍎","成就与结果"],["落叶","🍂","已结束的经历"],
 ["鸟巢","🪹","一组共同回忆"],["光点","✨","未来愿望"],["照片叶片","📷","具体的回忆"],["水滴","💧","投入和积累"]
];
export const trees=[
 ["🌳","人生成长树","我的起点","学习|工作|感情","一次突破|第一个项目|珍贵相遇"],
 ["🌸","樱花回忆树","一颗种子","相遇|心动|纪念","初见|第一次旅行|纪念日"],
 ["❤️","双生情感树","我","相识|陪伴|共同生活","初次相遇|第一次约会|我们的家"],
 ["👨‍👩‍👧","家族树","我们的家","长辈|同辈|晚辈","老照片|团聚|新成员"],
 ["💡","灵感树","灵感源头","观察|联想|实验","小发现|新想法|原型"],
 ["📚","知识树","知识体系","基础|方法|实践","概念|笔记|应用"],
 ["💻","项目树","项目构想","设计|开发|发布","草图|原型|上线"],
 ["🎯","目标成长树","长期目标","准备|行动|复盘","里程碑一|里程碑二|达成目标"],
 ["💰","财富树","我的计划","收入|储蓄|目标","新来源|本月积累|阶段目标"],
 ["🌠","愿望树","我的愿望","生活|旅行|成长","理想的一天|想去的地方|想学的技能"],
 ["📷","摄影树","我的镜头","人像|街景|风光","人物|城市|山海"],
 ["🎮","技能树","独立开发者","Java|大数据|AI","Spring|Hadoop|RAG"],
 ["✈️","旅行树","我的旅行","广东|吉林|四川","广州|长白山|九寨沟"],
 ["🍜","美食树","我的美食","火锅|面食|日料|炸鸡|西餐|奶茶|甜品",""]
];
export function defaultsFor(template:string){
 const fields=template==="技能树"?["掌握程度","学习时长","实践项目","参考资料","下一步学习目标"]:
  template==="目标成长树"?["目标值","实际进度","下一步"]:template==="美食树"?["店名","菜品","人均消费"]:[];
 return fields.map(name=>({name,value:""}));
}
export function classify(c:Card){
 if(c.branch?.part)return c.branch.part;
 const text=c.icon+c.title;
 if(c.photo||/📷|照片|摄影/.test(text))return "照片叶片";
 if(/🏆|成就|毕业|获奖|达成/.test(text))return "果实";
 if(/🌹|🌸|纪念|第一次/.test(text))return "花朵";
 return "叶子";
}
export function grow(cards:Card[],free=false){
 const children=new Map<string,Card[]>(),positions=new Map<string,Point>();
 for(const c of cards){
  const key=c.parent||"";
  if(!children.has(key))children.set(key,[]);
  children.get(key)!.push(c);
 }
 let cursor=0;
 function visit(c:Card,d:number){
  const kids=children.get(c.id)??[];
  kids.forEach(k=>visit(k,d+1));
  const x=kids.length?(positions.get(kids[0].id)!.x+positions.get(kids[kids.length-1].id)!.x)/2:cursor++*176;
  positions.set(c.id,{x,y:-d*172-(kids.length?0:18*Math.sin(cursor*2))});
 }
 children.get("")?.forEach(root=>visit(root,0));
 return cards.map(c=>{
  const auto=positions.get(c.id);
  if(!auto||c.locked)return c;
  const pos=free&&c.branch?.manual?c.branch.manual:auto;
  return {...c,x:pos.x,y:pos.y};
 });
}
export function parentsFor(cards:Card[],card:Card){
 const banned=new Set([card.id]);
 for(let i=0;i<cards.length;i++){
  const size=banned.size;
  for(const c of cards)if(c.parent&&banned.has(c.parent))banned.add(c.id);
  if(banned.size===size)break;
 }
 return cards.filter(c=>isNode(c)&&!banned.has(c.id));
}
export function movesTreeNode(cards:Card[],moving:string[],tree:boolean){
 return tree&&cards.some(c=>moving.includes(c.id)&&isNode(c));
}
export type Limb={a:Point;b:Point;control:Point;card:Card;depth:number};
export function onLimb({a,b,control}:Limb,t:number){
 const u=1-t;
 return {x:a.x*u*u+2*control.x*t*u+b.x*t*t,y:a.y*u*u+2*control.y*t*u+b.y*t*t};
}
export function limbsFor(cards:Card[]){
 const byId=new Map(cards.map(c=>[c.id,c])),out=new Map<string,Limb>();
 function build(c:Card):Limb{
  const known=out.get(c.id);if(known)return known;
  const parent=c.parent?byId.get(c.parent):undefined;
  const limb=parent?build(parent):undefined;
  const a=limb?onLimb(limb,c.branch?.at??1):{x:c.x,y:c.y+75};
  const bend=c.branch?.bend??(c.x<a.x?-28:28);
  const mid={x:(a.x+c.x)/2,y:(a.y+c.y)/2};
  const rotation=(c.branch?.angle??0)*Math.PI/180;
  const control={x:mid.x+bend+Math.sin(rotation)*70,y:mid.y+Math.abs(c.x-a.x)*.13+(1-Math.cos(rotation))*50};
  const result={a,b:c,control,card:c,depth:limb?limb.depth+1:0};
  out.set(c.id,result);return result;
 }
 return cards.map(build);
}
export function nearestBranch(limbs:Limb[],p:Point,limit=Infinity){
 let best:{limb:Limb;point:Point;at:number}|undefined;
 for(const limb of limbs)for(let i=0;i<=40;i++){
  const at=i/40,point=onLimb(limb,at),dist=Math.hypot(p.x-point.x,p.y-point.y);
  if(dist<limit){limit=dist;best={limb,point,at}}
 }
 return best;
}
export function makeTree(template:string,fresh:(name:string,icon:string)=>Card){
 const [,name,seed,branches,tips]=trees.find(t=>t[1]===template)??trees[0];
 const cards:Card[]=[];
 function add(title:string,part:string,parent?:Card,extra?:Branch){
  const card={...fresh(title,parts.find(p=>p[0]===part)![1]),parent:parent?.id,branch:{part,...extra},fields:defaultsFor(name)};
  cards.push(card);return card;
 }
 const root=add(seed,"种子"),trunk=add(name==="人生成长树"?"成长历程":name,"树干",root);
 const twin=name==="双生情感树"?add("同行的人","种子"):undefined;
 const second=twin?add("共同记忆","树干",twin):undefined;
 const wires:{from:string;to:string}[]=[];
 branches.split("|").forEach((title,i)=>{
  const branch=add(title,"主枝",second&&i===2?second:trunk);
  const tip=tips.split("|")[i];
  if(tip)add(tip,name==="技能树"?"分枝":name==="摄影树"?"照片叶片":name==="愿望树"?"光点":name==="樱花回忆树"||second?"花朵":i===0?"果实":"叶子",branch,
   name==="旅行树"?{planned:i===2}:name==="技能树"?{progress:0}:undefined);
  if(second&&i===1)wires.push({from:second.id,to:branch.id});
 });
 return {cards:grow(cards),wires};
}
