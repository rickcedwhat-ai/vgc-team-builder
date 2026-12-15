// Matchup × pace matrix: rank lineup+strat picks from plan scores (pure; UI / agents both call this).
import { evaluateLineup } from './battle.js';

export const MATRIX_PACE_ORDER = ['neutral', 'anti-tw', 'anti-tr'];
export const MATRIX_VS_ORDER = ['general', 'water', 'fighting', 'fire-steel'];
export const MATRIX_VS = {
  general: { label: 'General', tip: 'No strong read — default sheet', types: null },
  water: { label: 'Water-heavy', tip: 'Two or more Water / Ice (Primarina, Gyarados, Archaludon, Froslass…)', types: ['Water', 'Ice'] },
  fighting: { label: 'Fighting-heavy', tip: 'Two or more Fighting (Lucario, Sneasler, Annihilape, Hawlucha…)', types: ['Fighting'] },
  'fire-steel': { label: 'Fire / Steel', tip: 'Fire and/or Steel threats (Arcanine, Charizard, Scizor, Kingambit, Aggron…)', types: ['Fire', 'Steel'] },
};
export const MATRIX_MAX_PICKS = 6;
export const MATRIX_POOL = 8;
export const TR_INJECT = 3;

const TONE_ORDER = { win: 0, even: 1, loss: 2 };

/** Strat pace → matrix column (Our TW / Our TR live under Neutral). */
export function stratColumn(pace) {
  if (pace === 'anti-tw' || pace === 'anti-tr') return pace;
  return 'neutral';
}

/** Strats that belong on this column; fall back to Neutral strats if the column has none. */
export function stratsForColumn(strats, column) {
  const list = strats || [];
  const match = list.filter((s) => stratColumn(s.pace) === column);
  return match.length ? match : list.filter((s) => stratColumn(s.pace) === 'neutral');
}

/** Favored / even / losing from an evaluatePlan / evaluateLineup result (same cutoffs as the Team overview chips). */
export function fitTone(fit) {
  if (!fit?.rows?.length) return null;
  const n = fit.rows.length;
  const open = fit.open;
  const answered = fit.answered;
  let tone = 'even';
  if (open === 0 && answered >= Math.ceil(n * 0.7)) tone = 'win';
  else if (open >= Math.ceil(n * 0.4) || answered < n * 0.5) tone = 'loss';
  return { tone, score: fit.score, open, answered, n, strong: fit.strong };
}

function trPct(s) {
  return s.moves?.find((m) => m.name === 'Trick Room')?.pct ?? 0;
}

/**
 * Species names for a matrix cell's threat pool.
 * Anti-TR injects the top Trick Room setters (20%+) so scores weight under TR.
 */
export function metaThreatNames(species, vs, { pace = 'neutral', pool = MATRIX_POOL, trInject = TR_INJECT } = {}) {
  const list = species || [];
  const tag = MATRIX_VS[vs] || MATRIX_VS.general;
  const want = (tag.types || []).map((t) => t.toLowerCase());
  const base = !want.length
    ? list.slice(0, pool)
    : list.filter((s) => (s.types || []).some((t) => want.includes(String(t).toLowerCase()))).slice(0, pool);
  const names = base.map((s) => s.name);
  if (pace !== 'anti-tr' || trInject <= 0) return names;
  const setters = list
    .filter((s) => trPct(s) >= 20)
    .sort((a, b) => trPct(b) - trPct(a) || (b.usage ?? 0) - (a.usage ?? 0))
    .slice(0, trInject)
    .map((s) => s.name);
  return [...new Set([...setters, ...names])].slice(0, pool + trInject);
}

function pickStrat(eligible, column, preferredId = null) {
  if (preferredId) {
    const pref = eligible.find((s) => s.id === preferredId);
    if (pref) return pref;
  }
  const exact = eligible.find((s) => s.pace === column);
  return exact || eligible[0] || null;
}

