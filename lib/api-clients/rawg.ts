// lib/api-clients/rawg.ts
import { SeriesPart, UnifiedMediaItem } from '@/core/types/media';

import { fetchJson } from './http';

const API_KEY = process.env.RAWG_API_KEY;
const BASE_URL = 'https://api.rawg.io/api';
// Z Vercela RAWG potrafi odpowiadac 3-6 s, wiec limit jest wyzszy niz domyslny.
const SLOW_TIMEOUT_MS = 10000;

interface RawgGame {
  id: number;
  name: string;
  background_image: string;
  released: string;
  parent_platforms: { platform: { name: string } }[];
  rating: number;
  added: number;
  metacritic: number | null;
  playtime: number;
  genres: { name: string }[];
}

interface RawgSearchResponse {
  results: RawgGame[];
}

interface RawgAddition {
  id: number;
  name: string;
  background_image: string | null;
  released: string | null;
  rating: number;
  metacritic: number | null;
}

interface RawgSeriesGame {
  id: number;
  name: string;
  background_image: string | null;
  released: string | null;
}

interface RawgDetailsResponse extends RawgSeriesGame {
  publishers?: { name: string }[];
  developers?: { name: string }[];
  stores?: { store: { id: number; name: string } }[] | null;
  description_raw?: string;
  genres?: { name: string }[];
  parent_platforms?: { platform: { name: string } }[];
}

const toSeriesPart = (game: RawgSeriesGame): SeriesPart => ({
  externalId: game.id.toString(),
  title: game.name,
  coverUrl: game.background_image,
  releaseDate: game.released?.split('-')[0],
});

export interface UnifiedAddition {
  externalId: string;
  title: string;
  coverUrl: string | null;
  releaseDate?: string;
  rating?: number;
  metacritic?: number | null;
}

export const rawgClient = {
  searchGames: async (query: string): Promise<UnifiedMediaItem[]> => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    // RAWG odpowiada z Vercela wolno (3-6 s), a wyniki dla tej samej frazy
    // zmieniaja sie rzadko — trzymamy je godzine w cache danych Next.
    const data = await fetchJson<RawgSearchResponse>(
      'RAWG',
      `${BASE_URL}/games?key=${API_KEY}&search=${encodeURIComponent(query)}&page_size=40`,
      { next: { revalidate: 3600 }, timeoutMs: SLOW_TIMEOUT_MS }
    );

    return data.results
      .filter((game) => game.rating > 0)
      .slice(0, 15)
      .map((game) => ({
        externalId: game.id.toString(),
        type: 'GAME',
        title: game.name,
        coverUrl: game.background_image,
        releaseDate: game.released ? game.released.split('-')[0] : undefined,
        metadata: {
          platforms: game.parent_platforms?.map((p) => p.platform.name) || [],
          rawgRating: game.rating.toFixed(2),
          metacritic: game.metacritic,
          playtime: game.playtime,
          categories: game.genres?.map((g) => g.name),
        },
        popularityScore: Math.min(game.added / 100, 100),
        tags: game.genres?.map((g) => g.name) || [],
      }));
  },

  // Pobiera DLC, edycje GOTY, expansiony i inne dodatki dla danej gry.
  // RAWG endpoint: /games/{id}/additions
  getAdditions: async (gameId: string): Promise<UnifiedAddition[]> => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    const data = await fetchJson<{ results?: RawgAddition[] }>(
      'RAWG',
      `${BASE_URL}/games/${gameId}/additions?key=${API_KEY}&page_size=20`,
      { timeoutMs: SLOW_TIMEOUT_MS }
    );

    return (data.results || [])
      .filter((addition) => !/\bdemo\b/i.test(addition.name))
      .map((addition) => ({
        externalId: addition.id.toString(),
        title: addition.name,
        coverUrl: addition.background_image,
        releaseDate: addition.released?.split('-')[0],
        rating: addition.rating,
        metacritic: addition.metacritic,
      }));
  },

  // RAWG endpoint /games?search nie zwraca opisu - tylko /games/{id} ma
  // description_raw (plain text, bez HTML).
  getDetails: async (gameId: string) => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    const data = await fetchJson<RawgDetailsResponse>(
      'RAWG',
      `${BASE_URL}/games/${gameId}?key=${API_KEY}`,
      { timeoutMs: SLOW_TIMEOUT_MS }
    );

    return {
      publisher: data.publishers?.[0]?.name,
      studio: data.developers?.map((d) => d.name).join(', ') || undefined,
      description: data.description_raw?.trim() || undefined,
      // Nazwy sklepow sa tylko tutaj, a ich adresy tylko w /stores (getStoreLinks).
      storeNames: Object.fromEntries(data.stores?.map((s) => [s.store.id, s.store.name]) ?? []),
      released: data.released ?? undefined,
      asSeriesPart: toSeriesPart(data),
      // Tylko do tagow przy dodawaniu DLC
      genres: data.genres?.map((g) => g.name) ?? [],
      platforms: data.parent_platforms?.map((p) => p.platform.name) ?? [],
    };
  },

  // Adresy strony gry w sklepach.
  getStoreLinks: async (gameId: string): Promise<{ storeId: number; url: string }[]> => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    const data = await fetchJson<{ results?: { store_id: number; url: string }[] }>(
      'RAWG',
      `${BASE_URL}/games/${gameId}/stores?key=${API_KEY}`,
      { timeoutMs: SLOW_TIMEOUT_MS }
    );

    return (data.results || [])
      .filter((s) => /^https?:\/\//.test(s.url))
      .map((s) => ({ storeId: s.store_id, url: s.url }));
  },

  // Wydane juz gry z tej samej serii (bez tej, o ktora pytamy).
  getSeries: async (gameId: string): Promise<(SeriesPart & { released: string })[]> => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    const data = await fetchJson<{ results?: RawgSeriesGame[] }>(
      'RAWG',
      `${BASE_URL}/games/${gameId}/game-series?key=${API_KEY}&page_size=40`,
      { timeoutMs: SLOW_TIMEOUT_MS }
    );
    const today = new Date().toISOString().slice(0, 10);

    return (data.results || [])
      .filter((game) => game.released && game.released <= today)
      .map((game) => ({ ...toSeriesPart(game), released: game.released! }));
  },

  // Do 4 zrzutow ekranu gry.
  getScreenshots: async (gameId: string): Promise<string[]> => {
    if (!API_KEY) throw new Error('Brak RAWG_API_KEY w .env');

    const data = await fetchJson<{ results?: { image: string }[] }>(
      'RAWG',
      `${BASE_URL}/games/${gameId}/screenshots?key=${API_KEY}`,
      { timeoutMs: SLOW_TIMEOUT_MS }
    );

    return (data.results || []).slice(0, 4).map((s) => s.image);
  },
};
