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

// Status nadawany przy dodawaniu do biblioteki i przy przejściu z „Do sprawdzenia”.
// Film ogląda się za jednym razem, więc od razu jest ukończony.
export function defaultStatus(type: MediaType, shelf: Shelf): Status {
  if (shelf !== 'library') return 'BACKLOG';
  return type === 'MOVIE' ? 'COMPLETED' : 'IN_PROGRESS';
}
