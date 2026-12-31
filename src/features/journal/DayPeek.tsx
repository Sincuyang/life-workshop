import { useEffect, useMemo, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ImageOff } from "lucide-react";
import type { TimelineEvent } from "../../types";
import "./dayPeek.css";
import { pressFeedback, releaseFeedback } from "../../lib/pressFeedback";

// One listener set for the virtual calendar. Keep native pan-y and the browser's
// implicit touch capture so a scroll cancels the hold without blocking inertia.
export function useDayPeek(viewport: RefObject<HTMLDivElement | null>) {
  const [date, setDate] = useState("");
  useEffect(() => {
    const root = viewport.current;
    if (!root) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let press: { id: number; x: number; y: number; target: HTMLElement } | undefined;
    let timer = 0;
    let suppress: HTMLElement | undefined;
    function end() {
      if (!press) return;
      window.clearTimeout(timer);
      releaseFeedback(press.target);
      press = undefined;
      setDate("");
    }
    window.addEventListener("pointerdown", e => {
      suppress = undefined;
      end();
      if (!e.isPrimary || e.pointerType !== "touch" || !(e.target instanceof Element)) return;
      const target = e.target.closest<HTMLElement>("[data-day]");
      if (!target || !root.contains(target)) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, target };
      pressFeedback(target);
      timer = window.setTimeout(() => {
        if (!press || !target.isConnected) return;
        suppress = target;
        setDate(target.dataset.day!);
      }, 420);
    }, { capture: true, signal });
    window.addEventListener("pointermove", e => {
      if (press && e.pointerId === press.id && !suppress &&
          Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) end();
    }, { capture: true, signal });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      window.addEventListener(name, e => {
        if (press?.id === e.pointerId) end();
      }, { capture: true, signal });
    }
    root.addEventListener("contextmenu", e => {
      if (press || (e.target instanceof Node && suppress?.contains(e.target))) e.preventDefault();
    }, { signal });
    root.addEventListener("click", e => {
      if (e.detail && e.target instanceof Node && suppress?.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        suppress = undefined;
      }
    }, { capture: true, signal });
    root.addEventListener("scroll", end, { passive: true, signal });
    window.addEventListener("blur", end, { signal });
    window.addEventListener("pagehide", end, { signal });
    document.addEventListener("visibilitychange", end, { signal });
    return () => { controller.abort(); window.clearTimeout(timer); if(press)releaseFeedback(press.target); };
  }, [viewport]);
  return date;
}

interface PeekProps {
  date: string; events: TimelineEvent[]; images: Map<string, string[]>;
  studio: { name: string; url: string }[];
}

type Photo = { url: string; title: string; event?: TimelineEvent };

function collectDay({ events, images, studio }: PeekProps) {
  const notes: TimelineEvent[] = [];
  // Show the first image of each record before any one record's extra images.
  const layers: Photo[][] = [[]];
  for (const event of events) {
    const urls = images.get(event.id);
    if (!urls?.length) notes.push(event);
    else urls.forEach((url, i) => (layers[i] ??= []).push({ url, title: event.title || "当天记录", event }));
  }
  for (const { name, url } of studio) layers[0].push({ url, title: name || "画布照片" });
  return { photos: layers.flat(), notes };
}

function Picture({ photo }: { photo: Photo }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <span data-peek-error><ImageOff size={18}/>照片无法显示</span>
    : <img src={photo.url} alt={photo.title} onError={() => setFailed(true)}/>;
}

function Caption({ event, title }: { event?: TimelineEvent; title: string }) {
  const icon = event?.mood?.emoji || event?.specialConfig?.glyph || (event?.eventType === "place" ? "📍" : "");
  return <div className="peek-caption">
    <h2>{icon && <span>{icon} </span>}{title}</h2>
    {event?.description && <p>{event.description}</p>}
  </div>;
}

function capacity() {
  const short = window.innerHeight <= 500;
  const tablet = Math.min(window.innerWidth, window.innerHeight) >= 700;
  return { pictures: tablet ? 6 : 4, notes: short ? 3 : tablet ? 7 : 5 };
}

export function DayPeek({ date, events, images, studio }: PeekProps) {
  const { photos, notes } = useMemo(() => collectDay({ date, events, images, studio }), [date, events, images, studio]);
  const [limit, setLimit] = useState(capacity);
  const [page, setPage] = useState(0);
  const noteLimit = photos.length ? Math.min(3, limit.notes) : limit.notes;
  const photoPages = Math.ceil(photos.length / limit.pictures);
  const notePages = Math.ceil(notes.length / noteLimit);
  const pages = Math.max(photoPages, notePages);
  useEffect(() => {
    const resize = () => setLimit(capacity());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (pages < 2) return;
    const timer = window.setInterval(() => setPage(i => (i + 1) % pages), 4000);
    return () => window.clearInterval(timer);
  }, [pages]);
  const current = page % (pages || 1);
  const photoStart = current % (photoPages || 1) * limit.pictures;
  const noteStart = current % (notePages || 1) * noteLimit;
  const pictures = photos.slice(photoStart, photoStart + limit.pictures);
  const visibleNotes = notes.slice(noteStart, noteStart + noteLimit);
  const first = pictures[0];
  const sharedCaption = pictures.length === 1 || (first?.event && pictures.every(p => p.event === first.event));
  const [year, month, day] = date.split("-").map(Number);
  return createPortal(
    <div data-day-peek={date} role="status" className="pointer-events-none fixed inset-0 z-[100] flex select-none flex-col bg-[#0c1717] text-white">
      <div className="peek-heading">
        <time dateTime={date}>{year}年{month}月{day}日</time>
        <span>{events.length > 0 && `${events.length} 条记录`}{photos.length > 0 && `  ${photos.length} 张照片`}</span>
      </div>
      <div className="peek-body">
        {first && <div className="peek-visual">
          <div data-peek-gallery={pictures.length}>
            {pictures.map((photo, i) =>
              <figure key={photoStart + i} data-peek-photo data-peek-event={photo.event?.id} data-peek-studio={!photo.event || undefined}>
                <Picture key={photo.url} photo={photo}/>
                {!sharedCaption && <Caption event={photo.event} title={photo.title}/>}
              </figure>
            )}
          </div>
          {sharedCaption && <Caption event={first.event} title={first.title}/>}
        </div>}
        {visibleNotes.length > 0 && <div className="peek-notes">
          {visibleNotes.map(event => <article key={event.id} data-peek-note data-peek-event={event.id}>
            <Caption event={event} title={event.title || "当天记录"}/>
          </article>)}
        </div>}
        {!pages && <h2 className="m-auto text-xl font-semibold">这一天还没有记录</h2>}
      </div>
      <div className="peek-footer">
        {pages > 1 && <span data-peek-page={current + 1}>{current + 1} / {pages}　自动翻页　</span>}
        松开返回日历
      </div>
    </div>, document.body);
}
