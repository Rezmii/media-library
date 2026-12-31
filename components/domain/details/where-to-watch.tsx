import Image from 'next/image';

import { ExternalLink, MonitorPlay } from 'lucide-react';

import { WatchProvider, WatchProviders } from '@/core/types/media';

import { SectionHeading } from './section-heading';

function ProviderRow({ label, providers }: { label: string; providers: WatchProvider[] }) {
  if (providers.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm text-zinc-400">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {providers.map((provider) => (
          <li
            key={provider.name}
            className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 py-1.5 pr-3 pl-1.5 text-sm font-medium text-zinc-200"
          >
            <Image
              src={provider.logoUrl}
              alt=""
              width={28}
              height={28}
              className="rounded-md"
              unoptimized
            />
            {provider.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WhereToWatch({ watch }: { watch: WatchProviders }) {
  return (
    <section>
      <SectionHeading icon={MonitorPlay}>Gdzie obejrzeć</SectionHeading>
      <div className="space-y-4">
        <ProviderRow label="W abonamencie" providers={watch.subscription} />
        <ProviderRow label="Wypożyczenie lub kupno" providers={watch.paid} />
        <a
          href={watch.link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-emerald-400 underline-offset-4 hover:underline"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          Linki do serwisów na TMDB
        </a>
      </div>
    </section>
  );
}
