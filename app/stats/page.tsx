import { BarChart3, BookOpen, CalendarCheck, Clock, Star, Tags } from 'lucide-react';

import { buildDiary } from '@/core/diary';
import { STATUS_LABELS, TYPE_LABELS, computeLibraryStats, computeYearsStats } from '@/core/stats';

import { mediaRepository } from '@/lib/db/media-repository';
import { cn } from '@/lib/utils';

import { DashboardHeader } from '@/components/domain/dashboard-header';
import { DiarySection } from '@/components/domain/stats/diary-section';
import { StatCard } from '@/components/domain/stats/stat-card';
import { YearInReview } from '@/components/domain/stats/year-in-review';

// Strona jest statyczna, a "ten rok" i pozycje w trakcie zależą od dzisiejszej daty —
// bez odświeżania nowy miesiąc pojawiłby się dopiero po zmianie w bibliotece.
export const revalidate = 3600;

// Kolory pasków per typ (jak MediaBadge) i per status (jak StatusSelector)
const TYPE_BAR: Record<string, string> = {
  GAME: 'bg-emerald-500',
  MOVIE: 'bg-blue-500',
  SERIES: 'bg-indigo-500',
  BOOK: 'bg-amber-500',
  ALBUM: 'bg-rose-500',
};

const STATUS_BAR: Record<string, string> = {
  IN_PROGRESS: 'bg-blue-500',
  COMPLETED: 'bg-emerald-500',
  ABANDONED: 'bg-red-600',
  BACKLOG: 'bg-zinc-500',
};

function BarRow({
  label,
  count,
  max,
  colorClass,
}: {
  label: string;
  count: number;
  max: number;
  colorClass: string;
}) {
  const pct = max > 0 ? Math.max(2, Math.round((count / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-24 shrink-0 truncate text-sm text-zinc-400" title={label}>
        {label}
      </div>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-800/80">
        <div className={cn('h-full rounded-full', colorClass)} style={{ width: `${pct}%` }} />
      </div>
      <div className="w-10 shrink-0 text-right text-sm font-medium text-zinc-300 tabular-nums">
        {count}
      </div>
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
      <span className="text-emerald-500">{icon}</span>
      {children}
    </h3>
  );
}

export default async function StatsPage() {
  const items = await mediaRepository.getAll();
  const now = new Date();
  const stats = computeLibraryStats(items);
  const yearsStats = computeYearsStats(items, now);

  const maxType = Math.max(1, ...stats.perType.map((t) => t.count));
  const maxStatus = Math.max(1, ...stats.perStatus.map((s) => s.count));
  const maxTag = Math.max(1, ...stats.topTags.map((t) => t.count));
  const maxRating = Math.max(1, ...stats.ratingHistogram.map((r) => r.count));

  const diaryYears = buildDiary(items, now);

  return (
    <div className="animate-in fade-in space-y-12 duration-500">
      <DashboardHeader
        title="Statystyki"
        count={stats.total}
        icon={<BarChart3 className="h-8 w-8" />}
      />

      <YearInReview years={yearsStats} />

      {/* Przegląd */}
      <section>
        <SectionTitle icon={<BarChart3 className="h-5 w-5" />}>Przegląd biblioteki</SectionTitle>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard value={stats.total} label="W bibliotece" />
          <StatCard value={stats.completedTotal} label="Ukończone łącznie" />
          <StatCard
            value={`${stats.totalGameHours}h`}
            label="Łączny czas gier"
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            value={stats.totalBookPages}
            label="Łącznie stron książek"
            icon={<BookOpen className="h-5 w-5" />}
          />
        </div>
      </section>

      {/* Rozkłady: typ / status */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6">
          <SectionTitle icon={<BarChart3 className="h-5 w-5" />}>Według typu</SectionTitle>
          <div className="space-y-3">
            {stats.perType.map((t) => (
              <BarRow
                key={t.type}
                label={TYPE_LABELS[t.type] || t.type}
                count={t.count}
                max={maxType}
                colorClass={TYPE_BAR[t.type] || 'bg-zinc-500'}
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6">
          <SectionTitle icon={<BarChart3 className="h-5 w-5" />}>Według statusu</SectionTitle>
          <div className="space-y-3">
            {stats.perStatus.map((s) => (
              <BarRow
                key={s.status}
                label={STATUS_LABELS[s.status] || s.status}
                count={s.count}
                max={maxStatus}
                colorClass={STATUS_BAR[s.status] || 'bg-zinc-500'}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Oceny + Top tagi */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6">
          <SectionTitle icon={<Star className="h-5 w-5" />}>Rozkład ocen</SectionTitle>
          {stats.ratedCount > 0 ? (
            <>
              <div className="mb-4 flex items-baseline gap-2">
                <span className="text-3xl font-black text-zinc-100">
                  {stats.avgRating?.toFixed(2)}
                </span>
                <span className="text-sm text-zinc-500">średnia z {stats.ratedCount} ocen</span>
              </div>
              <div className="space-y-3">
                {[...stats.ratingHistogram].reverse().map((r) => (
                  <BarRow
                    key={r.stars}
                    label={`${r.stars} ★`}
                    count={r.count}
                    max={maxRating}
                    colorClass="bg-yellow-500"
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-500 italic">Brak ocen.</p>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6">
          <SectionTitle icon={<Tags className="h-5 w-5" />}>Najczęstsze tagi</SectionTitle>
          {stats.topTags.length > 0 ? (
            <div className="space-y-3">
              {stats.topTags.map((t) => (
                <BarRow
                  key={t.tag}
                  label={t.tag}
                  count={t.count}
                  max={maxTag}
                  colorClass="bg-emerald-500"
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-500 italic">Brak tagów.</p>
          )}
        </div>
      </section>

      <section>
        <SectionTitle icon={<CalendarCheck className="h-5 w-5" />}>Dziennik</SectionTitle>
        <DiarySection years={diaryYears} />
      </section>
    </div>
  );
}
