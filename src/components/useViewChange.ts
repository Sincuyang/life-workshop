import { useLayoutEffect, useRef } from "react";

const transitions = {
  page: { from: .48, duration: 175 },
  canvas: { from: .62, duration: 160 },
  panel: { from: .58, duration: 135 },
} as const;

/** Animate the committed view in place. No second page, layout transform or delayed navigation. */
export function useViewChange(view: string | null, kind: keyof typeof transitions = "panel") {
  const target = useRef<HTMLDivElement>(null);
  const previous = useRef(view);
  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = view;
    const node = target.current;
    // The containing page or sheet handles first entry and re-opening.
    if (prior === null || view === null || view === prior || !node?.animate) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const { from, duration } = transitions[kind];
    const fade = node.animate([{ opacity: from }, { opacity: 1 }], {
      id: "lw-switch-" + kind, duration, easing: "cubic-bezier(.2,.8,.2,1)",
    });
    const stop = () => fade.cancel();
    const release = () => reduced.removeEventListener("change", stop);
    reduced.addEventListener("change", stop);
    fade.onfinish = fade.oncancel = release;
    return () => {
      release();
      stop();
    };
  }, [view, kind]);
  return target;
}
