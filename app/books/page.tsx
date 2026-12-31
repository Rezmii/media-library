import { yearMonthInAppZone } from '@/core/dates';
import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';

import { mediaRepository } from '@/lib/db/media-repository';

import { BooksView } from '@/components/domain/books-view';

export default async function BooksPage() {
  const [books, summaries] = await Promise.all([
    mediaRepository.getAll('BOOK'),
    mediaRepository.getSummaries(),
  ]);

  const now = yearMonthInAppZone(new Date());
  const added = summaries.map((s) => yearMonthInAppZone(s.createdAt));
  const thisYear = added.filter((d) => d.year === now.year);

  return (
    <BooksView
      books={books.map(mapDatabaseItemToUnified)}
      summaries={summaries.map(mapDatabaseItemToUnified)}
      summaryCounts={{
        total: summaries.length,
        thisYear: thisYear.length,
        thisMonth: thisYear.filter((d) => d.month === now.month).length,
        year: now.year,
      }}
    />
  );
}
