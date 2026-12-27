import type { AssetRecord, TimelineEvent } from "../types";
import { specialEventTypeMeta } from "../features/timeline/specialEvents";
import { resolveEventMedia } from "../features/timeline/eventMedia";

export const libraryTabs = {
  all: "全部", image: "照片", video: "视频", diary: "日记", event: "事件",
  document: "文档", attachment: "附件",
};
export type LibraryTab = keyof typeof libraryTabs;

export function fileEntry(asset: AssetRecord, urls: Record<string, string>) {
  return {
    key: "asset:" + asset.id, title: asset.name, date: asset.createdAt.slice(0, 10),
    created: asset.createdAt, category: asset.category || "未分类", tags: asset.tags ?? [],
    kind: asset.kind, label: libraryTabs[asset.kind], asset, event: undefined,
    image: asset.kind === "image" ? urls[asset.id] : "",
    video: asset.kind === "video" ? urls[asset.id] : "",
  };
}

export function recordEntry(event: TimelineEvent, assets: AssetRecord[], urls: Record<string, string>) {
  const { imageUrl, videoUrl } = resolveEventMedia(event, assets, urls);
  const normal = !event.eventType || event.eventType === "normal";
  return {
    key: "event:" + event.id, title: event.title, date: event.date, created: event.createdAt,
    category: event.category || "未分类", tags: event.tags ?? [],
    kind: normal ? "diary" : "event", label: normal ? "日记 · 普通记录" : specialEventTypeMeta[event.eventType!]?.label ?? "事件",
    asset: undefined, event, image: imageUrl, video: videoUrl,
  } as const;
}

export type LibraryEntry = ReturnType<typeof fileEntry> | ReturnType<typeof recordEntry>;
