'use client';

import { useEffect, useRef, useState } from 'react';

import { RatingGroup, TYPE_LABELS } from '@/core/stats';

import { pluralPl } from '@/lib/utils';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { BarRow } from './bar-row';
import { CoverThumb } from './cover-thumb';

// Krotkie opoznienia: przejazd mysza nad wierszami nie miga listami, a przejscie
// z wiersza na liste jej nie zamyka.
const OPEN_DELAY = 150;
const CLOSE_DELAY = 250;

// Na szerokim ekranie lista obok karty, zeby nie zaslaniala kolejnych ocen;
// na waskim miejsce jest tylko pod wierszem.
const listSide = () => (window.matchMedia('(min-width: 1024px)').matches ? 'right' : 'bottom');

interface OpenState {
  stars: number;
  pinned: boolean;
  side: 'right' | 'bottom';
}

// Najechanie pokazuje liste, a klikniecie, dotyk albo Enter zostawia ja otwarta
// (do Escape albo klikniecia obok).
export function RatingDistribution({ groups }: { groups: RatingGroup[] }) {
  const [open, setOpen] = useState<OpenState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Fokus wraca na wiersz tylko po zamknieciu listy otwartej kliknieciem; przy przejsciu
  // mysza na inna ocene zabralby fokus nowej liscie i od razu ja zamknal.
  const returnFocusRef = useRef(false);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const max = Math.max(1, ...groups.map((g) => g.count));

  const hoverOpen = (stars: number) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(
      () => setOpen((prev) => (prev?.pinned ? prev : { stars, pinned: false, side: listSide() })),
      OPEN_DELAY
    );
  };
  const hoverClose = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(
      () => setOpen((prev) => (prev?.pinned ? prev : null)),
      CLOSE_DELAY
    );
  };
  const togglePinned = (stars: number) => {
    clearTimeout(timerRef.current);
    setOpen((prev) =>
      prev?.pinned && prev.stars === stars ? null : { stars, pinned: true, side: listSide() }
    );
  };

  return (
    <div className="-mx-2 space-y-1">
      {groups.map((group) => {
        const { stars, count } = group;
        const label = `${stars} ★`;
        if (count === 0) {
          return (
            <div key={stars} className="px-2 py-1 max-md:py-3">
              <BarRow label={label} count={0} max={max} colorClass="bg-yellow-500" />
            </div>
          );
        }

        const isOpen = open?.stars === stars;
        const heading = `${label} · ${count} ${pluralPl(count, 'pozycja', 'pozycje', 'pozycji')}`;
        return (
          <Popover
            key={stars}
            open={isOpen}
            onOpenChange={(next) => {
              if (next) return;
              returnFocusRef.current = open?.pinned ?? false;
              setOpen(null);
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className="block w-full cursor-pointer rounded-md px-2 py-1 transition-colors hover:bg-zinc-800/60 data-[state=open]:bg-zinc-800/60 max-md:py-3"
                onPointerEnter={(e) => e.pointerType === 'mouse' && hoverOpen(stars)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && hoverClose()}
                onClick={(e) => {
                  e.preventDefault(); // stanem steruje togglePinned, nie Radix
                  togglePinned(stars);
                }}
              >
                <BarRow label={label} count={count} max={max} colorClass="bg-yellow-500" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              aria-label={heading}
              side={open?.side}
              align="start"
              sideOffset={8}
              collisionPadding={16}
              className="flex max-h-(--radix-popover-content-available-height) w-[min(34rem,calc(100vw-2rem))] flex-col border-zinc-800 bg-zinc-950 p-0"
              onPointerEnter={(e) => e.pointerType === 'mouse' && clearTimeout(timerRef.current)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && hoverClose()}
              // Samo najechanie nie zabiera fokusu
              onOpenAutoFocus={(e) => {
                if (!open?.pinned) e.preventDefault();
              }}
              onCloseAutoFocus={(e) => {
                if (!returnFocusRef.current) e.preventDefault();
                returnFocusRef.current = false;
              }}
            >
              <p className="border-b border-zinc-800 px-4 py-3 text-sm font-semibold text-zinc-200">
                {heading}
              </p>
              <div
                tabIndex={0}
                role="group"
                aria-label="Lista pozycji"
                className="max-h-96 space-y-5 overflow-y-auto p-4"
              >
                {group.types.map(({ type, items }) => (
                  <section key={type}>
                    <h4 className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                      {TYPE_LABELS[type] || type} ({items.length})
                    </h4>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {items.map((item) => (
                        <CoverThumb
                          key={item.id}
                          title={item.title}
                          coverUrl={item.coverUrl}
                          rating={null}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        );
      })}
    </div>
  );
}
