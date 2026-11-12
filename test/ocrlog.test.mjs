import test from 'node:test';
import assert from 'node:assert/strict';
import { closest, createReader, nickLike, notesFrom, ourHp, readMessage, stoneSpecies } from '../public/ocrlog.js';
import { parseClause } from '../public/quicklog.js';

const names = {
  species: ['Garchomp', 'Arcanine', 'Gengar', 'Charizard', 'Whimsicott'],
  moves: ['Shadow Ball', 'Rock Slide', 'Flare Blitz', 'Earthquake', 'Heat Wave', 'Protect', 'Moonblast'],
  maxHp: { Garchomp: 185, Arcanine: 197 },
};
const notes = (frames, n = names) => {
  const reader = createReader(n);
  for (const f of frames) reader.push(f);
  return notesFrom(reader.events, reader.nicks);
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
  [line('Go! Garchomp and Arcanine!')],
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
    ['my garchomp in', true],
    ['my arcanine in', true],
    ['their gengar in', true],
    ['their gengar shadow ball my garchomp 94hp', true],
    ['my garchomp rock slide their gengar 57% their charizard 0%', true],
    ['their charizard in', true],
    ['their charizard ko', true],
    ['my arcanine flare blitz their gengar 0% my arcanine 170hp', true],
    ['their gengar ko', true],
    ['next', true],
  ]);
});

test('double switch-ins, our HP with a misread slash, and the result', () => {
  assert.deepEqual(readMessage('ari_16 sent out Whimsicott and Charizard!', names), { kind: 'in', them: true, mons: ['Whimsicott', 'Charizard'] });
  assert.deepEqual(readMessage('Go! Garchomp and ArcaninelN', names), { kind: 'in', them: false, mons: ['Garchomp', 'Arcanine'] });
  assert.deepEqual(readMessage('Sylveon was dragged out!', names), { kind: 'in', them: false, mons: ['Sylveon'] });
  assert.deepEqual(readMessage('The opposing Gengar was dragged out!', names), { kind: 'in', them: true, mons: ['Gengar'] });
  assert.deepEqual(readMessage('You defeated ari_16!', names), { kind: 'result', result: 'win' });
  assert.deepEqual(ourHp('1667197', 197), { value: 166, max: 197, options: [166] });
  assert.deepEqual(ourHp('1977197', 197), { value: 197, max: 197, options: [197] });
  assert.deepEqual(ourHp('45/185', 185), { value: 45, max: 185, options: [45] });
  assert.deepEqual(ourHp('197-1197', 197), { value: 197, max: 197, options: [197] });
  // "0/185" read as "01185": a number doesn't start with 0.
  assert.deepEqual(ourHp('01185', 185), { value: 0, max: 185, options: [0] });
  assert.equal(ourHp('185m8s', 185), null);
  const reader = createReader(names);
  for (const f of [
    [line('ari_16 sent out Whimsicott and Charizard!')],
    [line('Go! Garchomp and Arcanine!')],
    [line('Arcanine used Flare Blitz!')],
    [line('Arcanine', 0.29, 0.78), line('1957197', 0.33, 0.82)],
    [line('1667197', 0.33, 0.82)],
    [line('You defeated ari_16!')],
  ]) reader.push(f);
  assert.deepEqual(notesFrom(reader.events).map((n) => n.text), ['their whimsicott in', 'their charizard in', 'my garchomp in', 'my arcanine in', 'my arcanine flare blitz my arcanine 166hp', 'won']);
});

test('the last move stays open until something else happens', () => {
  const reader = createReader(names);
  reader.push([line('Garchomp used Earthquake!')]);
  assert.deepEqual(notesFrom(reader.events), [
    { id: 0, text: 'my garchomp earthquake', final: false, refs: [{ them: false, mon: 'Garchomp', nick: false }], move: 'Earthquake' },
  ]);
});

