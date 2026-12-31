import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

const targets = {
  workflows: "生成作品 · 作品蓝图",
  exchange: "导入导出 · 素材与事件模板",
  packages: "搬移整包 · 联合素材包",
} as const;
type Target = keyof typeof targets;
type Transfer = { target: Target; text: string };
const Pending = createContext<{ current: Transfer | undefined } | null>(null);

// The draft stays in this collection's mounted page, never in the URL or browser history.
export function MaterialImportFlow({ children }: { children: ReactNode }) {
  const pending = useRef<Transfer>();
  return <Pending.Provider value={pending}>{children}</Pending.Provider>;
}

export function useImportHandoff(target: Target, preview: (text: string) => void) {
  const pending = useContext(Pending);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (pending?.current?.target !== target) return;
    const { text } = pending.current;
    pending.current = undefined;
    preview(text);
    const details = input.current?.closest("details");
    if (details) details.open = true;
    input.current?.focus();
  }, [target, pending, preview]);
  return input;
}

// A routing hint only. The receiving importer must still validate the full input.
function suggest(text: string): Target | undefined {
  const head = text.slice(0, 4096);
  const format = head.match(/"format"\s*:\s*"life-workshop\.(workspace-pack|materials)"/)?.[1];
  if (format) return format === "workspace-pack" ? "packages" : "exchange";
  if (/["']?schema["']?\s*:\s*["']?life-workshop\b/.test(head) &&
      /["']?type["']?\s*:\s*["']?canvas\b/.test(head)) return "workflows";
}

export function MaterialImportHint({ from, text }: { from: Target; text: string }) {
  const pending = useContext(Pending);
  const navigate = useNavigate();
  const target = suggest(text);
  if (!pending || !target || target === from) return null;
  return <button type="button" data-import-target={target} className="py-2 text-left text-sm text-primary underline"
    onClick={() => {
      pending.current = { target, text };
      navigate("/materials?tab=" + target);
    }}>带上这份内容，前往「{targets[target]}」预览</button>;
}
