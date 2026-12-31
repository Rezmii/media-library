import {
  BarChart3,
  BookOpen,
  Bookmark,
  Disc,
  Film,
  Gamepad2,
  Heart,
  LayoutGrid,
  type LucideIcon,
  Tv,
} from 'lucide-react';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export const favoritesNavItem: NavItem = { title: 'Ulubione', href: '/favorites', icon: Heart };

export const mediaNavItems: NavItem[] = [
  { title: 'Gry', href: '/games', icon: Gamepad2 },
  { title: 'Filmy', href: '/movies', icon: Film },
  { title: 'Seriale', href: '/series', icon: Tv },
  { title: 'Książki', href: '/books', icon: BookOpen },
  { title: 'Muzyka', href: '/music', icon: Disc },
];

// Sekcje menu bocznego. Media są na końcu, bo prowadzą do nich też kafelki w „Wszystko”.
export const navSections: NavItem[][] = [
  [{ title: 'Wszystko', href: '/', icon: LayoutGrid }],
  [
    { title: 'Do sprawdzenia', href: '/wishlist', icon: Bookmark },
    { title: 'Statystyki', href: '/stats', icon: BarChart3 },
    favoritesNavItem,
  ],
  mediaNavItems,
];
