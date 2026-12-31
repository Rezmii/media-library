'use client';

import { useCallback, useMemo, useState } from 'react';

import { reorderMediaAction } from '@/actions/media-actions';
import { toast } from 'sonner';

import type { OrderEntry } from '@/core/reorder';
import type { UnifiedMediaItem } from '@/core/types/media';

// Optymistyczne pozycje po przeciagnieciu (id -> nowy activityTs), zanim
// serwer odda odswiezone dane. Trzymamy je razem z `items`, dla ktorych powstaly —
// nowe `items` z serwera automatycznie je uniewazniaja.
export function useManualOrder(
  items: UnifiedMediaItem[],
  shelf: 'library' | 'wishlist' = 'library'
) {
  const [overrideState, setOverrideState] = useState<{
    base: UnifiedMediaItem[];
    map: Record<string, number>;
  }>({ base: items, map: {} });
  const orderOverrides = useMemo(
    () => (overrideState.base === items ? overrideState.map : {}),
    [overrideState, items]
  );
  const setOrderOverrides = useCallback(
    (update: Record<string, number> | ((prev: Record<string, number>) => Record<string, number>)) =>
      setOverrideState((prev) => {
        const current = prev.base === items ? prev.map : {};
        return { base: items, map: typeof update === 'function' ? update(current) : update };
      }),
    [items]
  );

  const orderedItems = useMemo(
    () =>
      Object.keys(orderOverrides).length === 0
        ? items
        : items.map((item) =>
            item.externalId in orderOverrides
              ? { ...item, activityTs: orderOverrides[item.externalId] }
              : item
          ),
    [items, orderOverrides]
  );

  const handleReorder = useCallback(
    async (updates: OrderEntry[]) => {
      const previous = orderOverrides;
      setOrderOverrides((prev) => {
        const next = { ...prev };
        updates.forEach((u) => (next[u.id] = u.ts));
        return next;
      });

      const res = await reorderMediaAction(
        updates.map((u) => ({ id: u.id, orderAt: u.ts })),
        shelf
      );
      if (!res.success) {
        setOrderOverrides(previous);
        toast.error('Nie udało się zapisać kolejności');
      }
    },
    [orderOverrides, setOrderOverrides, shelf]
  );

  return { orderedItems, handleReorder };
}
