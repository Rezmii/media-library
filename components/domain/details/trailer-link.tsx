import { Play } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

import { Button } from '@/components/ui/button';

interface TrailerLinkProps {
  item: UnifiedMediaItem;
  trailerUrl?: string;
}

// RAWG prawie nigdy nie ma zwiastunu, wiec przy grach przycisk otwiera wyszukiwanie.
export function TrailerLink({ item, trailerUrl }: TrailerLinkProps) {
  const isGame = item.type === 'GAME';
  const url = isGame
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} trailer`)}`
    : trailerUrl;
  if (!url) return null;

  return (
    <Button asChild variant="outline" className="gap-2">
      <a href={url} target="_blank" rel="noopener noreferrer">
        <Play className="h-4 w-4" aria-hidden="true" />
        {isGame ? 'Szukaj zwiastunu na YouTube' : 'Zwiastun na YouTube'}
      </a>
    </Button>
  );
}
