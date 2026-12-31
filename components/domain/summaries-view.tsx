'use client';

import Image from 'next/image';

import { ScrollText } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

import { DashboardHeader } from './dashboard-header';
import { SummaryDetailsDialog } from './summary-details-dialog';

export interface SummaryCounts {
  total: number;
  thisYear: number;
  thisMonth: number;
  year: number;
}

interface SummariesViewProps {
  items: UnifiedMediaItem[];
  counts: SummaryCounts;
  headerActions?: React.ReactNode;
}

export function SummariesView({ items, counts, headerActions }: SummariesViewProps) {
  const stats = [
    { label: `W ${counts.year} roku`, value: counts.thisYear },
    { label: 'W tym miesiącu', value: counts.thisMonth },
  ];

  return (
    <div className="animate-in fade-in space-y-8 duration-500">
      <DashboardHeader
        title="Streszczenia"
        count={counts.total}
        shelf="summaries"
        icon={<ScrollText className="h-8 w-8" />}
        actions={headerActions}
      />

      {counts.total > 0 && (
        <dl className="flex flex-wrap gap-x-10 gap-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-4">
          {stats.map((s) => (
            <div key={s.label} className="flex items-baseline gap-2">
              <dt className="order-2 text-sm text-zinc-400">{s.label}</dt>
              <dd className="text-2xl font-bold text-zinc-100 tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/20 px-6 py-20 text-center">
          <ScrollText className="mb-2 h-10 w-10 text-zinc-600" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-zinc-200">Nie masz jeszcze streszczeń</h2>
          <p className="text-zinc-400">
            Tu są książki dodane jako streszczenie. W innych miejscach biblioteki ich nie widać.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
          {items.map((item) => (
            <SummaryDetailsDialog key={item.externalId} item={item}>
              <div className="group space-y-2">
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition-colors group-hover:border-zinc-600">
                  {item.coverUrl ? (
                    <Image
                      src={item.coverUrl}
                      alt=""
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      unoptimized
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                      Brak zdjęcia
                    </div>
                  )}
                </div>
                <div className="px-1">
                  <h2 className="truncate text-sm font-semibold text-zinc-100" title={item.title}>
                    {item.title}
                  </h2>
                  <p className="truncate text-sm text-zinc-400">{item.metadata.author}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">Dodano {item.addedAt}</p>
                </div>
              </div>
            </SummaryDetailsDialog>
          ))}
        </div>
      )}
    </div>
  );
}
