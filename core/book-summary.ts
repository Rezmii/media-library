import { type BookMetadata, DEFAULT_BOOK_FORMAT, withBookFormat } from '@/core/book-format';

// Streszczenie ksiazki: pozycja BOOK z metadata.summary === true. Domyslnie ukryta
// (mediaRepository.getAll jej nie zwraca), widoczna tylko w Ksiazki -> Streszczenia.
export function isSummary(metadata: unknown): boolean {
  return (metadata as Record<string, unknown> | null)?.summary === true;
}

export function toSummaryMetadata(metadata: BookMetadata): BookMetadata {
  return { ...metadata, summary: true };
}

// Streszczenie staje sie zwykla ksiazka, jak nowo dodana: z domyslnym formatem.
export function toBookMetadata(metadata: BookMetadata | null): BookMetadata {
  const book = withBookFormat(metadata, DEFAULT_BOOK_FORMAT);
  delete book.summary;
  delete book.wishlistAt; // przestaje czekac na liscie "Do sprawdzenia"
  return book;
}
