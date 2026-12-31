import { LucideIcon } from 'lucide-react';

interface SectionHeadingProps {
  icon: LucideIcon;
  children: React.ReactNode;
  aside?: React.ReactNode;
}

export function SectionHeading({ icon: Icon, children, aside }: SectionHeadingProps) {
  return (
    <h3 className="mb-4 flex flex-wrap items-center gap-2 text-lg font-bold text-zinc-200">
      <Icon className="h-5 w-5 text-emerald-500" aria-hidden="true" /> {children}
      {aside && <span className="text-sm font-normal text-zinc-400">{aside}</span>}
    </h3>
  );
}
