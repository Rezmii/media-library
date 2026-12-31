'use client';

import { useEffect, useRef, useState, useTransition } from 'react';

import { usePathname } from 'next/navigation';

import { addToLibraryAction, searchMediaAction } from '@/actions/media-actions';
import { MediaType } from '@prisma/client';
import { Loader2, RotateCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { type Shelf, isOnWishlist, shelfOf } from '@/core/shelf';
import { ReviewChanges, UnifiedMediaItem } from '@/core/types/media';

import { MediaDetailsDialog } from '@/components/domain/media-details-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { MediaCard } from './media-card';
import {
  QuickReviewSlot,
  isInQuickReview,
  useQuickReview,
} from './quick-review/quick-review-provider';
import { SummaryDetailsDialog } from './summary-details-dialog';

interface SearchDialogProps {
  children: React.ReactNode;
  shelf?: Shelf; // dokad dodaje "+"
  type?: MediaType | 'ALL'; // czego szukac; bez tego wedlug adresu strony
}

const DIALOG_TITLES: Record<Shelf, string> = {
  library: 'Dodaj do biblioteki',
  summaries: 'Dodaj streszczenie',
  wishlist: 'Dodaj do sprawdzenia',
};

const TYPE_BY_PATH: [string, MediaType][] = [
  ['/games', 'GAME'],
  ['/movies', 'MOVIE'],
  ['/series', 'SERIES'],
  ['/books', 'BOOK'],
  ['/music', 'ALBUM'],
];

const SEARCHED_TITLES: Record<MediaType | 'ALL', string> = {
  GAME: 'gry',
  MOVIE: 'filmu',
  SERIES: 'serialu',
  BOOK: 'książki',
  ALBUM: 'albumu',
  ALL: 'gry, filmu, książki...',
};

// Dodając „Do sprawdzenia”, liczy się tylko ta lista: pozycję z biblioteki też można na nią wpisać.
function isAddedTo(shelf: Shelf, { isAdded, libraryItem }: UnifiedMediaItem): boolean {
  if (shelf === 'wishlist' && libraryItem) return isOnWishlist(libraryItem);
  return !!isAdded;
}

export function SearchDialog({ children, shelf = 'library', type }: SearchDialogProps) {
  const pathname = usePathname();
  const quickReview = useQuickReview();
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

  const searchType = type ?? TYPE_BY_PATH.find(([path]) => pathname.startsWith(path))?.[1] ?? 'ALL';

  useEffect(() => {
    latestQuery.current = query;
    const timer = setTimeout(() => {
      if (query.length >= 2) {
        startTransition(async () => {
          const data = await searchMediaAction(query, searchType).catch(() => ({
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
  }, [query, searchType, retryCount]);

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

  // Ocena i notatka z panelu — okno szczegółów z wyników ma pokazać już nowe
  const updateLibraryItem = (item: UnifiedMediaItem, changes: ReviewChanges) => {
    setResults((prev) =>
      prev.map((r) =>
        r.libraryItem && r.type === item.type && r.externalId === item.externalId
          ? { ...r, libraryItem: { ...r.libraryItem, ...changes } }
          : r
      )
    );
  };

  // Obsługa dodawania
  const addItem = async (item: UnifiedMediaItem, targetShelf: Shelf) => {
    setIsAdding(item.externalId);
    const result = await addToLibraryAction(item, targetShelf);
    setIsAdding(null);

    if (result.success) {
      // Lista zostaje — dodana pozycja dostaje znacznik "juz w bibliotece" i swiezy
      // rekord z bazy (modal szczegolow edytuje go od razu)
      setLibraryItem(item, result.item);

      if (targetShelf === 'wishlist') {
        toast.success('Dodano do sprawdzenia', {
          description: `"${item.title}" jest na końcu listy.`,
        });
      } else if (targetShelf === 'summaries') {
        toast.success('Dodano streszczenie', {
          description: `"${item.title}" jest w zakładce Książki, w Streszczeniach.`,
        });
      } else if (result.item?.status === 'COMPLETED') {
        // Film od razu jest ukończony, więc od razu można go ocenić
        quickReview.open(result.item, {
          label: 'Dodano jako ukończone',
          onSaved: (changes) => updateLibraryItem(item, changes),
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className="flex h-[80vh] flex-col overflow-hidden border-zinc-800 bg-zinc-950 p-0 sm:max-w-5xl"
        // Kliknięcie w panel oceny albo Escape w nim nie zamyka wyszukiwarki
        onInteractOutside={(e) => isInQuickReview(e.target) && e.preventDefault()}
        onEscapeKeyDown={(e) => isInQuickReview(e.target) && e.preventDefault()}
      >
        <div className="space-y-4 border-b border-zinc-800 p-6">
          <DialogTitle className="text-xl font-bold">{DIALOG_TITLES[shelf]}</DialogTitle>
          <div className="relative">
            <Search className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-zinc-500" />
            <Input
              placeholder={`Wpisz tytuł ${SEARCHED_TITLES[searchType]}...`}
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
                {item.libraryItem && shelfOf(item.libraryItem) === 'summaries' ? (
                  <SummaryDetailsDialog
                    item={item.libraryItem}
                    onMoved={(book) => setLibraryItem(item, book)}
                    onDeleted={() => setLibraryItem(item, undefined)}
                    onChanged={(changed) => setLibraryItem(item, changed)}
                    addShelf={shelf}
                  >
                    <MediaCard item={item} addShelf={shelf} isAdded={isAddedTo(shelf, item)} />
                  </SummaryDetailsDialog>
                ) : (
                  <MediaDetailsDialog
                    item={item}
                    onAdd={addItem}
                    addShelf={shelf}
                    onChanged={(changed) => setLibraryItem(item, changed)}
                  >
                    <MediaCard
                      item={item}
                      onAdd={addItem}
                      addShelf={shelf}
                      isAdded={isAddedTo(shelf, item)}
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
        <QuickReviewSlot />
      </DialogContent>
    </Dialog>
  );
}
