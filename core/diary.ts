import { MediaItem, Status } from '@prisma/client';

import { yearMonthInAppZone } from '@/core/dates';

// Dziennik: kazda pozycja trafia do wszystkich miesiecy, w ktorych trwala
// (od dodania do ukonczenia albo porzucenia; w trakcie — do dzis).

export type DiaryItem = Pick<
  MediaItem,
  | 'id'
  | 'title'
  | 'coverUrl'
  | 'rating'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
  | 'completedAt'
  | 'abandonedAt'
>;

export interface DiaryMonth<T extends DiaryItem = DiaryItem> {
  month: number; // 0-11
  items: T[];
}

export interface DiaryYear<T extends DiaryItem = DiaryItem> {
  year: number;
  total: number; // kazda pozycja policzona w roku raz
  months: DiaryMonth<T>[];
}

// Do 7.02.2026 biblioteka byla wypelniana hurtem (historia sprzed aplikacji), wiec
// createdAt tych pozycji nie jest poczatkiem grania/ogladania. Nie rozciagamy ich:
// inaczej ~95 starych pozycji "w trakcie" powtarzaloby sie w kazdym miesiacu.
export const IMPORT_ENDED_AT = new Date('2026-02-08T00:00:00+01:00');

// Kolejnosc w miesiacu; pozycje z BACKLOG nie sa jeszcze zaczete, wiec ich nie ma.
const STATUS_RANK: Partial<Record<Status, number>> = {
  COMPLETED: 0,
  IN_PROGRESS: 1,
  ABANDONED: 2,
};

// Filmy dodawane do biblioteki od razu jako ukonczone nie maja completedAt —
// ich data ukonczenia to data dodania.
export function completionDate(
  item: Pick<MediaItem, 'status' | 'createdAt' | 'completedAt'>
): Date | null {
  if (item.status !== 'COMPLETED') return null;
  return item.completedAt ?? item.createdAt;
}

function endDate(item: DiaryItem): Date | null {
  // updatedAt: pozycje porzucone, zanim aplikacja zaczela zapisywac abandonedAt
  if (item.status === 'ABANDONED') return item.abandonedAt ?? item.updatedAt;
  return completionDate(item);
}

function monthIndex(date: Date): number {
  const { year, month } = yearMonthInAppZone(date);
  return year * 12 + month;
}

export function buildDiary<T extends DiaryItem>(items: T[], now: Date): DiaryYear<T>[] {
  const months = new Map<number, { item: T; endsHere: boolean; sortTs: number }[]>();

  for (const item of items) {
    if (STATUS_RANK[item.status] === undefined) continue;

    const imported = item.createdAt < IMPORT_ENDED_AT;
    const end = endDate(item);
    const lastMonth = monthIndex(end ?? (imported ? item.createdAt : now));
    const firstMonth = imported ? lastMonth : Math.min(monthIndex(item.createdAt), lastMonth);

    for (let index = firstMonth; index <= lastMonth; index++) {
      const list = months.get(index) ?? [];
      list.push({
        item,
        endsHere: !!end && index === lastMonth,
        sortTs: (end ?? item.createdAt).getTime(),
      });
      months.set(index, list);
    }
  }

  const years = new Map<number, { months: DiaryMonth<T>[]; ids: Set<string> }>();
  // Najnowsze miesiace pierwsze
  for (const [index, list] of [...months].sort(([a], [b]) => b - a)) {
    // Ukonczone, w trakcie, porzucone; w grupie najpierw zakonczone w tym miesiacu, od najnowszych
    list.sort(
      (a, b) =>
        STATUS_RANK[a.item.status]! - STATUS_RANK[b.item.status]! ||
        Number(b.endsHere) - Number(a.endsHere) ||
        b.sortTs - a.sortTs
    );

    const year = Math.floor(index / 12);
    const group = years.get(year) ?? { months: [], ids: new Set<string>() };
    group.months.push({ month: index % 12, items: list.map(({ item }) => item) });
    list.forEach(({ item }) => group.ids.add(item.id));
    years.set(year, group);
  }

  return [...years].map(([year, { months, ids }]) => ({ year, total: ids.size, months }));
}
