import type { UnifiedMediaDetails, UnifiedMediaItem } from '@/core/types/media';

// Dane polskiego wydania i opis. Lista tlumaczy (takze pusta) w metadanych znaczy, ze
// dane zostaly juz sprawdzone przy dodawaniu. Bez niej okno pobiera je samo.
export type BookData = Pick<
  UnifiedMediaDetails,
  'description' | 'publisher' | 'pageCount' | 'translators'
>;

export function hasBookData(metadata: UnifiedMediaItem['metadata']): boolean {
  return Array.isArray(metadata?.translators);
}

// Wszystkie pola z jednego miejsca: wydawca z jednego wydania i tlumacz z innego
// daliby ksiazke, ktorej nie ma.
export function resolveBookData(
  metadata: UnifiedMediaItem['metadata'],
  details: UnifiedMediaDetails | null
): BookData {
  const saved: BookData = {
    description: metadata?.description,
    publisher: metadata?.publisher,
    pageCount: metadata?.pageCount,
    translators: metadata?.translators,
  };
  if (hasBookData(metadata) || !details) return saved;

  return {
    description: details.description ?? saved.description,
    publisher: details.publisher ?? saved.publisher,
    pageCount: details.pageCount ?? saved.pageCount,
    translators: details.translators,
  };
}
