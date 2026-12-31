'use client';

import { useEffect, useRef, useState } from 'react';

import Image from 'next/image';

import { toggleFavoriteAction } from '@/actions/media-actions';
import { secondaryAddOptions } from '@/config/add-options';
import { flagsForType } from '@/config/flags';
import { Check, Clock, Heart, Plus, Star } from 'lucide-react';
import { toast } from 'sonner';

import { bookFormatOf } from '@/core/book-format';
import { type Shelf, shelfOf } from '@/core/shelf';
import { UnifiedMediaItem } from '@/core/types/media';

import { coverLoader } from '@/lib/cover-url';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { BookFormatControl } from './book-format-control';
import { DeleteMediaButton } from './delete-media-button';
import { FlagControl } from './flag-control';
import { MediaBadge } from './media-badge';
import { StatusSelector } from './status-selector';

interface MediaCardProps {
  item: UnifiedMediaItem;
  onAdd?: (item: UnifiedMediaItem, shelf: Shelf) => void;
  addShelf?: Shelf; // dokad dodaje "+"
  isAdded?: boolean;
}

// Szacunkowa szerokość komponentu RatingBadge (Star + cyfra + gap-1) w px.
// Zaokrąglone w górę żeby uniknąć drgań przy resize.
const RATING_BADGE_WIDTH = 38;

// Szerokosc karty przy 1-5 kolumnach siatki (strona ma najwyzej 1600 px, stad stala na koncu).
const CARD_SIZES =
  '(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, (max-width: 1535px) 25vw, 272px';

function getOwnedLabel(ownedShelf: Shelf | undefined, addShelf: Shelf, isAdded: boolean) {
  if (!ownedShelf) return null;
  if (ownedShelf === 'wishlist' || (addShelf === 'wishlist' && isAdded)) {
    return 'Na liście do sprawdzenia';
  }
  if (ownedShelf === 'summaries') return 'Masz streszczenie';
  return addShelf === 'wishlist' ? 'Masz w bibliotece' : null;
}

