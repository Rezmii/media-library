// lib/api-clients/tmdb.ts
import { formatIsoDate } from '@/core/dates';
import { SeriesPart, UnifiedMediaItem, WatchProvider } from '@/core/types/media';

import { fetchJson } from './http';

const API_KEY = process.env.TMDB_API_KEY;
const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';
const BACKDROP_BASE_URL = 'https://image.tmdb.org/t/p/w1280';
const LOGO_BASE_URL = 'https://image.tmdb.org/t/p/w92';

interface TmdbCastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  known_for_department: string;
}

interface TmdbCrewMember {
  id: number;
  name: string;
  job: string;
}

interface TmdbSeason {
  name: string;
  episode_count: number;
  air_date: string;
  poster_path: string | null;
  season_number: number;
}

interface TmdbImage {
  file_path: string;
}

interface TmdbVideo {
  key: string;
  site: string;
  type: string;
  iso_639_1: string;
}

interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

interface TmdbCollectionResponse {
  name: string;
  parts: { id: number; title: string; poster_path: string | null; release_date?: string }[];
}

interface TmdbDetailsResponse {
  overview?: string;
  translations?: { translations: { iso_639_1: string; data: { overview?: string } }[] };
  genres: { name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  credits: {
    cast: TmdbCastMember[];
    crew: TmdbCrewMember[];
  };
  seasons?: TmdbSeason[];
  status?: string;
  images?: {
    backdrops: TmdbImage[];
  };
  // Filmy maja `keywords`, seriale `results`
  keywords?: { keywords?: { name: string }[]; results?: { name: string }[] };
  videos?: { results: TmdbVideo[] };
  'watch/providers'?: {
    results: {
      PL?: {
        link: string;
        flatrate?: TmdbProvider[];
        rent?: TmdbProvider[];
        buy?: TmdbProvider[];
      };
    };
  };
  belongs_to_collection?: { id: number } | null;
  created_by?: { name: string }[];
  next_episode_to_air?: {
    air_date: string;
    season_number: number;
    episode_number: number;
  } | null;
}

// Kanaly dokupowane w Amazonie powtarzaja serwisy, ktore i tak sa na liscie
// (np. "Crunchyroll" i "Crunchyroll Amazon Channel"), a wersje z reklamami — te same tytuly.
const SKIPPED_PROVIDERS = /Amazon Channel|with Ads/i;

function mapProviders(...lists: (TmdbProvider[] | undefined)[]): WatchProvider[] {
  const byId = new Map<number, WatchProvider>();
  lists
    .flatMap((list) => list ?? [])
    .forEach((provider) => {
      if (SKIPPED_PROVIDERS.test(provider.provider_name)) return;
      byId.set(provider.provider_id, {
        name: provider.provider_name,
        logoUrl: `${LOGO_BASE_URL}${provider.logo_path}`,
      });
    });
  return [...byId.values()];
}

// Polski zwiastun, a gdy go nie ma — angielski.
function findTrailerUrl(videos: TmdbVideo[] = []): string | undefined {
  const trailers = videos.filter((v) => v.type === 'Trailer' && v.site === 'YouTube');
  const trailer = trailers.find((v) => v.iso_639_1 === 'pl') ?? trailers[0];
  return trailer && `https://www.youtube.com/watch?v=${trailer.key}`;
}

// "John Wick - Kolekcja" -> "John Wick"
const cleanCollectionName = (name: string) =>
  name.replace(/\s*[-–—([:]*\s*(kolekcja|collection|colección|seria|trylogia)[)\]]*\s*$/i, '');

interface TmdbResult {
  id: number;
  media_type: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
  vote_count: number;
  vote_average: number;
  popularity: number;
  known_for?: TmdbResult[];
}

interface TmdbSearchResponse {
  results: TmdbResult[];
}

// Filmy i seriale maja w TMDB osobne numeracje, wiec samo ID nie wystarcza jako klucz.
const resultKey = (item: TmdbResult) => `${item.media_type}:${item.id}`;

export const tmdbClient = {
  searchMoviesAndSeries: async (query: string): Promise<UnifiedMediaItem[]> => {
    if (!API_KEY) throw new Error('Brak TMDB_API_KEY w .env');

    // TMDB z language=pl-PL filtruje wyniki tylko do pozycji z polskim tlumaczeniem,
    // przez co znikaja klasyczne anime (Naruto 2002, Pokemon 1997, Dragon Ball Z 1989
    // itd.). Wykonujemy 2 zapytania rownolegle: en-US ma wszystko (baza), pl-PL
    // nadpisuje pojedyncze itemy polskimi tytulami tam gdzie istnieja
    // (np. "Pokemon: Detektyw Pikachu").
    const search = (lang: string) =>
      fetchJson<TmdbSearchResponse>(
        'TMDB',
        `${BASE_URL}/search/multi?api_key=${API_KEY}&query=${encodeURIComponent(query)}&include_adult=false&language=${lang}`
      );

    // Jeden jezyk wystarczy do pokazania wynikow; blad dopiero, gdy padna oba.
    const [en, pl] = await Promise.allSettled([search('en-US'), search('pl-PL')]);
    if (en.status === 'rejected' && pl.status === 'rejected') throw en.reason;
    const enResults = en.status === 'fulfilled' ? en.value.results : [];
    const plResults = pl.status === 'fulfilled' ? pl.value.results : [];

    // EN jako baza, PL nadpisuje (polskie tytuly). Pusty polski opis nie kasuje angielskiego.
    const merged = new Map<string, TmdbResult>();
    enResults.forEach((item) => merged.set(resultKey(item), item));
    plResults.forEach((item) => {
      const key = resultKey(item);
      merged.set(key, { ...item, overview: item.overview || merged.get(key)?.overview || '' });
    });

    const allCandidates: TmdbResult[] = [];

    Array.from(merged.values()).forEach((item) => {
      if (item.media_type === 'person' && item.known_for) {
        allCandidates.push(...item.known_for);
      } else if (item.media_type === 'movie' || item.media_type === 'tv') {
        allCandidates.push(item as unknown as TmdbResult);
      }
    });

    const uniqueResults = new Map<string, TmdbResult>();

    allCandidates.forEach((item) => {
      if (!uniqueResults.has(resultKey(item))) {
        uniqueResults.set(resultKey(item), item);
      }
    });

    const processedResults = Array.from(uniqueResults.values());

    return processedResults
      .filter((item) => {
        const isPopularEnough =
          (item.vote_count && item.vote_count > 2) || (item.popularity && item.popularity > 1);
        const hasPoster = !!item.poster_path;

        return isPopularEnough && hasPoster;
      })
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 20)
      .map((item) => {
        const isMovie = item.media_type === 'movie';
        const title = isMovie ? item.title! : item.name!;

        return {
          externalId: item.id.toString(),
          type: isMovie ? 'MOVIE' : 'SERIES',
          title: title,
          coverUrl: item.poster_path ? `${IMAGE_BASE_URL}${item.poster_path}` : null,
          releaseDate: (isMovie ? item.release_date : item.first_air_date)?.split('-')[0],
          metadata: {
            overview: item.overview,
            originalType: item.media_type,
            originalTitle: isMovie ? item.original_title : item.original_name,
            tmdbRating: item.vote_average.toFixed(1),
            backdropUrl: item.backdrop_path ? `${BACKDROP_BASE_URL}${item.backdrop_path}` : null,
            voteCount: item.vote_count,
          },
          popularityScore: Math.min(item.popularity, 100),
          tags: [isMovie ? 'Film' : 'Serial', item.original_title || '', title],
        };
      });
  },

