import test from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS, boxes, createPreviewTracker, createVotes, gender, genderForms, ourRows, picked, previewScreen, trustLearned } from '../preview.mjs';
import { createReader, notesFrom } from '../public/ocrlog.js';

const line = (text, box) => ({ text, conf: 1, box });
// What Vision read on a recorded selection screen (trimmed), and on the "Preparing for Battle" one after it.
const SELECT = [
  line('Ranked Battles', [0.4, 0.219, 0.071, 0.024]), line('Double Battle', [0.487, 0.22, 0.067, 0.021]),
  line('01:16', [0.241, 0.233, 0.038, 0.023]), line('cedrick', [0.228, 0.271, 0.032, 0.021]),
  line('Garchomp', [0.17, 0.312, 0.044, 0.024]), line('S Garchompite', [0.172, 0.339, 0.063, 0.018]),
  line('Sylveon', [0.164, 0.39, 0.033, 0.018]), line('Whimsicott', [0.158, 0.468, 0.049, 0.021]),
  line('Gliscor', [0.151, 0.55, 0.033, 0.021]), line('Tyranitar', [0.147, 0.633, 0.038, 0.021]),
  line('Arcanine', [0.139, 0.72, 0.039, 0.019]), line('0/4', [0.154, 0.814, 0.017, 0.021]),
  line('Select 4 Pokémon', [0.374, 0.336, 0.094, 0.027]), line('Done', [0.233, 0.814, 0.026, 0.018]),
  line('Show Summary', [0.773, 0.881, 0.089, 0.026]),
];
const PREPARE = [
  line('cedrick', [0.266, 0.269, 0.033, 0.021]), line('Ranked Battles', [0.4, 0.209, 0.071, 0.021]),
  line('Double Battle', [0.487, 0.207, 0.067, 0.024]), line('Preparing for Battle', [0.468, 0.255, 0.085, 0.028]),
  line('Standing By', [0.224, 0.814, 0.057, 0.028]),
];
const shift = (lines, dx, dy) => lines.map((l) => ({ ...l, box: [l.box[0] + dx, l.box[1] + dy, l.box[2], l.box[3]] }));
const OURS = ['garchomp', 'sylveon', 'whimsicott', 'gliscor', 'tyranitar', 'arcanine'];
const ours = OURS.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) }));

test('the preview screens are found and their layout follows the camera', () => {
  assert.equal(previewScreen(SELECT).kind, 'select');
  assert.equal(previewScreen(PREPARE).kind, 'prepare');
  assert.equal(previewScreen([line('Garchomp used Earthquake!', [0.2, 0.7, 0.2, 0.04])]), null);
  // A battle message that happens to read "Done" is not a preview screen.
  assert.equal(previewScreen([line('Done', [0.233, 0.814, 0.026, 0.018])]), null);

  const at = previewScreen(SELECT);
  const [x, y] = at.map(SCREENS.select.their[0]);
  assert.ok(Math.abs(x - 0.745) < 0.005 && Math.abs(y - 0.328) < 0.005);
  // The camera moved down and right a little: so do their sprites.
  const moved = previewScreen(shift(SELECT, 0.01, -0.02));
  const [mx, my] = moved.map(SCREENS.select.their[0]);
  assert.ok(Math.abs(mx - x - 0.01) < 0.002 && Math.abs(my - y + 0.02) < 0.002);
  const [b] = boxes(moved, SCREENS.select.their, SCREENS.select.size);
  assert.ok(Math.abs(b[0] + b[2] / 2 - mx) < 0.001);
});

test('our six are read top to bottom off the selection screen', () => {
  assert.deepEqual(ourRows(SELECT, ours), OURS);
  assert.equal(ourRows(SELECT.slice(0, 6), ours), null);
});

test('type icons and the gender symbol outvote a sprite that looks alike', () => {
  const types = { Kingambit: ['Dark', 'Steel'], Greninja: ['Water', 'Dark'], Indeedee: ['Psychic', 'Normal'], 'Indeedee-F': ['Psychic', 'Normal'] };
  const slot = (list) => list;
  const icon = (pairs) => pairs.map(([t, d]) => [`${t}~x`, d]);
  // Slot 1 looks a bit more like Greninja, but its icons are Dark and Steel; slot 2 has a ♀ symbol.
  const matches = [
    slot([['Greninja', 0.99, 0.5], ['Kingambit', 1.01, 0.5]]), slot([['Indeedee', 1.17, 0.4], ['Indeedee-F', 1.19, 0.4]]),
    ...Array.from({ length: 4 }, (_, i) => [[`Filler${i}`, 1, 0.5]]),
  ];
  const icons = [
    icon([['Dark', 0.25], ['Water', 0.6], ['Steel', 0.6]]), icon([['Steel', 0.27], ['Dark', 0.6], ['Water', 0.6]]),
    icon([['Psychic', 0.3]]), icon([['Normal', 0.3]]),
    ...Array.from({ length: 8 }, () => icon([['none', 0.3]])),
  ];
  const votes = createVotes(types);
  votes.add(matches, icons, [null, 'f', null, null, null, null]);
  assert.deepEqual(votes.six().slice(0, 2), ['Kingambit', 'Indeedee-F']);
});

