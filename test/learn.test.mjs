import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeMatchups, typeNote, speedError, scoreSpeedRound, typeGrid, typeWhy } from '../public/learn.js';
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

const cellOf = (grid, type) => {
  for (const r of Object.keys(grid.cells)) for (const c of Object.keys(grid.cells[r])) {
    const hit = grid.cells[r][c].find((x) => x.type === type);
    if (hit) return { row: r, col: c, badge: hit.badge, offBadge: hit.offBadge };
  }
  return null;
};

test('typeGrid: every type lands in exactly one cell', () => {
  for (const sel of [['Grass'], ['Water', 'Ground'], ['Ghost', 'Steel', 'Fairy']]) {
    const g = typeGrid(sel);
    const all = Object.values(g.cells).flatMap((row) => Object.values(row).flat()).map((x) => x.type);
    assert.equal(all.length, TYPES.length);
    assert.equal(new Set(all).size, TYPES.length);
  }
});

test('typeGrid: Grass — Water/Ground are the great cell, Fire/Poison/Flying/Bug the awful one', () => {
  const g = typeGrid(['Grass']);
  const names = (r, c) => g.cells[r][c].map((x) => x.type);
  assert.deepEqual(names('resist', 'strong'), ['Water', 'Ground']);
  assert.deepEqual(names('weak', 'resist'), ['Fire', 'Poison', 'Flying', 'Bug']);
  assert.deepEqual(names('even', 'strong'), ['Rock']);
  assert.deepEqual(names('weak', 'even'), ['Ice']);
  assert.equal(g.tone('resist', 'strong'), 'great');
  assert.equal(g.tone('weak', 'resist'), 'awful');
  assert.equal(g.tone('weak', 'strong'), 'trade');
  assert.equal(g.tone('even', 'even'), 'mid');
  // Always a three-way grid; nothing here is 4×, ¼× or 0× so no badges.
  assert.deepEqual(g.rows, ['weak', 'even', 'resist']);
  assert.deepEqual(g.cols, ['resist', 'even', 'strong']);
  assert.ok(Object.values(g.cells).flatMap((r) => Object.values(r).flat()).every((x) => !x.badge && !x.offBadge));
});

test('typeGrid: 0× is a badge on the weak row / column, on the side it belongs to', () => {
  const g = typeGrid(['Ground']);
  // Electric can't hit Ground: they hit me weak, badge 0×; Ground hits it 2×.
  assert.deepEqual(cellOf(g, 'Electric'), { row: 'resist', col: 'strong', badge: '0×', offBadge: null });
  // Ground can't hit Flying: I hit weak, offBadge 0×; Flying does 1× to Ground.
  assert.deepEqual(cellOf(g, 'Flying'), { row: 'even', col: 'resist', badge: null, offBadge: '0×' });
  // Both ways at once: Ghost and Normal can't touch each other.
  assert.deepEqual(cellOf(typeGrid(['Ghost']), 'Normal'), { row: 'resist', col: 'resist', badge: '0×', offBadge: '0×' });
});

test('typeGrid: two types stack — 4× and ¼× badges, and best STAB is the offense', () => {
  const g = typeGrid(['Water', 'Ground']); // Quagsire
  assert.deepEqual(cellOf(g, 'Grass'), { row: 'weak', col: 'resist', badge: '4×', offBadge: null });
  assert.deepEqual(cellOf(g, 'Electric'), { row: 'resist', col: 'strong', badge: '0×', offBadge: null });
  assert.equal(cellOf(g, 'Poison').badge, null); // Ground resists, Water doesn't: ½× is one step, no badge
  // Fire is hit 2× by Water; Electric is hit 2× by Water too; Grass is hit 2× by Ground only.
  assert.equal(cellOf(g, 'Fire').col, 'strong');
  assert.equal(cellOf(g, 'Grass').col, 'resist'); // Water ½×, Ground ½×
  const steel = typeGrid(['Steel', 'Fairy']);
  assert.equal(cellOf(steel, 'Dragon').badge, '0×'); // Fairy is immune to Dragon
  assert.equal(cellOf(steel, 'Poison').badge, '0×'); // Steel is immune to Poison
  assert.equal(cellOf(steel, 'Ground').badge, null); // Steel weak, Fairy neutral: a plain 2×
  assert.equal(cellOf(typeGrid(['Steel', 'Fairy']), 'Dragon').row, 'resist');
  assert.equal(cellOf(typeGrid(['Grass', 'Steel']), 'Fire').badge, '4×'); // weak to Fire twice
  assert.equal(cellOf(typeGrid(['Steel', 'Grass']), 'Grass').badge, '¼×'); // resisted by both types
  assert.equal(cellOf(steel, 'Ice').col, 'strong'); // Steel 2× (best of the two types)
  assert.equal(cellOf(steel, 'Fighting').col, 'strong'); // Fairy 2×
});

