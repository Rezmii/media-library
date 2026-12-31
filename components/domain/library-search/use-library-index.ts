'use client';

import { useCallback, useEffect, useState } from 'react';

import { type LibraryEntry, type LibraryIndex, buildLibraryIndex } from '@/core/library-search';

// Spis biblioteki: pobierany przy każdym otwarciu, a do czasu odpowiedzi służy poprzedni.
export function useLibraryIndex(open: boolean) {
  const [index, setIndex] = useState<LibraryIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();

    fetch('/api/library', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<LibraryEntry[]>;
      })
      .then((library) => {
        setIndex(buildLibraryIndex(library));
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [open, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((prev) => prev + 1);
  }, []);

  return { index, failed: failed && !index, retry };
}
