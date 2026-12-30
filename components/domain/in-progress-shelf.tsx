'use client';

import { useState } from 'react';

import { MediaType } from '@prisma/client';
import { PlayCircle } from 'lucide-react';

import { TYPE_LABELS } from '@/core/stats';
import { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { RecentMediaSlider } from './recent-media-slider';

const TYPE_ORDER: MediaType[] = ['GAME', 'MOVIE', 'SERIES', 'BOOK', 'ALBUM'];

interface InProgressShelfProps {
  items: UnifiedMediaItem[]; // pozycje ze statusem IN_PROGRESS, posortowane po aktywnosci
}

// "W trakcie" na stronie glownej: wszystko, co aktualnie ogladasz/grasz/czytasz,
// z zakladkami per typ (pokazujemy tylko typy, ktore cos maja).
export function InProgressShelf({ items }: InProgressShelfProps) {
  const [activeType, setActiveType] = useState<MediaType | 'ALL'>('ALL');

  const counts = TYPE_ORDER.map((type) => ({
    type,
    count: items.filter((i) => i.type === type).length,
  })).filter((t) => t.count > 0);

  const visible = activeType === 'ALL' ? items : items.filter((i) => i.type === activeType);

  const tabs: { type: MediaType | 'ALL'; label: string; count: number }[] = [
    { type: 'ALL', label: 'Wszystko', count: items.length },
    ...counts.map((t) => ({ type: t.type, label: TYPE_LABELS[t.type], count: t.count })),
  ];

  return (
    <RecentMediaSlider
      // Zmiana zakladki zaczyna od pierwszej strony
      key={activeType}
      items={visible}
      title="W trakcie"
      icon={<PlayCircle className="h-4 w-4 text-blue-500" />}
      headerExtra={
        counts.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.type}
                type="button"
                onClick={() => setActiveType(tab.type)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  activeType === tab.type
                    ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                    : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                )}
              >
                {tab.label} <span className="tabular-nums opacity-60">{tab.count}</span>
              </button>
            ))}
          </div>
        )
      }
    />
  );
}
