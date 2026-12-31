import { Loader2, RotateCw } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface DetailsLoadErrorProps {
  onRetry: () => void;
  retrying: boolean;
}

export function DetailsLoadError({ onRetry, retrying }: DetailsLoadErrorProps) {
  const Icon = retrying ? Loader2 : RotateCw;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-sm text-zinc-300"
    >
      Nie udało się pobrać wszystkich szczegółów z zewnętrznego serwisu.
      <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying} className="gap-2">
        <Icon className={retrying ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
        Spróbuj ponownie
      </Button>
    </div>
  );
}
