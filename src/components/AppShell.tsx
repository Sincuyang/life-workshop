import { useShallow } from "zustand/react/shallow";
import { listenEventChanges } from "../lib/eventDecisions";
import { hiddenEvent } from "../lib/eventPolicy";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, Database, Folder, FolderCog, Layers, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, X } from "lucide-react";
import { useAppStore } from "../store";
import { MOBILE_NAV_MODULES, NAV_MODULES, PRIMARY_NAV_MODULES, moduleForPath } from "../modules/registry";
import { Button } from "./ui/button";
import { EventDialog } from "./EventDialog";
import { WorkspaceManagerDialog } from "./WorkspaceManagerDialog";
import { useCoarsePointer } from "../lib/useCoarsePointer";
import { useHomeNavigation } from "./homeNavigation";
import "./mobileNavigation.css";
import { NavigationGlyph } from "./NavigationGlyph";
import "./interface.css";
import "./surfaceMotion.css";
import { useViewChange } from "./useViewChange";
import { Reminders } from "../features/reminders/Reminders";
import { DockTarget, TimelineDock, useLandscapeTimeline } from "../features/timeline/TimelineDock";
import { ContentOnly, EnterContent, useTimelineFocus } from "../features/timeline/TimelineFocus";
import { useTimelineBars } from "../lib/useTimelineBars";

function SettingsLink({ active, collapsed, close }: { active: boolean; collapsed?: boolean; close?: () => void }) {
  const { route, title, icon: Icon } = moduleForPath("/settings")!;
  return <Link to={route} onClick={close} aria-label={title} title={collapsed ? title : undefined}
    aria-current={active ? "location" : undefined}
    className={`flex min-h-11 items-center gap-3 rounded-lg text-sm font-medium ${collapsed ? "justify-center" : "px-3"} ${active ? "bg-accent text-accent-foreground" : "hover:bg-secondary"}`}>
    <NavigationGlyph name="settings" fallback={Icon}/>
    {!collapsed && <>{title}<span className="ml-auto text-xs font-normal text-muted-foreground">同步与备份</span></>}
  </Link>;
}

