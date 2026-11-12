import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchScore, norm, parseClause, parseTurnText, splitClauses } from '../public/quicklog.js';

// The last real game: a mirror of Tyranitar, Arcanine and Whimsicott.
const mon = (side, name, field, moves) => ({ tag: `${side}:${side === 'you' ? name.toLowerCase() : name}`, side, names: [name], field, moves });
const mons = [
  mon('you', 'Whimsicott', true, ['Tailwind', 'Moonblast', 'Encore', 'Protect']),
  mon('you', 'Arcanine', true, ['Flare Blitz', 'Extreme Speed', 'Play Rough', 'Protect']),
  mon('you', 'Gliscor', false, ['High Horsepower', 'Protect', 'Toxic', 'Knock Off']),
  mon('you', 'Tyranitar', false, ['Rock Slide', 'Knock Off', 'Protect', 'Low Kick']),
  mon('them', 'Glimmora', true, ['Toxic Spikes', 'Power Gem', 'Sludge Bomb', 'Spiky Shield', 'Toxic']),
  mon('them', 'Sylveon', true, ['Hyper Voice', 'Protect', 'Wish', 'Quick Attack']),
  mon('them', 'Tyranitar', false, ['Rock Slide', 'Knock Off', 'Protect', 'Low Kick']),
  mon('them', 'Arcanine', false, ['Flare Blitz', 'Extreme Speed', 'Will-O-Wisp', 'Protect']),
  mon('them', 'Aerodactyl', false, ['Rock Slide', 'Wide Guard', 'Tailwind', 'Protect']),
];

test('matchScore: exact, initials, prefix, substring, in-order letters', () => {
  assert.equal(matchScore('moonblast', 'Moonblast'), 100);
  assert.equal(matchScore('rs', 'Rock Slide'), 90);
  assert.ok(matchScore('whim', 'Whimsicott') >= 80);
  assert.equal(matchScore('chomp', 'Garchomp'), 60);
  assert.equal(matchScore('ttar', 'Tyranitar'), 45);
  assert.equal(matchScore('xyz', 'Tyranitar'), 0);
  assert.equal(norm('Will-O-Wisp'), 'willowisp');
});

test('splitClauses: commas, semicolons, new lines, periods and "then"', () => {
  assert.deepEqual(splitClauses('glim toxic spikes, sylv protect; whim moonblast sylv\narc in. ttar 120 then next'),
    ['glim toxic spikes', 'sylv protect', 'whim moonblast sylv', 'arc in', 'ttar 120', 'next']);
});

test('moves: actor, multi-word move, target, HP left', () => {
  const [a, b, c] = parseTurnText('glim toxic spikes, sylv protect, whim moonblast sylv 40', mons);
  assert.deepEqual([a.kind, a.by, a.move, a.target], ['move', 'them:Glimmora', 'Toxic Spikes', null]);
  assert.deepEqual([b.by, b.move], ['them:Sylveon', 'Protect']);
  assert.deepEqual([c.by, c.move, c.target], ['you:whimsicott', 'Moonblast', 'them:Sylveon']);
  assert.deepEqual(c.hp, [{ tag: 'them:Sylveon', value: 40, unit: null, drop: false }]);
});

test('moves: initials, spread hits on two targets, KO and "lost" amounts', () => {
  const rs = parseClause('ttar rs arc 54 sylv ko', mons);
  // Tyranitar is on neither field here, so the one whose moves fit wins the tie; theirs on a tie.
  assert.equal(rs.move, 'Rock Slide');
  assert.deepEqual(rs.hp.map((h) => [h.tag, h.value]), [['you:arcanine', 54], ['them:Sylveon', 0]]);
  const hv = parseClause('sylv hyper voice whim -60 arc -45', mons);
  assert.deepEqual(hv.hp.map((h) => [h.tag, h.value, h.drop]), [['you:whimsicott', 60, true], ['you:arcanine', 45, true]]);
});

test('critical hits', () => {
  assert.deepEqual([parseClause('sylv crit', mons).kind, parseClause('sylv crit', mons).tag], ['crit', 'them:Sylveon']);
  assert.equal(parseClause('crit', mons).kind, 'crit');
  assert.equal(parseClause('whim moonblast sylv 40 crit', mons).kind, 'move');
});

