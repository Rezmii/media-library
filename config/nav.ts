import {
  BarChart3,
  BookOpen,
  Bookmark,
  Disc,
  Film,
  Gamepad2,
  Heart,
  LayoutGrid,
  Tv,
} from 'lucide-react';

export const navItems = [
  {
    title: 'Biblioteka',
    items: [
      {
        title: 'Wszystko',
        href: '/',
        icon: LayoutGrid,
      },
      {
        title: 'Gry',
        href: '/games',
        icon: Gamepad2,
      },
      {
        title: 'Filmy',
        href: '/movies',
        icon: Film,
      },
      {
        title: 'Seriale',
        href: '/series',
        icon: Tv,
      },
      {
        title: 'Książki',
        href: '/books',
        icon: BookOpen,
      },
      {
        title: 'Muzyka',
        href: '/music',
        icon: Disc,
      },
      {
        title: 'Do sprawdzenia',
        href: '/wishlist',
        icon: Bookmark,
      },
      {
        title: 'Ulubione',
        href: '/favorites',
        icon: Heart,
      },
      {
        title: 'Statystyki',
        href: '/stats',
        icon: BarChart3,
      },
    ],
  },
];
