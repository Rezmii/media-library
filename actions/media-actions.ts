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
import type { Shelf } from '@/core/shelf';
import {
  TagInput,
  bookGenreTags,
  creatorTags,
  genreTags,
  normalizeAuthor,
  platformTags,
  uniqueTags,
  yearTags,
} from '@/core/tags';
import { ReviewChanges, SearchMediaResult, UnifiedMediaItem } from '@/core/types/media';

import { googleBooksClient } from '@/lib/api-clients/google-books';
import { openLibraryClient } from '@/lib/api-clients/open-library';
import { rawgClient } from '@/lib/api-clients/rawg';
import { spotifyClient } from '@/lib/api-clients/spotify';
import { tmdbClient } from '@/lib/api-clients/tmdb';
import { getBookData } from '@/lib/book-data';
import { type StatusSnapshot, mediaRepository } from '@/lib/db/media-repository';

function revalidatePaths() {
  revalidatePath('/');
  revalidatePath('/games');
  revalidatePath('/movies');
  revalidatePath('/series');
  revalidatePath('/books');
  revalidatePath('/music');
  revalidatePath('/favorites');
  revalidatePath('/stats');
  revalidatePath('/wishlist');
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
): Promise<SearchMediaResult> {
  if (!query || query.length < 2) return { items: [], failedSources: [] };

  const safeType = typeFilter || 'ALL';

  try {
    // Odczyt "co juz mam" startuje rownolegle z zewnetrznymi API, nie po nich.
    // Blad bazy nie blokuje wynikow — wtedy po prostu bez oznaczen "juz masz".
    const existingIdsPromise = getExistingLibraryIds().catch((error) => {
      console.error('Błąd odczytu biblioteki przy wyszukiwaniu:', error);
      return new Set<string>();
    });

    const sources: { label: string; results: Promise<UnifiedMediaItem[]> }[] = [];

    if (safeType === 'ALL' || safeType === 'GAME') {
      sources.push({ label: 'RAWG (gry)', results: rawgClient.searchGames(query) });
    }

    if (safeType === 'ALL' || safeType === 'MOVIE' || safeType === 'SERIES') {
      sources.push({
        label: 'TMDB (filmy i seriale)',
        results: tmdbClient.searchMoviesAndSeries(query).then((results) => {
          if (safeType === 'MOVIE') return results.filter((r) => r.type === 'MOVIE');
          if (safeType === 'SERIES') return results.filter((r) => r.type === 'SERIES');
          return results;
        }),
      });
    }

    if (safeType === 'ALL' || safeType === 'ALBUM') {
      sources.push({ label: 'Spotify (albumy)', results: spotifyClient.searchAlbums(query) });
    }

    if (safeType === 'ALL' || safeType === 'BOOK') {
      const olPromise = openLibraryClient.searchBooks(query).then(async (books) => {
        // Opis i dane wydania dochodza dopiero w oknie i przy dodawaniu (lib/book-data.ts).
        return Promise.all(
          books.map(async (book) =>
            book.coverUrl
              ? book
              : {
                  ...book,
                  coverUrl: await googleBooksClient.findCover({
                    titles: [book.title],
                    author: book.metadata.author,
                  }),
                }
          )
        );
      });

      sources.push({ label: 'Open Library (książki)', results: olPromise });
    }

    // Awaria jednego serwisu nie zabiera wynikow z pozostalych.
    const settled = await Promise.allSettled(sources.map((s) => s.results));
    const rawResults: UnifiedMediaItem[] = [];
    const failedSources: string[] = [];
    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        rawResults.push(...result.value);
      } else {
        console.error('Błąd wyszukiwania:', result.reason);
        failedSources.push(sources[index].label);
      }
    });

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

    return { items: await attachLibraryItems(topResults), failedSources };
  } catch (error) {
    console.error('Błąd wyszukiwania:', error);
    return { items: [], failedSources: ['wyszukiwarka'] };
  }
}

