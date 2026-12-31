// Porzadki w tagach. Instrukcja: docs/porzadki-w-tagach.md
//   node scripts/tags.mjs raport <folder>                      sam odczyt: kopia tagow + lista problemow
//   node scripts/tags.mjs zapis  <folder> [--na-serio]         zapisuje <folder>/plan.json
//   node scripts/tags.mjs cofnij <folder> [--na-serio]         przywraca stan z <folder>/kopia.json
// Bez --na-serio zapis i cofnij wykonuja sie w transakcji, ktora jest wycofywana.
// pg jest w projekcie razem z @prisma/adapter-pg
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

import { genreTags, platformTags } from '../core/tags.ts';

const [mode, dir, flag] = process.argv.slice(2);
if (!['raport', 'zapis', 'cofnij'].includes(mode) || !dir) {
  console.error('Uzycie: node scripts/tags.mjs raport|zapis|cofnij <folder> [--na-serio]');
  process.exit(1);
}
const file = (name) => path.join(dir, name);
const readJson = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));

const client = new pg.Client({ connectionString: process.env.DIRECT_URL });

// --- Raport ---

async function report() {
  if (fs.existsSync(file('kopia.json'))) {
    throw new Error(`${file('kopia.json')} juz istnieje, podaj nowy folder`);
  }
  await client.query('begin transaction read only');
  const tags = (await client.query('select id, name, category::text from "Tag"')).rows;
  const links = (await client.query('select "A", "B" from "_MediaItemToTag"')).rows;
  const items = (
    await client.query('select id, type::text, title, metadata from "MediaItem" order by title')
  ).rows;
  await client.query('rollback');

  const byId = new Map(tags.map((tag) => [tag.id, { ...tag, count: 0 }]));
  const itemTags = new Map(items.map((item) => [item.id, []]));
  links.forEach(({ A, B }) => {
    byId.get(B).count += 1;
    itemTags.get(A).push(byId.get(B));
  });
  const all = [...byId.values()];
  const names = (item, category) =>
    itemTags
      .get(item.id)
      .filter((tag) => !category || tag.category === category)
      .map((tag) => tag.name);

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file('kopia.json'), JSON.stringify({ tags, links }));
  // Punkt wyjscia do planu: w "new" wpisz docelowe tagi, pozycje bez zmian mozna usunac
  const plan = {
    items: items.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      old: names(item),
      new: names(item),
    })),
    cats: {},
  };
  fs.writeFileSync(file('plan-szablon.json'), JSON.stringify(plan, null, 1));

  const out = [`# Tagi: raport\n\nPozycje: ${items.length}, tagi: ${tags.length}`];
  const section = (title, lines) =>
    out.push(`\n## ${title} (${lines.length})\n${lines.map((line) => `- ${line}`).join('\n')}`);

  section(
    'Tagi bez pozycji',
    all.filter((tag) => tag.count === 0).map((tag) => tag.name)
  );
  section(
    'Kategoria OTHER: przypisac kategorie albo zostawic',
    all.filter((tag) => tag.category === 'OTHER').map((tag) => `${tag.name} (${tag.count})`)
  );
  const groups = Map.groupBy(all, (tag) => tag.name.trim().toLowerCase());
  section(
    'Ten sam tag, inna wielkosc liter',
    [...groups.values()].filter((g) => g.length > 1).map((g) => g.map((t) => t.name).join(' = '))
  );
  section(
    'Nazwy, ktore slownik w core/tags.ts zapisuje inaczej',
    all.flatMap((tag) => {
      const target = tag.category === 'PLATFORM' ? platformTags([tag.name]) : genreTags([tag.name]);
      const expected = target.map((t) => t.name).join(' + ') || '(usunac)';
      return tag.category !== 'CREATOR' && expected !== tag.name
        ? [`${tag.name} (${tag.count}) -> ${expected}`]
        : [];
    })
  );
  section(
    'Gatunki uzyte raz: literowki, angielskie nazwy, zbyt szczegolowe',
    all.filter((tag) => tag.category === 'GENRE' && tag.count === 1).map((tag) => tag.name)
  );
  section(
    'Sklejeni tworcy (przecinek w nazwie)',
    all.filter((tag) => tag.category === 'CREATOR' && tag.name.includes(',')).map((t) => t.name)
  );
  section(
    'Pozycje bez gatunku',
    items
      .filter((item) => names(item, 'GENRE').length === 0)
      .map((item) => `${item.type} ${item.title}`)
  );
  const foreign = await findForeignPeople(
    items.filter((item) => item.type === 'MOVIE' || item.type === 'SERIES'),
    (item) => names(item, 'CREATOR')
  );
  section('Osoby spoza obsady i ekipy wedlug TMDB', foreign.found);
  section('Nie udalo sie sprawdzic w TMDB', foreign.failed);

  fs.writeFileSync(file('raport.md'), `${out.join('\n')}\n`);
  console.log(
    out
      .join('\n')
      .match(/^(#+ .*|Pozycje.*)$/gm)
      .join('\n')
  );
  console.log(`\nZapisane w ${dir}: raport.md, kopia.json, plan-szablon.json`);
}

// Prawdziwi tworcy, ktorych TMDB zapisuje dzis pod innym nazwiskiem. Zawsze z tytulem:
// to samo nazwisko przy innym filmie moze byc bledem.
const KNOWN_ALIASES = {
  'Avatar. Legenda Aanga': ['Jessie Flower'],
  Zjawa: ['Alejandro González Iñárritu'],
  'Billy Madison': ['Bridgette Wilson-Sampras'],
  Michael: ['Juliano Krue Valdi'],
};

async function findForeignPeople(items, peopleOf) {
  const found = [];
  const failed = [];
  const queue = [...items];
  const normalize = (name) =>
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');

  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const movie = item.type === 'MOVIE';
      const url =
        `https://api.themoviedb.org/3/${movie ? 'movie' : 'tv'}/${item.metadata?.externalId}` +
        `?api_key=${process.env.TMDB_API_KEY}&language=pl-PL` +
        `&append_to_response=credits${movie ? '' : ',aggregate_credits'}`;
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error(String(response.status));
        const data = await response.json();
        const credits = [data.credits, data.aggregate_credits].flatMap((c) => [
          ...(c?.cast ?? []),
          ...(c?.crew ?? []),
        ]);
        const known = new Set(
          credits.flatMap((p) => [p.name, p.original_name ?? p.name]).map(normalize)
        );
        const extra = peopleOf(item).filter(
          (name) => !known.has(normalize(name)) && !KNOWN_ALIASES[item.title]?.includes(name)
        );
        if (extra.length > 0) found.push(`${item.type} ${item.title}: ${extra.join(', ')}`);
      } catch (error) {
        failed.push(`${item.type} ${item.title}: ${error.name} ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  return { found: found.sort(), failed: failed.sort() };
}

// --- Zapis i cofniecie ---

async function currentTags() {
  const { rows } = await client.query(
    'select l."A" as id, t.name from "_MediaItemToTag" l join "Tag" t on t.id = l."B"'
  );
  const state = new Map();
  rows.forEach(({ id, name }) => {
    if (!state.has(id)) state.set(id, new Set());
    state.get(id).add(name);
  });
  return state;
}

const matches = (set = new Set(), list) =>
  set.size === new Set(list).size && list.every((name) => set.has(name));

async function change() {
  const plan = readJson('plan.json');
  const copy = readJson('kopia.json');
  const [from, to] = mode === 'zapis' ? ['old', 'new'] : ['new', 'old'];

  await client.query('begin');
  await client.query("set local lock_timeout = '5s'");
  await client.query("set local statement_timeout = '60s'");

  const before = await currentTags();
  const changedMeanwhile = plan.items.filter((item) => !matches(before.get(item.id), item[from]));
  if (changedMeanwhile.length > 0) {
    const titles = changedMeanwhile.map((item) => item.title).join(', ');
    if (mode === 'zapis') throw new Error(`tagi zmienione po raporcie, zrob nowy: ${titles}`);
    console.log(`Zmienione od czasu zapisu, cofam tylko zmiany z planu: ${titles}`);
  }

  const add = [];
  const remove = [];
  plan.items.forEach((item) => {
    const now = before.get(item.id) ?? new Set();
    item[to].filter((name) => !now.has(name)).forEach((name) => add.push([item.id, name]));
    item[from]
      .filter((name) => !item[to].includes(name) && now.has(name))
      .forEach((name) => remove.push([item.id, name]));
  });

  const saved = new Map(copy.tags.map((tag) => [tag.name, tag]));
  const wanted = new Set(add.map(([, name]) => name));
  if (mode === 'cofnij') saved.forEach((_, name) => wanted.add(name));
  const newNames = [...wanted];
  const categories = new Map(copy.tags.map((tag) => [tag.name, tag.category ?? 'OTHER']));
  if (mode === 'zapis') Object.entries(plan.cats).forEach(([n, c]) => categories.set(n, c));

  await client.query(
    `insert into "Tag" (id, name) select * from unnest($1::text[], $2::text[])
     on conflict (name) do nothing`,
    [newNames.map((name) => saved.get(name)?.id ?? randomUUID()), newNames]
  );
  await client.query(
    `update "Tag" t set category = x.category::"TagCategory"
     from unnest($1::text[], $2::text[]) x(name, category)
     where t.name = x.name and t.category::text <> x.category`,
    [[...categories.keys()], [...categories.values()]]
  );
  await client.query(
    `insert into "_MediaItemToTag" ("A", "B")
     select x.id, t.id from unnest($1::text[], $2::text[]) x(id, name)
     join "Tag" t on t.name = x.name join "MediaItem" m on m.id = x.id
     on conflict do nothing`,
    [add.map(([id]) => id), add.map(([, name]) => name)]
  );
  await client.query(
    `delete from "_MediaItemToTag" l using unnest($1::text[], $2::text[]) x(id, name), "Tag" t
     where t.name = x.name and l."A" = x.id and l."B" = t.id`,
    [remove.map(([id]) => id), remove.map(([, name]) => name)]
  );
  const keep = mode === 'cofnij' ? [...saved.keys()] : [];
  const { rowCount: deleted } = await client.query(
    `delete from "Tag" t where not (t.name = any($1::text[]))
     and not exists (select 1 from "_MediaItemToTag" l where l."B" = t.id)`,
    [keep]
  );

  const after = await currentTags();
  const wrong = plan.items.filter((item) => !matches(after.get(item.id), item[to]));
  if (mode === 'zapis' && wrong.length > 0) {
    throw new Error(`wynik niezgodny z planem: ${wrong.map((item) => item.title).join(', ')}`);
  }
  console.log(
    `${mode}: powiazania +${add.length} -${remove.length}, usuniete tagi ${deleted},`,
    `pozycje niezgodne z planem ${wrong.length}`
  );
  await client.query(flag === '--na-serio' ? 'commit' : 'rollback');
  console.log(flag === '--na-serio' ? 'ZAPISANE' : 'PROBA, wszystko wycofane');
}

// --- Start (na koncu, bo uzywa stalych z calego pliku) ---

await client.connect();
try {
  await (mode === 'raport' ? report() : change());
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error('BLAD, nic nie zapisano:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
