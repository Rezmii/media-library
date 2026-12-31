import type { Status } from '@prisma/client';
import { CheckCircle2, Circle, type LucideIcon, PlayCircle, XCircle } from 'lucide-react';

export const STATUSES: Record<Status, { label: string; icon: LucideIcon; color: string }> = {
  BACKLOG: { label: 'Do zrobienia', icon: Circle, color: 'text-zinc-400' },
  IN_PROGRESS: { label: 'W trakcie', icon: PlayCircle, color: 'text-blue-400' },
  COMPLETED: { label: 'Ukończone', icon: CheckCircle2, color: 'text-emerald-400' },
  ABANDONED: { label: 'Porzucone', icon: XCircle, color: 'text-red-400' },
};
