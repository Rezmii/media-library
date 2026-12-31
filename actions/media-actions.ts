'use server';

import { revalidatePath } from 'next/cache';

import { MediaType, Status } from '@prisma/client';
import Fuse from 'fuse.js';

import {
  type BookFormat,
  DEFAULT_BOOK_FORMAT,
  isBookFormat,
  withBookFormat,
} from '@/core/book-format';
import { toSummaryMetadata } from '@/core/book-summary';
import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';
import { UnifiedMediaDetails, UnifiedMediaItem } from '@/core/types/media';

import { bnClient } from '@/lib/api-clients/bn';
import { googleBooksClient } from '@/lib/api-clients/google-books';
import { openLibraryClient } from '@/lib/api-clients/open-library';
import { rawgClient } from '@/lib/api-clients/rawg';
import { spotifyClient } from '@/lib/api-clients/spotify';
import { tmdbClient } from '@/lib/api-clients/tmdb';
import { mediaRepository } from '@/lib/db/media-repository';

function revalidatePaths() {
  revalidatePath('/');
  revalidatePath('/games');
  revalidatePath('/movies');
  revalidatePath('/series');
  revalidatePath('/books');
  revalidatePath('/music');
  revalidatePath('/favorites');
  revalidatePath('/stats');
}

// Klucz: `${type}:${externalId}`. Compound key bo TMDB ma osobne przestrzenie ID
// dla movie/tv (np. movie/1402 = "W pogoni za szczęściem", tv/1402 = "The Walking
// Dead") i bez typu fałszywie oznaczalibyśmy itemy jako już dodane.
function getExistingLibraryIds(): Promise<Set<string>> {
  return mediaRepository.getLibraryKeys();
}

// Dla pozycji juz obecnych w bibliotece dokleja rekord z bazy (libraryItem), zeby
// modal szczegolow pokazywal prawdziwy status/ocene/tagi i edytowal po ID z bazy.
// Blad bazy nie psuje wynikow — wtedy modal pokaze tylko "W bibliotece".
async function attachLibraryItems(items: UnifiedMediaItem[]): Promise<UnifiedMediaItem[]> {
  const keys = items.filter((i) => i.isAdded).map((i) => `${i.type}:${i.externalId}`);
  if (keys.length === 0) return items;

  try {
    const byKey = await mediaRepository.getByLibraryKeys(keys);
    return items.map((i) => {
      const dbItem = i.isAdded ? byKey.get(`${i.type}:${i.externalId}`) : undefined;
      return dbItem ? { ...i, libraryItem: mapDatabaseItemToUnified(dbItem) } : i;
    });
  } catch (error) {
    console.error('Błąd odczytu rekordów biblioteki:', error);
    return items;
  }
}

