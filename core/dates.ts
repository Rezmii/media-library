// Daty pokazujemy i grupujemy w polskiej strefie czasowej, niezaleznie od strefy
// serwera (Vercel dziala w UTC — bez tego ukonczenie tuz po polnocy trafialoby
// na poprzedni dzien, miesiac albo rok).
export const APP_TIME_ZONE = 'Europe/Warsaw';

export function formatDatePl(date: Date): string {
  return date.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: APP_TIME_ZONE,
  });
}

// Data bez godziny z zewnetrznych API ("2027-01-09") slownie: "9 stycznia 2027".
// UTC, bo taka data nie ma strefy i nie moze przeskoczyc na sasiedni dzien.
export function formatIsoDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

const yearMonthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
});

// month: 0-11 (jak Date.getMonth)
export function yearMonthInAppZone(date: Date): { year: number; month: number } {
  const parts = yearMonthFormatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value) - 1;
  return { year, month };
}
