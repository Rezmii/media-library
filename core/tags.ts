import type { TagCategory } from '@prisma/client';

export interface TagInput {
  name: string;
  category: TagCategory;
}

export const TAG_CATEGORY_LABELS: Record<TagCategory, string> = {
  GENRE: 'Gatunki i Tematyka',
  CREATOR: 'Twórcy',
  PLATFORM: 'Platformy',
  YEAR: 'Rok wydania',
  OTHER: 'Inne tagi',
};

// Jeden slownik gatunkow dla wszystkich typow: "Action" z RAWG i "Akcja" z TMDB to
// ten sam tag. null = tag pomijamy. Nazwy spoza slownika przechodza bez zmian.
const GENRE_NAMES: Record<string, string[] | null> = {
  // Gry (RAWG)
  action: ['Akcja'],
  adventure: ['Przygodowy'],
  shooter: ['Strzelanka'],
  strategy: ['Strategia'],
  simulation: ['Symulacja'],
  puzzle: ['Logiczny'],
  sports: ['Sportowy'],
  racing: ['Wyścigi'],
  fighting: ['Bijatyka'],
  platformer: ['Platformówka'],
  arcade: ['Zręcznościowy'],
  family: ['Familijny'],
  educational: ['Edukacyjny'],
  'massively multiplayer': ['MMO'],
  'board games': ['Planszowy'],
  card: ['Karciany'],
  // Filmy i seriale (TMDB, pl-PL)
  'akcja i przygoda': ['Akcja', 'Przygodowy'],
  'war & politics': ['Wojenny'],
  kids: ['Familijny'],
  reality: ['Reality show'],
  talk: ['Talk-show'],
  soap: ['Opera mydlana'],
  news: ['Wiadomości'],
  'film tv': null,
  // Albumy (Spotify)
  rap: ['Rap'],
  'hip hop': ['Rap'],
  rock: ['Rock'],
  jazz: ['Jazz'],
  blues: ['Blues'],
  pop: ['Pop'],
  metal: ['Metal'],
  soul: ['Soul'],
  electronic: ['Elektronika'],
  'r&b': ['R&B'],
  christmas: null,
};

const PLATFORM_NAMES: Record<string, string> = {
  'Apple Macintosh': 'macOS',
  Web: 'Przeglądarka',
};

const FANTASY_KEYWORDS =
  /\b(magic|magical|wizard|witch|dragon|demon|vampire|sword|mytholog\w*|gods?|angel|devil|supernatural|fairy|elf|elves|kingdom|sorcer\w*|monster|ninja|curse|spirit|super ?power|fantasy|medieval|afterlife|occult|shounen)\b/i;
const SCI_FI_KEYWORDS =
  /\b(space|spaceship|alien|robot|android|artificial intelligence|future|dystopia|time travel|parallel (universe|world)|cyberpunk|post-apocalyptic|scientist|technology|science fiction|sci-fi|mutant|experiment|mecha|cyborg|galaxy)\b/i;

// TMDB ma dla seriali jeden gatunek "Sci-Fi & Fantasy". Rozstrzygaja slowa kluczowe;
// gdy pasuja do obu albo do zadnego, serial dostaje oba tagi.
function splitSciFiFantasy(keywords: string[]): string[] {
  const fantasy = keywords.some((k) => FANTASY_KEYWORDS.test(k));
  const sciFi = keywords.some((k) => SCI_FI_KEYWORDS.test(k));
  if (fantasy && !sciFi) return ['Fantasy'];
  if (sciFi && !fantasy) return ['Sci-Fi'];
  return ['Sci-Fi', 'Fantasy'];
}

export function genreTags(genres: string[] = [], keywords: string[] = []): TagInput[] {
  return genres
    .flatMap((genre) => {
      const key = genre.trim().toLowerCase();
      if (key === 'sci-fi & fantasy') return splitSciFiFantasy(keywords);
      return key in GENRE_NAMES ? (GENRE_NAMES[key] ?? []) : [genre];
    })
    .map((name) => ({ name, category: 'GENRE' }));
}

export function platformTags(platforms: string[] = []): TagInput[] {
  return platforms.map((name) => ({ name: PLATFORM_NAMES[name] ?? name, category: 'PLATFORM' }));
}

// Katalogi zapisuja autora takze jako "Moore, Robert L."
export function normalizeAuthor(name: string): string {
  const parts = name.split(',').map((part) => part.trim());
  return parts.length === 2 && parts[1] ? `${parts[1]} ${parts[0]}` : name.trim();
}

export function creatorTags(names: (string | null | undefined)[] = []): TagInput[] {
  return names
    .filter((name): name is string => !!name && name !== 'Nieznany autor')
    .map((name) => ({ name, category: 'CREATOR' }));
}

const YEAR_PATTERN = /^\d{4}$/;

export function yearTags(releaseDate?: string): TagInput[] {
  const year = releaseDate?.slice(0, 4);
  return year && YEAR_PATTERN.test(year) ? [{ name: year, category: 'YEAR' }] : [];
}

// Open Library zwraca przypadkowe hasla z katalogow ("garbage disposal units"), wiec
// zamiast nich zapisujemy tylko gatunki, ktore da sie z nich pewnie odczytac.
const BOOK_GENRES: { name: string; pattern: RegExp }[] = [
  { name: 'Fantasy', pattern: /fantasy|fantastyczna|discworld|wizards/i },
  { name: 'Sci-Fi', pattern: /science[- ]fiction|sci-?fi|dystopia/i },
  { name: 'Horror', pattern: /horror/i },
  { name: 'Thriller', pattern: /thriller|suspense/i },
  { name: 'Kryminał', pattern: /detective|crime fiction|mystery fiction|kryminał/i },
  { name: 'Manga', pattern: /manga/i },
  { name: 'Poezja', pattern: /poetry|poezja/i },
  { name: 'Opowiadania', pattern: /short stories|opowiadania/i },
  { name: 'Młodzieżowa', pattern: /young adult|teen fiction/i },
  { name: 'Finanse', pattern: /finance|investment|wealth|finanse/i },
  { name: 'Biznes', pattern: /business|entrepreneur|biznes/i },
  { name: 'Produktywność', pattern: /time management|productivity|procrastination|habit/i },
  {
    name: 'Rozwój osobisty',
    pattern: /self-(help|improvement|actualization|realization)|conduct of life|poradniki/i,
  },
  { name: 'Psychologia', pattern: /psycholog|psychotherap|psychoterapia|anxiety/i },
  { name: 'Filozofia', pattern: /philosoph|stoic|filozofia/i },
  { name: 'Wspomnienia', pattern: /biograph|memoir/i },
];

const MAX_BOOK_GENRES = 2;

export function bookGenreTags(subjects: string[] = []): TagInput[] {
  return BOOK_GENRES.map(({ name, pattern }) => ({
    name,
    hits: subjects.filter((subject) => pattern.test(subject)).length,
  }))
    .filter(({ hits }) => hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, MAX_BOOK_GENRES)
    .map(({ name }) => ({ name, category: 'GENRE' }));
}

export function uniqueTags(tags: TagInput[]): TagInput[] {
  const seen = new Set<string>();
  return tags
    .map((tag) => ({ ...tag, name: tag.name.trim() }))
    .filter(({ name }) => {
      const key = name.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// Tag wpisany recznie: znamy tylko nazwe, wiec rozpoznajemy sam rok.
export function manualTagCategory(name: string): TagCategory {
  return /^(19|20)\d{2}$/.test(name) ? 'YEAR' : 'OTHER';
}
