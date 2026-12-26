import {useState} from "react";
import {Check, Plus, ArrowRight, ArrowLeft} from "lucide-react";
import {Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger} from "../components/ui/dialog";
import {createId} from "../db";
import {axisLayout,skin,type Board,type Card} from "../lib/studio";

const topics=[
 ["✈️","旅行游记","一次或多次旅行","出发|入住酒店|沿途风景|当地美食|返程","✈️ 🏨 🏔️ 🍜 🚆",7],
 ["📷","摄影记录","一次外拍、摄影作品","城市夜景|海边摄影|自然风光|人像摄影","🌃 🌊 🏔️ 👤",1],
 ["🍜","美食记录","探店、聚餐、美食收藏","街角小店|招牌菜|饭后甜点","🏠 🍜 🍰",8],
 ["❤️","情感回忆","与某个人的共同经历","初遇|第一次约会|我们的纪念日","💌 💐 ❤️",0],
 ["🎓","校园生活","大学四年、校园活动","入学|社团生活|毕业季","📚 🎸 🎓",3],
 ["💻","项目开发","软件从构思到发布","灵感|原型|开发|测试|发布","💡 ✏️ 💻 🔍 🚀",2],
 ["🏆","个人成长","技能学习、人生突破","目标|练习|突破","🌱 📝 🏆",3],
 ["🎬","创作记录","视频制作、作品成长","构思|拍摄|剪辑|成片","💡 🎥 ✂️ 🎬",1],
 ["👔","穿搭记录","不同场合的穿搭","日常|通勤|出游","👕 👔 🧢",6],
 ["🐱","宠物日记","宠物成长经历","初见|一起玩耍|成长纪念","🐾 🧶 🐱",8],
 ["🎂","特别的一天","生日、毕业、纪念日","准备|庆祝|留念","🎁 🎂 📸",4],
 ["📖","自定义主题","完全自由设计","起点|片段|回望","✨ 🖋️ 📖",0]
] as const;
const kinds=[["时间轴","按日期排列"],["自定义轴","按自定顺序排列"],["自由画布","随心拼贴与手绘"]];
export const topicIcon=(topic?:string)=>topics.find(t=>t[1]===topic)?.[0]??"📖";
export const fresh=(title:string,icon="✦"):Card=>({title,icon,id:createId("leaf"),date:"",note:"",size:1,x:0,y:0});

function preset(i:number,mode:string,start:string,end:string){
 const [,,,names,icons]=topics[i];
 const nodes=names.split("|").map((name,index,list)=>{
  const card=fresh(name,icons.split(" ")[index]);
  if(mode==="时间轴"&&start){
   const day=Date.parse(start)+(end?Math.round((Date.parse(end)-Date.parse(start))/86400000*index/(list.length-1))*86400000:0);
   card.date=new Date(day).toISOString().slice(0,10);
  }
  return card;
 });
 if(mode!=="自由画布")return axisLayout(nodes,mode);
 const places=[[-204,-84,-7],[2,-55,3],[204,-74,7],[-113,95,5],[118,105,-5]];
 const cards=nodes.map((c,j)=>({...c,x:places[j][0],y:places[j][1],rotation:places[j][2],note:["记录开端…","写下这一刻…","收藏细节…","记下感受…","下次再见…"][j]}));
 return [...cards,{...fresh("✦","✨"),kind:"sticker" as const,x:99,y:-145,rotation:12},
  {...fresh("手写标注",""),kind:"arrow" as const,x:-115,y:8,color:skin(topics[i][5]).a,points:[{x:-36,y:-12},{x:-12,y:9},{x:16,y:11},{x:36,y:1}]}];
}

