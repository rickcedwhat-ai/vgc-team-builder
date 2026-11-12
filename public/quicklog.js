// Quick battle notes -> actions. Pure functions; the Battle page applies the result.
// "glim toxic spikes, sylv protect, whim moonblast sylv 40, ttar rock slide arc 54 sylv ko, aero in for glim, next"
//
// mons: [{ tag, side: 'you' | 'them', names: [species, nickname...], field: bool, moves: [move names] }]
// A clause becomes one of:
//   { kind: 'move', by, move, known, target, hp: [{ tag, value, unit: 'pct' | 'raw' | null, drop }], miss, spread? }
//   { kind: 'in', tag, out }   { kind: 'out', tag }   { kind: 'faint', tag }   { kind: 'status', tag, status }
//   { kind: 'hp', tag, hp: [...], cause? ('sand' | 'burn' | 'poison' | 'item': not a move's damage) }   { kind: 'mega', tag }   { kind: 'plan' } (use the suggested moves)   { kind: 'end' }
//   { kind: 'weather' | 'terrain', value } (value null = it ended)   { kind: 'crit', tag? } (the last move crit it, or its target)
//   { kind: 'ability', tag, ability } (an ability popup)   { kind: 'boost', tag, boosts: { atk: 1, … } } (stat stages up or down)
// or { error } when it can't be read. Every clause keeps its source text.

export const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

const MOVE_ALIASES = { eq: 'Earthquake', tw: 'Tailwind', tbolt: 'Thunderbolt' };
const SIDE = { my: 'you', our: 'you', mine: 'you', their: 'them', theirs: 'them', opp: 'them', opposing: 'them', foe: 'them', foes: 'them', enemy: 'them' };
const FILLER = new Set(['used', 'uses', 'use', 'on', 'onto', 'into', 'at', 'with', 'to', 'the', 'and', 'hit', 'hits', 'vs', 'a', 'left', 'now', 'both', 'all', 'crit', 'crits', 'is', 'was', 'got', 'gets', 'goes']);
const IN = new Set(['in', 'comes', 'came', 'switch', 'switches', 'switched', 'send', 'sends', 'sent']);
const OUT = new Set(['out', 'back', 'leaves', 'recalled']);
const KO = new Set(['ko', 'kod', 'koed', 'faint', 'fainted', 'faints', 'dead', 'dies', 'died', 'down', 'x']);
const CRIT = new Set(['crit', 'crits', 'critted', 'critical']);
const MISS = new Set(['miss', 'missed', 'misses', 'protected', 'blocked', 'failed', 'fails', 'fail', 'immune']);
const STATUS = {
  brn: 'brn', burn: 'brn', burned: 'brn', burnt: 'brn', par: 'par', para: 'par', paralyzed: 'par', paralysed: 'par', paralysis: 'par',
  psn: 'psn', poison: 'psn', poisoned: 'psn', tox: 'tox', badly: 'tox', slp: 'slp', sleep: 'slp', asleep: 'slp', frz: 'frz', frozen: 'frz',
  cured: null, cure: null, healthy: null,
};
const CAUSE = { sand: 'sand', sandstorm: 'sand', burn: 'burn', poison: 'poison', item: 'item', leftovers: 'item', lefties: 'item', berry: 'item', sitrus: 'item' };
const END = new Set(['end', 'next', 'endturn', 'nextturn']);
const PLAN = new Set(['sug', 'suggested', 'plan', 'usual']);
const MEGA = new Set(['mega', 'megas', 'evo', 'evolves', 'evolved', 'megaevolves', 'megaevolved']);
const NUM = /^(-)?(\d+(?:\.\d+)?)(%|hp)?$/;
const OFF = { none: null, off: null, gone: null, clear: null, ended: null };
const FIELD = {
  weather: { sun: 'sun', sunny: 'sun', rain: 'rain', sand: 'sand', sandstorm: 'sand', snow: 'snow', hail: 'snow', ...OFF },
  terrain: { electric: 'electric', grassy: 'grassy', grass: 'grassy', psychic: 'psychic', misty: 'misty', ...OFF },
};

const isSubseq = (q, n) => {
  let j = 0;
  for (const c of n) if (c === q[j]) j++;
  return j === q.length;
};

// How well a typed fragment matches a name: exact > initials ("rs" Rock Slide) > prefix > substring > in-order letters ("ttar").
export function matchScore(q, name) {
  const n = norm(name);
  if (!q || !n) return 0;
  if (n === q) return 100;
  const initials = String(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => w[0]).join('');
  if (initials.length > 1 && initials === q) return 90;
  if (q.length >= 2 && n.startsWith(q)) return 80 + Math.min(q.length, 9);
  if (q.length >= 3 && n.includes(q)) return 60;
  if (q.length >= 3 && q[0] === n[0] && isSubseq(q, n)) return 45;
  return 0;
}

