import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stratColumn, stratsForColumn, fitTone, metaThreatNames, rankCellPicks, buildMatrix, matrixEqual,
  MATRIX_PACE_ORDER, MATRIX_VS_ORDER,
} from '../public/matrix.js';
import { calcStats, WEATHER_ABILITIES, evaluateLineup } from '../public/battle.js';
import { meta, roster } from './fixtures.mjs';

test('stratColumn: tw/tr fold into Neutral; anti-* keep their column', () => {
  assert.equal(stratColumn('neutral'), 'neutral');
  assert.equal(stratColumn('tw'), 'neutral');
  assert.equal(stratColumn('tr'), 'neutral');
  assert.equal(stratColumn('anti-tw'), 'anti-tw');
  assert.equal(stratColumn('anti-tr'), 'anti-tr');
});

test('stratsForColumn: falls back to Neutral when a column has no strat', () => {
  const strats = [
    { id: 'tw-go', pace: 'tw' },
    { id: 'hit', pace: 'neutral' },
  ];
  assert.deepEqual(stratsForColumn(strats, 'neutral').map((s) => s.id), ['tw-go', 'hit']);
  assert.deepEqual(stratsForColumn(strats, 'anti-tr').map((s) => s.id), ['tw-go', 'hit']);
  assert.deepEqual(
    stratsForColumn([...strats, { id: 'break', pace: 'anti-tr' }], 'anti-tr').map((s) => s.id),
    ['break'],
  );
});

test('fitTone: same cutoffs as Team overview chips', () => {
  const rows = (n) => Array.from({ length: n }, () => ({}));
  assert.equal(fitTone({ rows: rows(8), open: 0, answered: 6, score: 10, strong: 3 }).tone, 'win');
  assert.equal(fitTone({ rows: rows(8), open: 0, answered: 5, score: 10, strong: 2 }).tone, 'even');
  assert.equal(fitTone({ rows: rows(8), open: 4, answered: 4, score: 1, strong: 0 }).tone, 'loss');
  assert.equal(fitTone({ rows: rows(8), open: 1, answered: 3, score: 1, strong: 0 }).tone, 'loss');
  assert.equal(fitTone(null), null);
});

test('metaThreatNames: Anti-TR injects Trick Room setters ahead of the matchup pool', () => {
  const general = metaThreatNames(meta.species, 'general', { pace: 'neutral', pool: 8 });
  assert.equal(general.length, 8);
  assert.ok(!general.includes('Farigiraf') || meta.species.slice(0, 8).some((s) => s.name === 'Farigiraf'));

  const anti = metaThreatNames(meta.species, 'general', { pace: 'anti-tr', pool: 8, trInject: 3 });
  assert.ok(anti.includes('Farigiraf'), 'top TR setter should be injected');
  assert.ok(anti.length > general.length || anti[0] === 'Farigiraf');

  const water = metaThreatNames(meta.species, 'water', { pace: 'neutral', pool: 8 });
  assert.ok(water.every((name) => {
    const s = meta.species.find((x) => x.name === name);
    return (s.types || []).some((t) => ['Water', 'Ice'].includes(t));
  }));
});

// --- fighters from live roster + meta (mirrors the app enough for ranking tests) ---
const moveMap = new Map();
for (const s of meta.species) {
  for (const mv of s.moves || []) {
    if (!moveMap.has(mv.name)) moveMap.set(mv.name, mv);
  }
}
for (const [name, extra] of Object.entries({
  Tailwind: { type: 'Flying', cat: 'Status', power: null, priority: 0 },
  Protect: { type: 'Normal', cat: 'Status', power: null, priority: 4 },
  'Helping Hand': { type: 'Normal', cat: 'Status', power: null, priority: 5 },
  Yawn: { type: 'Normal', cat: 'Status', power: null },
  Roar: { type: 'Normal', cat: 'Status', power: null, priority: -6 },
  Endeavor: { type: 'Normal', cat: 'Physical', power: null },
  Reflect: { type: 'Psychic', cat: 'Status', power: null },
  'Giga Drain': { type: 'Grass', cat: 'Special', power: 75 },
  'Dual Wingbeat': { type: 'Flying', cat: 'Physical', power: 40, hits: 2 },
  'Make It Rain': { type: 'Steel', cat: 'Special', power: 120, spread: true },
  'Scorching Sands': { type: 'Ground', cat: 'Special', power: 70 },
  'Heat Wave': { type: 'Fire', cat: 'Special', power: 95, spread: true },
  Flamethrower: { type: 'Fire', cat: 'Special', power: 90 },
  'Hyper Voice': { type: 'Normal', cat: 'Special', power: 90, spread: true },
  Waterfall: { type: 'Water', cat: 'Physical', power: 80 },
  'Lash Out': { type: 'Dark', cat: 'Physical', power: 75 },
  'Ice Fang': { type: 'Ice', cat: 'Physical', power: 65 },
  'Shadow Ball': { type: 'Ghost', cat: 'Special', power: 80 },
})) {
  if (!moveMap.has(name)) moveMap.set(name, { name, ...extra });
}

