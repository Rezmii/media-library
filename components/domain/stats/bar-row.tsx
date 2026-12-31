import { cn } from '@/lib/utils';

interface BarRowProps {
  label: string;
  count: number;
  max: number;
  colorClass: string;
}

// Same <span>-y, zeby wiersz mogl byc tez trescia przycisku
export function BarRow({ label, count, max, colorClass }: BarRowProps) {
  const pct = max > 0 ? Math.max(2, Math.round((count / max) * 100)) : 0;
  return (
    <span className="flex w-full items-center gap-3">
      <span className="w-24 shrink-0 truncate text-left text-sm text-zinc-400" title={label}>
        {label}
      </span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-800/80">
        <span
          className={cn('block h-full rounded-full', colorClass)}
          style={{ width: `${count > 0 ? pct : 0}%` }}
        />
      </span>
      <span className="w-10 shrink-0 text-right text-sm font-medium text-zinc-300 tabular-nums">
        {count}
      </span>
    </span>
  );
}
