'use client';

import { useEffect, useId, useRef, useState } from 'react';

import Image from 'next/image';

import { updateMediaDetailsAction } from '@/actions/media-actions';
import { CheckCircle2, X } from 'lucide-react';
import { toast } from 'sonner';

import type { ReviewChanges, UnifiedMediaItem } from '@/core/types/media';

import { coverLoader } from '@/lib/cover-url';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

import { StarRating } from '../star-rating';

const NOTE_SAVE_DELAY = 1000;
const CLOSE_DELAY = 4000;

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface QuickReviewPanelProps {
  item: UnifiedMediaItem;
  label: string; // co się właśnie stało, np. „Ukończone”
  onSaved?: (changes: ReviewChanges) => void;
  onUndo?: () => void; // cofa zmianę, która otworzyła panel
  onClose: () => void;
}

async function save(id: string, changes: ReviewChanges): Promise<boolean> {
  try {
    return (await updateMediaDetailsAction(id, changes)).success;
  } catch {
    return false; // brak sieci
  }
}

// Notatka z zamykanego panelu: pola już nie ma, więc błąd pokazujemy w powiadomieniu.
async function saveNoteAfterClose(
  item: UnifiedMediaItem,
  note: string,
  onSaved: QuickReviewPanelProps['onSaved']
) {
  if (await save(item.externalId, { note })) {
    onSaved?.({ note });
    return;
  }
  toast.error(`Nie zapisano notatki: ${item.title}`, {
    duration: Infinity,
    action: { label: 'Zapisz ponownie', onClick: () => saveNoteAfterClose(item, note, onSaved) },
  });
}

export function QuickReviewPanel({ item, label, onSaved, onUndo, onClose }: QuickReviewPanelProps) {
  const noteId = useId();
  const [rating, setRating] = useState(item.rating || 0);
  const [note, setNote] = useState(item.note || '');
  const [savedNote, setSavedNote] = useState(item.note || '');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [justRated, setJustRated] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const handleRatingChange = async (newRating: number) => {
    const previous = rating;
    setRating(newRating);
    setSaveState('saving');
    const saved = await save(item.externalId, { rating: newRating });
    setSaveState(saved ? 'saved' : 'error');
    if (saved) {
      setJustRated(newRating > 0);
      onSaved?.({ rating: newRating });
    } else {
      setRating(previous);
    }
  };

  const noteChanged = note !== savedNote;

  useEffect(() => {
    if (!noteChanged || saveState === 'saving' || saveState === 'error') return;
    const timer = setTimeout(async () => {
      setSaveState('saving');
      const saved = await save(item.externalId, { note });
      if (saved) {
        setSavedNote(note);
        onSaved?.({ note });
      }
      setSaveState(saved ? 'saved' : 'error');
    }, NOTE_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [noteChanged, note, saveState, item.externalId, onSaved]);

  // Każde zamknięcie (krzyżyk, Escape, kolejna ukończona pozycja) dopisuje to, co nie poszło.
  const unsavedNote = useRef<string | null>(null);
  useEffect(() => {
    unsavedNote.current = noteChanged ? note : null;
  }, [noteChanged, note]);
  useEffect(
    () => () => {
      if (unsavedNote.current !== null) saveNoteAfterClose(item, unsavedNote.current, onSaved);
    },
    // Panel ma `key` z id pozycji, więc `item` się w nim nie zmienia
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Po ocenie panel znika sam, chyba że ktoś trzyma na nim kursor albo pisze.
  const canClose = justRated && !isHovered && !isFocused && !noteChanged && saveState === 'saved';
  useEffect(() => {
    if (!canClose) return;
    const timer = setTimeout(onClose, CLOSE_DELAY);
    return () => clearTimeout(timer);
  }, [canClose, onClose]);

  return (
    <section
      aria-label={`Ocena i notatka: ${item.title}`}
      className="animate-in fade-in-0 slide-in-from-bottom-4 fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-xl border border-zinc-700 bg-zinc-950 p-4 shadow-2xl duration-200 sm:bottom-6"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={(e) => setIsFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setIsFocused(false)}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="flex gap-4">
        {item.coverUrl && (
          <div className="relative aspect-[2/3] w-16 shrink-0 self-start overflow-hidden rounded-md bg-zinc-900">
            <Image
              loader={coverLoader}
              src={item.coverUrl}
              alt=""
              fill
              sizes="64px"
              className="object-cover"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {label}
            {onUndo && (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={onUndo}
                className="h-6 px-2 text-zinc-300 underline"
              >
                Cofnij
              </Button>
            )}
          </p>
          <p className="truncate pr-6 text-base font-semibold text-zinc-100" title={item.title}>
            {item.title}
          </p>
          <div className="mt-2 -ml-1">
            <StarRating value={rating} onChange={handleRatingChange} size="lg" />
          </div>
        </div>
      </div>

      <div className="mt-3 mb-1.5 flex min-h-6 items-center justify-between gap-3 text-sm">
        <label htmlFor={noteId} className="font-medium text-zinc-300">
          Notatka
        </label>
        <span role="status" className={saveState === 'error' ? 'text-red-400' : 'text-zinc-400'}>
          {saveState === 'saving' && 'Zapisuję…'}
          {saveState === 'saved' && !noteChanged && 'Zapisano'}
          {saveState === 'error' && 'Nie udało się zapisać'}
        </span>
      </div>
      <Textarea
        id={noteId}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          // Po błędzie próbujemy znowu przy następnej zmianie
          setSaveState((state) => (state === 'error' ? 'idle' : state));
        }}
        className="max-h-40 min-h-20 resize-none border-zinc-800 bg-zinc-900 text-base"
      />

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Zamknij"
        onClick={onClose}
        className="absolute top-2 right-2 h-9 w-9 text-zinc-400 hover:text-zinc-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>
    </section>
  );
}
