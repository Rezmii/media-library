'use client';

import type { MediaType } from '@prisma/client';
import { Plus } from 'lucide-react';

import type { Shelf } from '@/core/shelf';

import { pluralPl } from '@/lib/utils';

import { SearchDialog } from '@/components/domain/search-dialog';
import { Button } from '@/components/ui/button';

interface DashboardHeaderProps {
  title: string;
  count?: number;
  icon?: React.ReactNode;
  actions?: React.ReactNode; // dodatkowe przyciski obok "Dodaj element"
  shelf?: Shelf; // dokad dodaje "+" w wyszukiwarce
  searchType?: MediaType | 'ALL'; // czego szuka; bez tego wedlug adresu strony
}

export function DashboardHeader({
  title,
  count,
  icon,
  actions,
  shelf = 'library',
  searchType,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        {icon && (
          <div className="text-primary rounded-xl bg-zinc-900/80 p-3 ring-1 ring-white/10">
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
          {count !== undefined && (
            <p className="text-muted-foreground mt-1 text-lg">
              {count} {pluralPl(count, 'element', 'elementy', 'elementów')} w kolekcji
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {actions}
        <SearchDialog shelf={shelf} type={searchType}>
          <Button size="lg" className="gap-2 px-6 text-base">
            <Plus className="h-5 w-5" />
            {shelf === 'summaries' ? 'Dodaj streszczenie' : 'Dodaj element'}
          </Button>
        </SearchDialog>
      </div>
    </div>
  );
}