// Nowa ksiazka dostaje domyslny format, streszczenie tylko swoj znacznik.
function initialMetadata(item: UnifiedMediaItem, shelf: Shelf) {
  // Hasla z katalogu sluza tylko do odczytania gatunkow, nie zapisujemy ich
  const metadata = { ...item.metadata };
  delete metadata.subjects;

  if (item.type !== 'BOOK') return metadata;
  return shelf === 'summaries'
    ? toSummaryMetadata(metadata)
    : withBookFormat(metadata, DEFAULT_BOOK_FORMAT);
}

// Opis, wydawca, strony i tlumacz. Gdy katalog nie odpowiada, ksiazka i tak sie dodaje,
// a bez listy tlumaczy okno samo ponowi pobieranie (core/book-data.ts).
async function loadBookMetadata({ externalId, title, metadata }: UnifiedMediaItem) {
  const { incomplete, translators, ...data } = await getBookData({
    externalId,
    title,
    author: metadata.author,
  });
  const known = Object.fromEntries(Object.entries(data).filter(([, value]) => value));
  return incomplete ? known : { ...known, translators };
}

// Tagi nadawane przy dodawaniu. Zasady nazw i kategorii: core/tags.ts.
async function collectAutoTags(item: UnifiedMediaItem): Promise<TagInput[]> {
  const year = yearTags(item.releaseDate);
  try {
    return uniqueTags([...(await collectTypeTags(item)), ...year]);
  } catch (error) {
    // Brak odpowiedzi zewnetrznego API nie blokuje dodania pozycji
    console.error('Nie udało się dobrać tagów przy dodawaniu:', error);
    return year;
  }
}

async function collectTypeTags(item: UnifiedMediaItem): Promise<TagInput[]> {
  const { metadata } = item;

  if (item.type === 'MOVIE' || item.type === 'SERIES') {
    const details = await tmdbClient.getDetails(item.externalId, item.type);
    return [
      ...genreTags(details.genres, details.keywords),
      ...creatorTags([
        details.directors[0]?.name,
        ...details.cast.slice(0, 5).map((actor) => actor.name),
      ]),
    ];
  }

  if (item.type === 'GAME') {
    let genres: string[] = metadata.categories ?? [];
    let platforms: string[] = metadata.platforms ?? [];
    // DLC z okna gry przychodzi bez gatunkow i platform
    if (genres.length === 0 || platforms.length === 0) {
      const details = await rawgClient.getDetails(item.externalId).catch((error) => {
        console.error('Nie udało się dobrać tagów z RAWG:', error);
        return null; // zostaja tagi gry, do ktorej nalezy DLC
      });
      if (genres.length === 0) genres = details?.genres ?? [];
      if (platforms.length === 0) platforms = details?.platforms ?? [];
    }
    const tags = [...genreTags(genres), ...platformTags(platforms)];
    if (tags.length > 0 || !metadata.parentGameId) return tags;

    const parentKey = `GAME:${metadata.parentGameId}`;
    const parent = (await mediaRepository.getByLibraryKeys([parentKey])).get(parentKey);
    return (parent?.tags ?? []).filter((t) => t.category === 'GENRE' || t.category === 'PLATFORM');
  }

  if (item.type === 'BOOK') {
    // Tylko pierwszy autor: dalej Open Library dopisuje tlumaczy i warianty pisowni
    const author: string | undefined = metadata.authors?.[0] ?? metadata.author;
    return [
      ...bookGenreTags(metadata.subjects ?? metadata.categories),
      ...creatorTags([author && normalizeAuthor(author)]),
    ];
  }

  // Album: osobny tag dla kazdego wykonawcy. Spotify rzadko podaje gatunki, wtedy
  // bierzemy je z albumow tego wykonawcy, ktore juz sa w bibliotece.
  const artists: string[] = metadata.artists ?? (metadata.artist ? [metadata.artist] : []);
  const spotifyGenres = await spotifyClient.getAlbumGenres(item.externalId).catch((error) => {
    console.error('Nie udało się dobrać gatunków ze Spotify:', error);
    return [];
  });
  let genres = genreTags(spotifyGenres);
  if (genres.length === 0 && artists[0]) {
    genres = genreTags(await mediaRepository.getArtistGenres(artists[0]));
  }
  return [...genres, ...creatorTags(artists)];
}

