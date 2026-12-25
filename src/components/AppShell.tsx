import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, BookOpen, CircleHelp, Cloud, Database, DatabaseBackup, Download, Folder, Images, LayoutDashboard, LayoutTemplate, Menu, Milestone, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings2, Sun, Tags, X } from "lucide-react";
import { useAppStore } from "../store";
import { Button } from "./ui/button";
import { EventDialog } from "./EventDialog";
import { WorkspaceManagerDialog } from "./WorkspaceManagerDialog";
import { useCoarsePointer } from "../lib/useCoarsePointer";

const titles: Record<string, { title: string; subtitle: string }> = {
  "/": { title: "工作台", subtitle: "个人生活工作空间 · 最近内容与快捷入口" },
  "/timeline": { title: "时间线", subtitle: "自由画布 · 拖动、缩放与事件管理" },
  "/insights": { title: "自我洞察", subtitle: "时间分配、心情趋势与专注模式 · 仅在本机分析" },
  "/library": { title: "资料库", subtitle: "统一管理图片、视频、文档和附件" },
  "/search": { title: "搜索", subtitle: "跨工作空间、栏目与素材快速定位" },
  "/backup": { title: "备份与恢复", subtitle: "完整导出、校验、恢复与独立保存" },
  "/sync": { title: "云同步", subtitle: "Cloudflare Workers、D1、KV 多设备增量同步" },
  "/categories": { title: "事件分类", subtitle: "组织事件类型、排序与数量统计" },
  "/templates": { title: "事件模板", subtitle: "定义可复用的多级内容结构、字段与发布版本" },
  "/content-library": { title: "内容库", subtitle: "沉淀可重复使用的服装、道具、动作和菜品定义" },
  "/download": { title: "下载应用", subtitle: "Web/PWA 安装、平台状态、源代码与正式发布包" },
};

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const touchUi = useCoarsePointer();
  const [managerOpen, setManagerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => localStorage.getItem("lifeWorkshop.sidebarCollapsed") === "true");
  const { theme, setTheme, openCreateEvent, events, assets, workspaces, collections, activeWorkspaceId, activeCollectionId, setActiveWorkspace, setActiveCollection, timelineOrientation } = useAppStore();
  const immersiveCanvas = touchUi && location.pathname === "/timeline" && timelineOrientation === "horizontal";
  const page = location.pathname.startsWith("/events/") ? { title: "事件内容", subtitle: "多级 DIY 内容、可复用选项与素材关联" } : titles[location.pathname] ?? titles["/"];
  const activeWorkspace = workspaces.find((item) => item.id === activeWorkspaceId) ?? workspaces[0];
  const activeCollections = collections.filter((item) => item.workspaceId === activeWorkspace?.id);
  const activeEvents = events.filter((event) => event.collectionId === activeCollectionId);
  const toggleDesktopSidebar = () => setDesktopCollapsed((current) => { const next = !current; localStorage.setItem("lifeWorkshop.sidebarCollapsed", String(next)); return next; });
  const desktopLinks = [
    { to: "/", label: "工作台", icon: LayoutDashboard, end: true },
    { to: "/timeline", label: "时间线", icon: Milestone, count: activeEvents.length },
    { to: "/insights", label: "自我洞察", icon: BarChart3 },
    { to: "/library", label: "资料库", icon: Images, count: assets.length },
    { to: "/search", label: "搜索", icon: Search },
    { to: "/backup", label: "备份与恢复", icon: DatabaseBackup },
    { to: "/sync", label: "云同步", icon: Cloud },
    { to: "/categories", label: "事件分类", icon: Tags },
    { to: "/templates", label: "事件模板", icon: LayoutTemplate },
    { to: "/content-library", label: "内容库", icon: BookOpen },
    { to: "/download", label: "下载应用", icon: Download },
  ];
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("/search?focus=1");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [navigate]);
  return (
    <div className="flex h-full min-h-0 bg-background" data-touch-ui={touchUi ? "true" : undefined}>
      <aside data-desktop-sidebar data-collapsed={desktopCollapsed ? "true" : "false"} className={`${touchUi ? "hidden" : "hidden md:flex"} shrink-0 flex-col border-r bg-card transition-[width] duration-200 ${desktopCollapsed ? "w-[68px]" : "w-60"}`}>
        <div className={`flex h-16 items-center border-b ${desktopCollapsed ? "justify-center px-2" : "justify-between px-5"}`}>
          {!desktopCollapsed && <div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">坊</span><div className="min-w-0"><strong className="block truncate text-[15px] font-semibold">人生工坊</strong><span className="text-[11px] text-muted-foreground">Life Workshop</span></div></div>}
          <button type="button" data-toggle-desktop-sidebar onClick={toggleDesktopSidebar} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title={desktopCollapsed ? "展开侧边栏" : "收起侧边栏"} aria-label={desktopCollapsed ? "展开侧边栏" : "收起侧边栏"}>{desktopCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
        </div>
        {desktopCollapsed ? <div className="border-b p-2"><button title="管理工作空间与栏目" onClick={() => setManagerOpen(true)} className="grid h-10 w-full place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><Settings2 className="h-4 w-4" /></button></div> : <div className="border-b p-3">
          <div className="mb-2 flex items-center gap-1.5"><select aria-label="当前工作空间" value={activeWorkspaceId} onChange={(e) => { void setActiveWorkspace(e.target.value); navigate("/timeline"); }} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs font-medium outline-none">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select><button onClick={() => setManagerOpen(true)} title="管理工作空间与栏目" className="grid h-9 w-8 place-items-center rounded-lg border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"><Settings2 className="h-3.5 w-3.5" /></button></div>
          <div className="space-y-1">{activeCollections.map((collection) => <button key={collection.id} data-collection-id={collection.id} onClick={() => { void setActiveCollection(collection.id); navigate("/timeline"); }} className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-xs ${collection.id === activeCollectionId ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><Folder className="h-3.5 w-3.5" /><span className="truncate">{collection.name}</span><span className="ml-auto text-[10px] opacity-70">{events.filter((event) => event.collectionId === collection.id).length}</span></button>)}</div>
        </div>}
        <nav className={`flex-1 space-y-1 ${desktopCollapsed ? "p-2" : "p-3"}`}>
          {!desktopCollapsed && <p className="px-2 pb-1 pt-1 text-[11px] font-medium text-muted-foreground">应用导航</p>}
          {desktopLinks.map((link) => { const Icon = link.icon; return <NavLink key={link.to} to={link.to} end={link.end} title={desktopCollapsed ? link.label : undefined} className={({ isActive }) => `flex h-10 items-center rounded-lg text-sm font-medium transition-colors ${desktopCollapsed ? "justify-center px-0" : "gap-3 px-3"} ${isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}><Icon className="h-[18px] w-[18px] shrink-0" />{!desktopCollapsed && <><span>{link.label}</span>{link.count !== undefined && <span className="ml-auto rounded-md bg-secondary px-1.5 py-0.5 text-[10px]">{link.count}</span>}</>}</NavLink>; })}
        </nav>
        {!desktopCollapsed ? <div className="border-t p-3"><div className="mb-3 flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground"><Database className="h-3.5 w-3.5" /><span>本地 IndexedDB · 自动保存</span></div><div className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground"><CircleHelp className="h-3.5 w-3.5" />本地工作版 V0.2</div></div> : <div className="grid place-items-center border-t py-3 text-muted-foreground" title="本地 IndexedDB · 自动保存"><Database className="h-4 w-4" /></div>}
      </aside>
      <div className={`flex min-w-0 flex-1 flex-col ${touchUi ? (immersiveCanvas ? "pb-0" : "pb-[calc(52px+env(safe-area-inset-bottom))]") : "pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-0"}`}>
        <header className={`flex shrink-0 items-center justify-between gap-4 border-b bg-card ${touchUi ? "h-12 px-3" : "h-16 px-4 md:px-6"}`}>
          <div className="flex min-w-0 items-center gap-2"><Button variant="ghost" size="icon" className={`shrink-0 ${touchUi ? "" : "md:hidden"}`} data-mobile-menu onClick={() => setMobileNavOpen(true)} title="打开导航"><Menu className="h-5 w-5" /></Button><div className="min-w-0"><h1 className={`truncate text-xl font-semibold tracking-tight ${touchUi ? "" : "md:text-2xl"}`}>{page.title}</h1><p className={`${touchUi ? "hidden" : "hidden sm:block"} truncate text-sm text-muted-foreground`}>{page.subtitle}</p></div></div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => navigate("/search?focus=1")} className={`${touchUi ? "hidden" : "hidden sm:flex"} h-9 w-48 items-center gap-2 rounded-lg border bg-background px-3 text-xs text-muted-foreground hover:bg-secondary`}><Search className="h-3.5 w-3.5" /><span className="flex-1 text-left">全局搜索</span><kbd className="rounded border bg-card px-1.5 py-0.5 text-[9px]">Ctrl K</kbd></button>
            <Button variant="ghost" size="icon" className={touchUi ? "" : "sm:hidden"} onClick={() => navigate("/search?focus=1")} title="全局搜索"><Search className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} title="切换主题">{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
            <Button variant="ghost" size="icon" onClick={() => navigate("/download")} title="下载应用"><Download className="h-4 w-4"/></Button>
            <Button onClick={openCreateEvent} className="h-9 px-3 md:px-4"><Plus className="h-4 w-4" /><span className={touchUi ? "hidden" : "hidden sm:inline"}>新建事件</span></Button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden"><Outlet /></div>
      </div>
      <EventDialog />
      <WorkspaceManagerDialog open={managerOpen} onOpenChange={setManagerOpen} />
      {!immersiveCanvas && <nav data-mobile-bottom-nav className={`fixed inset-x-0 bottom-0 z-40 grid h-[calc(52px+env(safe-area-inset-bottom))] grid-cols-4 border-t bg-card/97 pb-[env(safe-area-inset-bottom)] backdrop-blur-md ${touchUi ? "" : "md:hidden"}`} aria-label="手机底部导航">
        {[{ to: "/", label: "首页", icon: LayoutDashboard }, { to: "/timeline", label: "时间线", icon: Milestone }, { to: "/library", label: "资料库", icon: Images }].map((item) => { const Icon = item.icon; const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to); return <button key={item.to} type="button" data-mobile-bottom-item={item.to} onClick={() => navigate(item.to)} className={`flex flex-col items-center justify-center gap-1 text-[10px] ${active ? "font-semibold text-primary" : "text-muted-foreground"}`}><Icon className="h-[19px] w-[19px]"/><span>{item.label}</span></button>; })}
        <button type="button" data-mobile-bottom-item="workspace" onClick={() => setMobileNavOpen(true)} className={`flex flex-col items-center justify-center gap-1 text-[10px] ${mobileNavOpen ? "font-semibold text-primary" : "text-muted-foreground"}`}><Settings2 className="h-[19px] w-[19px]"/><span>工作空间</span></button>
      </nav>}
      {mobileNavOpen && <div className={`fixed inset-0 z-50 bg-slate-950/50 ${touchUi ? "" : "md:hidden"}`} data-mobile-nav onClick={() => setMobileNavOpen(false)}>
        <aside className="flex h-full w-[82vw] max-w-[310px] flex-col bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="flex h-16 items-center justify-between border-b px-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">坊</span><div><strong className="block text-sm">人生工坊</strong><span className="text-[10px] text-muted-foreground">移动工作空间</span></div></div><Button variant="ghost" size="icon" data-mobile-close onClick={() => setMobileNavOpen(false)}><X className="h-4 w-4" /></Button></div>
          <div className="border-b p-3"><label className="mb-1.5 block text-[10px] font-medium text-muted-foreground">当前工作空间</label><div className="flex gap-1.5"><select value={activeWorkspaceId} onChange={(e) => { void setActiveWorkspace(e.target.value); navigate("/timeline"); setMobileNavOpen(false); }} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm font-medium outline-none">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select><Button variant="secondary" size="icon" onClick={() => { setMobileNavOpen(false); setManagerOpen(true); }}><Settings2 className="h-4 w-4" /></Button></div><div className="mt-2 grid grid-cols-2 gap-1.5">{activeCollections.map((collection) => <button key={collection.id} onClick={() => { void setActiveCollection(collection.id); navigate("/timeline"); setMobileNavOpen(false); }} className={`flex h-9 items-center gap-2 rounded-md border px-2 text-xs ${collection.id === activeCollectionId ? "border-primary bg-accent text-accent-foreground" : "bg-background text-muted-foreground"}`}><Folder className="h-3.5 w-3.5" /><span className="truncate">{collection.name}</span></button>)}</div></div>
          <nav className="flex-1 space-y-1 overflow-auto p-3">{[["/", "工作台", LayoutDashboard], ["/timeline", "时间线", Milestone], ["/insights", "自我洞察", BarChart3], ["/library", "资料库", Images], ["/categories", "事件分类", Tags], ["/templates", "事件模板", LayoutTemplate], ["/content-library", "内容库", BookOpen], ["/search", "全局搜索", Search], ["/backup", "备份与恢复", DatabaseBackup], ["/sync", "云同步", Cloud], ["/download", "下载应用", Download]].map(([path, label, Icon]) => <NavLink key={path as string} to={path as string} end={path === "/"} onClick={() => setMobileNavOpen(false)} className={({ isActive }) => `flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-secondary"}`}><Icon className="h-[18px] w-[18px]" />{label as string}</NavLink>)}</nav>
          <div className="border-t p-4 text-xs text-muted-foreground"><Database className="mr-2 inline h-3.5 w-3.5" />IndexedDB · 自动保存 · 离线可用</div>
        </aside>
      </div>}
    </div>
  );
}
