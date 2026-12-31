import { formatIsoDate } from '@/core/dates';
import { UnifiedMediaItem } from '@/core/types/media';

import { fetchJson } from './http';

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const BASE_URL = 'https://api.spotify.com/v1';

interface SpotifyTrack {
  id: string;
  name: string;
  track_number: number;
  duration_ms: number;
  artists: SpotifyArtist[];
}

interface SpotifyArtistFull {
  id: string;
  name: string;
  genres: string[];
}

interface SpotifyImage {
  url: string;
  height: number;
  width: number;
}

interface SpotifyArtist {
  name: string;
  id: string;
}

interface SpotifyAlbum {
  id: string;
  name: string;
  artists: SpotifyArtist[];
  album_type: 'album' | 'single' | 'compilation' | 'EP';
  release_date: string;
  total_tracks: number;
  images: SpotifyImage[];
  external_urls: { spotify: string };
  popularity?: number;
}

interface SpotifyAlbumFull extends SpotifyAlbum {
  label?: string;
  release_date_precision: 'year' | 'month' | 'day';
  tracks: { items: SpotifyTrack[] };
}

interface SpotifySearchResponse {
  albums: {
    items: SpotifyAlbum[];
  };
}

// Funkcja pomocnicza do pobierania Tokenu (Client Credentials Flow)
async function getAccessToken(): Promise<string> {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error('Brak kluczy API Spotify w .env');
  }

  // Kodujemy klucze do Base64 zgodnie z wymogami Spotify
  const authString = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');

  const data = await fetchJson<{ access_token: string }>('Spotify', TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authString}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  return data.access_token;
}

// Główna funkcja wyszukująca
export const spotifyClient = {
  searchAlbums: async (query: string): Promise<UnifiedMediaItem[]> => {
    const token = await getAccessToken();

    const params = new URLSearchParams({
      q: query,
      type: 'album',
      limit: '10',
      market: 'PL',
    });

    const data = await fetchJson<SpotifySearchResponse>('Spotify', `${BASE_URL}/search?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    return data.albums.items
      .filter((album) => {
        const title = album.name.toLowerCase();
        const isJunk =
          title.includes('karaoke') ||
          title.includes('tribute to') ||
          title.includes('cover version');

        const isFullAlbum = album.album_type === 'album';
        const isEP = album.album_type === 'single' && album.total_tracks > 3;

        return (isFullAlbum || isEP) && !isJunk;
      })
      .slice(0, 25)
      .map((album) => {
        const coverUrl = album.images[0]?.url || null;
        const allArtists = album.artists.map((a) => a.name);

        let preciseType = album.album_type;

        if (album.album_type === 'single' && album.total_tracks > 3) {
          if (album.total_tracks > 3) {
            preciseType = 'EP';
          } else {
            preciseType = 'single';
          }
        } else if (album.album_type === 'album') {
          preciseType = 'album';
        }

        return {
          externalId: album.id,
          type: 'ALBUM',
          title: album.name,
          coverUrl: coverUrl,
          releaseDate: album.release_date.split('-')[0],
          metadata: {
            artist: allArtists.join(', '),
            artists: allArtists,
            totalTracks: album.total_tracks,
            spotifyUrl: album.external_urls.spotify,
            subtype: preciseType,
          },
          tags: ['Muzyka', preciseType],
        };
      });
  },

  getAlbumDetails: async (albumId: string) => {
    const token = await getAccessToken();
    const album = await fetchJson<SpotifyAlbumFull>('Spotify', `${BASE_URL}/albums/${albumId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const albumArtistIds = album.artists.map((a) => a.id);
    const tracks = album.tracks.items.map((track) => ({
      title: track.name,
      duration: track.duration_ms,
      features: track.artists.filter((a) => !albumArtistIds.includes(a.id)).map((a) => a.name),
    }));

    return {
      label: album.label || undefined,
      // Przy starszych albumach Spotify zna czasem tylko rok — wtedy zostaje rok z karty.
      fullReleaseDate:
        album.release_date_precision === 'day' ? formatIsoDate(album.release_date) : undefined,
      tracks,
    };
  },

  // Gatunki sa przypisane do wykonawcy, nie do albumu. Potrzebne tylko jako tagi przy dodawaniu.
  getAlbumGenres: async (albumId: string): Promise<string[]> => {
    const headers = { Authorization: `Bearer ${await getAccessToken()}` };
    const album = await fetchJson<SpotifyAlbum>('Spotify', `${BASE_URL}/albums/${albumId}`, {
      headers,
    });
    const artistId = album.artists[0]?.id;
    if (!artistId) return [];

    const artist = await fetchJson<SpotifyArtistFull>(
      'Spotify',
      `${BASE_URL}/artists/${artistId}`,
      {
        headers,
      }
    );
    return (artist.genres || []).slice(0, 5);
  },
};
