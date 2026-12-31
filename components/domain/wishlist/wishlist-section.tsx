'use client';

import type { MediaType } from '@prisma/client';
import { type LucideIcon, Plus } from 'lucide-react';

import type { OrderEntry } from '@/core/reorder';
import { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { SearchDialog } from '../search-dialog';
import { SortableItems } from '../sortable-items';
import { WishlistCard } from './wishlist-card';

// Tyle pozycji mieści się w rzędzie na szerokim ekranie i tyle pokazuje telefon.
const PREVIEW_COUNT = 5;

export interface WishlistGroup {
  type: MediaType;
  label: string;
  addLabel: string;
  icon: LucideIcon;
}

interface WishlistSectionProps {
  group: WishlistGroup;
  items: UnifiedMediaItem[]; // cała lista, w kolejności
  visibleIds: Set<string> | null; // wynik wyszukiwania; null = wszystko
  expanded: boolean; // wybrane jedno medium: cała lista w siatce zamiast rzędu
  onExpand: () => void;
  onOpen: (item: UnifiedMediaItem) => void;
  onReorder: (updates: OrderEntry[]) => void;
}

export function WishlistSection({
  group,
  items,
  visibleIds,
  expanded,
  onExpand,
  onOpen,
  onReorder,
}: WishlistSectionProps) {
  const { type, label, addLabel, icon: Icon } = group;
  const headingId = `wishlist-${type}`;
  const cards = items
    .map((item, index) => ({ item, position: index + 1 }))
    .filter(({ item }) => !visibleIds || visibleIds.has(item.externalId));
  const isPreview = !expanded && !visibleIds;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-2 flex min-h-8 items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h2 id={headingId} className="flex items-center gap-2 text-lg font-bold text-zinc-200">
            <Icon className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            {label}
          </h2>
          {/* Szuka tylko w tym medium, w odróżnieniu od „Dodaj element” na górze */}
          <SearchDialog type={type} shelf="wishlist">
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-zinc-300 md:h-8">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addLabel}
            </Button>
          </SearchDialog>
        </div>
        {isPreview && cards.length > PREVIEW_COUNT && (
          <Button variant="ghost" size="sm" className="text-zinc-300" onClick={onExpand}>
            Pokaż wszystkie ({cards.length})
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 p-4 text-sm text-zinc-400">
          Lista jest pusta.
        </p>
      ) : (
        <SortableItems items={items} onReorder={onReorder}>
          <ol
            className={cn(
              'grid gap-2',
              expanded
                ? 'md:grid-cols-2 xl:grid-cols-3'
                : 'md:flex md:[scrollbar-width:thin] md:[scrollbar-color:var(--color-zinc-700)_transparent] md:overflow-x-auto md:pb-2'
            )}
          >
            {cards.map(({ item, position }, index) => (
              <WishlistCard
                key={item.externalId}
                item={item}
                position={position}
                sortable={!visibleIds && items.length > 1}
                onOpen={() => onOpen(item)}
                className={cn(
                  !expanded && 'md:w-68 md:shrink-0',
                  isPreview && index >= PREVIEW_COUNT && 'max-md:hidden'
                )}
              />
            ))}
          </ol>
        </SortableItems>
      )}
    </section>
  );
}
