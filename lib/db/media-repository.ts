// lib/db/media-repository.ts
import { PrismaPg } from '@prisma/adapter-pg';
import { MediaItem, MediaType, Prisma, PrismaClient, Status, Tag } from '@prisma/client';

import { sortTimestamp, wishlistTimestamp } from '@/core/activity';
import { type BookFormat, type BookMetadata, withBookFormat } from '@/core/book-format';
import { isSummary, toBookMetadata } from '@/core/book-summary';
import type { LibraryEntry } from '@/core/library-search';
import { type Shelf, defaultStatus, isOnWishlist, shelfOf, wishlistAtOf } from '@/core/shelf';
import { TagInput, manualTagCategory } from '@/core/tags';
import type { MediaTexts, ReviewChanges } from '@/core/types/media';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;

// --- REPOZYTORIUM ---

export type CreateMediaInput = {
  title: string;
  type: MediaType;
  shelf: Shelf;
  coverUrl?: string;
  metadata?: Record<string, any>;
  tags?: TagInput[];
  createdAt?: Date;
};

// Tag dopisany kiedys recznie ma kategorie OTHER; gdy to samo haslo przychodzi z API,
// znamy juz jego prawdziwa kategorie.
async function promoteManualTags(tags: TagInput[]) {
  const categories = [...new Set(tags.map((tag) => tag.category))].filter((c) => c !== 'OTHER');
  await Promise.all(
    categories.map((category) =>
      db.tag.updateMany({
        where: {
          category: 'OTHER',
          name: { in: tags.filter((tag) => tag.category === category).map((tag) => tag.name) },
        },
        data: { category },
      })
    )
  );
}

// Tag bez zadnej pozycji nie jest nigdzie widoczny, wiec znika razem z ostatnia
async function deleteUnusedTags(names: string[]) {
  await db.tag.deleteMany({ where: { name: { in: names }, items: { none: {} } } });
}

// Sortowanie malejaco po sortTimestamp (patrz core/activity.ts):
// - recznie przeciagnieta pozycja -> orderAt,
// - w przeciwnym razie max(createdAt, completedAt, lastProgressAt).
// Ukonczenie / nowy sezon czyszcza orderAt, wiec i tak wypychaja na gore.
// Edycje (ulubione/ocena/notatka) nie ruszaja zadnej z tych dat.
// Drugorzedny klucz: stabilne id (UUID), malejaco.
function byActivity(a: MediaItem, b: MediaItem): number {
  return byTimestamp(sortTimestamp, a, b);
}

