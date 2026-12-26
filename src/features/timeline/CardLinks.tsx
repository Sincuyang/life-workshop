import type {CameraState,TimelineEvent} from "../../types";
import {AXIS,dateToAxisX} from "./coords";

// Draw in viewport pixels so extreme zoom never rasterizes a subpixel line.
export function CardLinks({events,camera,scale,selectedId,dark}:{
 events:TimelineEvent[];camera:CameraState;scale:number;selectedId:string|null;dark:boolean;
}){
 const y=camera.panY+AXIS.y*camera.zoom;
 return <svg className="absolute inset-0 z-[3] h-full w-full pointer-events-none" aria-hidden="true">
 {events.map(e=>{
 const active=e.id===selectedId;
 const x=camera.panX+dateToAxisX(e.date)*camera.zoom;
 const l=camera.panX+e.x*camera.zoom,t=camera.panY+e.y*camera.zoom;
 const w=e.width*scale,h=e.height*scale,r=l+w,b=t+h;
 const inset=Math.min(14,w/2);
 const above=b<=y,below=t>=y;
 const ax=above||below?Math.max(l+inset,Math.min(x,r-inset)):x<l+w/2?l:r;
 const ay=above?b:below?t:(Math.abs(t-y)>Math.abs(b-y)?t+Math.min(12,h/2):b-Math.min(12,h/2));
 const mid=(y+ay)/2;
 const path=above||below
 ? "M"+x+" "+y+" C"+x+" "+mid+" "+ax+" "+mid+" "+ax+" "+ay
 : "M"+x+" "+y+" Q"+x+" "+ay+" "+ax+" "+ay;
 const color=active?(dark?"#67e8f9":"#1553dc"):(dark?"#afc8ed":"#506993");
 return <g key={e.id} fill="none" strokeLinecap="round">
 <path d={path} stroke="hsl(var(--background))" strokeWidth={active?6:4} strokeOpacity=".9"/>
 <path data-event-connector={e.id} d={path} stroke={color} strokeWidth={active?3.5:2.25}/>
 <circle cx={ax} cy={ay} r={active?5:3.6} stroke="hsl(var(--background))" strokeWidth={1.5} fill={color}/>
 </g>
 })}
 </svg>
}
