'use client';

import { Search } from 'lucide-react';

import { cn } from '@/lib/utils';

import { useOpenLibrarySearch } from '@/components/domain/library-search/library-search-provider';
import { Button } from '@/components/ui/button';

interface SearchButtonProps {
  showShortcut?: boolean;
  className?: string;
}

export function SearchButton({ showShortcut = false, className }: SearchButtonProps) {
  const openSearch = useOpenLibrarySearch();

  return (
    <Button
      type="button"
      variant="outline"
      onClick={openSearch}
      className={cn('gap-2 border-zinc-800 text-zinc-300', className)}
    >
      <Search className="h-4 w-4" aria-hidden="true" />
      Szukaj
      {showShortcut && (
        <kbd className="ml-auto rounded border border-zinc-700 px-1.5 py-0.5 font-sans text-xs text-zinc-400">
          Ctrl K
        </kbd>
      )}
    </Button>
  );
}
