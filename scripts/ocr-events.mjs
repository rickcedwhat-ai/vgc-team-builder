// Proof of concept: OCR lines from battle frames -> battle events -> quick-log notes.
// Usage: node scripts/ocr-events.mjs <ocr.jsonl>   (one line per frame, from scripts/ocr.swift, in frame order)
import { readFileSync } from 'node:fs';
import { parseClause } from '../public/quicklog.js';

const root = new URL('..', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/meta.json', root)));
const roster = JSON.parse(readFileSync(new URL(process.env.ROSTER_FILE ?? 'data/roster.json', root)));

const SPECIES = [...new Set([...meta.species.map((s) => s.name), ...roster.pokemon.map((p) => p.species)])];
const MOVES = [...new Set([
  ...meta.species.flatMap((s) => s.moves.map((m) => m.name)),
  ...roster.pokemon.flatMap((p) => [...(p.current?.moves ?? []), ...(p.target?.moves ?? [])]),
])];

function lev(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

// Closest known name, allowing about one OCR slip per four letters ("Chatizard", "Shadow Balll", "Flare Blitzl").
function closest(raw, names) {
  const q = raw.toLowerCase().replace(/[^a-z0-9 '-]/g, '').trim();
  let best = null;
  for (const n of names) {
    const d = lev(q, n.toLowerCase());
    if (!best || d < best.d) best = { n, d };
  }
  return best && best.d <= Math.max(1, Math.floor(q.length / 4)) ? best.n : null;
}

const MON = String.raw`(?:(the opposing) )?(.+?)`;
const MESSAGES = [
  [new RegExp(`^${MON} used (.+?)\\W*$`, 'i'), (m) => ({ kind: 'move', them: !!m[1], mon: m[2], move: m[3] })],
  [new RegExp(`^${MON} fainted`, 'i'), (m) => ({ kind: 'faint', them: !!m[1], mon: m[2] })],
  [new RegExp(`^${MON} (?:has )?mega evolved`, 'i'), (m) => ({ kind: 'mega', them: !!m[1], mon: m[2] })],
  [/^it'?s (super|extremely|not very) effective on (?:(the opposing) )?(.+?)\W*$/i, (m) => ({ kind: 'info', them: !!m[2], mon: m[3], text: `${m[1]} effective` })],
  [/^(?:(the opposing) )?(.+?)'s (.+?) was disabled/i, (m) => ({ kind: 'info', them: !!m[1], mon: m[2], text: `${m[3]} disabled` })],
  [/^(?:(the opposing) )?(.+?) was damaged by the recoil/i, (m) => ({ kind: 'info', them: !!m[1], mon: m[2], text: 'recoil' })],
  [/^communicating/i, () => ({ kind: 'wait' })],
];

function readMessage(text) {
  const t = text.replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, make] of MESSAGES) {
    const m = t.match(re);
    if (!m) continue;
    const e = make(m);
    if (e.mon) {
      e.mon = closest(e.mon, SPECIES);
      if (!e.mon) return null;
    }
    if (e.move) {
      e.move = closest(e.move, MOVES);
      if (!e.move) return null;
    }
    return e;
  }
  return null;
}

// HP readouts next to a name plate: theirs "57%", ours "94/185" (OCR often reads the slash as "-1").
function readHp(lines) {
  const out = [];
  for (const l of lines) {
    const pct = l.text.match(/^([0-9O]{1,3})\s*%$/);
    const raw = l.text.match(/^(\d{1,3})\s*(?:\/|-1?)\s*(\d{2,3})$/);
    if (!pct && !raw) continue;
    const plate = lines
      .filter((n) => n !== l && n.box[1] < l.box[1] && l.box[1] - n.box[1] < 0.08 && Math.abs(n.box[0] - l.box[0]) < 0.1)
      .map((n) => closest(n.text, SPECIES))
      .find(Boolean);
    if (!plate) continue;
    if (pct) out.push({ mon: plate, them: true, value: Number(pct[1].replace(/O/g, '0')), unit: '%' });
    else if (Number(raw[1]) <= Number(raw[2])) out.push({ mon: plate, them: false, value: Number(raw[1]), max: Number(raw[2]), unit: 'hp' });
  }
  return out;
}

const frames = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const events = [];
const hp = new Map();
const flushed = new Map();
const flushHp = () => {
  for (const [k, h] of hp) if (flushed.get(k) !== h.value) {
    events.push({ kind: 'hp', ...h });
    flushed.set(k, h.value);
  }
  hp.clear();
};
let last = '';
frames.forEach((f, i) => {
  const lines = f.lines.filter((l) => l.conf >= 0.5);
  for (const h of readHp(lines)) hp.set(`${h.them}:${h.mon}`, h);
  for (const l of lines) {
    const e = readMessage(l.text);
    if (!e) continue;
    const key = JSON.stringify(e);
    if (key === last) continue;
    last = key;
    // HP bars drain for a while, so a move's HP is the last reading before the next move.
    if (e.kind === 'move' || e.kind === 'wait') flushHp();
    events.push({ frame: i + 1, ...e });
  }
});
flushHp();

// Quick-log notes, the same text you'd type on the turn card.
const short = (e) => `${e.them ? 'their' : 'my'} ${e.mon.toLowerCase()}`;
const notes = [];
let lastMove = -1;
for (const e of events) {
  if (e.kind === 'move') lastMove = notes.push(`${short(e)} ${e.move.toLowerCase()}`) - 1;
  else if (e.kind === 'hp' && lastMove >= 0) notes[lastMove] += ` ${short(e)} ${e.value}${e.unit}`;
  else if (e.kind === 'faint') notes.push(`${short(e)} ko`);
  else if (e.kind === 'mega') notes.push(`${short(e)} mega`);
}

const fmt = (e) => e.kind === 'hp'
  ? `  hp     ${e.mon}${e.them ? ' (theirs)' : ''}: ${e.value}${e.unit === '%' ? '%' : `/${e.max}`}`
  : `  ${String(e.frame).padStart(3)} ${e.kind.padEnd(6)} ${e.them ? 'their ' : e.mon ? 'my ' : ''}${e.mon ?? ''}${e.move ? ` used ${e.move}` : ''}${e.text ? ` (${e.text})` : ''}`;
console.log('Events:');
for (const e of events) console.log(fmt(e));

const seen = [...new Map(events.filter((e) => e.mon).map((e) => [`${e.them}:${e.mon}`, e])).values()];
const mons = seen.map((e) => {
  const p = !e.them && roster.pokemon.find((x) => x.species === e.mon);
  const m = meta.species.find((x) => x.name === e.mon);
  return {
    tag: `${e.them ? 'them' : 'you'}:${p ? p.id : e.mon}`, side: e.them ? 'them' : 'you', names: [e.mon], field: true,
    moves: p ? p.current.moves : (m?.moves ?? []).map((x) => x.name),
  };
});
console.log('\nQuick log:');
for (const n of notes) {
  const c = parseClause(n, mons);
  const read = c.error ? `!! ${c.error}` : c.kind === 'move'
    ? `${c.by} ${c.move}${c.target ? ` -> ${c.target}` : ''}${c.hp.map((h) => ` ${h.tag}=${h.value}${h.unit === 'pct' ? '%' : 'hp'}`).join('')}`
    : `${c.kind} ${c.tag}`;
  console.log(`  ${n.padEnd(62)} => ${read}`);
}
