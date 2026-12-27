import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { readExploreCatalog, readExploreStudioWorks, type ExploreStudioWork, type ExploreThemeView } from "../../lib/exploreRepository";

/** Read-only subscription. React/UI never writes Dexie directly for Explore. */
export function useExploreCatalog(workspaceId: string) {
  const [state, setState] = useState<{ themes: ExploreThemeView[]; loading: boolean; error: string }>({ themes: [], loading: true, error: "" });
  useEffect(() => {
    let live = true;
    setState({ themes: [], loading: true, error: "" });
    const subscription = liveQuery(() => readExploreCatalog(workspaceId)).subscribe({
      next: result => { if (live) setState({ themes: result.themes, loading: false, error: "" }); },
      error: error => { if (live) setState({ themes: [], loading: false, error: String(error instanceof Error ? error.message : error) }); },
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, [workspaceId]);
  return state;
}

export function useExploreStudioWorks(workspaceId: string) {
  const [works, setWorks] = useState<ExploreStudioWork[]>([]);
  useEffect(() => {
    let live = true;
    const subscription = liveQuery(() => readExploreStudioWorks(workspaceId)).subscribe({
      next: result => { if (live) setWorks(result); },
      error: () => { if (live) setWorks([]); },
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, [workspaceId]);
  return works;
}
