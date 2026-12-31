import Image from 'next/image';

import { ExternalLink, MonitorPlay } from 'lucide-react';

import { WatchProvider, WatchProviders } from '@/core/types/media';

import { SectionHeading } from './section-heading';

function ProviderRow({ label, providers }: { label: string; providers: WatchProvider[] }) {
  if (providers.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm text-zinc-400">{label}</p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2">
        {providers.map((provider) => (
          <li
            key={provider.name}
            className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-2 text-sm font-medium text-zinc-200"
          >
            <Image
              src={provider.logoUrl}
              alt=""
              width={32}
              height={32}
              className="shrink-0 rounded-md"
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
      <SectionHeading
        icon={MonitorPlay}
        aside={
          <a
            href={watch.link}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 inline-flex items-center gap-1.5 text-emerald-400 underline-offset-4 hover:underline"
          >
            Linki do serwisów na TMDB
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        }
      >
        Gdzie obejrzeć
      </SectionHeading>
      <div className="space-y-4">
        <ProviderRow label="W abonamencie" providers={watch.subscription} />
        <ProviderRow label="Wypożyczenie lub kupno" providers={watch.paid} />
      </div>
    </section>
  );
}