function moveOf(name) {
  const mv = moveMap.get(name);
  if (!mv) return { name, type: 'Normal', cls: 'status', power: null, priority: 0 };
  return {
    name,
    type: mv.type,
    cls: (mv.cat || 'Status').toLowerCase(),
    power: mv.power ?? null,
    priority: mv.priority ?? 0,
    spread: !!mv.spread,
    hits: mv.hits,
  };
}

function ours(id) {
  const p = roster.pokemon.find((x) => x.id === id);
  const b = p.current;
  const stone = !!b.item && b.item !== 'Eviolite' && /ite( [XYZ])?$/.test(b.item);
  const form1 = (p.megas ?? []).find((m) => m.stone === b.item) ?? p.mega;
  const mega = form1 && stone ? form1 : null;
  const ability = mega?.ability ?? b.ability;
  const fighter = {
    name: p.species,
    types: (mega?.types ?? p.types).filter(Boolean),
    ability,
    item: b.item,
    stats: calcStats(mega?.baseStats ?? p.baseStats, b.statPoints, b.nature),
    endure: b.item === 'Focus Sash' || ability === 'Sturdy',
    weather: WEATHER_ABILITIES[ability] ?? null,
    moves: b.moves.filter(Boolean).map(moveOf),
  };
  const base = {
    ...fighter,
    types: p.types.filter(Boolean),
    ability: b.ability,
    stats: calcStats(p.baseStats, b.statPoints, b.nature),
    weather: WEATHER_ABILITIES[b.ability] ?? null,
  };
  return { base, mega: mega ? fighter : null };
}

function theirs(name) {
  const m = meta.species.find((s) => s.name === name);
  const top = [...(m.megas || [])].sort((a, c) => c.pct - a.pct)[0] ?? null;
  const mega = top?.pct >= 50 ? top : null;
  const ability = mega?.ability ?? (m.abilities[0]?.pct >= 50 ? m.abilities[0].name : null);
  const held = (m.items || []).find((i) => !(m.megas?.length && /ite( [XYZ])?$/.test(i.name)));
  const item = mega ? null : held?.pct >= 50 ? held.name : null;
  return {
    name,
    types: mega?.types ?? m.types,
    ability,
    item,
    stats: mega?.stats ?? m.stats,
    endure: item === 'Focus Sash' || ability === 'Sturdy',
    weather: WEATHER_ABILITIES[ability] ?? null,
    lead: m.lead,
    moves: (m.moves || []).filter((mv, i) => i < 4 || mv.pct >= 20).map((mv) => ({
      name: mv.name, type: mv.type, cls: mv.cat.toLowerCase(), power: mv.power,
      priority: mv.priority ?? 0, spread: !!mv.spread, hits: mv.hits, pct: mv.pct,
    })),
  };
}

const teamLineups = () => roster.team.lineups.map((l) => ({ ...l, slots: [...l.slots] }));
const teamStrats = () => roster.team.strats.map((s) => ({ ...s }));

