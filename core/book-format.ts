// Format ksiazki: papier albo ebook, nigdy oba naraz. Zapisany jak pozostale flagi
// w metadata.flags ({ physical: true } albo { ebook: true }). Brak obu = nieoznaczona.
export const BOOK_FORMAT_KEYS = ['physical', 'ebook'] as const;
export type BookFormat = (typeof BOOK_FORMAT_KEYS)[number];

// Nowe ksiazki dostaja ten format przy dodaniu (papier zaznacza sie recznie).
export const DEFAULT_BOOK_FORMAT: BookFormat = 'ebook';

export type BookMetadata = Record<string, unknown> & { flags?: Record<string, boolean> };

export function isBookFormat(value: unknown): value is BookFormat {
  return BOOK_FORMAT_KEYS.some((key) => key === value);
}

export function bookFormatOf(metadata: BookMetadata | null | undefined): BookFormat | null {
  if (metadata?.flags?.physical === true) return 'physical';
  if (metadata?.flags?.ebook === true) return 'ebook';
  return null;
}

// Zwraca kopie metadata z ustawionym formatem; reszta metadata i inne flagi zostaja.
export function withBookFormat(
  metadata: BookMetadata | null | undefined,
  format: BookFormat | null
): BookMetadata {
  const flags = { ...metadata?.flags };
  delete flags.physical;
  delete flags.ebook;
  if (format) flags[format] = true;
  return { ...metadata, flags };
}
