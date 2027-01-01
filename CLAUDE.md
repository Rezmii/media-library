# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projekt

Osobisty agregator mediów (gry, filmy, seriale, książki, albumy muzyczne) — Next.js 16 (App Router) + React 19 + TypeScript, Tailwind 4, shadcn/ui (styl `new-york`, baza `zinc`), Prisma 7 + PostgreSQL (Supabase). UI jest po polsku, `<html lang="pl">`, motyw wymuszony na `dark` (brak systemowego).

**Aplikacja celowo nie ma logowania** (decyzja Bartka, 31.12.2026): każdy, kto zna adres, może czytać i zmieniać dane. Nie zgłaszaj tego jako błędu i nie dodawaj logowania bez prośby.

## Komendy

```bash
npm run dev         # Next dev server
npm run build       # produkcyjny build
npm run start       # serwer produkcyjny
npm run lint        # eslint (eslint-config-next)
npm run postinstall # uruchamia automatycznie `prisma generate`

# Prisma (CLI używa prisma.config.ts -> DIRECT_URL z .env)
npx prisma migrate dev --name <nazwa>
npx prisma migrate deploy
npx prisma studio
npx prisma generate
```

Brak konfiguracji testów — nie ma frameworka testowego ani skryptu `test`.

## Wymagane zmienne środowiskowe

Plik `.env` w roocie musi definiować:

