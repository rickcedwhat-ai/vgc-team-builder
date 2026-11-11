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
  [/^go!? (.+?)\W*$/i, (m) => ({ kind: 'in', them: false, mon: m[1] })],
  [/^.+? sent out (.+?)\W*$/i, (m) => ({ kind: 'in', them: true, mon: m[1] })],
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
    if (e.move) {
      e.move = closest(e.move, names.moves);
      if (!e.move) return null;
    }
    return e;
  }
  return null;
}

// HP readouts under a name plate: theirs "57%", ours "94/185" (OCR often reads the slash as "-1").
export function readHp(lines, names) {
  const out = [];
  for (const l of lines) {
    const pct = l.text.match(/^([0-9O]{1,3})\s*%$/);
    const raw = l.text.match(/^(\d{1,3})\s*(?:\/|-1?)\s*(\d{2,3})$/);
    if (!pct && !raw) continue;
    const plate = lines
      .filter((n) => n !== l && n.box[1] < l.box[1] && l.box[1] - n.box[1] < 0.08 && Math.abs(n.box[0] - l.box[0]) < 0.1)
      .map((n) => closest(n.text, names.species))
      .find(Boolean);
    if (!plate) continue;
    if (pct) out.push({ mon: plate, them: true, value: Math.min(100, Number(pct[1].replace(/O/g, '0'))), unit: '%' });
    else if (Number(raw[1]) <= Number(raw[2])) out.push({ mon: plate, them: false, value: Number(raw[1]), max: Number(raw[2]), unit: 'hp' });
  }
  return out;
}

// Feed frames in order; events accumulate. names: { species: [...], moves: [...] }.
export function createReader(names) {
  const events = [];
  const hp = new Map();
  const flushed = new Map();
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
      for (const h of readHp(lines, names)) hp.set(`${h.them}:${h.mon}`, h);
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

// Notes for the turn card. Each has a stable id (its event's index) and is final once a later move, switch or wait follows it.
export function notesFrom(events) {
  const who = (e) => `${e.them ? 'their' : 'my'} ${e.mon.toLowerCase()}`;
  const notes = [];
  let lastMove = null;
  let moved = false;
  events.forEach((e, id) => {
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
    else if (e.kind === 'in') notes.push({ id, text: `${who(e)} in`, final: true });
    else if (e.kind === 'wait' && moved) {
      notes.push({ id, text: 'next', final: true });
      moved = false;
    }
  });
  return notes;
}
