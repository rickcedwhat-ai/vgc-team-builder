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

const clean = (s) => String(s).toLowerCase().replace(/[^a-z0-9 '.-]/g, '').trim();

// Closest known name, allowing about one OCR slip per four letters ("Chatizard", "Shadow Balll", "Flare Blitzl").
export function closest(raw, names) {
  const q = clean(raw);
  if (!q) return null;
  let best = null;
  for (const n of names) {
    const d = lev(q, n.toLowerCase());
    if (!best || d < best.d) best = { n, d };
  }
  return best && best.d <= Math.max(1, Math.floor(q.length / 4)) ? best.n : null;
}

// A garbled read of a nickname that's already known ("AD" or "AUN" for "AUW"): at most half its letters off. Only
// for picking among the few nicknamed ones that could be meant; short names are too alike for anything more.
export function nickLike(raw, known) {
  const [a, b] = [raw, known].map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''));
  return !!a && !!b && lev(a, b) <= Math.ceil(Math.max(a.length, b.length) / 2);
}

const base = (n) => n.split('-')[0];

// A Pokémon's name as the game shows it: a species, a regional form by its base name ("Samurott" for Samurott-Hisui,
// the most used one), a nickname seen earlier, or a nickname that starts with a species ("Indeedee the Great").
export function resolveMon(raw, names, nicks = new Set()) {
  const direct = closest(raw, names.species) ?? closest(raw, [...nicks]);
  if (direct) return direct;
  const form = closest(raw, [...new Set(names.species.map(base))]);
  if (form) return names.species.find((n) => base(n) === form);
  const q = clean(raw);
  // Cut off at the end of the line: "Beedri".
  const cut = q.length >= 5 && names.species.find((n) => n.toLowerCase().startsWith(q));
  if (cut) return cut;
  const words = q.split(' ');
  for (let k = words.length - 1; k >= 1; k--) {
    const part = words.slice(0, k).join(' ');
    const n = closest(part, names.species) ?? closest(part, [...new Set(names.species.map(base))]);
    if (n) return names.species.includes(n) ? n : names.species.find((s) => base(s) === n);
  }
  return null;
}

