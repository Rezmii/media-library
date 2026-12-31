'use client';

import { type ComponentProps, useState } from 'react';

import Link from 'next/link';

// Zwykły <Link> pobiera całą stronę docelową, gdy tylko pojawi się na ekranie — przy menu
// oznaczało to dane wszystkich bibliotek przy każdym wejściu. Tu pobieranie zaczyna się
// po najechaniu, dotknięciu albo wybraniu klawiaturą.
export function HoverPrefetchLink(props: Omit<ComponentProps<typeof Link>, 'prefetch'>) {
  const [active, setActive] = useState(false);
  const activate = () => setActive(true);

  return (
    <Link
      {...props}
      prefetch={active ? null : false}
      onMouseEnter={activate}
      onTouchStart={activate}
      onFocus={activate}
    />
  );
}
