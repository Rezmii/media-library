'use client';

import { restoreStatusAction, updateStatusAction } from '@/actions/media-actions';
import { statusLabel } from '@/config/statuses';
import type { Status } from '@prisma/client';
import { toast } from 'sonner';

import type { UnifiedMediaItem } from '@/core/types/media';

import { useQuickReview } from './quick-review/quick-review-provider';

const UNDO_DURATION = 8000;

interface StatusChangeOptions {
  review?: boolean; // po ukończeniu pokaż panel z oceną i notatką
  onChanged?: (item: UnifiedMediaItem) => void; // także po „Cofnij”
}

// Zapis statusu razem z tym, co widać po nim: panel oceny albo powiadomienie. Przejście między
// biblioteką a „Do sprawdzenia” zabiera pozycję z ekranu, więc zawsze ma „Cofnij”.
export function useStatusChange() {
  const quickReview = useQuickReview();

  return async (
    item: UnifiedMediaItem,
    status: Status,
    { review = false, onChanged }: StatusChangeOptions = {}
  ): Promise<boolean> => {
    const id = item.externalId;
    const result = await updateStatusAction(id, status).catch(() => null);
    if (!result?.success || !result.item || !result.previous) {
      toast.error('Błąd', { description: 'Nie udało się zapisać zmian.' });
      return false;
    }
    const { item: changed, previous } = result;
    onChanged?.(changed);

    const undo = async () => {
      quickReview.close(id);
      const restored = await restoreStatusAction(id, previous).catch(() => null);
      if (restored?.success && restored.item) {
        onChanged?.(restored.item);
        toast.success('Cofnięto', { description: item.title });
      } else {
        toast.error('Nie udało się cofnąć', { description: item.title });
      }
    };
    const fromWishlist = previous.status === 'BACKLOG';
    // Pozycja z biblioteki wpisana dodatkowo na listę: zmiana statusu ją z niej zdejmuje
    const fromQueue = !fromWishlist && !!previous.marks.wishlistAt;

    if (status === 'COMPLETED' && review) {
      quickReview.open(changed, { onUndo: fromWishlist || fromQueue ? undo : undefined });
      return true;
    }

    quickReview.close(id); // np. „Ukończone” kliknięte przez pomyłkę i cofnięte
    if (fromWishlist || fromQueue) {
      toast.success(
        fromWishlist ? 'Przeniesiono do biblioteki' : 'Usunięto z listy Do sprawdzenia',
        {
          description: `${item.title} · ${statusLabel(status, item.type)}`,
          duration: UNDO_DURATION,
          action: { label: 'Cofnij', onClick: undo },
        }
      );
    } else {
      toast.success('Zmieniono status', {
        description: `Nowy status: ${statusLabel(status, item.type)}`,
      });
    }
    return true;
  };
}
