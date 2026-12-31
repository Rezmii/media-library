import { UnifiedMediaDetails, UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

interface Stat {
  label: string;
  value: string;
  score?: number; // ocena w skali 0-100, do koloru
}

function scoreColor(score: number) {
  if (score >= 80) return 'text-emerald-500';
  return score >= 60 ? 'text-yellow-500' : 'text-red-500';
}

function buildStats(
  item: UnifiedMediaItem,
  details: UnifiedMediaDetails | null,
  pageCount: number
): Stat[] {
  const { type, metadata, releaseDate } = item;
  const stats: Stat[] = [];

  const premiere = details?.fullReleaseDate ?? releaseDate;
  if (premiere) stats.push({ label: 'Premiera', value: premiere });
  if (type === 'MOVIE' && details?.runtime) {
    const { runtime } = details;
    stats.push({
      label: 'Czas trwania',
      value: `${Math.floor(runtime / 60)} h ${runtime % 60} min`,
    });
  }
  if (metadata.playtime > 0) {
    stats.push({ label: 'Średni czas gry', value: `${metadata.playtime} h` });
  }
  if (pageCount > 0) stats.push({ label: 'Strony', value: String(pageCount) });
  if (metadata.totalTracks) stats.push({ label: 'Utwory', value: String(metadata.totalTracks) });

  const tmdbRating = Number(metadata.tmdbRating);
  if (tmdbRating > 0) {
    stats.push({ label: 'TMDB', value: metadata.tmdbRating, score: tmdbRating * 10 });
  }
  const bookRating = metadata.openLibraryRating || metadata.googleRating;
  if (bookRating) {
    stats.push({
      label: metadata.openLibraryRating ? 'Open Library' : 'Google Books',
      value: `${bookRating}/5`,
      score: Number(bookRating) * 20,
    });
  }
  const rottenTomatoes = details?.criticScores?.rottenTomatoes;
  if (rottenTomatoes) {
    stats.push({ label: 'Rotten Tomatoes', value: `${rottenTomatoes}%`, score: rottenTomatoes });
  }
  // Gry maja Metascore z RAWG, filmy i seriale z MDBList.
  const metascore = metadata.metacritic || details?.criticScores?.metacritic;
  if (metascore) stats.push({ label: 'Metascore', value: String(metascore), score: metascore });

  return stats;
}

interface TitleStatsProps {
  item: UnifiedMediaItem;
  details: UnifiedMediaDetails | null;
  pageCount: number; // tylko ksiazki, 0 = nieznana
}

// Najkrotsze dane o tytule i oceny z serwisow: jeden rzad, ten sam uklad dla kazdego typu.
export function TitleStats({ item, details, pageCount }: TitleStatsProps) {
  const stats = buildStats(item, details, pageCount);
  if (stats.length === 0) return null;

  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {stats.map(({ label, value, score }) => (
        <div key={label} className="space-y-1">
          <dt className="text-sm text-zinc-400">{label}</dt>
          <dd
            className={cn(
              'text-lg leading-tight font-semibold',
              score === undefined ? 'text-zinc-200' : scoreColor(score)
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
