'use client';

import { restoreStatusAction, setWishlistedAction } from '@/actions/media-actions';
import { toast } from 'sonner';

import { shelfOf } from '@/core/shelf';
import type { UnifiedMediaItem } from '@/core/types/media';

const UNDO_DURATION = 8000;

// Pozycja z biblioteki (albo streszczenie) wpisana dodatkowo na listę „Do sprawdzenia” i zdjęta
// z niej. Status, ocena, notatka i daty zostają bez zmian.
export function useWishlistToggle() {
  return async (
    item: UnifiedMediaItem,
    wishlisted: boolean,
    onChanged?: (item: UnifiedMediaItem) => void // także po „Cofnij”
  ): Promise<boolean> => {
    const id = item.externalId;
    const result = await setWishlistedAction(id, wishlisted).catch(() => null);
    if (!result?.success || !result.item || !result.previous) {
      toast.error('Błąd', { description: 'Nie udało się zapisać zmian.' });
      return false;
    }
    const { item: changed, previous } = result;
    onChanged?.(changed);

    const undo = async () => {
      const restored = await restoreStatusAction(id, previous).catch(() => null);
      if (restored?.success && restored.item) {
        onChanged?.(restored.item);
        toast.success('Cofnięto', { description: item.title });
      } else {
        toast.error('Nie udało się cofnąć', { description: item.title });
      }
    };
    toast.success(wishlisted ? 'Dodano do sprawdzenia' : 'Usunięto z listy Do sprawdzenia', {
      description: `${item.title} zostaje w ${shelfOf(item) === 'summaries' ? 'Streszczeniach' : 'bibliotece'}.`,
      duration: UNDO_DURATION,
      action: { label: 'Cofnij', onClick: undo },
    });
    return true;
  };
}
