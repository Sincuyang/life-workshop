import { useMemo } from "react";
import { Track } from "../../components/ArtScene";
import { ArtMark, useArtColors } from "./PresentationArt";
import {EventNode} from "./TimelineSvg";
import {RoundDate} from "./RoundDate";
import {StudioLine,mainSkin} from "../../components/StudioLine";
import type { CameraState, TimelineEvent, PresentationRecord } from "../../types";
import { AXIS,dateToAxisX } from "./coords";
import { buildAdaptiveScale } from "./adaptiveScale";
import { presentationGradients } from "../../presentations";

/**
 * The visible time axis, ticks and calendar labels all live in one
 * screen-space SVG. They stay crisp at every zoom level and cannot be covered
 * by canvas cards. The gradient is rebuilt for the visible time interval so a
 * zoomed month still contains several complete rainbow transitions.
 */
export function TimelineScaleOverlay({
  events,selectedId,camera,
  viewport,
  presentation,
  thickness,
}: {
  events:TimelineEvent[];selectedId:string|null;camera: CameraState;
  viewport: { width: number; height: number };
  presentation: PresentationRecord;
  thickness: number;
}) {
  const art = presentation.display?.art;
  const colors = useArtColors(art, events);
  const dates = useMemo(() => events.map(event => dateToAxisX(event.date)), [events]);
  if (!viewport.width || !viewport.height) return null;
  const custom=mainSkin();
  const viewStartX = -camera.panX / camera.zoom;
  const viewEndX = (viewport.width - camera.panX) / camera.zoom;
  const scale = buildAdaptiveScale(camera.zoom, viewStartX, viewEndX);
  const axisScreenY = camera.panY + AXIS.y * camera.zoom;
  const worldAxisStart = camera.panX + AXIS.startX * camera.zoom;
  const worldAxisEnd = camera.panX + AXIS.endX * camera.zoom;
  const lineStart = Math.max(-thickness, worldAxisStart);
  const lineEnd = Math.min(viewport.width + thickness, worldAxisEnd);
  const fullAxisWidth = Math.max(1, (AXIS.endX - AXIS.startX) * camera.zoom);
  const visibleFraction = Math.max(0.001, (lineEnd - lineStart) / fullAxisWidth);
  const axisColor = presentation.display?.axis.color;
  const customColor = axisColor && /^#[0-9a-f]{6}$/i.test(axisColor) ? axisColor : "";
  const cycles = customColor ? 1 : visibleFraction >= 0.72 ? 1 : Math.min(4, Math.ceil(0.88 / visibleFraction));
  const palette = customColor ? [customColor] : presentationGradients[presentation.theme];
  const repeatedColors = Array.from({ length: cycles }, () => palette).flat();
  const gradientId = "screen-timeline-gradient";

  return <svg
    data-scale-mode={scale.mode}
    data-timeline-scale-overlay
    data-screen-gradient-cycles={cycles}
    className="pointer-events-none absolute inset-0 z-[28] h-full w-full overflow-hidden"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={lineStart} y1={axisScreenY} x2={lineEnd} y2={axisScreenY}>
        {colors ? colors.map(({color,at},i) => <stop key={i} data-axis-color={color} offset={at/100} stopColor={color}/>) : repeatedColors.map((color, index) => <stop
          key={`${presentation.theme}-${index}`}
          data-axis-color={color}
          offset={repeatedColors.length <= 1 ? 0 : index / (repeatedColors.length - 1)}
          stopColor={color}
        />)}
      </linearGradient>
    </defs>

    {lineEnd > lineStart && <>
      <line data-timeline-axis-visible x1={lineStart} y1={axisScreenY} x2={lineEnd} y2={axisScreenY} stroke="none" strokeWidth={thickness / camera.zoom} opacity="0" />
      {art ? <g data-screen-axis data-art-axis={art.theme}>
        <Track art={art} points={[{x:lineStart,y:axisScreenY},{x:lineEnd,y:axisScreenY}]} paint={`url(#${gradientId})`} track={0}/>
      </g> : custom?<StudioLine x={lineStart} y={axisScreenY} u={lineEnd} v={axisScreenY} s={{...custom,shape:"直线"}}/>:<line data-screen-axis x1={lineStart} y1={axisScreenY} x2={lineEnd} y2={axisScreenY} stroke={`url(#${gradientId})`} strokeWidth={thickness} strokeLinecap="round" />}
    </>}

    {scale.ticks.map((tick) => {
      const x = camera.panX + tick.x * camera.zoom;
      if (x < -20 || x > viewport.width + 20) return null;
      return <line
        key={`screen-tick-${tick.key}`}
        data-screen-tick={tick.key.split("-")[0]}
        x1={x}
        y1={axisScreenY - tick.length * (presentation.display?.axis.tickStyle === "minimal" ? 0.28 : presentation.display?.axis.tickStyle === "short" ? 0.58 : 1)}
        x2={x}
        y2={axisScreenY + tick.length * (presentation.display?.axis.tickStyle === "minimal" ? 0.28 : presentation.display?.axis.tickStyle === "short" ? 0.58 : 1)}
        stroke="hsl(var(--foreground))"
        strokeWidth={tick.width}
        strokeOpacity={Math.min(0.82, tick.opacity + 0.12)}
      />;
    })}

    {events.map((event,index)=>{
      const x=camera.panX+dates[index]*camera.zoom;
      if(x< -12||x>viewport.width+12)return null;
      const selected=event.id===selectedId;
      return <g key={event.id} transform={"translate("+x+" "+(axisScreenY-AXIS.y)+")"}>
        {art ? <g transform={"translate(0 " + AXIS.y + ")"}>
          <ArtMark art={art} event={event} selected={selected} color={colors?.[index % colors.length]?.color} ring={presentation.display?.axis.nodeStyle === "ring"}/>
        </g> : <EventNode event={event} nx={0} u={1} selected={selected} nodeStyle={presentation.display?.axis.nodeStyle}/>}
      </g>
    })}
    {scale.labels.map((label) => {
      const x = camera.panX + label.x * camera.zoom;
      const y = axisScreenY + label.offsetY;
      if (x < -100 || x > viewport.width + 100 || y < 8 || y > viewport.height - 8) return null;
      const fill = label.tone === "accent" ? "hsl(var(--primary))" : label.tone === "foreground" ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))";
      if (/[月日]$/.test(label.text)) return <g key={label.key} data-screen-scale-label={label.key.split("-")[0]}><RoundDate text={label.text} x={x} y={y} color={fill} size={label.fontSize} badge/></g>;
      return <text
        key={`screen-${label.key}`}
        data-screen-scale-label={label.key.split("-")[0]}
        x={x}
        y={y}
        textAnchor="middle"
        fill={fill}
        fontSize={label.fontSize}
        fontWeight={label.weight}
        opacity={label.opacity}
        style={{ paintOrder: "stroke", stroke: "hsl(var(--background))", strokeWidth: label.tone === "foreground" ? 3 : 2.4, strokeLinejoin: "round" }}
      >{label.text}</text>;
    })}
  </svg>;
}