// shelf: gdzie pozycja ma trafic (patrz core/shelf.ts); `summaries` tylko dla ksiazek.
export async function addToLibraryAction(item: UnifiedMediaItem, shelf: Shelf = 'library') {
  try {
    // Na liste "Do sprawdzenia" mozna wpisac takze to, co juz jest w bibliotece:
    // ten sam rekord, bez drugiej kopii.
    if (shelf === 'wishlist') {
      const key = `${item.type}:${item.externalId}`;
      const existing = (await mediaRepository.getByLibraryKeys([key])).get(key);
      if (existing) {
        const { item: queued } = await mediaRepository.setWishlisted(existing.id, true);
        revalidatePaths();
        return { success: true, item: mapDatabaseItemToUnified(queued) };
      }
    }

    const created = await mediaRepository.create({
      title: item.title,
      type: item.type,
      shelf,
      coverUrl: item.coverUrl ?? undefined,
      metadata: {
        ...initialMetadata(item, shelf),
        ...(item.type === 'BOOK' && (await loadBookMetadata(item))),
        externalId: item.externalId,
        releaseDate: item.releaseDate,
      },
      tags: await collectAutoTags(item),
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
    // Daty (ukonczenia, porzucenia, dodania) ustawia repo na podstawie statusu.
    const { item, previous } = await mediaRepository.updateStatus(id, status);

    revalidatePaths();

    return { success: true, item: mapDatabaseItemToUnified(item), previous };
  } catch (error) {
    console.error('Błąd zmiany statusu:', error);
    return { success: false, error: 'Nie udało się zmienić statusu' };
  }
}

// Pozycja z biblioteki albo streszczenie: wpisanie na liste "Do sprawdzenia" i zdjecie z niej.
export async function setWishlistedAction(id: string, wishlisted: boolean) {
  try {
    const { item, previous } = await mediaRepository.setWishlisted(id, wishlisted);
    revalidatePaths();
    return { success: true, item: mapDatabaseItemToUnified(item), previous };
  } catch (error) {
    console.error('Błąd zapisu listy Do sprawdzenia:', error);
    return { success: false, error: 'Nie udało się zapisać zmian' };
  }
}

// "Cofnij" po zmianie statusu albo listy: przywraca tez daty i miejsce na liscie.
export async function restoreStatusAction(id: string, previous: StatusSnapshot) {
  try {
    const item = await mediaRepository.restoreStatus(id, previous);
    revalidatePaths();
    return { success: true, item: mapDatabaseItemToUnified(item) };
  } catch (error) {
    console.error('Błąd cofania zmiany statusu:', error);
    return { success: false };
  }
}

export async function updateMediaDetailsAction(id: string, changes: ReviewChanges) {
  try {
    await mediaRepository.updateDetails(id, changes);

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

    const tag = await mediaRepository.addTag(itemId, normalizedTag);

    revalidatePaths();

    return { success: true, tag };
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
export async function reorderMediaAction(
  updates: { id: string; orderAt: number }[],
  shelf: 'library' | 'wishlist' = 'library'
) {
  try {
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 500) {
      return { success: false };
    }

    const valid = updates.every(
      (u) => typeof u.id === 'string' && u.id.length > 0 && Number.isFinite(u.orderAt)
    );
    if (!valid) return { success: false };

    const entries = updates.map((u) => ({ id: u.id, orderAt: new Date(u.orderAt) }));
    if (shelf === 'wishlist') await mediaRepository.setWishlistOrder(entries);
    else await mediaRepository.setOrderAt(entries);
    revalidatePaths();
    return { success: true };
  } catch (error) {
    console.error('Błąd zapisu kolejności:', error);
    return { success: false };
  }
}
