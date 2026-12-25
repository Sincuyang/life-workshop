import { useState } from "react";
import { Check, Copy, Palette, Trash2 } from "lucide-react";
import { useAppStore } from "../store";
import type { PresentationRecord } from "../types";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const themes: Array<[PresentationRecord["theme"], string]> = [["rainbow", "自动彩虹"], ["ocean", "海洋蓝"], ["forest", "森林绿"], ["sunset", "暮色暖橙"], ["mono", "中性灰"]];

export function PresentationDialog({ open, onOpenChange }: Props) {
  const { presentations, activePresentationId, selectPresentation, updatePresentation, savePresentation, deletePresentation } = useAppStore();
  const active = presentations.find((item) => item.id === activePresentationId) ?? presentations[0];
  const [presetName, setPresetName] = useState("");
  if (!active) return null;

  async function save() {
    const name = presetName.trim() || `${active.name} · 自定义`;
    await savePresentation(name);
    setPresetName("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(820px,calc(100vw-28px))]">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" />组件与展示方案</DialogTitle><DialogDescription>展示方案只控制视觉表现，不会复制或修改事件内容、真实日期和素材引用。</DialogDescription></DialogHeader>
        <div className="grid max-h-[68vh] min-h-[430px] grid-cols-1 overflow-auto sm:grid-cols-[200px_minmax(0,1fr)] sm:overflow-hidden md:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="scrollbar-thin overflow-auto border-b bg-muted/35 p-3 sm:border-b-0 sm:border-r">
            <p className="mb-2 px-1 text-[10px] font-semibold text-muted-foreground">已保存方案</p>
            <div className="space-y-1.5">{presentations.map((item) => <div key={item.id} className={`group rounded-lg border p-2.5 transition-colors ${item.id === active.id ? "border-primary bg-accent" : "bg-card hover:bg-secondary/60"}`}><button type="button" data-preset-id={item.id} className="flex w-full items-center gap-2 text-left" onClick={() => void selectPresentation(item.id)}><span className="min-w-0 flex-1"><strong className="block truncate text-xs">{item.name}</strong><span className="text-[10px] text-muted-foreground">{item.builtIn ? "内置方案" : "自定义方案"} · {themes.find(([value]) => value === item.theme)?.[1]}</span></span>{item.id === active.id && <Check className="h-3.5 w-3.5 text-primary" />}</button>{!item.builtIn && <button type="button" data-delete-preset={item.id} onClick={() => void deletePresentation(item.id)} className="mt-1.5 flex items-center gap-1 text-[10px] text-destructive"><Trash2 className="h-3 w-3" />删除</button>}</div>)}</div>
            <div className="mt-4 border-t pt-3"><label className="grid gap-1.5 text-[10px] font-semibold text-muted-foreground">另存当前视觉为预设<input data-preset-name value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="例如：我的蓝色档案" className="h-8 rounded-md border bg-background px-2 text-xs font-normal text-foreground outline-none focus:ring-2 focus:ring-ring" /></label><Button data-save-preset size="sm" variant="secondary" className="mt-2 w-full" onClick={() => void save()}><Copy className="h-3.5 w-3.5" />保存并切换</Button></div>
          </aside>
          <div className="scrollbar-thin space-y-5 overflow-auto p-5">
            <div><h3 className="text-sm font-semibold">{active.name}</h3><p className="mt-0.5 text-xs text-muted-foreground">修改会立即应用到时间线画布。</p></div>
            <div><span className="mb-2 block text-xs font-medium">时间轴主题</span><div className="grid grid-cols-5 gap-2">{themes.map(([value, label]) => <button type="button" data-theme-option={value} key={value} onClick={() => void updatePresentation({ theme: value })} className={`rounded-lg border p-2 text-[10px] ${active.theme === value ? "border-primary bg-accent text-accent-foreground" : "bg-background hover:bg-secondary"}`}><span className={`mx-auto mb-1.5 block h-2 rounded-full theme-swatch-${value}`} />{label}</button>)}</div></div>
            <div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">卡片样式<select data-pres-card value={active.cardStyle} onChange={(e) => void updatePresentation({ cardStyle: e.target.value as PresentationRecord["cardStyle"] })} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none"><option value="elevated">悬浮卡片</option><option value="outline">轻盈描边</option><option value="editorial">画报竖排</option></select></label><label className="grid gap-1.5 text-xs font-medium">字体<select data-pres-font value={active.fontFamily} onChange={(e) => void updatePresentation({ fontFamily: e.target.value as PresentationRecord["fontFamily"] })} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none"><option value="sans">现代无衬线</option><option value="editorial">书刊衬线</option><option value="rounded">圆润人文</option></select></label></div>
            <div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">内容密度<select data-pres-density value={active.density} onChange={(e) => void updatePresentation({ density: e.target.value as PresentationRecord["density"] })} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none"><option value="compact">紧凑</option><option value="balanced">均衡</option><option value="airy">舒展</option></select></label><label className="grid gap-1.5 text-xs font-medium">阴影层级<select data-pres-shadow value={active.shadow} onChange={(e) => void updatePresentation({ shadow: e.target.value as PresentationRecord["shadow"] })} className="h-9 rounded-lg border bg-background px-2 text-xs font-normal outline-none"><option value="none">无阴影</option><option value="soft">轻柔</option><option value="strong">明显</option></select></label></div>
            <div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs font-medium">强调色<div className="flex gap-2"><input data-pres-color type="color" value={active.accentColor} onChange={(e) => void updatePresentation({ accentColor: e.target.value })} className="h-9 w-12 cursor-pointer rounded-md border bg-background p-1" /><input value={active.accentColor} onChange={(e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) void updatePresentation({ accentColor: e.target.value }); }} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs font-normal outline-none" /></div></label><label className="grid gap-1.5 text-xs font-medium">卡片圆角 <span className="font-normal text-muted-foreground">{active.radius}px</span><input data-pres-radius type="range" min="4" max="22" step="1" value={active.radius} onChange={(e) => void updatePresentation({ radius: Number(e.target.value) })} className="h-9 accent-[hsl(var(--primary))]" /></label></div>
          </div>
        </div>
        <DialogFooter><Button onClick={() => onOpenChange(false)}>完成并返回画布</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
