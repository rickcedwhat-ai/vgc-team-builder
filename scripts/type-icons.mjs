// Adds type icon references from a recorded selection screen whose six you know (in screen order, top to bottom):
//   node scripts/type-icons.mjs data/capture/<session>/f00004.jpg "Pikachu, Kingambit, Garchomp, Azumarill, Gyarados, Gengar"
// Writes scripts/type-icons/<Type>~<frame>-<slot>.png (<Type> is "none" for the empty left spot of a single type).
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rename, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS, boxes, previewScreen, iconTypes } from '../preview.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [file, six] = process.argv.slice(2);
const names = six.split(',').map((s) => s.trim());
const meta = JSON.parse(await readFile(path.join(root, 'public', 'meta.json'), 'utf8'));
const frame = Number(path.basename(file).slice(1, 6));
const session = path.basename(path.dirname(file));
const lines = (await readFile(path.join(path.dirname(file), 'ocr.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse).find((r) => r.frame === frame)?.lines;
const screen = previewScreen(lines ?? []);
if (screen?.kind !== 'select') throw new Error('not a selection screen');

const out = await mkdtemp(path.join(tmpdir(), 'icons-'));
const helper = spawn(path.join(root, '.cache', 'sprite-match'), [], { stdio: ['pipe', 'pipe', 'inherit'] });
helper.stdin.end(`${JSON.stringify({ cmd: 'crop', file: path.resolve(file), out, boxes: boxes(screen, SCREENS.select.icons.flat(), SCREENS.select.icon) })}\n`);
await new Promise((resolve) => helper.on('exit', resolve));

const dir = path.join(root, 'scripts', 'type-icons');
await mkdir(dir, { recursive: true });
for (const [i, name] of names.entries()) {
  const types = iconTypes(meta.species.find((s) => s.name === name)?.types ?? []);
  if (!types) throw new Error(`unknown species ${name}`);
  for (const [k, type] of types.entries()) {
    await rename(path.join(out, `${i * 2 + k}.png`), path.join(dir, `${type}~${session.slice(11, 19)}-${frame}-${i * 2 + k}.png`));
  }
}
console.log(`added ${names.length * 2} icons to ${path.relative(root, dir)}`);
