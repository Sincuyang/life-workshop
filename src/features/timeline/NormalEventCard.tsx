import { useMemo, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { EventLayoutMode, EventTypographySettings, PresentationRecord, TimelineEvent } from "../../types";
import { formatDate } from "../../lib/utils";
import { fontFamilies } from "../../presentations";

interface MeasuredLayout {
  mode: EventLayoutMode;
  titleSize: number;
  descriptionSize: number;
  titleLines: number;
  descriptionLines: number;
  descriptionClamped: boolean;
  padding: number;
  gap: number;
  horizontal: "left" | "center";
  vertical: "top" | "center" | "bottom";
  showDescription: boolean;
}

function measureLines(text: string, font: string, maxWidth: number, context: CanvasRenderingContext2D | null) {
  if (!text.trim()) return 0;
  if (!context) {
    const units = [...text].reduce((sum, character) => sum + (/[\u2e80-\uffff]/.test(character) ? 1 : 0.56), 0);
    return Math.max(1, Math.ceil((units * parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? "14")) / Math.max(1, maxWidth)));
  }
  context.font = font;
  const tokens = text.match(/[\u2e80-\uffff]|[A-Za-z0-9]+|\s+|./gu) ?? [text];
  let lines = 1;
  let current = "";
  for (const token of tokens) {
    const candidate = current + token;
    if (current && context.measureText(candidate).width > maxWidth) {
      lines += 1;
      current = token.trimStart();
    } else {
      current = candidate;
    }
  }
  return lines;
}

function chooseMode(title: string, description: string, width: number, height: number): EventLayoutMode {
  const titleLength = [...title.trim()].length;
  const descriptionLength = [...description.trim()].length;
  const smallCard = width < 125 || height < 76;
  if (width < 96) return titleLength <= 5 ? "typography" : "left";
  if (titleLength <= 5 && descriptionLength <= 12) return "typography";
  if (titleLength + descriptionLength <= 26 && !smallCard) return "center";
  if (titleLength + descriptionLength <= 68) return "balanced";
  return "left";
}

