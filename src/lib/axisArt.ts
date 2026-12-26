import type {Point} from "./studio";
export const shapes=["直线","曲线","波浪","S 形","折线","阶梯","环形","螺旋","双线","多轨","分叉","自绘路径"];
export const modes=["纯色","双端渐变","多段渐变","彩虹渐变","指定颜色节点","年龄","人生阶段","季节","心情","事件类型","事件密度","背景照片"];
export const finishes=["线性","分段","柔和晕染","极光","金属","玻璃","霓虹","呼吸","流动","脉冲"];
export const textures=["实心","虚线","点状","双线","水波纹","分段色块","水晶节点","星光轨迹","丝带","毛线","麻绳","铁轨","公路","河流","树枝","藤蔓","胶片","手绘笔触","水墨","金属管道","光纤","像素方块","透明玻璃","星尘粒子"];
export const markers=["圆形","菱形","方形","星星","爱心","花朵","叶片","地图标记","旗帜","宝石","星球","气球","照片","人物头像"];
export const glyphs=["●","◆","■","★","♥","🌸","🍃","📍","🚩","💎","🪐","🎈","📷","👤"];
export const themes=[
 ["🌈","流光渐变","#f5f7fc","#485ee4","#0ab4ac",0,0,0,6],
 ["🌌","星空宇宙","#111831","#999aff","#52dfeb",2,23,3,9],
 ["🚂","人生列车","#f5eddf","#4b5151","#ab703f",0,11,2,10],
 ["🛣️","人生公路","#edf4dc","#435f66","#879068",1,12,8,17],
 ["🌊","时光长河","#e6f7ff","#267dcc","#32bbbf",2,13,6,20],
 ["🎞️","人生电影","#27232a","#b69870","#ffe1ad",0,16,12,24],
 ["🌸","樱花物语","#fff1f3","#864439","#bf786d",1,14,5,7],
 ["📜","古典卷轴","#f3e5c7","#643d24","#282924",0,18,1,7],
 ["🧵","时光手账","#faf1dd","#e87b51","#5e8d81",4,9,4,8],
 ["🌱","四季人生","#ebf6ed","#31915c","#d19538",2,15,6,7],
 ["🕹️","像素冒险","#e8f2ce","#388060","#c98037",5,21,2,12],
 ["🧬","双生时间轴","#f7f3ff","#706bd6","#ed7785",8,8,4,9],
 ["💎","极简艺术馆","#ffffff","#36383e","#a1abb7",0,0,12,2]
] as const;
export type ArtNode={marker:number;radius:number;fill:string;border:string;halo:number;alpha:number;asset?:string;track?:number};
export type Art={
 theme:number;shape:number;texture:number;palette:number;finish:number;width:number;bend:number;alpha:number;halo:number;
 bg:string;photo:string;adapt:boolean;motion:boolean;stops:{at:number;color:string;age:number}[];birth:number;
 points:Point[];node:ArtNode;overrides:Record<string,Partial<ArtNode>>;tracks:string[];
};
export type ArtItem={id:string;title:string;date:string;photo?:string;avatar?:string;note:string;mood?:number;type:string;important?:boolean;done?:boolean;person?:string};
export function preset(theme:number):Art{
 const [,,bg,a,b,shape,texture,marker,width]=themes[theme];
 return {theme,shape,texture,width,bg,bend:48,alpha:100,halo:theme===1?10:0,photo:"",adapt:true,motion:false,
  palette:theme===0?3:theme===9?7:1,finish:theme===1?6:0,birth:2000,
  stops:[{color:a,at:0,age:0},{color:b,at:100,age:40}],
  points:[{x:80,y:325},{x:255,y:108},{x:480,y:345},{x:670,y:220},{x:890,y:155}],
  node:{marker,radius:theme===12||theme===5?23:15,fill:a,border:"#ffffff",halo:0,alpha:100},
  overrides:{},tracks:["我的经历","同行者","其他"]};
}
export const seasons=["#ef90ac","#409365","#d28a33","#6398c3"];
export const season=(date:string)=>Math.floor((Number(date.slice(5,7))%12)/3+3)%4;
const rainbow=["#ff5375","#f79543","#eacc33","#39b979","#399cde","#805acc","#dd59a3"];
export function colorsFor(a:Art,items:ArtItem[],sample:string[]){
 const list=a.stops.slice().sort((u,v)=>u.at-v.at);
 const evenly=(colors:string[])=>colors.map((color,i)=>({color,at:i*100/Math.max(1,colors.length-1)}));
 const ageStops=a.stops.slice().sort((u,v)=>u.age-v.age);
 if(a.palette===0)return evenly([list[0].color]);
 if(a.palette===1)return evenly([list[0].color,list[list.length-1].color]);
 if(a.palette===2)return evenly(a.stops.map(s=>s.color));
 if(a.palette===3)return evenly(rainbow);
 if(a.palette===4)return list;
 if(a.palette===11)return sample.length?evenly(sample):list;
 if(!items.length)return list;
 const counts=new Map<string,number>();
 items.forEach(e=>counts.set(e.date.slice(0,7),(counts.get(e.date.slice(0,7))||0)+1));
 return evenly(items.map(e=>{
  const age=Number(e.date.slice(0,4))-a.birth;
  switch(a.palette){
   case 5:return `hsl(${(210+age*4)%360},65%,54%)`;
   case 6:return ageStops.filter(s=>s.age<=age).pop()?.color||list[0].color;
   case 7:return seasons[season(e.date)]||list[0].color;
   case 8:return e.mood===undefined?"#8495a4":e.mood>0?"#f1a243":e.mood<0?"#7181c0":"#56ad88";
   case 9:return rainbow[Array.from(e.type).reduce((sum,char)=>sum+char.charCodeAt(0),0)%rainbow.length];
   default:return `hsl(175,60%,${Math.max(28,80-(counts.get(e.date.slice(0,7))||1)*8)}%)`;
  }
 }));
}
export const usesDynamicNodeColors=(palette:number)=>palette>=5;
export const lanes=(shape:number)=>shape===8?2:shape===9||shape===10?3:1;
export function pathFor(a:Art,lane=0):Point[]{
 const amp=a.bend*1.72;
 if(a.shape===11){
  const points=a.points;
  const samples:Point[]=[points[0]];
  for(let i=1;i<points.length;i++){
   const p=points[i-1],q=points[i],prev=points[Math.max(0,i-2)],next=points[Math.min(points.length-1,i+1)];
   const tension=a.bend/300;
   for(let j=1;j<=16;j++){
    const t=j/16,u=1-t;
    const value=(key:"x"|"y")=>p[key]*u*u*u+3*(p[key]+(q[key]-prev[key])*tension)*t*u*u+
      3*(q[key]-(next[key]-p[key])*tension)*t*t*u+q[key]*t*t*t;
    samples.push({x:value("x"),y:value("y")});
   }
  }
  return samples;
 }
 if(a.shape===5)return Array.from({length:13},(_,i)=>({x:65+Math.ceil(i/2)*140,y:250+amp*(1-Math.floor(i/2)/3)}));
 return Array.from({length:201},(_,i)=>{
  const t=i/200,x=65+840*t,theta=2*Math.PI*t;
  switch(a.shape){
   case 1:return {x,y:250-amp*Math.sin(Math.PI*t)+amp/2};
   case 2:return {x,y:250+amp*Math.sin(theta*2)};
   case 3:return {x:485+Math.sin(theta*1.5)*amp*2.15,y:60+t*380};
   case 4:return {x,y:250+amp*(Math.abs(t*8%2-1)*2-1)};
   case 6:return {x:485+340*Math.sin(theta),y:250-(90+amp*.63)*Math.cos(theta)};
   case 7:{const r=20+t*(105+amp*.4);return {x:485+2*r*Math.cos(theta*2.3),y:246+r*Math.sin(theta*2.3)}}
   case 8:return {x,y:250+(lane===0?1:-1)*(28+amp*Math.cos(theta*1.5))};
   case 9:return {x,y:250+(lane-1)*(66+amp*.32)};
   case 10:return {x,y:250+(lane-1)*amp*Math.min(1,Math.max(0,t*2-.55))};
   default:return {x,y:250};
  }
 });
}
export function along(points:Point[],t:number){
 const lengths=points.map((p,i)=>i?Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y):0);
 let remaining=lengths.reduce((s,n)=>s+n,0)*Math.min(1,Math.max(0,t));
 for(let i=1;i<points.length;i++){
  if(remaining<=lengths[i]){
   const u=remaining/(lengths[i]||1);
   return {x:points[i-1].x*(1-u)+points[i].x*u,y:points[i-1].y*(1-u)+points[i].y*u};
  }
  remaining-=lengths[i];
 }
 return points[points.length-1];
}
