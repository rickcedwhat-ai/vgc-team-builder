import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nickOdds, pickNick } from '../public/nicknames.js';

const meta = JSON.parse(readFileSync(new URL('../public/meta.json', import.meta.url)));
const cand = (name) => {
  const s = meta.species.find((x) => x.name === name);
  return {
    name,
    forms: [s.types, ...(s.megas ?? []).map((m) => m.types)],
    abilities: [...s.abilities.map((a) => a.name), ...(s.megas ?? []).map((m) => m.ability)],
    moves: s.moves,
    usage: s.usage,
  };
};
// Lyra's team (the battle on 2026-11-12): Lefte, Sheik, Auru and Impa were nicknames.
const SIX = ['Gardevoir', 'Absol', 'Armarouge', 'Kommo-o', 'Indeedee-F', 'Sneasler'].map(cand);
const names = (odds) => odds.map((o) => o.name);

test('a Mega Stone or Mega Evolution names it outright', () => {
  assert.deepEqual(names(nickOdds([{ move: 'Psycho Cut' }, { species: 'Absol' }], SIX)), ['Absol']);
});

test('an ability only one of them can have names it', () => {
  assert.deepEqual(names(nickOdds([{ ability: 'Psychic Surge' }], SIX)), ['Indeedee-F']);
});

test('super effective rules out the ones it would not be, moves rank the rest', () => {
  const rest = SIX.filter((c) => !['Absol', 'Indeedee-F'].includes(c.name));
  // Earth Power was super effective on Auru: Armarouge or Sneasler (Gardevoir and Kommo-o take it neutrally).
  assert.deepEqual(names(nickOdds([{ eff: 'super', type: 'Ground' }], rest)).sort(), ['Armarouge', 'Sneasler']);
  // Then it used Expanding Force.
  assert.equal(nickOdds([{ eff: 'super', type: 'Ground' }, { move: 'Expanding Force' }], rest)[0].name, 'Armarouge');
  // 4× is "extremely effective".
  assert.deepEqual(names(nickOdds([{ eff: 'extremely', type: 'Ground' }], rest)), []);
});

test('Close Combat from the last unnamed ones is Sneasler; a guess sticks unless another is much likelier', () => {
  const rest = SIX.filter((c) => ['Gardevoir', 'Kommo-o', 'Sneasler'].includes(c.name));
  const odds = nickOdds([{ move: 'Close Combat' }], rest);
  assert.equal(pickNick(odds, null), 'Sneasler');
  assert.equal(pickNick(odds, 'Kommo-o'), 'Sneasler');
  // With nothing to go on, the most used one; a guess that still fits stays.
  const blind = nickOdds([], rest);
  assert.equal(pickNick(blind, null), 'Sneasler');
  assert.equal(pickNick(blind, 'Gardevoir'), 'Gardevoir');
  assert.equal(pickNick([], 'Gardevoir'), null);
});