export function MediaCard({ item, onAdd, addShelf = 'library', isAdded = false }: MediaCardProps) {
  // Wynik wyszukiwania, który jest już w bazie. Przy dodawaniu „Do sprawdzenia” `isAdded` znaczy
  // „jest na liście”, więc pozycja z biblioteki ma i podpis, i przycisk „+”.
  const ownedShelf = item.libraryItem && shelfOf(item.libraryItem);
  const ownedLabel = getOwnedLabel(ownedShelf, addShelf, isAdded);
  const [isFavorite, setIsFavorite] = useState(item.isFavorite || false);

  // Ta sama pozycja moze byc na ekranie w kilku miejscach — przejmujemy wartosc
  // z serwera, gdy zmieni sie po akcji wykonanej gdzie indziej.
  const [prevFavorite, setPrevFavorite] = useState(item.isFavorite || false);
  if ((item.isFavorite || false) !== prevFavorite) {
    setPrevFavorite(item.isFavorite || false);
    setIsFavorite(item.isFavorite || false);
  }

  // Czy ocena mieści się w wierszu z tytułem, czy musi spaść do wiersza subtitle.
  // Default 'subtitle' = bezpieczne (nie szarpie się przy pierwszym renderze, jeśli ocena jest długa).
  const [ratingPlacement, setRatingPlacement] = useState<'title' | 'subtitle'>('subtitle');
  const titleRowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (item.rating == null) return;
    const row = titleRowRef.current;
    const title = titleRef.current;
    if (!row || !title) return;

    const check = () => {
      // scrollWidth = naturalna szerokość tytułu (ignoruje truncate).
      // clientWidth wiersza = pełna dostępna szerokość (stała, niezależna od placement).
      setRatingPlacement(
        title.scrollWidth + RATING_BADGE_WIDTH <= row.clientWidth ? 'title' : 'subtitle'
      );
    };

    check();
    const observer = new ResizeObserver(check);
    observer.observe(row);
    return () => observer.disconnect();
  }, [item.title, item.rating]);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const newState = !isFavorite;
    setIsFavorite(newState);

    const result = await toggleFavoriteAction(item.externalId, newState);
    if (!result.success) {
      setIsFavorite(!newState); // Cofamy w razie błędu serwera
      toast.error('Błąd zapisywania');
    }
  };

  const getSubtitle = () => {
    switch (item.type) {
      case 'ALBUM':
        return item.metadata.artist;
      case 'BOOK':
        return item.metadata.author;
      case 'GAME':
        return item.metadata.categories?.[0] || item.metadata.platforms?.[0] || 'Gra';
      case 'MOVIE':
      case 'SERIES':
        return item.releaseDate;
      default:
        return item.releaseDate;
    }
  };

  const isCompleted = item.status === 'COMPLETED';
  const isInProgress = item.status === 'IN_PROGRESS';
  const isAbandoned = item.status === 'ABANDONED';

  return (
    <div
      className={cn('group relative flex w-full flex-col gap-3 transition-opacity duration-500')}
    >
      <div
        className={cn(
          'relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-zinc-900 shadow-sm transition-all duration-300',

          // Domyślny border (znika gdy wchodzą statusy, żeby nie dublować ramek)
          !item.status && 'border border-zinc-800 group-hover:border-zinc-600',

          // STYL: W TRAKCIE (Niebieska poświata zamiast żółtej)
          isInProgress && 'shadow-[0_0_20px_-5px_rgba(59,130,246,0.5)] ring-2 ring-blue-500',

          isCompleted && 'shadow-none ring-2 ring-emerald-500',

          isAbandoned && 'ring-2 ring-red-900/80'
        )}
      >
        {item.coverUrl ? (
          <Image
            loader={coverLoader}
            src={item.coverUrl}
            alt={item.title}
            fill
            sizes={CARD_SIZES}
            className={cn(
              'object-cover transition-transform duration-500 group-hover:scale-105',
              isAbandoned && 'opacity-50 grayscale'
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-900 font-medium text-zinc-700">
            Brak zdjęcia
          </div>
        )}
        {/* Badge szacowanego czasu gry (RAWG playtime). Widoczny domyslnie,
            chowa sie na hover, zeby ustapic przyciskowi usuwania w tym rogu.
            Podpis "Na liscie do sprawdzenia" zajmuje to samo miejsce na stale. */}
        {item.type === 'GAME' && !ownedLabel && Number(item.metadata?.playtime) > 0 && (
          <div className="absolute right-2 bottom-2 z-10 flex items-center gap-1 rounded-full border border-white/10 bg-black/70 px-2 py-1 text-xs font-medium text-zinc-200 shadow-sm backdrop-blur-md transition-opacity duration-200 group-hover:opacity-0">
            <Clock className="h-3 w-3 text-zinc-400" />~{item.metadata.playtime}h
          </div>
        )}

        {!item.status && (
          <div
            className={cn(
              'absolute inset-0 flex items-center justify-center transition-all duration-300',
              isAdded ? 'bg-black/60 opacity-100' : 'bg-black/60 opacity-0 group-hover:opacity-100'
            )}
          >
            {onAdd && (
              <Button
                size="icon"
                variant={isAdded ? 'secondary' : 'default'}
                className={cn(
                  'h-12 w-12 scale-75 rounded-full transition-transform duration-300 group-hover:scale-100',
                  isAdded && 'bg-emerald-600 text-white hover:bg-emerald-700'
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isAdded) onAdd(item, addShelf);
                }}
                disabled={isAdded}
              >
                {isAdded ? <Check className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
              </Button>
            )}
            {/* Na ekranach dotykowych te opcje sa w oknie szczegolow */}
            {onAdd && !isAdded && (
              <div className="absolute inset-x-3 bottom-3 flex flex-col gap-1.5 [@media(hover:none)]:hidden">
                {secondaryAddOptions(item.type, addShelf).map(({ shelf, label, icon: Icon }) => (
                  <Button
                    key={shelf}
                    size="sm"
                    variant="secondary"
                    className="gap-2 border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd(item, shelf);
                    }}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {!item.status && ownedLabel && (
          <span className="absolute inset-x-3 bottom-3 rounded-md bg-zinc-900 py-1.5 text-center text-sm font-medium text-zinc-200">
            {ownedLabel}
          </span>
        )}

        {item.status ? (
          <>
            <div className="absolute top-2 right-2 left-2 z-10 flex items-start justify-between">
              <div
                className={cn(
                  'flex gap-1.5',
                  item.type === 'BOOK' ? 'items-start' : 'items-center'
                )}
              >
                <MediaBadge type={item.type} />
                {item.type === 'BOOK' ? (
                  <BookFormatControl
                    itemId={item.externalId}
                    initialFormat={bookFormatOf(item.metadata)}
                    mode="icon"
                  />
                ) : (
                  flagsForType(item.type).map((def) => (
                    <FlagControl
                      key={def.key}
                      itemId={item.externalId}
                      type={item.type}
                      def={def}
                      initialActive={item.metadata?.flags?.[def.key] === true}
                      mode="icon"
                    />
                  ))
                )}
              </div>

              <StatusSelector item={{ ...item, status: item.status }} review />
            </div>
            <div
              className="absolute bottom-2 left-2 z-20 transition-opacity duration-200"
              onClick={handleToggleFavorite}
            >
              <button
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border bg-black/60 shadow-sm backdrop-blur-md transition-all hover:scale-110',
                  isFavorite
                    ? 'border-red-500/50 text-red-500'
                    : // Na ekranach dotykowych (brak hover) serduszko widoczne zawsze — inaczej
                      // nie da sie dodac do ulubionych (w modalu nie ma tej opcji).
                      'border-white/10 text-zinc-400 opacity-0 group-hover:opacity-100 hover:border-red-500/30 hover:text-red-400 [@media(hover:none)]:opacity-100'
                )}
              >
                <Heart className={cn('h-4 w-4', isFavorite && 'fill-current')} />
              </button>
            </div>
            <div className="absolute right-2 bottom-2 z-20 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <DeleteMediaButton
                id={item.externalId}
                title={item.title}
                className="h-8 w-8 rounded-full border border-white/10 bg-black/60 text-zinc-400 shadow-sm backdrop-blur-md hover:border-red-500/50 hover:bg-red-950/80 hover:text-red-400"
              />
            </div>
          </>
        ) : (
          <div className="absolute top-2 left-2 opacity-90">
            <MediaBadge type={item.type} />
          </div>
        )}
      </div>

      <div className="mt-1 flex flex-col gap-1.5 px-1">
        <div ref={titleRowRef} className="flex items-center justify-between gap-2">
          <h3
            ref={titleRef}
            className={cn(
              'truncate text-sm leading-tight font-semibold text-zinc-100 transition-colors'
            )}
            title={item.title}
          >
            {item.title}
          </h3>
          {item.rating != null && ratingPlacement === 'title' && (
            <div
              className="flex shrink-0 items-center gap-1 text-sm font-medium text-zinc-300"
              title={`Twoja ocena: ${item.rating}/5`}
            >
              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
              <span>{item.rating}</span>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-md truncate font-medium text-zinc-400">{getSubtitle()}</p>
          {item.rating != null && ratingPlacement === 'subtitle' && (
            <div
              className="flex shrink-0 items-center gap-1 text-sm font-medium text-zinc-300"
              title={`Twoja ocena: ${item.rating}/5`}
            >
              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
              <span>{item.rating}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
