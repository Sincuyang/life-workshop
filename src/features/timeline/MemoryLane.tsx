import { useId, useMemo, type CSSProperties } from "react";
import { Settings2, Play, Star } from "lucide-react";
import type { MemoryLayout, PresentationRecord } from "../../types";
import { presentationGradients } from "../../presentations";
import { colorsFor } from "../../lib/axisArt";
import { buildAdaptiveScale } from "./adaptiveScale";
import { inverse, pack, project, visibleStacks, type Lens, type MemoryRow, type Metrics } from "./memoryProjection";

interface Props {
  row: MemoryRow;
  lens: Lens;
  m: Metrics;
  active: boolean;
  top: number;
  config: MemoryLayout;
  scheme: PresentationRecord;
  onOpen: (from:number,to:number)=>void;
  onStyle: ()=>void;
  onFit: ()=>void;
}

export function MemoryLane({ row,lens,m,active,top,config,scheme,onOpen,onStyle,onFit }: Props) {
  const id=useId().replace(/:/g,"");
  const {width,rowHeight,card,lanes,bottom,wall,strict}=m;
  const style=wall?{...config.rope,...config.rows[row.key]}:config.rope;
  const {art,axis,content,image,card:paper}=scheme.display!;
  const w=Math.min(strict?card:card*lens.zoom/m.pitch,width*.8,bottom?310:Math.max(110,(rowHeight-88)*1.4));
  const slot=(rowHeight-44)/lanes;
  const h=Math.max(44,Math.min(bottom?w*.86:w*1.15,bottom?slot-16:rowHeight-(wall?108:92)));
  const axisY=bottom?rowHeight-39:wall?86:Math.max(47,(rowHeight-h)/2);
  const wave=2*Math.PI/Math.max(330,width*.76);
  const bend=bottom?0:style.bend*(rowHeight<310?.55:1);
  const y=(x:number)=>axisY+bend*Math.cos((x-width/2+lens.center*lens.zoom)*wave);
  const x=(u:number)=>project(u,lens,width);
  const distance=(w+Math.max(15,config.gap*.5))/lens.zoom;
  const stacks=useMemo(()=>pack(row.items,strict,lanes,distance),[row.items,strict,lanes,distance]);
  const visible=visibleStacks(stacks,lens,width,w);
  const palette=useMemo(()=>{
    if(!bottom&&style.color)return [style.color];
    if(art)return colorsFor(art,row.items.slice(0,128).map(e=>({
      id:e.id,date:e.date,note:"",title:e.title,type:e.kind
    })),[]).map(stop=>stop.color);
    return axis.color?[axis.color]:presentationGradients[scheme.theme];
  },[bottom,style.color,art,row.items,axis.color,scheme.theme]);
  const stroke=palette.length===1?palette[0]:"url(#"+id+")";
  const points=Array.from({length:Math.ceil(width/5)+1},(_,i)=>i*5+","+y(i*5)).join(" ");
  const labels:{x:number;text:string}[]=[];
  if(strict){
    const scale=buildAdaptiveScale(lens.zoom,inverse(0,lens,width),inverse(width,lens,width));
    let edge=-100;
    for(const label of scale.labels){
      const px=x(label.x);
      if(label.key==="context-month"||label.text.includes(":")||label.opacity<.35||px<0||px>width)continue;
      if(wall&&px<225&&y(px)<95)continue;
      if(px-edge<(axis.tickStyle==="minimal"?94:60))continue;
      edge=px;
      labels.push({x:px,text:label.text});
    }
  }else{
    for(const stack of visible){
      const item=row.items[stack.start];
      const year=item.date.slice(0,4);
      const changed=year&&year!==row.items[stack.start-1]?.date.slice(0,4);
      if(config.years&&changed&&!(wall&&(config.group==="year"||x(stack.u)<225)))labels.push({x:x(stack.u),text:year});
      else if(bottom)labels.push({x:x(stack.u),text:"#"+(stack.start+1)});
    }
  }
  const pins=visible.map(g=>{
    const px=x(g.u),py=y(px),item=row.items[g.start];
    const height=Math.max(42,h-(bottom?Math.min(9,h*.055)*(g.start%3):0));
    const cardTop=bottom?py-15-height-g.lane*slot:py+4;
    const rim=Math.min(config.rim,w*.07,height*.075);
    const angle=bottom?0:Math.min(config.tilt,(strict?Math.max(14,config.gap*.5):config.gap*lens.zoom/m.pitch)*25/height)*Math.sin(17*g.start+1);
    return {g,px,py,item,height,cardTop,rim,angle};
  });
  return <section data-memory-row={row.key} data-active={active} className="mw-lane" style={{top,height:rowHeight}}>
    <svg width={width} height={rowHeight} className="mw-cord" aria-hidden>
      <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={width} y1="0" y2="0">
        {palette.map((c,i)=><stop key={i} offset={i/Math.max(1,palette.length-1)} stopColor={c}/>)}
      </linearGradient></defs>
      <polyline fill="none" points={points} stroke={stroke} strokeWidth={bottom?axis.thickness:style.weight}
        strokeOpacity={(bottom?art?.alpha??100:style.opacity)/100} strokeDasharray={bottom&&art?.texture===1?"15 8":undefined}/>
      {!bottom&&<polyline fill="none" points={points} stroke="#fff" opacity={style.opacity*.005} strokeWidth={style.weight*.62} strokeDasharray="1 4" strokeDashoffset={lens.center*lens.zoom%5}/>}
      {labels.map(l=><g key={l.x} transform={"translate("+l.x+" "+y(l.x)+")"} className="mw-tick">
        <line y2={bottom?10:-9} stroke="currentColor" opacity=".65"/>
        <text y={bottom?26:-30} textAnchor="middle" fill="currentColor">{l.text}</text>
      </g>)}
      {pins.map(({g,px,cardTop,height})=>{
        let last=-Infinity;
        const nodes=[];
        for(let i=g.start;i<=g.end;i++){
          const entry=row.items[i],tx=x(strict?entry.u!:i),ty=y(tx);
          if(tx-last<3)continue;
          last=tx;
          const special=entry.important&&config.highlight;
          const diamond=special||axis.nodeStyle==="diamond";
          const fill=special?"#dc8c28":art?.node.fill||scheme.accentColor;
          const radius=art?Math.min(9,art.node.radius*.55):5;
          nodes.push(<g key={entry.id} data-memory-anchor={entry.id}>
            {bottom&&config.links!=="none"&&<line x1={px} y1={cardTop+height} x2={tx} y2={ty} stroke={fill}
              strokeWidth="1.4" opacity=".78" strokeDasharray={config.links==="dashed"?"4 5":undefined}/>}
            {(bottom||i!==g.start||style.clip==="none")&&<rect x={tx-radius} y={ty-radius} width={radius*2} height={radius*2}
              transform={diamond?"rotate(45 "+tx+" "+ty+")":undefined} rx={diamond?1:radius}
              fill={axis.nodeStyle==="ring"?"white":fill} stroke={axis.nodeStyle==="ring"?fill:"#fff"} strokeWidth={2}/>}
          </g>);
        }
        return nodes;
      })}
      {bottom&&<path d={"M"+(width/2-6)+" "+(axisY-15)+"h12l-6 9Z"} fill="currentColor"/>}
    </svg>
    {pins.map(({g,item,px,py,cardTop,height,rim,angle})=>{
      const media=content.showImages&&height>79&&(item.imageUrl||item.videoUrl);
      const clipScale=Math.max(.55,Math.min(1.1,w/190)*style.clipSize/100);
      const date=item.date||"未定日期";
      const count=g.end-g.start+1;
      return <div key={item.id} data-memory-item={item.id} className="mw-anchor" style={{left:px,top:py}}>
        <button className={"mw-card"+(!media?" mw-note":"")+(height<155||w<190?" mw-small":"")}
          title={date+" · "+item.title} onClick={()=>onOpen(g.start,g.end)}
          style={{width:w,height,top:cardTop-py,padding:rim,borderRadius:paper.radius,
            backgroundColor:paper.background||undefined,color:paper.background?contrast(paper.background):undefined,
            boxShadow:paper.shadow==="none"?"none":undefined,borderWidth:paper.border==="strong"?2:paper.border==="none"?0:1,
            transform:"translateX(-50%) rotate("+angle+"deg)"}}>
          {media&&<span className="mw-media" style={{borderRadius:Math.min(image.radius,14)}}>
            {item.imageUrl?<img src={item.imageUrl} draggable={false} alt="" style={{objectFit:image.fit==="contain"?"contain":"cover"}}/>
            :<><video src={item.videoUrl} muted playsInline preload="metadata"/><Play size={21}/></>}
          </span>}
          <strong>{config.highlight&&item.important&&<Star size={13} fill="currentColor"/>}{item.title}</strong>
          {content.showDate&&height>46&&<small>{date.replace(/-/g," . ")}</small>}
          {!media&&content.showDescription&&height>108&&<span>{item.text}</span>}
          {count>1&&<b>{count} 条</b>}
        </button>
        {!bottom&&style.clip!=="none"&&<i className={"mw-clip "+style.clip} style={{
          width:10*clipScale,height:28*clipScale,top:Math.min(12*clipScale,3+rim)-28*clipScale,
          "--wood":style.clipColor
        } as CSSProperties}/>}
      </div>;
    })}
    {wall&&<div className="mw-rowmenu">
      <button onClick={onStyle} title="调整本行绳索和夹子">{row.label} · {row.items.length}<Settings2 size={15}/></button>
      <button onClick={onFit}>适配</button>
    </div>}
    {!visible.length&&<button className="mw-recenter" onClick={onFit}>回到本行记录</button>}
  </section>;
}

function contrast(hex:string){
  const [r,g,b]=[1,3,5].map(index=>parseInt(hex.slice(index,index+2),16));
  return .299*r+.587*g+.114*b>145?"#203734":"#fff";
}