function computeLayout(event: TimelineEvent, presentation: PresentationRecord, screenWidth: number, screenHeight: number, settings: EventTypographySettings): MeasuredLayout {
  const mode = settings.mode && settings.mode !== "auto" ? settings.mode : chooseMode(event.title, event.description, screenWidth, screenHeight);
  const padding = Math.max(7, Math.min(18, Math.min(screenWidth, screenHeight) * 0.085));
  const innerWidth = Math.max(24, screenWidth - padding * 2);
  const innerHeight = Math.max(24, screenHeight - padding * 2);
  const context = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const family = fontFamilies[presentation.fontFamily];
  const sizeFactor = settings.fontSize === "small" ? 0.82 : settings.fontSize === "large" ? 1.2 : settings.fontSize === "medium" ? 1 : 1;
  const dimensionFactor = Math.max(0.82, Math.min(1.3, Math.min(screenWidth / 150, screenHeight / 96)));
  const ranges: Record<EventLayoutMode, [number, number]> = {
    auto: [15, 27],
    typography: [20, 40],
    center: [16, 33],
    balanced: [15, 27],
    left: [14, 23],
  };
  const [minFont, maxFont] = ranges[mode];
  const minimum = Math.max(12, Math.round(minFont * Math.max(0.86, sizeFactor) * Math.min(1.08, dimensionFactor)));
  const maximum = Math.max(minimum, Math.round(maxFont * sizeFactor * dimensionFactor));
  const schemeShowDescription = presentation.display?.content.showDescription !== false;
  const schemeShowDate = presentation.display?.content.showDate !== false;
  const hasDescription = schemeShowDescription && settings.showDescription !== false && Boolean(event.description.trim()) && mode !== "typography" && (settings.showDescription === true || screenWidth >= 96);
  const reserveMeta = (schemeShowDate && settings.showDate !== false || Boolean(event.mood) ? 17 : 0) + 13;
  const bodyHeight = Math.max(18, innerHeight - reserveMeta);
  const maxTitleLines = mode === "typography" ? 1 : mode === "center" ? 2 : 3;
  let found = false;
  let selected = { titleSize: minimum, descriptionSize: 11, titleLines: 1, descriptionLines: 0, descriptionClamped: hasDescription };

  for (let titleSize = maximum; titleSize >= minimum; titleSize -= 1) {
    const titleFont = `650 ${titleSize}px ${family}`;
    const titleLines = measureLines(event.title, titleFont, innerWidth, context);
    if (titleLines > maxTitleLines) continue;
    const titleHeight = titleLines * titleSize * 1.14;
    const descriptionSize = Math.max(10.5, Math.min(16, titleSize * (mode === "typography" ? 0.52 : 0.58)));
    const descriptionFont = `500 ${descriptionSize}px ${family}`;
    const requiredDescriptionLines = hasDescription ? measureLines(event.description, descriptionFont, innerWidth, context) : 0;
    const gap = hasDescription ? Math.max(3, Math.min(8, titleSize * 0.25)) : 0;
    const availableDescriptionHeight = Math.max(0, bodyHeight - titleHeight - gap);
    const fittedDescriptionLines = Math.floor(availableDescriptionHeight / (descriptionSize * 1.42));
    if (hasDescription && fittedDescriptionLines < 1) continue;
    const descriptionLines = Math.min(requiredDescriptionLines, fittedDescriptionLines);
    selected = { titleSize, descriptionSize, titleLines, descriptionLines, descriptionClamped: requiredDescriptionLines > fittedDescriptionLines };
    found = true;
    break;
  }

  if (!found || selected.descriptionClamped) {
    const font = `650 ${selected.titleSize}px ${family}`;
    selected.titleLines = Math.min(maxTitleLines, measureLines(event.title, font, innerWidth, context));
  }
  const horizontal = settings.horizontalAlign === "left" ? "left" : settings.horizontalAlign === "center" ? "center" : mode === "left" || mode === "balanced" ? (mode === "balanced" && [...event.title].length <= 12 ? "center" : "left") : "center";
  const vertical = settings.verticalAlign === "top" ? "top" : settings.verticalAlign === "bottom" ? "bottom" : settings.verticalAlign === "center" ? "center" : mode === "typography" || mode === "center" ? "center" : mode === "balanced" ? "center" : "top";
  return { mode, ...selected, padding, gap: hasDescription ? Math.max(3, Math.min(8, selected.titleSize * 0.25)) : 0, horizontal, vertical, showDescription: hasDescription };
}

function clampStyle(lines: number): CSSProperties {
  return { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: Math.max(1, lines), overflow: "hidden" };
}

