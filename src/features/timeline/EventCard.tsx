import {useLayoutEffect,useRef} from "react";
import {photoSize} from "./photoSize";
import {useAppStore} from "../../store";
import {BondCard} from "./BondCard";
import {IdentityCard} from "./IdentityCard";
import { MaterialCard } from "./MaterialCard";
import { LifeCard } from "./LifeCard";
import { ArtBackdrop, chooseArt } from "./CardArt";
import type { PointerEvent as ReactPointerEvent } from "react";
import { GripVertical } from "lucide-react";
import type { PresentationRecord, TimelineEvent } from "../../types";
import { formatDate } from "../../lib/utils";
import { fontFamilies } from "../../presentations";
import { deterministicCardTint } from "./cardTints";
import { AnniversaryCard, CountdownCard, DeadlineCard, HolidayCard, MilestoneCard } from "./SpecialEventCards";
import { NormalEventCardContent } from "./NormalEventCard";

interface Props {
  person?:string;
  event: TimelineEvent;
  left: number;
  top: number;
  presentation: PresentationRecord;
  visualScale: number;
  imageUrl: string;
  videoUrl?: string;
  selected: boolean;
  photoCount: number;
  dragging: boolean;
  dark: boolean;
  onPointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizePointerDown?: (event: ReactPointerEvent<HTMLButtonElement>, mode: "e" | "s" | "se") => void;
  showResizeHandles?: boolean;
  onToggleDeadline?: () => void;
}

function CardVideo({ url, live, className }: { url: string; live: boolean; className: string }) {
  return <video data-card-video data-media-mode={live ? "live" : "video"} src={url} autoPlay muted playsInline loop={live} preload="metadata" className={`${className} pointer-events-none object-cover`} aria-label={live ? "实况卡片视频，静音循环播放" : "视频卡片预览"} />;
}

