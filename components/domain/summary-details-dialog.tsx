'use client';

import { useState } from 'react';

import Image from 'next/image';

import { moveSummaryToBooksAction } from '@/actions/media-actions';
import { BookOpen, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import type { Shelf } from '@/core/shelf';
import { UnifiedMediaItem } from '@/core/types/media';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

import { DeleteMediaButton } from './delete-media-button';
import { useMediaTexts } from './use-media-texts';
import { WishlistToggleButton } from './wishlist-toggle-button';

interface SummaryDetailsDialogProps {
  item: UnifiedMediaItem; // rekord z bazy (ID z bazy)
  children?: React.ReactNode; // klikniecie otwiera okno; brak przy `defaultOpen`
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Wyszukiwarka trzyma wlasna liste wynikow, wiec musi wiedziec o zmianie.
  onMoved?: (book: UnifiedMediaItem) => void;
  onDeleted?: () => void;
  onChanged?: (item: UnifiedMediaItem) => void; // wpisanie na liste "Do sprawdzenia" i zdjecie z niej
  addShelf?: Shelf; // co dodaje wyszukiwarka, z ktorej otwarto okno
}

// Okno streszczenia: bez statusu, oceny, notatki, formatu i tagow.
export function SummaryDetailsDialog({
  item,
  children,
  defaultOpen = false,
  onOpenChange,
  onMoved,
  onDeleted,
  onChanged,
  addShelf,
}: SummaryDetailsDialogProps) {
  const [open, setOpenState] = useState(defaultOpen);
  const setOpen = (nextOpen: boolean) => {
    setOpenState(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [isMoving, setIsMoving] = useState(false);
  const { texts, loading: textsLoading, failed: textsFailed } = useMediaTexts(item, open);

  const facts = [
    { label: 'Autor', value: item.metadata.author },
    { label: 'Rok wydania', value: item.releaseDate },
    { label: 'Liczba stron', value: item.metadata.pageCount },
    { label: 'Dodano', value: item.addedAt },
  ].filter((f) => f.value);

  const handleMove = async () => {
    setIsMoving(true);
    const result = await moveSummaryToBooksAction(item.externalId);
    setIsMoving(false);

    if (!result.success || !result.item) {
      toast.error('Nie udało się przenieść do książek');
      return;
    }
    toast.success('Przeniesiono do książek', {
      description: `"${item.title}" ma status W trakcie.`,
    });
    setOpen(false);
    onMoved?.(result.item);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && (
        <DialogTrigger asChild>
          <button type="button" className="block w-full cursor-pointer text-left">
            {children}
          </button>
        </DialogTrigger>
      )}

      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[85vh] flex-col gap-0 overflow-hidden border-zinc-800 bg-zinc-950 p-0 sm:max-w-3xl"
      >
        <div className="custom-scrollbar flex flex-1 flex-col gap-8 overflow-y-auto p-6 sm:flex-row sm:p-8">
          <div className="relative aspect-[2/3] w-36 shrink-0 self-start overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 sm:w-52">
            {item.coverUrl ? (
              <Image src={item.coverUrl} alt="" fill className="object-cover" unoptimized />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                Brak zdjęcia
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-6">
            <div>
              <p className="mb-2 text-sm font-medium text-amber-400">Streszczenie</p>
              <DialogTitle className="pr-6 text-2xl leading-tight font-bold text-zinc-100 md:text-3xl">
                {item.title}
              </DialogTitle>
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {facts.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-zinc-400">{f.label}</dt>
                  <dd className="text-zinc-200">{f.value}</dd>
                </div>
              ))}
            </dl>

            {textsLoading && (
              <div className="animate-pulse space-y-3 py-1" aria-label="Wczytuję opis">
                <div className="h-4 rounded bg-zinc-800" />
                <div className="h-4 w-2/3 rounded bg-zinc-800" />
              </div>
            )}
            {(texts.description || textsFailed) && (
              <p className="text-base leading-relaxed whitespace-pre-line text-zinc-300">
                {texts.description || 'Nie udało się wczytać opisu.'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 p-4 sm:px-8">
          <DeleteMediaButton
            id={item.externalId}
            title={item.title}
            shelf="summaries"
            size="lg"
            onSuccess={() => {
              setOpen(false);
              onDeleted?.();
            }}
            className="mr-auto text-zinc-400 hover:bg-red-950/30 hover:text-red-400"
          />
          <WishlistToggleButton
            item={item}
            primary={addShelf === 'wishlist'}
            onChanged={onChanged}
          />
          <Button
            size="lg"
            variant="outline"
            className="gap-2 border-zinc-700 text-base"
            onClick={handleMove}
            disabled={isMoving}
          >
            {isMoving ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            )}
            Przenieś do książek
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
