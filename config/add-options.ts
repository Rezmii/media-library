import { WISHLIST_LABELS } from '@/config/statuses';
import type { MediaType } from '@prisma/client';
import { Bookmark, type LucideIcon, ScrollText } from 'lucide-react';

import type { Shelf } from '@/core/shelf';

export interface AddOption {
  shelf: Shelf;
  label: string;
  icon: LucideIcon;
}

// Poboczne przyciski przy dodawaniu do biblioteki. W zakładkach „Do sprawdzenia”
// i „Streszczenia” dodaje się tylko tam, więc ich nie ma.
export function secondaryAddOptions(type: MediaType, primaryShelf: Shelf): AddOption[] {
  if (primaryShelf !== 'library') return [];
  const wishlist: AddOption = { shelf: 'wishlist', label: WISHLIST_LABELS[type], icon: Bookmark };
  if (type !== 'BOOK') return [wishlist];
  return [wishlist, { shelf: 'summaries', label: 'Jako streszczenie', icon: ScrollText }];
}
