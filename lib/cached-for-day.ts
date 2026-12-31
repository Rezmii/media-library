import { unstable_cache } from 'next/cache';

// Wynik musi przejsc przez JSON (bez Map i Date). Rzucony blad nie jest zapamietywany.
// Dzien w kluczu, bo Next po uplywie `revalidate` oddaje jeszcze raz stara wartosc —
// tytul otwarty po miesiacu pokazalby dawny "nastepny odcinek". Wdrozenie w kluczu,
// bo pamiec na Vercelu je przezywa, a nowy kod moze oczekiwac innych pol.
export function cachedForDay<Args extends unknown[], Result>(
  name: string,
  load: (...args: Args) => Promise<Result>
) {
  return (...args: Args): Promise<Result> => {
    const day = new Date().toISOString().slice(0, 10);
    return unstable_cache(load, [name, day, process.env.VERCEL_DEPLOYMENT_ID ?? ''], {
      revalidate: 86400,
    })(...args);
  };
}