test('misread switch-ins, cut-off names and nicknames', () => {
  assert.deepEqual(readMessage('122Tsent out Charizardl', names), { kind: 'in', them: true, mons: ['Charizard'] });
  assert.deepEqual(readMessage('seht outGengar and Whimsico', names), { kind: 'in', them: true, mons: ['Gengar', 'Whimsicott'] });
  assert.deepEqual(readMessage('-Gol Garchomp and: Arcanine!"', names), { kind: 'in', them: false, mons: ['Garchomp', 'Arcanine'] });
  assert.deepEqual(readMessage('leonstar 295 sent ouf Tuqueque!', names).mons, ['Tuqueque']);
  assert.equal(readMessage('The Pokémon has been sent to your Box.', names), null);
  const e = readMessage('ari_16 sent out Sparky!', names);
  assert.deepEqual([e, e.fresh], [{ kind: 'in', them: true, mons: ['Sparky'] }, ['Sparky']]);
  assert.deepEqual(readMessage('The opposing Sparky used Shadow Ball!', names, new Set(['Sparky'])), { kind: 'move', them: true, mon: 'Sparky', move: 'Shadow Ball' });
  const out = notes([[line('ari_16 sent out Sparky!')], [line('ari_16 sent out Sparky!')], [line('The opposing Sparky used Shadow Ball!')], [line('Communicating...')]]);
  assert.deepEqual(out.map((n) => n.text), ['their sparky in', 'their sparky shadow ball', 'next']);
  assert.deepEqual(out[0].refs, [{ them: true, mon: 'Sparky', nick: true }]);
});

test('their Pokémon that acts or loses HP before we saw it come out counts as out', () => {
  const out = notes([
    [line('Go! Garchomp and Arcanine!')],
    [line('Garchomp used Rock Slide!')],
    [line('Gengar', 0.55, 0.20), line('100%', 0.61, 0.25), line('Charizard', 0.71, 0.20), line('40%', 0.79, 0.24)],
    [line('The opposing Gengar used Shadow Ball!')],
    [line('FIGHT', 0.8, 0.9)],
  ]);
  assert.deepEqual(out.map((n) => n.text), [
    'my garchomp in', 'my arcanine in', 'my garchomp rock slide their charizard 40%', 'their charizard in', 'their gengar in', 'their gengar shadow ball', 'next',
  ]);
});

test('their 0% needs a faint message; burn and sand chip are not the last move\'s damage', () => {
  const out = notes([
    [line('Go! Garchomp and Arcanine!')],
    [line('ari_16 sent out Charizard and Gengar!')],
    [line('Garchomp used Rock Slide!')],
    // "70%" in italics read as "0%", and no faint message follows.
    [line('Gengar', 0.55, 0.20), line('40%', 0.61, 0.25), line('Charizard', 0.71, 0.20), line('0%', 0.79, 0.24)],
    [line('Garchomp was hurt by its burn!')],
    [line('Garchomp', 0.10, 0.83), line('160/185', 0.12, 0.87)],
    [line('The opposing Gengar is buffeted by the sandstorm!')],
    [line('Gengar', 0.55, 0.20), line('34%', 0.61, 0.25)],
    [line('FIGHT', 0.8, 0.9)],
  ]);
  assert.deepEqual(out.map((n) => n.text), [
    'my garchomp in', 'my arcanine in', 'their charizard in', 'their gengar in', 'my garchomp rock slide their gengar 40%', 'my garchomp 160hp burn', 'their gengar 34% sand', 'next',
  ]);
});

test('one odd last reading after the bar settled is a misread; one while it may be draining is not', () => {
  const pct = (v) => [line('Gengar', 0.61, 0.09), line(`${v}%`, 0.68, 0.14)];
  const out = notes([
    [line('ari_16 sent out Gengar!')],
    [line('Garchomp used Rock Slide!')],
    pct(63), pct(63), pct(63), pct(63), pct(1),
    [line('Garchomp used Earthquake!')],
    pct(63), pct(63), pct(63), pct(40),
    [line('FIGHT', 0.8, 0.9)],
  ]);
  assert.deepEqual(out.map((n) => n.text).slice(1), ['my garchomp rock slide their gengar 63%', 'my garchomp earthquake their gengar 40%', 'next']);
});

test('critical hit messages', () => {
  assert.deepEqual(readMessage('A critical hit on the opposing ArcanineM', names), { kind: 'crit', them: true, mon: 'Arcanine' });
  assert.deepEqual(readMessage('A critical hit!', names), { kind: 'crit' });
  const out = notes([[line('Garchomp used Rock Slide!')], [line('A critical hit on the opposing Gengar!')], [line('Gengar', 0.55, 0.20), line('40%', 0.61, 0.25)], [line('FIGHT', 0.8, 0.9)]]);
  assert.deepEqual(out.map((n) => n.text), ['my garchomp rock slide their gengar 40%', 'their gengar crit', 'their gengar in', 'next']);
});

