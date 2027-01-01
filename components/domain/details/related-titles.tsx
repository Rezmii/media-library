'use client';

import { type ReactNode, useState } from 'react';

import Image from 'next/image';

import { Check, Layers } from 'lucide-react';

import { RelatedTitles as RelatedTitlesData } from '@/core/types/media';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';

import { SectionHeading } from './section-heading';

const COLLAPSED_COUNT = 10;

type RelatedItem = RelatedTitlesData['items'][number];

interface RelatedTitlesProps {
  related: RelatedTitlesData;
  currentLabel: string;
  // Opakowuje kafelek innej czesci serii (np. w okno jej szczegolow); biezacej pozycji nie
  renderLink?: (item: RelatedItem, tile: ReactNode) => ReactNode;
}

// Inne czesci serii filmow albo gier, z zaznaczeniem tych, ktore sa w bibliotece.
export function RelatedTitles({ related, currentLabel, renderLink }: RelatedTitlesProps) {
  const [expanded, setExpanded] = useState(false);
  const ownedCount = related.items.filter((item) => item.owned).length;
  const visible = expanded ? related.items : related.items.slice(0, COLLAPSED_COUNT);

  const renderTile = (item: RelatedItem, clickable: boolean) => (
    <div className={cn(clickable && 'group cursor-pointer')}>
      <div
        className={cn(
          'relative aspect-[2/3] overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-zinc-800',
          item.current && 'ring-2 ring-emerald-500',
          clickable && 'transition-all group-hover:scale-[1.02] group-hover:ring-emerald-500/50'
        )}
      >
        {item.coverUrl ? (
          <Image src={item.coverUrl} alt="" fill className="object-cover" unoptimized />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-zinc-500">
            Brak okładki
          </div>
        )}
        {(item.owned || item.current) && (
          <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/80 px-2 py-1 text-xs font-medium text-emerald-400">
            {item.owned && <Check className="h-3 w-3" aria-hidden="true" />}
            {item.current ? currentLabel : 'Masz'}
          </span>
        )}
      </div>
      <p
        className={cn(
          'mt-2 line-clamp-2 text-sm font-medium text-zinc-200',
          clickable && 'transition-colors group-hover:text-emerald-400'
        )}
      >
        {item.title}
      </p>
      {item.releaseDate && <p className="text-xs text-zinc-400">{item.releaseDate}</p>}
    </div>
  );

  return (
    <section>
      <SectionHeading icon={Layers} aside={`masz ${ownedCount} z ${related.items.length}`}>
        {related.name}
      </SectionHeading>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {visible.map((item) => (
          <li key={item.externalId}>
            {item.current || !renderLink
              ? renderTile(item, false)
              : renderLink(item, renderTile(item, true))}
          </li>
        ))}
      </ul>
      {related.items.length > COLLAPSED_COUNT && (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Pokaż mniej' : `Pokaż wszystkie (${related.items.length})`}
        </Button>
      )}
    </section>
  );
}
