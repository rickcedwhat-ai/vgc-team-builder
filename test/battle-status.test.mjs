import test from 'node:test';
import assert from 'node:assert/strict';
import { prunedMatrix } from '../public/matrix.js';
import { winScore, capturePause, noteInterrupted, startMatch } from '../public/battleStatus.js';
import { moveFacts } from '../public/movefacts.js';
import { meta } from './fixtures.mjs';

const ours = ['you:a', 'you:b', 'you:c', 'you:d'];
const seen = ['A', 'B', 'C', 'D'];
const win = { result: 'win', seen, leads: seen.slice(0, 2), fainted: [...seen.map((s) => 'them:' + s), 'you:a'] };

test('only report a margin for a complete knockout win', () => {
  assert.equal(winScore(win, ours), '3-0');
  assert.equal(winScore(win, ours, true), null);
  assert.equal(winScore(win, ours.slice(1)), null);
  assert.equal(winScore({ ...win, blocked: [1] }, ours), null);
  assert.equal(winScore({ ...win, result: 'loss' }, ours), null);
  for (const fainted of [[], ['them:A'], ['them:A', 'them:A', 'them:B', 'them:C'], ['them:A', 'them:B', 'them:C', 'them:X']]) {
    assert.equal(winScore({ ...win, fainted }, ours), null);
  }
});

test('distinguish a quiet feed, a blocked view, a disconnect and recovery', () => {
  assert.equal(capturePause({ live: false }, {}), '');
  const b = { cameraTeam: true };
  assert.equal(capturePause({ live: true, notes: [] }, b), '');
  assert.match(capturePause({ live: true, blocked: true }, b), /blocked/);
  assert.match(capturePause({ live: false }, b), /disconnected/);
  assert.match(capturePause({ live: true, interrupted: true }, b), /fresh/);
});

test('offline move facts retain damage, targeting and priority, independent of usage', () => {
  const facts = moveFacts(meta.species);
  const quake = facts.get('Earthquake');
  assert.equal(quake.cls, 'physical');
  assert.equal(quake.power, 100);
  assert.ok(quake.spread && quake.ally);
  assert.equal(moveFacts([]).get('Lash Out').power, 75);
  assert.equal(facts.get('Protect').priority, 4);
  assert.equal(facts.get('Heat Wave').ally, false);
  assert.equal(facts.get('Heat Wave').pct, undefined);
  assert.equal(facts.get('Unknown'), undefined);
});

test('delayed obstruction pauses advice until a later live field note', () => {
  const camera = { live: true, blocked: false };
  const apply = (note) => camera.interrupted = noteInterrupted(camera, { step: 'play' }, note);
  const field = { refs: [{ mon: 'Garchomp' }] };
  assert.equal(apply(field), false);
  assert.equal(apply({ blocked: true }), true);
  assert.match(capturePause(camera, {}), /fresh/);
  assert.equal(apply({ refs: [] }), true);
  camera.live = false;
  assert.equal(apply(field), true);
  camera.live = true;
  camera.blocked = true;
  assert.equal(apply({ text: 'next' }), true);
  camera.blocked = false;
  assert.equal(apply(field), false);
  assert.equal(apply({ blocked: true }), true);
  assert.equal(apply({ text: 'next' }), false);
});

test('new opponent preview cannot inherit the last match selection', () => {
  const data = { team: { activePick: { pace: 'neutral', vs: 'general', i: 1 } }, opponent: ['A'] };
  startMatch(data, { step: 'preview' });
  assert.equal(data.team.activePick, null);
  assert.deepEqual(data.opponent, []);
  assert.equal(data.battle.step, 'preview');
});

test('pruning without move data removes deleted picks and preserves surviving selections', () => {
  const picks = ['deleted', 'kept'].map((lineupId) => ({ lineupId, stratId: 'hit' }));
  const cell = { pace: 'neutral', vs: 'general' };
  const team = { lineups: [{ id: 'kept' }], strats: [{ id: 'hit' }], matrix: [{ ...cell, picks }] };
  const prune = (i) => prunedMatrix({ ...team, activePick: { ...cell, i } });
  assert.deepEqual(prune(1).activePick, { ...cell, i: 0 });
  assert.deepEqual(prune(1).matrix[0].picks, [picks[1]]);
  assert.equal(prune(0).activePick, null);
  team.strats = [];
  assert.deepEqual(prune(1), { activePick: null, matrix: [] });
});