test('typeWhy: one reason per icon, in the direction the cell shows', () => {
  // Fire vs Grass: they hit me 2× and my Grass only does ½× back: a tie goes to my own hit.
  const fire = typeWhy(['Grass'], 'Fire');
  assert.deepEqual([fire.into, fire.out], ['2×', '½×']);
  assert.deepEqual([fire.pick.atk, fire.pick.def, fire.pick.side], ['Grass', 'Fire', 'off']);
  assert.equal(fire.pick.note, 'plants burn');
  // Fire into Rock: Rock hits Fire 2× but Fire does ½× into it. The reason shown is mine: rocks don't burn.
  const rock = typeWhy(['Fire'], 'Rock');
  assert.deepEqual([rock.into, rock.out], ['2×', '½×']);
  assert.deepEqual([rock.pick.atk, rock.pick.def, rock.pick.side], ['Fire', 'Rock', 'off']);
  assert.equal(rock.pick.note, 'rock doesn’t burn');
  // Plain 1× against me, 2× from me: the reason is mine too.
  const roots = typeWhy(['Grass'], 'Rock');
  assert.deepEqual([roots.pick.atk, roots.pick.def, roots.pick.side], ['Grass', 'Rock', 'off']);
  // Immunity outranks a plain 2×: Electric can't touch Ground even though Ground hits it 2×.
  const elec = typeWhy(['Ground'], 'Electric');
  assert.deepEqual([elec.pick.atk, elec.pick.def, elec.pick.mult], ['Electric', 'Ground', '0×']);
  assert.equal(typeWhy(['Ground'], 'Flying').pick.side, 'off'); // Ground can't hit Flying
  // Stacked weakness: 4× is two 2×, the reason names one and says the other.
  const quag = typeWhy(['Water', 'Ground'], 'Grass');
  assert.equal(quag.into, '4×');
  assert.deepEqual([quag.pick.def, quag.pick.also], ['Water', ['Ground']]);
  // Neutral both ways: nothing to say.
  assert.equal(typeWhy(['Grass'], 'Normal').pick, null);
});

test('typeWhy: every icon on every single-type grid has a reason unless it is neutral both ways', () => {
  for (const t of TYPES) {
    for (const x of TYPES) {
      const w = typeWhy([t], x);
      const neutral = w.into === '1×' && w.out === '1×';
      assert.equal(w.pick === null, neutral, `${t} vs ${x}`);
      if (w.pick) assert.ok(w.pick.note.length > 0);
    }
  }
});

test('orderScore: order is judged separately from the size of the error', () => {
  const mons = [mon('A', 100), mon('B', 120), mon('C', 140), mon('D', 160)];
  const exact = scoreSpeedRound(mons, { A: 100, B: 120, C: 140, D: 160 });
  assert.deepEqual(exact.order, { pairsRight: 6, pairsTotal: 6, inPlace: 4, ordered: true });
  // Right order but every Spe a bit off (e.g. a ladder shifted by one slot's worth of values): order right, error > 0.
  const shifted = scoreSpeedRound(mons, { A: 101, B: 121, C: 141, D: 161 });
  assert.equal(shifted.total, 4);
  assert.equal(shifted.order.ordered, true);
  // Two neighbours swapped: 5 of 6 pairs, 2 in the wrong place.
  const swap = scoreSpeedRound(mons, { A: 100, B: 140, C: 120, D: 160 });
  assert.deepEqual(swap.order, { pairsRight: 5, pairsTotal: 6, inPlace: 2, ordered: false });
  // Fully reversed: no pair right.
  const rev = scoreSpeedRound(mons, { A: 160, B: 140, C: 120, D: 100 });
  assert.equal(rev.order.pairsRight, 0);
  assert.equal(rev.order.inPlace, 0);
});
