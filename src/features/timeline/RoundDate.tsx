// Original monoline calendar glyphs. One em is 16 units.
const paths:Record<string,string>={
 "0":"M5 2C.4 2 .4 14 5 14S9.6 2 5 2Z",
 "1":"M2 5L5.5 2V14M2.6 14H8.2",
 "2":"M1.7 5C2 -0.1 10 1.6 8 6Q7.4 7.7 1.6 13.6H8.6",
 "3":"M1.9 3.4C5 -.2 11 4.4 5.2 7.6C11.6 9.8 6.2 16.8 1.6 12.6",
 "4":"M7.1 14V2L1.1 10.3H9",
 "5":"M8 2.2H2.6L2 7.5C10 4 10.8 16.7 1.8 13",
 "6":"M7.3 2Q1.6 4.5 1.6 10.5C1.6 15.4 8.5 15.2 8.5 10.3C8.5 6.5 3 6 1.7 9.8",
 "7":"M1.5 2.3H8.6Q4.4 8 3.7 14",
 "8":"M5 7.6C.8 7.6 .8 2 5 2S9.2 7.6 5 7.6C.1 7.6 .1 14 5 14S9.9 7.6 5 7.6",
 "9":"M2.7 14Q8.4 11.5 8.4 5.5C8.4 .6 1.5 .8 1.5 5.7C1.5 9.5 7 10 8.3 6.2",
 "月":"M2.2 14.4Q4 12 4 7V2.6Q4 1.7 5 1.7H12Q13 1.7 13 2.7V13Q13 14.7 10.2 14M4 5.8H13M4 9.8H13",
 "日":"M4.2 2H11.8Q13 2 13 3.3V12.7Q13 14 11.8 14H4.2Q3 14 3 12.7V3.3Q3 2 4.2 2ZM3 7.9H13"
};
export function dateWidth(text:string,size:number){
 return Array.from(text).reduce((w,c)=>w+(/[0-9]/.test(c)?11:17),0)*size/16;
}
export function RoundDate({text,size,color,x=0,y=0,badge=false}:{text:string;size:number;color:string;x?:number;y?:number;badge?:boolean}){
 const w=dateWidth(text,size);
 let at=0;
 return <g transform={"translate("+x+" "+y+")"} aria-label={text} data-round-date={text}>
 <title>{text}</title>
 {badge&&<><rect x={-w/2-4} y={-size/2-3} width={w+8} height={size+6} rx={9} fill="hsl(var(--background))"/><rect x={-w/2-4} y={-size/2-3} width={w+8} height={size+6} rx={9} fill={color} opacity=".095"/></>}
 <g transform={"translate("+(-w/2)+" "+(-size/2)+") scale("+size/16+")"} fill="none" strokeLinejoin="round" strokeLinecap="round">
 {Array.from(text).map((c,i)=>{
 const dx=at;at+=/[0-9]/.test(c)?11:17;
 return <path key={i} transform={"translate("+dx+" 0)"} d={paths[c]} stroke={color} strokeWidth={/[0-9]/.test(c)?2.05:1.85}/>;
 })}
 </g></g>
}
