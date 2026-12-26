import type { TimelineEvent } from "../../types";
import "./cardArt.css";

const looks = [
  ["auto","自动"], ["ridge","山岚"], ["paper","手帐"],
  ["orbit","星夜"], ["ticket","票根"], ["plain","简洁"]
] as const;
export type CardArt = typeof looks[number][0];

export function chooseArt(event: TimelineEvent, media: boolean): Exclude<CardArt,"auto"> {
  const choice = event.typography?.art;
  if (choice && choice !== "auto") return choice;
  if (event.category === "旅行") return "ticket";
  if (event.contentType === "image" || event.category === "未来") return "orbit";
  return media || event.mood ? "paper" : "ridge";
}

export function ArtPicker({ value="auto", onChange }: { value?: CardArt; onChange:(style:CardArt)=>void }) {
  return <div className="art-picker" role="group" aria-label="卡片风格">
    {looks.map(([key,name])=><button key={key} type="button" data-look={key}
      aria-pressed={value===key} onClick={()=>onChange(key)}><i aria-hidden="true"/>{name}</button>)}
  </div>;
}

export function Landscape({ night=false }: { night?:boolean }) {
  return <svg className="art-landscape" viewBox="0 0 360 220" preserveAspectRatio="none" aria-hidden="true">
    {night ? <>
      <path fill="#ffe4aa" d="M300 21a23 23 0 1 0 24 34 26 26 0 0 1-24-34"/>
      <path fill="none" stroke="#ecdcc3" opacity=".42" strokeWidth=".8" d="M112 14l45 28 32-17 41 37 36-23"/>
      {[[112,14],[157,42],[189,25],[230,62],[266,39],[21,83],[85,153],[135,178],[213,136],[315,120],[343,85],[70,31],[193,192],[248,97],[282,155],[92,111],[36,126],[324,13]].map(([x,y],i)=>
        <circle key={i} cx={x} cy={y} r={i%3===0?1.7:1} fill="#ffedc4"/>)}
      <path fill="#ffedc4" d="M264 68l2 7 6 2-6 2-2 7-2-7-6-2 6-2Z M193 151l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z"/>
    </> : <>
      <circle cx="295" cy="55" r="29" fill="#ec895c"/>
      <path stroke="currentColor" fill="none" strokeWidth="1.5" d="M228 46q6-2 10 3 2-6 9-7m-33-11q4-1 7 2 2-4 6-5"/>
      <path fill="#fff" opacity=".7" d="M270 64h64q-4-5-10-4-3-9-11-5-6-2-9 5-17-2-34 4"/>
    </>}
    <g fill="currentColor">
      <path opacity=".18" d="M0 190L43 166 81 175 145 141 179 158 227 134 250 140 295 108 319 117 360 92V220H0Z"/>
      <path opacity=".42" d="M0 178L41 193 82 181 126 188 195 162 225 169 286 133 315 143 360 120V220H0Z"/>
      <path opacity=".68" d="M0 196Q36 176 91 200T182 195L240 188 299 156 330 163 360 144V220H0Z"/>
      <path d="M0 211Q51 197 135 212T280 195L360 166V220H0Z"/>
      {[270,282,310,317,335,348].map((x,i)=><path key={x} transform={"translate("+x+" "+(195-i*4)+") scale("+(i%2?.8:1.3)+")"} d="M0-28L-5-15H-3L-8-5H-2V1H2V-5H8L3-15H5Z"/>)}
    </g>
  </svg>;
}

export function ArtBackdrop({ art }: {art: CardArt}) {
  if (art==="plain") return null;
  if (art==="ridge" || art==="orbit") return <Landscape night={art==="orbit"}/>;
  if (art==="paper") return <div aria-hidden="true" className="art-paper"><i/></div>;
  return <div aria-hidden="true" className="art-stub"><i/></div>;
}
