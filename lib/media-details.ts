// lib/media-details.ts
// Szczegoly pozycji do okna: dane z zewnetrznych API (pamietane do konca dnia)
// i zawsze swieza informacja, co z nich jest w bibliotece.
import { MediaType } from '@prisma/client';

import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';
import { shelfOf } from '@/core/shelf';
import { RelatedTitles, SeriesPart, UnifiedMediaDetails } from '@/core/types/media';

import { mdblistClient } from '@/lib/api-clients/mdblist';
import { openLibraryClient } from '@/lib/api-clients/open-library';
import { rawgClient } from '@/lib/api-clients/rawg';
import { spotifyClient } from '@/lib/api-clients/spotify';
import { tmdbClient } from '@/lib/api-clients/tmdb';
import { getBookData } from '@/lib/book-data';
import { cachedForDay } from '@/lib/cached-for-day';
import { mediaRepository } from '@/lib/db/media-repository';

const getTmdbDetails = cachedForDay('tmdb-details', tmdbClient.getDetails);
const getCollection = cachedForDay('tmdb-collection', tmdbClient.getCollection);
const getCriticScores = cachedForDay('mdblist-scores', mdblistClient.getCriticScores);
const getAlbumDetails = cachedForDay('spotify-album', spotifyClient.getAlbumDetails);
const getCycle = cachedForDay('open-library-cycle', openLibraryClient.getCycle);
const getGameDetails = cachedForDay('rawg-details', rawgClient.getDetails);
const getAdditions = cachedForDay('rawg-additions', rawgClient.getAdditions);
const getScreenshots = cachedForDay('rawg-screenshots', rawgClient.getScreenshots);
const getStoreLinks = cachedForDay('rawg-stores', rawgClient.getStoreLinks);
const getGameSeries = cachedForDay('rawg-series', rawgClient.getSeries);

// Seria z zaznaczeniem, co jest w bibliotece. Jedna pozycja to jeszcze nie seria.
async function buildRelated(
  type: MediaType,
  currentId: string,
  name: string,
  parts: SeriesPart[]
): Promise<RelatedTitles | undefined> {
  if (parts.length < 2) return undefined;

  // Rekordy z bazy dla czesci serii: okno otwarte z serii pokaze wpis z biblioteki, a nie
  // przycisk "Dodaj". Pozycja z samej listy "Do sprawdzenia" nie liczy sie jako "Masz".
  const byKey = await mediaRepository.getByLibraryKeys(
    parts.map((part) => `${type}:${part.externalId}`)
  );
  return {
    name,
    items: parts.map((part) => {
      const dbItem = byKey.get(`${type}:${part.externalId}`);
      const libraryItem = dbItem ? mapDatabaseItemToUnified(dbItem) : undefined;
      return {
        ...part,
        owned: !!libraryItem && shelfOf(libraryItem) !== 'wishlist',
        current: part.externalId === currentId,
        libraryItem,
      };
    }),
  };
}

// DLC juz obecne w bibliotece dostaja rekord z bazy — modal DLC nie zaproponuje
// ponownego dodania (duplikaty), tylko pokaze/edytuje istniejacy wpis.
async function attachLibraryAdditions(
  additions: Awaited<ReturnType<typeof getAdditions>>
): Promise<UnifiedMediaDetails['additions']> {
  if (additions.length === 0) return additions;
  try {
    const byKey = await mediaRepository.getByLibraryKeys(
      additions.map((a) => `GAME:${a.externalId}`)
    );
    return additions.map((a) => {
      const dbItem = byKey.get(`GAME:${a.externalId}`);
      return dbItem ? { ...a, libraryItem: mapDatabaseItemToUnified(dbItem) } : a;
    });
  } catch (error) {
    console.error('Błąd sprawdzania DLC w bibliotece:', error);
    return additions;
  }
}

export async function getMediaDetails(
  externalId: string,
  type: MediaType,
  book?: { title: string; author: string } // tylko ksiazka bez zapisanych danych wydania
): Promise<UnifiedMediaDetails> {
  let incomplete = false;

  // Dane dodatkowe: ich blad nie zabiera reszty, tylko oznacza szczegoly jako niepelne.
  const optional = <T>(promise: Promise<T>, fallback: T): Promise<T> =>
    promise.catch((error) => {
      console.error(`Błąd dodatkowych danych (${type}):`, error);
      incomplete = true;
      return fallback;
    });

  switch (type) {
    case 'ALBUM':
      return getAlbumDetails(externalId);

    case 'BOOK': {
      const [cycle, bookData] = await Promise.all([
        optional(getCycle(externalId), null),
        book && getBookData({ externalId, ...book }),
      ]);
      return {
        ...bookData,
        cycle: cycle ?? undefined,
        incomplete: incomplete || bookData?.incomplete,
      };
    }

    case 'MOVIE':
    case 'SERIES': {
      const [{ collectionId, ...tmdbDetails }, criticScores] = await Promise.all([
        getTmdbDetails(externalId, type),
        optional(getCriticScores(externalId, type), null),
      ]);
      const related = collectionId
        ? await optional<RelatedTitles | undefined>(
            getCollection(collectionId).then(({ name, parts }) =>
              buildRelated(type, externalId, name, parts)
            ),
            undefined
          )
        : undefined;
      return { ...tmdbDetails, criticScores: criticScores ?? undefined, related, incomplete };
    }

    case 'GAME': {
      const [additions, screenshots, storeLinks, series, gameDetails] = await Promise.all([
        optional(getAdditions(externalId), []),
        optional(getScreenshots(externalId), []),
        optional(getStoreLinks(externalId), []),
        optional(getGameSeries(externalId), []),
        getGameDetails(externalId),
      ]);

      // RAWG nie zwraca w serii gry, o ktora pytamy, wiec dokladamy ja na jej miejsce.
      const { released = '' } = gameDetails;
      const seriesParts =
        series.length > 0
          ? [...series, { ...gameDetails.asSeriesPart, released }].sort((a, b) =>
              a.released.localeCompare(b.released)
            )
          : [];
      const [additionsWithLibrary, related] = await Promise.all([
        attachLibraryAdditions(additions),
        optional(buildRelated('GAME', externalId, 'Gry z tej serii', seriesParts), undefined),
      ]);

      return {
        additions: additionsWithLibrary,
        studio: gameDetails.studio,
        publisher: gameDetails.publisher,
        stores: storeLinks.flatMap(({ storeId, url }) => {
          const name = gameDetails.storeNames[storeId];
          return name ? [{ name, url }] : [];
        }),
        related,
        description: gameDetails.description,
        screenshots,
        incomplete,
      };
    }
  }
}
