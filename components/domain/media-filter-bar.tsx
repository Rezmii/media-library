'use client';

import { useEffect, useMemo, useState } from 'react';

import { MEDIA_FLAGS } from '@/config/flags';
import { defaultFilter } from 'cmdk';
import { ArrowDownUp, Check, ChevronDown, Filter, Heart, X } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';

// --- Statusy i sortowanie ---

export type StatusValue = 'BACKLOG' | 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
export type SortKey = 'date' | 'rating' | 'title' | 'year' | 'length' | 'random';
export type SortDir = 'asc' | 'desc';

export const STATUS_OPTIONS: { value: StatusValue; label: string; active: string }[] = [
  {
    value: 'IN_PROGRESS',
    label: 'W trakcie',
    active: 'border-blue-500/50 bg-blue-950/30 text-blue-300',
  },
  {
    value: 'COMPLETED',
    label: 'Ukończone',
    active: 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300',
  },
  {
    value: 'ABANDONED',
    label: 'Porzucone',
    active: 'border-red-500/50 bg-red-950/30 text-red-300',
  },
];

export const SORT_LABELS: Record<SortKey, string> = {
  date: 'Data',
  rating: 'Ocena',
  title: 'Tytuł',
  year: 'Rok premiery',
  length: 'Długość',
  random: 'Losowo',
};

