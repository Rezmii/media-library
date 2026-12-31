'use client';

import { useMemo, useRef, useState } from 'react';

import { toast } from 'sonner';

import { isSummary } from '@/core/book-summary';
import { type LibraryEntry, searchLibrary } from '@/core/library-search';
import type { UnifiedMediaItem } from '@/core/types/media';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { MediaDetailsDialog } from '../media-details-dialog';
import { SummaryDetailsDialog } from '../summary-details-dialog';
import { LibrarySearchRow } from './library-search-row';
import { useLibraryIndex } from './use-library-index';

// Okno szczegółów usuwamy dopiero po animacji zamykania (200 ms).
const CLOSE_ANIMATION = 300;

interface LibrarySearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LibrarySearchDialog({ open, onOpenChange }: LibrarySearchDialogProps) {
  const { index, failed, retry } = useLibraryIndex(open);
  const [query, setQuery] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  // Gdzie był kursor przed otwarciem (np. w notatce); null = otwieramy okno pozycji.
  const returnFocus = useRef<HTMLElement | null>(null);

  // Ctrl+K działa też nad otwartym oknem, więc okna mogą leżeć jedno na drugim.
  const [openedItems, setOpenedItems] = useState<UnifiedMediaItem[]>([]);

  const results = useMemo(() => (index ? searchLibrary(index, query) : []), [index, query]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      request.current?.abort();
      setLoadingId(null);
      setQuery('');
    }
    onOpenChange(nextOpen);
  };

  const openEntry = async (entry: LibraryEntry) => {
    if (openedItems.some((item) => item.externalId === entry.id)) {
      handleOpenChange(false);
      return;
    }

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoadingId(entry.id);

    try {
      const res = await fetch(`/api/media/${entry.id}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const item: UnifiedMediaItem = await res.json();
      returnFocus.current = null;
      setOpenedItems((prev) => [...prev, item]);
      handleOpenChange(false);
    } catch {
      if (controller.signal.aborted) return;
      setLoadingId(null);
      toast.error(`Nie udało się otworzyć: ${entry.title}`);
    }
  };

  const removeItem = (id: string) => {
    setTimeout(
      () => setOpenedItems((prev) => prev.filter((item) => item.externalId !== id)),
      CLOSE_ANIMATION
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          aria-describedby={undefined}
          showCloseButton={false}
          onOpenAutoFocus={() => {
            returnFocus.current = document.activeElement as HTMLElement | null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
          className="top-3 block translate-y-0 overflow-hidden border-zinc-700 bg-zinc-950 p-0 sm:top-[12vh] sm:max-w-2xl"
        >
          <DialogTitle className="sr-only">Szukaj w bibliotece</DialogTitle>
          <Command shouldFilter={false} loop className="bg-transparent">
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Tytuł, autor albo wykonawca"
              aria-label="Szukaj w bibliotece"
              className="h-14 text-base"
            />
            <CommandList className="max-h-[min(60vh,34rem)]">
              {!index && !failed && (
                <p role="status" className="py-10 text-center text-sm text-zinc-400">
                  Wczytuję bibliotekę…
                </p>
              )}
              {failed && (
                <div role="alert" className="flex flex-col items-center gap-3 py-8 text-sm">
                  <p className="text-zinc-300">Nie udało się wczytać biblioteki.</p>
                  <Button variant="outline" size="sm" onClick={retry}>
                    Spróbuj ponownie
                  </Button>
                </div>
              )}
              {index && (
                <CommandEmpty className="py-10 text-zinc-400">
                  Nie masz w bibliotece „{query.trim()}”.
                </CommandEmpty>
              )}
              {results.length > 0 && (
                <CommandGroup heading={query.trim() ? undefined : 'Ostatnio dodane'}>
                  {results.map((entry) => (
                    <LibrarySearchRow
                      key={entry.id}
                      entry={entry}
                      loading={loadingId === entry.id}
                      onSelect={() => openEntry(entry)}
                    />
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>

      {openedItems.map((item) => {
        const Details = isSummary(item.metadata) ? SummaryDetailsDialog : MediaDetailsDialog;
        return (
          <Details
            key={item.externalId}
            item={item}
            defaultOpen
            onOpenChange={(nextOpen) => !nextOpen && removeItem(item.externalId)}
          />
        );
      })}
    </>
  );
}
