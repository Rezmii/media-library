import type { MediaType, Status } from '@prisma/client';

import { isSummary } from '@/core/book-summary';

// Gdzie leży pozycja. Biblioteka, liczniki, statystyki i dziennik widzą tylko `library`;
// streszczenia i lista „Do sprawdzenia” mają własne widoki.
export type Shelf = 'library' | 'summaries' | 'wishlist';

// Streszczenie też ma w bazie BACKLOG (kolumna jest wymagana), więc sam status nie wystarcza.
export function shelfOf({ status, metadata }: { status?: Status; metadata: unknown }): Shelf {
  if (isSummary(metadata)) return 'summaries';
  return status === 'BACKLOG' ? 'wishlist' : 'library';
}

// Na liście „Do sprawdzenia” są pozycje, których nie ma w bibliotece (BACKLOG), oraz pozycje
// z biblioteki i streszczenia wpisane tam dodatkowo, np. powrót do gry albo kolejny sezon.
// Te drugie mają `metadata.wishlistAt` (miejsce na liście), a status i półkę bez zmian.
export function isOnWishlist(item: { status?: Status; metadata: unknown }): boolean {
  return shelfOf(item) === 'wishlist' || !!wishlistAtOf(item.metadata);
}

export function wishlistAtOf(metadata: unknown): string | undefined {
  const value = (metadata as Record<string, unknown> | null)?.wishlistAt;
  return typeof value === 'string' ? value : undefined;
}

// Status nadawany przy dodawaniu do biblioteki i przy przejściu z „Do sprawdzenia”.
// Film ogląda się za jednym razem, więc od razu jest ukończony.
export function defaultStatus(type: MediaType, shelf: Shelf): Status {
  if (shelf !== 'library') return 'BACKLOG';
  return type === 'MOVIE' ? 'COMPLETED' : 'IN_PROGRESS';
}
