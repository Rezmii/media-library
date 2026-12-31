// lib/api-clients/google-books.ts
import {
  BookQuery,
  BookVolume,
  findBookVolumes,
  mainTitle,
  pickDescription,
  surnameOf,
} from '@/core/book-match';

import { fetchJson } from './http';

const API_KEY = process.env.GOOGLE_BOOKS_API_KEY;
const BASE_URL = 'https://www.googleapis.com/books/v1/volumes';

interface GoogleVolume extends BookVolume {
  imageLinks?: { thumbnail?: string };
}

// Google Books domyślnie zwraca thumbnail z zoom=1 (~128 px). zoom=3 daje ~512 px tej samej okładki.
function upscaleGoogleBooksCover(url: string | undefined): string | undefined {
  if (!url || !url.includes('books.google.')) return url;
  if (/[?&]zoom=\d+/.test(url)) {
    return url.replace(/([?&])zoom=\d+/, '$1zoom=3');
  }
  return url + (url.includes('?') ? '&' : '?') + 'zoom=3';
}

async function searchVolumes({ titles, author }: BookQuery): Promise<GoogleVolume[]> {
  const surname = surnameOf(author);
  if (!API_KEY || !surname) return [];

  const responses = await Promise.all(
    titles.map((title) => {
      const params = new URLSearchParams({
        q: `intitle:"${mainTitle(title).replace(/"/g, '')}" inauthor:"${surname}"`,
        maxResults: '20',
        printType: 'books',
        key: API_KEY,
      });
      return fetchJson<{ items?: { volumeInfo: GoogleVolume }[] }>(
        'Google Books',
        `${BASE_URL}?${params.toString()}`
      );
    })
  );
  return responses.flatMap(({ items }) => (items ?? []).map(({ volumeInfo }) => volumeInfo));
}

export const googleBooksClient = {
  findDescription: async (book: BookQuery): Promise<string | null> =>
    pickDescription(await searchVolumes(book), book) ?? null,

  // Okladka dla ksiazki, ktorej Open Library jej nie ma. Blad nie psuje wyszukiwania.
  findCover: async (book: BookQuery): Promise<string | null> => {
    try {
      const withCover = findBookVolumes(await searchVolumes(book), book).find(
        ({ imageLinks }) => imageLinks?.thumbnail
      );
      const thumbnail = withCover?.imageLinks?.thumbnail
        ?.replace('http:', 'https:')
        .replace('&edge=curl', '');
      return upscaleGoogleBooksCover(thumbnail) ?? null;
    } catch (error) {
      console.error('Błąd okładki z Google Books:', error);
      return null;
    }
  },
};
