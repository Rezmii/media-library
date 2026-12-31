'use client';

import { useState } from 'react';

import { setBookFormatAction } from '@/actions/media-actions';
import { BOOK_FORMATS } from '@/config/flags';
import { toast } from 'sonner';

import type { BookFormat } from '@/core/book-format';

import { cn } from '@/lib/utils';

interface BookFormatControlProps {
  itemId: string;
  initialFormat: BookFormat | null;
  mode: 'icon' | 'chip';
  onSaved?: (format: BookFormat | null) => void;
}

// Papier albo ebook: wybor jednego odznacza drugi, ponowny klik czysci oznaczenie.
export function BookFormatControl({
  itemId,
  initialFormat,
  mode,
  onSaved,
}: BookFormatControlProps) {
  const [format, setFormat] = useState<BookFormat | null>(initialFormat);
  const [pending, setPending] = useState(false);

  // Kafelek i modal maja osobne instancje — przejmujemy nowa wartosc z serwera
  // (tak samo jak FlagControl).
  const [prevInitial, setPrevInitial] = useState(initialFormat);
  if (initialFormat !== prevInitial) {
    setPrevInitial(initialFormat);
    setFormat(initialFormat);
  }

  const choose = async (e: React.MouseEvent, key: BookFormat) => {
    e.preventDefault();
    e.stopPropagation();
    if (pending) return;

    const previous = format;
    const next = format === key ? null : key;
    setFormat(next);
    setPending(true);
    const res = await setBookFormatAction(itemId, next);
    setPending(false);

    if (!res.success) {
      setFormat(previous);
      toast.error('Nie udało się zapisać formatu książki');
      return;
    }
    onSaved?.(next);
  };

  if (mode === 'chip') {
    return (
      <>
        {BOOK_FORMATS.map(({ key, label, description, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={(e) => choose(e, key)}
            title={description}
            aria-pressed={format === key}
            className={cn(
              'flex h-8 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-all',
              format === key
                ? 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                : 'border-zinc-700 bg-zinc-900/40 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </>
    );
  }

  // Na kafelku ikony stoja jedna pod druga (obok siebie nachodzilyby na status).
  // Wybrana jest zawsze na gorze i widoczna, druga pojawia sie po najechaniu.
  return (
    <div className="relative flex flex-col gap-1">
      {BOOK_FORMATS.map(({ key, label, description, icon: Icon }) => {
        const active = format === key;
        return (
          <div
            key={key}
            className={cn('group/flag', active ? 'order-first' : 'hidden group-hover:block')}
          >
            <button
              type="button"
              onClick={(e) => choose(e, key)}
              aria-label={label}
              aria-pressed={active}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full border bg-black/60 shadow-sm backdrop-blur-md transition-all hover:scale-110',
                active
                  ? 'border-amber-500/50 text-amber-400'
                  : 'border-white/10 text-zinc-400 hover:text-zinc-200'
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {/* Podpowiedz pod cala kolumna, zeby nie zaslaniala drugiej ikony */}
            <div className="pointer-events-none absolute top-full left-0 z-50 mt-1.5 hidden w-max max-w-[150px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-left shadow-xl group-hover/flag:block">
              <div className="text-xs font-semibold text-zinc-100">{label}</div>
              <div className="text-[11px] leading-snug text-zinc-400">{description}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
