// Statusy TMDB, po ktorych nie bedzie juz nowych odcinkow.
const FINISHED_STATUSES = new Set(['Ended', 'Canceled']);

export function isSeriesFinished(tmdbStatus?: string): boolean {
  return !!tmdbStatus && FINISHED_STATUSES.has(tmdbStatus);
}

// Serial jest ukonczony dopiero, gdy sie zakonczyl i obejrzane sa wszystkie sezony.
// Obejrzenie wszystkiego, co dotad wyszlo, zostawia go "W trakcie".
export function isSeriesFullyWatched(
  tmdbStatus: string | undefined,
  allSeasons: number[],
  watchedSeasons: number[]
): boolean {
  return (
    isSeriesFinished(tmdbStatus) &&
    allSeasons.length > 0 &&
    allSeasons.every((n) => watchedSeasons.includes(n))
  );
}
