import {useState} from "react";
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from "../components/ui/dialog";
import {useAppStore} from "../store";
import {type Card,type Board,type Point,skin,type Branch} from "../lib/studio";
import {parts,trees,makeTree,onLimb,parentsFor,nearestBranch,type Limb,classify,defaultsFor} from "../lib/lifeTree";
import {fresh} from "./TopicCreator";

export function TreeCreator({create}:{create:(b:Board)=>void}){
 const [open,set]=useState(false);
 return <Dialog open={open} onOpenChange={set}>
  <DialogTrigger className="tree-create">🌳 人生树</DialogTrigger>
  <DialogContent className="topic-create w-[min(720px,calc(100vw-24px))] overflow-y-auto">
   <div className="topic-intro"><DialogTitle>种下一棵人生树</DialogTitle><DialogDescription>选择一种起点，之后可以更改枝叶的含义、位置与外观。</DialogDescription></div>
   <div className="topic-types">{trees.map(([icon,name,,labels])=><button key={name} onClick={()=>{
    create({name,mode:"人生树",space:"人生树",treeTemplate:name,treeMode:"自动生长",style:skin(3),...makeTree(name,fresh)});set(false);
   }}><span>{icon}</span><b>{name}</b><small>{labels.split("|").slice(0,3).join(" · ")}</small></button>)}</div>
  </DialogContent>
 </Dialog>
}