export async function searchMediaAction(
  query: string,
  typeFilter?: MediaType | 'ALL'
): Promise<UnifiedMediaItem[]> {
  if (!query || query.length < 2) return [];

  const safeType = typeFilter || 'ALL';

  try {
    let rawResults: UnifiedMediaItem[] = [];

    // Odczyt "co juz mam" startuje rownolegle z zewnetrznymi API, nie po nich.
    // Blad bazy nie blokuje wynikow — wtedy po prostu bez oznaczen "juz masz".
    const existingIdsPromise = getExistingLibraryIds().catch((error) => {
      console.error('Błąd odczytu biblioteki przy wyszukiwaniu:', error);
      return new Set<string>();
    });

    const promises = [];

    if (safeType === 'ALL' || safeType === 'GAME') {
      promises.push(rawgClient.searchGames(query));
    }

    if (safeType === 'ALL' || safeType === 'MOVIE' || safeType === 'SERIES') {
      promises.push(
        tmdbClient.searchMoviesAndSeries(query).then((results) => {
          if (safeType === 'MOVIE') return results.filter((r) => r.type === 'MOVIE');
          if (safeType === 'SERIES') return results.filter((r) => r.type === 'SERIES');
          return results;
        })
      );
    }

    if (safeType === 'ALL' || safeType === 'ALBUM') {
      promises.push(spotifyClient.searchAlbums(query));
    }

    if (safeType === 'ALL' || safeType === 'BOOK') {
      const olPromise = openLibraryClient.searchBooks(query).then(async (books) => {
        const enrichedBooks = await Promise.all(
          books.map(async (book) => {
            const needsEnrichment =
              !book.metadata.description || !book.coverUrl || !book.metadata.pageCount;

            if (needsEnrichment) {
              const googleData = await googleBooksClient.enrichBookData(
                book.metadata.isbn,
                book.title,
                book.metadata.author
              );

              if (googleData) {
                if (!book.metadata.description) book.metadata.description = googleData.description;
                if (!book.metadata.pageCount) book.metadata.pageCount = googleData.pageCount;
                if (!book.metadata.googleRating)
                  book.metadata.googleRating = googleData.averageRating;
                if (!book.coverUrl && googleData.thumbnail) book.coverUrl = googleData.thumbnail;
              }

              if (!book.metadata.publisher) {
                const bnData = await bnClient.findBook(book.title, book.metadata.author);
                if (bnData) book.metadata.publisher = bnData.publisher;
              }
            }
            return book;
          })
        );

        return enrichedBooks;
      });

      promises.push(olPromise);
    }

    const resultsArrays = await Promise.all(promises);
    rawResults = resultsArrays.flat();

    const fuse = new Fuse(rawResults, {
      keys: [
        { name: 'title', weight: 1.0 }, // Tytuł najważniejszy
        { name: 'metadata.originalTitle', weight: 0.8 }, // Oryginalny tytuł (dla filmów)
        { name: 'metadata.author', weight: 0.9 }, // Autor książki
        { name: 'metadata.artist', weight: 0.7 }, // Artysta muzyczny
        { name: 'metadata.director', weight: 0.6 }, // Reżyser (jeśli dodamy w przyszłości)
        { name: 'metadata.actors', weight: 0.5 }, // Aktorzy (jeśli dodamy)
        { name: 'metadata.description', weight: 0.1 }, // Opis (mała waga, ale może pomóc)
      ],
      includeScore: true,
      threshold: 0.6,
      ignoreLocation: true,
      ignoreDiacritics: true,
    });

    const fusedResults = fuse.search(query);

    const existingIds = await existingIdsPromise;

    const topResults = fusedResults
      .map((result) => ({
        ...result.item,
        isAdded: existingIds.has(`${result.item.type}:${result.item.externalId}`),
      }))
      .slice(0, 20);

    return await attachLibraryItems(topResults);
  } catch (error) {
    console.error('Błąd wyszukiwania:', error);
    return [];
  }
}

// Nowa ksiazka dostaje domyslny format, streszczenie tylko swoj znacznik.
function initialMetadata(item: UnifiedMediaItem, asSummary: boolean) {
  if (item.type !== 'BOOK') return item.metadata;
  return asSummary
    ? toSummaryMetadata(item.metadata)
    : withBookFormat(item.metadata, DEFAULT_BOOK_FORMAT);
}

