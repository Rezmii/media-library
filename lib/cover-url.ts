// Mniejsze wersje okładek prosto od dostawców (RAWG, TMDB, Spotify, Open Library).
// Obrazy nie przechodzą przez Vercela, więc nie zużywają jego limitu przeróbek.

// Karta ma proporcje 2:3, a okładka gry to poziomy kadr 16:9, z którego widać tylko środek:
// żeby wypełnić kartę o szerokości W, obraz musi mieć szerokość 1,5 * W * 16/9.
const RAWG_WIDTH_PER_CARD_WIDTH = 1.5 * (16 / 9);

const TMDB_WIDTHS = [92, 185, 342, 500];
const RAWG_WIDTHS = [420, 640, 1280, 1920];

const smallestFitting = (widths: number[], needed: number) =>
  widths.find((width) => width >= needed) ?? widths[widths.length - 1];

// `width` to szerokość karty w pikselach ekranu. Nieznany adres wraca bez zmian.
export function coverUrl(url: string, width: number): string {
  if (url.startsWith('https://image.tmdb.org/t/p/')) {
    return url.replace(/\/t\/p\/w\d+\//, `/t/p/w${smallestFitting(TMDB_WIDTHS, width)}/`);
  }

  if (url.startsWith('https://media.rawg.io/media/') && !/\/media\/(resize|crop)\//.test(url)) {
    const size = smallestFitting(RAWG_WIDTHS, width * RAWG_WIDTH_PER_CARD_WIDTH);
    return url.replace('/media/', `/media/resize/${size}/-/`);
  }

  // Kwadratowa okładka albumu wypełnia kartę wysokością, stąd 1,5 * szerokość
  if (url.startsWith('https://i.scdn.co/image/ab67616d0000b273') && width * 1.5 <= 300) {
    return url.replace('ab67616d0000b273', 'ab67616d00001e02');
  }

  if (url.startsWith('https://covers.openlibrary.org/') && width <= 185) {
    return url.replace(/-L\.jpg/, '-M.jpg');
  }

  return url;
}

// Dla `next/image`: przeglądarka sama wybiera rozmiar do szerokości karty i gęstości ekranu.
export const coverLoader = ({ src, width }: { src: string; width: number }) => coverUrl(src, width);
