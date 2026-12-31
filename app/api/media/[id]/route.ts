import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';

import { mediaRepository } from '@/lib/db/media-repository';

// Jedna pozycja z biblioteki — okno szczegółów otwierane z wyszukiwarki Ctrl+K.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const item = await mediaRepository.getById(id);
    if (!item) return Response.json({ error: 'Nie ma takiej pozycji' }, { status: 404 });
    return Response.json(mapDatabaseItemToUnified(item));
  } catch (error) {
    console.error('Błąd odczytu pozycji:', error);
    return Response.json({ error: 'Błąd odczytu pozycji' }, { status: 500 });
  }
}
