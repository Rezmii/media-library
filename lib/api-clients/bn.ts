// lib/api-clients/bn.ts
import { fetchJson } from './http';

const BASE_URL = 'https://data.bn.org.pl/api/institutions/bibs.json';

interface BnResponse {
  bibs?: { publisher?: string; place?: string; isbnIssn?: string }[];
}

export const bnClient = {
  findBook: async (title: string, author?: string) => {
    try {
      const params = new URLSearchParams({
        title: title,
        limit: '1',
      });
      if (author) params.append('author', author);

      const data = await fetchJson<BnResponse>('BN', `${BASE_URL}?${params.toString()}`, {
        timeoutMs: 4000,
      });
      if (!data.bibs || data.bibs.length === 0) return null;

      const book = data.bibs[0];
      return {
        publisher: book.publisher,
        place: book.place,
        isbn: book.isbnIssn,
      };
    } catch (error) {
      console.error('Błąd w bnClient:', error);
      return null;
    }
  },
};
