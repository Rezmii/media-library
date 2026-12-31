import { Status } from '@prisma/client';
import { CheckCircle2, ChevronDown, type LucideIcon, PlayCircle, XCircle } from 'lucide-react';

import { DiaryItem, DiaryMonth, DiaryYear } from '@/core/diary';
import { MONTH_LABELS } from '@/core/stats';

import { pluralPl } from '@/lib/utils';

import { CoverThumb } from './cover-thumb';

// Miesiace z hurtowego wpisywania maja po kilkaset pozycji — reszta pod rozwinieciem.
const VISIBLE_PER_MONTH = 32;

// Ikony jak w StatusSelector, ale w jednym kolorze
const STATUS_ICON: Record<Exclude<Status, 'BACKLOG'>, { icon: LucideIcon; label: string }> = {
  IN_PROGRESS: { icon: PlayCircle, label: 'W trakcie' },
  COMPLETED: { icon: CheckCircle2, label: 'Ukończone' },
  ABANDONED: { icon: XCircle, label: 'Porzucone' },
};

function StatusIcon({ status }: { status: Status }) {
  if (status === 'BACKLOG') return null; // dziennik nie ma takich pozycji (core/diary.ts)
  const { icon: Icon, label } = STATUS_ICON[status];
  return (
    <span
      title={label}
      className="absolute top-1 left-1 rounded-full bg-black/75 p-1 text-zinc-100 backdrop-blur-sm"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

function ThumbGrid({ items }: { items: DiaryItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
      {items.map((item) => (
        <CoverThumb
          key={item.id}
          title={item.title}
          coverUrl={item.coverUrl}
          rating={item.rating && item.rating > 0 ? item.rating : null}
          // Porzucone wyszarzone jak w bibliotece (MediaCard)
          imageClassName={item.status === 'ABANDONED' ? 'opacity-50 grayscale' : undefined}
          badge={<StatusIcon status={item.status} />}
        />
      ))}
    </div>
  );
}

function MonthGroup({ group }: { group: DiaryMonth }) {
  const visible = group.items.slice(0, VISIBLE_PER_MONTH);
  const hidden = group.items.slice(VISIBLE_PER_MONTH);

  return (
    <div>
      <h4 className="mb-3 text-sm font-semibold tracking-wider text-zinc-400 uppercase">
        {MONTH_LABELS[group.month]}
      </h4>
      <ThumbGrid items={visible} />
      {hidden.length > 0 && (
        <details className="group/more mt-3">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-md border border-zinc-800 px-3 py-2 text-sm text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white">
            <ChevronDown
              className="h-4 w-4 transition-transform group-open/more:rotate-180"
              aria-hidden
            />
            <span className="group-open/more:hidden">Pokaż pozostałe {hidden.length}</span>
            <span className="hidden group-open/more:inline">Zwiń</span>
          </summary>
          <div className="mt-3">
            <ThumbGrid items={hidden} />
          </div>
        </details>
      )}
    </div>
  );
}

export function DiarySection({ years }: { years: DiaryYear[] }) {
  if (years.length === 0) {
    return (
      <p className="text-sm text-zinc-500 italic">
        Brak pozycji w trakcie, ukończonych i porzuconych.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {years.map((group, idx) => (
        <details
          key={group.year}
          open={idx === 0}
          className="group rounded-2xl border border-zinc-800 bg-zinc-900/30"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-zinc-200 transition-colors hover:text-white">
            <span className="flex items-center gap-2 text-xl font-bold">
              <ChevronDown
                className="h-5 w-5 text-zinc-500 transition-transform group-open:rotate-180"
                aria-hidden
              />
              {group.year}
            </span>
            <span className="text-sm text-zinc-400">
              {group.total} {pluralPl(group.total, 'pozycja', 'pozycje', 'pozycji')}
            </span>
          </summary>

          <div className="space-y-6 px-5 pt-1 pb-6">
            {group.months.map((month) => (
              <MonthGroup key={month.month} group={month} />
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
