import { cn } from '@/lib/utils';

interface ScoreBadgeProps {
  label: string;
  // Tekst oceny w skali serwisu, np. "89%" albo "7.4"
  value: string;
  // Ta sama ocena w skali 0-100, do koloru
  score: number;
}

export function ScoreBadge({ label, value, score }: ScoreBadgeProps) {
  return (
    <span className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-1">
      <span className="mr-1 text-sm uppercase">{label}</span>
      <span
        className={cn(
          'text-lg',
          score >= 80 ? 'text-emerald-500' : score >= 60 ? 'text-yellow-500' : 'text-red-500'
        )}
      >
        {value}
      </span>
    </span>
  );
}
