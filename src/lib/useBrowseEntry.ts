import { useLayoutEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";

// Keep private queries off URLs, persistent storage and serialized browser history.
// Each visit gets its own snapshot; visiting the same link again starts fresh.
const entries = new Map<string, { filters: unknown; top: number }>();

export function useBrowseEntry<T>(scope: string, filters: T, restore: (filters: T) => void, ready = true) {
  const { key } = useLocation();
  const id = scope + ":" + key;
  const saved = useMemo(() => entries.get(id), [id]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (saved) restore(saved.filters as T);
  }, [saved]);

  useLayoutEffect(() => {
    if (!ready || !scrollRef.current) return;
    const list = scrollRef.current;
    const snapshot = { filters, top: saved?.top ?? 0 };
    entries.delete(id);
    entries.set(id, snapshot);
    if (entries.size > 24) entries.delete(entries.keys().next().value!);
    // Wait for restored filters and the asynchronous Explore catalog before scrolling.
    const frame = requestAnimationFrame(() => { list.scrollTop = snapshot.top; });
    const remember = () => { snapshot.top = list.scrollTop; };
    list.addEventListener("scroll", remember);
    return () => {
      cancelAnimationFrame(frame);
      list.removeEventListener("scroll", remember);
    };
  }, [id, saved, ready]);

  useLayoutEffect(() => {
    const entry = entries.get(id);
    if (entry && ready) entry.filters = filters;
  });
  return { scrollRef, returning: Boolean(saved) };
}
