'use client';

import { useMemo, useState } from 'react';

import type { MediaType } from '@prisma/client';
import { BookOpen, Bookmark, Disc, Film, Gamepad2, Tv } from 'lucide-react';

import { matchesAllWords } from '@/core/library-search';
import { shelfOf } from '@/core/shelf';
import { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { DashboardHeader } from '../dashboard-header';
import { LocalSearchBar } from '../local-search-bar';
import { MediaDetailsDialog } from '../media-details-dialog';
import { SummaryDetailsDialog } from '../summary-details-dialog';
import { useManualOrder } from '../use-manual-order';
import { type WishlistGroup, WishlistSection } from './wishlist-section';

const GROUPS: WishlistGroup[] = [
  { type: 'GAME', label: 'Gry', addLabel: 'Dodaj grę', icon: Gamepad2 },
  { type: 'MOVIE', label: 'Filmy', addLabel: 'Dodaj film', icon: Film },
  { type: 'SERIES', label: 'Seriale', addLabel: 'Dodaj serial', icon: Tv },
  { type: 'BOOK', label: 'Książki', addLabel: 'Dodaj książkę', icon: BookOpen },
  { type: 'ALBUM', label: 'Muzyka', addLabel: 'Dodaj album', icon: Disc },
];

// Okno szczegółów usuwamy dopiero po animacji zamykania (200 ms).
const CLOSE_ANIMATION = 300;

export function WishlistView({ items }: { items: UnifiedMediaItem[] }) {
  const [selectedType, setSelectedType] = useState<MediaType | null>(null);
  const [query, setQuery] = useState('');
  const { orderedItems, handleReorder } = useManualOrder(items, 'wishlist');

  // Okno jest poza kartą: po „Zaczynam” karta znika z listy, a okno ma się normalnie zamknąć.
  const [openedItem, setOpenedItem] = useState<UnifiedMediaItem | null>(null);
  const openedId = openedItem?.externalId;
  const OpenedDialog =
    openedItem && shelfOf(openedItem) === 'summaries' ? SummaryDetailsDialog : MediaDetailsDialog;

  // Po zdjęciu z listy nie ma jej już w `items`, a otwarte okno ma pokazać nowy stan
  const handleChanged = (changed: UnifiedMediaItem) =>
    setOpenedItem((prev) =>
      prev && prev.externalId === changed.externalId && shelfOf(prev) === shelfOf(changed)
        ? changed
        : prev
    );
  const handleOpenChange = (open: boolean) => {
    if (open) return;
    setTimeout(
      () => setOpenedItem((prev) => (prev?.externalId === openedId ? null : prev)),
      CLOSE_ANIMATION
    );
  };

  const lists = useMemo(() => {
    const byType = new Map<MediaType, UnifiedMediaItem[]>();
    [...orderedItems]
      .sort((a, b) => (b.activityTs ?? 0) - (a.activityTs ?? 0))
      .forEach((item) => byType.set(item.type, [...(byType.get(item.type) ?? []), item]));
    return byType;
  }, [orderedItems]);

  const visibleIds = useMemo(() => {
    if (!query.trim()) return null;
    const matching = items.filter(({ title, metadata }) =>
      matchesAllWords(query, [title, metadata.originalTitle, metadata.author, metadata.artist])
    );
    return new Set(matching.map((item) => item.externalId));
  }, [items, query]);

  // Przy wyszukiwaniu zostają tylko media, w których coś pasuje
  const groups = GROUPS.filter(
    ({ type }) =>
      (!selectedType || type === selectedType) &&
      (!visibleIds || lists.get(type)?.some((item) => visibleIds.has(item.externalId)))
  );

  const filters: { type: MediaType | null; label: string; count: number }[] = [
    { type: null, label: 'Wszystko', count: items.length },
    ...GROUPS.map(({ type, label }) => ({ type, label, count: lists.get(type)?.length ?? 0 })),
  ];

  return (
    <div className="animate-in fade-in space-y-8 duration-500">
      <DashboardHeader
        title="Do sprawdzenia"
        icon={<Bookmark className="h-8 w-8" aria-hidden="true" />}
        shelf="wishlist"
        searchType={selectedType ?? 'ALL'}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rodzaj">
          {filters.map(({ type, label, count }) => (
            <Button
              key={label}
              variant="outline"
              size="sm"
              aria-pressed={selectedType === type}
              onClick={() => setSelectedType(type)}
              className={cn(
                'h-9 gap-2 text-zinc-300',
                selectedType === type &&
                  'border-emerald-500/50 bg-emerald-950/30 text-emerald-300 hover:text-emerald-300 dark:border-emerald-500/50 dark:bg-emerald-950/60'
              )}
            >
              {label}
              <span className="tabular-nums opacity-80">{count}</span>
            </Button>
          ))}
        </div>
        <div className="w-full shrink-0 lg:w-72">
          <LocalSearchBar value={query} onChange={setQuery} placeholder="Szukaj na liście..." />
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <p className="text-zinc-400">Na liście nie ma „{query.trim()}”.</p>
          <Button
            variant="outline"
            onClick={() => {
              setQuery('');
              setSelectedType(null);
            }}
          >
            Wyczyść filtry
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <WishlistSection
              key={group.type}
              group={group}
              items={lists.get(group.type) ?? []}
              visibleIds={visibleIds}
              expanded={selectedType === group.type}
              onExpand={() => setSelectedType(group.type)}
              onOpen={setOpenedItem}
              onReorder={handleReorder}
            />
          ))}
        </div>
      )}

      {openedItem && (
        <OpenedDialog
          key={openedId}
          item={items.find((item) => item.externalId === openedId) ?? openedItem}
          defaultOpen
          onOpenChange={handleOpenChange}
          onChanged={handleChanged}
        />
      )}
    </div>
  );
}