test('moves outside the usage lists read, and one message read two ways is one move', async () => {
  const { namesFrom } = await import('../public/ocrlog.js');
  const meta = { species: [{ name: 'Froslass', moves: [{ name: 'Ice Fang' }] }] };
  const all = namesFrom(meta, { pokemon: [] }, ['Snowscape', 'Fire Fang', 'Ice Fang']);
  assert.deepEqual(all.moves, ['Ice Fang', 'Snowscape', 'Fire Fang']);
  const read = (frames) => notes(frames, all).map((n) => n.text).filter((t) => !t.endsWith(' in'));
  assert.deepEqual(read([[line('The opposing Froslass used Snowscape!')]]), ['their froslass snowscape']);
  assert.deepEqual(read([[line('The opposing Froslass used Fice Fang!')], [line('The opposing Froslass used Fire Fang!')]]), ['their froslass fire fang']);
  assert.deepEqual(read([[line('The opposing Froslass used Fire Fang!')], [line('The opposing Froslass used Fice Fang!')]]), ['their froslass fire fang']);
});

test('a berry\'s banner: HP going up after it is the berry, not the hit', () => {
  const out = notes([
    [line('Go! Garchomp and Arcanine!')],
    [line('ari_16 sent out Charizard and Gengar!')],
    [line('The opposing Gengar used Shadow Ball!')],
    [line('Arcanine', 0.29, 0.84), line('92/197', 0.34, 0.91)],
    [line("Arcanine's", 0.13, 0.38)],
    [line("Arcanine's", 0.13, 0.38), line('Arcanine', 0.29, 0.84), line('141/197', 0.34, 0.91)],
    [line('FIGHT', 0.8, 0.9)],
  ]);
  assert.deepEqual(out.map((n) => n.text).slice(4), ['their gengar shadow ball my arcanine 92hp', 'my arcanine 141hp item', 'next']);
});

test('Focus Sash and Sturdy banners mean 1 HP, whatever the draining bar reads', () => {
  const out = notes([
    [line('Go! Garchomp and Arcanine!')],
    [line('ari_16 sent out Charizard and Gengar!')],
    [line('Arcanine used Flare Blitz!')],
    [line('Gengar', 0.55, 0.20), line('69%', 0.61, 0.25), line("Gengar's", 0.79, 0.37), line('Focus Sash', 0.79, 0.41)],
    [line('Gengar', 0.55, 0.20), line('40%', 0.61, 0.25)],
    [line('The opposing Charizard used Heat Wave!')],
    [line('Garchomp', 0.29, 0.84), line('120/185', 0.34, 0.91), line("Garchomp's", 0.13, 0.37), line('Sturdy', 0.13, 0.41)],
    [line('FIGHT', 0.8, 0.9)],
  ]);
  assert.deepEqual(out.map((n) => n.text).slice(4), ['my arcanine flare blitz their gengar 1%', 'their charizard heat wave my garchomp 1hp', 'next']);
});

test('protect, status, weather, terrain, mega', () => {
  const out = notes([
    [line('Go! Garchomp and Arcanine!')],
    [line('ari_16 sent out Gengar and Charizard!')],
    [line('The opposing Gengar used Protect!')],
    [line('The opposing Gengar protected itself!')],
    [line('Garchomp used Earthquake!')],
    [line('The opposing Gengar protected itself!')],
    [line('Garchomp was burned!')],
    [line('The sunlight turned harsh!')],
    [line('An electric current ran across the battlefield!')],
    [line('The opposing Charizard has Mega Evolved into Mega Charizard Y!')],
  ]);
  assert.deepEqual(out.map((n) => n.text).slice(4), [
    'their gengar protect', 'my garchomp earthquake their gengar protected', 'my garchomp brn', 'weather sun', 'terrain electric', 'their charizard mega',
  ]);
});

