'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import type { OrderEntry } from '@/core/reorder';
import { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { DeferredCard, EAGER_CARDS } from './deferred-card';
import { MediaCard } from './media-card';
import { MediaDetailsDialog } from './media-details-dialog';
import { SortableItems, useDragClickGuard } from './sortable-items';

interface SortableMediaGridProps {
  items: UnifiedMediaItem[]; // juz przefiltrowane i posortowane malejaco po dacie
  className?: string;
  onReorder: (updates: OrderEntry[]) => void;
}

export function SortableMediaGrid({ items, className, onReorder }: SortableMediaGridProps) {
  return (
    <SortableItems items={items} onReorder={onReorder}>
      <div className={className}>
        {items.map((item, index) => (
          <DeferredCard key={item.externalId} title={item.title} eager={index < EAGER_CARDS}>
            <SortableCard id={item.externalId}>
              <MediaDetailsDialog item={item}>
                <MediaCard item={item} isAdded={true} />
              </MediaDetailsDialog>
            </SortableCard>
          </DeferredCard>
        ))}
      </div>
    </SortableItems>
  );
}

function SortableCard({ id, children }: { id: string; children: React.ReactNode }) {
  const guardClick = useDragClickGuard();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  // Aktywator = sam wrapper: klawiatura rusza karte tylko gdy fokus jest na nim,
  // a Enter na samej karcie (wewnetrzny przycisk) dalej otwiera modal.
  const setRefs = (el: HTMLDivElement | null) => {
    setNodeRef(el);
    setActivatorNodeRef(el);
  };

  // Zdarzenia z portali (otwarty modal) babelkuja po drzewie React do tej karty.
  // Reagujemy tylko na te, ktore naprawde zaczely sie w jej DOM — inaczej
  // zaznaczanie tekstu czy spacja w notatce w modalu ruszalyby karte pod spodem.
  const guardedListeners = Object.fromEntries(
    Object.entries(listeners ?? {}).map(([name, handler]) => [
      name,
      (event: React.SyntheticEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.target as Node)) return;
        (handler as (e: React.SyntheticEvent<HTMLElement>) => void)(event);
      },
    ])
  );

  return (
    <div
      ref={setRefs}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 30 : undefined,
        position: 'relative',
      }}
      {...attributes}
      {...guardedListeners}
      onClickCapture={guardClick}
      className={cn(
        'touch-manipulation rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60',
        isDragging && 'cursor-grabbing opacity-80'
      )}
    >
      {children}
    </div>
  );
}