  // Rzuca ApiError, gdy TMDB nie odpowiada — UI pokazuje wtedy blad z ponowieniem.
  getDetails: async (externalId: string, type: 'MOVIE' | 'SERIES') => {
    if (!API_KEY) throw new Error('Brak TMDB_API_KEY w .env');

    const baseUrl = `${BASE_URL}/${type === 'MOVIE' ? 'movie' : 'tv'}/${externalId}?api_key=${API_KEY}`;

    // include_image_language=en,null - bez tego TMDB filtruje obrazki po language=pl-PL
    // i zwraca pusto dla wiekszosci tytulow. "null" = backdropy bez tekstu (najlepsze).
    const data = await fetchJson<TmdbDetailsResponse>(
      'TMDB',
      `${baseUrl}&language=pl-PL&append_to_response=credits,images,keywords,videos,watch/providers,translations&include_image_language=en,null&include_video_language=pl,en`
    );

    // Czesc tytulow nie ma polskiego opisu — wtedy bierzemy angielski.
    const description =
      data.overview ||
      data.translations?.translations.find((t) => t.iso_639_1 === 'en')?.data.overview;

    const genres = data.genres.map((g) => g.name);
    const keywords = (data.keywords?.keywords ?? data.keywords?.results ?? []).map((k) => k.name);

    const cast = data.credits.cast.slice(0, 10).map((actor) => ({
      id: actor.id,
      name: actor.name,
      character: actor.character,
      photoUrl: actor.profile_path ? `${IMAGE_BASE_URL}${actor.profile_path}` : null,
    }));

    const directors =
      type === 'MOVIE'
        ? data.credits.crew
            .filter((c) => c.job === 'Director')
            .map((c) => ({ id: c.id, name: c.name }))
        : [];

    const runtime = data.runtime || data.episode_run_time?.[0] || 0;

    const seasons = data.seasons
      ?.filter((s) => s.season_number > 0)
      .map((s) => ({
        name: s.name,
        episodeCount: s.episode_count,
        airDate: s.air_date?.split('-')[0] || '?',
        posterUrl: s.poster_path ? `${IMAGE_BASE_URL}${s.poster_path}` : null,
        seasonNumber: s.season_number,
      }));

    const screenshots = (data.images?.backdrops || [])
      .slice(0, 4)
      .map((b) => `${BACKDROP_BASE_URL}${b.file_path}`);

    const watchPl = data['watch/providers']?.results.PL;
    const watch = watchPl && {
      link: watchPl.link,
      subscription: mapProviders(watchPl.flatrate),
      paid: mapProviders(watchPl.rent, watchPl.buy),
    };

    const next = data.next_episode_to_air;

    return {
      trailerUrl: findTrailerUrl(data.videos?.results),
      watch: watch && watch.subscription.length + watch.paid.length > 0 ? watch : undefined,
      collectionId: data.belongs_to_collection?.id,
      creators: data.created_by?.map((c) => c.name),
      nextEpisode: next
        ? {
            date: formatIsoDate(next.air_date),
            season: next.season_number,
            episode: next.episode_number,
          }
        : undefined,
      description: description || undefined,
      genres,
      keywords,
      cast,
      directors,
      runtime,
      seasons,
      status: data.status,
      screenshots,
    };
  },

  // Wydane juz czesci serii filmow, od najstarszej.
  getCollection: async (collectionId: number): Promise<{ name: string; parts: SeriesPart[] }> => {
    if (!API_KEY) throw new Error('Brak TMDB_API_KEY w .env');

    const data = await fetchJson<TmdbCollectionResponse>(
      'TMDB',
      `${BASE_URL}/collection/${collectionId}?api_key=${API_KEY}&language=pl-PL`
    );
    const today = new Date().toISOString().slice(0, 10);

    return {
      name: cleanCollectionName(data.name),
      parts: data.parts
        .filter((part) => part.release_date && part.release_date <= today)
        .sort((a, b) => a.release_date!.localeCompare(b.release_date!))
        .map((part) => ({
          externalId: part.id.toString(),
          title: part.title,
          coverUrl: part.poster_path ? `${IMAGE_BASE_URL}${part.poster_path}` : null,
          releaseDate: part.release_date!.split('-')[0],
        })),
    };
  },
};
