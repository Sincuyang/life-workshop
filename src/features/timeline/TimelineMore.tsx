import { MoreHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../../components/ui/dialog";
import "./timelineMore.css";

/** Keep the existing action callbacks and let the shared dialog handle Back and focus. */
export function TimelineMore({ area, children }: {
  area: "shelf" | "showcase";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const title = area === "shelf" ? "素材箱工具" : "展示选项";
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <button type="button" data-timeline-more={area} aria-label={title} title={title}>
        <MoreHorizontal size={18}/><span>更多</span>
      </button>
    </DialogTrigger>
    <DialogContent data-timeline-options={area} aria-describedby={undefined}>
      <DialogTitle>{title}</DialogTitle>
      {children(() => setOpen(false))}
    </DialogContent>
  </Dialog>;
}
