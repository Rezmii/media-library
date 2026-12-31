import type { Metadata } from 'next';
import { Inter } from 'next/font/google';

import { cn } from '@/lib/utils';

import { LibrarySearchProvider } from '@/components/domain/library-search/library-search-provider';
import { QuickReviewProvider } from '@/components/domain/quick-review/quick-review-provider';
import { MobileNav } from '@/components/layout/mobile-nav';
import { SearchButton } from '@/components/layout/search-button';
import { Sidebar } from '@/components/layout/sidebar';
import { TabSwitcher } from '@/components/layout/tab-switcher';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';

import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'MediaLibrary',
  description: 'Personal media aggregator',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className="dark" suppressHydrationWarning>
      <body
        className={cn(
          'bg-background text-foreground min-h-screen font-sans antialiased',
          inter.variable
        )}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <QuickReviewProvider>
            <LibrarySearchProvider>
              <div className="relative min-h-screen">
                <Sidebar />

                <div className="flex min-h-screen flex-col">
                  <header className="bg-background/95 sticky top-0 z-50 flex h-14 items-center border-b px-4 backdrop-blur md:hidden">
                    <MobileNav />
                    <span className="ml-4 font-bold">Media Library</span>
                    <SearchButton className="ml-auto" />
                  </header>

                  <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-8 lg:p-12">
                    {children}
                  </main>
                </div>
              </div>
              <TabSwitcher />
            </LibrarySearchProvider>
          </QuickReviewProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
