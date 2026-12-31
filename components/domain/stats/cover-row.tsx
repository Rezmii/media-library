'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { MiniItem } from '@/core/stats';

import { CoverThumb } from './cover-thumb';

const ARROW_CLASS =
  'flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900/50 text-zinc-400 transition-all enabled:hover:border-zinc-700 enabled:hover:bg-zinc-900 enabled:hover:text-emerald-400 disabled:cursor-not-allowed disabled:opacity-30';

// Ile okladek miesci sie na raz i co ile px zaczyna sie kolejna (zalezy od szerokosci ekranu).
function measure(track: HTMLElement) {
  const [first, second] = track.children as unknown as HTMLElement[];
  if (!first || !second) return { perPage: 1, step: 1 };
  const step = second.offsetLeft - first.offsetLeft;
  return { perPage: Math.max(1, Math.round(track.clientWidth / step)), step };
}

// Rzad okladek przesuwany strzalkami (jak "Ostatnio dodane") albo palcem.
export function CoverRow({ title, items }: { title: string; items: MiniItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  // Strona, do ktorej wlasnie jedzie animacja — zeby szybkie klikniecia sie sumowaly
  const targetRef = useRef<number | null>(null);
  const [{ page, totalPages }, setPosition] = useState({ page: 0, totalPages: 1 });

  const updatePosition = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const { perPage, step } = measure(track);
    const total = Math.max(1, Math.ceil(items.length / perPage));
    // Ostatnia strona bywa niepelna, wiec rozpoznajemy ja po dojechaniu do konca
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    const reached = atEnd ? total - 1 : Math.round(track.scrollLeft / (perPage * step));
    if (targetRef.current === reached) targetRef.current = null;
    const current = targetRef.current ?? reached;
    setPosition((prev) =>
      prev.page === current && prev.totalPages === total
        ? prev
        : { page: current, totalPages: total }
    );
  }, [items.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(updatePosition);
    observer.observe(track);
    return () => observer.disconnect();
  }, [updatePosition]);

  if (items.length === 0) return null;

  const goTo = (target: number) => {
    const track = trackRef.current;
    if (!track) return;
    const { perPage, step } = measure(track);
    targetRef.current = target;
    setPosition({ page: target, totalPages });
    track.scrollTo({ left: target * perPage * step });
  };

  // Koniec ruchu (takze przerwanego palcem albo kolkiem): liczy sie faktyczne polozenie
  const handleScrollEnd = () => {
    targetRef.current = null;
    updatePosition();
  };

  return (
    <div className="mt-8">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-zinc-300">{title}</h4>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-400 tabular-nums" aria-live="polite">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => goTo(page - 1)}
              disabled={page === 0}
              aria-label={`${title}: poprzednie`}
              className={ARROW_CLASS}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => goTo(page + 1)}
              disabled={page >= totalPages - 1}
              aria-label={`${title}: następne`}
              className={ARROW_CLASS}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
      {/* -m-1 p-1: miejsce na obwodke okladek, ktora przewijany kontener by przycial */}
      <div
        ref={trackRef}
        onScroll={updatePosition}
        onScrollEnd={handleScrollEnd}
        role="group"
        aria-label={title}
        tabIndex={0}
        className="-m-1 grid snap-x snap-mandatory scroll-p-1 [scrollbar-width:none] auto-cols-[calc((100%-1.5rem)/3)] grid-flow-col gap-3 overflow-x-auto scroll-smooth rounded-lg p-1 motion-reduce:scroll-auto sm:auto-cols-[calc((100%-2.25rem)/4)] md:auto-cols-[calc((100%-3rem)/5)] lg:auto-cols-[calc((100%-6.75rem)/10)]"
      >
        {items.map((item) => (
          <div key={item.id} className="min-w-0 snap-start">
            <CoverThumb title={item.title} coverUrl={item.coverUrl} rating={item.rating} />
          </div>
        ))}
      </div>
    </div>
  );
}