test('one species per slot, and none twice', () => {
  const votes = createVotes({});
  const m = (pairs) => pairs.map(([n, d]) => [n, d, 0]);
  votes.add([m([['Gengar', 0.8], ['Gyarados', 0.9]]), m([['Gengar', 0.85], ['Gyarados', 0.95]]), ...Array.from({ length: 4 }, (_, i) => m([[`F${i}`, 1]]))]);
  assert.deepEqual(votes.six().slice(0, 2), ['Gengar', 'Gyarados']);
});

test('a slot whose runner-up is close gets asked about', () => {
  const votes = createVotes({});
  const m = (pairs) => pairs.map(([n, d]) => [n, d, 0]);
  votes.add([m([['Flapple', 0.8], ['Hydrapple', 0.83], ['Appletun', 0.86], ['Dragonite', 0.9]]), ...Array.from({ length: 5 }, (_, i) => m([[`F${i}`, 1], ['Gengar', 1.5]]))]);
  assert.deepEqual(votes.doubts(), { 0: ['Flapple', 'Hydrapple', 'Appletun'] });
});

test('a learned sprite only counts when it is close and clearly ahead of the other learned ones', () => {
  // Distances measured on recorded previews: right species 0.26-0.55, wrong ones 0.58+ with others close behind.
  assert.deepEqual(trustLearned([['Meowstic~a', 0.723, 0.5], ['Tyranitar~b', 0.257, 0.1]]), [['Tyranitar~b', 0.257, 0.1]]);
  assert.deepEqual(trustLearned([['Aggron~a', 0.548, 0.4], ['Arcanine~b', 0.745, 0.4]]).map((m) => m[0]), ['Aggron~a']);
  assert.deepEqual(trustLearned([['Sylveon~a', 0.576, 0.4], ['Skarmory~b', 0.671, 0.3]]), []);
  assert.deepEqual(trustLearned([['Skarmory~a', 0.649, 0.4]]), []);
  assert.deepEqual(trustLearned([['Sylveon~a', 0.3, 0.2], ['Sylveon~b', 0.35, 0.2], ['Aggron~c', 0.5, 0.4]]).map((m) => m[0]), ['Sylveon~a']);
});

test('gender symbols and one-gender forms', () => {
  assert.equal(gender([174, 71, 103]), 'f');
  assert.equal(gender([104, 77, 173]), 'm');
  assert.equal(gender([120, 34, 82]), null);
  assert.deepEqual(genderForms(['Indeedee', 'Indeedee-F', 'Basculegion-F', 'Garchomp']), { 'Indeedee-F': 'f', Indeedee: 'm', 'Basculegion-F': 'f' });
  assert.ok(picked([170, 190, 60]));
  assert.ok(!picked([82, 101, 192]));
});

test('the tracker sends their six once a few frames agree, then our four from Preparing for Battle', () => {
  const tracker = createPreviewTracker({ types: {}, usage: {}, ours, team: OURS });
  const six = ['Pikachu', 'Kingambit', 'Garchomp', 'Azumarill', 'Gyarados', 'Gengar'];
  const seen = { screen: 'select', matches: six.map((n) => [[n, 0.9, 0.3]]), icons: [], genders: [] };
  assert.deepEqual(tracker.frame(SELECT, seen), []);
  assert.deepEqual(tracker.frame(SELECT, seen), []);
  assert.deepEqual(tracker.frame(SELECT, seen), [{ kind: 'preview', mons: six, doubts: {} }]);
  assert.deepEqual(tracker.frame(SELECT, seen), []);
  // Rows 1, 2, 3 and 6 lit up.
  const blue = [82, 101, 192];
  const lit = [170, 190, 60];
  const prepare = { screen: 'prepare', colors: [lit, lit, lit, blue, blue, lit] };
  assert.deepEqual(tracker.frame(PREPARE, prepare), [{ kind: 'picks', ids: ['garchomp', 'sylveon', 'whimsicott', 'arcanine'] }]);
  assert.deepEqual(tracker.frame(PREPARE, prepare), []);
  // The next battle's preview starts over (after a battle, or straight after Preparing for Battle).
  assert.deepEqual([1, 2, 3].flatMap(() => tracker.frame(SELECT, seen)), [{ kind: 'preview', mons: six, doubts: {} }]);
  tracker.over();
  const other = { ...seen, matches: [...seen.matches.slice(0, 5), [['Sylveon', 0.9, 0.3]]] };
  assert.deepEqual([1, 2, 3].flatMap(() => tracker.frame(SELECT, other)), [{ kind: 'preview', mons: [...six.slice(0, 5), 'Sylveon'], doubts: {} }]);
});

test('preview notes start the battle and carry their six and our four', () => {
  const reader = createReader({ species: ['Gengar'], moves: [], maxHp: {} });
  reader.push([line('You defeated ari_16!', [0.3, 0.5, 0.2, 0.04])]);
  reader.add({ kind: 'preview', mons: ['Gengar', 'Pikachu'] });
  reader.add({ kind: 'picks', ids: ['garchomp', 'arcanine', 'gliscor', 'tyranitar'] });
  reader.push([line('You defeated ari_16!', [0.3, 0.5, 0.2, 0.04])]);
  const ns = notesFrom(reader.events, reader.nicks);
  assert.deepEqual(ns.map((n) => n.text), ['won', 'their team gengar, pikachu', 'my four garchomp, arcanine, gliscor, tyranitar', 'won']);
  assert.deepEqual(ns[1].preview, ['Gengar', 'Pikachu']);
  assert.deepEqual(ns[2].picks, ['garchomp', 'arcanine', 'gliscor', 'tyranitar']);
});
