'use client';

import { useState } from 'react';

import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

interface StarRatingProps {
  value: number;
  onChange: (value: number) => void;
  readOnly?: boolean;
  size?: 'default' | 'lg'; // lg: wieksze pole klikniecia (panel po ukonczeniu)
}

export function StarRating({
  value,
  onChange,
  readOnly = false,
  size = 'default',
}: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => {
        const isFilled = (hoverValue ?? value) >= star;

        return (
          <button
            key={star}
            type="button"
            disabled={readOnly}
            // Klik w aktualna ocene ja usuwa (0 = brak oceny)
            onClick={() => {
              setHoverValue(null);
              onChange(star === value ? 0 : star);
            }}
            title={star === value ? 'Kliknij, aby usunąć ocenę' : `Oceń na ${star}/5`}
            onMouseEnter={() => !readOnly && setHoverValue(star)}
            onMouseLeave={() => !readOnly && setHoverValue(null)}
            className={cn(
              'rounded transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60',
              size === 'lg' && 'p-1',
              readOnly && 'cursor-default hover:scale-100'
            )}
          >
            <Star
              className={cn(
                'transition-colors',
                size === 'lg' ? 'h-8 w-8' : 'h-6 w-6',
                isFilled ? 'fill-yellow-400 text-yellow-400' : 'text-zinc-600'
              )}
            />
          </button>
        );
      })}
      <span className="ml-2 w-4 text-sm font-medium text-zinc-400">{hoverValue ?? value}/5</span>
    </div>
  );
}
