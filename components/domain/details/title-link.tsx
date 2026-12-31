import { ExternalLink, Play } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

import { Button } from '@/components/ui/button';

interface TitleLinkProps {
  item: UnifiedMediaItem;
  trailerUrl?: string;
}

function getLink({ type, title, metadata }: UnifiedMediaItem, trailerUrl?: string) {
  if (type === 'ALBUM') {
    return { url: metadata.spotifyUrl, label: 'Otwórz w Spotify', icon: ExternalLink };
  }
  // RAWG prawie nigdy nie ma zwiastunu, wiec przy grach przycisk otwiera wyszukiwanie.
  if (type === 'GAME') {
    const query = encodeURIComponent(`${title} trailer`);
    return {
      url: `https://www.youtube.com/results?search_query=${query}`,
      label: 'Szukaj zwiastunu na YouTube',
      icon: Play,
    };
  }
  return { url: trailerUrl, label: 'Zwiastun na YouTube', icon: Play };
}

// Wyjscie do serwisu, w ktorym mozna zobaczyc zwiastun albo posluchac albumu.
export function TitleLink({ item, trailerUrl }: TitleLinkProps) {
  const { url, label, icon: Icon } = getLink(item, trailerUrl);
  if (!url) return null;

  return (
    <Button asChild variant="outline" size="sm" className="gap-2 text-zinc-300">
      <a href={url} target="_blank" rel="noopener noreferrer">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </a>
    </Button>
  );
}
