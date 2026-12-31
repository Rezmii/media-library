'use client';

import { createContext, useContext, useMemo, useState } from 'react';

import type { UnifiedMediaItem } from '@/core/types/media';

import { QuickReviewPanel } from './quick-review-panel';

interface QuickReviewApi {
  open: (item: UnifiedMediaItem) => void;
  close: (itemId: string) => void;
}

const QuickReviewContext = createContext<QuickReviewApi | null>(null);

export function useQuickReview(): QuickReviewApi {
  const api = useContext(QuickReviewContext);
  if (!api) throw new Error('useQuickReview wymaga QuickReviewProvider');
  return api;
}

// Panel siedzi w układzie strony, a nie przy karcie: po ukończeniu karta przeskakuje na górę
// listy albo znika z „W trakcie”, a panel ma zostać na miejscu.
export function QuickReviewProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<{ item: UnifiedMediaItem; openedAt: number } | null>(null);

  const api = useMemo<QuickReviewApi>(
    () => ({
      open: (item) => setCurrent({ item, openedAt: Date.now() }),
      close: (itemId) => setCurrent((prev) => (prev?.item.externalId === itemId ? null : prev)),
    }),
    []
  );

  return (
    <QuickReviewContext.Provider value={api}>
      {children}
      <p role="status" className="sr-only">
        {current && `Ukończono: ${current.item.title}. Ocena i notatka są na końcu strony.`}
      </p>
      {current && (
        <QuickReviewPanel
          key={`${current.item.externalId}-${current.openedAt}`}
          item={current.item}
          onClose={() => setCurrent(null)}
        />
      )}
    </QuickReviewContext.Provider>
  );
}
