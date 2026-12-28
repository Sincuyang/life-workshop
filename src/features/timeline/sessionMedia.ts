import { useEffect, useMemo, useState } from "react";
import type { AssetRecord } from "../../types";
import { currentUrls, readPlaybackBlobs, type Library } from "./sessionSource";

const stamp = (asset: AssetRecord & {byteRevision?: number}) =>
  JSON.stringify([asset.id,asset.byteRevision ?? asset.updatedAt ?? asset.createdAt]);

// Browser URLs can be replaced by an unrelated store refresh. Track failures
// by revision instead, and never revoke URLs owned by another consumer.
export function mediaKeys(assets: AssetRecord[], urls:Record<string,string>) {
  const keys = new Map<string,string>();
  for (const a of assets) if (urls[a.id]) keys.set(urls[a.id],stamp(a));
  return keys;
}

export function useSessionMedia(library: Library | null | undefined, assets:AssetRecord[],
  urls:Record<string,string>, ids: readonly string[]) {
  const cached = useMemo(()=>currentUrls(library,assets,urls),[library,assets,urls]);
  const request = useMemo(()=>{
    if (!library || !ids.length) return "";
    const wanted = new Set(ids);
    const missing = library.shelf.originals.filter(a=>wanted.has(a.id) && !cached[a.id] &&
      (a.kind==="image" || a.kind==="video")).map(stamp);
    return missing.length ? JSON.stringify([library.input.space, missing, library.rules]) : "";
  },[cached,library,ids]);
  const [local,set] = useState<{key:string;urls:Record<string,string>}>();
  useEffect(()=>{
    if (!request) { set(undefined); return; }
    let closed=false;
    const borrowed: Record<string,string> = Object.create(null);
    const [space, keys, rules] = JSON.parse(request) as [string,string[],Library["rules"]];
    void readPlaybackBlobs(space,keys,rules).then(rows=>{
      if (closed) return;
      for (const row of rows) if (row?.blob) borrowed[row.id]=URL.createObjectURL(row.blob);
      set({key:request,urls:borrowed});
    }).catch(()=>{ if (!closed) set({key:request,urls:{}}); });
    return ()=>{
      closed=true;
      Object.values(borrowed).forEach(url=>URL.revokeObjectURL(url));
    };
  },[request]);
  return useMemo(()=>local?.key===request ? {...cached,...local.urls} : cached,[local,request,cached]);
}