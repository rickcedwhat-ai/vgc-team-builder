import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORES, matchCores } from '../public/cores.js';
import { meta } from './fixtures.mjs';

test('cores: every named species exists in the usage data', () => {
  const known = new Set(meta.species.map((s) => s.name));
  for (const c of CORES) for (const n of [...c.all, ...(c.any || [])]) assert.ok(known.has(n), `${c.id}: ${n}`);
});

test('cores: ids are unique and each has a tip', () => {
  assert.equal(new Set(CORES.map((c) => c.id)).size, CORES.length);
  for (const c of CORES) assert.ok(c.tip && c.label && c.about, c.id);
});

test('matchCores: needs both of a pair, ignores case and punctuation', () => {
  assert.deepEqual(matchCores(['Incineroar', 'Garchomp']).map((c) => c.id), []);
  assert.deepEqual(matchCores(['incineroar', 'RILLABOOM', 'Gengar']).map((c) => c.id), ['incin-rilla']);
});

test('matchCores: any-partner cores need one of the partners', () => {
  assert.deepEqual(matchCores(['Indeedee-F', 'Gengar']).map((c) => c.id), []);
  const m = matchCores(['Indeedee-F', 'Hatterene']);
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].names, ['Indeedee-F', 'Hatterene']);
});

test('matchCores: a core whose members lead sorts first and is flagged', () => {
  const six = ['Whimsicott', 'Garchomp', 'Incineroar', 'Rillaboom', 'Gengar', 'Politoed'];
  const m = matchCores(six, ['Incineroar', 'Rillaboom']);
  assert.deepEqual(m.map((c) => c.id), ['incin-rilla', 'whim-chomp']);
  assert.deepEqual(m.map((c) => c.leadMatch), [true, false]);
});
