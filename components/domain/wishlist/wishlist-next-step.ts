import type { Status } from '@prisma/client';
import { type LucideIcon, Play, RotateCcw } from 'lucide-react';

import { shelfOf } from '@/core/shelf';
import type { UnifiedMediaItem } from '@/core/types/media';

// Co robi główny przycisk pozycji z „Do sprawdzenia”. Każda pozycja trafia do biblioteki jako
// „W trakcie”; ukończenie zaznacza się potem osobno.
export function wishlistNextStep(item: UnifiedMediaItem): {
  label: string;
  icon: LucideIcon;
  status: Status;
} {
  if (shelfOf(item) === 'library') {
    return { label: 'Wracam', icon: RotateCcw, status: 'IN_PROGRESS' };
  }
  return { label: 'Zaczynam', icon: Play, status: 'IN_PROGRESS' };
}
