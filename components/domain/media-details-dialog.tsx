'use client';

import { useEffect, useState } from 'react';

import Image from 'next/image';

import {
  addToLibraryAction,
  updateCompletedSeasonsAction,
  updateMediaDetailsAction,
  updateStatusAction,
} from '@/actions/media-actions';
import { flagsForType } from '@/config/flags';
import {
  AlignLeft,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Check,
  Clock,
  Disc,
  ExternalLink,
  Images,
  ListMusic,
  Loader2,
  Package,
  Plus,
  ScrollText,
  Tv,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { hasBookData, resolveBookData } from '@/core/book-data';
import { type BookFormat, bookFormatOf } from '@/core/book-format';
import { isSeriesFinished, isSeriesFullyWatched } from '@/core/series';
import { UnifiedMediaDetails, UnifiedMediaItem } from '@/core/types/media';

import { coverLoader, coverUrl } from '@/lib/cover-url';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

import { BookFormatControl } from './book-format-control';
import { DeleteMediaButton } from './delete-media-button';
import { DetailsLoadError } from './details-load-error';
import { FactList } from './details/fact-list';
import { MediaFacts } from './details/media-facts';
import { RelatedTitles } from './details/related-titles';
import { ScoreBadge } from './details/score-badge';
import { TrailerLink } from './details/trailer-link';
import { WhereToWatch } from './details/where-to-watch';
import { FlagControl } from './flag-control';
import { MediaBadge } from './media-badge';
import { StarRating } from './star-rating';
import { StatusSelector } from './status-selector';
import { TagManager } from './tag-manager';
import { useMediaTexts } from './use-media-texts';

interface MediaDetailsDialogProps {
  item: UnifiedMediaItem;
  children: React.ReactNode;
  onAdd?: (item: UnifiedMediaItem) => void;
  onAddSummary?: (item: UnifiedMediaItem) => void; // poboczna opcja, tylko ksiazki
  addsSummary?: boolean; // onAdd dodaje streszczenie (wyszukiwarka w widoku streszczen)
}

// Zdjecia obsady: 2 kolumny na telefonie, 5 w prawej czesci okna na komputerze (ok. 9vw).
// Podajemy troche wiecej, zeby zamiast w185 (piksel w piksel, lekko miekkie) szlo w342.
const CAST_PHOTO_SIZES = '(max-width: 639px) 45vw, (max-width: 767px) 30vw, 11vw';

const getTmdbPersonUrl = (id?: number, name?: string) => {
  if (id) return `https://www.themoviedb.org/person/${id}`;

  if (name) return `https://www.themoviedb.org/search/person?query=${encodeURIComponent(name)}`;
  return '#';
};

export function MediaDetailsDialog({
  item: rawItem,
  children,
  onAdd,
  onAddSummary,
  addsSummary = false,
}: MediaDetailsDialogProps) {
  // Pozycja dodana z tego modala (fallback bez onAdd, np. DLC) — od tej chwili modal
  // pracuje na rekordzie z bazy.
  const [justAddedItem, setJustAddedItem] = useState<UnifiedMediaItem | null>(null);

  // Wynik wyszukiwania / DLC, ktory juz jest w bibliotece, niesie rekord z bazy —
  // wtedy pokazujemy i edytujemy jego (prawdziwy status, ocena, tagi, ID z bazy).
  const item = rawItem.libraryItem ?? justAddedItem ?? rawItem;

  // Edycja tylko dla rekordu z bazy (ma status). Wynik wyszukiwania oznaczony "juz masz",
  // ale bez rekordu, nie moze niczego zapisywac — ID z API nie istnieje w bazie.
  const inLibrary = !!item.isAdded && !!item.status;

  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.note || '');
  const [rating, setRating] = useState(item.rating || 0);
  const [isSaving, setIsSaving] = useState(false);

  // Autozapis notatki: ostatnia zapisana wersja + stan zapisu do podpowiedzi pod polem.
  const [savedNote, setSavedNote] = useState(item.note || '');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteSaveError, setNoteSaveError] = useState(false);
  const [noteSavedOnce, setNoteSavedOnce] = useState(false);

  // Gdy serwer odda nowe wartosci (zmiana w innym miejscu, np. ta sama pozycja w
  // drugim sliderze), przejmujemy je zamiast trzymac stary stan do odswiezenia.
  // Notatke tylko wtedy, gdy nie ma niezapisanego szkicu.
  const [prevRating, setPrevRating] = useState(item.rating || 0);
  if ((item.rating || 0) !== prevRating) {
    setPrevRating(item.rating || 0);
    setRating(item.rating || 0);
  }
  const [prevNote, setPrevNote] = useState(item.note || '');
  if ((item.note || '') !== prevNote) {
    setPrevNote(item.note || '');
    if (note === savedNote) {
      setNote(item.note || '');
      setSavedNote(item.note || '');
    }
  }

  // Format ksiazki zapisany w tym modalu. W wyszukiwarce `item` nie odswieza sie po
  // zapisie, wiec bez tego ponowne otwarcie pokazaloby poprzedni wybor.
  const [savedFormat, setSavedFormat] = useState<{
    metadata: UnifiedMediaItem['metadata'];
    format: BookFormat | null;
  } | null>(null);
  const bookFormat =
    savedFormat?.metadata === item.metadata ? savedFormat.format : bookFormatOf(item.metadata);

  const [details, setDetails] = useState<UnifiedMediaDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [detailsRetry, setDetailsRetry] = useState(0);

  // Toggle daty w naglowku: domyslnie data ukonczenia (jesli jest), po kliknieciu
  // data dodania. Reset przy kazdym otwarciu modala.
  const [showAddedDate, setShowAddedDate] = useState(false);

  const [completedSeasons, setCompletedSeasons] = useState<number[]>(
    (item.metadata?.completedSeasons as number[]) || []
  );
  const seasonsFromProps = JSON.stringify(item.metadata?.completedSeasons || []);
  const [prevSeasonsFromProps, setPrevSeasonsFromProps] = useState(seasonsFromProps);
  if (seasonsFromProps !== prevSeasonsFromProps) {
    setPrevSeasonsFromProps(seasonsFromProps);
    setCompletedSeasons((item.metadata?.completedSeasons as number[]) || []);
  }

  useEffect(() => {
    // Tylko zakonczone seriale: zapowiedziany sezon trwajacego nie moze sam dostac "obejrzane".
    if (item.status === 'COMPLETED' && details?.seasons && isSeriesFinished(details.status)) {
      const allSeasonNumbers = details.seasons.map((s) => s.seasonNumber);

      if (completedSeasons.length !== allSeasonNumbers.length) {
        setCompletedSeasons(allSeasonNumbers);
        if (inLibrary) {
          // Auto-synchronizacja, nie postep uzytkownika -> bez wskakiwania na gore
          updateCompletedSeasonsAction(item.externalId, allSeasonNumbers, false);
        }
      }
    }
  }, [item.status, details?.seasons, details?.status]);

  const handleToggleSeason = async (seasonNumber: number) => {
    if (!inLibrary) {
      toast.error('Najpierw dodaj serial do biblioteki!');
      return;
    }

    const previous = completedSeasons;
    const isCompleted = completedSeasons.includes(seasonNumber);
    const newCompleted = isCompleted
      ? completedSeasons.filter((n) => n !== seasonNumber)
      : [...completedSeasons, seasonNumber];

    setCompletedSeasons(newCompleted);

    const result = await updateCompletedSeasonsAction(item.externalId, newCompleted);
    if (!result.success) {
      setCompletedSeasons(previous);
      toast.error('Nie udało się zapisać sezonu');
      return;
    }

    const allSeasonNumbers = details?.seasons?.map((s) => s.seasonNumber) || [];

    if (
      isSeriesFullyWatched(details?.status, allSeasonNumbers, newCompleted) &&
      item.status !== 'COMPLETED'
    ) {
      await updateStatusAction(item.externalId, 'COMPLETED');
      toast.success('Wszystkie sezony obejrzane! Zmieniono status na Ukończone 🎉');
    }
  };

  useEffect(() => {
    if (open && (!details || detailsFailed)) {
      const fetchDetails = async () => {
        // Rekord z bazy trzyma ID z API w metadata; wynik wyszukiwania ma je wprost
        const cleanId = item.status ? item.metadata?.externalId : item.externalId;
        if (!cleanId) return;

        setIsLoadingDetails(true);
        const params = new URLSearchParams({ id: cleanId, type: item.type });
        if (item.type === 'BOOK' && !hasBookData(item.metadata)) {
          params.set('title', item.title);
          params.set('author', item.metadata.author);
        }
        const data: UnifiedMediaDetails | null = await fetch(`/api/details?${params}`)
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null);
        if (data) setDetails(data);
        setDetailsFailed(!data || !!data.incomplete);
        setIsLoadingDetails(false);
      };
      fetchDetails();
    }
  }, [open, item.type, item.externalId, item.status, item.metadata, detailsRetry]);

  const formatTime = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(0);
    return `${minutes}:${Number(seconds) < 10 ? '0' : ''}${seconds}`;
  };

  const { texts, loading: textsLoading, failed: textsFailed } = useMediaTexts(item, open);

  // Zapisany opis nie przychodzi z lista, tylko z `texts`
  const bookData =
    item.type === 'BOOK'
      ? resolveBookData({ ...item.metadata, description: texts.description }, details)
      : null;
  const pageCount = bookData?.pageCount ?? 0;
  const isAwaitingBookData =
    item.type === 'BOOK' && !hasBookData(item.metadata) && !details && !detailsFailed;

  const missingDescription = textsFailed
    ? 'Nie udało się wczytać opisu.'
    : 'Brak opisu dla tego elementu.';
  const description =
    bookData?.description ||
    texts.description ||
    details?.description ||
    (isAwaitingBookData ? 'Pobieranie opisu…' : missingDescription);

  // Film i serial maja zwykle osobne tlo — do czasu jego poznania nie pokazujemy okladki,
  // zeby jeden obraz nie podmienial drugiego.
  const waitsForBackdrop = textsLoading && (item.type === 'MOVIE' || item.type === 'SERIES');
  const heroImage = texts.backdropUrl || item.coverUrl;
  // Okladka w pelnym rozmiarze wczytuje sie na wierzchu tej z karty, ktora juz jest pobrana.
  const heroPreview =
    heroImage && heroImage === item.coverUrl
      ? {
          backgroundImage: `url("${coverUrl(heroImage, 342)}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : undefined;

  // Gry maja Metascore z RAWG, filmy i seriale z MDBList.
  const metascore: number | undefined =
    item.metadata?.metacritic || details?.criticScores?.metacritic;

  const handleRatingChange = async (newRating: number) => {
    setRating(newRating);

    const result = await updateMediaDetailsAction(item.externalId, newRating, note);

    if (result.success) {
      // Zapis oceny wysyla tez biezaca notatke, wiec ona tez jest juz zapisana.
      setSavedNote(note);
      toast.success(newRating === 0 ? 'Usunięto ocenę' : 'Zaktualizowano ocenę');
    } else {
      toast.error('Błąd zapisu oceny');
      setRating(item.rating || 0);
    }
  };

  const saveNote = async (value: string) => {
    setIsSavingNote(true);
    const result = await updateMediaDetailsAction(item.externalId, rating, value);
    setIsSavingNote(false);

    if (result.success) {
      setSavedNote(value);
      setNoteSaveError(false);
      setNoteSavedOnce(true);
    } else {
      setNoteSaveError(true);
      toast.error('Nie udało się zapisać notatki');
    }
  };

  // Zapis sekunde po ostatnim nacisnieciu klawisza (bez spamu zapytan przy pisaniu).
  useEffect(() => {
    if (!inLibrary || isSavingNote || noteSaveError || note === savedNote) return;
    const timer = setTimeout(() => saveNote(note), 1000);
    return () => clearTimeout(timer);
  }, [note, savedNote, isSavingNote, noteSaveError, inLibrary]);

  const hasSavedUserContent = Boolean(
    inLibrary && ((item.rating && item.rating > 0) || (item.note && item.note.trim().length > 0))
  );

  // Miejsce sekcji oceny/notatki (nad opisem, gdy juz cos w niej jest, inaczej pod nim)
  // ustalamy raz przy otwarciu. Inaczej
  // pierwszy autozapis przerzucalby ja na gore i pole notatki tracilo fokus w trakcie pisania.
  const [userSectionOnTop, setUserSectionOnTop] = useState(hasSavedUserContent);

  // Zamkniecie modala zapisuje od razu to, co jeszcze nie poszlo.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setUserSectionOnTop(hasSavedUserContent);
      setShowAddedDate(false);
    } else if (inLibrary && note !== savedNote && !isSavingNote) {
      saveNote(note);
    }
    setOpen(nextOpen);
  };

  const handleAddFromModal = async () => {
    setIsSaving(true);
    try {
      if (onAdd) {
        onAdd(item);
      } else {
        // Fallback: brak handlera od rodzica (np. nested dialog dla DLC z poziomu
        // gry). Wolamy bezposrednio server action — revalidatePaths odswiezy
        // biblioteke.
        const result = await addToLibraryAction(item);
        if (result.success) {
          if (result.item) setJustAddedItem(result.item);
          toast.success('Dodano do biblioteki', { description: item.title });
        } else {
          toast.error('Nie udało się dodać', { description: result.error });
          return;
        }
      }
      setOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const userSectionContent = inLibrary ? (
    <div className="space-y-6 rounded-2xl border border-zinc-800/50 bg-zinc-900/40 p-6 shadow-sm">
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <label className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
            Twoja Ocena
          </label>
          <div className="origin-left scale-110">
            <StarRating value={rating} onChange={handleRatingChange} />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <label className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
            Prywatna Notatka
          </label>
          <NoteSaveStatus
            saving={isSavingNote}
            error={noteSaveError}
            dirty={note !== savedNote}
            savedOnce={noteSavedOnce}
            onRetry={() => saveNote(note)}
          />
        </div>
        <Textarea
          placeholder="Tutaj możesz zapisać swoje przemyślenia, postępy lub recenzję..."
          className="min-h-[120px] resize-none border-zinc-800 bg-zinc-950 text-base focus:border-emerald-500/50"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </div>
  ) : item.isAdded ? (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-6">
      <h3 className="mb-2 text-lg font-bold text-zinc-200">Masz to już w bibliotece</h3>
      <p className="mb-4 text-zinc-400">Ocenę, notatkę i status zmienisz z poziomu biblioteki.</p>
    </div>
  ) : (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-6">
      <h3 className="mb-2 text-lg font-bold text-zinc-200">Nie masz tego w bibliotece</h3>
      <p className="mb-4 text-zinc-400">
        {addsSummary
          ? 'Streszczenie nie ma statusu, oceny ani notatki.'
          : 'Dodaj ten tytuł, aby móc śledzić postępy, wystawiać oceny i pisać notatki.'}
      </p>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <div className="cursor-pointer">{children}</div>
      </DialogTrigger>

      <DialogContent className="flex h-[95vh] w-[95vw] flex-col gap-0 overflow-hidden border-zinc-800 bg-zinc-950 p-0 md:h-[80vh] md:w-[80vw] md:max-w-[80vw] md:flex-row">
        <DialogTitle className="sr-only">{item.title}</DialogTitle>
        <div className="relative h-48 w-full shrink-0 overflow-hidden bg-zinc-900 md:h-full md:w-[40%] lg:w-[35%]">
          {waitsForBackdrop ? null : heroImage ? (
            item.type === 'BOOK' ? (
              <>
                <Image
                  src={heroImage}
                  alt=""
                  aria-hidden="true"
                  fill
                  className="scale-110 object-cover opacity-50 blur-2xl"
                  unoptimized
                />
                <Image
                  src={heroImage}
                  alt={item.title}
                  fill
                  className="object-contain p-4 md:p-8"
                  unoptimized
                />
              </>
            ) : (
              <Image
                src={heroImage}
                alt={item.title}
                fill
                className="object-cover opacity-90 md:opacity-100"
                style={heroPreview}
                unoptimized
              />
            )
          ) : (
            <div className="flex h-full items-center justify-center text-xl font-bold text-zinc-700">
              Brak zdjęcia
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent md:hidden" />
        </div>

        <div className="relative flex h-full flex-1 flex-col overflow-hidden">
          {/* Scrollowalna zawartość */}
          <div className="custom-scrollbar flex-1 space-y-8 overflow-y-auto p-6 md:p-10">
            {/* 1. Header */}
            <div className="space-y-6">
              <div className="flex items-start justify-between">
                {/* Badge i Status */}
                <div className="flex items-center gap-3">
                  <MediaBadge type={item.type} className="px-3 py-1 text-sm" />
                  {inLibrary && (
                    <StatusSelector id={item.externalId} currentStatus={item.status || 'BACKLOG'} />
                  )}
                </div>
              </div>

              <div>
                <h2 className="mb-3 text-3xl leading-tight font-black tracking-tight text-zinc-100 md:text-5xl">
                  {item.title}
                </h2>

                {item.metadata.originalTitle && item.metadata.originalTitle !== item.title && (
                  <p className="mb-3 text-lg text-zinc-500 italic">{item.metadata.originalTitle}</p>
                )}

                <div className="flex flex-wrap items-center gap-4 text-base text-zinc-400">
                  {item.releaseDate && (
                    <span
                      className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-1"
                      title="Data premiery"
                    >
                      <Calendar className="h-4 w-4 text-zinc-400" />
                      {details?.fullReleaseDate ?? item.releaseDate}
                    </span>
                  )}

                  {inLibrary &&
                    (item.completedAt || item.addedAt) &&
                    (() => {
                      const hasBoth = !!item.completedAt && !!item.addedAt;
                      // Domyslnie data ukonczenia; po kliknieciu data dodania.
                      const showCompleted = !!item.completedAt && !showAddedDate;
                      const label = showCompleted ? 'Ukończono' : 'Dodano';
                      const value = showCompleted ? item.completedAt : item.addedAt;
                      const Icon = showCompleted ? CalendarCheck : CalendarPlus;

                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasBoth) setShowAddedDate((v) => !v);
                          }}
                          title={
                            hasBoth
                              ? 'Kliknij, aby przełączyć datę dodania / ukończenia'
                              : `Data ${showCompleted ? 'ukończenia' : 'dodania'}`
                          }
                          className={cn(
                            'flex items-center gap-2 rounded-md border border-emerald-900/30 bg-emerald-950/30 px-3 py-1 text-emerald-200/80 transition-colors',
                            hasBoth &&
                              'cursor-pointer hover:border-emerald-700/50 hover:bg-emerald-900/30'
                          )}
                        >
                          <Icon className="h-4 w-4 text-emerald-500" />
                          <span className="text-xs font-semibold tracking-wider uppercase opacity-70">
                            {label}:
                          </span>
                          {value}
                        </button>
                      );
                    })()}
                  {Number(item.metadata.tmdbRating) > 0 && (
                    <ScoreBadge
                      label="TMDB"
                      value={item.metadata.tmdbRating}
                      score={Number(item.metadata.tmdbRating) * 10}
                    />
                  )}

                  {(item.metadata.googleRating || item.metadata.openLibraryRating) && (
                    <span className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 font-bold text-zinc-200">
                      <span className="text-md text-zinc-300">
                        {item.metadata.openLibraryRating || item.metadata.googleRating}
                      </span>
                      <span className="text-xs text-zinc-500">/5</span>
                    </span>
                  )}

                  {/* Liczba stron */}
                  {pageCount > 0 && (
                    <span className="flex items-center gap-2 text-zinc-400">
                      <BookOpen className="h-4 w-4" />
                      {pageCount} str.
                    </span>
                  )}

                  {item.metadata.totalTracks && (
                    <span className="flex items-center gap-2 text-zinc-400">
                      <Disc className="h-4 w-4" />
                      {item.metadata.totalTracks} utw.
                    </span>
                  )}

                  {details?.criticScores?.rottenTomatoes && (
                    <ScoreBadge
                      label="Rotten Tomatoes"
                      value={`${details.criticScores.rottenTomatoes}%`}
                      score={details.criticScores.rottenTomatoes}
                    />
                  )}
                  {metascore && (
                    <ScoreBadge label="Metascore" value={String(metascore)} score={metascore} />
                  )}
                  {item.metadata.playtime > 0 && (
                    <span className="flex items-center gap-2 text-zinc-400">
                      <Clock className="h-4 w-4" />
                      {item.metadata.playtime}h
                    </span>
                  )}
                  <span className="font-medium text-zinc-300">
                    {item.type === 'GAME' && (item.metadata.platforms as string[])?.join(', ')}
                    {item.type === 'BOOK' && item.metadata.author}
                    {item.type === 'ALBUM' && item.metadata.artist}
                  </span>
                </div>
              </div>

              <TrailerLink item={item} trailerUrl={details?.trailerUrl} />

              {/* Niestandardowe kategorie (flagi) — klik przelacza */}
              {inLibrary && flagsForType(item.type).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {item.type === 'BOOK' ? (
                    <BookFormatControl
                      key={item.externalId}
                      itemId={item.externalId}
                      initialFormat={bookFormat}
                      mode="chip"
                      onSaved={(format) => setSavedFormat({ metadata: item.metadata, format })}
                    />
                  ) : (
                    flagsForType(item.type).map((def) => (
                      <FlagControl
                        key={def.key}
                        itemId={item.externalId}
                        type={item.type}
                        def={def}
                        initialActive={
                          (item.metadata?.flags as Record<string, boolean>)?.[def.key] === true
                        }
                        mode="chip"
                      />
                    ))
                  )}
                </div>
              )}

              {item.type === 'ALBUM' && (
                <div className="mt-6 space-y-4">
                  {/* Link do Spotify */}
                  {item.metadata.spotifyUrl && (
                    <div className="pt-2">
                      <a
                        href={item.metadata.spotifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 font-semibold text-[#1DB954] transition-colors hover:text-[#1ed760]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Otwórz w Spotify
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            {userSectionOnTop && (
              <div className="animate-in fade-in slide-in-from-bottom-4 mt-8 duration-500">
                {userSectionContent}
              </div>
            )}

            <div className="h-px w-full bg-zinc-800/50" />

            {/* 2. Opis */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-lg font-bold text-zinc-200">
                <AlignLeft className="h-5 w-5 text-emerald-500" /> O tym tytule
              </h3>
              {textsLoading ? (
                <div className="max-w-3xl animate-pulse space-y-3 py-2" aria-label="Wczytuję opis">
                  <div className="h-4 rounded bg-zinc-800" />
                  <div className="h-4 rounded bg-zinc-800" />
                  <div className="h-4 w-2/3 rounded bg-zinc-800" />
                </div>
              ) : (
                <p className="max-w-3xl text-base leading-relaxed text-zinc-400 md:text-lg">
                  {description}
                </p>
              )}
            </div>

            <MediaFacts type={item.type} details={details} bookData={bookData} />

            {inLibrary && !userSectionOnTop && userSectionContent}

            {details?.watch && <WhereToWatch watch={details.watch} />}

            {details?.related && (
              <RelatedTitles
                related={details.related}
                currentLabel={item.type === 'GAME' ? 'Ta gra' : 'Ten film'}
              />
            )}

            {detailsFailed && (
              <DetailsLoadError
                onRetry={() => setDetailsRetry((n) => n + 1)}
                retrying={isLoadingDetails}
              />
            )}

            {item.type === 'ALBUM' && (isLoadingDetails || details) && (
              <div className="mt-8">
                <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
                  <ListMusic className="h-5 w-5 text-emerald-500" /> Lista utworów
                </h3>

                {!details ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {details.tracks?.map((track, index) => (
                      <div
                        key={index}
                        className="group flex items-start justify-between rounded-md px-3 py-2 text-sm transition-colors hover:bg-zinc-900/50"
                      >
                        <div className="flex gap-3">
                          <span className="w-5 text-right font-mono text-zinc-600">
                            {index + 1}.
                          </span>
                          <div className="flex flex-col">
                            <span className="font-medium text-zinc-300">{track.title}</span>
                            {track.features.length > 0 && (
                              <span className="text-xs text-zinc-500">
                                feat. {track.features.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-zinc-600 group-hover:text-zinc-400">
                          {formatTime(track.duration)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {details?.label && (
                  <div className="mt-6">
                    <FactList facts={[{ label: 'Wytwórnia', value: details.label }]} />
                  </div>
                )}
              </div>
            )}

            {(item.type === 'MOVIE' || item.type === 'SERIES') && details && (
              <div className="mt-8 space-y-8">
                {/* 2. SEZONY (Tylko Seriale) */}
                {item.type === 'SERIES' && details.seasons && (
                  <div>
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
                      <Tv className="h-5 w-5 text-emerald-500" /> Sezony
                    </h3>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                      {details.seasons.map((season) => {
                        const isCompleted = completedSeasons.includes(season.seasonNumber);

                        return (
                          <div
                            key={season.seasonNumber}
                            className="group flex gap-3 rounded-lg border border-zinc-800/50 bg-zinc-900/50 p-2"
                          >
                            {/* POSTER (Z przyciskiem Toggle) */}
                            <div
                              className="relative h-16 w-12 shrink-0 cursor-pointer overflow-hidden rounded shadow-sm"
                              onClick={() => handleToggleSeason(season.seasonNumber)}
                              title={
                                isCompleted ? 'Oznacz jako nieobejrzany' : 'Oznacz jako obejrzany'
                              }
                            >
                              {season.posterUrl ? (
                                <Image
                                  loader={coverLoader}
                                  src={season.posterUrl}
                                  alt={season.name}
                                  fill
                                  sizes="48px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="h-16 w-12 shrink-0 rounded bg-zinc-800" />
                              )}

                              {/* OVERLAY: Elegancki Ptaszek */}
                              <div
                                className={cn(
                                  'absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full border transition-all duration-200',
                                  isCompleted
                                    ? 'scale-100 border-emerald-500 bg-emerald-500/90 text-white shadow-md shadow-emerald-500/20'
                                    : 'scale-90 border-white/40 bg-black/40 text-transparent group-hover:scale-100 group-hover:border-white/80 group-hover:text-white/60'
                                )}
                              >
                                <Check className="h-3 w-3 stroke-[3]" />
                              </div>
                            </div>

                            {/* INFO O SEZONIE */}
                            <div className="flex flex-col justify-center">
                              <span
                                className={cn(
                                  'text-sm font-bold transition-colors',
                                  isCompleted ? 'text-emerald-400' : 'text-zinc-200'
                                )}
                              >
                                {season.name}
                              </span>
                              <span className="text-xs text-zinc-500">
                                {season.episodeCount} odc. • {season.airDate}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. OBSADA (Filmy i Seriale) */}
                {details.cast && details.cast.length > 0 && (
                  <div>
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
                      <Users className="h-5 w-5 text-emerald-500" /> Obsada
                    </h3>

                    {/* Grid aktorów */}
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                      {details.cast.map((actor) => (
                        <a
                          key={actor.name}
                          href={getTmdbPersonUrl(actor.id, actor.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group relative aspect-[2/3] overflow-hidden rounded-lg bg-zinc-900 transition-transform hover:scale-[1.02] active:scale-95"
                        >
                          {actor.photoUrl ? (
                            <Image
                              loader={coverLoader}
                              src={actor.photoUrl}
                              alt={actor.name}
                              fill
                              sizes={CAST_PHOTO_SIZES}
                              className="object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center bg-zinc-800 text-zinc-700">
                              Brak foto
                            </div>
                          )}

                          <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/95 via-black/40 to-transparent p-2">
                            <span className="text-sm leading-tight font-bold text-white transition-colors group-hover:text-emerald-400">
                              {actor.name}
                            </span>
                            <span className="truncate text-xs text-zinc-400">
                              {actor.character}
                            </span>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DLC i wydania (gry) */}
            {item.type === 'GAME' && details?.additions && details.additions.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
                  <Package className="h-5 w-5 text-emerald-500" /> DLC i wydania
                </h3>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {details.additions.map((addition) => {
                    const additionItem: UnifiedMediaItem = {
                      externalId: addition.externalId,
                      type: 'GAME',
                      title: addition.title,
                      coverUrl: addition.coverUrl,
                      releaseDate: addition.releaseDate,
                      metadata: {
                        isDLC: true,
                        parentGameId: item.metadata?.externalId ?? item.externalId,
                        parentGameTitle: item.title,
                        platforms: [],
                        playtime: 0,
                        rawgRating: addition.rating?.toFixed(2),
                        metacritic: addition.metacritic,
                      },
                      tags: [],
                      // DLC juz w bibliotece: modal pokaze istniejacy wpis zamiast "Dodaj"
                      isAdded: !!addition.libraryItem,
                      libraryItem: addition.libraryItem,
                    };

                    return (
                      <MediaDetailsDialog key={addition.externalId} item={additionItem}>
                        <div className="group cursor-pointer">
                          <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-zinc-800 transition-all group-hover:scale-[1.02] group-hover:ring-emerald-500/50">
                            {addition.coverUrl ? (
                              <Image
                                src={addition.coverUrl}
                                alt={addition.title}
                                fill
                                className="object-cover transition-transform duration-500 group-hover:scale-110"
                                unoptimized
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-xs text-zinc-700">
                                Brak okładki
                              </div>
                            )}
                          </div>
                          <p
                            className="mt-2 line-clamp-2 text-sm font-medium text-zinc-200 transition-colors group-hover:text-emerald-400"
                            title={addition.title}
                          >
                            {addition.title}
                          </p>
                          {addition.releaseDate && (
                            <p className="text-xs text-zinc-500">{addition.releaseDate}</p>
                          )}
                        </div>
                      </MediaDetailsDialog>
                    );
                  })}
                </div>
              </div>
            )}

            {!inLibrary && <div className="mt-8">{userSectionContent}</div>}

            {inLibrary && (
              <>
                <hr className="my-6 border-zinc-800" />
                <div className="space-y-2">
                  <TagManager itemId={item.externalId} initialTags={item.tags} />
                </div>
              </>
            )}

            {/* Zrzuty ekranu (gry / filmy / seriale) — max 4, układ 2x2 na desktopie */}
            {details?.screenshots && details.screenshots.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-zinc-200">
                  <Images className="h-5 w-5 text-emerald-500" /> Zrzuty ekranu
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {details.screenshots.slice(0, 4).map((url, i) => (
                    <div
                      key={i}
                      className="relative aspect-video overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-zinc-800"
                    >
                      <Image
                        src={url}
                        alt={`Zrzut ekranu ${i + 1}`}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {inLibrary ? (
            <div className="flex justify-end gap-2 border-t border-zinc-800 bg-zinc-950/80 p-6 backdrop-blur-sm">
              <DeleteMediaButton
                id={item.externalId}
                title={item.title}
                size="lg"
                onSuccess={() => setOpen(false)}
                className="text-zinc-500 hover:bg-red-950/30 hover:text-red-400"
              />
            </div>
          ) : item.isAdded ? (
            <div className="flex justify-end gap-2 border-t border-zinc-800 bg-zinc-950/80 p-6 backdrop-blur-sm">
              <Button disabled size="lg" variant="secondary" className="gap-2 px-8 text-base">
                <Check className="h-5 w-5" />W bibliotece
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-800 bg-zinc-950/80 p-6 backdrop-blur-sm">
              {onAddSummary && item.type === 'BOOK' && (
                <Button
                  onClick={() => {
                    onAddSummary(item);
                    setOpen(false);
                  }}
                  size="lg"
                  variant="outline"
                  className="gap-2 border-zinc-700 text-base text-zinc-300"
                >
                  <ScrollText className="h-5 w-5" aria-hidden="true" />
                  Jako streszczenie
                </Button>
              )}
              <Button
                onClick={handleAddFromModal}
                disabled={isSaving}
                size="lg"
                className="gap-2 bg-white px-8 text-base font-semibold text-black hover:bg-zinc-200"
              >
                <Plus className="h-5 w-5" />
                {isSaving
                  ? 'Dodawanie...'
                  : addsSummary
                    ? 'Dodaj streszczenie'
                    : 'Dodaj do biblioteki'}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Podpowiedz przy notatce: co sie dzieje z autozapisem.
function NoteSaveStatus({
  saving,
  error,
  dirty,
  savedOnce,
  onRetry,
}: {
  saving: boolean;
  error: boolean;
  dirty: boolean;
  savedOnce: boolean;
  onRetry: () => void;
}) {
  if (saving) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-zinc-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Zapisywanie…
      </span>
    );
  }
  if (error) {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="text-xs text-red-400 underline-offset-2 hover:underline"
      >
        Nie zapisano — spróbuj ponownie
      </button>
    );
  }
  if (dirty) {
    return <span className="text-xs text-zinc-500">Zapisze się za chwilę…</span>;
  }
  if (savedOnce) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-emerald-500/80">
        <Check className="h-3.5 w-3.5" /> Zapisano
      </span>
    );
  }
  return <span className="text-xs text-zinc-600">Zapisuje się automatycznie</span>;
}
