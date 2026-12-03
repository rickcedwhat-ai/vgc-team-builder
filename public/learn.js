// Pure helpers for the Learn tab: type look-up and Speed-quiz scoring.
import { CHART, TYPES, effectiveness } from './battle.js';
import { TYPE_NOTES } from './typenotes.js';

/**
 * What a type hits, and what hits it (single type).
 * offense: types it does 2x / 0.5x / 0x to. defense: types that do 2x / 0.5x / 0x to it.
 */
export function typeMatchups(type) {
  const off = CHART[type] ?? {};
  const offense = { se: [...(off.se ?? [])], nve: [...(off.nve ?? [])], immune: [...(off.immune ?? [])] };
  const defense = { weak: [], resist: [], immune: [] };
  for (const atk of TYPES) {
    const row = CHART[atk];
    if (row.immune?.includes(type)) defense.immune.push(atk);
    else if (row.se?.includes(type)) defense.weak.push(atk);
    else if (row.nve?.includes(type)) defense.resist.push(atk);
  }
  return { offense, defense };
}

const ROW_ORDER = ['weak', 'even', 'resist']; // how hard THEY hit me: hard (2×+), normal, weak (½× or less, 0× included)
const COL_ORDER = ['resist', 'even', 'strong']; // how hard I hit THEM: weak (½× or 0×), normal, hard (2×)

const FRACTION = { 0.5: '½×', 0.25: '¼×', 0.125: '⅛×' };
// Anything other than ½× / 1× / 2× gets a badge so the cell stays three-way: 4×, ¼×, 0× (and 8×, ⅛× with three types).
const oddBadge = (m) => (m === 0 ? '0×' : m > 2 ? `${m}×` : m < 0.5 ? FRACTION[m] : null);

/**
 * The one-picture matchup grid for one to three types (a Pokémon's typing, or a move that adds a type).
 * Every one of the 18 types lands in exactly one cell:
 *   row = what it does to me with its own type (its single type into my combined typing): weak = they hit me hard
 *         (2× or more), even, resist = they hit me weakly (½× or less, immunity too)
 *   col = what I do to it with my best type (STAB into its single type): resist = I hit weakly (½× or 0×), even,
 *         strong = I hit hard (2×)
 * Each entry carries `badge` (their hit on me when it isn't ½× / 1× / 2×: 4×, ¼×, 0×) and `offBadge` (0× when I can't
 * hit it at all). `tone` says how good the cell is for me: great / good / mid / trade / bad / awful.
 */
export function typeGrid(types) {
  const mine = [...new Set(types)].filter((t) => CHART[t]).slice(0, 3);
  const cells = {};
  for (const r of ROW_ORDER) cells[r] = Object.fromEntries(COL_ORDER.map((c) => [c, []]));
  for (const t of TYPES) {
    const into = effectiveness(t, mine); // them → me
    const row = into > 1 ? 'weak' : into < 1 ? 'resist' : 'even';
    const out = Math.max(...mine.map((m) => effectiveness(m, [t]))); // me → them, best of my types
    const col = out > 1 ? 'strong' : out < 1 ? 'resist' : 'even';
    cells[row][col].push({ type: t, badge: oddBadge(into), offBadge: out === 0 ? '0×' : null });
  }
  const tone = (row, col) => {
    const off = col === 'strong' ? 1 : col === 'even' ? 0 : -1;
    const def = row === 'weak' ? -1 : row === 'even' ? 0 : 1;
    const s = off + def;
    if (s >= 2) return 'great';
    if (s === 1) return 'good';
    if (s === 0) return off === 0 ? 'mid' : 'trade';
    return s === -1 ? 'bad' : 'awful';
  };
  return { types: mine, cells, tone, rows: ROW_ORDER, cols: COL_ORDER };
}

/** The memory hook for attacker → defender, or '' when the pair is neutral. */
export const typeNote = (atk, def) => TYPE_NOTES[atk]?.[def] ?? '';

/**
 * How far a guessed Speed is from the answer. 'typical': distance to the shown Spe. 'any': distance to the nearest of
 * the Pokémon's slow / typical / fast Speeds (0 when it matches any).
 * mon: { target, bands: { slow, typical, fast } }
 */
export function speedError(mon, spe, mode = 'typical') {
  if (spe == null) return null;
  if (mode === 'any') {
    const b = mon.bands ?? {};
    return Math.min(...[b.slow, b.typical, b.fast].filter((v) => v != null).map((v) => Math.abs(spe - v)));
  }
  return Math.abs(spe - mon.target);
}

