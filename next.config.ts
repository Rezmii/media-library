import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Bez tego `next dev` sam tworzy w repo plik AGENTS.md ze wskazowkami dla AI.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    // Szerokosci z TMDB, zeby okladka na karcie trafiala dokladnie w w342 (patrz lib/cover-url.ts)
    imageSizes: [92, 185, 342, 500],
    remotePatterns: [
      { protocol: 'https', hostname: 'i.scdn.co' }, // Spotify
      { protocol: 'https', hostname: 'media.rawg.io' }, // RAWG (Gry)
      { protocol: 'https', hostname: 'image.tmdb.org' }, // TMDB (Filmy)
      { protocol: 'https', hostname: 'books.google.com' }, // Google Books
      { protocol: 'https', hostname: 'books.google.pl' }, // Google Books (lokalne)
      { protocol: 'https', hostname: 'covers.openlibrary.org' },
    ],
  },
};

export default nextConfig;
