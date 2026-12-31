import Image from 'next/image';

import { statusLabel } from '@/config/statuses';
import { Loader2 } from 'lucide-react';

import type { LibraryEntry } from '@/core/library-search';

import { coverLoader } from '@/lib/cover-url';

import { CommandItem } from '@/components/ui/command';

import { MediaBadge } from '../media-badge';

interface LibrarySearchRowProps {
  entry: LibraryEntry;
  loading: boolean;
  onSelect: () => void;
}

export function LibrarySearchRow({ entry, loading, onSelect }: LibrarySearchRowProps) {
  const originalTitle = entry.originalTitle === entry.title ? null : entry.originalTitle;
  const details = [
    entry.isSummary ? 'Streszczenie' : statusLabel(entry.status, entry.type),
    entry.releaseDate,
    entry.creator || originalTitle,
  ].filter(Boolean);

  return (
    <CommandItem value={entry.id} onSelect={onSelect} className="cursor-pointer gap-3 px-2 py-2">
      <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-zinc-800">
        {entry.coverUrl && (
          <Image
            loader={coverLoader}
            src={entry.coverUrl}
            alt=""
            fill
            sizes="40px"
            className="object-cover"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-medium text-zinc-100">{entry.title}</p>
        <p className="truncate text-sm text-zinc-400">{details.join(' · ')}</p>
      </div>
      {loading ? (
        <Loader2 className="size-5 animate-spin" aria-label="Otwieram" />
      ) : (
        <MediaBadge type={entry.type} />
      )}
    </CommandItem>
  );
}
