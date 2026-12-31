// lib/api-clients/mdblist.ts
// Oceny krytykow (Rotten Tomatoes, Metacritic) dla filmow i seriali.
import { CriticScores } from '@/core/types/media';

import { ApiError, fetchJson } from './http';

const API_KEY = process.env.MDBLIST_API_KEY;
const BASE_URL = 'https://api.mdblist.com';

interface MdblistResponse {
  // Dokumentacja nie opisuje pol oceny; "value" krytykow jest w skali 0-100.
  ratings?: { source: string; value: number | null }[];
}

export const mdblistClient = {
  // Bez klucza oceny sa po prostu wylaczone — to dodatek, okno dziala bez nich.
  getCriticScores: async (
    tmdbId: string,
    type: 'MOVIE' | 'SERIES'
  ): Promise<CriticScores | null> => {
    if (!API_KEY) return null;

    try {
      const data = await fetchJson<MdblistResponse>(
        'MDBList',
        `${BASE_URL}/tmdb/${type === 'MOVIE' ? 'movie' : 'show'}/${tmdbId}/?apikey=${API_KEY}`
      );
      const scoreFrom = (source: string) =>
        data.ratings?.find((rating) => rating.source === source)?.value || undefined;

      return { rottenTomatoes: scoreFrom('tomatoes'), metacritic: scoreFrom('metacritic') };
    } catch (error) {
      // Nieznany tytul to brak ocen, nie awaria.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
};