/**
 * Rank every lineup for one cell; attach a strat from that column.
 * formsOf(lineup) → [{ base, mega }] for evaluateLineup (or null to skip).
 * preferStrat: optional Map lineupId → stratId to keep a prior pairing when still eligible.
 */
export function rankCellPicks({
  lineups, strats, formsOf, opps, pace, maxPicks = MATRIX_MAX_PICKS, ctx = { doubles: false }, preferStrat = null,
} = {}) {
  const eligible = stratsForColumn(strats, pace);
  if (!eligible.length || !opps?.length) return [];
  const ranked = [];
  for (const lu of lineups || []) {
    const forms = formsOf?.(lu);
    if (!forms || forms.length < 2) continue;
    const fit = evaluateLineup(forms, opps, ctx);
    const tone = fitTone(fit);
    if (!tone) continue;
    const strat = pickStrat(eligible, pace, preferStrat?.get?.(lu.id) ?? null);
    if (!strat) continue;
    ranked.push({
      lineupId: lu.id,
      stratId: strat.id,
      score: tone.score,
      tone: tone.tone,
      open: tone.open,
      answered: tone.answered,
      strong: tone.strong,
    });
  }
  ranked.sort((a, b) => (TONE_ORDER[a.tone] ?? 9) - (TONE_ORDER[b.tone] ?? 9)
    || b.score - a.score
    || a.open - b.open
    || b.strong - a.strong
    || a.lineupId.localeCompare(b.lineupId));
  return ranked.slice(0, maxPicks);
}

/**
 * Rebuild the whole matrix: every pace × vs cell, picks best-first.
 * opponentsFor(vs, pace) → their fighters for that cell.
 */
export function buildMatrix({
  lineups, strats, formsOf, opponentsFor,
  paces = MATRIX_PACE_ORDER, vsTags = MATRIX_VS_ORDER,
  maxPicks = MATRIX_MAX_PICKS, ctx = { doubles: false }, prefer = null,
} = {}) {
  const cells = [];
  for (const vs of vsTags) {
    for (const pace of paces) {
      const opps = opponentsFor?.(vs, pace) || [];
      const preferStrat = prefer?.get?.(`${pace}|${vs}`) ?? null;
      const ranked = rankCellPicks({
        lineups, strats, formsOf, opps, pace, maxPicks, ctx, preferStrat,
      });
      const picks = ranked.map(({ lineupId, stratId }) => ({ lineupId, stratId }));
      if (picks.length) cells.push({ pace, vs, picks });
    }
  }
  return cells;
}

/** True when two matrices list the same picks in the same order per cell. */
export function matrixEqual(a, b) {
  if ((a?.length ?? 0) !== (b?.length ?? 0)) return false;
  const key = (c) => `${c.pace}|${c.vs}`;
  const map = new Map((b || []).map((c) => [key(c), c]));
  for (const c of a || []) {
    const o = map.get(key(c));
    if (!o || (o.picks?.length ?? 0) !== (c.picks?.length ?? 0)) return false;
    if (!c.picks.every((p, i) => p.lineupId === o.picks[i].lineupId && p.stratId === o.picks[i].stratId)) return false;
  }
  return true;
}

// Keep an active pick by identity when pruning shifts it to an earlier slot.
export function prunedMatrix({ matrix, activePick, lineups, strats }) {
  const validLineups = new Set(lineups.map((l) => l.id));
  const validStrats = new Set(strats.map((s) => s.id));
  let selection = null;
  const cells = matrix.map((cell) => {
    const picks = (cell.picks ?? []).filter((p) => validLineups.has(p.lineupId) && validStrats.has(p.stratId)).slice(0, MATRIX_MAX_PICKS);
    if (activePick && cell.pace === activePick.pace && cell.vs === activePick.vs) {
      const i = picks.indexOf(cell.picks?.[activePick.i]);
      if (i >= 0) selection = { ...activePick, i };
    }
    return { ...cell, picks };
  });
  return { matrix: cells.filter((cell) => cell.picks.length), activePick: selection };
}
