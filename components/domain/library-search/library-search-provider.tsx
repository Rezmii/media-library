'use client';

import { createContext, useContext, useEffect, useState } from 'react';

import dynamic from 'next/dynamic';

// Okno wyszukiwarki (razem z oknem szczegółów) pobiera się dopiero przy pierwszym użyciu.
const LibrarySearchDialog = dynamic(
  () => import('./library-search-dialog').then((module) => module.LibrarySearchDialog),
  { ssr: false }
);

const LibrarySearchContext = createContext<(() => void) | null>(null);

export function useOpenLibrarySearch(): () => void {
  const openSearch = useContext(LibrarySearchContext);
  if (!openSearch) throw new Error('useOpenLibrarySearch wymaga LibrarySearchProvider');
  return openSearch;
}

export function LibrarySearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [wasOpened, setWasOpened] = useState(false);
  if (open && !wasOpened) setWasOpened(true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isShortcut = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
      if (!isShortcut || event.key.toLowerCase() !== 'k') return;
      event.preventDefault(); // w Chrome Ctrl+K przenosi do paska adresu
      if (!event.repeat) setOpen((prev) => !prev);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <LibrarySearchContext.Provider value={() => setOpen(true)}>
      {children}
      {wasOpened && <LibrarySearchDialog open={open} onOpenChange={setOpen} />}
    </LibrarySearchContext.Provider>
  );
}
