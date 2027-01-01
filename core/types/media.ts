import { MediaType, Status, TagCategory } from '@prisma/client';

export interface UnifiedMediaItem {
  externalId: string;
  title: string;
  coverUrl: string | null;
  type: MediaType;
  releaseDate?: string;
  addedAt?: string;
  completedAt?: string | null;
  activityTs?: number;
  metadata: Record<string, any>;
  isAdded?: boolean;
  isFavorite?: boolean;
  popularityScore?: number;

  status?: Status;

  note?: string | null;
  rating?: number | null;

  tags: string[];
  // Kategorie tagow, w tej samej kolejnosci co `tags` (tylko pozycje z biblioteki)
  tagCategories?: TagCategory[];

  // Tylko wyniki wyszukiwania / DLC: rekord z biblioteki, gdy pozycja juz w niej jest
  // (modal szczegolow edytuje wtedy ten rekord, z ID z bazy).
  libraryItem?: UnifiedMediaItem;
}

// Zmiana oceny lub notatki. Pominiete pole zostaje w bazie bez zmian.
export interface ReviewChanges {
  rating?: number | null;
  note?: string | null;
}

export interface SearchMediaResult {
  items: UnifiedMediaItem[];
  // Serwisy, ktore nie odpowiedzialy — UI odroznia to od braku wynikow.
  failedSources: string[];
}

export interface WatchProvider {
  name: string;
  logoUrl: string;
}

export interface WatchProviders {
  link: string;
  subscription: WatchProvider[];
  paid: WatchProvider[];
}

// Czesc serii filmow albo gier prosto z API, przed sprawdzeniem biblioteki.
export interface SeriesPart {
  externalId: string;
  title: string;
  coverUrl: string | null;
  releaseDate?: string;
}

export interface RelatedTitles {
  name: string;
  items: (SeriesPart & { owned: boolean; current: boolean; libraryItem?: UnifiedMediaItem })[];
}

// Oceny krytykow w skali 0-100.
export interface CriticScores {
  rottenTomatoes?: number;
  metacritic?: number;
}

// Dlugie pola z bazy, dociagane po otwarciu okna szczegolow (nie ma ich na listach)
export interface MediaTexts {
  description: string | null;
  backdropUrl: string | null;
}

export interface UnifiedMediaDetails {
  // Czesc danych nie doszla (np. DLC albo zrzuty) — UI proponuje ponowienie.
  incomplete?: boolean;

  // Wspólne
  genres?: string[];

  // Filmy / Seriale / Gry
  trailerUrl?: string;
  watch?: WatchProviders;
  related?: RelatedTitles;

  // Filmy / Seriale (MDBList)
  criticScores?: CriticScores;

  // Tylko Seriale
  creators?: string[];
  nextEpisode?: { date: string; season: number; episode: number };

  // Tylko Gry
  studio?: string;
  stores?: { name: string; url: string }[];

  // Tylko Albumy
  label?: string;
  fullReleaseDate?: string;

  // Tylko Książki
  cycle?: { name: string; volume?: string };
  translators?: string[];
  pageCount?: number;

  // Muzyka
  tracks?: { title: string; duration: number; features: string[] }[];

  // Filmy i Seriale (TMDB)
  cast?: { id: number; name: string; character: string; photoUrl: string | null }[];
  directors?: { id: number; name: string }[];
  runtime?: number;

  // Tylko Seriale
  seasons?: {
    name: string;
    episodeCount: number;
    airDate: string;
    posterUrl: string | null;
    seasonNumber: number;
  }[];
  status?: string;
  description?: string;

  // Tylko Gry — DLC, edycje GOTY, expansiony (z RAWG additions)
  additions?: {
    externalId: string;
    title: string;
    coverUrl: string | null;
    releaseDate?: string;
    rating?: number;
    metacritic?: number | null;
    libraryItem?: UnifiedMediaItem; // gdy DLC juz jest w bibliotece
  }[];

  // Gry (RAWG) i ksiazki (BN)
  publisher?: string;

  // Filmy / Seriale / Gry — zrzuty ekranu (max 4)
  screenshots?: string[];
}
