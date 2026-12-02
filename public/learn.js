// Pure helpers for the Learn tab: type look-up and Speed-quiz scoring.
import { CHART, TYPES } from './battle.js';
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
 * Score a whole round by total absolute error (sum of per-Pokémon distance in Speed points). 0 is a perfect ladder.
 * Rows carry `diff` (guess − answer, > 0 = guessed too fast; against the shown Spe) to say which way each was off.
 */
export function scoreSpeedRound(mons, guess, mode = 'typical') {
  const rows = mons.map((m) => {
    const got = guess[m.name];
    const err = speedError(m, got, mode);
    return { name: m.name, got, target: m.target, bands: m.bands, err, diff: got == null ? null : got - m.target, ok: err === 0 };
  });
  const total = rows.reduce((s, r) => s + (r.err ?? 0), 0);
  return { rows, total, hit: rows.filter((r) => r.ok).length, perfect: total === 0 };
}