// asSummary: tylko dla ksiazek — zapis jako streszczenie (patrz core/book-summary.ts).
export async function addToLibraryAction(item: UnifiedMediaItem, asSummary = false) {
  try {
    const autoTags: string[] = [];

    if (item.metadata.platforms) autoTags.push(...item.metadata.platforms);
    if (item.metadata.categories) autoTags.push(...item.metadata.categories);
    if (item.metadata.originalType) autoTags.push(item.metadata.originalType);
    if (item.releaseDate) autoTags.push(item.releaseDate);
    if (item.type === 'ALBUM') {
      try {
        const spotifyId = item.externalId;

        const details = await spotifyClient.getAlbumDetails(spotifyId);

        if (details) {
          details.genres.forEach((g) => autoTags.push(g));
          if (item.metadata.artist) {
            autoTags.push(item.metadata.artist);
          }
        }
      } catch (err) {
        console.error('Warning: Nie udało się dociągnąć tagów ze Spotify przy dodawaniu', err);
      }
    }
    if (item.type === 'MOVIE' || item.type === 'SERIES') {
      try {
        const details = await tmdbClient.getDetails(item.externalId, item.type);

        if (details) {
          details.genres.forEach((g) => autoTags.push(g));

          if (details.director) autoTags.push(details.director);

          if (details.cast) {
            details.cast.slice(0, 5).forEach((actor) => autoTags.push(actor.name));
          }
        }
      } catch (err) {
        console.error('Warning: TMDB auto-tag failed', err);
      }
    }
    if (item.type === 'BOOK' && item.metadata.author) {
      autoTags.push(item.metadata.author);
    }

    const created = await mediaRepository.create({
      title: item.title,
      type: item.type,
      coverUrl: item.coverUrl ?? undefined,
      metadata: {
        ...initialMetadata(item, asSummary),
        externalId: item.externalId,
        releaseDate: item.releaseDate,
      },
      tags: autoTags,
    });

    revalidatePaths();

    // Swiezy rekord biblioteki — wyszukiwarka/DLC podpinaja go jako libraryItem,
    // wiec modal od razu edytuje pozycje po ID z bazy.
    return { success: true, item: mapDatabaseItemToUnified(created) };
  } catch (error) {
    console.error('Błąd dodawania:', error);
    return { success: false, error: 'Nie udało się dodać elementu' };
  }
}

export async function updateStatusAction(id: string, status: Status) {
  try {
    // Data ukonczenia (completedAt) jest ustawiana/czyszczona w repo na
    // podstawie statusu. createdAt zostaje nietkniete.
    await mediaRepository.updateStatus(id, status);

    revalidatePaths();

    return { success: true };
  } catch (error) {
    console.error('Błąd zmiany statusu:', error);
    return { success: false, error: 'Nie udało się zmienić statusu' };
  }
}

export async function updateMediaDetailsAction(
  id: string,
  rating: number | null,
  note: string | null
) {
  try {
    await mediaRepository.updateDetails(id, { rating, note });

    revalidatePaths();

    return { success: true };
  } catch (error) {
    console.error('Błąd aktualizacji detali:', error);
    return { success: false, error: 'Nie udało się zapisać.' };
  }
}

export async function addTagAction(itemId: string, tagName: string) {
  try {
    const normalizedTag = tagName.trim();
    if (!normalizedTag) return { success: false };

    await mediaRepository.addTag(itemId, normalizedTag);

    revalidatePaths();

    return { success: true };
  } catch (error) {
    console.error('Błąd dodawania tagu:', error);
    return { success: false };
  }
}

// AKCJA: Usuń Tag
export async function removeTagAction(itemId: string, tagName: string) {
  try {
    await mediaRepository.removeTag(itemId, tagName);
    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd usuwania tagu:', error);
    return { success: false };
  }
}

export async function deleteMediaAction(id: string) {
  try {
    await mediaRepository.delete(id);

    // Odświeżamy wszystko
    revalidatePaths();

    return { success: true };
  } catch (error) {
    console.error('Błąd usuwania:', error);
    return { success: false, error: 'Nie udało się usunąć elementu' };
  }
}

