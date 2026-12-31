import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Button } from "../../components/ui/button";
import { observeReminders, signature } from "./runtime";
import type { Alarm } from "./plan";

export function Reminders() {
  const [due, setDue] = useState<Alarm[]>([]);
  const [warning, setWarning] = useState("");
  useEffect(() => observeReminders((current, incoming) => {
    setDue(open => {
      if (!open.length && !incoming.length) return open;
      const show = new Set([...open, ...incoming].map(signature));
      return current.filter(a => show.has(signature(a)));
    });
  }, setWarning), []);
  function dismiss() {
    setDue([]);
    setWarning("");
  }
  return <Dialog open={due.length > 0 || !!warning} onOpenChange={open => { if (!open) dismiss(); }}>
    <DialogContent data-due-reminder className="flex max-h-[85dvh] max-w-sm flex-col gap-4 p-5">
      <DialogTitle className="flex items-center gap-2 pr-8"><BellRing className="text-primary" size={21}/>事项提醒</DialogTitle>
      <DialogDescription className="sr-only">关闭提醒不会改变安排的完成状态。</DialogDescription>
      {warning && <p role="alert" className="text-sm">{warning}</p>}
      {due.length > 0 && <ul className="min-h-0 divide-y overflow-y-auto">
        {due.map(a => <li key={signature(a)} className="break-words py-2">
          <p className="text-xs text-muted-foreground">{a.id.startsWith("important:") ? "重要事项" : "近期安排"} · {a.day} {a.time}</p>
          <p className="mt-1 text-lg font-medium">{a.title}</p>
        </li>)}
      </ul>}
      <Button data-reminder-dismiss className="min-h-11 shrink-0" onClick={dismiss}>知道了</Button>
    </DialogContent>
  </Dialog>;
}
