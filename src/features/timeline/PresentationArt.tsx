import { useMemo } from "react";
import { usePhotoPalette } from "../../components/ArtDesk";
import { colorsFor, glyphs, usesDynamicNodeColors, type Art } from "../../lib/axisArt";
import { useAppStore } from "../../store";
import type { TimelineEvent } from "../../types";

export function useArtColors(art: Art | undefined, events: TimelineEvent[]) {
  const photo = useAppStore(s => art?.palette === 11 ? s.assetUrls[art.photo] : undefined);
  const sample = usePhotoPalette(photo);
  return useMemo(() => art && colorsFor(art, events.map(e => ({
    id: e.id, date: e.date, title: e.title, note: "", mood: e.mood?.valence, type: e.eventType || "normal",
  })), sample), [art, events, sample]);
}

// The hit targets remain in TimelineSvg. Only the visible marks change.
export function ArtMark({ art, event, color, ring, selected }: {
  art: Art; event: TimelineEvent; color?: string; ring?: boolean; selected?: boolean;
}) {
  const override = art.overrides[event.id];
  const node = { ...art.node, ...override };
  const fill = override?.fill ?? (usesDynamicNodeColors(art.palette) && color ? color : node.fill);
  const photo = useAppStore(s => s.assetUrls[node.asset || ""]);
  const radius = node.radius;
  return <g data-art-marker={node.marker} opacity={node.alpha / 100}
    style={{ filter: node.halo ? "drop-shadow(0 0 " + node.halo + "px " + fill + ")" : undefined }}>
    {selected && <circle r={radius + 3} fill="none" stroke={fill} strokeWidth={2}/>}
    {node.marker === 1 || node.marker === 2
      ? <rect x={-radius*.8} y={-radius*.8} width={1.6*radius} height={1.6*radius}
          transform={node.marker === 1 ? "rotate(45)" : undefined} fill={fill} stroke={node.border} strokeWidth={2}/>
      : <circle r={radius} fill={ring ? node.border : fill} stroke={ring ? fill : node.border} strokeWidth={2}/>}
    {photo ? <image href={photo} x={-radius} y={-radius} width={2*radius} height={2*radius} preserveAspectRatio="xMidYMid slice" style={{clipPath:"circle(49%)"}}/>
      : node.marker > 2 && <text y={radius*.4} textAnchor="middle" fontSize={radius*1.25} fill="white">{glyphs[node.marker]}</text>}
  </g>;
}
