'use client';

import { usePathname } from 'next/navigation';

import { navSections } from '@/config/nav';
import { Ghost } from 'lucide-react';

import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

import { HoverPrefetchLink } from './hover-prefetch-link';
import { SearchButton } from './search-button';

// onNavigate: menu na telefonie zamyka się po wybraniu zakładki
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full w-full flex-col gap-4 border-r bg-zinc-950/95 py-4 shadow-2xl backdrop-blur-xl">
      <div className="flex h-16 items-center px-6">
        <HoverPrefetchLink
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-3 text-2xl font-bold tracking-tight text-white"
        >
          <Ghost className="text-primary h-8 w-8" />
          <span>Media Library</span>
        </HoverPrefetchLink>
      </div>

      {/* Na telefonie „Szukaj” jest na górnej belce */}
      <div className="hidden px-3 md:block">
        <SearchButton showShortcut className="h-11 w-full justify-start px-4 text-base" />
      </div>

      <ScrollArea className="flex-1 px-3 py-3">
        <nav aria-label="Zakładki" className="divide-y divide-zinc-800">
          {navSections.map((items) => (
            <ul key={items[0].href} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
              {items.map(({ title, href, icon: Icon }) => {
                const isActive = pathname === href;

                return (
                  <li key={href}>
                    <Button
                      variant={isActive ? 'secondary' : 'ghost'}
                      asChild
                      className={cn(
                        'h-12 w-full justify-start gap-4 px-4 text-lg font-medium transition-all',
                        isActive && 'bg-zinc-800 font-medium text-white shadow-sm'
                      )}
                    >
                      <HoverPrefetchLink
                        href={href}
                        onClick={onNavigate}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon className="!h-6 !w-6 shrink-0 stroke-[1.5]" aria-hidden="true" />
                        {title}
                      </HoverPrefetchLink>
                    </Button>
                  </li>
                );
              })}
            </ul>
          ))}
        </nav>
      </ScrollArea>

      <div className="border-t border-white/5 p-4 text-center text-xs text-zinc-500">
        v1.0.0 Alpha
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="group pointer-events-none fixed top-0 left-0 z-[100] hidden h-screen w-72 flex-col md:flex">
      <div
        className={cn(
          'pointer-events-auto absolute top-0 left-0 z-40 h-full bg-transparent transition-all',
          'w-2',
          'xl:w-16'
        )}
      />

      <div className="pointer-events-auto z-50 h-full w-full -translate-x-full transition-transform duration-300 ease-in-out group-hover:translate-x-0">
        <SidebarContent />
      </div>

      <div className="absolute top-1/2 left-0 -mt-10 h-20 w-1 rounded-r-full bg-zinc-400/50 opacity-50 transition-opacity group-hover:opacity-0" />
    </aside>
  );
}
