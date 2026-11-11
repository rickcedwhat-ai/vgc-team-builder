// Reads every recorded team preview (data/capture/*/ with pictures) and prints their six and our picked rows.
// Usage: node scripts/preview-eval.mjs [session-dir-prefix]
// Type icons and learned sprites cut from the same preview (scripts/type-icons/<Type>~<session time>-<frame>-<spot>.png,
// scripts/sprites/<Species>~…) are left out, so the result shows how a new opponent would read.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSpriteMatcher, createVotes, picked, speciesIcons } from '../preview.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'data', 'capture');
const meta = JSON.parse(await readFile(path.join(root, 'public', 'meta.json'), 'utf8'));
const matcher = createSpriteMatcher({ root });
const only = process.argv[2] ?? '';

for (const name of (await readdir(base)).filter((n) => n.startsWith(only)).sort()) {
  const dir = path.join(base, name);
  const files = await readdir(dir);
  const frames = new Map((await readFile(path.join(dir, 'ocr.jsonl'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean)
    .map((l) => JSON.parse(l)).map((r) => [r.frame, r.lines]));
  const sameGame = (n) => (icon) => {
    const m = icon.match(/~(\d\d-\d\d-\d\d)-(\d+)-/);
    return m && name.slice(11, 19) === m[1] && Math.abs(Number(m[2]) - n) < 400;
  };
  let votes = null;
  let last = -99;
  const done = () => votes?.frames && console.log(`  six: ${votes.six().join(', ')} (${votes.frames} frames)${Object.values(votes.doubts()).map((d) => `\n  asks: ${d.join(' / ')}`).join('')}`);
  for (const f of files.filter((f) => f.endsWith('.jpg')).sort()) {
    const n = Number(f.slice(1, 6));
    const seen = await matcher.look(path.join(dir, f), frames.get(n) ?? [], { skipLearned: sameGame(n) });
    if (!seen) continue;
    if (n - last > 30) {
      done();
      votes = createVotes(speciesIcons(meta), { usage: Object.fromEntries(meta.species.map((s) => [s.name, s.usage])) });
      console.log(`${name} from frame ${n}`);
    }
    last = n;
    if (seen.screen === 'select') {
      votes.add(seen.matches, seen.icons.map((list) => list.filter(([icon]) => !sameGame(n)(icon))), seen.genders);
      console.log(`  select f${n}: so far ${votes.six().join(', ')}`);
    } else console.log(`  prepare f${n}: picked rows ${seen.colors.map((c, i) => (picked(c) ? i + 1 : '')).filter(Boolean).join(',')}`);
  }
  done();
}
matcher.stop();
