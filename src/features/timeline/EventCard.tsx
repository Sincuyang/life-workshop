import type { PointerEvent as ReactPointerEvent } from "react";
import { GripVertical } from "lucide-react";
import type { PresentationRecord, TimelineEvent } from "../../types";
import { formatDate } from "../../lib/utils";
import { fontFamilies } from "../../presentations";
import { deterministicCardTint } from "./cardTints";
import { AnniversaryCard, CountdownCard, DeadlineCard, HolidayCard, MilestoneCard } from "./SpecialEventCards";
import { NormalEventCardContent } from "./NormalEventCard";

interface Props {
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

export function EventCard({ event, left, top, presentation, visualScale, imageUrl, videoUrl = "", selected, photoCount, dragging, dark, onPointerDown, onResizePointerDown, showResizeHandles = true, onToggleDeadline }: Props) {
  const editorial = presentation.cardStyle === "editorial";
  const outline = presentation.cardStyle === "outline";
  const compact = presentation.density === "compact";
  const airy = presentation.density === "airy";
  const contentType = event.contentType ?? (event.coverAssetId || event.mockImage ? "mixed" : "text");
  const showMedia = contentType !== "text" && Boolean(imageUrl || videoUrl);
  const mixed = showMedia && contentType === "mixed";
  const imageOnly = showMedia && contentType === "image";
  const liveVideo = Boolean(videoUrl) && (event.mediaMode ?? "video") === "live";
  const mediaBadgeStyle = { fontSize: `${9 / Math.max(0.1, visualScale)}px`, padding: `${3 / Math.max(0.1, visualScale)}px ${7 / Math.max(0.1, visualScale)}px`, borderRadius: `${999 / Math.max(0.1, visualScale)}px` };
  const shadows = { none: "none", soft: "0 7px 20px rgba(21,31,46,.09), 0 1px 3px rgba(21,31,46,.07)", strong: "0 14px 32px rgba(21,31,46,.18), 0 3px 8px rgba(21,31,46,.12)" };
  const accent = presentation.accentColor;
  const boxShadow = selected ? `0 10px 26px ${accent}2b, 0 0 0 3px ${accent}24` : outline ? "none" : shadows[presentation.shadow];
  const tint = event.cardTint ?? deterministicCardTint(event.id);
  const tintedBackground = `color-mix(in srgb, ${tint} ${dark ? "24%" : "88%"}, hsl(var(--card)))`;
  const tintedBorder = `color-mix(in srgb, ${tint} 58%, hsl(var(--border)))`;
  const eventType = event.eventType ?? "normal";
  const special = eventType !== "normal";
  return (
    <div
      data-event-card={event.id}
      data-event-date={event.date}
      data-world-x={event.x}
      data-world-y={event.y}
      data-card-content-type={contentType}
      data-event-type={eventType}
      data-card-media={videoUrl ? (liveVideo ? "live" : "video") : imageUrl ? "image" : "none"}
      onPointerDown={onPointerDown}
      style={{ left, top, width: event.width, height: event.height, transform: `scale(${visualScale})`, transformOrigin: "0 0", borderRadius: presentation.radius, borderColor: selected ? accent : tintedBorder, boxShadow, fontFamily: fontFamilies[presentation.fontFamily], backgroundColor: tintedBackground }}
      data-card-style={presentation.cardStyle}
      data-density={presentation.density}
      data-selected={selected ? "true" : "false"}
      className={`absolute z-[4] ${special ? "block" : "grid"} min-h-[150px] min-w-[260px] cursor-grab touch-none select-none overflow-hidden border transition-shadow ${mixed ? editorial ? "grid-cols-1 grid-rows-[43%_minmax(0,1fr)]" : outline ? "grid-cols-[33%_minmax(0,1fr)]" : "grid-cols-[38%_minmax(0,1fr)]" : "grid-cols-1"} ${dragging ? "cursor-grabbing opacity-95" : ""}`}
    >
      {special ? <>
        {eventType === "anniversary" && <AnniversaryCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "holiday" && <HolidayCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "deadline" && <DeadlineCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} onToggleDeadline={onToggleDeadline} />}
        {eventType === "countdown" && <CountdownCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
        {eventType === "milestone" && <MilestoneCard event={event} imageUrl={imageUrl} videoUrl={videoUrl} dark={dark} />}
      </> : <>
      {mixed && <div className="relative h-full min-h-0 overflow-hidden bg-muted">
        {videoUrl ? <CardVideo url={videoUrl} live={liveVideo} className="h-full w-full"/> : <img src={imageUrl} alt="" draggable={false} className="h-full w-full object-cover" />}
        {(photoCount > 1 || event.cardLayout === "multi-image") && <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-white">{photoCount > 1 ? `${photoCount} 张` : "多图片"}</span>}
        {videoUrl && <span data-card-media-badge={liveVideo ? "live" : "video"} className="absolute bg-rose-600/90 font-semibold tracking-wide text-white shadow-sm" style={{ ...mediaBadgeStyle, left: 8 / Math.max(0.1, visualScale), top: 8 / Math.max(0.1, visualScale) }}>{liveVideo ? "LIVE" : "视频"}</span>}
      </div>}
      {imageOnly && <>
        {videoUrl ? <CardVideo url={videoUrl} live={liveVideo} className="absolute inset-0 h-full w-full"/> : <img src={imageUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
        {videoUrl && <span data-card-media-badge={liveVideo ? "live" : "video"} className="absolute z-10 bg-rose-600/90 font-semibold tracking-wide text-white shadow-sm" style={{ ...mediaBadgeStyle, left: 8 / Math.max(0.1, visualScale), top: 8 / Math.max(0.1, visualScale) }}>{liveVideo ? "LIVE" : "视频"}</span>}
        <div className="absolute inset-x-0 bottom-0 bg-slate-950/80 px-3 py-2.5 text-white">
          <div className="mb-1 flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-medium text-white/75">{formatDate(event.date)}{event.mood && <span data-event-mood-badge={`${event.mood.id}:${event.mood.label}`} title={`心情：${event.mood.label}`} aria-label={`心情：${event.mood.label}`} className="grid h-5 w-5 place-items-center rounded-full bg-amber-100 text-[14px] leading-none ring-1 ring-amber-300/80">{event.mood.emoji}</span>}</span><span className="rounded px-1.5 py-0.5 text-[9px]" style={{ backgroundColor: accent }}>{event.category}</span></div>
          <h3 className={`line-clamp-2 font-semibold leading-snug tracking-tight ${compact ? "text-[13px]" : airy ? "text-[16px]" : "text-[15px]"}`}>{event.title}</h3>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/65"><span className="truncate">{event.tags.slice(0, 2).map((tag) => `#${tag}`).join(" ")}</span><span className="flex shrink-0 items-center gap-1">{photoCount > 1 && `${photoCount} 张`}<GripVertical className="h-3.5 w-3.5 opacity-60" /></span></div>
        </div>
      </>}
      {!imageOnly && <div data-card-copy className="h-full min-h-0 min-w-0 overflow-hidden"><NormalEventCardContent event={event} presentation={presentation} visualScale={visualScale} widthRatio={mixed ? editorial ? 1 : outline ? 0.67 : 0.62 : 1} heightRatio={mixed && editorial ? 0.57 : 1} accent={accent} dark={dark} onExpandPointerDown={(pointerEvent) => pointerEvent.stopPropagation()} /></div>}
      </>}
      {selected && showResizeHandles && onResizePointerDown && <>
        <button type="button" aria-label="调整宽度" onPointerDown={(e) => onResizePointerDown(e, "e")} className="absolute right-0 top-1/2 z-20 h-14 w-5 -translate-y-1/2 cursor-ew-resize rounded-l-full border-l-2 border-primary/70 bg-primary/20" />
        <button type="button" aria-label="调整高度" onPointerDown={(e) => onResizePointerDown(e, "s")} className="absolute bottom-0 left-1/2 z-20 h-5 w-14 -translate-x-1/2 cursor-ns-resize rounded-t-full border-t-2 border-primary/70 bg-primary/20" />
        <button type="button" aria-label="同时调整宽高" onPointerDown={(e) => onResizePointerDown(e, "se")} className="absolute bottom-0 right-0 z-30 h-8 w-8 cursor-nwse-resize rounded-tl-xl border-l-2 border-t-2 border-primary bg-card/80 shadow-sm" />
      </>}
    </div>
  );
}