// Something that can be a nickname: up to 12 letters, digits and spaces.
const NICK = /^[A-Za-z0-9][A-Za-z0-9 .'-]{0,11}$/;
// A name as a nickname: without a title from a mark ("Sheik the Kalos Champion", "Hanzo, the Peckish") or stray
// marks after it ("AUW/I-").
const asNick = (raw) => {
  const n = String(raw).replace(/,?\s+the\s+.*$/i, '').match(/^[^A-Za-z0-9]*([A-Za-z0-9][A-Za-z0-9 .'-]*)/)?.[1].replace(/[ .'-]+$/, '');
  return n && NICK.test(n) ? n : null;
};

// The species a Mega Stone belongs to: "Absolite Z" → Absol, "Greninjite" → Greninja, "Charizardite X" → Charizard.
export function stoneSpecies(stone, species) {
  const stem = clean(stone).replace(/ite(?: [xyz])?$/, '');
  if (stem.length < 3) return null;
  let best = null;
  for (const s of species.filter((n) => !n.includes('-'))) {
    const n = s.toLowerCase();
    const d = Math.min(lev(stem, n), lev(stem, n.slice(0, -1)) + 1);
    if (!best || d < best.d) best = { s, d };
  }
  return best && best.d <= Math.max(1, Math.floor(stem.length / 4)) ? best.s : null;
}

const MON = String.raw`(?:(the opposing) )?(.+?)`;
const mon = (re, make) => [new RegExp(`^${MON}${re}`, 'i'), (m) => ({ them: !!m[1], mon: m[2], ...make(m) })];
const STATUS_MESSAGES = [
  [' was burned', 'brn'], [' (?:is|was) paralyzed', 'par'], [' was badly poisoned', 'tox'], [' was poisoned', 'psn'],
  [' (?:fell asleep|is fast asleep)', 'slp'], [' was frozen solid', 'frz'],
  ["(?: (?:woke up|thawed out|was cured)|'s (?:burn|poison|paralysis) was (?:healed|cured))", null],
];
const FIELD_MESSAGES = [
  ['weather', 'sun', /^the sunlight turned (?:extremely )?harsh/i], ['weather', 'rain', /^it started to rain/i],
  ['weather', 'sand', /^a sandstorm kicked up/i], ['weather', 'snow', /^it started to snow/i],
  ['weather', null, /^(?:the (?:harsh )?sunlight faded|the rain stopped|the sandstorm subsided|the snow stopped)/i],
  ['terrain', 'electric', /^an electric current ran across the battlefield/i], ['terrain', 'grassy', /^grass grew to cover the battlefield/i],
  ['terrain', 'misty', /^mist swirled around the battlefield/i], ['terrain', 'psychic', /^the battlefield got weird/i],
  ['terrain', null, /^the (?:electricity|grass|mist|weirdness) disappeared from the battlefield/i],
];
const STAT = String.raw`(?:attack|defense|sp\. ?atk|sp\. ?def|speed|accuracy|evasiveness)`;
const STAT_KEYS = { attack: 'atk', defense: 'def', spatk: 'spa', spdef: 'spd', speed: 'spe' };
const MESSAGES = [
  // "Go! Garchomp and Arcanine!", "ari_16 sent out Whimsicott and Charizard!", "ari_16 withdrew Charizard!"
  // (also as misread: "-Gol Whimsicott and: Garchomp!", "122Tsent out Pikachul", "seht outSylyeon and Beedrill!")
  [/^\W*go[!l1]?\s+(.+?)\W*$/i, (m) => ({ kind: 'in', them: false, mons: m[1].split(/\s+and\W*\s+/i) })],
  [/^(?:you withdrew (.+?)|come back,? (.+?)|(.+?),? come back)\W*$/i, (m) => ({ kind: 'out', them: false, mons: [m[1] ?? m[2] ?? m[3]] })],
  // ("The Pokémon has been sent to your Box." after a battle isn't one.)
  [/s[eé][nh]t[\s-]*o?u[tf]\s*(.+?)\W*$/i, (m) => ({ kind: 'in', them: true, mons: m[1].split(/\s+and\W*\s+/i) })],
  [/^.+? withdrew (.+?)\W*$/i, (m) => ({ kind: 'out', them: true, mons: [m[1]] })],
  // "The opposing Sheik's Absolite Z is reacting to Lyra's Omni Ring!": the stone names the species.
  [/^(?:(the opposing) )?(.+?)['’]s (\S+?ite(?: [XYZ])?) is reacting/i, (m) => ({ kind: 'identify', them: !!m[1], mon: m[2], stone: m[3] })],
  // Dragon Tail, Circle Throw, Roar, Whirlwind: "Sylveon was dragged out!"
  [/^(?:(the opposing) )?(.+?) was dragged out/i, (m) => ({ kind: 'in', them: !!m[1], mons: [m[2]] })],
  [/^get ready to battle (.+?)\W*$/i, (m) => ({ kind: 'newbattle', opponent: m[1] })],
  [/^the battle has ended due to a forfeit/i, () => ({ kind: 'forfeit' })],
  [/^you defeated /i, () => ({ kind: 'result', result: 'win' })],
  [/^you (?:lost to|were defeated by|lost against) /i, () => ({ kind: 'result', result: 'loss' })],
  [/^communicating/i, () => ({ kind: 'wait' })],
  [/^it'?s (super|extremely|not very) effective on (?:(the opposing) )?(.+?)\W*$/i, (m) => ({ kind: 'info', them: !!m[2], mon: m[3], text: `${m[1]} effective` })],
  // "A critical hit on the opposing Arcanine!" (on spread moves), "A critical hit!"
  [/^a critical hit\W*(?:on (the opposing )?(.+?))?\W*$/i, (m) => ({ kind: 'crit', ...(m[2] ? { them: !!m[1], mon: m[2] } : {}) })],
  [/^(?:(the opposing) )?(.+?)'s (.+?) was disabled/i, (m) => ({ kind: 'info', them: !!m[1], mon: m[2], text: `${m[3]} disabled` })],
  // "The opposing Corviknight's Attack and Defense rose!", "Whimsicott and Garchomp's Attack fell!" (Intimidate),
  // "Sylveon's Sp. Def harshly fell!"
  [new RegExp(String.raw`^(?:(the opposing) )?(.+?)(?: and (?:the opposing )?(.+?))?['’]s (${STAT}(?:,? (?:and )?${STAT})*) (rose|harshly fell|severely fell|fell)( sharply| drastically)?\W*$`, 'i'),
    (m) => ({
      kind: 'boost', them: !!m[1], mons: [m[2], m[3]].filter(Boolean),
      stats: m[4].match(new RegExp(STAT, 'gi')).map((s) => STAT_KEYS[s.toLowerCase().replace(/[^a-z]/g, '')]).filter(Boolean),
      by: /rose/i.test(m[5]) ? (/drastic/i.test(m[6] ?? '') ? 3 : m[6] ? 2 : 1) : /harsh/i.test(m[5]) ? -2 : /severe/i.test(m[5]) ? -3 : -1,
    })],
  ...FIELD_MESSAGES.map(([kind, value, re]) => [re, () => ({ kind, value })]),
  ...STATUS_MESSAGES.map(([re, status]) => mon(re, () => ({ kind: 'status', status }))),
  mon(' used (.+?)\\W*$', (m) => ({ kind: 'move', move: m[3] })),
  mon(' fainted', () => ({ kind: 'faint' })),
  // "The opposing Sheik has Mega Evolved into Mega Absol!"
  mon(' (?:has )?mega evolved(?: into mega (.+?)\\W*$)?', (m) => ({ kind: 'mega', ...(m[3] ? { into: m[3] } : {}) })),
  mon(' protected itself', () => ({ kind: 'protect' })),
  mon(' was damaged by the recoil', () => ({ kind: 'info', text: 'recoil' })),
  // HP that changes after these isn't the last move's doing.
  mon(' (?:was hurt by (its burn|poison)|is (buffeted) by the sandstorm|(restored) (?:a little HP|its health|HP) using its)',
    (m) => ({ kind: 'residual', cause: m[3] ? (m[3] === 'poison' ? 'poison' : 'burn') : m[4] ? 'sand' : 'item' })),
];

// One battle message, or null. A name that isn't a species in a switch message may be a nickname: it's in e.fresh
// (the reader adds it to nicks once two frames agree).
export function readMessage(text, names, nicks = new Set()) {
  // "The-opposing", "The apposing", "he opposing", "posing Swampert", "The opposing. Steelix", "•The opposing\"Steelix"
  const t = String(text).replace(/^\W*(?:t?he\W*[ao]p+|[ao]?p+)osing\W*/i, 'The opposing ').replace(/\s+/g, ' ').trim();
  for (const [re, make] of MESSAGES) {
    const m = t.match(re);
    if (!m) continue;
    const e = make(m);
    if (e.mon) {
      const raw = e.mon;
      e.mon = resolveMon(raw, names, nicks) ?? resolveMon(asNick(raw) ?? '', names, nicks);
      // A name that can't be read: the reader decides (one of theirs we haven't seen by its nickname, or a garbled
      // name of one out there).
      const unread = e.kind === 'move' ? !/opp?os/i.test(raw) && raw : e.them && asNick(raw);
      if (!e.mon && !unread) return null;
      if (!e.mon) Object.defineProperty(e, 'unread', { value: unread });
    }
    if (e.mons) {
      const fresh = [];
      e.mons = e.mons.map((n) => {
        const found = resolveMon(n, names, nicks) ?? resolveMon(asNick(n) ?? '', names, nicks);
        const nick = !found && e.kind === 'in' && asNick(n);
        if (!nick) return found;
        // A misread of a nickname we know ("dmpal" for "Impa").
        const known = [...nicks].filter((k) => nickLike(nick, k));
        if (known.length === 1) return known[0];
        fresh.push(nick);
        return nick;
      });
      // Names that would be new nicknames: the reader takes them once they read the same twice.
      if (fresh.length) Object.defineProperty(e, 'fresh', { value: fresh });
      // A message read while it's still being written ("Go! Whimsicott and Garch") reads again in full.
      if (e.mons.some((n) => !n)) return null;
    }
    // The species behind a nickname, from a Mega Stone or a Mega Evolution message (only theirs matter).
    if (e.kind === 'identify') {
      e.species = e.them ? stoneSpecies(e.stone, names.species) : null;
      delete e.stone;
      if (!e.species) return null;
    }
    if (e.into) {
      const s = e.them && resolveMon(e.into, { species: names.species.filter((n) => !n.includes('-')) });
      delete e.into;
      if (s) e.species = s;
    }
    if (e.move) {
      const raw = clean(e.move);
      e.move = closest(e.move, names.moves);
      if (!e.move) return null;
      Object.defineProperty(e, 'exact', { value: raw === e.move.toLowerCase() });
    }
    return e;
  }
  return null;
}

// Our HP "166/197". OCR often reads the slash as "-1", "7" or "1" ("1667197", "0/185" as "07185"), so with the max
// known, the max at the end settles it. options: what it could be, likeliest first ("177185" is 177 or 17; the
// reader picks by the frames around it).
export function ourHp(text, max) {
  const s = String(text).replace(/\s/g, '');
  const m = s.match(/^(\d{1,3})(?:\/|-1?)(\d{2,3})$/);
  if (m && (!max || Number(m[2]) === max)) return Number(m[1]) <= Number(m[2]) ? { value: Number(m[1]), max: Number(m[2]), options: [Number(m[1])] } : null;
  if (!max || !s.endsWith(String(max))) return null;
  const head = s.slice(0, -String(max).length).replace(/\D+$/, '');
  if (!/^\d+$/.test(head)) return null;
  const fits = (h) => h !== '' && Number(h) <= max && !(h.length > 1 && h[0] === '0');
  const options = [head, ...(head.length > 1 && /[17]$/.test(head) ? [head.slice(0, -1)] : [])].filter(fits).map(Number);
  if (!fits(head) && fits(head.slice(0, -1))) options.push(Number(head.slice(0, -1)));
  return options.length ? { value: options[0], max, options: [...new Set(options)] } : null;
}

// HP readouts under a name plate: theirs "57%", ours "94/185". A readout whose plate didn't read this frame
// takes the plate last seen in the same spot (plates: [{ x, y, mon }], kept by the reader).
export function readHp(lines, names, plates = [], nicks = new Set()) {
  const out = [];
  for (const l of lines) {
    // A stray mark after the % ("45%*", "100%3") still reads.
    const pct = l.text.match(/^(100|[1-9]?[0-9O])\s*%.{0,2}$/);
    const maybeOurs = /^[\d\s\/-]{4,9}$/.test(l.text);
    if (!pct && !maybeOurs) continue;
    let plate = lines
      .filter((n) => n !== l && n.box[1] < l.box[1] && l.box[1] - n.box[1] < 0.08 && Math.abs(n.box[0] - l.box[0]) < 0.1)
      .map((n) => resolveMon(n.text, names, nicks))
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
    const max = names.maxHp?.[plate];
    const h = max && ourHp(l.text, max);
    if (h) out.push({ mon: plate, them: false, ...h, unit: 'hp' });
  }
  return out;
}

const megaAbilities = (p) => [p.current?.ability, p.mega?.ability, ...(p.megas ?? []).map((m) => m.ability)];

// The names a reader knows: every species and move in the meta and the roster (and our nicknames), and our max HP (HP = base + SP + 75).
// allMoves: every other move name, listed last so a misread as close to a common move reads as the common one.
export function namesFrom(meta, roster, allMoves = []) {
  const maxHp = (p) => p.baseStats.hp + (p.current?.statPoints?.hp ?? 0) + 75;
  return {
    species: [...new Set([...meta.species.map((s) => s.name), ...roster.pokemon.flatMap((p) => [p.species, p.nickname].filter(Boolean))])],
    moves: [...new Set([
      ...meta.species.flatMap((s) => s.moves.map((m) => m.name)),
      ...roster.pokemon.flatMap((p) => [...(p.current?.moves ?? []), ...(p.target?.moves ?? [])]),
      ...allMoves,
    ])],
    maxHp: Object.fromEntries(roster.pokemon.filter((p) => p.baseStats).flatMap((p) => [p.species, p.nickname].filter(Boolean).map((n) => [n, maxHp(p)]))),
    abilities: [...new Set([
      ...meta.species.flatMap((s) => [...(s.abilities ?? []).map((a) => a.name), ...(s.megas ?? []).map((m) => m.ability)]),
      ...roster.pokemon.flatMap(megaAbilities),
    ].filter(Boolean))],
    abilitiesOf: Object.fromEntries([
      ...meta.species.map((s) => [s.name, [...(s.abilities ?? []).map((a) => a.name), ...(s.megas ?? []).map((m) => m.ability)]]),
      ...roster.pokemon.flatMap((p) => [p.species, p.nickname].filter(Boolean).map((n) => [n, megaAbilities(p).filter(Boolean)])),
    ]),
    // The moves each one might use: its usage-stat moves, ours from the build.
    movesOf: Object.fromEntries([
      ...meta.species.map((s) => [s.name, s.moves.map((m) => m.name)]),
      ...roster.pokemon.flatMap((p) => [p.species, p.nickname].filter(Boolean).map((n) => [n, [...(p.current?.moves ?? []), ...(p.target?.moves ?? [])].filter(Boolean)])),
    ]),
  };
}

// The move menu ("FIGHT") is on screen: the turn's messages are over.
const choosing = (lines) => lines.some((l) => /^fight$/i.test(l.text.trim()));

// The WON! / LOST banners at the end (ranked has no "You defeated" message). Our side is on the left.
function banner(lines) {
  for (const l of lines) {
    const t = l.text.trim();
    // The banners sit mid-height (the Close button's "lose" at the bottom read as one).
    if (t.length > 7 || l.box[1] < 0.35 || l.box[1] > 0.75) continue;
    const won = /^w[o0]n/i.test(t);
    if (!won && !/^l[o0]st/i.test(t)) continue;
    return won === l.box[0] < 0.45 ? 'win' : 'loss';
  }
  return null;
}

const HUNG_ON = ['Focus Sash', 'Focus Band', 'Sturdy'];
// A person this tall (share of the frame) is between the camera and the TV; the game's own trainers are shorter.
const BLOCKING = 0.7;
const BLOCKED_FRAMES = 3;

// Feed frames in order; events accumulate. names: { species: [...], moves: [...], maxHp: { species: n } }.
export function createReader(names) {
  const events = [];
  const nicks = new Set();
  const hp = new Map();
  const flushed = new Map();
  const plates = [];
  // Who's out on each side, from switch and faint messages: HP only counts for them (menus show everyone's HP and PP).
  const field = { true: new Set(), false: new Set() };
  let last = '';
  let lastKind = '';
  let ended = false;
  const full = (h) => h.value === (h.unit === '%' ? 100 : h.max);
  // OCR drops digits ("70%" in italics reads as "0%"), so their 0% only counts once a faint message backs it.
  const fainted = new Set();
  // The last few readings of each, to settle an unclear one of ours ("177185": 177 or 17?) by the frames around it.
  const reads = new Map();
  const settle = (k, h) => {
    const recent = reads.get(k) ?? [h];
    // One odd last reading after the bar had settled on a new value is a misread ("61%" read as "1%"). A settled
    // value that's still the old one isn't: the bar may just have started draining.
    const prev = recent.at(-2)?.value;
    const old = flushed.get(k) ?? (h.unit === '%' ? 100 : h.max);
    if (recent.length >= 4 && h.value !== prev && prev !== old && recent.slice(-4, -1).every((r) => r.value === prev)) return prev;
    if (!h.options || h.options.length < 2) return h.value;
    const score = (v) => recent.reduce((s, r) => s + (r.options?.includes(v) ? (r.options.length === 1 ? 2 : 1) : 0), 0);
    return [...h.options].sort((a, b) => score(b) - score(a))[0];
  };
  // HP read after one's end-of-turn message (burn, sandstorm, Leftovers…) is that, not a move's damage: { key: cause }.
  const residual = new Map();
  // Pinned at 1 HP by Focus Sash / Sturdy until the move's HP is flushed.
  const held = new Set();
  const flushHp = () => {
    for (const [k, h] of hp) {
      const value = settle(k, h);
      if (flushed.get(k) === value || (!flushed.has(k) && full({ ...h, value })) || (value === 0 && h.them && !fainted.has(k))) continue;
      const { options, ...rest } = h;
      // An item only explains HP going up (a berry's banner can come before a hit, too).
      const cause = residual.get(k);
      const healed = value > (flushed.get(k) ?? (h.unit === '%' ? 100 : h.max));
      events.push({ kind: 'hp', ...rest, value, ...(cause && (cause !== 'item' || healed) ? { cause } : {}) });
      flushed.set(k, value);
    }
    hp.clear();
    reads.clear();
    fainted.clear();
    residual.clear();
    held.clear();
  };
  let lastExact = false;
  const abilities = new Set();
  // The one Pokémon out on that side that could have used the move (a nickname's moves are unknown, so it could).
  const mover = (e) => {
    const could = [...field[e.them]].filter((m) => !names.movesOf?.[m] || names.movesOf[m].includes(e.move));
    return could.length === 1 ? could[0] : null;
  };
  const holder = (them, ability) => {
    const could = [...field[them]].filter((m) => names.abilitiesOf?.[m]?.includes(ability));
    return could.length === 1 ? could[0] : null;
  };
  // Names of theirs we couldn't place, and how many frames read them: a nickname reads the same in two.
  const unplaced = new Map();
  const twice = (nick) => {
    const seen = (unplaced.get(nick) ?? 0) + 1;
    unplaced.set(nick, seen);
    return seen >= 2;
  };
  const add = (e) => {
    if (e.fresh) {
      if (!e.fresh.map(twice).every(Boolean)) return;
      e.fresh.forEach((n) => nicks.add(n));
    }
    if (!e.mon && e.unread) {
      const raw = e.unread;
      const nick = e.them && asNick(raw);
      // A garbled read of a nicknamed one out there ("Sheiky" for "Sheik").
      const like = nick ? [...field[e.them]].filter((m) => nicks.has(m) && nickLike(nick, m)) : [];
      if (like.length === 1) e.mon = like[0];
      // With a spot of theirs unaccounted for, it's the one out there we haven't seen, by its nickname.
      else if (nick && field.true.size < 2) {
        if (!twice(nick)) return;
        nicks.add(nick);
        e.mon = nick;
      } else if (e.kind === 'move') e.mon = mover(e);
      if (!e.mon) return;
    }
    if (e.kind === 'mega') {
      // "…Mega Evolved into Mega Abs" and the full line: it Mega Evolves once a battle, with the species once it reads.
      const start = events.findLastIndex((x) => x.kind === 'newbattle' || x.kind === 'preview');
      const prev = events.slice(start + 1).findLast((x) => x.kind === 'mega' && x.them === e.them && x.mon === e.mon);
      if (prev) {
        if (!prev.species && e.species) prev.species = e.species;
        return;
      }
    }
    if (e.kind === 'ability') {
      const k = `${e.them}:${e.mon}:${e.ability}`;
      if (abilities.has(k)) return;
      abilities.add(k);
    }
    // A clipped "The opposing" puts their stat change on our side: only the ones out there count.
    if (e.kind === 'boost') {
      if (e.them) e.mons.forEach(implyIn);
      e.mons = e.mons.filter((m) => field[e.them].has(m));
      if (!e.mons.length) return;
    }
    const { exact } = e;
    // One message read two ways in a row ("Fice Fang", then "Fire Fang"): the exact read is the move.
    const prev = events.at(-1);
    if (e.kind === 'move' && prev?.kind === 'move' && prev.them === e.them && prev.mon === e.mon && prev.move !== e.move && exact !== lastExact) {
      if (exact) {
        prev.move = e.move;
        last = JSON.stringify(prev);
        lastExact = true;
      }
      return;
    }
    if (e.kind === 'move') lastExact = !!exact;
    const key = JSON.stringify(e);
    // "Get ready to battle …" stays up for a few frames and the name reads a little differently each time.
    if (key === last || (e.kind === 'newbattle' && lastKind === 'newbattle') || (e.kind === 'result' && ended)) return;
    if (e.them && e.mon && ['move', 'protect', 'status', 'mega', 'ability', 'identify'].includes(e.kind)) implyIn(e.mon);
    last = key;
    lastKind = e.kind;
    if (e.kind === 'result') ended = true;
    // HP bars drain for a while, so a move's HP is the last reading before the next move.
    if (['move', 'wait', 'choose', 'in', 'out', 'result', 'newbattle', 'preview', 'residual'].includes(e.kind) && !e.implied) flushHp();
    if (e.kind === 'residual') residual.set(`${e.them}:${e.mon}`, e.cause);
    // Team preview starts a battle too (in case "Get ready to battle" went by unread).
    if (e.kind === 'newbattle' || e.kind === 'preview') {
      ended = false;
      abilities.clear();
      flushed.clear();
      plates.length = 0;
      nicks.clear();
      unplaced.clear();
      field.true.clear();
      field.false.clear();
    }
    if (e.kind === 'in') e.mons.forEach((m) => field[e.them].add(m));
    if (e.kind === 'out') e.mons.forEach((m) => field[e.them].delete(m));
    if (e.kind === 'faint') {
      field[e.them].delete(e.mon);
      fainted.add(`${e.them}:${e.mon}`);
    }
    events.push(e);
  };
  // Their Pokémon that acts or loses HP without a switch-in message we caught (often their leads) is out there.
  // (implied: it doesn't end the move whose HP is being read.)
  const implyIn = (mon) => {
    if (!field.true.has(mon) && field.true.size < 2) add({ kind: 'in', them: true, mons: [mon], implied: true });
  };
  // Someone standing in front of the TV: one note per stretch of at least BLOCKED_FRAMES frames (a second or so),
  // a frame or two where they're not picked up doesn't end it.
  let blocked = 0;
  let clear = 0;
  return {
    events,
    nicks,
    get blocked() {
      return blocked >= BLOCKED_FRAMES;
    },
    // people: Vision's human boxes ([x, y, w, h, conf], 0–1 of the frame) from scripts/ocr.swift.
    push(frame, people = []) {
      if (people.some((p) => p[3] >= BLOCKING)) {
        clear = 0;
        if (++blocked === BLOCKED_FRAMES) add({ kind: 'blocked' });
      } else if (++clear >= BLOCKED_FRAMES) blocked = 0;
      const lines = frame.filter((l) => l.conf >= 0.5);
      for (const h of readHp(lines, names, plates, nicks)) {
        if (h.them && h.value < 100) implyIn(h.mon);
        if (field[h.them].has(h.mon)) {
          const k = `${h.them}:${h.mon}`;
          if (held.has(k)) continue;
          hp.set(k, h);
          reads.set(k, [...(reads.get(k) ?? []), h].slice(-6));
        }
      }
      for (const l of lines) {
        // An item or ability banner ("Arcanine's" over "Sitrus Berry"), ours on the left.
        const banner = l.text.trim().match(/^\W*(.+?)['’]s\W*$/i);
        const what = banner && lines.find((x) => x !== l && Math.abs(x.box[0] - l.box[0]) < 0.15 && x.box[1] > l.box[1] && x.box[1] - l.box[1] < 0.1);
        const ability = what && !closest(what.text, HUNG_ON) && closest(what.text, names.abilities ?? []);
        // An ability popup names its Pokémon even when the name can't be read: the one out on that side that can have
        // the ability, else (theirs) a garbled nickname, kept as one.
        let owner = banner && (resolveMon(banner[1], names, nicks) || (ability && holder(l.box[0] > 0.5, ability)));
        if (!owner && ability && l.box[0] > 0.5) {
          const nick = banner[1].replace(/[^A-Za-z0-9 .'-]/g, '').replace(/[ .'-]+$/, '').trim();
          if (nick.length >= 2 && NICK.test(nick)) {
            nicks.add(nick);
            owner = nick;
          }
        }
        if (owner) {
          const k = `${l.box[0] > 0.5}:${owner}`;
          if (ability) {
            add({ kind: 'ability', them: l.box[0] > 0.5, mon: owner, ability });
            continue;
          }
          // Focus Sash, Focus Band, Sturdy: it hung on at 1 HP (the bar is still draining while the banner shows).
          if (what && closest(what.text, HUNG_ON)) {
            const them = l.box[0] > 0.5;
            const h = them ? { mon: owner, them, value: 1, unit: '%' } : { mon: owner, them, value: 1, max: names.maxHp?.[owner], unit: 'hp' };
            if (them || h.max) {
              hp.set(k, h);
              reads.set(k, [h]);
              held.add(k);
            }
            continue;
          }
          if (!residual.has(k)) {
            flushHp();
            residual.set(k, 'item');
          }
          continue;
        }
        const e = readMessage(l.text, names, nicks);
        if (e) add(e);
      }
      if (choosing(lines)) add({ kind: 'choose' });
      const result = banner(lines);
      if (result) add({ kind: 'result', result });
    },
    // Events read some other way (the team preview, from the pictures).
    add,
    flush: flushHp,
  };
}

// Notes for the turn card, each { id, text, final, refs: [{ them, mon, nick }] } plus:
//   { ability } when an ability popup shows ("their salamence ability intimidate"); stat changes read as
//   "my garchomp stat atk-1", "their corviknight stat atk+1 def+1"; "camera blocked" ({ blocked: true }) when someone stands in front of the TV;
//   { result: 'win' | 'loss', forfeit } when the battle ends, { newBattle: true, opponent } when the next one is found,
//   { preview: [six species] } when team preview shows their team, { picks: [four ids] } when ours are locked in.
// Clues to who a nickname of theirs is: { identify: species } on "their sheik is absol" (its Mega Stone reacting) and on
// a Mega Evolution into a named Mega; a move's note has { move } and { effects: [{ them, mon, nick, eff }] } from
// "It's super effective on …" ('super' | 'extremely' | 'not').
// ids are stable (from the event's index; a double switch-in gives two). A move's note is final once a later move,
// switch or the move menu follows it; it ends the turn ('next') when the move menu comes back after moves.
export function notesFrom(events, nicks = new Set()) {
  const name = (m) => (nicks.has(m) ? m.toLowerCase().replace(/[^a-z0-9]/g, '') : m.toLowerCase());
  const who = (e, m, refs) => {
    refs.push({ them: e.them, mon: m, nick: nicks.has(m) });
    return `${e.them ? 'their' : 'my'} ${name(m)}`;
  };
  const notes = [];
  const note = (id, text, refs = [], extra = {}) => notes.push({ id, text, final: true, refs, ...extra });
  let lastMove = null;
  let moved = false;
  let forfeit = false;
  events.forEach((e, i) => {
    const id = i * 4;
    if (['move', 'in', 'out', 'wait', 'choose', 'newbattle', 'result', 'preview', 'picks'].includes(e.kind) && !e.implied) {
      if (lastMove) lastMove.final = true;
      lastMove = null;
    }
    const refs = [];
    if (e.kind === 'move') {
      lastMove = { id, text: `${who(e, e.mon, refs)} ${e.move.toLowerCase()}`, final: false, refs, move: e.move };
      notes.push(lastMove);
      moved = true;
    } else if (e.kind === 'info' && /effective$/.test(e.text) && lastMove) {
      // "It's super effective on the opposing Auru!": a clue to who a nickname is.
      lastMove.effects = [...(lastMove.effects ?? []), { them: e.them, mon: e.mon, nick: nicks.has(e.mon), eff: e.text.split(' ')[0] }];
    } else if (e.kind === 'identify') {
      if (nicks.has(e.mon)) note(id, `${who(e, e.mon, refs)} is ${e.species.toLowerCase()}`, refs, { identify: e.species });
    } else if (e.kind === 'hp' && e.cause) {
      // Burn, sand or an item, on its own: "their torkoal 63% sand".
      note(id, `${who(e, e.mon, refs)} ${e.value}${e.unit} ${e.cause}`, refs);
    } else if (e.kind === 'hp' || e.kind === 'protect') {
      const self = e.kind === 'protect' && lastMove?.refs[0].them === e.them && lastMove.refs[0].mon === e.mon;
      if (lastMove && !self) lastMove.text += ` ${who(e, e.mon, lastMove.refs)} ${e.kind === 'protect' ? 'protected' : `${e.value}${e.unit}`}`;
    } else if (e.kind === 'faint') note(id, `${who(e, e.mon, refs)} ko`, refs);
    else if (e.kind === 'crit') note(id, e.mon ? `${who(e, e.mon, refs)} crit` : 'crit', refs);
    else if (e.kind === 'mega') note(id, `${who(e, e.mon, refs)} mega`, refs, e.species && nicks.has(e.mon) ? { identify: e.species } : {});
    else if (e.kind === 'ability') note(id, `${who(e, e.mon, refs)} ability ${e.ability.toLowerCase()}`, refs, { ability: e.ability });
    else if (e.kind === 'status') note(id, `${who(e, e.mon, refs)} ${e.status ?? 'cured'}`, refs);
    else if (e.kind === 'boost' && e.stats.length) e.mons.forEach((m, k) => {
      const r = [];
      note(id + k, `${who(e, m, r)} stat ${e.stats.map((s) => `${s}${e.by > 0 ? '+' : ''}${e.by}`).join(' ')}`, r);
    });
    else if (e.kind === 'in' || e.kind === 'out') e.mons.forEach((m, k) => {
      const r = [];
      note(id + k, `${who(e, m, r)} ${e.kind}`, r);
    });
    else if (e.kind === 'weather' || e.kind === 'terrain') note(id, `${e.kind} ${e.value ?? 'none'}`);
    else if (e.kind === 'blocked') note(id, 'camera blocked', [], { blocked: true });
    else if (e.kind === 'forfeit') forfeit = true;
    else if (e.kind === 'result') note(id, e.result === 'win' ? 'won' : 'lost', [], { result: e.result, forfeit });
    else if (e.kind === 'newbattle') {
      note(id, 'new battle', [], { newBattle: true, opponent: e.opponent });
      moved = false;
      forfeit = false;
    } else if (e.kind === 'preview') {
      note(id, `their team ${e.mons.join(', ').toLowerCase()}`, [], { preview: e.mons, doubts: e.doubts ?? {} });
      moved = false;
      forfeit = false;
    }
    else if (e.kind === 'picks') note(id, `my four ${e.ids.join(', ')}`, [], { picks: e.ids });
    else if ((e.kind === 'wait' || e.kind === 'choose') && moved) {
      note(id, 'next');
      moved = false;
    }
  });
  return notes;
}
