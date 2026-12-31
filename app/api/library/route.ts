import { mediaRepository } from '@/lib/db/media-repository';

// Spis biblioteki do wyszukiwarki Ctrl+K, zawsze świeży z bazy.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return Response.json(await mediaRepository.getSearchEntries());
  } catch (error) {
    console.error('Błąd odczytu biblioteki:', error);
    return Response.json({ error: 'Błąd odczytu biblioteki' }, { status: 500 });
  }
}