function trunk(limb:Limb,width:number){
 const left:string[]=[],right:string[]=[];
 for(let i=0;i<=24;i++){
  const t=i/24,p=onLimb(limb,t),q=onLimb(limb,t+.01);
  const angle=Math.atan2(q.y-p.y,q.x-p.x),r=width*(1-.65*t)/2;
  const x=Math.sin(angle)*r,y=-Math.cos(angle)*r;
  left.push([p.x+x,p.y+y].join(","));right.unshift([p.x-x,p.y-y].join(","));
 }
 return left.concat(right).join(" ");
}
export function TreeBranches({limbs,blossom,onAdd,world,ink}:{limbs:Limb[];blossom:boolean;onAdd:(c:Card,at:number)=>void;world:(x:number,y:number)=>Point;ink:boolean}){
 return <g data-life-tree>{limbs.map((limb,i)=>{
  const {a,b,card,control,depth}=limb;
  const d=`M${a.x} ${a.y}Q${control.x} ${control.y} ${b.x} ${b.y}`;
  const width=card.branch?.width??[43,32,19,10][depth]??6;
  const color=card.color??(depth<2?"#805536":depth===2?"#976446":"#728243");
  return <g key={card.id}>
   {depth===0&&<g transform={`translate(${a.x} ${a.y})`}>
    <ellipse rx="115" ry="11" fill="#88a84b" opacity=".22"/>
    <path fill={color} d="M-19 -29Q-20 0 -76 3L-14 2L-33 10L0 4L45 9L24 3L71 0Q18 -1 17 -29Z"/>
   </g>}
   <polygon fill={color} points={trunk(limb,width)}/>
   <path d={d} fill="none" stroke="#ffe7ae" strokeOpacity=".4" strokeWidth={width*.13} strokeLinecap="round"/>
   {Array.from({length:depth>1?5:2},(_,k)=>{
    const p=onLimb(limb,.2+k*.135),side=(k+i)%2?1:-1;
    return <g key={k} transform={`translate(${p.x} ${p.y}) scale(${side} 1) rotate(${(i*17+k*31)%55-25})`}>
     <path d="M0 0Q2 -23 34 -23Q29 5 0 0" fill={["#76a760","#4b9467","#9abb64"][k%3]}/>
     <path d="M0 0L25 -16" stroke="#dff1a3" fill="none"/>
     {blossom&&k%2===0&&<g transform="translate(26 -20)">{[0,72,144,216,288].map(n=><ellipse key={n} transform={`rotate(${n})`} cy={-6} rx={5} ry={7} fill="#f6a8ba"/>)}<circle r={3} fill="#ffed8b"/></g>}
    </g>
   })}
   <path data-branch={card.id} d={d} fill="none" stroke="transparent" strokeWidth={Math.max(25,width)} pointerEvents={ink?"none":"stroke"} style={{cursor:"crosshair"}}
    onPointerDown={e=>{e.stopPropagation()}}
    onClick={e=>{e.stopPropagation();const hit=nearestBranch([limb],world(e.clientX,e.clientY));if(hit)onAdd(card,hit.at)}}/>
  </g>
 })}</g>
}
export function TreeControls({board,card,change,projects,add,moveParent,report}:{
 board:Board;card:Card;projects:(Board&{id:string})[];change:(v:Partial<Card>)=>void;
 add:(items:Card[])=>void;moveParent:(parent:string)=>void;report:(text:string)=>void;
}){
 const b=card.branch??{},part=classify(card),template=board.treeTemplate||"";
 const [count,setCount]=useState(2),[fan,setFan]=useState(55);
 const assets=useAppStore(s=>s.assets),download=useAppStore(s=>s.downloadAsset);
 const patch=(v:Partial<Branch>)=>change({branch:{...b,...v}});
 const [asset,setAsset]=useState("");
 const chosenPart=parts.find(row=>row[0]===part);
 return <div className="tree-controls">
  <label>树上元素<select value={part} onChange={e=>{
   const value=e.target.value;
   change({branch:{...b,part:value,meaning:undefined},icon:parts.find(t=>t[0]===value)![1]});
  }}>{parts.map(([name,icon])=><option value={name} key={name}>{icon} {name}</option>)}</select></label>
  <label>含义<input value={b.meaning??chosenPart?.[2]??""} onChange={e=>patch({meaning:e.target.value})}/></label>
  <label>连接到<select aria-label="上级树枝" value={card.parent??""} onChange={e=>moveParent(e.target.value)}>
   <option value="">独立树根</option>{parentsFor(board.cards,card).map(c=><option value={c.id} key={c.id}>{c.title||"未命名"}</option>)}
  </select></label>
  <label>关联作品<select value={card.destination??""} onChange={e=>change({destination:e.target.value||undefined})}>
   <option value="">不跳转</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
  </select></label>
  <button aria-pressed={!!b.planned} onClick={()=>patch({planned:!b.planned})}>{b.planned?"花苞 · 计划中":"已点亮"}</button>
  {template==="美食树"&&<label>评分 {b.rating??0} 星<input type="range" min="0" max="5" value={b.rating??0} onChange={e=>patch({rating:+e.target.value,part:"果实"})}/></label>}
  {["技能树","目标成长树"].includes(template)&&<label>完成度 {b.progress??0}%<input type="range" min="0" max="100" value={b.progress??0} onChange={e=>patch({progress:+e.target.value})}/></label>}
  <details><summary>形状与分叉</summary>
   <label>弯曲<input type="range" aria-label="树枝弯曲" min="-200" max="200" value={b.bend??0} onChange={e=>patch({bend:+e.target.value})}/></label>
   <label>枝干粗细<input type="range" min="1" max="64" value={b.width??18} onChange={e=>patch({width:+e.target.value})}/></label>
   <label>生长角度 {b.angle??0}°<input type="range" min="-180" max="180" value={b.angle??0} onChange={e=>patch({angle:+e.target.value})}/></label>
   <label>枝干颜色<input type="color" value={card.color||"#805536"} onChange={e=>change({color:e.target.value})}/></label>
   {card.parent&&<label>枝上位置<input type="range" min="0" max="1" step=".01" value={b.at??1} onChange={e=>patch({at:+e.target.value})}/></label>}
   <label>分叉数 {count}<input type="range" min="1" max="8" value={count} onChange={e=>setCount(+e.target.value)}/></label>
   <label>展开角度 {fan}°<input type="range" min="10" max="180" value={fan} onChange={e=>setFan(+e.target.value)}/></label>
   <button onClick={()=>add(Array.from({length:count},(_,i)=>{
    const angle=count===1?0:fan*(i/(count-1)-.5);
    const length=Math.max(215,count*105),rad=angle*Math.PI/180;
    const manual={x:card.x+length*Math.sin(rad),y:card.y-length*Math.cos(rad)};
    return {...fresh("分枝 "+(i+1),"🌿"),fields:defaultsFor(template),parent:card.id,...manual,branch:{part:"分枝",angle,manual}};
   }))}>生成分叉</button>
  </details>
  {template==="技能树"&&<details><summary>代码文件与资料</summary>
   <p>从资料库选择文件，移除引用会保留文件。</p>
   <select aria-label="代码文件" value={asset} onChange={e=>setAsset(e.target.value)}><option value="">选择已有文件</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
   <button disabled={!asset} onClick={()=>change({fileIds:[...new Set([...(card.fileIds??[]),asset])]})}>关联文件</button>
   {card.fileIds?.map(id=><div key={id}><button onClick={()=>void download(id).catch(e=>report(String(e)))}>{assets.find(a=>a.id===id)?.name??"文件已移除"}</button>
    <button onClick={()=>change({fileIds:card.fileIds?.filter(v=>v!==id)})}>移除</button></div>)}
  </details>}
 </div>
}