export function splitClauses(text) {
  return String(text).split(/[,;\n]+|\.(?=\s|$)|\s+then\s+/i).map((s) => s.trim()).filter(Boolean);
}

const tokenize = (text) => text.toLowerCase().replace(/[’']/g, '').replace(/[!?()]/g, ' ').split(/\s+/).filter(Boolean);

// Pokémon at tokens[i] (one or two words). Returns the best name matches (ties kept, ones on the field first) and how many tokens they used.
function matchMon(tokens, i, mons, side) {
  let best = [];
  let bestScore = 0;
  let used = 0;
  for (const len of [1, 2]) {
    if (i + len > tokens.length) break;
    const words = tokens.slice(i, i + len);
    if (words.some((w) => NUM.test(w) || FILLER.has(w) || SIDE[w])) break;
    const q = norm(words.join(''));
    for (const m of mons) {
      if (side && m.side !== side) continue;
      const s = Math.max(0, ...m.names.map((n) => matchScore(q, n)));
      if (s < 45) continue;
      const score = s + len;
      if (score > bestScore) {
        best = [m];
        bestScore = score;
        used = len;
      } else if (score === bestScore && len === used) best.push(m);
    }
  }
  best.sort((a, c) => c.field - a.field);
  return best.length ? { mons: best, len: used, score: bestScore } : null;
}

// A move at tokens[i] (up to three words) from the Pokémon's move list.
function matchMove(tokens, i, moves) {
  let best = null;
  for (let len = 1; len <= 3 && i + len <= tokens.length; len++) {
    const words = tokens.slice(i, i + len);
    if (words.some((w) => NUM.test(w))) break;
    const q = norm(words.join(''));
    const alias = MOVE_ALIASES[q];
    for (const mv of moves) {
      const s = alias && norm(alias) === norm(mv) ? 95 : matchScore(q, mv);
      if (s < 45) continue;
      const score = s + len;
      if (!best || score > best.score) best = { move: mv, score, len };
    }
  }
  return best;
}

const titleCase = (words) => words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function readHp(tok) {
  if (KO.has(tok)) return { value: 0, unit: 'pct', drop: false };
  const m = tok.match(NUM);
  if (!m) return null;
  return { value: Number(m[2]), unit: m[3] === '%' ? 'pct' : m[3] === 'hp' ? 'raw' : null, drop: !!m[1] };
}

export function parseClause(text, live) {
  const tokens = tokenize(text);
  const fail = (error) => ({ text, error });
  if (!tokens.length) return fail('Empty');
  if (END.has(tokens[0]) || (tokens[0] === 'end' && tokens[1] === 'turn')) return { text, kind: 'end' };
  if (tokens.length === 1 && PLAN.has(tokens[0])) return { text, kind: 'plan' };
  if (tokens.length === 1 && CRIT.has(tokens[0])) return { text, kind: 'crit' };
  // "weather sand", "terrain psychic", "psychic terrain", "terrain none"
  if (tokens.length === 2) {
    const [a, c] = FIELD[tokens[0]] ? tokens : [tokens[1], tokens[0]];
    if (FIELD[a] && c in FIELD[a]) return { text, kind: a, value: FIELD[a][c] };
  }

  let i = 0;
  let side = null;
  const mon = (want = side) => {
    while (i < tokens.length && (FILLER.has(tokens[i]) || SIDE[tokens[i]])) {
      if (SIDE[tokens[i]]) want = SIDE[tokens[i]];
      i++;
    }
    const m = matchMon(tokens, i, live, want);
    if (!m) return null;
    i += m.len;
    return m;
  };

  // "in aero", "switch aero for glim", "send in aero"
  if (IN.has(tokens[0])) {
    i = 1;
    if (tokens[i] === 'in') i++;
    const m = mon();
    if (!m) return fail(`Who comes in? "${tokens.slice(1).join(' ')}"`);
    const out = tokens[i] === 'for' ? (i++, mon(m.mons[0].side)) : null;
    return { text, kind: 'in', tag: m.mons[0].tag, out: out?.mons[0].tag ?? null };
  }

  while (SIDE[tokens[i]]) side = SIDE[tokens[i++]];
  const actor = mon();
  if (!actor) return fail(`Who's "${tokens[i] ?? tokens[0]}"? Start with a Pokémon.`);
  let who = actor.mons[0];
  // Same name match (a mirror, or two "gar…"): the one that knows the move wins, else the one on the field, else theirs.
  if (actor.mons.length > 1) {
    const ranked = actor.mons.map((m) => ({ m, s: matchMove(tokens, i, m.moves)?.score ?? 0 }))
      .sort((a, c) => c.s - a.s || c.m.field - a.m.field || (c.m.side === 'them') - (a.m.side === 'them'));
    who = ranked[0].m;
  }
  const ambiguous = actor.mons.length > 1;
  if (tokens.length === i + 1 && CRIT.has(tokens[i])) return { text, kind: 'crit', tag: who.tag, ambiguous };
  const rest = tokens.slice(i).filter((t) => !FILLER.has(t));
  const next = rest[0];
  if (next === undefined) return fail(`What did ${who.names[0]} do?`);

  if (IN.has(next) || next === 'for') {
    while (IN.has(tokens[i]) || FILLER.has(tokens[i])) i++;
    const out = tokens[i] === 'for' ? (i++, mon(who.side)) : null;
    return { text, kind: 'in', tag: who.tag, out: out?.mons[0].tag ?? null, ambiguous };
  }
  if (OUT.has(next)) return { text, kind: 'out', tag: who.tag, ambiguous };
  if (rest.every((t) => MEGA.has(t))) return { text, kind: 'mega', tag: who.tag, ambiguous };
  // "salamence ability intimidate": the game showed its ability.
  if (next === 'ability' && rest.length > 1) return { text, kind: 'ability', tag: who.tag, ability: titleCase(rest.slice(1)), ambiguous };
  // "corviknight stat atk+1 def+1": its stats went up or down.
  if (next === 'stat' && rest.length > 1) {
    const boosts = {};
    for (const t of rest.slice(1)) {
      const m = t.match(/^(atk|def|spa|spd|spe)([+-]\d)$/);
      if (m) boosts[m[1]] = (boosts[m[1]] ?? 0) + Number(m[2]);
    }
    return { text, kind: 'boost', tag: who.tag, boosts, ambiguous };
  }
  if (rest.length === 1) {
    if (KO.has(next)) return { text, kind: 'faint', tag: who.tag, ambiguous };
    if (next in STATUS) return { text, kind: 'status', tag: who.tag, status: STATUS[next], ambiguous };
    if (readHp(next)) return { text, kind: 'hp', tag: who.tag, hp: [{ tag: who.tag, ...readHp(next) }], ambiguous };
  }
  // Not from a move: "torkoal 63% sand", "arc 150hp item" (Leftovers, a berry).
  if (rest.length === 2 && readHp(rest[0]) && CAUSE[rest[1]]) return { text, kind: 'hp', tag: who.tag, hp: [{ tag: who.tag, ...readHp(rest[0]) }], cause: CAUSE[rest[1]], ambiguous };

  // A move, then targets and HP: "moonblast sylv 40", "rock slide arc 54 sylv ko", "hyper voice -60 -45".
  const found = matchMove(tokens, i, who.moves);
  let move;
  let known = true;
  if (found) {
    move = found.move;
    i += found.len;
  } else {
    const words = [];
    while (i < tokens.length && !readHp(tokens[i]) && !MISS.has(tokens[i]) && !SIDE[tokens[i]] && !matchMon(tokens, i, live.filter((m) => m.field), null)) words.push(tokens[i++]);
    if (!words.length) return fail(`What move did ${who.names[0]} use?`);
    move = titleCase(words);
    known = false;
  }
  const foe = who.side === 'you' ? 'them' : 'you';
  let target = null;
  let current = null;
  let miss = false;
  const hp = [];
  const unread = [];
  while (i < tokens.length) {
    const t = tokens[i];
    if (FILLER.has(t)) { i++; continue; }
    if (MISS.has(t)) { miss = true; i++; continue; }
    const h = readHp(t);
    if (h) {
      hp.push({ tag: (current ?? target)?.tag ?? null, ...h });
      current = null;
      i++;
      continue;
    }
    let want = null;
    while (SIDE[tokens[i]]) want = SIDE[tokens[i++]];
    const m = matchMon(tokens, i, live, want);
    if (m) {
      // Same name on both sides: a target is usually on the field, on the other side.
      const pick = m.mons.find((x) => x.side === foe && x.field) ?? m.mons.find((x) => x.field) ?? m.mons.find((x) => x.side === foe) ?? m.mons[0];
      i += m.len;
      // Its own HP (recoil, Rough Skin) isn't its target, whichever order the HP came in.
      if (!target && pick.tag !== who.tag) target = pick;
      current = pick;
      continue;
    }
    unread.push(t);
    i++;
  }
  const out = { text, kind: 'move', by: who.tag, move, known, target: target?.tag ?? null, hp, miss, ambiguous };
  // HP on two Pokémon besides the user: it hit both (a spread move, even one we don't know).
  if (new Set(hp.map((h) => h.tag).filter((t) => t && t !== who.tag)).size > 1) out.spread = true;
  if (unread.length) out.unread = unread.join(' ');
  return out;
}

export const parseTurnText = (text, mons) => splitClauses(text).map((c) => parseClause(c, mons));
