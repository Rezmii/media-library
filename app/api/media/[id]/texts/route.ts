import { mediaRepository } from '@/lib/db/media-repository';

// Opis i tło jednej pozycji. Adres zamiast server action, bo akcje idą po kolei i opis
// czekałby na szczegóły z zewnętrznego API (albo one na niego).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    return Response.json(await mediaRepository.getTexts(id));
  } catch (error) {
    console.error('Błąd odczytu opisu:', error);
    return Response.json({ error: 'Błąd odczytu opisu' }, { status: 500 });
  }
}
