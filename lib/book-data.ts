// lib/book-data.ts
// Dane ksiazki spoza wyszukiwania: polskie wydanie z BN i opis z Google Books.
import type { BookData } from '@/core/book-data';
import { type BookQuery, uniqueTitles } from '@/core/book-match';

import { bnClient } from '@/lib/api-clients/bn';
import { googleBooksClient } from '@/lib/api-clients/google-books';
import { openLibraryClient } from '@/lib/api-clients/open-library';
import { cachedForDay } from '@/lib/cached-for-day';

const getTitles = cachedForDay('open-library-titles', openLibraryClient.getTitles);
const getPolishEdition = cachedForDay('bn-edition', bnClient.findPolishEdition);
const getDescription = cachedForDay('google-description', googleBooksClient.findDescription);

interface BookIdentity {
  externalId: string;
  title: string;
  author: string;
}

// Nie rzuca bledu: awaria katalogu nie moze zablokowac dodania ksiazki.
export async function getBookData({
  externalId,
  title,
  author,
}: BookIdentity): Promise<BookData & { incomplete: boolean }> {
  let incomplete = false;
  const optional = <T>(promise: Promise<T>, fallback: T): Promise<T> =>
    promise.catch((error) => {
      console.error('Błąd danych książki:', error);
      incomplete = true;
      return fallback;
    });

  const book: BookQuery = {
    titles: uniqueTitles([title, ...(await optional(getTitles(externalId), []))]),
    author,
  };
  const [edition, description] = await Promise.all([
    optional(getPolishEdition(book), null),
    optional(getDescription(book), null),
  ]);

  return {
    publisher: edition?.publisher,
    pageCount: edition?.pageCount,
    translators: edition?.translators ?? [],
    description: description ?? undefined,
    incomplete,
  };
}
