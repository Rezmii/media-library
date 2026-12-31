import { MediaItem, Tag } from '@prisma/client';

import { yearMonthInAppZone } from '@/core/dates';
import { IMPORT_ENDED_AT, completionDate } from '@/core/diary';

type DbItem = MediaItem & { tags?: Tag[] };

export interface MiniItem {
  id: string;
  title: string;
  coverUrl: string | null;
  rating: number | null;
  type: string;
}

export interface RatingGroup {
  stars: number;
  count: number;
  types: { type: string; items: MiniItem[] }[]; // tylko niepuste, w stalej kolejnosci
}

export interface LibraryStats {
  total: number;
  perType: { type: string; count: number }[];
  perStatus: { status: string; count: number }[];

  completedTotal: number;

  ratedCount: number;
  avgRating: number | null;
  ratingGroups: RatingGroup[]; // od 5 do 1

  topTags: { tag: string; count: number }[];

  totalGameHours: number;
  totalBookPages: number;
}

export interface YearStats {
  year: number;
  completed: number;
  gameHours: number;
  bookPages: number;
  topRated: MiniItem[]; // ukonczone z ocena 4-5, od najwyzszej
  favorites: MiniItem[]; // od najnowszych
}

const TYPE_ORDER = ['GAME', 'MOVIE', 'SERIES', 'BOOK', 'ALBUM'];
const STATUS_ORDER = ['IN_PROGRESS', 'COMPLETED', 'ABANDONED', 'BACKLOG'];

function meta(item: DbItem): Record<string, unknown> {
  return (item.metadata as Record<string, unknown>) || {};
}

function toMiniItem(item: DbItem): MiniItem {
  return {
    id: item.id,
    title: item.title,
    coverUrl: item.coverUrl,
    rating: item.rating || null, // 0 = brak oceny
    type: item.type,
  };
}

// Data, wedlug ktorej ulubiona pozycja nalezy do roku: ukonczenie, a dla pozycji
// w trakcie — dodanie. Null dla historii wpisanej hurtem (prawdziwy rok nieznany).
function favoriteDate(item: DbItem): Date | null {
  if (!item.isFavorite) return null;
  const date = item.status === 'IN_PROGRESS' ? item.createdAt : completionDate(item);
  return date && date >= IMPORT_ENDED_AT ? date : null;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function gameHours(item: DbItem): number {
  return item.type === 'GAME' ? num(meta(item).playtime) : 0;
}

function bookPages(item: DbItem): number {
  return item.type === 'BOOK' ? num(meta(item).pageCount) : 0;
}

export function computeLibraryStats(items: DbItem[]): LibraryStats {
  const perTypeMap: Record<string, number> = {};
  const perStatusMap: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  const rated: DbItem[] = [];

  let ratingSum = 0;
  let completedTotal = 0;
  let totalGameHours = 0;
  let totalBookPages = 0;

  for (const item of items) {
    perTypeMap[item.type] = (perTypeMap[item.type] || 0) + 1;
    perStatusMap[item.status] = (perStatusMap[item.status] || 0) + 1;

    item.tags?.forEach((t) => {
      tagCounts[t.name] = (tagCounts[t.name] || 0) + 1;
    });

    if (typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5) {
      rated.push(item);
      ratingSum += item.rating;
    }

    totalGameHours += gameHours(item);
    totalBookPages += bookPages(item);
    if (item.status === 'COMPLETED') completedTotal += 1;
  }

  const perType = TYPE_ORDER.filter((t) => perTypeMap[t]).map((type) => ({
    type,
    count: perTypeMap[type],
  }));

  const perStatus = STATUS_ORDER.filter((s) => perStatusMap[s]).map((status) => ({
    status,
    count: perStatusMap[status],
  }));

  const topTags = Object.entries(tagCounts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 12);

  const ratingGroups = [5, 4, 3, 2, 1].map((stars) => {
    const matching = rated.filter((item) => item.rating === stars);
    const types = TYPE_ORDER.map((type) => ({
      type,
      items: matching.filter((item) => item.type === type).map(toMiniItem),
    })).filter(({ items }) => items.length > 0);
    return { stars, count: matching.length, types };
  });

  return {
    total: items.length,
    perType,
    perStatus,
    completedTotal,
    ratedCount: rated.length,
    avgRating: rated.length > 0 ? ratingSum / rated.length : null,
    ratingGroups,
    topTags,
    totalGameHours,
    totalBookPages,
  };
}

function computeYearStats(items: DbItem[], year: number): YearStats {
  const completed = items
    .flatMap((item) => {
      const completedOn = completionDate(item);
      return completedOn && yearMonthInAppZone(completedOn).year === year
        ? [{ item, completedOn }]
        : [];
    })
    .sort((a, b) => b.completedOn.getTime() - a.completedOn.getTime());

  const topRated = completed
    .filter(({ item }) => (item.rating ?? 0) >= 4)
    .sort((a, b) => b.item.rating! - a.item.rating!); // przy tej samej ocenie: od najnowszych

  // Ukonczone w tym roku oraz wciaz trwajace, dodane do konca tego roku
  const favorites = items
    .flatMap((item) => {
      const date = favoriteDate(item);
      if (!date) return [];
      const dateYear = yearMonthInAppZone(date).year;
      const belongs = item.status === 'IN_PROGRESS' ? dateYear <= year : dateYear === year;
      return belongs ? [{ item, date }] : [];
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  return {
    year,
    completed: completed.length,
    gameHours: completed.reduce((sum, { item }) => sum + gameHours(item), 0),
    bookPages: completed.reduce((sum, { item }) => sum + bookPages(item), 0),
    topRated: topRated.map(({ item }) => toMiniItem(item)),
    favorites: favorites.map(({ item }) => toMiniItem(item)),
  };
}

// Biezacy rok (nawet pusty) i wszystkie wczesniejsze z ukonczonymi pozycjami, od najnowszego
export function computeYearsStats(items: DbItem[], now: Date): YearStats[] {
  const years = new Set([yearMonthInAppZone(now).year]);
  for (const item of items) {
    const completedOn = completionDate(item);
    if (completedOn) years.add(yearMonthInAppZone(completedOn).year);
  }
  return [...years].sort((a, b) => b - a).map((year) => computeYearStats(items, year));
}

// --- Pomocnicze etykiety (PL) ---

export const TYPE_LABELS: Record<string, string> = {
  GAME: 'Gry',
  MOVIE: 'Filmy',
  SERIES: 'Seriale',
  BOOK: 'Książki',
  ALBUM: 'Albumy',
};

export const STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'W trakcie',
  COMPLETED: 'Ukończone',
  ABANDONED: 'Porzucone',
  BACKLOG: 'Backlog',
};

export const MONTH_LABELS = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
];
