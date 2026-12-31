import { BookMarked, Tablet, Ticket, Users, type LucideIcon } from 'lucide-react';

import { type BookFormat, isBookFormat } from '@/core/book-format';

// Niestandardowe "flagi" (kategorie) przypinane do pozycji per typ medium.
// Przechowywane w metadata.flags: { [key]: true }. Brak klucza = flaga wylaczona.

export interface FlagDef {
  key: string;
  label: string; // wariant "posiada" (np. "Z Blanką")
  labelNeg: string; // wariant "nie posiada" (np. "Bez Blanki") — do filtra
  description: string; // opis w tooltipie (fallback, np. w filtrze przy widoku mieszanym)
  descriptionByType?: Record<string, string>; // opis zalezny od typu medium
  icon: LucideIcon;
  types: string[]; // typy mediow, ktorych dotyczy
}

export const MEDIA_FLAGS: FlagDef[] = [
  {
    key: 'withBox',
    label: 'Z Blanką',
    labelNeg: 'Bez Blanki',
    description: 'Obejrzane / ograne razem z Blanką.',
    descriptionByType: {
      GAME: 'Ograne razem z Blanką.',
      MOVIE: 'Obejrzane razem z Blanką.',
      SERIES: 'Obejrzane razem z Blanką.',
    },
    icon: Users,
    types: ['GAME', 'MOVIE', 'SERIES'],
  },
  {
    key: 'inCinema',
    label: 'W kinie',
    labelNeg: 'Nie w kinie',
    description: 'Obejrzane na dużym ekranie w kinie.',
    icon: Ticket,
    types: ['MOVIE'],
  },
  {
    key: 'physical',
    label: 'Papier',
    labelNeg: 'Nie papier',
    description: 'Czytana na papierze.',
    icon: BookMarked,
    types: ['BOOK'],
  },
  {
    key: 'ebook',
    label: 'Ebook',
    labelNeg: 'Nie ebook',
    description: 'Czytana jako ebook.',
    icon: Tablet,
    types: ['BOOK'],
  },
];

export function flagsForType(type: string): FlagDef[] {
  return MEDIA_FLAGS.filter((f) => f.types.includes(type));
}

// Dwa formaty ksiazki (wykluczaja sie, patrz core/book-format.ts).
export const BOOK_FORMATS = MEDIA_FLAGS.filter((f): f is FlagDef & { key: BookFormat } =>
  isBookFormat(f.key)
);
