'use client';

import { useState } from 'react';

import { updateStatusAction } from '@/actions/media-actions';
import { STATUSES } from '@/config/statuses';
import { Status } from '@prisma/client';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import type { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { useQuickReview } from './quick-review/quick-review-provider';

interface StatusSelectorProps {
  id: string;
  currentStatus: Status;
  className?: string;
  // Podane = zmiana poza oknem szczegolow: po ukonczeniu pokazujemy panel z ocena i notatka.
  reviewItem?: UnifiedMediaItem;
}

export function StatusSelector({
  id,
  currentStatus: statusFromProps,
  className,
  reviewItem,
}: StatusSelectorProps) {
  const quickReview = useQuickReview();
  const [isUpdating, setIsUpdating] = useState(false);

  // Lokalna kopia statusu: po udanej zmianie pokazujemy nowy od razu, nawet gdy
  // rodzic trzyma starszy snapshot (np. wynik wyszukiwania). Nowa wartosc z serwera wygrywa.
  const [currentStatus, setCurrentStatus] = useState(statusFromProps);
  const [prevStatusFromProps, setPrevStatusFromProps] = useState(statusFromProps);
  if (statusFromProps !== prevStatusFromProps) {
    setPrevStatusFromProps(statusFromProps);
    setCurrentStatus(statusFromProps);
  }

  const handleStatusChange = async (newStatus: Status) => {
    if (newStatus === currentStatus) return;

    setIsUpdating(true);
    const result = await updateStatusAction(id, newStatus);
    setIsUpdating(false);

    if (result.success) {
      setCurrentStatus(newStatus);
      if (newStatus === 'COMPLETED' && reviewItem) {
        quickReview.open(reviewItem);
        return;
      }
      quickReview.close(id); // np. "Ukończone" klikniete przez pomylke i cofniete
      toast.success('Zmieniono status', {
        description: `Nowy status: ${STATUSES[newStatus].label}`,
      });
    } else {
      toast.error('Błąd', { description: 'Nie udało się zapisać zmian.' });
    }
  };

  const CurrentIcon = STATUSES[currentStatus].icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="sm"
          className={cn(
            'h-7 gap-1.5 border border-white/10 bg-black/60 px-2 text-xs font-semibold shadow-sm backdrop-blur-md transition-all hover:bg-black/80',
            STATUSES[currentStatus].color,
            className
          )}
          disabled={isUpdating}
          onClick={(e) => e.stopPropagation()}
        >
          {isUpdating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CurrentIcon className="h-3.5 w-3.5" />
          )}
          {STATUSES[currentStatus].label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40 border-zinc-800 bg-zinc-950">
        {(Object.keys(STATUSES) as Status[]).map((status) => {
          const config = STATUSES[status];
          const Icon = config.icon;
          return (
            <DropdownMenuItem
              key={status}
              onClick={(e) => {
                e.stopPropagation();
                handleStatusChange(status);
              }}
              className="cursor-pointer gap-2 focus:bg-zinc-900"
            >
              <Icon className={cn('h-4 w-4', config.color)} />
              <span className="text-zinc-300">{config.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
