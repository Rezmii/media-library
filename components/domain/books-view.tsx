'use client';

import { useState } from 'react';

import { ArrowLeft, BookOpen, ScrollText } from 'lucide-react';

import { UnifiedMediaItem } from '@/core/types/media';

import { LibraryView } from '@/components/domain/library-view';
import { SummariesView, type SummaryCounts } from '@/components/domain/summaries-view';
import { Button } from '@/components/ui/button';

interface BooksViewProps {
  books: UnifiedMediaItem[];
  summaries: UnifiedMediaItem[];
  summaryCounts: SummaryCounts;
}

// Zakladka Ksiazki: domyslnie biblioteka, streszczenia dopiero po wlaczeniu.
export function BooksView({ books, summaries, summaryCounts }: BooksViewProps) {
  const [showSummaries, setShowSummaries] = useState(false);

  if (showSummaries) {
    return (
      <SummariesView
        items={summaries}
        counts={summaryCounts}
        headerActions={
          <Button
            size="lg"
            variant="outline"
            className="gap-2 border-zinc-700 text-base text-zinc-300"
            onClick={() => setShowSummaries(false)}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Wróć do książek
          </Button>
        }
      />
    );
  }

  return (
    <LibraryView
      title="Książki"
      items={books}
      icon={<BookOpen className="h-8 w-8" />}
      headerActions={
        <Button
          size="lg"
          variant="outline"
          className="gap-2 border-zinc-700 text-base text-zinc-300"
          onClick={() => setShowSummaries(true)}
        >
          <ScrollText className="h-5 w-5" aria-hidden="true" />
          Streszczenia
          <span className="text-zinc-500 tabular-nums">{summaries.length}</span>
        </Button>
      }
    />
  );
}
