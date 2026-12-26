import { Heart, Gem, House, BriefcaseBusiness, DoorOpen, Flag, Star } from "lucide-react";
import type { TimelineEvent } from "../../types";
import { lifeTypes } from "../../lib/life";

const motifs = {
  love:[Heart,"#933958"], marriage:[Gem,"#833833"], house:[House,"#21584e"],
  job:[BriefcaseBusiness,"#284672"], resign:[DoorOpen,"#593e76"], custom:[Flag,"#375363"]
} as const;

export function LifeCard({event,imageUrl,videoUrl}:{event:TimelineEvent;imageUrl?:string;videoUrl?:string}) {
  const memory=event.eventType==="memory";
  const kind=event.specialConfig?.lifeKind??"custom";
  const [Symbol,color]=motifs[kind]??motifs.custom;
  const Icon=memory?Star:Symbol;
  const photo=event.contentType!=="text" && (imageUrl||videoUrl);
  return <section className={"keepsake "+(memory?"moment":"landmark")} style={{backgroundColor:memory?"#ffe8be":color}} data-special-body={event.eventType}>
    <aside>{photo ? imageUrl?<img src={imageUrl} alt="" draggable={false}/>:<video muted playsInline src={videoUrl}/> :
      <Icon strokeWidth={1.1}/>}</aside>
    <header><Icon size={18}/>{memory?"重要瞬间":kind==="custom"?"人生大事件":lifeTypes[kind]}</header>
    <main><strong>{event.title}</strong>{event.description && <p>{event.description}</p>}</main>
    <footer>{event.date.replace(/-/g,"  /  ")}　{event.mood?.emoji}</footer>
  </section>;
}
