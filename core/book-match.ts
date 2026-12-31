// Sprawdzanie, czy rekord z katalogu dotyczy naszej ksiazki. Katalogi oddaja tez inne
// ksiazki tego autora, zbiory i audiobooki — bez pewnego dopasowania nie bierzemy nic.

export interface BookQuery {
  titles: string[]; // tytul z biblioteki i, jesli jest, tytul polskiego wydania
  author: string;
}

export interface PolishEdition {
  publisher?: string;
  pageCount?: number;
  translators: string[]; // pusta lista: ksiazka nie jest tlumaczona albo katalog milczy
}

type Subfield = Record<string, string>;

export interface BnRecord {
  language?: string;
  publicationYear?: string;
  marc: { fields: Record<string, string | { subfields: Subfield[] }>[] };
}

export interface BookVolume {
  title?: string;
  authors?: string[];
  language?: string;
  description?: string;
}

const MIN_DESCRIPTION_LENGTH = 80;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/['’‘`"„”]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const VOLUME_NUMBER = /(?:^|[^\p{L}])(?:tom|t|vol|volume|cz|część|book)\.? ?\d+[\s.:,-]*/iu;

// Tytul bez podtytulu. Przed numerem tomu stoi nazwa cyklu, wiec tytulem jest to, co po
// nim ("Wiedzmin. Tom 1. Ostatnie zyczenie"), a gdy nic tam nie ma — calosc ("Berserk, Vol. 1").
// NFC, bo Open Library oddaje czasem litere i ogonek osobno, a katalog BN takich nie znajduje.
export function mainTitle(title: string): string {
  const text = title.normalize('NFC');
  const volume = text.match(VOLUME_NUMBER);
  if (!volume) return text.split(/[:;=/]|\. /)[0].trim();
  return text.slice((volume.index ?? 0) + volume[0].length).trim() || text.trim();
}

function titleKey(title: string): string {
  return normalize(mainTitle(title)).replace(/^(the|a|an) /, '');
}

// Tytuly bez powtorzen, zeby nie pytac katalogu dwa razy o to samo.
export function uniqueTitles(titles: (string | undefined)[]): string[] {
  const byKey = new Map<string, string>();
  for (const title of titles) {
    if (title && !byKey.has(titleKey(title))) byKey.set(titleKey(title), title);
  }
  return [...byKey.values()];
}

export function isSameTitle(candidate: string, titles: string[]): boolean {
  const key = titleKey(candidate);
  return key !== '' && titles.some((title) => titleKey(title) === key);
}

// Nazwisko w oryginalnej pisowni: katalog BN rozroznia polskie litery.
export function surnameOf(author: string): string {
  // Przecinek po jednym slowie: "King, Stephen". Po kilku: lista autorow.
  const words = author
    .normalize('NFC')
    .split(',')[0]
    .trim()
    .split(/\s+/)
    .filter((word) => !/^(jr|sr)\.?$/i.test(word));
  return words.at(-1) ?? '';
}

export function authorSurname(author: string): string {
  return normalize(surnameOf(author)).split(' ').at(-1) ?? '';
}

function isSameAuthor(candidate: string, author: string): boolean {
  const surname = authorSurname(author);
  return surname !== '' && authorSurname(candidate) === surname;
}

function getFields(record: BnRecord, tag: string): Subfield[][] {
  return record.marc.fields.flatMap((field) => {
    const value = field[tag];
    return value && typeof value !== 'string' ? [value.subfields] : [];
  });
}

function getValues(subfields: Subfield[], code: string): string[] {
  return subfields.flatMap((subfield) => (subfield[code] ? [subfield[code]] : []));
}

export function parsePageCount(extent: string): number | undefined {
  // "2 t." i "4 tomy" to liczba tomow; "[5]" w "514, [5] stron" to strony nieliczbowane.
  if (/\d\s*(t\.|tom)/i.test(extent)) return undefined;
  const withoutExtraPages = extent.replace(/\[\d{1,2}\]/g, ' ');
  const numbers = [...withoutExtraPages.matchAll(/\d+/g)].map((match) => Number(match[0]));
  return numbers.length > 0 ? Math.max(...numbers) : undefined;
}

function cleanPublisher(name: string): string {
  return name
    .replace(/"/g, '')
    .replace(/[\s,:;]+$/, '')
    .replace(/ sp\. z o\.\s?o\.?$/i, '')
    .trim();
}

function hasRole(subfields: Subfield[], role: RegExp): boolean {
  return getValues(subfields, 'e').some((value) => role.test(value));
}

function isPolishTextEdition(record: BnRecord): boolean {
  const languages = getFields(record, '041').flatMap((field) => getValues(field, 'a'));
  const isPolish =
    languages.length > 0
      ? languages.every((language) => language === 'pol')
      : record.language?.startsWith('polski');
  const isAudioOrBraille = getFields(record, '338').some((field) =>
    getValues(field, 'a').some((carrier) => /audio|dźwięk|brajl/i.test(carrier))
  );
  return !!isPolish && !isAudioOrBraille;
}

function matchesBook(record: BnRecord, { titles, author }: BookQuery): boolean {
  const titleField = getFields(record, '245')[0] ?? [];
  // Podpole "n" to numer czesci: opis jednego tomu, nie calej ksiazki.
  if (getValues(titleField, 'n').length > 0) return false;

  const mainAuthors = getFields(record, '100').flatMap((field) => getValues(field, 'a'));
  const otherAuthors = getFields(record, '700')
    .filter((field) => hasRole(field, /autor/i))
    .flatMap((field) => getValues(field, 'a'));
  const authors = mainAuthors.length > 0 ? mainAuthors : otherAuthors;
  if (!authors.some((candidate) => isSameAuthor(candidate, author))) return false;

  const originalTitles = getFields(record, '246')
    .filter((field) => getValues(field, 'i').some((label) => /oryg/i.test(label)))
    .flatMap((field) => getValues(field, 'a'));
  // Kilka tytulow oryginalu: kilka ksiazek w jednym tomie.
  if (new Set(originalTitles.map(titleKey)).size > 1) return false;

  const uniformTitles = getFields(record, '240').flatMap((field) => getValues(field, 'a'));
  return [...getValues(titleField, 'a'), ...originalTitles, ...uniformTitles].some((title) =>
    isSameTitle(title, titles)
  );
}

function toEdition(record: BnRecord): PolishEdition {
  const publisher = [...getFields(record, '260'), ...getFields(record, '264')].flatMap((field) =>
    getValues(field, 'b')
  )[0];
  const extent = getFields(record, '300').flatMap((field) => getValues(field, 'a'))[0];
  const isTranslation = getFields(record, '041').some((field) => getValues(field, 'h').length > 0);
  const translators = getFields(record, '700')
    .filter((field) => hasRole(field, /^t[łl]/i))
    .flatMap((field) => getValues(field, 'a'))
    .map((name) => name.replace(/,\s*$/, '').split(', ').reverse().join(' '));

  return {
    publisher: publisher ? cleanPublisher(publisher) || undefined : undefined,
    pageCount: extent ? parsePageCount(extent) : undefined,
    translators: isTranslation ? [...new Set(translators)] : [],
  };
}

// Najnowsze polskie wydanie; wydania bez liczby stron dopiero, gdy nie ma innych.
export function pickPolishEdition(records: BnRecord[], book: BookQuery): PolishEdition | null {
  const editions = records
    .filter((record) => isPolishTextEdition(record) && matchesBook(record, book))
    .map((record) => ({
      year: Number(record.publicationYear?.match(/\d{4}/)?.[0] ?? 0),
      edition: toEdition(record),
    }))
    .sort((a, b) => b.year - a.year);

  const best = (editions.find(({ edition }) => edition.pageCount) ?? editions[0])?.edition;
  if (!best) return null;
  if (best.translators.length > 0) return best;

  // Katalog czasem pomija role tlumacza w jednym z wydan tego samego wydawcy.
  const sameTranslation = editions.find(
    ({ edition }) => edition.publisher === best.publisher && edition.translators.length > 0
  );
  return { ...best, translators: sameTranslation?.edition.translators ?? [] };
}

export function findBookVolumes<T extends BookVolume>(volumes: T[], book: BookQuery): T[] {
  return volumes.filter(
    ({ title, authors }) =>
      !!title &&
      isSameTitle(title, book.titles) &&
      !!authors?.some((candidate) => isSameAuthor(candidate, book.author))
  );
}

// Google oznacza jezyk wydania, nie opisu: polskie wydania miewaja opis po angielsku.
function isPolishText(text: string): boolean {
  return (text.match(/[ąćęłńóśźż]/gi)?.length ?? 0) > text.length / 50;
}

// Opis po polsku, a gdy go nie ma — po angielsku. Najdluzszy, bo krotkie to jedno zdanie.
export function pickDescription(volumes: BookVolume[], book: BookQuery): string | undefined {
  const descriptions = findBookVolumes(volumes, book)
    .filter(({ language }) => language === 'pl' || language === 'en')
    .flatMap(({ description }) =>
      description && description.length >= MIN_DESCRIPTION_LENGTH ? [description] : []
    )
    .sort((a, b) => b.length - a.length);
  return descriptions.find(isPolishText) ?? descriptions[0];
}
