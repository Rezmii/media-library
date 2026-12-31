import { navItems } from '@/config/nav';
import { ArrowRight, LayoutGrid } from 'lucide-react';

import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';

import { mediaRepository } from '@/lib/db/media-repository';
import { pluralPl } from '@/lib/utils';

import { DashboardHeader } from '@/components/domain/dashboard-header';
import { InProgressShelf } from '@/components/domain/in-progress-shelf';
import { RecentMediaSlider } from '@/components/domain/recent-media-slider';
import { HoverPrefetchLink } from '@/components/layout/hover-prefetch-link';
import { Separator } from '@/components/ui/separator';

export default async function Dashboard() {
  const dbItems = await mediaRepository.getAll();
  const items = dbItems.map(mapDatabaseItemToUnified);

  // Slider pokazuje 5 na raz, ale trzymamy do 20 ostatnich do podgladu wstecz.
  const latestItems = items.slice(0, 20);

  // Kolejnosc jak w bibliotece (po aktywnosci), wiec swiezo ruszone sa pierwsze.
  const inProgressItems = items.filter((i) => i.status === 'IN_PROGRESS');

  const categories = navItems
    .flatMap((group) => group.items)
    .filter((item) => !['/', '/stats', '/wishlist'].includes(item.href));

  return (
    <div className="space-y-12">
      <DashboardHeader
        title="Biblioteka"
        count={items.length}
        icon={<LayoutGrid className="h-8 w-8" />}
      />

      {items.length > 0 && <RecentMediaSlider items={latestItems} />}

      {/* DIVIDER */}
      <Separator className="bg-zinc-800" />

      {/* SEKCJA 2: KAFELKI KATEGORII */}
      <section className="space-y-6">
        <h3 className="text-xl font-bold text-zinc-200">Przeglądaj kategorie</h3>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {categories.map((category) => {
            const Icon = category.icon;

            let count = 0;
            if (category.href.includes('games'))
              count = items.filter((i) => i.type === 'GAME').length;
            else if (category.href.includes('movies'))
              count = items.filter((i) => i.type === 'MOVIE').length;
            else if (category.href.includes('books'))
              count = items.filter((i) => i.type === 'BOOK').length;
            else if (category.href.includes('music'))
              count = items.filter((i) => i.type === 'ALBUM').length;
            else if (category.href.includes('series'))
              count = items.filter((i) => i.type === 'SERIES').length;
            else if (category.href.includes('favorites'))
              count = items.filter((i) => i.isFavorite).length;

            return (
              <HoverPrefetchLink
                key={category.href}
                href={category.href}
                className="group relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 transition-all hover:scale-[1.02] hover:border-zinc-700 hover:bg-zinc-900 hover:shadow-xl"
              >
                <div className="mb-4 flex items-start justify-between">
                  <div className="rounded-lg bg-zinc-950 p-3 ring-1 ring-white/5 transition-colors group-hover:bg-black group-hover:text-emerald-400">
                    <Icon className="h-6 w-6" />
                  </div>
                  <ArrowRight className="h-5 w-5 -translate-x-2 text-zinc-600 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
                </div>

                <div>
                  <h4 className="mb-1 text-lg font-bold text-zinc-100 group-hover:text-white">
                    {category.title}
                  </h4>
                  <p className="text-sm font-medium text-zinc-500">
                    {count} {pluralPl(count, 'element', 'elementy', 'elementów')}
                  </p>
                </div>

                <div className="bg-primary/5 group-hover:bg-primary/10 absolute -right-12 -bottom-12 h-32 w-32 rounded-full blur-3xl transition-colors" />
              </HoverPrefetchLink>
            );
          })}
        </div>
      </section>

      {inProgressItems.length > 0 && <InProgressShelf items={inProgressItems} />}
    </div>
  );
}