test('the WON!/LOST banners give the result (ours is on the left), once; the next battle starts fresh', () => {
  const banner = (text, x) => [line(text, x, 0.57), line('cedrick', 0.26, 0.85)];
  assert.deepEqual(notes([banner('WON!', 0.2), banner('LOST,', 0.55)]).map((n) => n.result), ['win']);
  assert.deepEqual(notes([[line('WOND,', 0.56, 0.6)]]).map((n) => n.result), ['loss']);
  assert.deepEqual(notes([[line('lose', 0.69, 0.86)], [line('lose', 0.3, 0.5)]]).map((n) => n.result).filter(Boolean), []);
  const out = notes([
    [line('The battle has ended due to a forfeit.')],
    [line('You defeated ari_16!')],
    banner('WON!', 0.17),
    [line('Get ready to battle IE!')],
    [line('Get ready to battle IEl')],
    banner('LOST', 0.17),
  ]);
  assert.deepEqual(out.map((n) => [n.text, n.forfeit ?? null]), [['won', true], ['new battle', null], ['lost', false]]);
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

test('ability popups: "Salamence\'s" over "Intimidate" (theirs on the right), once each; a garbled nickname is kept as one', () => {
  const n = { ...names, species: [...names.species, 'Salamence', 'Pelipper'], abilities: ['Intimidate', 'Drizzle', 'Rough Skin', 'Sand Stream'] };
  const popup = (owner, ability, x) => [line(owner, x, 0.425), line(ability, x + 0.01, 0.464)];
  const out = notes([
    [line('The opposing Salamence used Protect!')],
    popup("Salamence's", 'Intimidate', 0.763),
    popup("Salamence's", 'Intimidate', 0.763),
    [line('Garchomp used Rock Slide!')],
    popup("Salamence's", 'Intimidate', 0.763),
    popup("Arcanine's", 'Intimidate', 0.14),
    popup("Garchomp's", 'Sitrus Berry', 0.14),
    popup("AUN/-'S", 'Drizzle', 0.692),
  ], n);
  const abil = out.filter((x) => x.ability);
  assert.deepEqual(abil.map((x) => x.text), ['their salamence ability intimidate', 'my arcanine ability intimidate', 'their aun ability drizzle']);
  assert.deepEqual(abil.at(-1).refs, [{ them: true, mon: 'AUN', nick: true }]);
  const c = parseClause('their salamence ability intimidate', [{ tag: 'them:Salamence', side: 'them', field: true, names: ['Salamence'], moves: [] }]);
  assert.deepEqual([c.kind, c.tag, c.ability], ['ability', 'them:Salamence', 'Intimidate']);
});

test('a move from a name that can\'t be read goes to the one out there that could have used it', () => {
  const n = { ...names, movesOf: { Gengar: ['Shadow Ball', 'Protect'], Charizard: ['Heat Wave', 'Protect'], Garchomp: ['Rock Slide'], Arcanine: ['Flare Blitz'] } };
  const out = notes([
    [line('ari_16 sent out Gengar and Charizard!')],
    [line('The opposing Gxqzt7 used Heat Wave!')],
    [line('The opposing Gxqzt7 used Protect!')],
    [line('Gaxxxxx used Rock Slide!')],
  ], n);
  assert.deepEqual(out.map((x) => x.text).filter((t) => !t.endsWith(' in')), ['their charizard heat wave']);
});

test('stat changes: one or two Pokémon, one or more stats, by how much; only for ones out there', () => {
  const out = notes([
    [line('ari_16 sent out Gengar and Charizard!')],
    [line('Go! Whimsicott and Garchomp!')],
    [line('The opposing Charizard\'s Attack and Defense rose!')],
    [line('Whimsicott and Garchomp\'s Attack fell!')],
    [line('The opposing Gengar and the opposing Charizard\'s Attack fell!')],
    [line('Garchomp\'s Sp. Def harshly fell!')],
    [line('Arcanine\'s Attack fell!')],
    [line('The opposing Gengar\'s Sp. Atk rose sharply!')],
    [line('The opposing Gengar\'s accuracy fell!')],
  ]);
  assert.deepEqual(out.map((x) => x.text).filter((t) => t.includes(' stat ')), [
    'their charizard stat atk+1 def+1',
    'my whimsicott stat atk-1', 'my garchomp stat atk-1',
    'their gengar stat atk-1', 'their charizard stat atk-1',
    'my garchomp stat spd-2',
    'their gengar stat spa+2',
  ]);
  const c = parseClause('their charizard stat atk+1 def+1', [{ tag: 'them:Charizard', side: 'them', field: true, names: ['Charizard'], moves: [] }]);
  assert.deepEqual([c.kind, c.tag, c.boosts], ['boost', 'them:Charizard', { atk: 1, def: 1 }]);
});

test('someone in front of the TV for a second or more is one "camera blocked" note; the game\'s trainers are not', () => {
  const reader = createReader(names);
  const person = [[0, 0, 0.5, 0.98, 0.66]];
  const trainer = [[0.39, 0.19, 0.13, 0.54, 0.7]];
  const frames = [trainer, trainer, trainer, person, person, [], person, person, [], [], [], person, person];
  frames.forEach((people) => reader.push([], people));
  assert.equal(reader.blocked, false);
  reader.push([line('Go! Whimsicott and Garchomp!')]);
  [person, person, person].forEach((people) => reader.push([], people));
  assert.equal(reader.blocked, true);
  assert.deepEqual(notesFrom(reader.events).map((n) => [n.text, n.blocked]), [
    ['camera blocked', true], ['my whimsicott in', undefined], ['my garchomp in', undefined], ['camera blocked', true],
  ]);
});

test('a garbled nickname reads like the one it is, not like others', () => {
  assert.ok(nickLike('AD', 'AUW'));
  assert.ok(nickLike('AUN/-', 'AUW'));
  assert.ok(nickLike('Juqueque', 'Tuqueque'));
  assert.ok(!nickLike('ujny', 'AUW'));
  assert.ok(!nickLike('El Sapo', 'aquafalo'));
  assert.ok(!nickLike('--', 'AUW'));
});

test('nicknames: titles from marks, misreads of known ones, one-frame misreads, ones we never saw come out', () => {
  const n = { ...names, species: [...names.species, 'Absol', 'Indeedee-F', 'Armarouge', 'Sneasler', 'Greninja'], moves: [...names.moves, 'Psycho Cut', 'Helping Hand', 'Close Combat', 'Expanding Force', 'Earth Power'] };
  const twice = (text) => [[line(text)], [line(text)]];
  const out = notes([
    ...twice('Lyra sent out Lefte and Sheik the Kalos Champion!'),
    [line('Go! Garchomp and Arcanine!')],
    ...twice("The opposing Sheik's Absolite Z is reacting to Lyra's Omni Ring!"),
    [line('The opposing Sheik has Mega Evolved into Mega Abs')],
    [line('The opposing Sheik has Mega Evolved into Mega Absol!')],
    [line('The opposing Sheik used Psycho Cut!')],
    [line('The opposing Sheik fainted!')],
    // One frame of a misread name is not a Pokémon; two of a misread of a known one is that one.
    [line('Lyra sent out ujny)')],
    ...twice('Lyra sent out Auru!'),
    [line('Lyra sent outAurv!')],
    [line('Garchomp used Earth Power!')],
    [line("It's super effective on the opposing Auru!")],
    [line('The opposing Auru used Expanding Force!')],
    [line('The opposing Auru fainted!')],
    // Its switch-in went unread: a name that acts with a spot of theirs open is that one.
    [line('The opposing Impa used Close Combat!')],
    [line('The opposing Impa used Close Combat!')],
    [line('The opposing Greninja\'s Greninjite is reacting to =7\'s Omni Ring!')],
  ], n);
  assert.deepEqual(out.map((x) => x.text), [
    'their lefte in', 'their sheik in', 'my garchomp in', 'my arcanine in', 'their sheik is absol', 'their sheik mega', 'their sheik psycho cut',
    'their sheik ko', 'their auru in', 'my garchomp earth power', 'their auru expanding force', 'their auru ko', 'their impa in', 'their impa close combat',
  ]);
  assert.deepEqual(out.filter((x) => x.identify).map((x) => [x.text, x.identify]), [['their sheik is absol', 'Absol'], ['their sheik mega', 'Absol']]);
  assert.deepEqual(out.find((x) => x.move === 'Earth Power').effects, [{ them: true, mon: 'Auru', nick: true, eff: 'super' }]);
  assert.ok(out.filter((x) => x.text.startsWith('their impa')).every((x) => x.refs[0].nick));
  assert.equal(stoneSpecies('Charizardite X', ['Charizard', 'Charmander']), 'Charizard');
  assert.equal(stoneSpecies('Frosassite', ['Froslass', 'Frosmoth']), 'Froslass');
  assert.equal(stoneSpecies('Lucarionite', ['Lucario']), 'Lucario');
});
