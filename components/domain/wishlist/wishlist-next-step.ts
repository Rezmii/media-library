import type { MediaType, Status } from '@prisma/client';
import { Check, type LucideIcon, Play } from 'lucide-react';

// Co robi główny przycisk pozycji z „Do sprawdzenia”. Film i album kończy się za jednym razem,
// resztę najpierw się zaczyna.
export function wishlistNextStep(type: MediaType): {
  label: string;
  icon: LucideIcon;
  status: Status;
} {
  if (type === 'MOVIE') return { label: 'Obejrzane', icon: Check, status: 'COMPLETED' };
  if (type === 'ALBUM') return { label: 'Przesłuchane', icon: Check, status: 'COMPLETED' };
  return { label: 'Zaczynam', icon: Play, status: 'IN_PROGRESS' };
}
