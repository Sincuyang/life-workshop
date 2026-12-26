import { useEffect, useState } from "react";

const COARSE_POINTER_QUERY = "(pointer: coarse)";

export function useCoarsePointer(includeNarrow=false) {
  const query=includeNarrow?"(pointer: coarse), (max-width: 767px)":COARSE_POINTER_QUERY;
  const [coarse, setCoarse] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setCoarse(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return coarse;
}
