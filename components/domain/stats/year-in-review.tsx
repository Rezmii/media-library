'use client';

import { useState } from 'react';

import { BookOpen, CalendarCheck, Clock, Sparkles, Trophy } from 'lucide-react';

import { YearStats } from '@/core/stats';

import { cn } from '@/lib/utils';

import { CoverRow } from './cover-row';
import { StatCard } from './stat-card';

// years: od najnowszego; pierwszy to biezacy rok (moze byc jeszcze pusty)
export function YearInReview({ years }: { years: YearStats[] }) {
  // Na poczatku roku nic jeszcze nie jest ukonczone — wtedy na start ostatni rok z danymi.
  const [selectedYear, setSelectedYear] = useState(
    () => (years.find((y) => y.completed > 0) ?? years[0]).year
  );
  const stats = years.find((y) => y.year === selectedYear) ?? years[0];
  const { year } = stats;

  return (
    <section className="rounded-3xl border border-emerald-900/40 bg-gradient-to-br from-emerald-950/30 via-zinc-900/40 to-zinc-900/40 p-6 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold tracking-wider text-emerald-400 uppercase">
          <Sparkles className="h-4 w-4" aria-hidden />
          Rok w pigułce {year}
        </h3>
        {years.length > 1 && (
          <div role="group" aria-label="Wybór roku" className="flex flex-wrap gap-2">
            {years.map((y) => (
              <button
                key={y.year}
                type="button"
                aria-pressed={y.year === year}
                onClick={() => setSelectedYear(y.year)}
                className={cn(
                  'h-8 rounded-full border px-3 text-sm font-medium tabular-nums transition-colors',
                  y.year === year
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                )}
              >
                {y.year}
              </button>
            ))}
          </div>
        )}
      </div>

      {stats.completed === 0 ? (
        <p className="text-sm text-zinc-400">
          Nic jeszcze nie ukończono w {year}. Oznacz coś jako „Ukończone”, aby zobaczyć tu
          podsumowanie roku.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard
            value={stats.completed}
            label="Ukończone"
            sub={`w ${year}`}
            icon={<CalendarCheck className="h-5 w-5" />}
          />
          <StatCard
            value={`${stats.gameHours}h`}
            label="Godziny w grach"
            sub={`ukończone w ${year}`}
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            value={stats.bookPages}
            label="Przeczytane strony"
            sub={`ukończone w ${year}`}
            icon={<BookOpen className="h-5 w-5" />}
          />
          <StatCard
            value={stats.topRated.length}
            label="Wysoko oceniane (4–5★)"
            sub={`w ${year}`}
            icon={<Trophy className="h-5 w-5" />}
          />
        </div>
      )}

      {/* key: zmiana roku zaczyna przewijanie od poczatku */}
      <CoverRow key={`top-${year}`} title={`Najlepiej oceniane w ${year}`} items={stats.topRated} />
      <CoverRow key={`fav-${year}`} title={`Ulubione w ${year}`} items={stats.favorites} />
    </section>
  );
}