export function AppShell() {
  const location = useLocation();
  const pageSurface = useViewChange(location.pathname, "page");
  const navigate = useNavigate();
  const touchUi = useCoarsePointer();
  const mobileShell = useCoarsePointer(true);
  const mobileHome = mobileShell && location.pathname === "/";
  const mobileJournal = mobileShell && location.pathname === "/journal";
  const params = new URLSearchParams(location.search);
  const timeline = location.pathname === "/timeline" && params.get("memory") !== "1";
  const docked = timeline && mobileShell;
  const desktopLandscape = useLandscapeTimeline(timeline && !mobileShell);
  const focus = useTimelineFocus(location.key, timeline);
  useTimelineBars(timeline && mobileShell, focus.active);
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const homeNavigation = useHomeNavigation(mobileHome && !mobileNavOpen, () => setMobileNavOpen(true));
  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
  const [sidebarPreference, setDesktopCollapsed] = useState(() => localStorage.getItem("lifeWorkshop.sidebarCollapsed"));
  const [
    theme, setTheme, openCreateEvent, allEvents, assets, workspaces, collections,
    activeWorkspaceId, activeCollectionId, setActiveWorkspace, setActiveCollection,
    timelineOrientation,
  ] = useAppStore(useShallow(s => [
    s.theme, s.setTheme, s.openCreateEvent, s.events, s.assets, s.workspaces, s.collections,
    s.activeWorkspaceId, s.activeCollectionId, s.setActiveWorkspace, s.setActiveCollection,
    s.timelineOrientation,
  ] as const));
  useEffect(()=>listenEventChanges(rows=>{
    const incoming=new Map(rows.map(r=>[r.id,r]));
    useAppStore.setState(({events})=>({events:events.map(item=>{
      const row=incoming.get(item.id);
      return row && row.collectionId===item.collectionId && row.workspaceId===item.workspaceId &&
        row.updatedAt>=item.updatedAt ? row : item;
    })}));
  }),[]);
  const events = allEvents.filter(e=>!hiddenEvent(e));
  const desktopCanvas = !touchUi && location.pathname === "/timeline" && timelineOrientation === "horizontal";
  const desktopCollapsed = sidebarPreference === null ? desktopCanvas : sidebarPreference === "true";
  const page = moduleForPath(location.pathname) ?? moduleForPath("/")!;
  const activeWorkspace = workspaces.find((item) => item.id === activeWorkspaceId) ?? workspaces[0];
  const activeCollections = collections.filter((item) => item.workspaceId === activeWorkspace?.id);
  const aggregate = location.pathname === "/timeline" && new URLSearchParams(location.search).get("columns") === "all";
  const columnIds = new Set(activeCollections.map(c => c.id));
  const combined = events.filter(e => columnIds.has(e.collectionId ?? "") && (!e.workspaceId || e.workspaceId === activeWorkspaceId));
  const activeEvents = aggregate ? combined : events.filter(event => event.collectionId === activeCollectionId);
  function openColumns(id?: string) {
    if (id) void setActiveCollection(id);
    else useAppStore.getState().selectEvent(null);
    navigate(id ? "/timeline" : "/timeline?columns=all");
    setMobileNavOpen(false);
    setManagerOpen(false);
  }
  function openManagedColumn(id?: string) {
    if (!id || aggregate) return openColumns(id);
    void setActiveCollection(id);
    setManagerOpen(false);
  }
  const allColumns = <button type="button" data-all-columns aria-pressed={aggregate}
    onClick={() => openColumns()}
    className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-xs font-medium hover:bg-secondary aria-pressed:bg-accent aria-pressed:text-accent-foreground">
    <Layers size={15}/>全部栏目<span className="ml-auto opacity-70">{combined.length}</span>
  </button>;
  const toggleDesktopSidebar = () => {
    const next = String(!desktopCollapsed);
    localStorage.setItem("lifeWorkshop.sidebarCollapsed", next);
    setDesktopCollapsed(next);
  };
  const settingsActive = page.id === "settings" || Boolean(page.settingsGroup);
  function backToSettings() {
    if (location.state?.fromSettings && window.history.state?.idx > 0) navigate(-1);
    else navigate("/settings", { replace: true });
  }
  const desktopLinks = NAV_MODULES.map((module) => ({
    id: module.id,
    to: module.route,
    label: module.nav.label,
    icon: module.icon,
    end: module.nav.end,
    count: module.nav.count === "events" ? activeEvents.length : module.nav.count === "assets" ? assets.length : undefined,
  })).filter(link => link.to !== "/settings");
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMobileNavOpen(false);
        navigate("/search?focus=1");
      } else if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [navigate]);
  const primaryNavigation = (
      <nav data-mobile-bottom-nav className={`fixed inset-x-0 bottom-0 z-40 grid h-[calc(52px+env(safe-area-inset-bottom))] grid-flow-col auto-cols-fr border-t bg-card/97 pb-[env(safe-area-inset-bottom)] backdrop-blur-md ${touchUi ? "" : "md:hidden"}`} aria-label="手机底部导航">
        {PRIMARY_NAV_MODULES.map((module) => {
          if (module.id === "library") return null;
          const Icon = module.icon;
          const active = location.pathname === module.route;
          const openMenu = mobileHome && module.id === "home";
          const to = module.id === "timeline" ? module.route+"?mode=showcase" : module.route;
          return <button key={module.id} type="button" aria-current={active ? "page" : undefined}
            data-mobile-bottom-item={module.route} aria-label={openMenu ? "首页，打开导航" : module.id==="timeline" ? "时间线，进入展示模式" : undefined}
            aria-expanded={openMenu ? mobileNavOpen : undefined}
            onClick={() => openMenu ? setMobileNavOpen(true) : navigate(to)}
            className={`flex flex-col items-center justify-center gap-1 text-xs ${active ? "font-semibold text-primary" : "text-muted-foreground"}`}>
            <NavigationGlyph name={module.id} fallback={Icon}/><span>{module.nav.label}</span>
          </button>;
        })}
        {docked && <button type="button" data-mobile-menu aria-label="打开导航" onClick={()=>setMobileNavOpen(true)}><Menu size={18}/>菜单</button>}
      </nav>
  );
  return (
    <div className="app-shell flex h-full min-h-0 bg-background" data-touch-ui={touchUi ? "true" : undefined}
      data-content-only={focus.active || undefined}
      data-timeline-rail={docked ? (params.get("mode") === "showcase" ? "showcase" : timelineOrientation) : undefined}
      data-timeline-nav={mobileShell && location.pathname === "/timeline" || undefined}>
      <aside data-desktop-sidebar data-collapsed={desktopCollapsed ? "true" : "false"} className={`${touchUi ? "hidden" : "hidden md:flex"} shrink-0 flex-col overflow-hidden border-r bg-card transition-[width] duration-200 ${desktopCollapsed ? "w-[68px]" : "w-56"}`}>
        <div className={`flex h-16 shrink-0 items-center ${desktopCollapsed ? "justify-center px-2" : "justify-between px-5"}`}>
          {!desktopCollapsed && <div className="flex min-w-0 items-center gap-3"><img src="/pwa/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl border object-cover"/><div className="min-w-0"><strong className="block truncate text-base font-semibold">人生工坊</strong><span className="text-xs text-muted-foreground">Life Workshop</span></div></div>}
          <button type="button" data-toggle-desktop-sidebar onClick={toggleDesktopSidebar} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title={desktopCollapsed ? "展开侧边栏" : "收起侧边栏"} aria-label={desktopCollapsed ? "展开侧边栏" : "收起侧边栏"}>{desktopCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {desktopCollapsed ? <div className="border-b p-2"><button title="管理工作空间与栏目" onClick={() => setManagerOpen(true)} className="grid h-10 w-full place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><FolderCog className="h-4 w-4" /></button></div> : <div className="border-b p-3">
          <div className="mb-2 flex items-center gap-1.5"><select aria-label="当前工作空间" value={activeWorkspaceId} onChange={(e) => { void setActiveWorkspace(e.target.value); navigate("/timeline"); }} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs font-medium outline-none">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select><button onClick={() => setManagerOpen(true)} title="管理工作空间与栏目" className="grid h-9 w-8 place-items-center rounded-lg border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"><FolderCog className="h-3.5 w-3.5" /></button></div>
          <div className="max-h-[28dvh] space-y-1 overflow-y-auto">{allColumns}{activeCollections.map((collection) => <button key={collection.id} data-collection-id={collection.id} onClick={() => openColumns(collection.id)} className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-xs ${!aggregate && collection.id === activeCollectionId ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><Folder className="h-3.5 w-3.5" /><span className="truncate">{collection.name}</span><span className="ml-auto text-xs opacity-70">{events.filter((event) => event.collectionId === collection.id).length}</span></button>)}</div>
        </div>}
        <nav className={`flex-1 space-y-0.5 ${desktopCollapsed ? "p-2" : "p-3"}`}>

          {desktopLinks.map((link) => { const Icon = link.icon; return <NavLink key={link.to} to={link.to} end={link.end} aria-label={link.label} title={desktopCollapsed ? link.label : undefined} className={({ isActive }) => `flex h-10 items-center rounded-lg text-sm font-medium transition-colors ${desktopCollapsed ? "justify-center px-0" : "gap-3 px-3"} ${isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}><NavigationGlyph name={link.id} fallback={Icon}/>{!desktopCollapsed && <><span>{link.label}</span>{link.count !== undefined && <span className="ml-auto px-1.5 py-0.5 text-xs">{link.count}</span>}</>}</NavLink>; })}
        </nav>
        </div>
        <div className="shrink-0 border-t p-2">
          <SettingsLink active={settingsActive} collapsed={desktopCollapsed}/>
          {!desktopCollapsed && <div className="flex items-center gap-2 px-3 py-1 text-xs text-muted-foreground"><Database size={14}/>自动保存到本机</div>}
        </div>
      </aside>
      <div data-workspace-body className={`flex min-w-0 flex-1 flex-col ${docked ? "" : touchUi ? "pb-[calc(52px+env(safe-area-inset-bottom))]" : "pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-0"}`}>
        {!mobileHome && !mobileJournal && !docked && <header className={`${desktopCanvas ? "md:hidden" : ""} flex shrink-0 items-center justify-between gap-4 border-b bg-card ${touchUi ? "h-12 px-3" : "h-16 px-4 md:px-6"}`}>
          <div className="flex min-w-0 items-center gap-2">{page.settingsGroup ?
            <button aria-label="返回设置" onClick={backToSettings} className="flex h-11 shrink-0 items-center gap-1 pr-2 text-sm font-medium text-primary"><ChevronLeft size={18}/>设置</button> :
            <Button variant="ghost" size="icon" className={`shrink-0 ${touchUi ? "" : "md:hidden"}`} data-mobile-menu aria-label="打开导航" onClick={() => setMobileNavOpen(true)} title="打开导航"><Menu className="h-5 w-5" /></Button>}<div className="min-w-0"><h1 className={`truncate text-lg font-semibold ${touchUi ? "" : "md:text-xl"}`}>{aggregate ? "全部栏目" : page.title}</h1><p className={`${touchUi ? "hidden" : "hidden lg:block"} truncate text-xs leading-5 text-muted-foreground`}>{page.subtitle}</p></div></div>
          {!settingsActive && <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {!mobileShell && <>
              <button onClick={() => navigate("/search?focus=1")} className="flex h-9 w-36 lg:w-48 items-center gap-2 rounded-xl bg-muted px-3 text-xs text-muted-foreground hover:bg-secondary"><Search className="h-3.5 w-3.5" /><span className="flex-1 text-left">全局搜索</span><kbd className="rounded border bg-card px-1.5 py-0.5 text-xs">Ctrl K</kbd></button>
              <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="切换主题" title="切换主题">{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
            </>}
            {location.pathname !== "/" && location.pathname !== "/journal" && !(touchUi && page.id === "timeline" && !new URLSearchParams(location.search).has("memory")) && <Button aria-label="新建事件" onClick={openCreateEvent} className="h-9 px-3 md:px-4"><Plus className="h-4 w-4" /><span className={touchUi ? "hidden" : "hidden sm:inline"}>新建事件</span></Button>}
          </div>}
        </header>}
        <div ref={pageSurface} className="app-page min-h-0 flex-1 overflow-hidden" {...homeNavigation}>
          <ContentOnly.Provider value={focus.active}>
            <EnterContent.Provider value={desktopLandscape ? focus.enter : undefined}>
              <DockTarget.Provider value={docked ? dock : null}>
                <Outlet context={mobileJournal ? {openNavigation: () => setMobileNavOpen(true)} : undefined}/>
              </DockTarget.Provider>
            </EnterContent.Provider>
          </ContentOnly.Provider>
        </div>
      </div>
      <EventDialog />
      <Reminders />
      <WorkspaceManagerDialog openColumns={openManagedColumn} aggregate={aggregate} open={managerOpen} onOpenChange={setManagerOpen} />
      {docked ? <EnterContent.Provider value={focus.enter}>
        <TimelineDock mount={setDock}>{primaryNavigation}</TimelineDock>
      </EnterContent.Provider> : primaryNavigation}
      {mobileNavOpen && <div className={`fixed inset-0 z-50 bg-slate-950/50 ${touchUi ? "" : "md:hidden"}`} data-mobile-nav onClick={() => setMobileNavOpen(false)}>
        <aside className="flex h-full w-[82vw] max-w-[310px] flex-col bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="flex h-16 shrink-0 items-center justify-between border-b px-4"><div className="flex items-center gap-3"><img src="/pwa/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl border object-cover"/><div><strong className="block text-sm">人生工坊</strong><span className="text-xs text-muted-foreground">移动工作空间</span></div></div><Button variant="ghost" size="icon" data-mobile-close aria-label="关闭导航" onClick={() => setMobileNavOpen(false)}><X className="h-4 w-4" /></Button></div>
          <div className="mobile-nav-shortcuts">
            <Link to="/search?focus=1" onClick={()=>setMobileNavOpen(false)} className="flex min-h-11 flex-1 items-center gap-2 rounded-xl bg-muted px-3 text-sm">
              <Search size={17}/>全局搜索
            </Link>
            <Button variant="secondary" onClick={toggleTheme} className="h-11 rounded-xl px-3 text-xs" aria-label="切换主题">
              {theme==="dark" ? <Sun size={17}/> : <Moon size={17}/>}{theme==="dark" ? "浅色" : "深色"}
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="border-b p-3"><label className="mb-1.5 block text-xs font-medium text-muted-foreground">当前工作空间</label><div className="flex gap-1.5"><select aria-label="当前工作空间" value={activeWorkspaceId} onChange={(e) => { void setActiveWorkspace(e.target.value); navigate("/timeline"); setMobileNavOpen(false); }} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm font-medium outline-none">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select><Button variant="secondary" size="sm" className="h-10" aria-label="管理工作空间与栏目" onClick={() => { setMobileNavOpen(false); setManagerOpen(true); }}><FolderCog size={16}/>管理</Button></div><div className="mt-2 grid grid-cols-2 gap-1.5">{allColumns}{activeCollections.map((collection) => <button key={collection.id} onClick={() => openColumns(collection.id)} className={`flex h-9 items-center gap-2 rounded-md border px-2 text-xs ${!aggregate && collection.id === activeCollectionId ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Folder className="h-3.5 w-3.5" /><span className="truncate">{collection.name}</span></button>)}</div></div>
          <nav className="space-y-1 p-3">{MOBILE_NAV_MODULES.map((module) => { if (module.id === "settings" || module.id === "search") return null; const Icon = module.icon; const label = module.nav.mobileLabel ?? module.nav.label; return <NavLink key={module.id} to={module.route} end={module.nav.end} onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><NavigationGlyph name={module.id} fallback={Icon}/>{label}</NavLink>; })}</nav>
          </div>
          <div className="shrink-0 border-t px-3 pt-1 pb-[max(4px,env(safe-area-inset-bottom))]">
            <SettingsLink active={settingsActive} close={() => setMobileNavOpen(false)}/>
            <div className="flex items-center gap-2 px-3 pb-1 text-xs text-muted-foreground"><Database size={14}/>自动保存到本机 · 离线可用</div>
          </div>
        </aside>
      </div>}
    </div>
  );
}
