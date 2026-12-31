'use client';

import { useEffect, useRef, useState } from 'react';

// Pełna karta to ok. 50 elementów i kilkanaście komponentów (modal, menu statusu, okno
// usuwania, przeciąganie). Przy kilkuset pozycjach tworzenie ich wszystkich naraz blokowało
// stronę, więc karta powstaje dopiero, gdy jej miejsce zbliży się do widocznego obszaru.

// Tyle pierwszych kart renderujemy od razu (także na serwerze): 4 rzędy po 5 kolumn.
export const EAGER_CARDS = 20;

// Zapas ponad i pod ekranem, żeby przy zwykłym przewijaniu karta była gotowa wcześniej.
const NEAR_VIEWPORT = '1000px 0px';

// Jeden wspólny obserwator zamiast osobnego dla każdej karty.
let observer: IntersectionObserver | null = null;
const callbacks = new WeakMap<Element, () => void>();

function onNearViewport(element: Element, callback: () => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        callbacks.get(entry.target)?.();
      });
    },
    { rootMargin: NEAR_VIEWPORT }
  );
  callbacks.set(element, callback);
  observer.observe(element);

  return () => {
    observer?.unobserve(element);
    callbacks.delete(element);
  };
}

interface DeferredCardProps {
  title: string;
  eager: boolean;
  children: React.ReactNode;
}

export function DeferredCard({ title, eager, children }: DeferredCardProps) {
  // Raz pokazana karta zostaje — inaczej przewinięcie zamykałoby otwarty modal.
  const [shown, setShown] = useState(eager);
  const placeholderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (shown || !placeholderRef.current) return;
    return onNearViewport(placeholderRef.current, () => setShown(true));
  }, [shown]);

  if (shown) return children;

  // Ten sam układ co w MediaCard, żeby wysokość strony i pozycja przewinięcia się nie zmieniały.
  return (
    <div ref={placeholderRef} className="flex w-full flex-col gap-3">
      <div className="aspect-[2/3] w-full rounded-xl bg-zinc-900" />
      <div className="mt-1 flex flex-col gap-1.5 px-1">
        <h3 className="truncate text-sm leading-tight font-semibold text-zinc-100">{title}</h3>
        <p className="font-medium">&nbsp;</p>
      </div>
    </div>
  );
}
