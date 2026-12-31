'use client';

import { memo } from 'react';

import type { OrderEntry } from '@/core/reorder';
import { UnifiedMediaItem } from '@/core/types/media';

import { DeferredCard, EAGER_CARDS } from './deferred-card';
import { MediaCard } from './media-card';
import { MediaDetailsDialog } from './media-details-dialog';
import { SortableMediaGrid } from './sortable-media-grid';

const GRID_CLASS_NAME =
  'grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';

interface LibraryGridProps {
  items: UnifiedMediaItem[];
  sortable: boolean;
  onReorder: (updates: OrderEntry[]) => void;
}

// `memo`: przy pisaniu w wyszukiwarce pole odświeża się od razu, a siatka dopiero wtedy,
// gdy zmieni się lista. Bez animacji przesuwania kart, bo framer mierzył przy niej
// położenie każdej karty po każdej literze.
export const LibraryGrid = memo(function LibraryGrid({
  items,
  sortable,
  onReorder,
}: LibraryGridProps) {
  if (sortable) {
    return <SortableMediaGrid items={items} className={GRID_CLASS_NAME} onReorder={onReorder} />;
  }

  return (
    <div className={GRID_CLASS_NAME}>
      {items.map((item, index) => (
        <DeferredCard key={item.externalId} title={item.title} eager={index < EAGER_CARDS}>
          <MediaDetailsDialog item={item}>
            <MediaCard item={item} isAdded={true} />
          </MediaDetailsDialog>
        </DeferredCard>
      ))}
    </div>
  );
});
