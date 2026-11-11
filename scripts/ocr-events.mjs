// Replay OCR output (from scripts/ocr.swift, one line per frame in order) and print the camera notes it gives.
// Usage: swift scripts/ocr.swift frames/*.jpg > ocr.jsonl && node scripts/ocr-events.mjs ocr.jsonl
import { readFileSync } from 'node:fs';
import { createReader, notesFrom } from '../public/ocrlog.js';

const root = new URL('..', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/meta.json', root)));
const roster = JSON.parse(readFileSync(new URL(process.env.ROSTER_FILE ?? 'data/roster.json', root)));
const reader = createReader({
  species: [...new Set([...meta.species.map((s) => s.name), ...roster.pokemon.map((p) => p.species)])],
  moves: [...new Set([...meta.species.flatMap((s) => s.moves.map((m) => m.name)), ...roster.pokemon.flatMap((p) => p.current?.moves ?? [])])],
});
for (const line of readFileSync(process.argv[2], 'utf8').trim().split('\n')) reader.push(JSON.parse(line).lines);
reader.flush();
for (const n of notesFrom(reader.events)) console.log(n.text);