/**
 * Order score: how well the placed ranking matches the true one. A pair of Pokémon is right when the one placed
 * faster really is faster (in 'any' mode also when both are on a Spe that's common for them). `inPlace` counts Pokémon
 * whose rank among the six is exactly right (or whose Spe is acceptable).
 */
export function orderScore(rows, mode = 'typical') {
  const placed = rows.filter((r) => r.got != null);
  let pairsRight = 0;
  let pairsTotal = 0;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i];
      const b = placed[j];
      pairsTotal++;
      const same = Math.sign(a.got - b.got) === Math.sign(a.target - b.target);
      if (same || (mode === 'any' && a.ok && b.ok)) pairsRight++;
    }
  }
  const rank = (key) => {
    const order = [...placed].sort((x, y) => y[key] - x[key]).map((r) => r.name);
    return (name) => order.indexOf(name);
  };
  const guessRank = rank('got');
  const trueRank = rank('target');
  const inPlace = placed.filter((r) => guessRank(r.name) === trueRank(r.name) || r.ok).length;
  return { pairsRight, pairsTotal, inPlace, ordered: pairsTotal > 0 && pairsRight === pairsTotal };
}

/**
 * Score a whole round on two things: order (did the ladder come out in the right order) and total absolute error
 * (sum of per-Pokémon distance in Speed points; 0 is perfect). Rows carry `diff` (guess − answer, > 0 = guessed too
 * fast; against the shown Spe) to say which way each was off.
 */
export function scoreSpeedRound(mons, guess, mode = 'typical') {
  const rows = mons.map((m) => {
    const got = guess[m.name];
    const err = speedError(m, got, mode);
    return { name: m.name, got, target: m.target, bands: m.bands, err, diff: got == null ? null : got - m.target, ok: err === 0 };
  });
  const total = rows.reduce((s, r) => s + (r.err ?? 0), 0);
  return { rows, total, hit: rows.filter((r) => r.ok).length, perfect: total === 0, order: orderScore(rows, mode) };
}

export const fmtMult = (m) => (m === 0 ? '0×' : FRACTION[m] ?? `${m}×`);

/**
 * One reason per icon of the Types grid, for the popover. The cell says how hard it hits me (`into`, its type into my
 * combined typing) and how hard I hit it (`out`, my best type into it). The reason is the most striking single pair
 * that agrees with the cell's direction, with a tie going to my own hit ("rock doesn't burn"). A 4× / ¼× / 0× against
 * me is what the icon's badge shows, so the reason leans to that side. `also` names the other typings of mine with the
 * same relation. `pick` is null when it's neutral both ways.
 */
export function typeWhy(picked, x) {
  const mine = [...new Set(picked)].filter((t) => CHART[t]).slice(0, 3);
  const into = effectiveness(x, mine);
  const out = Math.max(...mine.map((m) => effectiveness(m, [x])));
  const weight = (m) => (m === 0 ? 4 : Math.abs(Math.log2(m)));
  const agrees = (m, total) => (total > 1 ? m > 1 : total < 1 ? m < 1 : false);
  const oddInto = into === 0 || into > 2 || into < 0.5;
  const cands = [];
  mine.forEach((p, i) => {
    const mDef = effectiveness(x, [p]);
    if (agrees(mDef, into) && typeNote(x, p)) {
      cands.push({ side: 'def', atk: x, def: p, other: p, mult: mDef, w: weight(mDef) + (oddInto ? 2 : 0), i });
    }
    const mOff = effectiveness(p, [x]);
    if (mOff === out && agrees(mOff, out) && typeNote(p, x)) {
      cands.push({ side: 'off', atk: p, def: x, other: p, mult: mOff, w: weight(mOff), i });
    }
  });
  cands.sort((a, b) => b.w - a.w || (a.side === b.side ? a.i - b.i : a.side === 'off' ? -1 : 1));
  const top = cands[0];
  const pick = top
    ? {
        atk: top.atk,
        def: top.def,
        mult: fmtMult(top.mult),
        note: typeNote(top.atk, top.def),
        side: top.side,
        also: cands.filter((c) => c !== top && c.side === top.side && c.mult === top.mult).map((c) => c.other),
      }
    : null;
  return { into: fmtMult(into), out: fmtMult(out), pick };
}
