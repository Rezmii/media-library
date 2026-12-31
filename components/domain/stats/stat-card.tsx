interface StatCardProps {
  value: string | number;
  label: string;
  sub?: string;
  icon?: React.ReactNode;
}

export function StatCard({ value, label, sub, icon }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-3xl font-black tracking-tight text-zinc-100 tabular-nums">
          {value}
        </span>
        {icon && <span className="text-zinc-600">{icon}</span>}
      </div>
      <div className="text-sm font-medium text-zinc-400">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}
