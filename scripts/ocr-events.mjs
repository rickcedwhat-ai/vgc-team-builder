// Replay OCR output (from scripts/ocr.swift or a capture session's ocr.jsonl, one line per frame in order) and print the notes.
// Usage: node scripts/ocr-events.mjs data/capture/<session>/ocr.jsonl
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createReader, namesFrom, notesFrom } from '../public/ocrlog.js';
import { moveNames } from '../movenames.mjs';

const root = new URL('..', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/meta.json', root)));
const roster = JSON.parse(readFileSync(new URL(process.env.ROSTER_FILE ?? 'data/roster.json', root)));
const reader = createReader(namesFrom(meta, roster, await moveNames(fileURLToPath(root))));
for (const line of readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
  const { lines, people } = JSON.parse(line);
  reader.push(lines, people);
}
reader.flush();
for (const n of notesFrom(reader.events)) console.log(n.text);
