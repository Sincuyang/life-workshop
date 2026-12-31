import { useCallback, useEffect, useRef, useState } from "react";
import { useViewChange } from "../components/useViewChange";
import { Images, Library, FolderInput, Route } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AssetLibraryPage, confirmClearLibrarySelection } from "./AssetLibraryPage";
import { useAppStore } from "../store";
import { AlbumPanel } from "../features/albums/AlbumPanel";
import { ImportPanel } from "../features/media/ImportPanel";
import { readPendingImports } from "../lib/memory/import/queue";

const sections = [
  { id:"all", title:"全部资料", Icon:Library },
  { id:"albums", title:"相册与时间线", Icon:Images },
  { id:"import", title:"导入整理", Icon:FolderInput },
] as const;
type Section = typeof sections[number]["id"];

export function MemoryLibraryPage() {
  const [params, setParams] = useSearchParams();
  const page = params.get("section");
  const active = page === "albums" || page === "import" ? page : "all";
  const sectionContent = useViewChange(active);
  const [initial, setInitial] = useState<string[]>([]);
  const workspace = useAppStore(s => s.activeWorkspaceId);
  // ImportPanel owns per-file progress. The tab reminder only needs the settled queue.
  const progress = useAppStore(s => s.importing ? null : s.importProgress);
  const busy = useAppStore(s => s.importing);
  const [pending,setPending] = useState(() => readPendingImports().length);
  const previous = useRef(busy);
  const selectedCount = useRef(0);
  const setSelectedCount = useCallback((count: number) => { selectedCount.current = count; }, []);
  function canLeave() {
    return active !== "all" || confirmClearLibrarySelection(selectedCount.current, "切换视图");
  }
  function go(tab: Section, ids: string[] = []) {
    if (!canLeave()) return;
    setInitial(ids);
    const next = new URLSearchParams(params);
    if (tab === "all") next.delete("section");
    else next.set("section",tab);
    setParams(next);
  }
  useEffect(() => {
    if (!busy) setPending(readPendingImports().length);
  }, [busy,progress]);
  useEffect(() => {
    // The original Library upload also uses the shared queue. Display the
    // per-file result and actions even if it completed in the first tick.
    const started = busy && !previous.current;
    previous.current = busy;
    if (active === "all" && started && !selectedCount.current) {
      const next = new URLSearchParams(params);
      next.set("section","import");
      setParams(next, {replace:true});
    }
  },[active,params,busy,setParams]);

  return <div className="flex h-full min-h-0 min-w-0 flex-col bg-background">
    <nav aria-label="资料库视图" className="flex shrink-0 border-b bg-card px-1 sm:gap-4 sm:px-6">
      {sections.map(({id,title,Icon}) => <button key={id} type="button" data-memory-section={id}
        className={`flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 border-b-2 px-1 text-xs font-medium transition-colors sm:flex-none sm:gap-2 sm:px-3 sm:text-sm ${active === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        aria-current={active===id ? "page" : undefined} onClick={()=>{if(active!==id) go(id);}}>
        <Icon size={17} className="hidden sm:block"/>{title}
        {id==="import" && (busy || pending>0) && <span className="rounded-full bg-accent px-1.5 text-xs text-primary">{busy ? "…" : pending}</span>}
      </button>)}
      <Link data-library-story onClick={e=>{
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !canLeave()) e.preventDefault();
      }} to="/timeline?memory=1" className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 border-b-2 border-transparent text-xs font-medium text-muted-foreground hover:text-foreground sm:flex-none sm:gap-2 sm:px-3 sm:text-sm">
        <Route size={17} className="hidden sm:inline"/>记忆时间线
      </Link>
    </nav>
    <div ref={sectionContent} className="min-h-0 min-w-0 flex-1">
      {active==="all" ? <AssetLibraryPage onSelectionChange={setSelectedCount}/> : active==="albums"
        ? <AlbumPanel key={workspace} initialAssetIds={initial} onClose={()=>go(initial.length?"import":"all")}/>
        : <ImportPanel key={workspace} onAlbum={ids=>go("albums",ids)} onReminderChange={()=>setPending(readPendingImports().length)}/>}
    </div>
  </div>;
}