// ... (funkcja getTagCategory pozostaje bez zmian)
function getTagCategory(tag: string): string {
  const trimmed = tag.trim();
  const lowerTag = trimmed.toLowerCase();

  // 1. Rok wydania i dekady
  if (/^(19|20)\d{2}$/.test(trimmed)) return 'Rok wydania';
  if (/lata \d{2}/.test(lowerTag) || /\d{4}s/.test(lowerTag)) return 'Okresy';

  // 2. Platformy
  const platforms = [
    'PC',
    'PlayStation',
    'PS4',
    'PS5',
    'Xbox',
    'Nintendo',
    'Switch',
    'macOS',
    'Linux',
    'iOS',
    'Android',
  ];
  if (platforms.some((p) => new RegExp(`\\b${p}\\b`, 'i').test(trimmed))) return 'Platformy';

  // 3. Typy mediów
  const mediaTypes = [
    'książka',
    'film',
    'serial',
    'gra',
    'muzyka',
    'album',
    'ep',
    'single',
    'podcast',
    'audiobook',
  ];
  if (mediaTypes.includes(lowerTag)) return 'Typ medium';

  // 4. Firmy / Wytwórnie / Studia
  const companies = [
    'press',
    'publishing',
    'records',
    'studio',
    'entertainment',
    'productions',
    'games',
    'music',
    'books',
    'wydawnictwo',
  ];
  if (companies.some((c) => new RegExp(`\\b${c}\\b`, 'i').test(trimmed))) return 'Wydawcy i Studia';

  // 5. Zgadywanie gatunków i tematyki
  const genres = [
    'rock',
    'jazz',
    'pop',
    'metal',
    'rap',
    'hip hop',
    'indie',
    'synth',
    'ambient',
    'blues',
    'classical',
    'punk',
    'akcja',
    'action',
    'komedia',
    'comedy',
    'dramat',
    'drama',
    'thriller',
    'horror',
    'sci-fi',
    'science fiction',
    'fantasy',
    'romans',
    'romance',
    'dokument',
    'documentary',
    'rpg',
    'fps',
    'mmo',
    'strategia',
    'strategy',
    'symulacja',
    'simulation',
    'sport',
    'familijny',
    'anime',
    'manga',
    'psychology',
    'biography',
    'history',
    'science',
    'management',
    'finance',
    'educational',
    'western',
    'wojenny',
    'kryminal',
    'crime',
  ];
  if (genres.some((g) => new RegExp(`\\b${g}\\b`, 'i').test(trimmed))) return 'Gatunki i Tematyka';

  // 6. Twórcy (Autorzy, Aktorzy, Reżyserzy)
  if (/[\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF]/.test(trimmed)) return 'Twórcy';

  const words = trimmed.split(/\s+/);
  if (words.length >= 2 && words.length <= 4) {
    const isName = words.every((word) => {
      if (
        ['de', 'van', 'von', 'der', 'la', 'di', 'del', 'le', 'mc', 'mac'].includes(
          word.toLowerCase()
        )
      )
        return true;
      if (/^\p{Lu}\.?$/u.test(word)) return true;
      return /^\p{Lu}[\p{L}\-']+$/u.test(word);
    });
    if (isName) return 'Twórcy';
  }

  // 7. Reszta
  return 'Inne tagi';
}

// Kategoria potrafi miec ponad tysiac tagow (tworcy). Tyle najczestszych pokazujemy naraz,
// a w trakcie szukania tyle najtrafniejszych.
const MAX_TAGS_PER_CATEGORY = 40;

function matchingTags(tags: { tag: string; count: number }[], search: string) {
  if (!search) return tags;
  return tags
    .map((entry) => ({ entry, score: defaultFilter(entry.tag, search) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry);
}

interface MediaFilterBarProps {
  items: UnifiedMediaItem[];
  selectedTags: string[];
  onTagsChange: (tags: string[]) => void;
  showFavoritesOnly: boolean;
  onFavoritesChange: (show: boolean) => void;
  selectedStatuses: StatusValue[];
  onStatusesChange: (statuses: StatusValue[]) => void;
  sortKey: SortKey;
  onSortKeyChange: (key: SortKey) => void;
  sortDir: SortDir;
  onSortDirChange: (dir: SortDir) => void;
  lengthSortAvailable: boolean;
  flagFilters: Record<string, 'yes' | 'no'>;
  onCycleFlagFilter: (key: string) => void;
}

export function MediaFilterBar({
  items,
  selectedTags,
  onTagsChange,
  showFavoritesOnly,
  onFavoritesChange,
  selectedStatuses,
  onStatusesChange,
  sortKey,
  onSortKeyChange,
  sortDir,
  onSortDirChange,
  lengthSortAvailable,
  flagFilters,
  onCycleFlagFilter,
}: MediaFilterBarProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(''); // Stan wyszukiwarki tagów
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]); // Zwijanie (domyślnie puste)

  // Reset wyszukiwarki po zamknięciu okienka
  useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  const dominantType = useMemo(() => {
    if (items.length === 0) return 'ALL';
    const firstType = items[0].type;
    const allSame = items.every((item) => item.type === firstType);
    return allSame ? firstType : 'ALL';
  }, [items]);

  // Flagi mające zastosowanie do typów obecnych w widoku
  const applicableFlags = useMemo(() => {
    const types = new Set(items.map((i) => i.type));
    return MEDIA_FLAGS.filter((f) => f.types.some((t) => types.has(t as UnifiedMediaItem['type'])));
  }, [items]);

  // Grupowanie tagów
  const groupedTags = useMemo(() => {
    const counts: Record<string, number> = {};
    items.forEach((item) => {
      item.tags.forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });

    const groups: Record<string, { tag: string; count: number }[]> = {};

    Object.entries(counts).forEach(([tag, count]) => {
      const category = getTagCategory(tag);
      if (!groups[category]) groups[category] = [];
      groups[category].push({ tag, count });
    });

    Object.keys(groups).forEach((key) => {
      groups[key].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    });

    return groups;
  }, [items]);

  const sortedCategories = useMemo(() => {
    const categoryOrderMap: Record<string, string[]> = {
      GAME: [
        'Gatunki i Tematyka',
        'Wydawcy i Studia',
        'Typ medium',
        'Okresy',
        'Rok wydania',
        'Inne tagi',
        'Platformy',
        'Twórcy',
      ],
      MOVIE: [
        'Gatunki i Tematyka',
        'Rok wydania',
        'Twórcy',
        'Wydawcy i Studia',
        'Typ medium',
        'Okresy',
        'Inne tagi',
      ],
      SERIES: [
        'Gatunki i Tematyka',
        'Rok wydania',
        'Twórcy',
        'Wydawcy i Studia',
        'Typ medium',
        'Okresy',
        'Inne tagi',
      ],
      BOOK: [
        'Gatunki i Tematyka',
        'Twórcy',
        'Rok wydania',
        'Typ medium',
        'Okresy',
        'Inne tagi',
        'Wydawcy i Studia',
      ],
      ALBUM: [
        'Twórcy',
        'Gatunki i Tematyka',
        'Rok wydania',
        'Typ medium',
        'Okresy',
        'Inne tagi',
        'Wydawcy i Studia',
      ],
      ALL: [
        'Typ medium',
        'Platformy',
        'Gatunki i Tematyka',
        'Twórcy',
        'Wydawcy i Studia',
        'Rok wydania',
        'Okresy',
        'Inne tagi',
      ],
    };

    const preferredOrder = categoryOrderMap[dominantType] || categoryOrderMap['ALL'];

    return Object.keys(groupedTags).sort((a, b) => {
      const indexA = preferredOrder.indexOf(a);
      const indexB = preferredOrder.indexOf(b);

      if (indexA !== -1 && indexB !== -1) return indexA - indexB;

      if (indexA !== -1) return -1;

      if (indexB !== -1) return 1;

      return a.localeCompare(b);
    });
  }, [groupedTags, dominantType]);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      onTagsChange(selectedTags.filter((t) => t !== tag));
    } else {
      onTagsChange([...selectedTags, tag]);
    }
  };

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  const toggleStatus = (status: StatusValue) => {
    if (selectedStatuses.includes(status)) {
      onStatusesChange(selectedStatuses.filter((s) => s !== status));
    } else {
      onStatusesChange([...selectedStatuses, status]);
    }
  };

  return (
    <div className="flex flex-col gap-3 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="justify-between border-dashed border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
            >
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4" />
                <span>Filtruj tagi</span>
              </div>
              {selectedTags.length > 0 && (
                <>
                  <Separator orientation="vertical" className="mx-2 h-4 bg-zinc-700" />
                  <span className="rounded-sm bg-zinc-800 px-1 font-mono text-xs text-zinc-300">
                    {selectedTags.length}
                  </span>
                </>
              )}
            </Button>
          </PopoverTrigger>

          <PopoverContent className="w-[260px] border-zinc-800 bg-zinc-950 p-0" align="start">
            <Command>
              {/* Podpinamy stan search do CommandInput */}
              <CommandInput
                placeholder="Szukaj taga..."
                className="h-9"
                value={search}
                onValueChange={setSearch}
              />
              <CommandList className="custom-scrollbar max-h-[400px] overflow-y-auto">
                {/* cmdk liczy tylko wyrenderowane tagi, a zwiniete kategorie ich nie renderuja —
                    bez warunku komunikat bylby widoczny zaraz po otwarciu filtra. */}
                {search.length > 0 && <CommandEmpty>Nie znaleziono tagu.</CommandEmpty>}

                {sortedCategories.map((category) => {
                  const tagsArray = groupedTags[category];
                  if (!tagsArray || tagsArray.length === 0) return null;

                  // Kategoria jest rozwinięta jeśli użyto wyszukiwarki LUB ręcznie rozwinięto
                  const isExpanded = search.length > 0 || expandedCategories.includes(category);
                  const matching = isExpanded ? matchingTags(tagsArray, search) : [];
                  const visibleTags = matching.slice(0, MAX_TAGS_PER_CATEGORY);

                  return (
                    <div key={category}>
                      <CommandGroup
                        className="text-zinc-400"
                        // Podmieniamy nagłówek na interaktywny element
                        heading={
                          <div
                            className="-mx-1 -my-1 flex cursor-pointer items-center justify-between rounded px-1 py-1 transition-colors hover:bg-zinc-900 hover:text-zinc-200"
                            onClick={(e) => {
                              e.stopPropagation(); // Żeby kliknięcie nie zamknęło głównego menu
                              if (search.length === 0) {
                                toggleCategory(category);
                              }
                            }}
                          >
                            <span>{category}</span>
                            {/* Pokazujemy strzałkę tylko gdy nie ma aktywnego wyszukiwania */}
                            {search.length === 0 && (
                              <ChevronDown
                                className={cn(
                                  'h-3 w-3 text-zinc-500 transition-transform duration-200',
                                  isExpanded ? 'rotate-180' : ''
                                )}
                              />
                            )}
                          </div>
                        }
                      >
                        {visibleTags.map(({ tag, count }) => {
                          const isSelected = selectedTags.includes(tag);
                          return (
                            <CommandItem
                              key={tag}
                              onSelect={() => toggleTag(tag)}
                              className="cursor-pointer"
                            >
                              <div
                                className={cn(
                                  'border-primary mr-2 flex h-4 w-4 items-center justify-center rounded-sm border transition-colors',
                                  isSelected
                                    ? 'bg-primary text-primary-foreground'
                                    : 'opacity-50 [&_svg]:invisible'
                                )}
                              >
                                <Check className="h-3 w-3" />
                              </div>
                              <span className="truncate">{tag}</span>
                              <span className="text-muted-foreground ml-auto pl-2 font-mono text-xs">
                                {count}
                              </span>
                            </CommandItem>
                          );
                        })}
                        {matching.length > visibleTags.length && (
                          <p className="px-2 py-1.5 text-xs text-zinc-500">
                            Pokazano {visibleTags.length} z {matching.length}. Resztę znajdziesz w
                            polu szukania u góry.
                          </p>
                        )}
                      </CommandGroup>
                      <CommandSeparator className="bg-zinc-800/50" />
                    </div>
                  );
                })}

                {selectedTags.length > 0 && (
                  <CommandGroup>
                    <CommandItem
                      onSelect={() => onTagsChange([])}
                      className="cursor-pointer justify-center py-2 text-center font-medium text-red-400 hover:text-red-300"
                    >
                      Wyczyść filtry tagów
                    </CommandItem>
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onFavoritesChange(!showFavoritesOnly)}
          className={cn(
            'h-9 border-dashed transition-all',
            showFavoritesOnly
              ? 'border-red-500/50 bg-red-950/30 text-red-400 hover:bg-red-900/50 hover:text-red-300'
              : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
          )}
        >
          <Heart className={cn('mr-2 h-4 w-4', showFavoritesOnly && 'fill-current')} />
          Ulubione
        </Button>

        <Separator orientation="vertical" className="mx-1 hidden h-6 bg-zinc-800 sm:block" />

        {/* Pigułki statusu (multi-select, filtr OR) */}
        {STATUS_OPTIONS.map((s) => {
          const active = selectedStatuses.includes(s.value);
          return (
            <Button
              key={s.value}
              variant="outline"
              size="sm"
              onClick={() => toggleStatus(s.value)}
              className={cn(
                'h-9 border-dashed transition-all',
                active
                  ? s.active
                  : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
              )}
            >
              {s.label}
            </Button>
          );
        })}

        {/* Filtry flag (tri-state: brak → z → bez) */}
        {applicableFlags.map((f) => {
          const state = flagFilters[f.key];
          const Icon = f.icon;
          return (
            <Button
              key={f.key}
              variant="outline"
              size="sm"
              onClick={() => onCycleFlagFilter(f.key)}
              title={f.description}
              className={cn(
                'h-9 border-dashed transition-all',
                state === 'yes'
                  ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                  : state === 'no'
                    ? 'border-red-500/50 bg-red-950/30 text-red-300'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
              )}
            >
              <Icon className="mr-2 h-4 w-4" />
              {state === 'no' ? f.labelNeg : f.label}
            </Button>
          );
        })}

        {/* Dropdown sortowania */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto h-9 border-dashed border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
            >
              <ArrowDownUp className="mr-2 h-4 w-4" />
              Sortuj: {SORT_LABELS[sortKey]}
              <span className="ml-1 text-zinc-500">{sortDir === 'desc' ? '↓' : '↑'}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48 border-zinc-800 bg-zinc-950 text-zinc-200"
          >
            <DropdownMenuLabel className="text-zinc-400">Sortuj według</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={sortKey}
              onValueChange={(v) => onSortKeyChange(v as SortKey)}
            >
              <DropdownMenuRadioItem value="date">Data</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="rating">Ocena</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="title">Tytuł</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="year">Rok premiery</DropdownMenuRadioItem>
              {lengthSortAvailable && (
                <DropdownMenuRadioItem value="length">Długość (gry)</DropdownMenuRadioItem>
              )}
              <DropdownMenuRadioItem value="random">Losowo</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator className="bg-zinc-800" />
            <DropdownMenuRadioGroup
              value={sortDir}
              onValueChange={(v) => onSortDirChange(v as SortDir)}
            >
              <DropdownMenuRadioItem value="desc">Malejąco</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="asc">Rosnąco</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {selectedTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {selectedTags.map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="flex h-8 items-center gap-1 border border-emerald-500/30 bg-zinc-800 px-2 pl-3 text-sm text-emerald-400 hover:bg-zinc-800"
            >
              <span className="max-w-[200px] truncate">{tag}</span>
              <button
                onClick={() => toggleTag(tag)}
                className="ml-1 rounded-full p-0.5 text-emerald-500/50 transition-colors hover:bg-zinc-700 hover:text-emerald-400 focus:outline-none"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}

          <Button
            variant="ghost"
            onClick={() => onTagsChange([])}
            className="h-8 px-2 text-xs text-zinc-500 hover:text-zinc-300"
          >
            Wyczyść tagi
          </Button>
        </div>
      )}
    </div>
  );
}
