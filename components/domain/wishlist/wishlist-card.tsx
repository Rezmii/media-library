'use client';

import { useState } from 'react';

import Image from 'next/image';

import { STATUSES, statusLabel } from '@/config/statuses';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Loader2 } from 'lucide-react';

import { shelfOf } from '@/core/shelf';
import { UnifiedMediaItem } from '@/core/types/media';

import { coverLoader } from '@/lib/cover-url';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { useDragClickGuard } from '../sortable-items';
import { useStatusChange } from '../use-status-change';
import { wishlistNextStep } from './wishlist-next-step';

// Tyle pierwszych pozycji wyróżniamy jako najbliższe w kolejce.
const NEXT_UP = 3;

interface WishlistCardProps {
  item: UnifiedMediaItem;
  position: number; // miejsce na całej liście, także gdy wyszukiwanie pokazuje jej część
  sortable: boolean;
  onOpen: () => void;
  className?: string;
}

function getSubtitle({ metadata, releaseDate }: UnifiedMediaItem) {
  const hours = Number(metadata?.playtime) || 0;
  return [metadata?.author ?? metadata?.artist, releaseDate, hours > 0 && `ok. ${hours} h`]
    .filter(Boolean)
    .join(' · ');
}

// Skąd jest pozycja, którą masz już w bibliotece
function getOwnedLabel(item: UnifiedMediaItem) {
  const shelf = shelfOf(item);
  if (shelf === 'summaries') return { label: 'Streszczenie', color: 'text-amber-400' };
  if (shelf === 'wishlist' || !item.status) return null;
  return { label: statusLabel(item.status, item.type), color: STATUSES[item.status].color };
}

export function WishlistCard({ item, position, sortable, onOpen, className }: WishlistCardProps) {
  const changeStatus = useStatusChange();
  const [isSaving, setIsSaving] = useState(false);
  const guardClick = useDragClickGuard();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.externalId, disabled: !sortable });

  const { label, icon: Icon, status } = wishlistNextStep(item);
  const isNextUp = position <= NEXT_UP;
  const owned = getOwnedLabel(item);
  const subtitle = getSubtitle(item);

  const handleNextStep = async () => {
    setIsSaving(true);
    await changeStatus(item, status, { review: true });
    setIsSaving(false);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // Myszą i palcem przeciąga się całą kartę, klawiaturą za uchwyt
      onMouseDown={listeners?.onMouseDown as React.MouseEventHandler | undefined}
      onTouchStart={listeners?.onTouchStart as React.TouchEventHandler | undefined}
      onClickCapture={guardClick}
      className={cn(
        'relative flex touch-manipulation items-center gap-3 rounded-xl border p-2.5 select-none',
        isNextUp ? 'border-zinc-700 bg-zinc-900' : 'border-zinc-800/80 bg-zinc-900/30',
        sortable && 'cursor-grab',
        isDragging && 'z-30 cursor-grabbing opacity-80',
        className
      )}
    >
      <span
        className={cn(
          'w-6 shrink-0 text-center text-xl font-bold tabular-nums',
          isNextUp ? 'text-emerald-400' : 'text-zinc-400'
        )}
      >
        {position}
      </span>
      <div className="relative h-21 w-14 shrink-0 overflow-hidden rounded-md bg-zinc-800">
        {item.coverUrl && (
          <Image
            src={item.coverUrl}
            alt=""
            fill
            className="object-cover"
            loader={coverLoader}
            sizes="56px"
            draggable={false}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm leading-snug font-semibold text-zinc-100">
          {/* Klik w dowolne miejsce karty (poza przyciskami) otwiera szczegóły */}
          <button
            type="button"
            onClick={onOpen}
            title={item.title}
            className="line-clamp-2 cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl hover:text-white focus-visible:after:ring-2 focus-visible:after:ring-emerald-500/60"
          >
            {item.title}
          </button>
        </h3>
        <p className="mt-0.5 truncate text-xs text-zinc-400">
          {owned && <span className={cn('font-medium', owned.color)}>{owned.label}</span>}
          {owned && subtitle && ' · '}
          {subtitle}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="relative mt-2 h-9 gap-1.5 px-2.5 text-xs text-zinc-300 md:h-7"
          onClick={handleNextStep}
          disabled={isSaving}
        >
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {label}
        </Button>
      </div>
      {sortable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={listeners?.onKeyDown as React.KeyboardEventHandler | undefined}
          aria-label={`Zmień kolejność: ${item.title}`}
          className="relative flex h-11 w-6 shrink-0 cursor-grab items-center justify-center rounded-md text-zinc-500 outline-none hover:text-zinc-300 focus-visible:ring-2 focus-visible:ring-emerald-500/60"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
