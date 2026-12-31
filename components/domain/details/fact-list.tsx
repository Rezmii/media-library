export interface Fact {
  label: string;
  value: React.ReactNode;
}

// Dane w parach etykieta–wartosc: ten sam uklad i miejsce dla kazdego typu medium.
export function FactList({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) return null;

  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm md:grid-cols-3 lg:grid-cols-4">
      {facts.map(({ label, value }) => (
        <div key={label} className="space-y-1">
          <dt className="text-zinc-400">{label}</dt>
          <dd className="font-medium text-zinc-200">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
