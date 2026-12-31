'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { AnimatePresence, motion } from 'framer-motion';
import Fuse from 'fuse.js';
import { FolderOpen } from 'lucide-react';
import { toast } from 'sonner';

import { BOOK_FORMAT_KEYS, isBookFormat } from '@/core/book-format';
import type { OrderEntry } from '@/core/reorder';
import { UnifiedMediaItem } from '@/core/types/media';

import { MediaCard } from '@/components/domain/media-card';
import { SearchDialog } from '@/components/domain/search-dialog';
import { Button } from '@/components/ui/button';

import { reorderMediaAction } from '@/actions/media-actions';

import { DashboardHeader } from './dashboard-header';
import { LocalSearchBar } from './local-search-bar';
import { MediaDetailsDialog } from './media-details-dialog';
import {
  MediaFilterBar,
  type SortDir,
  type SortKey,
  type StatusValue,
} from './media-filter-bar';
import { SortableMediaGrid } from './sortable-media-grid';

interface LibraryViewProps {
  title: string;
  items: UnifiedMediaItem[];
  icon?: React.ReactNode;
  initialSortKey?: SortKey;
  headerActions?: React.ReactNode;
}

export function LibraryView({
  title,
  items,
  icon,
  initialSortKey,
  headerActions,
}: LibraryViewProps) {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<StatusValue[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>(initialSortKey ?? 'date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [flagFilters, setFlagFilters] = useState<Record<string, 'yes' | 'no'>>({});

  // Cykl filtra flagi: brak → 'yes' (z) → 'no' (bez) → brak.
  // Papier i ebook sie wykluczaja, wiec wlaczenie jednego filtra wylacza drugi.
  const cycleFlagFilter = (key: string) => {
    setFlagFilters((prev) => {
      const next = { ...prev };
      if (isBookFormat(key)) BOOK_FORMAT_KEYS.forEach((k) => delete next[k]);
      if (prev[key] === undefined) next[key] = 'yes';
      else if (prev[key] === 'yes') next[key] = 'no';
      else delete next[key];
      return next;
    });
  };

  // Stabilna kolejnosc losowa dla sortu "Losowo" / widoku ulubionych. Liczona
  // w useEffect (po mount), zeby nie bylo rozjazdu hydratacji SSR vs klient.
  const [randomOrder, setRandomOrder] = useState<Record<string, number>>({});

  useEffect(() => {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      map[item.externalId] = Math.random();
    });
    setRandomOrder(map);
  }, [items]);

  // Optymistyczne pozycje po przeciagnieciu (id -> nowy activityTs), zanim
  // serwer odda odswiezone dane. Trzymamy je razem z `items`, dla ktorych powstaly —
  // nowe `items` z serwera automatycznie je uniewazniaja.
  const [overrideState, setOverrideState] = useState<{
    base: UnifiedMediaItem[];
    map: Record<string, number>;
  }>({ base: items, map: {} });
  const orderOverrides = useMemo(
    () => (overrideState.base === items ? overrideState.map : {}),
    [overrideState, items]
  );
  const setOrderOverrides = (
    update: Record<string, number> | ((prev: Record<string, number>) => Record<string, number>)
  ) =>
    setOverrideState((prev) => {
      const current = prev.base === items ? prev.map : {};
      return { base: items, map: typeof update === 'function' ? update(current) : update };
    });

  const effectiveItems = useMemo(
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

  const handleReorder = async (updates: OrderEntry[]) => {
    const previous = orderOverrides;
    setOrderOverrides((prev) => {
      const next = { ...prev };
      updates.forEach((u) => (next[u.id] = u.ts));
      return next;
    });

    const res = await reorderMediaAction(updates.map((u) => ({ id: u.id, orderAt: u.ts })));
    if (!res.success) {
      setOrderOverrides(previous);
      toast.error('Nie udało się zapisać kolejności');
    }
  };

  // Wlaczenie "Ulubione" automatycznie przelacza sort na losowy (jak dawniej);
  // wylaczenie przywraca sort sprzed wlaczenia (o ile w miedzyczasie nie zmieniono
  // go recznie).
  const sortBeforeFavorites = useRef<SortKey | null>(null);
  const handleFavoritesChange = (show: boolean) => {
    setShowFavoritesOnly(show);
    if (show) {
      sortBeforeFavorites.current = sortKey;
      setSortKey('random');
    } else {
      if (sortKey === 'random' && sortBeforeFavorites.current) {
        setSortKey(sortBeforeFavorites.current);
      }
      sortBeforeFavorites.current = null;
    }
  };

  // Zmiana klucza sortu ustawia naturalny kierunek: tytul A→Z, reszta malejaco.
  const handleSortKeyChange = (key: SortKey) => {
    setSortKey(key);
    setSortDir(key === 'title' ? 'asc' : 'desc');
  };

  // Opcja sortu "Długość" ma sens tylko gdy w widoku są gry z playtime.
  const lengthSortAvailable = useMemo(
    () => items.some((i) => typeof i.metadata?.playtime === 'number' && i.metadata.playtime > 0),
    [items]
  );

  const filteredItems = useMemo(() => {
    let result = [...effectiveItems];

    if (showFavoritesOnly) {
      result = result.filter((item) => item.isFavorite);
    }

    if (selectedStatuses.length > 0) {
      result = result.filter(
        (item) => item.status && selectedStatuses.includes(item.status as StatusValue)
      );
    }

    const flagEntries = Object.entries(flagFilters);
    if (flagEntries.length > 0) {
      result = result.filter((item) => {
        const flags = (item.metadata?.flags as Record<string, boolean>) || {};
        return flagEntries.every(([key, state]) => {
          const has = flags[key] === true;
          return state === 'yes' ? has : !has;
        });
      });
    }

    if (selectedTags.length > 0) {
      result = result.filter((item) => selectedTags.every((tag) => item.tags.includes(tag)));
    }

    // Wyszukiwanie ma wlasna kolejnosc trafnosci (Fuse) — wtedy nie sortujemy.
    if (searchQuery.trim() !== '') {
      const fuse = new Fuse(result, {
        keys: [
          { name: 'title', weight: 2.0 },
          { name: 'metadata.originalTitle', weight: 1.5 },
          { name: 'metadata.author', weight: 1.5 },
          { name: 'metadata.artist', weight: 1.5 },
          { name: 'metadata.director', weight: 1.2 },
          { name: 'tags', weight: 1.0 },
          { name: 'metadata.platforms', weight: 1.0 },
          { name: 'metadata.categories', weight: 1.0 },
          { name: 'metadata.publisher', weight: 0.8 },
          { name: 'releaseDate', weight: 0.5 },
          { name: 'note', weight: 0.5 },
        ],
        threshold: 0.3,
        ignoreLocation: true,
      });

      return fuse.search(searchQuery).map((res) => res.item);
    }

    // Sort losowy: stabilny w obrebie sesji (randomOrder), kierunek bez znaczenia.
    if (sortKey === 'random') {
      result.sort(
        (a, b) => (randomOrder[a.externalId] ?? 0) - (randomOrder[b.externalId] ?? 0)
      );
      return result;
    }

    // Sortowanie (porownanie w sensie rosnacym, kierunek aplikowany na koncu).
    const primary = (a: UnifiedMediaItem, b: UnifiedMediaItem) => {
      switch (sortKey) {
        case 'rating':
          return (a.rating ?? -1) - (b.rating ?? -1);
        case 'title':
          return a.title.localeCompare(b.title, 'pl');
        case 'year':
          return (parseInt(a.releaseDate ?? '', 10) || 0) - (parseInt(b.releaseDate ?? '', 10) || 0);
        case 'length':
          return (Number(a.metadata?.playtime) || 0) - (Number(b.metadata?.playtime) || 0);
        case 'date':
        default:
          return (a.activityTs ?? 0) - (b.activityTs ?? 0);
      }
    };

    result.sort((a, b) => {
      let r = primary(a, b);
      r = sortDir === 'desc' ? -r : r;
      if (r !== 0) return r;
      // Stabilny tiebreak (niezalezny od kierunku), malejaco po id — jak w repozytorium,
      // zeby kolejnosc remisow zgadzala sie z serwerem (wazne dla przeciagania).
      return a.externalId < b.externalId ? 1 : a.externalId > b.externalId ? -1 : 0;
    });

    return result;
  }, [
    effectiveItems,
    selectedTags,
    showFavoritesOnly,
    searchQuery,
    selectedStatuses,
    sortKey,
    sortDir,
    randomOrder,
    flagFilters,
  ]);

  // Przeciaganie tylko w widoku osi czasu (Data, najnowsze najpierw) bez wyszukiwania —
  // wtedy kolejnosc na ekranie = kolejnosc zapisywana. Filtry tagow/statusow nie
  // przeszkadzaja: nowa pozycja liczy sie miedzy widocznymi sasiadami.
  const sortableEnabled =
    sortKey === 'date' &&
    sortDir === 'desc' &&
    searchQuery.trim() === '' &&
    filteredItems.length > 1;

  // Losowa kolejnosc powstaje dopiero po mount (patrz randomOrder). Do tego czasu nie
  // pokazujemy siatki, zeby nie mignela kolejnosc "po dacie" i nie przeskoczyla.
  const randomPending =
    sortKey === 'random' && items.length > 0 && Object.keys(randomOrder).length === 0;

  const gridClassName =
    'grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';

  return (
    <div className="animate-in fade-in space-y-8 duration-500">
      <DashboardHeader title={title} count={items.length} icon={icon} actions={headerActions} />

      {/* Użycie nowego komponentu */}
      {items.length > 0 && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <MediaFilterBar
            items={items}
            selectedTags={selectedTags}
            onTagsChange={setSelectedTags}
            showFavoritesOnly={showFavoritesOnly}
            onFavoritesChange={handleFavoritesChange}
            selectedStatuses={selectedStatuses}
            onStatusesChange={setSelectedStatuses}
            sortKey={sortKey}
            onSortKeyChange={handleSortKeyChange}
            sortDir={sortDir}
            onSortDirChange={setSortDir}
            lengthSortAvailable={lengthSortAvailable}
            flagFilters={flagFilters}
            onCycleFlagFilter={cycleFlagFilter}
          />

          <div className="w-full shrink-0 lg:w-72">
            <LocalSearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Szukaj (tytuł, twórca, tag...)"
            />
          </div>
        </div>
      )}

      {/* Pusty stan dla filtrów */}
      <AnimatePresence mode="wait">
        {randomPending ? null : filteredItems.length === 0 && items.length > 0 ? (
          <motion.div
            key="no-results"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex flex-col items-center gap-4 py-20 text-center"
          >
            <p className="text-zinc-500">Brak wyników dla wybranych kryteriów.</p>
            <Button
              variant="outline"
              onClick={() => {
                setSelectedTags([]);
                setShowFavoritesOnly(false);
                setSearchQuery('');
                setSelectedStatuses([]);
                setFlagFilters({});
              }}
            >
              Wyczyść filtry
            </Button>
          </motion.div>
        ) : items.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-800/50 bg-zinc-900/20 py-24 text-center"
          >
            <div className="mb-4 rounded-full bg-zinc-900 p-4">
              <FolderOpen className="h-10 w-10 text-zinc-600" />
            </div>
            <h3 className="mb-2 text-xl font-bold">Pusto tutaj</h3>
            <SearchDialog>
              <Button variant="secondary" size="lg">
                Rozpocznij wyszukiwanie
              </Button>
            </SearchDialog>
          </motion.div>
        ) : sortableEnabled ? (
          /* SIATKA Z PRZECIAGANIEM (dnd-kit sam animuje przesuwanie, bez framer `layout`) */
          <motion.div key="sortable" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <SortableMediaGrid
              items={filteredItems}
              className={gridClassName}
              onReorder={handleReorder}
            />
          </motion.div>
        ) : (
          /* SIATKA Z ANIMACJĄ LAYOUTU */
          <motion.div
            key="grid"
            layout // To sprawia, że kafelki płynnie się przesuwają na nowe pozycje
            className={gridClassName}
          >
            <AnimatePresence>
              {filteredItems.map((item) => (
                <motion.div
                  key={item.externalId}
                  layout // Płynne przesuwanie
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                >
                  <MediaDetailsDialog item={item}>
                    <MediaCard item={item} isAdded={true} />
                  </MediaDetailsDialog>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
