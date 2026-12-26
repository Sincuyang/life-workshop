import {useId} from "react";
import type {Style} from "../lib/studio";
// Vertical projection onto the horizontal StudioLine path, in canvas units.
export function axisOffset(x:number,length:number,shape:string){
 const ratio=x/length;
 if(shape==="折线")return -18*Math.max(0,Math.min(1,(ratio-.32)/.13,(.85-ratio)/.13));
 if(shape!=="曲线")return 0;
 let lo=0,hi=1;
 for(let i=0;i<18;i++){
  const t=(lo+hi)/2,u=1-t;
  if(3*u*u*t*.32+3*u*t*t*.68+t*t*t<ratio)lo=t;else hi=t;
 }
 const t=(lo+hi)/2;
 return 3*Math.min(50,length/6)*t*(1-t)*(2*t-1);
}
export function StudioLine({x,y,u,v,s}:{x:number;y:number;u:number;v:number;s:Style}){
 const id=useId().replace(/:/g,""),w=s.width,t=s.texture,l=Math.hypot(u-x,v-y),h=Math.min(50,l/6);
 const d="M0 0 "+(s.shape==="曲线"?"C"+l*.32+" "+(-h)+" "+l*.68+" "+h+" "+l+" 0":s.shape==="折线"?"L"+l*.32+" 0 "+l*.45+" -18 "+l*.72+" -18 "+l*.85+" 0 "+l+" 0":"H"+l);
 const color="url(#"+id+")";
 return <g transform={"translate("+x+","+y+") rotate("+Math.atan2(v-y,u-x)*180/Math.PI+")"} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{filter:s.glow?"drop-shadow(0 0 "+s.glow+"px "+s.a+")":undefined}}>
 <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={l}><stop stopColor={s.a}/><stop offset="1" stopColor={s.b}/></linearGradient></defs>
 {t==="枕木"&&<path d={d} stroke={s.b} strokeWidth={w+13} strokeDasharray="4 12" strokeLinecap="butt"/>}
 <path d={d} stroke={color} strokeWidth={w} strokeDasharray={t==="星点"?"1 7":undefined}/>
 {["双线","水纹","枕木","胶片"].includes(t)&&<path d={d} stroke={s.bg} strokeWidth={w*.52} strokeLinecap="butt" strokeDasharray={t==="胶片"?"6 5":undefined} opacity={t==="水纹"?.45:1}/>}
 {t==="墨迹"&&<path d={d} transform="translate(0 4)" stroke={s.a} strokeWidth="1.4" strokeDasharray="48 3 12 2" opacity=".6"/>}
 {["车站","叶片","星点"].includes(t)&&Array.from({length:Math.min(100,Math.floor(l/62))},(_,i)=>{
 const a=(i+.5)/Math.floor(l/62),b=1-a;
 return <g key={i} transform={"translate("+(l*a)+" "+(s.shape==="曲线"?3*h*a*b*(a-b):s.shape==="折线"?-18*Math.max(0,Math.min(1,(a-.32)/.13,(.85-a)/.13)):0)+")"}>
 {t==="车站"?<circle r={s.dot} stroke={s.a} strokeWidth="3" fill="white"/>:t==="叶片"?<path transform={i%2?"scale(1 -1)":""} fill={s.b} d="M0 0Q-3 -16 17 -17Q17 -2 0 0"/>:<path fill={s.b} d="M-7 0L-1 -1L0 -8L1 -1L7 0L1 1L0 8L-1 1Z"/>}</g>})}
 {[0,l].map((cx,i)=><circle key={i} cx={cx} r={s.dot} fill={s.bg} stroke={i?s.b:s.a} strokeWidth="3"/>)}
 </g>
}
export function mainSkin():Style|null{
 try{return JSON.parse(localStorage.getItem("lw.axis.style")||"null")}catch{return null}
}