export function EventCard({ person,event, left, top, presentation, visualScale, imageUrl, videoUrl = "", selected, photoCount, dragging, dark, onPointerDown, onResizePointerDown, showResizeHandles = true, onToggleDeadline }: Props) {
  const editorial = presentation.cardStyle === "editorial";
  const outline = presentation.cardStyle === "outline";
  const compact = presentation.density === "compact";
  const airy = presentation.density === "airy";
  const contentType = event.contentType ?? (event.coverAssetId || event.mockImage ? "mixed" : "text");
  const showMedia = presentation.display?.content.showImages !== false && contentType !== "text" && Boolean(imageUrl || videoUrl);
  const mixed = showMedia && contentType === "mixed";
  const imageOnly = showMedia && contentType === "image";
  const liveVideo = Boolean(videoUrl) && (event.mediaMode ?? "video") === "live";
  const schemeCard = presentation.display?.card;
  const schemeImage = presentation.display?.image;
  const schemeBackground = schemeCard?.background && /^#[0-9a-f]{6}$/i.test(schemeCard.background) ? schemeCard.background : undefined;
  const imageFit = schemeImage?.fit === "contain" ? "contain" : schemeImage?.fit === "cover" ? "cover" : imageOnly ? "contain" : "cover";
  const imageScale = ({ small: .78, medium: .92, large: 1 } as const)[schemeImage?.size ?? "medium"] * ({ compact: .88, balanced: 1, airy: 1 } as const)[schemeImage?.density ?? "balanced"];
  const mediaBadgeStyle = { fontSize: `${9 / Math.max(0.1, visualScale)}px`, padding: `${3 / Math.max(0.1, visualScale)}px ${7 / Math.max(0.1, visualScale)}px`, borderRadius: `${999 / Math.max(0.1, visualScale)}px` };
  const shadows = { none: "none", soft: "0 7px 20px rgba(21,31,46,.09), 0 1px 3px rgba(21,31,46,.07)", strong: "0 14px 32px rgba(21,31,46,.18), 0 3px 8px rgba(21,31,46,.12)" };
  const art = chooseArt(event, showMedia);
  const night = art === "orbit";
  const ink = night ? "#ffe3ae" : art === "ticket" ? (dark ? "#ffbc91" : "#9b401e") :
    art === "ridge" ? (dark ? "#b3e3d5" : "#215e59") : art === "paper" ? (dark ? "#ebc596" : "#77472b") : presentation.accentColor;
  const accent = presentation.accentColor;
  const boxShadow = selected ? `0 10px 26px ${accent}2b, 0 0 0 3px ${accent}24` : outline ? "none" : shadows[presentation.shadow];
  const tint = event.cardTint ?? deterministicCardTint(event.id);
  const tintedBackground = `color-mix(in srgb, ${tint} ${dark ? "24%" : "88%"}, hsl(var(--card)))`;
  const tintedBorder = `color-mix(in srgb, ${tint} 58%, hsl(var(--border)))`;
  const cardBorderColor = selected ? accent : schemeCard?.border === "strong" || schemeCard?.border === "subtle" ? tintedBorder : "transparent";
  const cardBorderWidth = selected ? 1 : schemeCard?.border === "strong" ? 2 : schemeCard?.border === "subtle" ? 1 : 0;
  const eventType = event.eventType ?? "normal";
  const originalPhoto = imageOnly && !videoUrl && !!imageUrl;
  const special = eventType !== "normal" && !originalPhoto;
  const photo = useRef<HTMLImageElement>(null);
  function fitPhoto(){
    const img=photo.current;
    if(!originalPhoto||!img?.naturalWidth||!img.naturalHeight||img.getAttribute("src")!==imageUrl)return;
    const state=useAppStore.getState();
    const item=state.events.find(e=>e.id===event.id);
    if(!item||item.contentType!=="image"||item.coverAssetId!==event.coverAssetId)return;
    if((item.coverAssetId?state.assetUrls[item.coverAssetId]:item.mockImage)!==imageUrl)return;
    const next=photoSize(img.naturalWidth,img.naturalHeight,Math.max(item.width,item.height));
    if(Math.abs(item.width-next.width)>.001||Math.abs(item.height-next.height)>.001)state.updateEventRect(item.id,next);
  }
  useLayoutEffect(()=>{if(photo.current?.complete)fitPhoto()},[imageUrl,originalPhoto,event.width,event.height]);

  return (
    <div
      data-event-card={event.id}
      data-event-date={event.date}
      data-art={special || originalPhoto ? undefined : art}
      data-face={imageOnly ? "photo" : mixed ? "mixed" : "text"}
      data-mini={event.width * visualScale < 185 || event.height * visualScale < 110}
      data-world-x={event.x}
      data-world-y={event.y}
      data-card-content-type={contentType}
      data-event-type={eventType}
      data-card-media={!showMedia ? "none" : videoUrl ? (liveVideo ? "live" : "video") : imageUrl ? "image" : "none"}
      onPointerDown={onPointerDown}
      style={{ "--paper-tint":tint, left, top, width: event.width, height: event.height, transform: `scale(${visualScale})`, transformOrigin: "0 0", borderRadius: presentation.radius, borderColor: schemeCard ? cardBorderColor : selected ? accent : special || night ? "transparent" : tintedBorder, borderWidth: schemeCard ? cardBorderWidth : undefined, gridTemplateColumns: mixed && schemeImage && !editorial && !outline ? schemeImage.size === "small" ? "27% minmax(0,1fr)" : schemeImage.size === "large" ? "50% minmax(0,1fr)" : undefined : undefined, boxShadow, fontFamily: fontFamilies[presentation.fontFamily], backgroundColor: schemeBackground ?? (art === "plain" || special ? tintedBackground : undefined), ...(originalPhoto?{minWidth:0,minHeight:0,borderRadius:0,borderWidth:0,backgroundColor:"transparent"}:{}) } as React.CSSProperties}
      data-card-style={presentation.cardStyle}
      data-density={presentation.density}
      data-selected={selected ? "true" : "false"}
      className={`absolute z-[4] ${special ? "block" : "grid"} min-h-[150px] min-w-[260px] cursor-grab touch-none select-none overflow-hidden border transition-shadow ${mixed ? editorial ? "grid-cols-1 grid-rows-[43%_minmax(0,1fr)]" : outline ? "grid-cols-[33%_minmax(0,1fr)]" : "grid-cols-[38%_minmax(0,1fr)]" : "grid-cols-1"} ${dragging ? "cursor-grabbing opacity-95" : ""}`}
    >
      {special ? <>
        {eventType==="bond"&&<BondCard event={event} imageUrl={imageUrl} person={person}/>}
        {eventType==="identity"&&<IdentityCard event={event}/>}
        {(eventType==="activity"||eventType==="place") && <MaterialCard event={event} imageUrl={imageUrl}/>}
        {(eventType==="life"||eventType==="memory") && <LifeCard event={event} imageUrl={imageUrl} videoUrl={videoUrl}/>}
        {eventType === "anniversary" && <AnniversaryCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "holiday" && <HolidayCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "deadline" && <DeadlineCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} onToggleDeadline={onToggleDeadline} />}
        {eventType === "countdown" && <CountdownCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "milestone" && <MilestoneCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
      </> : <>
      {!imageOnly && <ArtBackdrop art={art}/>}
      {mixed && <div data-art-media className="relative h-full min-h-0 overflow-hidden bg-muted">
        {videoUrl ? <CardVideo url={videoUrl} live={liveVideo} className="h-full w-full"/> : <img data-scheme-image src={imageUrl} alt="" draggable={false} style={{objectFit:imageFit,borderRadius:schemeImage?.radius,padding:schemeImage?.density === "airy" ? 6 : schemeImage?.density === "compact" ? 2 : 0}} className="h-full w-full object-cover" />}
        {(photoCount > 1 || event.cardLayout === "multi-image") && <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-white">{photoCount > 1 ? `${photoCount} 张` : "多图片"}</span>}
        {videoUrl && <span data-card-media-badge={liveVideo ? "live" : "video"} className="absolute bg-rose-600/90 font-semibold tracking-wide text-white shadow-sm" style={{ ...mediaBadgeStyle, left: 8 / Math.max(0.1, visualScale), top: 8 / Math.max(0.1, visualScale) }}>{liveVideo ? "LIVE" : "视频"}</span>}
      </div>}
      {imageOnly && <>
        {videoUrl ? <CardVideo url={videoUrl} live={liveVideo} className="absolute inset-0 h-full w-full"/> : <img ref={photo} onLoad={fitPhoto} src={imageUrl} alt={event.title} draggable={false} className="absolute inset-0 h-full w-full object-contain" data-scheme-image data-image-ratio={schemeImage?.ratio} style={!schemeImage ? {objectFit:"contain"} : schemeImage.ratio !== "auto" ? {position:"absolute",left:"50%",top:"50%",inset:"auto",width:"auto",height:`${imageScale*100}%`,maxWidth:"100%",aspectRatio:schemeImage.ratio === "square" ? "1 / 1" : schemeImage.ratio === "portrait" ? "3 / 4" : "16 / 10",objectFit:imageFit,borderRadius:schemeImage.radius,transform:"translate(-50%, -50%)"} : {objectFit:imageFit,borderRadius:schemeImage?.radius,width:`${imageScale*100}%`,height:`${imageScale*100}%`,left:"50%",top:"50%",transform:"translate(-50%, -50%)"}} />}
        {videoUrl && <span data-card-media-badge={liveVideo ? "live" : "video"} className="absolute z-10 bg-rose-600/90 font-semibold tracking-wide text-white shadow-sm" style={{ ...mediaBadgeStyle, left: 8 / Math.max(0.1, visualScale), top: 8 / Math.max(0.1, visualScale) }}>{liveVideo ? "LIVE" : "视频"}</span>}
        {!originalPhoto && <>
        {art === "orbit" && <span className="art-frame" aria-hidden="true"/>}
        {art === "ticket" && <div className="art-stub" aria-hidden="true"><i/></div>}
        <div data-photo-caption className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-12 text-white">
          <div className="mb-1 flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-medium text-white/75">{event.typography?.showDate !== false && formatDate(event.date)}{event.mood && <span data-event-mood-badge={`${event.mood.id}:${event.mood.label}`} title={`心情：${event.mood.label}`} aria-label={`心情：${event.mood.label}`} className="grid h-5 w-5 place-items-center rounded-full bg-amber-100 text-[14px] leading-none ring-1 ring-amber-300/80">{event.mood.emoji}</span>}</span><span className="rounded px-1.5 py-0.5 text-[9px]" style={{ backgroundColor: "#0e182b80" }}>{event.category}</span></div>
          <h3 className={`line-clamp-2 font-semibold leading-snug tracking-tight ${compact ? "text-[13px]" : airy ? "text-[16px]" : "text-[15px]"}`}>{event.title}</h3>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/65"><span className="truncate">{event.tags.slice(0, 2).map((tag) => `#${tag}`).join(" ")}</span><span className="flex shrink-0 items-center gap-1">{photoCount > 1 && `${photoCount} 张`}<GripVertical className="h-3.5 w-3.5 opacity-60" /></span></div>
        </div>
        </>}
      </>}
      {!imageOnly && <div data-card-copy className="h-full min-h-0 min-w-0 overflow-hidden"><NormalEventCardContent event={event} presentation={presentation} visualScale={visualScale} widthRatio={(mixed ? editorial ? 1 : outline ? 0.67 : 0.62 : 1) * (art === "ticket" ? 0.88 : 1)} heightRatio={(mixed && editorial ? 0.57 : 1) * (art === "ridge" || art === "orbit" ? 0.85 : 1)} accent={ink} dark={night || dark} onExpandPointerDown={(pointerEvent) => pointerEvent.stopPropagation()} /></div>}
      </>}
      {event.stickers?.map((s,i)=><span key={i} title={s.name} data-sticker className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 leading-none drop-shadow-md" style={{left:s.x+"%",top:s.y+"%",fontSize:Math.min(event.width,event.height)*.24}}>{s.glyph}</span>)}
      {selected && showResizeHandles && onResizePointerDown && <>
        <button type="button" aria-label="调整宽度" onPointerDown={(e) => onResizePointerDown(e, "e")} className="absolute right-0 top-1/2 z-20 h-14 w-5 -translate-y-1/2 cursor-ew-resize rounded-l-full border-l-2 border-primary/70 bg-primary/20" />
        <button type="button" aria-label="调整高度" onPointerDown={(e) => onResizePointerDown(e, "s")} className="absolute bottom-0 left-1/2 z-20 h-5 w-14 -translate-x-1/2 cursor-ns-resize rounded-t-full border-t-2 border-primary/70 bg-primary/20" />
        <button type="button" aria-label="同时调整宽高" onPointerDown={(e) => onResizePointerDown(e, "se")} className="absolute bottom-0 right-0 z-30 h-8 w-8 cursor-nwse-resize rounded-tl-xl border-l-2 border-t-2 border-primary bg-card/80 shadow-sm" />
      </>}
    </div>
  );
}
