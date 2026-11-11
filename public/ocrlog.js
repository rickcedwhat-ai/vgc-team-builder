// Battle screen text (OCR lines from camera frames) -> battle events -> quick-log notes. Pure; the server feeds it frames.
// A frame is [{ text, conf, box: [x, y, w, h] }] with box in 0–1 screen coordinates, origin top-left.
// Notes are what you'd type on the turn card ("their gengar shadow ball my garchomp 94hp"), so quicklog.js reads them.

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
export function closest(raw, names) {
  const q = String(raw).toLowerCase().replace(/[^a-z0-9 '-]/g, '').trim();
  if (!q) return null;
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
  // "Go! Garchomp and Arcanine!", "ari_16 sent out Whimsicott and Charizard!"
  [/^go!? (.+?)\W*$/i, (m) => ({ kind: 'in', them: false, mons: m[1].split(/ and /i) })],
  [/^.+? sent out (.+?)\W*$/i, (m) => ({ kind: 'in', them: true, mons: m[1].split(/ and /i) })],
  [/^you defeated /i, () => ({ kind: 'result', result: 'win' })],
  [/^you (?:lost to|were defeated by|lost against) /i, () => ({ kind: 'result', result: 'loss' })],
  [/^it'?s (super|extremely|not very) effective on (?:(the opposing) )?(.+?)\W*$/i, (m) => ({ kind: 'info', them: !!m[2], mon: m[3], text: `${m[1]} effective` })],
  [/^(?:(the opposing) )?(.+?)'s (.+?) was disabled/i, (m) => ({ kind: 'info', them: !!m[1], mon: m[2], text: `${m[3]} disabled` })],
  [/^(?:(the opposing) )?(.+?) was damaged by the recoil/i, (m) => ({ kind: 'info', them: !!m[1], mon: m[2], text: 'recoil' })],
  [/^communicating/i, () => ({ kind: 'wait' })],
];

export function readMessage(text, names) {
  const t = String(text).replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, make] of MESSAGES) {
    const m = t.match(re);
    if (!m) continue;
    const e = make(m);
    if (e.mon) {
      e.mon = closest(e.mon, names.species);
      if (!e.mon) return null;
    }
    if (e.mons) {
      e.mons = e.mons.map((n) => closest(n, names.species));
      if (e.mons.some((n) => !n)) return null;
    }
    if (e.move) {
      e.move = closest(e.move, names.moves);
      if (!e.move) return null;
    }
    return e;
  }
  return null;
}

// Our HP "166/197". OCR often reads the slash as "-1", "7" or "1" ("1667197"), so with the max known, the max at the end settles it.
export function ourHp(text, max) {
  const s = String(text).replace(/\s/g, '');
  const m = s.match(/^(\d{1,3})(?:\/|-1?)(\d{2,3})$/);
  if (m && (!max || Number(m[2]) === max)) return Number(m[1]) <= Number(m[2]) ? { value: Number(m[1]), max: Number(m[2]) } : null;
  if (!max || !s.endsWith(String(max))) return null;
  let head = s.slice(0, -String(max).length).replace(/\D+$/, '');
  if (!/^\d+$/.test(head)) return null;
  if (Number(head) > max) head = head.slice(0, -1);
  return head && Number(head) <= max ? { value: Number(head), max } : null;
}

// HP readouts under a name plate: theirs "57%", ours "94/185". A readout whose plate didn't read this frame
// takes the plate last seen in the same spot (plates: [{ x, y, mon }], kept by the reader).
export function readHp(lines, names, plates = []) {
  const out = [];
  for (const l of lines) {
    const pct = l.text.match(/^(100|[1-9]?[0-9O])\s*%$/);
    const maybeOurs = /^[\d\s\/-]{4,9}$/.test(l.text);
    if (!pct && !maybeOurs) continue;
    let plate = lines
      .filter((n) => n !== l && n.box[1] < l.box[1] && l.box[1] - n.box[1] < 0.08 && Math.abs(n.box[0] - l.box[0]) < 0.1)
      .map((n) => closest(n.text, names.species))
      .find(Boolean);
    const near = (p) => Math.abs(p.x - l.box[0]) < 0.03 && Math.abs(p.y - l.box[1]) < 0.03;
    if (plate) {
      plates.splice(0, plates.length, ...plates.filter((p) => !near(p)), { x: l.box[0], y: l.box[1], mon: plate });
    } else plate = plates.find(near)?.mon;
    if (!plate) continue;
    if (pct) {
      out.push({ mon: plate, them: true, value: Number(pct[1].replace(/O/g, '0')), unit: '%' });
      continue;
    }
    const h = ourHp(l.text, names.maxHp?.[plate]);
    if (h) out.push({ mon: plate, them: false, ...h, unit: 'hp' });
  }
  return out;
}

// The names a reader knows: every species and move in the meta and the roster, and our max HP (HP = base + SP + 75).
export function namesFrom(meta, roster) {
  return {
    species: [...new Set([...meta.species.map((s) => s.name), ...roster.pokemon.map((p) => p.species)])],
    moves: [...new Set([
      ...meta.species.flatMap((s) => s.moves.map((m) => m.name)),
      ...roster.pokemon.flatMap((p) => [...(p.current?.moves ?? []), ...(p.target?.moves ?? [])]),
    ])],
    maxHp: Object.fromEntries(roster.pokemon.filter((p) => p.baseStats).map((p) => [p.species, p.baseStats.hp + (p.current?.statPoints?.hp ?? 0) + 75])),
  };
}

// Feed frames in order; events accumulate. names: { species: [...], moves: [...], maxHp: { species: n } }.
export function createReader(names) {
  const events = [];
  const hp = new Map();
  const flushed = new Map();
  const plates = [];
  let last = '';
  const flushHp = () => {
    for (const [k, h] of hp) if (flushed.get(k) !== h.value) {
      events.push({ kind: 'hp', ...h });
      flushed.set(k, h.value);
    }
    hp.clear();
  };
  return {
    events,
    push(frame) {
      const lines = frame.filter((l) => l.conf >= 0.5);
      for (const h of readHp(lines, names, plates)) hp.set(`${h.them}:${h.mon}`, h);
      for (const l of lines) {
        const e = readMessage(l.text, names);
        if (!e) continue;
        const key = JSON.stringify(e);
        if (key === last) continue;
        last = key;
        // HP bars drain for a while, so a move's HP is the last reading before the next move.
        if (e.kind === 'move' || e.kind === 'wait' || e.kind === 'in') flushHp();
        events.push(e);
      }
    },
    flush: flushHp,
  };
}

// Notes for the turn card. Each has a stable id (from its event's index; a double switch-in gives two) and is final once a
// later move, switch or wait follows it. The battle's end gives { text: 'won' | 'lost', result: 'win' | 'loss' }.
export function notesFrom(events) {
  const who = (e, mon = e.mon) => `${e.them ? 'their' : 'my'} ${mon.toLowerCase()}`;
  const notes = [];
  let lastMove = null;
  let moved = false;
  events.forEach((e, i) => {
    const id = i * 4;
    if (e.kind === 'move' || e.kind === 'in' || e.kind === 'wait') {
      if (lastMove) lastMove.final = true;
      lastMove = null;
    }
    if (e.kind === 'move') {
      lastMove = { id, text: `${who(e)} ${e.move.toLowerCase()}`, final: false };
      notes.push(lastMove);
      moved = true;
    } else if (e.kind === 'hp' && lastMove) lastMove.text += ` ${who(e)} ${e.value}${e.unit}`;
    else if (e.kind === 'faint') notes.push({ id, text: `${who(e)} ko`, final: true });
    else if (e.kind === 'mega') notes.push({ id, text: `${who(e)} mega`, final: true });
    else if (e.kind === 'in') e.mons.forEach((mon, k) => notes.push({ id: id + k, text: `${who(e, mon)} in`, final: true }));
    else if (e.kind === 'result') notes.push({ id, text: e.result === 'win' ? 'won' : 'lost', result: e.result, final: true });
    else if (e.kind === 'wait' && moved) {
      notes.push({ id, text: 'next', final: true });
      moved = false;
    }
  });
  return notes;
}
