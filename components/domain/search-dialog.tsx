'use client';

import { useEffect, useRef, useState, useTransition } from 'react';

import { usePathname } from 'next/navigation';

import { addToLibraryAction, searchMediaAction } from '@/actions/media-actions';
import { MediaType } from '@prisma/client';
import { Loader2, RotateCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { isSummary } from '@/core/book-summary';
import { UnifiedMediaItem } from '@/core/types/media';

import { MediaDetailsDialog } from '@/components/domain/media-details-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { MediaCard } from './media-card';
import { SummaryDetailsDialog } from './summary-details-dialog';

interface SearchDialogProps {
  children: React.ReactNode;
  addSummaries?: boolean; // widok streszczen: "+" dodaje streszczenie zamiast ksiazki
}

export function SearchDialog({ children, addSummaries = false }: SearchDialogProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UnifiedMediaItem[]>([]);
  // Serwisy, ktore nie odpowiedzialy przy ostatnim wyszukiwaniu.
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  const [isSearching, startTransition] = useTransition();
  const [isAdding, setIsAdding] = useState<string | null>(null);
  // Fraza, dla ktorej `results` sa aktualne — "Brak wynikow" pokazujemy dopiero,
  // gdy wyszukiwanie dla biezacej frazy naprawde sie skonczylo.
  const [searchedQuery, setSearchedQuery] = useState('');
  // Najnowsza fraza — odpowiedz na starsze zapytanie nie nadpisze nowszych wynikow.
  const latestQuery = useRef('');

  const getSearchContext = (): { type: MediaType | 'ALL'; label: string } => {
    if (pathname.startsWith('/games')) return { type: 'GAME', label: 'gry' };
    if (pathname.startsWith('/movies')) return { type: 'MOVIE', label: 'filmu' };
    if (pathname.startsWith('/series')) return { type: 'SERIES', label: 'serialu' };
    if (pathname.startsWith('/books')) return { type: 'BOOK', label: 'książki' };
    if (pathname.startsWith('/music')) return { type: 'ALBUM', label: 'albumu' };
    return { type: 'ALL', label: 'gry, filmu, książki...' };
  };

  const context = getSearchContext();

  useEffect(() => {
    latestQuery.current = query;
    const timer = setTimeout(() => {
      if (query.length >= 2) {
        startTransition(async () => {
          const data = await searchMediaAction(query, context.type).catch(() => ({
            items: [],
            failedSources: ['wyszukiwarka'],
          }));
          if (latestQuery.current !== query) return;
          setResults(data.items);
          setFailedSources(data.failedSources);
          setSearchedQuery(query);
        });
      } else {
        setResults([]);
        setFailedSources([]);
        setSearchedQuery('');
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [query, context.type, retryCount]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      setFailedSources([]);
      setSearchedQuery('');
    }
  }, [open]);

  // Podpina rekord z bazy pod wynik wyszukiwania (undefined = nie ma go w bibliotece)
  const setLibraryItem = (item: UnifiedMediaItem, libraryItem: UnifiedMediaItem | undefined) => {
    setResults((prev) =>
      prev.map((r) =>
        r.type === item.type && r.externalId === item.externalId
          ? { ...r, isAdded: !!libraryItem, libraryItem }
          : r
      )
    );
  };

  // Obsługa dodawania
  const addItem = async (item: UnifiedMediaItem, asSummary: boolean) => {
    setIsAdding(item.externalId);
    const result = await addToLibraryAction(item, asSummary);
    setIsAdding(null);

    if (result.success) {
      // Lista zostaje — dodana pozycja dostaje znacznik "juz w bibliotece" i swiezy
      // rekord z bazy (modal szczegolow edytuje go od razu)
      setLibraryItem(item, result.item);

      if (asSummary) {
        toast.success('Dodano streszczenie', {
          description: `"${item.title}" jest w zakładce Książki, w Streszczeniach.`,
        });
      } else {
        toast.success('Dodano do biblioteki', {
          description: `"${item.title}" trafiło do Twojej kolekcji.`,
        });
      }
    } else {
      toast.error('Błąd', {
        description: 'Nie udało się dodać elementu.',
      });
    }
  };

  const handleAdd = (item: UnifiedMediaItem) => addItem(item, addSummaries);
  const handleAddSummary = addSummaries
    ? undefined
    : (item: UnifiedMediaItem) => addItem(item, true);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex h-[80vh] flex-col overflow-hidden border-zinc-800 bg-zinc-950 p-0 sm:max-w-5xl">
        <div className="space-y-4 border-b border-zinc-800 p-6">
          <DialogTitle className="text-xl font-bold">
            {addSummaries ? 'Dodaj streszczenie' : 'Dodaj do biblioteki'}
          </DialogTitle>
          <div className="relative">
            <Search className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-zinc-500" />
            <Input
              placeholder={`Wpisz tytuł ${context.label}...`}
              className="h-12 border-zinc-800 bg-zinc-900/50 pl-10 text-lg focus-visible:ring-emerald-500/50"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            {isSearching && (
              <Loader2 className="absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 animate-spin text-emerald-500" />
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-zinc-950/50 p-6">
          {failedSources.length > 0 && !isSearching && searchedQuery === query && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-sm text-zinc-300"
            >
              <span>Nie odpowiada: {failedSources.join(', ')}.</span>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => setRetryCount((n) => n + 1)}
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                Spróbuj ponownie
              </Button>
            </div>
          )}

          {results.length === 0 &&
            failedSources.length === 0 &&
            !isSearching &&
            query.length >= 2 &&
            searchedQuery === query && (
              <div className="py-10 text-center text-zinc-500">Brak wyników dla "{query}"</div>
            )}

          {results.length === 0 && query.length < 2 && (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-zinc-600">
              <Search className="h-10 w-10 opacity-20" />
              <p>Wpisz co najmniej 2 znaki, aby rozpocząć wyszukiwanie...</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
            {results.map((item) => (
              <div key={`${item.type}-${item.externalId}`} className="relative">
                {item.libraryItem && isSummary(item.libraryItem.metadata) ? (
                  <SummaryDetailsDialog
                    item={item.libraryItem}
                    onMoved={(book) => setLibraryItem(item, book)}
                    onDeleted={() => setLibraryItem(item, undefined)}
                  >
                    <MediaCard item={item} isAdded />
                  </SummaryDetailsDialog>
                ) : (
                  <MediaDetailsDialog
                    item={item}
                    onAdd={handleAdd}
                    onAddSummary={handleAddSummary}
                    addsSummary={addSummaries && item.type === 'BOOK'}
                  >
                    <MediaCard
                      item={item}
                      onAdd={handleAdd}
                      onAddSummary={handleAddSummary}
                      isAdded={item.isAdded || false}
                    />
                  </MediaDetailsDialog>
                )}
                {isAdding === item.externalId && (
                  <div className="absolute inset-0 z-50 flex items-center justify-center rounded-xl bg-black/60 backdrop-blur-sm">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
