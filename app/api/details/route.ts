import { MediaType } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';

import { getMediaDetails } from '@/lib/media-details';

// Osobny adres zamiast server action: dane zapamietane w akcji wywolanej ze strony
// /movies tracilyby waznosc po kazdym revalidatePath('/movies'), czyli po kazdej ocenie.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const id = searchParams.get('id');
  const type = Object.values(MediaType).find((t) => t === searchParams.get('type'));

  // Id trafia do adresow zewnetrznych API, wiec przepuszczamy tylko litery i cyfry.
  if (!id || !/^\w+$/.test(id) || !type) {
    return NextResponse.json({ error: 'Nieprawidłowe id albo typ' }, { status: 400 });
  }

  try {
    return NextResponse.json(await getMediaDetails(id, type));
  } catch (error) {
    console.error(`Błąd pobierania detali dla ${type}:`, error);
    return NextResponse.json({ error: 'Nie udało się pobrać szczegółów' }, { status: 502 });
  }
}
