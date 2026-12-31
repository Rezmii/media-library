import Image from 'next/image';

import { Star } from 'lucide-react';

import { coverUrl as sizedCoverUrl } from '@/lib/cover-url';
import { cn } from '@/lib/utils';

// Najszersza miniatura ma ok. 165 px, a ekran moze miec podwojna gestosc (TMDB: w342).
const COVER_WIDTH = 310;

interface CoverThumbProps {
  title: string;
  coverUrl: string | null;
  rating: number | null;
  imageClassName?: string;
  badge?: React.ReactNode; // lewy gorny rog okladki
}

// Kompaktowa okładka (Rok w pigułce + Dziennik)
export function CoverThumb({ title, coverUrl, rating, imageClassName, badge }: CoverThumbProps) {
  return (
    <div className="space-y-1">
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-zinc-800">
        {coverUrl ? (
          <Image
            src={sizedCoverUrl(coverUrl, COVER_WIDTH)}
            alt={title}
            fill
            className={cn('object-cover', imageClassName)}
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] text-zinc-700">
            Brak
          </div>
        )}
        {badge}
        {rating != null && (
          <div className="absolute top-1 right-1 flex items-center gap-0.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-yellow-400 backdrop-blur-sm">
            <Star className="h-2.5 w-2.5 fill-yellow-400" />
            {rating}
          </div>
        )}
      </div>
      <p className="truncate text-[11px] text-zinc-400" title={title}>
        {title}
      </p>
    </div>
  );
}
