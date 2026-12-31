import type { Status } from '@prisma/client';
import { Check, type LucideIcon, Play, RotateCcw } from 'lucide-react';

import { shelfOf } from '@/core/shelf';
import type { UnifiedMediaItem } from '@/core/types/media';

// Co robi główny przycisk pozycji z „Do sprawdzenia”. Film i album kończy się za jednym razem,
// resztę najpierw się zaczyna.
export function wishlistNextStep(item: UnifiedMediaItem): {
  label: string;
  icon: LucideIcon;
  status: Status;
} {
  const { type } = item;
  if (type === 'MOVIE') return { label: 'Obejrzane', icon: Check, status: 'COMPLETED' };
  if (type === 'ALBUM') return { label: 'Przesłuchane', icon: Check, status: 'COMPLETED' };
  if (shelfOf(item) === 'library') {
    return { label: 'Wracam', icon: RotateCcw, status: 'IN_PROGRESS' };
  }
  return { label: 'Zaczynam', icon: Play, status: 'IN_PROGRESS' };
}