test('rankCellPicks: orders by tone then score; attaches a column strat', () => {
  const lineups = teamLineups();
  const strats = teamStrats();
  const opps = metaThreatNames(meta.species, 'fighting', { pace: 'neutral' }).map(theirs);
  const ranked = rankCellPicks({
    lineups,
    strats,
    formsOf: (lu) => lu.slots.map(ours),
    opps,
    pace: 'neutral',
    maxPicks: 3,
  });
  assert.ok(ranked.length >= 2);
  assert.ok(stratsForColumn(strats, 'neutral').some((s) => s.id === ranked[0].stratId));
  for (let i = 1; i < ranked.length; i++) {
    const a = ranked[i - 1];
    const b = ranked[i];
    const toneOk = ({ win: 0, even: 1, loss: 2 }[a.tone] ?? 9) <= ({ win: 0, even: 1, loss: 2 }[b.tone] ?? 9);
    assert.ok(toneOk);
    if (a.tone === b.tone) assert.ok(a.score >= b.score);
  }
});

test('rankCellPicks: swapping a lineup’s slots changes who ranks best into Water', () => {
  const strats = teamStrats();
  const opps = metaThreatNames(meta.species, 'water', { pace: 'neutral' }).map(theirs);
  const base = teamLineups();
  const before = rankCellPicks({
    lineups: base,
    strats,
    formsOf: (lu) => lu.slots.map(ours),
    opps,
    pace: 'neutral',
    maxPicks: 6,
  });
  assert.ok(before.length);

  // Drop Arc’s Fire answers from the Fire-Steel four → should fall vs Water vs the intact Fire-Steel.
  const broken = base.map((lu) => {
    if (lu.id !== 'fire-steel') return lu;
    return { ...lu, slots: lu.slots.map((id) => (id === 'arcanine' ? 'whimsicott' : id)) };
  });
  const after = rankCellPicks({
    lineups: broken,
    strats,
    formsOf: (lu) => lu.slots.map(ours),
    opps,
    pace: 'neutral',
    maxPicks: 6,
  });

  const scoreOf = (list, id) => list.find((x) => x.lineupId === id)?.score ?? -Infinity;
  assert.ok(
    scoreOf(after, 'fire-steel') < scoreOf(before, 'fire-steel'),
    'breaking Fire-Steel’s Arc should worsen its Water score',
  );
});

test('buildMatrix: one cell per pace × vs; Anti-TR uses a TR-weighted pool', () => {
  const lineups = teamLineups();
  const strats = teamStrats();
  const matrix = buildMatrix({
    lineups,
    strats,
    formsOf: (lu) => lu.slots.map(ours),
    opponentsFor: (vs, pace) => metaThreatNames(meta.species, vs, { pace }).map(theirs),
    maxPicks: 3,
  });
  assert.equal(matrix.length, MATRIX_PACE_ORDER.length * MATRIX_VS_ORDER.length);
  for (const pace of MATRIX_PACE_ORDER) {
    for (const vs of MATRIX_VS_ORDER) {
      const cell = matrix.find((c) => c.pace === pace && c.vs === vs);
      assert.ok(cell, `missing ${pace}/${vs}`);
      assert.ok(cell.picks.length >= 1 && cell.picks.length <= 3);
      assert.ok(cell.picks.every((p) => p.lineupId && p.stratId));
    }
  }
  const anti = matrix.find((c) => c.pace === 'anti-tr' && c.vs === 'general');
  const neutral = matrix.find((c) => c.pace === 'neutral' && c.vs === 'general');
  // Same fours can win both, but Anti-TR must still be filled from scores (not empty / hand-waved).
  assert.ok(anti.picks[0].lineupId);
  assert.ok(neutral.picks[0].lineupId);

  // Sanity: evaluateLineup under the anti-tr pool still runs for the top pick.
  const top = lineups.find((l) => l.id === anti.picks[0].lineupId);
  const fit = evaluateLineup(
    top.slots.map(ours),
    metaThreatNames(meta.species, 'general', { pace: 'anti-tr' }).map(theirs),
    { doubles: false },
  );
  assert.ok(fit.rows.length >= 8);
});

test('matrixEqual: order-sensitive', () => {
  const a = [{ pace: 'neutral', vs: 'general', picks: [{ lineupId: 'a', stratId: 's' }] }];
  const b = [{ pace: 'neutral', vs: 'general', picks: [{ lineupId: 'a', stratId: 's' }] }];
  const c = [{ pace: 'neutral', vs: 'general', picks: [{ lineupId: 'b', stratId: 's' }] }];
  assert.equal(matrixEqual(a, b), true);
  assert.equal(matrixEqual(a, c), false);
});
