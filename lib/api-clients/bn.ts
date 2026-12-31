import {
  BnRecord,
  BookQuery,
  PolishEdition,
  mainTitle,
  pickPolishEdition,
  surnameOf,
} from '@/core/book-match';

import { fetchJson } from './http';

const BASE_URL = 'https://data.bn.org.pl/api/institutions/bibs.json';

async function searchRecords(author: string, title?: string): Promise<BnRecord[]> {
  const params = new URLSearchParams({ author, kind: 'książka', limit: '100' });
  if (title) params.set('title', title);
  const { bibs } = await fetchJson<{ bibs?: BnRecord[] }>('BN', `${BASE_URL}?${params.toString()}`);
  return bibs ?? [];
}

export const bnClient = {
  // Polskie wydanie ksiazki z katalogu Biblioteki Narodowej albo null, gdy nic nie pasuje.
  findPolishEdition: async (book: BookQuery): Promise<PolishEdition | null> => {
    const author = surnameOf(book.author);
    if (!author) return null;

    const responses = await Promise.all(
      // Katalog zapisuje tytuly oryginalu bez rodzajnika ("Shining", nie "The Shining").
      book.titles.map((title) =>
        searchRecords(author, mainTitle(title).replace(/^(the|a|an) /i, ''))
      )
    );
    const edition = pickPolishEdition(responses.flat(), book);
    if (edition) return edition;

    // Tytul zapisany bez polskich liter znajdzie sie tylko wsrod ksiazek autora.
    return pickPolishEdition(await searchRecords(author), book);
  },
};