function byTimestamp(timestamp: (item: MediaItem) => number, a: MediaItem, b: MediaItem): number {
  const diff = timestamp(b) - timestamp(a);
  if (diff !== 0) return diff;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

const WISHLIST_GAP_MS = 1000;

// Nowa pozycja staje na koncu swojej listy "Do sprawdzenia"
async function endOfWishlist(type: MediaType): Promise<Date> {
  const last = (await mediaRepository.getWishlist(type)).at(-1);
  return last ? new Date(wishlistTimestamp(last) - WISHLIST_GAP_MS) : new Date();
}

// Pola `metadata`, ktore zmieniaja sie razem ze statusem albo wpisaniem na liste
const SNAPSHOT_MARKS = ['wishlistAt', 'lastProgressAt', 'summary', 'flags'] as const;

// Tyle trzeba, zeby cofnac zmiane statusu bez utraty dat.
export type StatusSnapshot = Pick<
  MediaItem,
  'status' | 'createdAt' | 'completedAt' | 'abandonedAt' | 'orderAt'
> & { marks: Partial<Record<(typeof SNAPSHOT_MARKS)[number], unknown>> };

function snapshotOf(item: MediaItem): StatusSnapshot {
  const metadata = metadataOf(item);
  return {
    status: item.status,
    createdAt: item.createdAt,
    completedAt: item.completedAt,
    abandonedAt: item.abandonedAt,
    orderAt: item.orderAt,
    marks: Object.fromEntries(
      SNAPSHOT_MARKS.filter((key) => key in metadata).map((key) => [key, metadata[key]])
    ),
  };
}

function metadataOf(item: Pick<MediaItem, 'metadata'>): Record<string, unknown> {
  return { ...(item.metadata as Record<string, unknown> | null) };
}

export const mediaRepository = {
  // Streszczenia ksiazek — jedyne miejsce, ktore je zwraca jako liste.
  getSummaries: async () => {
    const items = await db.mediaItem.findMany({
      where: { type: 'BOOK', metadata: { path: ['summary'], equals: true } },
      include: { tags: true },
    });
    return items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  // Lista "Do sprawdzenia" w ustalonej kolejnosci — jedyne miejsce, ktore zwraca ja jako liste.
  getWishlist: async (type?: MediaType) => {
    const rows = await db.mediaItem.findMany({
      where: {
        type,
        OR: [
          { status: 'BACKLOG' },
          { metadata: { path: ['wishlistAt'], not: Prisma.AnyNull } }, // takze z biblioteki
        ],
      },
      include: { tags: true },
    });
    return rows.filter(isOnWishlist).sort((a, b) => byTimestamp(wishlistTimestamp, a, b));
  },

  // Cala biblioteka albo jeden typ. Bez streszczen ksiazek (patrz getSummaries) i bez listy
  // "Do sprawdzenia" (patrz getWishlist).
  getAll: async (type?: MediaType) => {
    const rows = await db.mediaItem.findMany({
      where: { type, status: { not: 'BACKLOG' } },
      include: {
        tags: true,
      },
    });
    return rows.filter((i) => shelfOf(i) === 'library').sort(byActivity);
  },

  // Klucze `${type}:${externalId}` wszystkiego, co jest w bazie, do oznaczania "juz masz"
  // w wyszukiwarce. `ownedOnly` pomija liste "Do sprawdzenia" (np. "masz 2 z 5" przy serii).
  // Same dwie kolumny zamiast getAll() z tagami i calym metadata (~3.5x szybciej).
  getLibraryKeys: async ({ ownedOnly = false } = {}): Promise<Set<string>> => {
    const rows = await db.$queryRaw<{ type: string; externalId: string }[]>(
      Prisma.sql`SELECT type::text AS type, metadata->>'externalId' AS "externalId"
                 FROM "MediaItem"
                 WHERE metadata->>'externalId' IS NOT NULL
                   AND (NOT ${ownedOnly}::boolean OR status <> 'BACKLOG'
                        OR COALESCE(metadata->>'summary', '') = 'true')`
    );
    return new Set(rows.map((r) => `${r.type}:${r.externalId}`));
  },

  // Pelne rekordy (z tagami) dla podanych kluczy `${type}:${externalId}` — tylko dla
  // trafien, zeby modal szczegolow z wyszukiwarki dzialal na rekordzie z bazy.
  getByLibraryKeys: async (keys: string[]) => {
    if (keys.length === 0) return new Map<string, MediaItem & { tags: Tag[] }>();
    const rows = await db.$queryRaw<{ id: string; key: string }[]>(
      Prisma.sql`SELECT id, type::text || ':' || (metadata->>'externalId') AS key
                 FROM "MediaItem"
                 WHERE type::text || ':' || (metadata->>'externalId') = ANY(${keys})`
    );
    const items = await db.mediaItem.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      include: { tags: true },
    });
    const byId = new Map(items.map((i) => [i.id, i]));
    const result = new Map<string, MediaItem & { tags: Tag[] }>();
    rows.forEach((r) => {
      const item = byId.get(r.id);
      // Przy duplikatach bierzemy pierwszy — wystarczy do edycji z modala
      if (item && !result.has(r.key)) result.set(r.key, item);
    });
    return result;
  },

  // Lekki spis wszystkiego (ze streszczeniami i lista "Do sprawdzenia") do wyszukiwarki Ctrl+K, najnowsze
  // na poczatku. Same potrzebne pola, bez tagow i opisow.
  getSearchEntries: async (): Promise<LibraryEntry[]> => {
    const rows = await db.$queryRaw<
      (LibraryEntry & {
        createdAt: Date;
        completedAt: Date | null;
        orderAt: Date | null;
        lastProgressAt: string | null;
      })[]
    >(
      Prisma.sql`SELECT id, title, type::text AS type, status::text AS status, "coverUrl",
                        "createdAt", "completedAt", "orderAt",
                        metadata->>'releaseDate' AS "releaseDate",
                        metadata->>'originalTitle' AS "originalTitle",
                        COALESCE(metadata->>'author', metadata->>'artist') AS creator,
                        metadata->>'lastProgressAt' AS "lastProgressAt",
                        COALESCE(metadata->>'summary', '') = 'true' AS "isSummary"
                 FROM "MediaItem"`
    );
    return rows
      .map(({ createdAt, completedAt, orderAt, lastProgressAt, ...entry }) => ({
        entry,
        ts: sortTimestamp({ createdAt, completedAt, orderAt, metadata: { lastProgressAt } }),
      }))
      .sort((a, b) => b.ts - a.ts)
      .map(({ entry }) => entry);
  },

  getById: async (id: string) =>
    db.mediaItem.findUnique({ where: { id }, include: { tags: true } }),

  // Opis i tlo do okna szczegolow (listy ich nie wysylaja, patrz core/metadata-fields.ts)
  getTexts: async (id: string): Promise<MediaTexts> => {
    const item = await db.mediaItem.findUnique({ where: { id }, select: { metadata: true } });
    const metadata = (item?.metadata ?? {}) as {
      overview?: string;
      description?: string;
      backdropUrl?: string;
    };
    return {
      description: metadata.overview || metadata.description || null,
      backdropUrl: metadata.backdropUrl || null,
    };
  },

  // Dodawanie nowego elementu
  create: async (data: CreateMediaInput) => {
    await promoteManualTags(data.tags ?? []);
    return await db.mediaItem.create({
      data: {
        title: data.title,
        type: data.type,
        coverUrl: data.coverUrl,
        metadata: data.metadata ?? Prisma.JsonNull,
        status: defaultStatus(data.type, data.shelf),
        createdAt: data.createdAt,
        orderAt: data.shelf === 'wishlist' ? await endOfWishlist(data.type) : undefined,
        tags: {
          connectOrCreate: data.tags?.map((tag) => ({
            where: { name: tag.name },
            create: { name: tag.name, category: tag.category },
          })),
        },
      },
      // Z tagami — wynik wraca do UI jako gotowy rekord biblioteki
      include: { tags: true },
    });
  },

  // Zmiana statusu. Przy przejsciu na COMPLETED ustawiamy completedAt=now() i
  // czyscimy reczna pozycje (orderAt), wiec element wskakuje na gore. Cofniecie
  // statusu z COMPLETED czysci completedAt. Tak samo abandonedAt przy ABANDONED.
  // createdAt NIE jest ruszany, z jednym wyjatkiem: pozycja z "Do sprawdzenia" trafia do
  // biblioteki jak nowo dodana, z dzisiejsza data (streszczenie staje sie wtedy ksiazka).
  // Pozycja z biblioteki nie cofa sie do BACKLOG, tylko trafia na liste dodatkowo, a kazda
  // zmiana statusu ja z listy zdejmuje. `previous` sluzy do cofniecia zmiany.
  updateStatus: async (id: string, status: Status) => {
    const current = await db.mediaItem.findUniqueOrThrow({
      where: { id },
      include: { tags: true },
    });
    const previous = snapshotOf(current);
    if (status === 'BACKLOG') return mediaRepository.setWishlisted(id, true);

    const wasQueued = !!wishlistAtOf(current.metadata);
    const statusChanged = current.status !== status;
    if (!statusChanged && !wasQueued) return { item: current, previous };

    const now = new Date();
    const completed = status === 'COMPLETED';
    const entersLibrary = shelfOf(current) !== 'library';
    // Powrot do pozycji z listy to postep, wiec wskakuje ona na gore biblioteki
    const resumed = wasQueued && status !== 'ABANDONED';

    let metadata = metadataOf(current);
    if (isSummary(metadata)) metadata = toBookMetadata(metadata as BookMetadata);
    delete metadata.wishlistAt;
    if (resumed) metadata.lastProgressAt = now.toISOString();

    const item = await db.mediaItem.update({
      where: { id },
      data: {
        status,
        // Film obejrzany ponownie zachowuje date pierwszego ukonczenia
        ...(statusChanged && {
          completedAt: completed ? now : null,
          abandonedAt: status === 'ABANDONED' ? now : null,
        }),
        ...((completed || entersLibrary || resumed) && { orderAt: null }),
        ...(entersLibrary && { createdAt: now }),
        ...(wasQueued && { metadata: metadata as Prisma.InputJsonObject }),
      },
      include: { tags: true },
    });
    return { item, previous };
  },

  // Wpisanie pozycji z biblioteki albo streszczenia na koniec listy "Do sprawdzenia" i zdjecie
  // z niej. Pozycji, ktora jest tylko na liscie (BACKLOG), to nie dotyczy.
  setWishlisted: async (id: string, wishlisted: boolean) => {
    const current = await db.mediaItem.findUniqueOrThrow({
      where: { id },
      include: { tags: true },
    });
    const previous = snapshotOf(current);
    if (shelfOf(current) === 'wishlist' || isOnWishlist(current) === wishlisted) {
      return { item: current, previous };
    }

    const metadata = metadataOf(current);
    if (wishlisted) metadata.wishlistAt = (await endOfWishlist(current.type)).toISOString();
    else delete metadata.wishlistAt;
    const item = await db.mediaItem.update({
      where: { id },
      data: { metadata: metadata as Prisma.InputJsonObject },
      include: { tags: true },
    });
    return { item, previous };
  },

  restoreStatus: async (id: string, snapshot: StatusSnapshot) => {
    const { status, createdAt, completedAt, abandonedAt, orderAt, marks } = snapshot;
    const current = await db.mediaItem.findUniqueOrThrow({ where: { id } });
    const metadata = metadataOf(current);
    SNAPSHOT_MARKS.forEach((key) => {
      if (key in marks) metadata[key] = marks[key];
      else delete metadata[key];
    });
    return db.mediaItem.update({
      where: { id },
      data: {
        status,
        createdAt,
        completedAt,
        abandonedAt,
        orderAt,
        metadata: metadata as Prisma.InputJsonObject,
      },
      include: { tags: true },
    });
  },

  // Reczna kolejnosc z przeciagania: zapis wielu znacznikow w jednej transakcji.
  setOrderAt: async (updates: { id: string; orderAt: Date }[]) => {
    return db.$transaction(
      updates.map((u) =>
        db.mediaItem.update({
          where: { id: u.id },
          data: { orderAt: u.orderAt },
        })
      )
    );
  },

  // Kolejnosc na liscie "Do sprawdzenia". Pozycja z biblioteki ma tu wlasne miejsce
  // (metadata.wishlistAt), wiec jej kolejnosc w bibliotece sie nie zmienia.
  setWishlistOrder: async (updates: { id: string; orderAt: Date }[]) => {
    const rows = await db.mediaItem.findMany({
      where: { id: { in: updates.map((u) => u.id) } },
      select: { id: true, metadata: true },
    });
    const queued = new Set(rows.filter((r) => wishlistAtOf(r.metadata)).map((r) => r.id));
    return db.$transaction(
      updates.map(({ id, orderAt }) =>
        queued.has(id)
          ? db.$executeRaw`UPDATE "MediaItem"
              SET metadata = jsonb_set(metadata, '{wishlistAt}', to_jsonb(${orderAt.toISOString()}::text))
              WHERE id = ${id} AND metadata->>'wishlistAt' IS NOT NULL`
          : db.mediaItem.updateMany({ where: { id, status: 'BACKLOG' }, data: { orderAt } })
      )
    );
  },

  // Zapisuje tylko podane pola — pominiete zostaja w bazie bez zmian.
  updateDetails: async (id: string, changes: ReviewChanges) => {
    const { rating, note } = changes;
    return db.mediaItem.update({
      where: { id },
      data: {
        // 0 = "brak oceny" (domyslna wartosc gwiazdek w modalu) -> zapisujemy null
        ...(rating !== undefined && { rating: rating && rating > 0 ? rating : null }),
        // Pusta notatka (np. wyczyszczona przy autozapisie) = brak notatki
        ...(note !== undefined && { note: note?.trim() ? note : null }),
      },
    });
  },

  // Zwraca nazwe zapisanego tagu: "horror" podpina istniejacy "Horror" zamiast
  // tworzyc drugi tag rozniacy sie wielkoscia liter.
  addTag: async (mediaId: string, tagName: string): Promise<string> => {
    const existing =
      (await db.tag.findUnique({ where: { name: tagName } })) ??
      (await db.tag.findFirst({ where: { name: { equals: tagName, mode: 'insensitive' } } }));
    const name = existing?.name ?? tagName;

    await db.mediaItem.update({
      where: { id: mediaId },
      data: {
        tags: {
          connectOrCreate: {
            where: { name },
            create: { name, category: manualTagCategory(name) },
          },
        },
      },
    });
    return name;
  },

  // Gatunki, ktore ma wiekszosc albumow danego wykonawcy w bibliotece
  getArtistGenres: async (artist: string): Promise<string[]> => {
    const albums = await db.mediaItem.findMany({
      where: { type: 'ALBUM', tags: { some: { name: artist, category: 'CREATOR' } } },
      select: { tags: { where: { category: 'GENRE' }, select: { name: true } } },
    });
    const counts = new Map<string, number>();
    albums.forEach((album) =>
      album.tags.forEach(({ name }) => counts.set(name, (counts.get(name) ?? 0) + 1))
    );
    return [...counts].filter(([, count]) => count * 2 > albums.length).map(([name]) => name);
  },

  removeTag: async (mediaId: string, tagName: string) => {
    const item = await db.mediaItem.update({
      where: { id: mediaId },
      data: {
        tags: {
          disconnect: { name: tagName },
        },
      },
    });
    await deleteUnusedTags([tagName]);
    return item;
  },

  delete: async (id: string) => {
    const item = await db.mediaItem.delete({
      where: { id },
      include: { tags: true },
    });
    await deleteUnusedTags(item.tags.map((tag) => tag.name));
    return item;
  },

  toggleFavorite: async (id: string, isFavorite: boolean) => {
    return db.mediaItem.update({
      where: { id },
      data: { isFavorite },
    });
  },

  updateCompletedSeasons: async (id: string, completedSeasons: number[], markProgress = true) => {
    const item = await db.mediaItem.findUnique({ where: { id } });
    if (!item) return;

    const metadata = (item.metadata as Record<string, any>) || {};
    const previous: number[] = Array.isArray(metadata.completedSeasons)
      ? metadata.completedSeasons
      : [];

    // Zaznaczenie NOWEGO sezonu = postep -> serial wskakuje na gore list
    // (odznaczenie sezonu nie przesuwa pozycji). Postep czysci tez reczna
    // pozycje z przeciagania.
    const progressed = markProgress && completedSeasons.some((n) => !previous.includes(n));
    if (progressed) {
      metadata.lastProgressAt = new Date().toISOString();
    }
    metadata.completedSeasons = completedSeasons;

    return db.mediaItem.update({
      where: { id },
      data: { metadata, ...(progressed && { orderAt: null }) },
    });
  },

  // Niestandardowe flagi trzymane w metadata.flags. value=true ustawia,
  // value=false usuwa klucz (brak = wylaczona).
  updateFlag: async (id: string, flagKey: string, value: boolean) => {
    const item = await db.mediaItem.findUnique({ where: { id } });
    if (!item) return;

    const metadata = (item.metadata as Record<string, any>) || {};
    const flags = { ...(metadata.flags || {}) };
    if (value) {
      flags[flagKey] = true;
    } else {
      delete flags[flagKey];
    }
    metadata.flags = flags;

    return db.mediaItem.update({
      where: { id },
      data: { metadata },
    });
  },

  // Streszczenie -> zwykla ksiazka, jakby dodana teraz (data dodania = dzis, "W trakcie").
  moveSummaryToBooks: async (id: string) => {
    const item = await db.mediaItem.findUnique({ where: { id } });
    if (!item || item.type !== 'BOOK' || !isSummary(item.metadata)) return null;

    return db.mediaItem.update({
      where: { id },
      data: {
        metadata: toBookMetadata(item.metadata as BookMetadata) as Prisma.InputJsonObject,
        status: Status.IN_PROGRESS,
        createdAt: new Date(),
      },
      include: { tags: true },
    });
  },

  // Format ksiazki (papier / ebook / null = bez oznaczenia) — jednym zapisem ustawia
  // wybrany i zdejmuje drugi. Pozycje innego typu zostawia bez zmian.
  setBookFormat: async (id: string, format: BookFormat | null) => {
    const item = await db.mediaItem.findUnique({ where: { id } });
    if (!item || item.type !== 'BOOK') return null;

    const metadata = withBookFormat(item.metadata as BookMetadata | null, format);
    return db.mediaItem.update({
      where: { id },
      data: { metadata: metadata as Prisma.InputJsonObject },
    });
  },
};
