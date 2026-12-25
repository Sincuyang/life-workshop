import { useNavigate } from "react-router-dom";
import { ArrowRight, CalendarDays, FileText, Image, Layers3, Milestone, Plus, Sparkles } from "lucide-react";
import { useAppStore } from "../store";
import { formatShortDate } from "../lib/utils";
import { Button } from "../components/ui/button";

export function DashboardPage() {
  const navigate = useNavigate();
  const { events, assets, assetUrls, openCreateEvent, selectEvent, workspaces, collections, activeWorkspaceId, activeCollectionId } = useAppStore();
  const eventsInScope = events.filter((event) => event.collectionId === activeCollectionId);
  const activeWorkspace = workspaces.find((item) => item.id === activeWorkspaceId);
  const activeCollection = collections.find((item) => item.id === activeCollectionId);
  const recent = [...eventsInScope].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const categories = [...new Set(eventsInScope.map((event) => event.category))].map((category) => ({ category, count: eventsInScope.filter((event) => event.category === category).length })).sort((a, b) => b.count - a.count);
  const uploadedCount = eventsInScope.filter((event) => event.coverAssetId).length;
  const firstDate = eventsInScope[0]?.date ?? "";
  const lastDate = eventsInScope[eventsInScope.length - 1]?.date ?? "";

  function openOnTimeline(id: string) {
    selectEvent(id);
    navigate("/timeline");
  }

  return (
    <div className="scrollbar-thin h-full overflow-auto">
      <div className="mx-auto grid w-full max-w-[1180px] gap-7 px-5 py-7 lg:px-8">
        <section className="flex flex-col justify-between gap-5 rounded-xl border bg-card p-6 shadow-sm sm:flex-row sm:items-center">
          <div><div className="mb-1 flex items-center gap-2 text-xs font-medium text-primary"><Sparkles className="h-3.5 w-3.5" />个人工作空间</div><h2 className="text-2xl font-semibold tracking-tight">记录正在发生的生活</h2><p className="mt-1.5 max-w-xl text-sm leading-6 text-muted-foreground">将经历、计划、项目和照片放在同一条可以自由整理的时间线上。</p><div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => navigate("/timeline")}><Milestone className="h-4 w-4" />打开时间线</Button><Button variant="secondary" onClick={openCreateEvent}><Plus className="h-4 w-4" />新建事件</Button></div></div>
          <div className="flex items-center gap-5 rounded-xl border bg-background px-5 py-4"><span className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-foreground"><Layers3 className="h-5 w-5" /></span><div><strong className="block text-sm">{activeWorkspace?.name ?? "工作空间"} / {activeCollection?.name ?? "栏目"}</strong><span className="text-xs text-muted-foreground">{eventsInScope.length} 个事件 · {assets.length} 个资料库素材</span></div></div>
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "栏目事件", value: eventsInScope.length, hint: firstDate ? `${firstDate} 至 ${lastDate}` : "暂无内容", icon: CalendarDays },
            { label: "上传图片", value: assets.length, hint: `${uploadedCount} 个事件使用自传图片`, icon: Image },
            { label: "内容分类", value: categories.length, hint: "按主题组织经历", icon: Layers3 },
            { label: "本地保存", value: "自动", hint: "Dexie · IndexedDB", icon: Sparkles },
          ].map((metric) => <div key={metric.label} className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{metric.label}</span><metric.icon className="h-4 w-4" /></div><strong className="mt-2 block text-2xl font-semibold tracking-tight">{metric.value}</strong><span className="mt-1 block truncate text-[11px] text-muted-foreground">{metric.hint}</span></div>)}
        </section>

        <div className="grid gap-7 lg:grid-cols-[minmax(0,1.65fr)_minmax(260px,.75fr)]">
          <section>
            <div className="mb-3 flex items-end justify-between"><div><h2 className="text-base font-semibold">最近编辑</h2><p className="mt-0.5 text-xs text-muted-foreground">继续整理最近修改过的事件</p></div><button onClick={() => navigate("/timeline")} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">查看全部<ArrowRight className="h-3 w-3" /></button></div>
            <div className="overflow-hidden rounded-xl border bg-card">
              {recent.map((event, index) => { const image = event.contentType === "text" ? "" : (event.coverAssetId && assetUrls[event.coverAssetId]) || event.mockImage || ""; return <button key={event.id} onClick={() => openOnTimeline(event.id)} className={`grid w-full grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 ${index ? "border-t" : ""}`}>{image ? <img src={image} alt="" className="h-12 w-14 rounded-lg border object-cover" /> : <span className="grid h-12 w-14 place-items-center rounded-lg border bg-muted text-muted-foreground"><FileText className="h-4 w-4" /></span>}<span className="min-w-0"><strong className="block truncate text-sm font-medium">{event.title}</strong><span className="mt-0.5 block truncate text-xs text-muted-foreground">{event.description}</span></span><span className="hidden text-right sm:block"><span className="block text-xs text-muted-foreground">{event.date}</span><span className="mt-1 block text-[10px] text-muted-foreground">更新于 {formatShortDate(event.updatedAt)}</span></span></button>; })}
            </div>
          </section>
          <aside className="space-y-4">
            <section className="rounded-xl border bg-card p-4"><h2 className="text-sm font-semibold">分类分布</h2><p className="mb-4 mt-0.5 text-xs text-muted-foreground">{activeCollection?.name ?? "当前栏目"}的内容主题</p><div className="space-y-3">{categories.map(({ category, count }) => <div key={category}><div className="mb-1 flex justify-between text-xs"><span>{category}</span><span className="text-muted-foreground">{count}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(10, count / Math.max(1, eventsInScope.length) * 100)}%` }} /></div></div>)}</div></section>
            <section className="rounded-xl border bg-card p-4"><h2 className="text-sm font-semibold">快捷操作</h2><div className="mt-3 grid gap-2"><Button variant="secondary" className="justify-start" onClick={openCreateEvent}><Plus className="h-4 w-4" />新建时间轴事件</Button><Button variant="secondary" className="justify-start" onClick={() => navigate("/timeline")}><Milestone className="h-4 w-4" />继续整理自由画布</Button></div></section>
          </aside>
        </div>
      </div>
    </div>
  );
}