- `DATABASE_URL` — connection string z poolerem (używany przez aplikację runtime)
- `DIRECT_URL` — bezpośrednie połączenie (używane przez Prisma CLI do migracji, patrz `prisma.config.ts`)
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` — albumy (Client Credentials Flow)
- `RAWG_API_KEY` — gry
- `TMDB_API_KEY` — filmy/seriale (zapytania w `pl-PL`)
- `GOOGLE_BOOKS_API_KEY` — uzupełnianie metadanych książek
- `MDBLIST_API_KEY` — oceny krytyków filmów i seriali (opcjonalny; bez niego ocen nie ma, reszta działa)

## Architektura

Aplikacja jest cienką warstwą RSC nad jednym modelem Prisma `MediaItem`, z agregacją wielu zewnętrznych API w jeden wspólny kształt.

### Przepływ danych

```
External APIs → lib/api-clients/* → actions/media-actions.ts (server actions)
                                              ↓
              UI components ← core/mappers/media-mapper.ts ← lib/db/media-repository.ts ← Prisma
                       ↑                                              ↑
            UnifiedMediaItem (core/types/media.ts) — wspólny kształt UI
```

- **`lib/db/media-repository.ts`** — jedyne miejsce dotykające Prismy. Eksportuje singleton `db` (cache na `globalThis` dla dev) używający adaptera `@prisma/adapter-pg`. Wszystkie inne moduły wołają `mediaRepository.*`, nie `db.*`.
- **`actions/media-actions.ts`** — wszystkie mutacje (`'use server'`). Każda mutacja kończy się `revalidatePaths()` która ręcznie odświeża `/`, `/games`, `/movies`, `/series`, `/books`, `/music`, `/wishlist`. Dodając nową stronę z biblioteką trzeba dopisać ścieżkę w tej helperce.
- **`core/mappers/media-mapper.ts`** — `mapDatabaseItemToUnified` to jedyna droga z DB do UI. Strony RSC wołają `mediaRepository.getAll(...)` i mapują wynik przez ten mapper przed przekazaniem do komponentów.
- **`core/types/media.ts`** — `UnifiedMediaItem` (kształt używany przez cały frontend) i `UnifiedMediaDetails` (dociągane on-demand szczegóły dla MOVIE/SERIES/ALBUM).

### Klienci API (`lib/api-clients/`)

Każdy plik eksportuje obiekt `<service>Client` z metodami zwracającymi `UnifiedMediaItem[]` lub szczegóły. Konwencja: search zwraca listę kandydatów, `getDetails` dociąga drugi rzut metadanych.

- **`http.ts`** — każde zapytanie idzie przez `fetchJson(serwis, url, opcje)`: limit czasu i `ApiError`. Klienci rzucają błąd zamiast zwracać pustą listę, żeby UI odróżniał awarię od braku wyników (wyjątek: okładka z `google-books.ts`, która zwraca `null`). Adresów nie loguj — zawierają klucze API.

- `rawg.ts` — gry (szczegóły, sklepy, seria, DLC i zrzuty to osobne zapytania)
- `tmdb.ts` — filmy i seriale (`searchMoviesAndSeries` rozpina również wyniki typu `person`/`known_for`)
- `mdblist.ts` — Rotten Tomatoes i Metacritic po numerze TMDB (darmowe konto: 1000 zapytań dziennie)
- `spotify.ts` — albumy + EPs (filtruje karaoke/tribute; gatunki z artysty tylko przy dodawaniu, jako tagi)
- `open-library.ts` + `google-books.ts` + `bn.ts` — książki: Open Library do wyszukiwania, BN daje wydawcę, strony i tłumacza polskiego wydania, Google Books opis (i okładkę, gdy Open Library jej nie ma)

`searchMediaAction` w `actions/media-actions.ts` woła klientów równolegle przez `Promise.allSettled`, zwraca `{ items, failedSources }`, łączy wyniki, rankuje przez **Fuse.js** (waga m.in. tytuł > autor > artysta), i oznacza pozycje już obecne w bibliotece przez `getExistingLibraryIds()` (porównanie po `metadata.externalId`).

### Szczegóły do okna (`lib/media-details.ts`)

Odpowiedzi API są pamiętane do końca dnia (`cachedForDay` z `lib/cached-for-day.ts`), a „masz w bibliotece” zawsze czytane z bazy. Nowe źródło szczegółów owiń w `cachedForDay`; wynik musi przejść przez JSON (bez `Map` i `Date`), a błąd ma być rzucony, bo połknięty zostałby zapamiętany. Nie przenoś tego do server action: `revalidatePath` po każdej ocenie kasowałby pamięć.

### Dane książki (`lib/book-data.ts`)

Wydawca, strony, tłumacz i opis dochodzą przy dodawaniu i w oknie, nie przy wyszukiwaniu (Google Books ma limit zapytań na minutę). Reguły dopasowania są w `core/book-match.ts`: zgodny autor i tytuł (polski albo oryginalny), bez zbiorów, tomów i audiobooków, a bez pewnego dopasowania nic nie wpisujemy. `metadata.translators` (także pusta lista) znaczy „dane sprawdzone”; gdy go nie ma, okno pobiera je samo (`core/book-data.ts`).

### Routing (App Router)

`app/{games,movies,series,books,music}/page.tsx` to RSC zwracające `<LibraryView />` po pobraniu z `mediaRepository.getAll(TYPE)`. `app/page.tsx` (dashboard) i `app/favorites/page.tsx` filtrują ręcznie. Każda nowa kategoria mediów wymaga: nowej wartości w enum `MediaType`, klienta API, gałęzi w `searchMediaAction`, własnego folderu w `app/`, wpisu w `mediaNavItems` (`config/nav.ts`) i ścieżki w `revalidatePaths()`.

### Klient (`components/domain/`)

`<LibraryView>` to "use client" hub renderowany przez wszystkie strony list — trzyma stan filtrów (tagi, ulubione, lokalna fraza Fuse.js); karty rysuje `<LibraryGrid>`. `<MediaDetailsDialog>` lazy-pobiera szczegóły z `GET /api/details` (`lib/media-details.ts`); nowe sekcje okna to osobne pliki w `components/domain/details/`. Dane dodatkowe (seria, sklepy, DLC) przy błędzie ustawiają `incomplete`, a okno pokazuje „Spróbuj ponownie”. `components/ui/` to shadcn (alias `@/components/ui`).

**Ctrl+K** (`components/domain/library-search/`, w `app/layout.tsx`): spis biblioteki z `GET /api/library`, dopasowanie w `core/library-search.ts`, pełny rekord z `GET /api/media/[id]`. Okna szczegółów otwiera przez `defaultOpen`, bez karty. **Ctrl+L** (`components/layout/tab-switcher.tsx`): przełącznik zakładek z `navSections` (`config/nav.ts`, to samo źródło co menu boczne); cyfry 1–9 i siatka 3 × 3 zakładają 9 zakładek, przy dziesiątej trzeba to zmienić.

**Panel po ukończeniu** (`components/domain/quick-review/`, też w layoucie, bo karta po ukończeniu zmienia miejsce): pokazuje się, gdy zmiana statusu ma `review` (karta w bibliotece i „Do sprawdzenia”, nie okno pozycji z biblioteki), oraz po dodaniu pozycji od razu ukończonej (film). Nad oknem dialogowym działa tylko tam, gdzie jest `<QuickReviewSlot />`. `updateMediaDetailsAction` zapisuje tylko podane pola — panel nie może nadpisać tego, co zmieniono w oknie.

### Model danych

```
MediaItem { id, type: MediaType, status: Status, title, coverUrl?,
            rating?, note?, isFavorite, metadata: Json?, tags: Tag[] }
Tag       { id, name (unique), category: TagCategory, items: MediaItem[] }
```

- `MediaType`: `GAME | MOVIE | SERIES | BOOK | ALBUM`
- `Status`: `BACKLOG | IN_PROGRESS | COMPLETED | ABANDONED`
- **Default status przy dodaniu do biblioteki** (`core/shelf.ts`): `COMPLETED` dla `MOVIE`, `IN_PROGRESS` dla pozostałych typów (świadoma asymetria — film po obejrzeniu od razu jest "zakończony", reszta nie).
- `metadata` (Json) trzyma typowo: `externalId`, `releaseDate`, `originalTitle`, `author`, `artist`, `description`, `pageCount`, `publisher`, `translators`, `completedSeasons` (tablica numerów sezonów dla SERIES) — pola zależą od typu i nie są typowane przez Prisma. Zmiana kształtu = trzeba zaktualizować mapper i konsumentów ręcznie.
- `metadata.flags` trzyma oznaczenia z `config/flags.ts` (np. `inCinema`). Format książki to `physical` albo `ebook`, nigdy oba: zapis tylko przez `setBookFormatAction` (`core/book-format.ts`), brak obu = nieoznaczona. Nowa książka dostaje `ebook` w `addToLibraryAction`.
- **Lista „Do sprawdzenia” (`/wishlist`) to pozycje ze statusem `BACKLOG`** („Chcę zagrać / obejrzeć / …”). Nie są częścią biblioteki: `getAll` je pomija, więc nie ma ich w licznikach, statystykach, dzienniku ani ulubionych; zwraca je tylko `getWishlist`. Streszczenia też mają w bazie `BACKLOG`, dlatego o przynależności decyduje `shelfOf` z `core/shelf.ts`, nie sam status. „Masz” przy serii liczy `buildRelated` w `lib/media-details.ts` z rekordów `getByLibraryKeys` (pozycja tylko z listy się nie liczy); z tych rekordów okno części serii pokazuje wpis z biblioteki.
- **Na liście mogą być też pozycje z biblioteki i streszczenia** (powrót do gry, kolejny sezon): mają `metadata.wishlistAt`, a status, oceny i daty bez zmian, więc biblioteka i liczniki widzą je jak zwykle. „Czy jest na liście” sprawdzaj przez `isOnWishlist`, a `shelfOf` mówi tylko, gdzie pozycja leży. Wpisuje i zdejmuje `setWishlisted` (`useWishlistToggle`); każda zmiana statusu zdejmuje z listy. Biblioteka nigdy nie wraca do `BACKLOG`.
- Kolejność na liście to `orderAt` (jak przeciąganie w bibliotece), osobno dla każdego medium; nowa pozycja staje na końcu. Pozycja z biblioteki ma na liście osobne miejsce (`wishlistAt`, `wishlistTimestamp`). Wyjście z listy ustawia `createdAt` na teraz i czyści `orderAt`. Zmianę statusu z ekranu rób przez `useStatusChange` (panel, powiadomienie, „Cofnij”).
- Streszczenie książki to `BOOK` z `metadata.summary: true` (`core/book-summary.ts`). `mediaRepository.getAll` pomija streszczenia, zwraca je tylko `getSummaries`; `getLibraryKeys` i `getByLibraryKeys` je zawierają, bo wyszukiwarka oznacza „masz streszczenie”. Nowe zapytanie, które omija `getAll`, musi je odfiltrować samo.
- **Serial jest `COMPLETED` dopiero, gdy się zakończył (TMDB `Ended`/`Canceled`) i wszystkie sezony są obejrzane** — reguła w `core/series.ts`. Obejrzenie wszystkiego, co dotąd wyszło, zostawia go w `IN_PROGRESS`.
- **Tagi:** kategoria (`Tag.category`: gatunek, twórca, platforma, rok, inne) jest w bazie i z niej grupuje filtr; nie zgaduj jej z nazwy. Wszystkie zasady nazw są w `core/tags.ts`: jeden polski słownik gatunków dla wszystkich typów („Action” z RAWG i „Akcja” z TMDB to ten sam tag), podział „Sci-Fi & Fantasy”, gatunki książek z haseł Open Library. Nowe źródło albo gatunek → dopisz tam. Tagi dobiera `collectAutoTags` w `actions/media-actions.ts`; tag bez żadnej pozycji jest usuwany razem z ostatnią. Prośba o wyczyszczenie tagów → `docs/porzadki-w-tagach.md` (gotowy skrypt `scripts/tags.mjs`).

### Szybkość — zasady

- **Listy nie wysyłają opisu i tła.** Mapper wycina je przez `core/metadata-fields.ts`; okno szczegółów dociąga je hookiem `useMediaTexts` z `app/api/media/[id]/texts`. Pole `metadata` potrzebne tylko w oknie dopisz tam, a nie czytaj z `item.metadata`.
- **Okładki mają `loader={coverLoader}` i `sizes`** (`lib/cover-url.ts`): mniejszy rozmiar bierzemy prosto od dostawcy, bez przeróbek Vercela (limit darmowego planu). `images.imageSizes` w `next.config.ts` jest dobrane do szerokości TMDB.
- **Linki do bibliotek przez `HoverPrefetchLink`**, nie `<Link>` — zwykły pobiera dane wszystkich bibliotek przy każdym wejściu.
- **Karty powstają przy przewijaniu** (`DeferredCard`), a siatka (`LibraryGrid`, `memo`) nie ma animacji `layout`.

### Domeny obrazów

`next.config.ts` ma whitelistę `remotePatterns`. Każdy nowy klient API zwracający `coverUrl` z nowego hosta wymaga dopisania do tej listy, inaczej `next/image` rzuci.

## Konwencje

- **Import order** (Prettier `@trivago/prettier-plugin-sort-imports`): `react` → `next` → 3rd party → `@/core/*` → `@/lib/*` → `@/components/*` → `@/app/*` → względne; każda grupa rozdzielona pustą linią.
- **Prettier**: single quote, semi, 100 cols, 2 tab. `prettier-plugin-tailwindcss` sortuje klasy.
- **Alias**: `@/*` → root projektu (`tsconfig.json paths`).
- **Język**: komentarze, komunikaty błędów (`toast`), nazwy w UI po polsku. Zachowuj ten styl przy nowym kodzie.
- **Folder `features/`** istnieje ale jest pusty — nie wymyślaj tam struktury bez powodu, obecnie cała logika domenowa siedzi w `actions/`, `components/domain/`, `core/`, `lib/`.
