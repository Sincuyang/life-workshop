import { Capacitor, registerPlugin } from "@capacitor/core";
import { useEffect } from "react";

interface TimelineBars {
  setActive(options: { active: boolean; rgb?: number; fullscreen?: boolean }): Promise<void>;
}

const nativeBars = Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("TimelineBars")
  ? registerPlugin<TimelineBars>("TimelineBars") : undefined;

// The native cutout gutter can use a flat canvas colour, never an image or URL.
function edgeColor(canvas: HTMLElement | null) {
  const color = canvas && getComputedStyle(canvas).backgroundColor;
  const channels = color && /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  if (channels) return (+channels[1] << 16) | (+channels[2] << 8) | +channels[3];
  return document.documentElement.classList.contains("dark") ? 0x16181c : 0xf6f7f9;
}

/** Pass route eligibility only. Native window bounds decide when to hide the bars. */
export function useTimelineBars(active: boolean, fullscreen = false) {
  useEffect(() => {
    const bars = nativeBars;
    if (!bars || !active) return;
    const canvas = document.querySelector<HTMLElement>("[data-touch-timeline]");
    const sync = () => {
      void bars.setActive({ active: true, fullscreen, rgb: edgeColor(canvas) }).catch(() => {});
    };
    sync();
    const observer = new MutationObserver(sync);
    if (canvas) observer.observe(canvas, { attributes: true, attributeFilter: ["style"] });
    return () => {
      observer.disconnect();
    };
  }, [active, fullscreen]);
  useEffect(() => {
    if (!active || !nativeBars) return;
    return () => { void nativeBars.setActive({active: false}).catch(() => {}); };
  }, [active]);
}
