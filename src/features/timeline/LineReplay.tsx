import { useMemo, useState } from "react";
import type { TimelineEvent, PresentationRecord } from "../../types";
import { localDateValue } from "../../lib/localDate";
import { blankPresentation } from "../../lib/presentationSchemes";
import { resolveMemorySession, storySessionInput } from "../../lib/memory/session";
import type { readStoryShelf } from "../../lib/memory/groupingRepository";
import { MemoryPlayer } from "./MemoryPlayer";
import type { Picked } from "./sessionSource";

interface Props {
  data: Awaited<ReturnType<typeof readStoryShelf>>;
  line: {id:string; name:string};
  visible: TimelineEvent[];
  scheme?: PresentationRecord;
  focus?: string;
  close: () => void;
}

// Only the original line is a source. Album bindings and events hidden by
// this view cannot expand the playback range when a layout changes.
export function pickLine({data,line,visible}: Pick<Props,"data"|"line"|"visible">,
  scheme: PresentationRecord, today: string): Picked {
  const {shelf} = data;
  const allowed = new Set(visible.map(e=>e.id));
  const {showDescription,showImages} = scheme.display!.content;
  const request = {
    space:shelf.space, asOfDay:today, placement:"card" as const,
    sources:[{kind:"timeline" as const,id:line.id}],
    excludeEvents:shelf.entries.filter(e=>e.timelineId===line.id && !allowed.has(e.eventId)).map(e=>e.eventId),
    showImages, showDescriptions:showDescription, showTitles:true,
  };
  return { request, session:resolveMemorySession(storySessionInput(data,"line-initial"),request) };
}

export function LineReplay(props:Props) {
  const {data,line,visible,focus,close} = props;
  const scheme = useMemo(()=>props.scheme ?? blankPresentation(line.name,"horizontal",
    visible[0]?.collectionId ?? "", "view_all"),[props.scheme,line.name,visible]);
  const [pick] = useState(()=>pickLine({data,line,visible},scheme,localDateValue()));
  return <MemoryPlayer events={visible} important={[]} scheme={scheme}
    scene={scheme.display?.memory} initialPick={pick} startId={focus ? "event:"+focus : undefined}
    rangeTitle={line.name} close={close}/>;
}
