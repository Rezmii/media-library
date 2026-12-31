'use client';

import { useState } from 'react';

import { Bookmark, BookmarkX, Loader2 } from 'lucide-react';

import { isOnWishlist } from '@/core/shelf';
import type { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { useWishlistToggle } from './use-wishlist-toggle';

interface WishlistToggleButtonProps {
  item: UnifiedMediaItem; // rekord z bazy: z biblioteki albo streszczenie
  primary?: boolean; // główna akcja okna, gdy dodaje się właśnie do listy
  onChanged?: (item: UnifiedMediaItem) => void;
}

export function WishlistToggleButton({ item, primary, onChanged }: WishlistToggleButtonProps) {
  const toggleWishlist = useWishlistToggle();
  const [isSaving, setIsSaving] = useState(false);
  const wishlisted = isOnWishlist(item);
  const Icon = isSaving ? Loader2 : wishlisted ? BookmarkX : Bookmark;

  const handleClick = async () => {
    setIsSaving(true);
    await toggleWishlist(item, !wishlisted, onChanged);
    setIsSaving(false);
  };

  return (
    <Button
      size="lg"
      variant="outline"
      onClick={handleClick}
      disabled={isSaving}
      className={cn(
        'gap-2 border-zinc-700 text-base text-zinc-300',
        primary &&
          !wishlisted &&
          'border-transparent bg-white px-8 font-semibold text-black hover:bg-zinc-200 hover:text-black dark:border-transparent dark:bg-white dark:hover:bg-zinc-200'
      )}
    >
      <Icon className={cn('h-5 w-5', isSaving && 'animate-spin')} aria-hidden="true" />
      {wishlisted ? 'Usuń z listy' : 'Dodaj do sprawdzenia'}
    </Button>
  );
}
