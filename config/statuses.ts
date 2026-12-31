import type { MediaType, Status } from '@prisma/client';
import { Bookmark, CheckCircle2, type LucideIcon, PlayCircle, XCircle } from 'lucide-react';

export const STATUSES: Record<Status, { icon: LucideIcon; color: string }> = {
  BACKLOG: { icon: Bookmark, color: 'text-zinc-300' },
  IN_PROGRESS: { icon: PlayCircle, color: 'text-blue-400' },
  COMPLETED: { icon: CheckCircle2, color: 'text-emerald-400' },
  ABANDONED: { icon: XCircle, color: 'text-red-400' },
};

// Pozycje z listy „Do sprawdzenia”
export const WISHLIST_LABELS: Record<MediaType, string> = {
  GAME: 'Chcę zagrać',
  MOVIE: 'Chcę obejrzeć',
  SERIES: 'Chcę obejrzeć',
  BOOK: 'Chcę przeczytać',
  ALBUM: 'Chcę przesłuchać',
};

export function statusLabel(status: Status, type: MediaType): string {
  switch (status) {
    case 'BACKLOG':
      return WISHLIST_LABELS[type];
    case 'IN_PROGRESS':
      return 'W trakcie';
    case 'COMPLETED':
      return 'Ukończone';
    case 'ABANDONED':
      return 'Porzucone';
  }
}