export function TopicCreator({create}:{create:(board:Board)=>void}){
 const [open,setOpen]=useState(false),[step,setStep]=useState(0),[i,pick]=useState(0);
 const [mode,setMode]=useState("时间轴"),[blank,setBlank]=useState(false),[name,setName]=useState("");
 const [start,setStart]=useState(""),[end,setEnd]=useState(""),[axis,label]=useState(""),[ticks,toggle]=useState(true);
 const [icon,topic,,names,,theme]=topics[i],dated=mode==="时间轴",custom=mode==="自定义轴";
 function choose(j:number){
  pick(j);setStep(1);setName("");setStart("");setEnd("");label("");toggle(true);
  setMode([1,2,5,8].includes(j)?"自定义轴":j===11?"自由画布":"时间轴");setBlank(j===11);
 }
 function submit(){
  create({name:name.trim()||topic,mode,topic,style:skin(theme),ticks,axisLabel:custom?axis.trim():"",start:dated?start:"",end:dated?end:"",
   cards:blank?[]:preset(i,mode,start,end)});
  setOpen(false);
 }
 return <Dialog open={open} onOpenChange={v=>{setOpen(v);if(v)setStep(0)}}>
  <DialogTrigger className="prime new-topic"><Plus size={17}/>新建创作空间</DialogTrigger>
  <DialogContent className="topic-create w-[min(720px,calc(100vw-24px))] overflow-y-auto">
   <div className="topic-intro">
    <DialogTitle>{step?icon+" "+topic:"新建创作空间"}</DialogTitle>
    <DialogDescription>{step?"为这段经历取个名字，再选择整理方式。":"选择主题，创建独立的时间轴或手账画布。"}</DialogDescription>
   </div>
   {!step?<div className="topic-types">{topics.map(([emoji,title,hint],j)=>
    <button key={title} onClick={()=>choose(j)}><span>{emoji}</span><b>{title}</b><small>{hint}</small></button>)}</div>:
   <form onSubmit={e=>{e.preventDefault();submit()}}>
    <label>空间名称<input autoFocus value={name} placeholder={topic} onChange={e=>setName(e.target.value)}/></label>
    <fieldset><legend>组织方式</legend><div className="topic-modes">{kinds.map(([title,text],j)=>
     <button key={title} type="button" aria-pressed={title===mode} onClick={()=>setMode(title)}>
      <svg viewBox="0 0 110 42" aria-hidden="true">{j===2?<g fill="currentColor">
       <rect x="19" y="8" width="28" height="22" rx="3" transform="rotate(-9 33 19)"/><rect opacity=".45" x="55" y="12" width="34" height="24" rx="3" transform="rotate(8 72 24)"/>
      </g>:<g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d={j?"M6 21 Q31 7 55 21 T104 21":"M6 21 H104"}/>{[22,55,88].map((x,k)=><g key={x}><path d={`M${x} ${j?15+6*k:21} v${k===1?12:-12}`}/><circle cx={x} cy={j?15+6*k:21} r="4" fill="white"/></g>)}</g>}</svg>
      <b>{title}</b><small>{text}</small>
     </button>)}</div></fieldset>
    {dated&&<div className="topic-dates">
     <label>开始日期（可选）<input type="date" value={start} min="0001-01-01" max="9999-12-31" onChange={e=>setStart(e.target.value)}/></label>
     <label>结束日期（可选）<input type="date" value={end} min={start||"0001-01-01"} max="9999-12-31" onChange={e=>setEnd(e.target.value)}/></label>
    </div>}
    {custom&&<div className="topic-dates"><label>轴的含义<input value={axis} onChange={e=>label(e.target.value)} placeholder="例如作品顺序、学习阶段"/></label>
     <label className="tick-choice"><input type="checkbox" checked={ticks} onChange={e=>toggle(e.target.checked)}/>显示节点刻度</label></div>}
    <fieldset><legend>起始画布</legend><div className="topic-dates">{[false,true].map(v=>
     <button key={String(v)} type="button" aria-pressed={blank===v} onClick={()=>setBlank(v)}>
      {blank===v&&<Check size={15}/>}<b>{v?"空白画布":"精美预设"}</b><small>{v?"从空白开始添加内容":names.split("|").join(" · ")}</small>
     </button>)}</div></fieldset>
    <div className="topic-actions"><button type="button" onClick={()=>setStep(0)}><ArrowLeft size={15}/>重选主题</button>
     <button className="next" type="submit">创建空间<ArrowRight size={16}/></button></div>
   </form>}
  </DialogContent>
 </Dialog>
}
