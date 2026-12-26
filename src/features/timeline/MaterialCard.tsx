import type {TimelineEvent} from "../../types";
import "./materials.css";

export function MaterialCard({event,imageUrl}:{event:TimelineEvent;imageUrl?:string}) {
  const config=event.specialConfig;
  const glyph=config?.glyph;
  if(event.eventType==="activity"){
    const display=config?.display??"图文";
    return <div className="symbol-face" data-display={display} title={event.title}>
      <div><span data-glyph={glyph}>{glyph||"⭐"}</span>{display!=="图形" && <b>{event.title}</b>}
      {display==="图文"&&config?.clock&&<time className="stamp-clock">{config.clock}</time>}
      {display==="卡片" && <small>{config?.clock||event.date}<br/>{event.description}</small>}</div>
    </div>;
  }
  const status=config?.placeStatus??"想去";
  const wish=status==="想去"||status==="已计划";
  const city=["🗼","🏙️","🌆","🌉","🗽","🏛️","🏯","🏮"].includes(glyph??"");
  const ocean=["🌊","🏝️","🌉","🏞️","🌴"].includes(glyph??"");
  return <article className="travel-print" data-wish={wish}>
    {imageUrl && event.contentType!=="text" ? <img src={imageUrl} draggable={false} alt=""/> :
    <svg viewBox="0 0 390 270" preserveAspectRatio="xMidYMid slice" style={{background:ocean?"#7fccc9":"#e5b789"}}>
      <circle r="44" cx="284" cy="94" fill="#fff1ca"/>
      {city?<g>
        <path fill="#745365" d="M0 210V92H41V126H61V63H110V152H144V109H180V141H211V118H265V168H280V90H311V145H354V59H390V270H0Z"/>
        <path fill="#303c57" d="M0 270V162H83V127H135V175H252V159H325V134H390V270Z"/>
        <path stroke="#fff3ce" strokeWidth="6" strokeDasharray="5 9" d="M71 75V135M86 75V135M368 72V131M379 72V131M96 142V196M113 142V196"/>
        <path fill="#314153" d="M184 44H198Q179 115 216 199H167Q200 100 184 44"/>
        <path stroke="#314153" strokeWidth="3" d="M192 14V50"/>
      </g>:ocean?<g>
        <path fill="#427184" d="M0 121L34 109 61 116 91 102 127 121 158 125H390V270H0Z"/>
        <path fill="#26899a" d="M0 128H390V270H0Z"/>
        <path stroke="#fff5d1" strokeWidth="3" strokeLinecap="round" d="M236 132H336M259 139H317M243 148H310M259 155H291M281 163H297M112 159H147M49 142H98M350 152H374"/>
        <path fill="#274758" d="M190 127V87L146 125ZM194 126V99L220 126ZM148 131L161 142H213L226 131Z"/>
      </g>:<>
      <path fill="#749091" d="M0 122L82 53 177 137 214 104 273 159 350 94 390 130V270H0Z"/>
      <path fill="#fff7dc" d="M43 86L82 53 122 88 91 76 80 85 69 76Z"/>
      <path fill={ocean?"#24839c":"#466563"} d="M0 135Q90 101 183 157L390 132V270H0Z"/>
      <path fill="#183e49" d="M0 149Q64 126 173 187T390 157V270H0Z"/>
      </>}
    </svg>}
    <header><b>{glyph??"📍"} {status}</b><time>{event.date}</time></header>
    <footer><strong>{event.title}</strong><span>{config?.landmark||event.description}</span></footer>
  </article>;
}
