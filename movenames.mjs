// Every move name the game can show ("The opposing Froslass used Snowscape!"), from Showdown's move data, fetched once
// and kept in .cache/move-names.json. Empty if it can't be fetched (the usage-stat moves still read).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function moveNames(root) {
  const file = path.join(root, '.cache', 'move-names.json');
  const cached = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
  if (cached) return cached;
  const res = await fetch('https://play.pokemonshowdown.com/data/moves.json', { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) return [];
  const names = Object.values(await res.json())
    .filter((m) => m.num > 0 && !m.isZ && !m.isMax && !['CAP', 'LGPE'].includes(m.isNonstandard))
    .map((m) => m.name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(names));
  return names;
}
