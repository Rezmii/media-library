// lib/api-clients/open-library.ts
import { UnifiedMediaItem } from '@/core/types/media';

import { fetchJson } from './http';

const BASE_URL = 'https://openlibrary.org/search.json';
const COVERS_URL = 'https://covers.openlibrary.org/b/id';

interface OpenLibraryDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  number_of_pages_median?: number;
  ratings_average?: number;
  ratings_count?: number;
  language?: string[];
  subject?: string[];
  isbn?: string[];
}

interface OpenLibraryResponse {
  num_found: number;
  docs: OpenLibraryDoc[];
}

// Open Library podaje nazwy cykli po angielsku. Bez wpisu tutaj zostaje oryginalna.
const POLISH_CYCLE_NAMES: Record<string, string> = {
  'The Witcher': 'Wiedźmin',
  'The Hunger Games': 'Igrzyska śmierci',
  Discworld: 'Świat Dysku',
};

export const openLibraryClient = {
  // Cykl, do ktorego nalezy ksiazka (Open Library zna go dla ok. 1 na 6 ksiazek).
  getCycle: async (workId: string): Promise<{ name: string; volume?: string } | null> => {
    const params = new URLSearchParams({
      q: `key:/works/${workId}`,
      limit: '1',
      fields: 'series_name,series_position',
    });

    const data = await fetchJson<{
      docs: { series_name?: string[]; series_position?: string[] }[];
    }>('Open Library', `${BASE_URL}?${params.toString()}`, {
      headers: { 'User-Agent': 'MediaLibraryApp/1.0' },
    });

    const name = data.docs[0]?.series_name?.[0];
    if (!name) return null;

    // Opowiadania spoza glownej numeracji maja pozycje typu "0.7" — to nie jest numer tomu.
    const position = data.docs[0].series_position?.[0];
    return {
      name: POLISH_CYCLE_NAMES[name] ?? name,
      volume: position && /^[1-9]\d*$/.test(position) ? position : undefined,
    };
  },

  // Tytul oryginalu i polskiego wydania — do szukania w innych katalogach.
  getTitles: async (workId: string): Promise<string[]> => {
    const params = new URLSearchParams({
      q: `key:/works/${workId}`,
      lang: 'pl',
      limit: '1',
      // Bez pola `key` Open Library oddaje pusta liste wydan.
      fields: 'key,title,editions,editions.title,editions.language',
    });

    const data = await fetchJson<{
      docs: {
        title: string;
        editions?: { docs: { title: string; language?: string[] }[] };
      }[];
    }>('Open Library', `${BASE_URL}?${params.toString()}`, {
      headers: { 'User-Agent': 'MediaLibraryApp/1.0' },
    });

    const doc = data.docs[0];
    if (!doc) return [];
    const polish = doc.editions?.docs.find(({ language }) => language?.includes('pol'));
    return polish ? [doc.title, polish.title] : [doc.title];
  },

  searchBooks: async (query: string): Promise<UnifiedMediaItem[]> => {
    const params = new URLSearchParams({
      q: query,
      lang: 'pl',
      limit: '20',
      fields:
        'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,ratings_average,ratings_count,language,subject,isbn',
    });

    const data = await fetchJson<OpenLibraryResponse>(
      'Open Library',
      `${BASE_URL}?${params.toString()}`,
      { headers: { 'User-Agent': 'MediaLibraryApp/1.0' } }
    );

    return data.docs.map((doc) => {
      const cleanId = doc.key.replace('/works/', '');
      const coverUrl = doc.cover_i ? `${COVERS_URL}/${doc.cover_i}-L.jpg` : null;
      const rating = doc.ratings_average ? doc.ratings_average.toFixed(1) : undefined;
      const categories = doc.subject ? doc.subject.slice(0, 5) : [];
      const isPolish = doc.language?.includes('pol');

      return {
        externalId: cleanId,
        type: 'BOOK',
        title: doc.title,
        coverUrl: coverUrl,
        releaseDate: doc.first_publish_year?.toString(),
        metadata: {
          author: doc.author_name?.join(', ') || 'Nieznany autor',
          authors: doc.author_name ?? [],
          pageCount: doc.number_of_pages_median,
          categories: categories,
          // Wiecej hasel niz w categories — z nich czytamy gatunki przy dodawaniu
          subjects: doc.subject?.slice(0, 60) ?? [],
          openLibraryRating: rating,
          ratingsCount: doc.ratings_count,
          language: isPolish ? 'pl' : doc.language?.[0],
          isbn: doc.isbn ? doc.isbn[0] : undefined,
          description: undefined,
        },
        popularityScore: doc.ratings_count ? Math.min(doc.ratings_count, 100) : 0,
        tags: ['Książka', ...categories],
      };
    });
  },
};