test('HP from burn, sand or an item is its own change', () => {
  const burn = parseClause('my arcanine 160hp burn', mons);
  assert.deepEqual([burn.kind, burn.tag, burn.cause, burn.hp[0].value], ['hp', 'you:arcanine', 'burn', 160]);
  assert.equal(parseClause('sylv 34% sand', mons).cause, 'sand');
  assert.equal(parseClause('whim 80 lefties', mons).cause, 'item');
});

test('mirror species: side words, field and known moves pick the right one', () => {
  assert.equal(parseClause('arc flare blitz sylv', mons).by, 'you:arcanine'); // ours is on the field
  assert.equal(parseClause('their arc flare blitz whim', mons).by, 'them:Arcanine');
  assert.equal(parseClause('arc will-o-wisp whim', mons).by, 'them:Arcanine'); // only theirs runs it
  assert.equal(parseClause('my ttar rock slide', mons).by, 'you:tyranitar');
});

test('switches, faints, status, HP fixes and ending the turn', () => {
  assert.deepEqual(parseClause('aero in for glim', mons), { text: 'aero in for glim', kind: 'in', tag: 'them:Aerodactyl', out: 'them:Glimmora', ambiguous: false });
  assert.equal(parseClause('switch gliscor for whim', mons).out, 'you:whimsicott');
  assert.equal(parseClause('glim out', mons).kind, 'out');
  assert.equal(parseClause('glim fainted', mons).kind, 'faint');
  assert.deepEqual(parseClause('arc is burned', mons).status, 'brn');
  assert.equal(parseClause('whim sleep', mons).status, 'slp');
  assert.equal(parseClause('glim toxic spikes', mons).kind, 'move'); // "toxic" isn't read as a status
  assert.deepEqual(parseClause('whim 88', mons).hp, [{ tag: 'you:whimsicott', value: 88, unit: null, drop: false }]);
  assert.equal(parseClause('sylv 40%', mons).hp[0].unit, 'pct');
  assert.equal(parseClause('next', mons).kind, 'end');
  assert.equal(parseClause('end turn', mons).kind, 'end');
});

test('Mega Evolution and using the suggested moves', () => {
  assert.deepEqual(parseClause('aero mega', mons), { text: 'aero mega', kind: 'mega', tag: 'them:Aerodactyl', ambiguous: false });
  assert.equal(parseClause('glim mega evolves', mons).kind, 'mega');
  assert.equal(parseClause('glim mega drain sylv', mons).kind, 'move'); // a move that starts with "mega"
  assert.equal(parseClause('sug', mons).kind, 'plan');
  assert.equal(parseClause('plan', mons).kind, 'plan');
});

test('weather and terrain', () => {
  assert.deepEqual(parseClause('weather sand', mons), { text: 'weather sand', kind: 'weather', value: 'sand' });
  assert.deepEqual(parseClause('terrain psychic', mons), { text: 'terrain psychic', kind: 'terrain', value: 'psychic' });
  assert.equal(parseClause('grassy terrain', mons).value, 'grassy');
  assert.deepEqual(parseClause('terrain none', mons), { text: 'terrain none', kind: 'terrain', value: null });
  assert.equal(parseClause('weather ended', mons).value, null);
});

test('unknown moves are kept as typed, unknown Pokémon are errors', () => {
  const c = parseClause('sylv calm mind', mons);
  assert.deepEqual([c.move, c.known], ['Calm Mind', false]);
  const b = parseClause('their glimmora blizzard my gliscor 100hp my whimsicott 0hp', mons);
  assert.deepEqual([b.move, b.target, b.hp.map((h) => h.tag)], ['Blizzard', 'you:gliscor', ['you:gliscor', 'you:whimsicott']]);
  assert.equal(b.spread, true, 'HP on two of ours: it hit both');
  assert.equal(parseClause('my arcanine extreme speed my arcanine 171hp their glimmora 0%', mons).spread, undefined, 'its own HP is not a second target');
  assert.match(parseClause('zzz protect', mons).error, /Who's/);
  assert.match(parseClause('sylv', mons).error, /What did/);
});

test('its own HP first (recoil, Rough Skin) is not its target', () => {
  const c = parseClause('my arcanine extreme speed my arcanine 171hp their glimmora 0%', mons);
  assert.equal(c.target, 'them:Glimmora');
  assert.deepEqual(c.hp.map((h) => h.tag), ['you:arcanine', 'them:Glimmora']);
});
