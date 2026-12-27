import {useId,useRef,type PointerEvent} from "react";
import {along,colorsFor,glyphs,lanes,pathFor,season,themes,usesDynamicNodeColors,type Art,type ArtItem} from "../lib/axisArt";
import {localDateValue} from "../lib/localDate";
import type {Point} from "../lib/studio";


function ribbon(points:Point[],w:number){
 const side=(sign:number)=>points.map(({x,y},i)=>{
  const prev=points[Math.max(i-1,0)],next=points[Math.min(i+1,points.length-1)];
  const rad=Math.atan2(next.y-prev.y,next.x-prev.x);
  return [x-sign*w*Math.sin(rad),y+sign*w*Math.cos(rad)].join(",");
 });
 return [...side(1),...side(-1).reverse()].join(" ");
}
export function Track({art,points,paint,track}:{art:Art;points:Point[];paint:string;track:number}){
 const {texture:t,width:w,finish}=art;
 const d="M"+points.map(p=>p.x.toFixed(2)+" "+p.y.toFixed(2)).join("L");
 const line=(stroke:string,width:number,dash?:string,opacity=1,offset=0)=>
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeDasharray={dash} opacity={opacity} strokeDashoffset={offset} strokeLinejoin="round" strokeLinecap={dash&&t!==2?"butt":"round"}/>;
 const marks:Record<number,string>={6:"◇",7:"✦",14:"🌸",15:"🍃",23:"✧"};
 const extra=finish===6?9:finish===2?6:0;
 const glow=Math.max(art.halo,extra);
 return <g data-art-track={track} opacity={art.alpha/100} style={{filter:glow?`drop-shadow(0 0 ${glow}px ${art.stops[0].color})`:undefined}}>
  {finish===2&&line(paint,w*2.5,undefined,.2)}
  {finish===3&&line("#75ffe7",w*1.8,undefined,.35)}
  {t===11&&line("#885d47",w+17,"5 12")}
  {t===8&&<polygon points={ribbon(points,w)} fill={paint} opacity=".55"/>}
  {t===13&&line("#9de9ee",w+10)}
  {t===16&&line("#302b29",w+10)}
  {t===22&&line("#fff",w+5,undefined,.75)}
  {line(paint,w,({1:"20 10",2:"1 16",5:"39 5",21:"10 2",23:"3 4"} as Record<number,string>)[t],t===22?.48:1)}
  {t===3&&line(art.bg,w*.49)}
  {t===4&&line("#ffffff",w*.32,"18 8",.84)}
  {t===9&&line("#fff",w*.82,"2 4",.56)}
  {t===10&&line("#653d26",w*.9,"4 7",.6)}
  {t===11&&line(art.bg,w*.58)}
  {t===12&&line("#fff4c6",2,"19 12")}
  {t===13&&line("#e8ffff",w*.45,"32 12 5 14",.64)}
  {t===16&&<>{line("#fff9e9",w+5,"5 8")}{line(paint,w-1||1)}</>}
  {t===17&&<g transform="translate(0 4)">{line(paint,1.8,"43 7 15 3")}</g>}
  {t===18&&line("#f8ebcc",w*.27,"3 26 21 4",.38)}
  {(t===19||finish===4)&&<g transform={`translate(0 ${-w*.19})`}>{line("white",w*.24,undefined,.65)}</g>}
  {t===20&&line("#f0ffff",2,"11 6")}
  {(t===22||finish===5)&&line("white",w*.45,undefined,.5)}
  {marks[t]&&Array.from({length:17},(_,i)=>{
   const p=along(points,(i+.5)/17);
   return <text key={i} x={p.x} y={p.y+(i%2?10:-3)} fontSize={t===23?10+i%4*3:15} fill={paint} textAnchor="middle">{marks[t]}</text>
  })}
  {art.motion&&![7,9].includes(finish)&&<path d={d} stroke="#fff" strokeWidth={Math.max(2,w*.46)} strokeDasharray={finish===8?"52 186":"18 120"} fill="none" opacity=".84">
   <animate attributeName="stroke-dashoffset" from="138" to="0" dur="3s" repeatCount="indefinite"/>
  </path>}
  {art.motion&&finish===7&&<animate attributeName="opacity" values={`${art.alpha/100};${art.alpha/230};${art.alpha/100}`} dur="4s" repeatCount="indefinite"/>}
 </g>
}
function Backdrop({art,id,items,photo}:{art:Art;id:string;items:ArtItem[];photo?:string}){
 const t=art.theme;
 return <>
  <rect width="970" height="500" fill={art.bg}/>
  {photo&&<image href={photo} width={970} height={500} preserveAspectRatio="xMidYMid slice" opacity=".46"/>}
  {t===1&&Array.from({length:180},(_,i)=><circle key={i} cx={i*107%970} cy={i*i*29%499} fill="#fff" r={i%15===0?2:1} opacity={.28+i%7*.095}/>)}
  {t===3&&<path d="M0 459L99 314L142 372L268 290L386 459L614 323L676 369L805 273L970 435V500H0Z" fill="#5a9559" opacity=".19"/>}
  {t===4&&Array.from({length:8},(_,i)=><path key={i} d={`M0 ${350+i*20}q130 -42 240 0t240 0t240 0t250 0`} stroke="#60a1bb" opacity=".27" fill="none"/>)}
  {t===6&&Array.from({length:35},(_,i)=><ellipse key={i} cx={i*133%970} cy={i*71%500} rx={4} ry={8} opacity=".55" fill="#f4adc5" transform={`rotate(22 ${i*133%970} ${i*71%500})`}>
   {art.motion&&<animate attributeName="cy" values="-8;508" dur={9+i%10+"s"} begin={-i+"s"} repeatCount="indefinite"/>}
  </ellipse>)}
  {t===7&&<>{[12,948].map(x=><rect key={x} x={x} width="10" height="500" fill="#825e39"/>)}<rect x="33" y="15" width="904" height="470" fill="none" stroke="#b5936d"/></>}
  {(t===8||t===10)&&<><defs><pattern id={id+"paper"} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" stroke="#9b8869" strokeOpacity=".25" fill="none"/></pattern></defs><rect width="970" height="500" fill={`url(#${id}paper)`}/></>}
  {t===9&&items.map((e,i)=>{
   const n=season(e.date),width=970/items.length;
   return <g key={e.id}><rect x={i*width} width={width+1} height="500" fill={["#f9cedd","#a7e2ab","#f8cd95","#acd9f8"][n]} opacity=".48"/>
    <text x={i*width+12} y={465} fontSize="24">{["🌸","🌿","🍁","❄️"][n]}</text></g>
  })}
 </>
}
const gifts=["","🪐","🚉","🚩","🏝️","🎬","🌸","印","📌","🌳","🎁","💞","◆"];
const nowIcons=["","☄","🚂","🚗","⛵","🎥","🌸","今","📌","☀️","🎒","💞","●"];
const demo:ArtItem[]=["启程","相识","探索","收获"].map((title,i)=>({title,date:(2023+i)+"-0"+(2+i*2)+"-01",id:"sample"+i,type:"normal",note:"预览示例",important:i===2}));

export function ArtScene({art,items,selected,select,edit,change,assets,sample}:{
 art:Art;items:ArtItem[];selected:string;select:(id:string)=>void;edit:boolean;
 change:(a:Partial<Art>)=>void;assets:Record<string,string>;sample:string[];
}){
 const id="art"+useId().replace(/:/g,""),svg=useRef<SVGSVGElement>(null);
 const capture=useRef<number>();
 const data=items.length?items:demo;
 const paths=Array.from({length:lanes(art.shape)},(_,i)=>pathFor(art,i));
 const colors=colorsFor(art,data,sample);
 const dark=art.adapt?parseInt(art.bg.slice(1,3),16)*.3+parseInt(art.bg.slice(3,5),16)*.59+parseInt(art.bg.slice(5),16)*.11<120:false;
 const ink=dark?"#faf8f2":"#26343b",paper=dark?"#23283e":"#fffef9";
 const theme=art.theme,today=localDateValue();
 const at=(i:number)=>art.shape===6?(i+.2)/data.length:(i+.35)/(data.length-.3);
 const closest=data.findIndex(e=>e.date>=today);
 const todayPos=along(paths[0],closest<0?1:closest===0?0:at(closest-.5));
 function point(e:PointerEvent<SVGSVGElement>){
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
  return {x:Math.max(12,Math.min(958,p.x)),y:Math.max(12,Math.min(488,p.y))};
 }
 const editing=edit&&art.shape===11;
 const base=art.node;
 return <svg ref={svg} viewBox="0 0 970 500" data-art-scene={themes[theme][1]}
  onPointerDown={e=>{
   if(!editing)return;
   const index=(e.target as SVGElement).dataset.control;
   if(index===undefined&&art.points.length>=40)return;
   e.currentTarget.setPointerCapture(e.pointerId);
   capture.current=index===undefined?art.points.length:+index;
   if(index===undefined)change({points:[...art.points,point(e)]});
  }}
  onPointerMove={e=>{if(editing&&capture.current!==undefined&&e.currentTarget.hasPointerCapture(e.pointerId)){
   const pos=point(e);change({points:art.points.map((p,i)=>i===capture.current?pos:p)});
  }}}
  onPointerCancel={()=>{capture.current=undefined}} onPointerUp={()=>{capture.current=undefined}}>
  <Backdrop art={art} id={id} items={data} photo={assets[art.photo]}/>
  <defs><linearGradient id={id+"line"} gradientUnits="userSpaceOnUse" x1="65" x2="905">
   {colors.flatMap(({at,color},i)=>[
    <stop key={i} offset={at/100} stopColor={color}/>,
    ...(art.finish===1&&colors[i+1]?[<stop key={"end"+i} offset={colors[i+1].at/100} stopColor={color}/>]:[])
   ])}
  </linearGradient></defs>
  {paths.map((points,i)=><Track key={i} art={art} points={points} track={i} paint={i?colors[i%colors.length].color:"url(#"+id+"line)"}/>)}
  {paths.length>1&&paths.map((path,i)=><text key={i} x={30} y={art.shape===10?154+i*34:path[0].y-19} fontSize="14" fontWeight="bold" fill={ink}>{art.tracks[i]}</text>)}
  {data.map((e,i)=>{
   const node={...base,...art.overrides[e.id]};
   const lane=(node.track??i)%paths.length;
   const {x,y}=along(paths[lane],at(i));
   const r=node.radius+(e.important?4:0);
   const active=e.id===selected,photo=assets[node.asset||""]||(node.marker===13?e.avatar:node.marker===12?e.photo:undefined);
   const icon=e.important&&art.overrides[e.id]?.marker===undefined&&theme?gifts[theme]:glyphs[node.marker];
   const cx=46+(i+.5)*878/data.length,cy=i%2?429:70;
   const line=art.overrides[e.id]?.fill??(usesDynamicNodeColors(art.palette)?colors[i%colors.length].color:node.fill);
   const width=Math.min(190,1740/data.length);
   const font=theme===7?"KaiTi, STKaiti, serif":theme===12?"Georgia,serif":"inherit";
   return <g data-art-item={e.id} key={e.id} role="button" tabIndex={0} aria-label={e.title} onClick={()=>{if(!editing)select(e.id)}}
    onKeyDown={ev=>{if(ev.key==="Enter")select(e.id)}} style={{cursor:editing?"crosshair":"pointer"}}>
    <path d={`M${x} ${y} Q${x} ${(cy+y)/2} ${cx} ${cy}`} fill="none" stroke={line} opacity=".72" strokeDasharray={theme===2?"5 4":undefined} strokeWidth={active?3:1.5}/>
    <g transform={`translate(${cx} ${cy}) rotate(${theme===8||theme===6?i%2?3:-3:0})`}>
     <rect x={-width/2} y="-43" width={width} height="86" rx={theme===10||theme===7||theme===12?1:10} fill={paper} stroke={active?line:ink} strokeOpacity={active?1:.2} strokeWidth={active?3:1}/>
     {theme===8&&<rect x="-31" y="-50" width="62" height="15" fill="#efb761" opacity=".76"/>}
     {theme===2&&<path d={`M${-width/2+8} -35v70 M${width/2-8} -35v70`} stroke="#ae9162" strokeDasharray="4 3"/>}
     {theme===5&&[-41,35].map(y=><path key={y} d={`M${-width/2+5} ${y}h${width-10}`} stroke="#ab9678" strokeWidth={5} strokeDasharray="6 5"/>)}
     {e.photo&&<image href={e.photo} x={-width/2+12} y={-32} width={50} height={64} preserveAspectRatio="xMidYMid meet"/>}
     <g fill={ink} textAnchor="middle" fontFamily={font} transform={e.photo?"translate(26 0)":undefined}>
      <text y="-13" fontSize="13" opacity=".8">{theme===3?(+e.date.slice(0,4)-art.birth)+" km":e.date||"未注明日期"}</text>
      <text y="14" fontSize="17" fontWeight="bold">{e.title.slice(0,e.photo?6:9)}</text>
     </g>
    </g>
    <g transform={`translate(${x} ${y})`} opacity={node.alpha/100*(theme===1&&e.date>today?.52:1)} style={{filter:node.halo||active?`drop-shadow(0 0 ${node.halo||6}px ${line})`:undefined}}>
     {art.motion&&art.finish===9&&(active||e.important)&&<circle fill="none" r={r} stroke={line}><animate attributeName="r" from={r} to={r+32} dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" from="1" to="0" dur="2s" repeatCount="indefinite"/></circle>}
     {node.marker===1||node.marker===2?<rect x={-r*.8} y={-r*.8} width={1.6*r} height={1.6*r} transform={node.marker===1?"rotate(45)":""} fill={line} stroke={node.border} strokeWidth={3}/>:
      <circle r={r} fill={line} stroke={node.border} strokeWidth={3}/>}
     {photo?<><clipPath id={id+i}><circle r={r-1}/></clipPath><image clipPath={`url(#${id+i})`} href={photo} x={-r} y={-r} width={2*r} height={2*r} preserveAspectRatio="xMidYMid slice"/></>:
      (node.marker>2||e.important&&theme!==0)&&<text y={r*.43} textAnchor="middle" fontSize={r*1.3} fill="white">{theme===10&&e.done?"🏆":icon}</text>}
     <text y={r+19} textAnchor="middle" fontSize={14} fontWeight="bold" fill={ink} stroke={art.bg} strokeWidth={4} paintOrder="stroke">{e.date.slice(0,4)}</text>
    </g>
   </g>
  })}
  {!!theme&&<g transform={`translate(${todayPos.x} ${todayPos.y-25})`}>
   {theme===10?<path d="M-8 -22h16v12h-16z M-12 -8h24v8h-4v10h-5v-8h-6v8h-5v-10h-4Z" fill="#24564c"/>:<text textAnchor="middle" fontSize={27}>{nowIcons[theme]}</text>}
   {theme===2&&art.motion&&<animateTransform attributeName="transform" type="translate" from={`${todayPos.x-60} ${todayPos.y-25}`} to={`${todayPos.x} ${todayPos.y-25}`} dur="1s"/>}
  </g>}
  {editing&&art.points.map((p,i)=><circle data-control={i} key={i} cx={p.x} cy={p.y} r="11" stroke={ink} strokeWidth={2} fill={paper} style={{cursor:"grab",touchAction:"none"}}/> )}
  {!items.length&&<text x="485" y="488" textAnchor="middle" fill={ink}>预览示例 · 未写入事件</text>}
 </svg>
}
