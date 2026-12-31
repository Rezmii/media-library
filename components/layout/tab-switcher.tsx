'use client';

import { useEffect, useRef, useState } from 'react';

import { usePathname, useRouter } from 'next/navigation';

import { navSections } from '@/config/nav';

import { isCtrlShortcut } from '@/lib/shortcut';
import { cn } from '@/lib/utils';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { HoverPrefetchLink } from './hover-prefetch-link';

const TABS = navSections.flat();
const COLUMNS = 3;

const ARROW_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -COLUMNS,
  ArrowDown: COLUMNS,
};

// Przełącznik zakładek pod Ctrl+L: cyfra przechodzi od razu, strzałki i Enter wybierają.
export function TabSwitcher() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isCtrlShortcut(event, 'k')) setOpen(false); // jego miejsce zajmuje wyszukiwarka
      if (!isCtrlShortcut(event, 'l')) return;
      event.preventDefault(); // w przeglądarce Ctrl+L przenosi do paska adresu
      if (event.repeat) return;
      // Inne okno zostaje: przejście pod nim zamknęłoby je razem z tym, co w nim wpisane.
      const otherDialog = document.querySelector(
        '[role="dialog"][data-state="open"]:not([data-tab-switcher]), [role="alertdialog"][data-state="open"]'
      );
      if (!otherDialog) setOpen((prev) => !prev);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const tab = TABS[Number(event.key) - 1];
    if (tab) {
      event.preventDefault();
      setOpen(false);
      router.push(tab.href);
      return;
    }

    const step = ARROW_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const links = [...(grid.current?.querySelectorAll('a') ?? [])];
    links[links.indexOf(document.activeElement as HTMLAnchorElement) + step]?.focus();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-tab-switcher=""
        aria-describedby={undefined}
        showCloseButton={false}
        onKeyDown={handleKeyDown}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const current = grid.current?.querySelector<HTMLElement>('[aria-current="page"]');
          (current ?? grid.current?.querySelector('a'))?.focus();
        }}
        className="block border-zinc-700 bg-zinc-950 p-4 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Przejdź do zakładki</DialogTitle>
        <div ref={grid} className="grid grid-cols-3 gap-3">
          {TABS.map(({ title, href, icon: Icon }, index) => {
            const isCurrent = pathname === href;
            return (
              <HoverPrefetchLink
                key={href}
                href={href}
                aria-current={isCurrent ? 'page' : undefined}
                aria-keyshortcuts={String(index + 1)}
                onClick={() => setOpen(false)}
                className={cn(
                  'relative flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-2 text-center text-sm font-medium text-zinc-300 transition-colors outline-none sm:text-base',
                  'hover:border-zinc-600 hover:bg-zinc-900 hover:text-white focus-visible:border-emerald-500 focus-visible:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/50',
                  isCurrent && 'bg-zinc-800 text-white'
                )}
              >
                <kbd
                  aria-hidden="true"
                  className="absolute top-2 left-2 rounded border border-zinc-700 px-1.5 py-0.5 font-sans text-xs text-zinc-400"
                >
                  {index + 1}
                </kbd>
                <Icon className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
                {title}
              </HoverPrefetchLink>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
