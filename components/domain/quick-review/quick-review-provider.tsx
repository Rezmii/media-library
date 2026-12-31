'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import type { ReviewChanges, UnifiedMediaItem } from '@/core/types/media';

import { QuickReviewPanel } from './quick-review-panel';

interface QuickReviewOptions {
  label?: string;
  onSaved?: (changes: ReviewChanges) => void;
  onUndo?: () => void;
}

interface QuickReviewApi {
  open: (item: UnifiedMediaItem, options?: QuickReviewOptions) => void;
  close: (itemId: string) => void;
  setSlot: (slot: HTMLElement | null) => void;
}

interface CurrentReview extends QuickReviewOptions {
  item: UnifiedMediaItem;
  openedAt: number;
}

const QuickReviewContext = createContext<QuickReviewApi | null>(null);

const PANEL_ATTRIBUTE = 'data-quick-review';

export function useQuickReview(): QuickReviewApi {
  const api = useContext(QuickReviewContext);
  if (!api) throw new Error('useQuickReview wymaga QuickReviewProvider');
  return api;
}

export function isInQuickReview(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${PANEL_ATTRIBUTE}]`) !== null;
}

// Miejsce na panel w oknie dialogowym. Okno blokuje wszystko poza sobą, więc panel musi na ten
// czas leżeć w jego środku.
export function QuickReviewSlot() {
  const { setSlot } = useQuickReview();
  return <div ref={setSlot} />;
}

// Panel siedzi w układzie strony, a nie przy karcie: po ukończeniu karta przeskakuje na górę
// listy albo znika z „W trakcie”, a panel ma zostać na miejscu.
export function QuickReviewProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<CurrentReview | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const api = useMemo<QuickReviewApi>(
    () => ({
      open: (item, options) => setCurrent({ item, openedAt: Date.now(), ...options }),
      close: (itemId) => setCurrent((prev) => (prev?.item.externalId === itemId ? null : prev)),
      setSlot,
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
        <PanelHost slot={slot}>
          <QuickReviewPanel
            key={`${current.item.externalId}-${current.openedAt}`}
            item={current.item}
            label={current.label ?? 'Ukończone'}
            onSaved={current.onSaved}
            onUndo={current.onUndo}
            onClose={() => setCurrent(null)}
          />
        </PanelHost>
      )}
    </QuickReviewContext.Provider>
  );
}

// Jeden element przenoszony między oknem a stroną: po zamknięciu okna panel zostaje na ekranie
// razem z wpisaną notatką.
function PanelHost({ slot, children }: { slot: HTMLElement | null; children: React.ReactNode }) {
  const [host] = useState(() => {
    const element = document.createElement('div');
    element.setAttribute(PANEL_ATTRIBUTE, '');
    return element;
  });

  useLayoutEffect(() => {
    (slot ?? document.body).appendChild(host);
    return () => host.remove();
  }, [slot, host]);

  return createPortal(children, host);
}
