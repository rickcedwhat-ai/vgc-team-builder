import test from 'node:test';
import assert from 'node:assert/strict';
import { closest, createReader, notesFrom, ourHp, readMessage } from '../public/ocrlog.js';
import { parseClause } from '../public/quicklog.js';

const names = {
  species: ['Garchomp', 'Arcanine', 'Gengar', 'Charizard', 'Whimsicott'],
  moves: ['Shadow Ball', 'Rock Slide', 'Flare Blitz', 'Earthquake', 'Heat Wave'],
};
const line = (text, x = 0.18, y = 0.7, conf = 1) => ({ text, conf, box: [x, y, 0.2, 0.04] });

test('OCR slips resolve to the closest name, unknown text does not', () => {
  assert.equal(closest('Chatizard', names.species), 'Charizard');
  assert.equal(closest('Shadow Balll', names.moves), 'Shadow Ball');
  assert.equal(closest('Communicating', names.species), null);
  assert.deepEqual(readMessage('The-opposing Charizard fainted!', names), { kind: 'faint', them: true, mon: 'Charizard' });
  assert.deepEqual(readMessage('Arcanine used Flare Blitzl', names), { kind: 'move', them: false, mon: 'Arcanine', move: 'Flare Blitz' });
  assert.equal(readMessage('Select 4 Pokemon to send into battle', names), null);
});

// What the phone video of one turn read, frame by frame (trimmed).
const FRAMES = [
  [line('The opposing Gengar used Shadow Balll.')],
  [line('The opposing Gengar used Shadow Ball!')],
  [line('Garchomp', 0.10, 0.83), line('94/185', 0.12, 0.87)],
  [line('Garchomp used Rock Slide! (', 0.17, 0.73)],
  [line('Garchomp used Rock Slide!', 0.17, 0.73)],
  [line('Gengar', 0.55, 0.20), line('58 %', 0.61, 0.25), line('Charizard', 0.71, 0.20), line('2%', 0.79, 0.24)],
  [line('Gengar', 0.55, 0.19), line('57%', 0.61, 0.23), line('Chatizard', 0.71, 0.18), line('0%', 0.79, 0.23)],
  [line("It's extremely effective on the opposing Charizard!")],
  [line('The opposing Charizard fainted!')],
  [line("Garchomp's Rock Slide was disabled!")],
  [line('Arcanine used Flare Blitz!')],
  [line('Gesgar', 0.56, 0.13, 0.5), line('O%', 0.64, 0.17)],
  [line('The opposing Gengar fainted!')],
  [line('Arcanine was damaged by the recoil!-'), line('Arcanine', 0.29, 0.78), line('187-1197', 0.33, 0.82)],
  [line('Arcanine', 0.29, 0.78), line('170/197', 0.33, 0.82)],
  [line('Communicating...', 0.43, 0.31)],
];

test('a turn of battle text becomes quick-log notes, with settled HP on each move', () => {
  const reader = createReader(names);
  for (const f of FRAMES) reader.push(f);
  assert.deepEqual(notesFrom(reader.events).map((n) => [n.text, n.final]), [
    ['their gengar shadow ball my garchomp 94hp', true],
    ['my garchomp rock slide their gengar 57% their charizard 0%', true],
    ['their charizard ko', true],
    ['my arcanine flare blitz their gengar 0% my arcanine 170hp', true],
    ['their gengar ko', true],
    ['next', true],
  ]);
});

test('double switch-ins, our HP with a misread slash, and the result', () => {
  assert.deepEqual(readMessage('ari_16 sent out Whimsicott and Charizard!', names), { kind: 'in', them: true, mons: ['Whimsicott', 'Charizard'] });
  assert.deepEqual(readMessage('Go! Garchomp and ArcaninelN', names), { kind: 'in', them: false, mons: ['Garchomp', 'Arcanine'] });
  assert.deepEqual(readMessage('You defeated ari_16!', names), { kind: 'result', result: 'win' });
  assert.deepEqual(ourHp('1667197', 197), { value: 166, max: 197 });
  assert.deepEqual(ourHp('1977197', 197), { value: 197, max: 197 });
  assert.deepEqual(ourHp('45/185', 185), { value: 45, max: 185 });
  assert.deepEqual(ourHp('197-1197', 197), { value: 197, max: 197 });
  assert.equal(ourHp('185m8s', 185), null);
  const reader = createReader({ ...names, maxHp: { Arcanine: 197 } });
  for (const f of [
    [line('ari_16 sent out Whimsicott and Charizard!')],
    [line('Arcanine used Flare Blitz!')],
    [line('Arcanine', 0.29, 0.78), line('1957197', 0.33, 0.82)],
    [line('1667197', 0.33, 0.82)],
    [line('You defeated ari_16!')],
  ]) reader.push(f);
  assert.deepEqual(notesFrom(reader.events).map((n) => n.text), ['their whimsicott in', 'their charizard in', 'my arcanine flare blitz my arcanine 166hp', 'won']);
});

test('the last move stays open until something else happens', () => {
  const reader = createReader(names);
  reader.push([line('Garchomp used Earthquake!')]);
  assert.deepEqual(notesFrom(reader.events), [{ id: 0, text: 'my garchomp earthquake', final: false }]);
});

test('camera notes read as quick-log clauses', () => {
  const mons = [
    { tag: 'you:garchomp', side: 'you', field: true, names: ['Garchomp'], moves: ['Rock Slide', 'Earthquake'] },
    { tag: 'you:arcanine', side: 'you', field: true, names: ['Arcanine'], moves: ['Flare Blitz'] },
    { tag: 'them:Gengar', side: 'them', field: true, names: ['Gengar'], moves: ['Shadow Ball'] },
    { tag: 'them:Charizard', side: 'them', field: true, names: ['Charizard'], moves: ['Heat Wave'] },
  ];
  const c = parseClause('my garchomp rock slide their gengar 57% their charizard 0%', mons);
  assert.equal(c.by, 'you:garchomp');
  assert.equal(c.move, 'Rock Slide');
  assert.deepEqual(c.hp.map((h) => [h.tag, h.value, h.unit]), [['them:Gengar', 57, 'pct'], ['them:Charizard', 0, 'pct']]);
  const r = parseClause('their gengar shadow ball my garchomp 94hp', mons);
  assert.deepEqual([r.by, r.target, r.hp[0].value, r.hp[0].unit], ['them:Gengar', 'you:garchomp', 94, 'raw']);
});
