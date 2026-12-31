'use client';

import { useEffect, useState } from 'react';

import type { MediaTexts, UnifiedMediaItem } from '@/core/types/media';

const EMPTY: MediaTexts = { description: null, backdropUrl: null };

// Opis i tło do okna szczegółów. Wynik wyszukiwania ma je w metadata, pozycja z biblioteki
// (ma status) dociąga je z bazy po otwarciu okna.
export function useMediaTexts(item: UnifiedMediaItem, open: boolean) {
  const inDatabase = !!item.status;
  const id = item.externalId;
  const [stored, setStored] = useState<{ id: string; texts: MediaTexts | null } | null>(null);
  const loaded = stored?.id === id;

  useEffect(() => {
    if (!open || !inDatabase || loaded) return;
    const controller = new AbortController();

    fetch(`/api/media/${id}/texts`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MediaTexts>;
      })
      .then((texts) => setStored({ id, texts }))
      .catch(() => {
        if (!controller.signal.aborted) setStored({ id, texts: null });
      });

    return () => controller.abort();
  }, [open, inDatabase, id, loaded]);

  if (!inDatabase) {
    const { overview, description, backdropUrl } = item.metadata ?? {};
    return {
      texts: { description: overview || description || null, backdropUrl: backdropUrl || null },
      loading: false,
      failed: false,
    };
  }

  return {
    texts: (loaded && stored.texts) || EMPTY,
    loading: !loaded,
    failed: loaded && !stored.texts,
  };
}