export function NormalEventCardContent({ event, presentation, visualScale, widthRatio, heightRatio, accent, dark, onExpandPointerDown }: { event: TimelineEvent; presentation: PresentationRecord; visualScale: number; widthRatio: number; heightRatio: number; accent: string; dark: boolean; onExpandPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void }) {
  const [expanded, setExpanded] = useState(false);
  const settings = event.typography ?? {};
  const schemeShowDate = presentation.display?.content.showDate !== false;
  const screenWidth = event.width * visualScale * widthRatio;
  const screenHeight = event.height * visualScale * heightRatio;
  const layout = useMemo(() => computeLayout(event, presentation, screenWidth, screenHeight, settings), [event.title, event.description, event.width, event.height, event.mood?.id, settings.mode, settings.fontSize, settings.horizontalAlign, settings.verticalAlign, settings.showDescription, settings.showDate, presentation.fontFamily, presentation.display?.content.showDate, presentation.display?.content.showDescription, screenWidth, screenHeight, heightRatio]);
  const px = (value: number) => `${value / Math.max(0.01, visualScale)}px`;
  const justify = layout.vertical === "top" ? "flex-start" : layout.vertical === "bottom" ? "flex-end" : "center";
  const alignItems = layout.horizontal === "center" ? "center" : "flex-start";
  const textAlign = layout.horizontal === "center" ? "center" : "left";
  const compactMeta = screenWidth < 156;
  const textBudget = Math.max(36, screenWidth - 2 * layout.padding);
  const fitSize = Math.floor(textBudget / Math.max(1, Math.min(6, Array.from(event.title).length)));
  const displaySize = Math.min(layout.titleSize, Math.max(13,fitSize), settings.fontSize === "large" ? 32 : settings.fontSize === "small" ? 18 : 25);
  const tiny = screenHeight < 95 || screenWidth < 95;
  const titlePixels = tiny ? Math.min(15,displaySize,Math.max(11,Math.floor((screenWidth-11)/Math.min(4,Array.from(event.title).length||1)))) : displaySize;
  const shortDate = event.date.slice(5).replace("-", " / ");
  return <div data-normal-smart-layout={layout.mode} data-title-size={titlePixels} className="relative flex h-full min-h-0 w-full flex-col overflow-hidden" style={{ padding: px(tiny ? 5 : layout.padding), justifyContent: justify, alignItems, textAlign, color: dark ? "hsl(var(--foreground))" : "#222936" }}>
    {((schemeShowDate && settings.showDate !== false) || event.mood) && <div className="flex w-full shrink-0 items-center justify-between gap-2 whitespace-nowrap" style={{ fontSize: px(compactMeta ? 9 : 10.5), marginBottom: px(3) }}>
      <span className="flex items-center gap-1.5 font-semibold tabular-nums" style={{ color: accent }}>
        {schemeShowDate && settings.showDate !== false && <>{compactMeta && <span aria-hidden="true">{tiny ? shortDate : event.date.replace(/-/g, ".")}</span>}<span className={compactMeta ? "sr-only" : undefined}>{formatDate(event.date)}</span></>}
        {event.mood && <span data-event-mood-badge={`${event.mood.id}:${event.mood.label}`} title={`心情：${event.mood.label}`} aria-label={`心情：${event.mood.label}`} className="inline-grid place-items-center rounded-full bg-amber-100 shadow-sm shadow-amber-200/60 ring-1 ring-amber-300/70 dark:bg-amber-300/20 dark:ring-amber-300/35" style={{ width: px(compactMeta ? 17 : 19), height: px(compactMeta ? 17 : 19), fontSize: px(compactMeta ? 13 : 15), lineHeight: 1 }}>{event.mood.emoji}</span>}
      </span>
      {!compactMeta && <span className="rounded-full px-1.5 py-0.5 text-[.86em]" style={{ color: accent, backgroundColor: `${accent}18` }}>{event.category}</span>}
    </div>}
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden" style={{ justifyContent: justify, alignItems, gap: px(layout.gap) }}>
      <h3 data-smart-title className="w-full font-semibold tracking-tight" style={{ fontSize: px(tiny ? Math.min(15, displaySize) : displaySize), lineHeight: 1.14, letterSpacing: layout.mode === "typography" ? "-.035em" : "-.015em", ...clampStyle(tiny ? (screenHeight < 54 ? 1 : 2) : layout.titleLines) }}>{event.title}</h3>
      {!tiny && layout.showDescription && <p data-smart-description className="w-full text-muted-foreground" style={{ fontSize: px(Math.min(screenWidth < 165 ? 12 : 14,layout.descriptionSize)), lineHeight: 1.42, ...clampStyle(layout.descriptionLines) }}>{event.description}</p>}
    </div>
    {!tiny && <div className="flex w-full shrink-0 items-center justify-between gap-2" style={{ fontSize: px(11), marginTop: px(3), color: "hsl(var(--muted-foreground))" }}><span className="min-w-0 truncate">{event.tags.slice(0, 3).map((tag) => `#${tag}`).join(" ")}</span>{layout.descriptionClamped && <button type="button" data-expand-normal-card onPointerDown={onExpandPointerDown} onClick={(clickEvent) => { clickEvent.stopPropagation(); setExpanded(true); }} className="shrink-0 rounded border bg-card/80 px-1.5 py-0.5 font-medium text-foreground">展开全文</button>}</div>}
    {expanded && <div data-expanded-normal-card className="absolute inset-0 z-20 flex flex-col bg-card p-3 text-left" style={{ color: "hsl(var(--foreground))" }} onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}><div className="mb-1 flex items-center justify-between gap-2"><strong className="min-w-0 truncate" style={{ fontSize: px(15) }}>{event.title}</strong><button type="button" onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()} onClick={(clickEvent) => { clickEvent.stopPropagation(); setExpanded(false); }} className="shrink-0 rounded border px-2 py-0.5 text-[10px]">收起</button></div><div className="scrollbar-thin min-h-0 flex-1 overflow-auto text-muted-foreground" style={{ fontSize: px(12), lineHeight: 1.55 }}>{event.description}</div></div>}
  </div>;
}
