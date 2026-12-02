import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeMatchups, typeNote, speedError, scoreSpeedRound } from '../public/learn.js';
import { CHART, TYPES } from '../public/battle.js';
import { TYPE_NOTES } from '../public/typenotes.js';

test('typeMatchups: Water attacks and defends as the chart says', () => {
  const { offense, defense } = typeMatchups('Water');
  assert.deepEqual(offense.se, ['Fire', 'Ground', 'Rock']);
  assert.deepEqual(offense.nve, ['Water', 'Grass', 'Dragon']);
  assert.deepEqual(offense.immune, []);
  assert.deepEqual(defense.weak, ['Electric', 'Grass']);
  assert.deepEqual(defense.resist, ['Fire', 'Water', 'Ice', 'Steel']);
  assert.deepEqual(defense.immune, []);
});

test('typeMatchups: immunities show on both sides (Ghost / Normal, Steel / Poison)', () => {
  assert.deepEqual(typeMatchups('Normal').offense.immune, ['Ghost']);
  assert.deepEqual(typeMatchups('Ghost').defense.immune, ['Normal', 'Fighting']);
  assert.deepEqual(typeMatchups('Steel').defense.immune, ['Poison']);
  assert.deepEqual(typeMatchups('Fairy').defense.immune, ['Dragon']);
});

test('typeMatchups: defense is the transpose of offense for every pair', () => {
  for (const def of TYPES) {
    const { defense } = typeMatchups(def);
    for (const atk of TYPES) {
      const { offense } = typeMatchups(atk);
      assert.equal(offense.se.includes(def), defense.weak.includes(atk), `${atk}>${def} se`);
      assert.equal(offense.nve.includes(def), defense.resist.includes(atk), `${atk}>${def} nve`);
      assert.equal(offense.immune.includes(def), defense.immune.includes(atk), `${atk}>${def} immune`);
    }
  }
});

test('typenotes: every non-neutral pair in the chart has a memory hook, and no stray ones', () => {
  const pairs = new Set();
  for (const [atk, row] of Object.entries(CHART)) {
    for (const k of ['se', 'nve', 'immune']) for (const def of row[k] ?? []) pairs.add(`${atk}>${def}`);
  }
  const noted = new Set();
  for (const [atk, row] of Object.entries(TYPE_NOTES)) for (const def of Object.keys(row)) noted.add(`${atk}>${def}`);
  assert.deepEqual([...pairs].filter((p) => !noted.has(p)), [], 'missing notes');
  assert.deepEqual([...noted].filter((p) => !pairs.has(p)), [], 'notes for neutral pairs');
  assert.equal(typeNote('Water', 'Fire'), 'water puts fire out');
  assert.equal(typeNote('Water', 'Normal'), '');
});

const mon = (name, target, bands = { slow: target - 10, typical: target, fast: target + 10 }) => ({ name, target, bands });

test('speedError: distance to the shown Speed, or to the nearest common one', () => {
  const m = mon('Garchomp', 169, { slow: 150, typical: 169, fast: 187 });
  assert.equal(speedError(m, 169), 0);
  assert.equal(speedError(m, 150), 19);
  assert.equal(speedError(m, 187), 18);
  assert.equal(speedError(m, 150, 'any'), 0);
  assert.equal(speedError(m, 160, 'any'), 9);
  assert.equal(speedError(m, null), null);
});

test('scoreSpeedRound: total absolute error, 0 is perfect, diff says which way', () => {
  const mons = [mon('A', 100), mon('B', 120), mon('C', 140)];
  const perfect = scoreSpeedRound(mons, { A: 100, B: 120, C: 140 });
  assert.equal(perfect.total, 0);
  assert.equal(perfect.perfect, true);
  assert.equal(perfect.hit, 3);

  // A and C swapped: |140-100| + |100-140| = 80, B right.
  const swapped = scoreSpeedRound(mons, { A: 140, B: 120, C: 100 });
  assert.equal(swapped.total, 80);
  assert.equal(swapped.perfect, false);
  assert.equal(swapped.hit, 1);
  assert.deepEqual(swapped.rows.map((r) => r.diff), [40, 0, -40]);

  // Neighbours swapped is a much smaller miss than far apart ones.
  const near = scoreSpeedRound(mons, { A: 100, B: 140, C: 120 });
  assert.equal(near.total, 40);
  assert.ok(near.total < swapped.total);
});

test('scoreSpeedRound: Any common Spe mode forgives another of the Pokémon’s Speeds', () => {
  const mons = [mon('A', 100, { slow: 80, typical: 100, fast: 120 }), mon('B', 120, { slow: 100, typical: 120, fast: 140 })];
  const r = scoreSpeedRound(mons, { A: 120, B: 100 }, 'any');
  assert.equal(r.total, 0);
  assert.equal(scoreSpeedRound(mons, { A: 120, B: 100 }, 'typical').total, 40);
});