export async function getMediaDetailsAction(
  externalId: string,
  type: MediaType
): Promise<{ success: boolean; data: UnifiedMediaDetails | null }> {
  try {
    let details: UnifiedMediaDetails | null = null;

    if (type === 'ALBUM') {
      const albumData = await spotifyClient.getAlbumDetails(externalId);
      if (albumData) {
        details = {
          genres: albumData.genres,
          tracks: albumData.tracks,
        };
      }
    }

    if (type === 'MOVIE' || type === 'SERIES') {
      const tmdbData = await tmdbClient.getDetails(externalId, type);
      if (tmdbData) {
        details = {
          genres: tmdbData.genres,
          cast: tmdbData.cast,
          director: tmdbData.director,
          runtime: tmdbData.runtime,
          seasons: tmdbData.seasons,
          status: tmdbData.status,
          screenshots: tmdbData.screenshots,
        };
      }
    }

    if (type === 'GAME') {
      const [additions, gameDetails] = await Promise.all([
        rawgClient.getAdditions(externalId),
        rawgClient.getDetails(externalId),
      ]);
      // DLC juz obecne w bibliotece dostaja rekord z bazy — modal DLC nie zaproponuje
      // ponownego dodania (duplikaty), tylko pokaze/edytuje istniejacy wpis.
      let additionsWithLibrary: typeof additions = additions;
      if (additions.length > 0) {
        try {
          const byKey = await mediaRepository.getByLibraryKeys(
            additions.map((a) => `GAME:${a.externalId}`)
          );
          additionsWithLibrary = additions.map((a) => {
            const dbItem = byKey.get(`GAME:${a.externalId}`);
            return dbItem ? { ...a, libraryItem: mapDatabaseItemToUnified(dbItem) } : a;
          });
        } catch (error) {
          console.error('Błąd sprawdzania DLC w bibliotece:', error);
        }
      }
      details = {
        additions: additionsWithLibrary,
        publisher: gameDetails.publisher || undefined,
        description: gameDetails.description || undefined,
        screenshots: gameDetails.screenshots,
      };
    }

    return { success: true, data: details };
  } catch (error) {
    console.error(`Błąd pobierania detali dla ${type}:`, error);
    return { success: false, data: null };
  }
}

export async function toggleFavoriteAction(id: string, isFavorite: boolean) {
  try {
    await mediaRepository.toggleFavorite(id, isFavorite);

    revalidatePaths();

    return { success: true };
  } catch (error) {
    console.error('Błąd zmiany ulubionych:', error);
    return { success: false };
  }
}

// markProgress=false dla automatycznej synchronizacji (np. otwarcie modala
// ukonczonego serialu) — wtedy serial nie wskakuje na gore list.
export async function updateCompletedSeasonsAction(
  id: string,
  completedSeasons: number[],
  markProgress = true
) {
  try {
    await mediaRepository.updateCompletedSeasons(id, completedSeasons, markProgress);
    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd aktualizacji sezonów:', error);
    return { success: false };
  }
}

export async function toggleFlagAction(id: string, flagKey: string, value: boolean) {
  try {
    await mediaRepository.updateFlag(id, flagKey, value);
    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd zapisu flagi:', error);
    return { success: false };
  }
}

export async function moveSummaryToBooksAction(id: string) {
  try {
    const moved = await mediaRepository.moveSummaryToBooks(id);
    if (!moved) return { success: false };

    revalidatePaths();
    return { success: true, item: mapDatabaseItemToUnified(moved) };
  } catch (error) {
    console.error('Błąd przenoszenia streszczenia do książek:', error);
    return { success: false };
  }
}

// Papier albo ebook (null = bez oznaczenia).
export async function setBookFormatAction(id: string, format: BookFormat | null) {
  try {
    if (format !== null && !isBookFormat(format)) return { success: false };

    const updated = await mediaRepository.setBookFormat(id, format);
    if (!updated) return { success: false };

    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd zapisu formatu książki:', error);
    return { success: false };
  }
}

// Reczna kolejnosc z przeciagania kart. Przyjmuje nowe znaczniki czasu (ms)
// dla pozycji z okna zmiany (zwykle jednej, patrz core/reorder.ts).
export async function reorderMediaAction(updates: { id: string; orderAt: number }[]) {
  try {
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 500) {
      return { success: false };
    }

    const valid = updates.every(
      (u) => typeof u.id === 'string' && u.id.length > 0 && Number.isFinite(u.orderAt)
    );
    if (!valid) return { success: false };

    await mediaRepository.setOrderAt(
      updates.map((u) => ({ id: u.id, orderAt: new Date(u.orderAt) }))
    );
    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd zapisu kolejności:', error);
    return { success: false };
  }
}
