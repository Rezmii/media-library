import type { MediaType, Status } from '@prisma/client';
import Fuse from 'fuse.js';

import { shelfOf } from '@/core/shelf';

// Pozycja w wyszukiwarce Ctrl+K: tyle, ile trzeba do znalezienia i pokazania wiersza.
export interface LibraryEntry {
  id: string;
  title: string;
  type: MediaType;
  status: Status;
  coverUrl: string | null;
  releaseDate: string | null;
  originalTitle: string | null;
  creator: string | null; // autor książki albo wykonawca albumu
  isSummary: boolean;
}

interface IndexedEntry {
  entry: LibraryEntry;
  title: string;
  originalTitle: string;
  creator: string;
}

export interface LibraryIndex {
  entries: IndexedEntry[];
  fuse: Fuse<IndexedEntry>;
}

const RESULT_LIMIT = 20;
const RECENT_LIMIT = 8;

// „Wiedźmin 3: Dziki Gon” -> „wiedzmin 3 dziki gon”, żeby dało się szukać bez polskich
// znaków i interpunkcji. „ł” nie rozkłada się w NFD, stąd osobna zamiana.
function simplify(text: string | null): string {
  return (text ?? '')
    .toLowerCase()
    .replaceAll('ł', 'l')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function buildLibraryIndex(library: LibraryEntry[]): LibraryIndex {
  const entries = library.map((entry) => ({
    entry,
    title: simplify(entry.title),
    originalTitle: simplify(entry.originalTitle),
    creator: simplify(entry.creator),
  }));
  const fuse = new Fuse(entries, {
    keys: [
      { name: 'title', weight: 2 },
      { name: 'originalTitle', weight: 1.5 },
      { name: 'creator', weight: 1 },
    ],
    threshold: 0.3,
    ignoreLocation: true,
  });
  return { entries, fuse };
}

// Prosty filtr listy: każde wpisane słowo jest gdzieś w podanych tekstach.
export function matchesAllWords(query: string, texts: (string | null | undefined)[]): boolean {
  const text = simplify(texts.filter(Boolean).join(' '));
  return simplify(query)
    .split(' ')
    .every((word) => text.includes(word));
}

// Im niżej, tym lepiej; null = nie pasuje.
function matchRank({ title, originalTitle, creator }: IndexedEntry, query: string): number | null {
  const titles = [title, originalTitle];
  if (titles.includes(query)) return 0;
  if (titles.some((t) => t.startsWith(query))) return 1;
  if (titles.some((t) => t.includes(` ${query}`))) return 2;

  const words = ` ${title} ${originalTitle} ${creator}`;
  const tokens = query.split(' ');
  if (tokens.every((token) => words.includes(` ${token}`))) return 3;
  if (words.includes(query)) return 4;

  // Pisownia łączna: „antman” -> „Ant-Man”. Krótkie zapytania trafiałyby na styki słów.
  const joinedQuery = query.replaceAll(' ', '');
  const isJoinedMatch = titles.some((t) => t.replaceAll(' ', '').includes(joinedQuery));
  return joinedQuery.length >= 4 && isJoinedMatch ? 5 : null;
}

function isWishlisted({ status, isSummary }: LibraryEntry): boolean {
  return shelfOf({ status, metadata: { summary: isSummary } }) === 'wishlist';
}

// Puste zapytanie = ostatnio dodane i ruszane w bibliotece. Literówki dopasowujemy dopiero wtedy, gdy nic
// nie pasuje dosłownie — inaczej dobre wyniki tonęłyby wśród podobnych.
export function searchLibrary(index: LibraryIndex, rawQuery: string): LibraryEntry[] {
  if (!rawQuery.trim()) {
    return index.entries
      .map(({ entry }) => entry)
      .filter((entry) => !isWishlisted(entry))
      .slice(0, RECENT_LIMIT);
  }

  const query = simplify(rawQuery);
  if (!query) return [];

  const matches = index.entries
    .map(({ entry, ...texts }) => ({ entry, rank: matchRank({ entry, ...texts }, query) }))
    .filter((match): match is { entry: LibraryEntry; rank: number } => match.rank !== null)
    .sort((a, b) => a.rank - b.rank);
  if (matches.length > 0) return matches.slice(0, RESULT_LIMIT).map(({ entry }) => entry);

  return index.fuse.search(query, { limit: RESULT_LIMIT }).map(({ item }) => item.entry);
}
