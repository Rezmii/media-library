'use client';

import { useState } from 'react';

import { STATUSES, statusLabel } from '@/config/statuses';
import { Status } from '@prisma/client';
import { Loader2 } from 'lucide-react';

import { isOnWishlist, shelfOf } from '@/core/shelf';
import type { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { useStatusChange } from './use-status-change';
import { useWishlistToggle } from './use-wishlist-toggle';

interface StatusSelectorProps {
  item: UnifiedMediaItem & { status: Status };
  className?: string;
  // Po ukonczeniu pokaz panel z ocena i notatka (w oknie szczegolow sa one pod reka).
  review?: boolean;
  onChanged?: (item: UnifiedMediaItem) => void;
}

export function StatusSelector({ item, className, review, onChanged }: StatusSelectorProps) {
  const { status: statusFromProps, type } = item;
  const changeStatus = useStatusChange();
  const toggleWishlist = useWishlistToggle();
  // Pozycja z biblioteki trafia na listę dodatkowo, więc jej status się nie zmienia
  const inLibrary = shelfOf(item) === 'library';
  const isQueued = inLibrary && isOnWishlist(item);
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
    if (newStatus === 'BACKLOG' && inLibrary) {
      await toggleWishlist(item, !isQueued, onChanged);
      setIsUpdating(false);
      return;
    }
    await changeStatus(item, newStatus, {
      review,
      onChanged: (changed) => {
        if (changed.status) setCurrentStatus(changed.status);
        onChanged?.(changed);
      },
    });
    setIsUpdating(false);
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
          {statusLabel(currentStatus, type)}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 border-zinc-800 bg-zinc-950">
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
              <span className="text-zinc-300">
                {status === 'BACKLOG' && isQueued
                  ? 'Usuń z Do sprawdzenia'
                  : statusLabel(status, type)}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
