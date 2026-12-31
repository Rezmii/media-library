import { MediaItem, Tag } from '@prisma/client';

import { sortTimestamp } from '@/core/activity';
import { formatDatePl } from '@/core/dates';
import { metadataForList } from '@/core/metadata-fields';
import { UnifiedMediaItem } from '@/core/types/media';

type DbMediaItem = MediaItem & { tags?: Tag[] };

export function mapDatabaseItemToUnified(dbItem: DbMediaItem): UnifiedMediaItem {
  const metadata = (dbItem.metadata as Record<string, any>) || {};

  return {
    externalId: dbItem.id,
    title: dbItem.title,
    type: dbItem.type,
    coverUrl: dbItem.coverUrl,
    status: dbItem.status,
    // 0 traktujemy jako brak oceny (starsze rekordy zapisane z domyslnym 0)
    rating: dbItem.rating && dbItem.rating > 0 ? dbItem.rating : null,
    note: dbItem.note,

    metadata: metadataForList(metadata),
    // Brak daty premiery = brak (nie podstawiamy roku dodania, bo UI pokazuje to
    // jako "Data premiery" i sortuje po tym "Rok premiery").
    releaseDate: metadata.releaseDate || undefined,
    addedAt: formatDatePl(dbItem.createdAt),
    completedAt: dbItem.completedAt ? formatDatePl(dbItem.completedAt) : null,
    // Sortowalna "data aktywnosci" — ta sama logika co sort w repozytorium.
    activityTs: sortTimestamp(dbItem),
    isAdded: true,
    isFavorite: dbItem.isFavorite,
    tags: dbItem.tags?.map((tag) => tag.name) || [],
    tagCategories: dbItem.tags?.map((tag) => tag.category) || [],
  };
}
