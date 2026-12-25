import type { PresentationRecord } from "./types";

export const presentationGradients: Record<PresentationRecord["theme"], string[]> = {
  rainbow: ["#ff3d6e", "#ff7a18", "#ffd43b", "#37d67a", "#18c8d9", "#3b82f6", "#7c5cff"],
  ocean: ["#1d4ed8", "#0284c7", "#06b6d4", "#10b981", "#14b8a6"],
  forest: ["#15803d", "#4d9a16", "#84cc16", "#eab308", "#f59e0b"],
  sunset: ["#e11d48", "#f43f5e", "#fb7185", "#f97316", "#fbbf24"],
  mono: ["#5f6670", "#7d858f", "#a0a7af", "#bec3c9", "#d5d8dc"],
};

export const canvasThemes: Record<PresentationRecord["theme"], { light: string; dark: string }> = {
  rainbow: { light: "#edf0f4", dark: "#0c0e12" },
  ocean: { light: "#e9f0f4", dark: "#0b1115" },
  forest: { light: "#edf1eb", dark: "#0d120e" },
  sunset: { light: "#f3ede9", dark: "#140f0d" },
  mono: { light: "#eff0f1", dark: "#101112" },
};

export const fontFamilies: Record<PresentationRecord["fontFamily"], string> = {
  sans: 'Inter, "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif',
  editorial: 'Georgia, "STSong", "Songti SC", "SimSun", serif',
  rounded: '"Trebuchet MS", "Microsoft YaHei UI", "PingFang SC", sans-serif',
};

export function builtInPresentations(now: string): PresentationRecord[] {
  return [
    { id: "preset_rainbow", name: "彩虹 · 清晰卡片", builtIn: true, theme: "rainbow", cardStyle: "elevated", accentColor: "#3568c9", fontFamily: "sans", density: "balanced", radius: 12, shadow: "soft", createdAt: now, updatedAt: now },
    { id: "preset_ocean", name: "海洋 · 轻盈描边", builtIn: true, theme: "ocean", cardStyle: "outline", accentColor: "#287c94", fontFamily: "sans", density: "balanced", radius: 10, shadow: "none", createdAt: now, updatedAt: now },
    { id: "preset_editorial", name: "森林 · 杂志画报", builtIn: true, theme: "forest", cardStyle: "editorial", accentColor: "#527456", fontFamily: "editorial", density: "airy", radius: 16, shadow: "strong", createdAt: now, updatedAt: now },
  ];
}
