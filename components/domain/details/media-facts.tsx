import { MediaType } from '@prisma/client';

import { type BookData } from '@/core/book-data';
import { isSeriesFinished } from '@/core/series';
import { UnifiedMediaDetails } from '@/core/types/media';

import { Fact, FactList } from './fact-list';

function LinkList({ links }: { links: { name: string; url: string }[] }) {
  return links.map(({ name, url }, index) => (
    <span key={url}>
      {index > 0 && ', '}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-emerald-400"
      >
        {name}
      </a>
    </span>
  ));
}

function buildBookFacts({ publisher, translators = [] }: BookData): Fact[] {
  const facts: Fact[] = [];

  if (publisher) facts.push({ label: 'Wydawca', value: publisher });
  if (translators.length > 0) {
    facts.push({
      label: translators.length > 1 ? 'Tłumacze' : 'Tłumacz',
      value: translators.join(', '),
    });
  }

  return facts;
}

function buildFacts(type: MediaType, details: UnifiedMediaDetails): Fact[] {
  const { directors, runtime, status, nextEpisode, creators, studio, publisher, stores, cycle } =
    details;
  const facts: Fact[] = [];

  if (directors?.length) {
    const links = directors.map(({ id, name }) => ({
      name,
      url: `https://www.themoviedb.org/person/${id}`,
    }));
    facts.push({ label: 'Reżyseria', value: <LinkList links={links} /> });
  }
  if (type === 'MOVIE' && runtime) {
    facts.push({
      label: 'Czas trwania',
      value: `${Math.floor(runtime / 60)} h ${runtime % 60} min`,
    });
  }
  if (type === 'SERIES' && status) {
    facts.push({
      label: 'Stan serialu',
      value: isSeriesFinished(status) ? 'Zakończony' : 'Nadal powstaje',
    });
  }
  if (nextEpisode) {
    const { date, season, episode } = nextEpisode;
    facts.push({
      label: 'Następny odcinek',
      value: `${date} (sezon ${season}, odcinek ${episode})`,
    });
  }
  if (creators?.length) {
    facts.push({ label: creators.length > 1 ? 'Twórcy' : 'Twórca', value: creators.join(', ') });
  }
  if (studio) facts.push({ label: 'Studio', value: studio });
  if (type === 'GAME' && publisher) facts.push({ label: 'Wydawca', value: publisher });
  if (stores?.length) facts.push({ label: 'Sklepy', value: <LinkList links={stores} /> });
  if (cycle) {
    facts.push({
      label: 'Cykl',
      value: cycle.volume ? `${cycle.name}, tom ${cycle.volume}` : cycle.name,
    });
  }

  return facts;
}

interface MediaFactsProps {
  type: MediaType;
  details: UnifiedMediaDetails | null;
  bookData: BookData | null; // tylko dla ksiazek
}

export function MediaFacts({ type, details, bookData }: MediaFactsProps) {
  const facts = [
    ...(bookData ? buildBookFacts(bookData) : []),
    ...(details ? buildFacts(type, details) : []),
  ];

  return <FactList facts={facts} />;
}
