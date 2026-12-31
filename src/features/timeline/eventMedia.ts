import type { AssetRecord, TimelineEvent } from "../../types";

export function resolveEventMedia(event: TimelineEvent, assets: AssetRecord[], assetUrls: Record<string, string>, index?: ReadonlyMap<string, AssetRecord>) {
  if (event.contentType === "text") return { imageUrl: "", videoUrl: "" };
  const coverAsset = event.coverAssetId ? (index ? index.get(event.coverAssetId) : assets.find((asset) => asset.id === event.coverAssetId)) : undefined;
  if (coverAsset?.kind === "video") return { imageUrl: "", videoUrl: assetUrls[coverAsset.id] ?? "" };
  if (coverAsset?.kind === "image") return { imageUrl: assetUrls[coverAsset.id] ?? "", videoUrl: "" };
  return { imageUrl: event.mockImage ?? "", videoUrl: "" };
}
