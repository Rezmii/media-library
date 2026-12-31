'use client';

import { useState } from 'react';

import { CalendarCheck, CalendarPlus } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

const DATE_CLASS = 'flex h-8 items-center gap-1.5 text-sm text-zinc-400';

// Data przy statusie: domyslnie ukonczenia, po kliknieciu dodania. Okno odmontowuje
// zawartosc przy zamknieciu, wiec kazde otwarcie zaczyna od daty ukonczenia.
export function LibraryDate({ item }: { item: UnifiedMediaItem }) {
  const [showAddedDate, setShowAddedDate] = useState(false);
  const { addedAt, completedAt, status } = item;

  const showCompleted = !!completedAt && !showAddedDate;
  const value = showCompleted ? completedAt : addedAt;
  if (!value) return null;

  const Icon = showCompleted ? CalendarCheck : CalendarPlus;
  const label = showCompleted ? 'Ukończono' : 'Dodano';
  const content = (
    <>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {/* Obok statusu "Ukończone" sama data wystarcza */}
      <span className={showCompleted && status === 'COMPLETED' ? 'sr-only' : undefined}>
        {label}
      </span>
      {value}
    </>
  );

  if (!completedAt || !addedAt) return <span className={DATE_CLASS}>{content}</span>;

  return (
    <button
      type="button"
      onClick={() => setShowAddedDate((shown) => !shown)}
      title={showCompleted ? 'Pokaż datę dodania' : 'Pokaż datę ukończenia'}
      className={`${DATE_CLASS} cursor-pointer rounded-md transition-colors hover:text-zinc-200`}
    >
      {content}
    </button>
  );
}
