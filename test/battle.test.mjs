import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attackType, speedBound, changesSpeed, bestMove, damage, damageClue, duel, duelWeather, effectiveness, evaluatePlan, hitMult, orderClue, priorityOf, rankPlans, calcStats, speedOf, withStatus, typeHoles, endeavor, endOfTurnLoss, heroForm, trickRoomSetters, trickRoomWeight, hurtsUser, canAffect, withBoosts, evaluateLineup, fitWinChance, rankAgreement, synergies, speedAxis, moveHabits, usesMove, pairPlan, sendInPicks, pairTurn, doublesEdge, DOUBLES_WEIGHT } from '../public/battle.js';
import { ours, theirs, roster, plan, PLANS } from './fixtures.mjs';

test('type chart: dual types multiply, abilities override', () => {
  assert.equal(effectiveness('Rock', ['Fire', 'Flying']), 4);
  assert.equal(effectiveness('Ground', ['Ground', 'Flying']), 0);
  assert.equal(effectiveness('Fairy', ['Ghost', 'Poison']), 0.5);
  assert.equal(effectiveness('Ground', ['Steel'], 'Levitate'), 0);
});

test('weather: Weather Ball takes the weather type, sand shields Rock types from special hits', () => {
  assert.equal(hitMult({ name: 'Weather Ball', type: 'Normal', cls: 'special' }, ['Grass'], null, 'sun'), 3);
  assert.equal(hitMult({ name: 'Moonblast', type: 'Fairy', cls: 'special' }, ['Rock', 'Dark'], null, 'sand'), 1.33);
});

test('terrain: Psychic blocks priority into grounded targets, Grassy halves Earthquake, boosts need the attacker grounded', () => {
  const arc = ours('arcanine');
  const chomp = ours('garchomp');
  const es = arc.moves.find((m) => m.name === 'Extreme Speed');
  const eq = chomp.moves.find((m) => m.name === 'Earthquake');
  assert.ok(damage(arc, chomp, es) > 0);
  assert.equal(damage(arc, chomp, es, { terrain: 'psychic' }), 0);
  assert.ok(damage(arc, theirs('Charizard'), es, { terrain: 'psychic' }) > 0, 'Flying types are not grounded');
  assert.ok(Math.abs(damage(chomp, arc, eq, { terrain: 'grassy' }) / damage(chomp, arc, eq) - 0.5) < 0.05);
  const glide = { name: 'Grassy Glide', type: 'Grass', cls: 'physical', power: 55, priority: 0 };
  const grass = { name: 'Test', types: ['Grass'], ability: 'Overgrow', stats: arc.stats, moves: [glide] };
  assert.equal(priorityOf(grass, glide), 0);
  assert.equal(priorityOf(grass, glide, 'grassy'), 1);
  assert.ok(Math.abs(damage(grass, arc, glide, { terrain: 'grassy' }) / damage(grass, arc, glide) - 1.3) < 0.05);
});

test('Champions stats: HP = base + SP + 75, others scale with nature', () => {
  const s = calcStats({ hp: 60, atk: 67, def: 85, spa: 77, spd: 75, spe: 116 }, { hp: 2, spa: 32, spe: 32 }, 'Timid');
  assert.equal(s.hp, 137);
  assert.equal(s.spe, 184);
  assert.equal(s.atk, 78);
});

test('damage: Tyranitar Rock Slide on Mega Charizard Y is a big 4× hit', () => {
  const pct = damage(ours('tyranitar'), theirs('Charizard'), ours('tyranitar').moves.find((m) => m.name === 'Rock Slide'));
  assert.ok(pct > 100, `expected an OHKO, got ${pct.toFixed(0)}%`);
});

test('damage: Gliscor takes nothing from Ground or Electric moves', () => {
  const g = ours('gliscor');
  const steelix = theirs('Steelix');
  const toxtricity = theirs('Toxtricity');
  assert.equal(damage(steelix, g, steelix.moves.find((m) => m.name === 'High Horsepower')), 0);
  assert.equal(damage(toxtricity, g, toxtricity.moves.find((m) => m.name === 'Overdrive')), 0);
});

test('duel: Gliscor beats Toxtricity one-on-one', () => {
  assert.ok(duel(ours('gliscor'), theirs('Toxtricity')).win);
});

test('duel: Mega Steelix walls Gliscor alone (250 Def); Arcanine’s Flare Blitz is the answer', () => {
  assert.equal(duel(ours('gliscor'), theirs('Steelix')).win, false);
  assert.ok(duel(ours('arcanine'), theirs('Steelix')).win);
});

test('duel: Arcanine loses to Mega Gengar without Tailwind (the Nov 10 loss), wins with it', () => {
  const plain = duel(ours('arcanine'), theirs('Gengar'));
  assert.equal(plain.win, false);
  assert.equal(plain.first, false, 'Gengar should move first');
  assert.ok(duel(ours('arcanine'), theirs('Gengar'), { tailwind: true }).win);
});

test('duel: Extreme Speed is never picked against a Ghost', () => {
  assert.notEqual(duel(ours('arcanine'), theirs('Gengar'), { tailwind: true }).ourMove, 'Extreme Speed');
});

test('bestMove: Arcanine picks Flare Blitz on Steelix, never Extreme Speed on Gengar', () => {
  assert.equal(bestMove(ours('arcanine'), theirs('Steelix')).move, 'Flare Blitz');
  assert.notEqual(bestMove(ours('arcanine'), theirs('Gengar')).move, 'Extreme Speed');
});

test('duel: Focus Sash survives one hit', () => {
  const w = ours('whimsicott');
  const d = duel(theirs('Charizard'), w, { weather: 'sun' });
  assert.ok(d.ourHits >= 2);
});

test('weather only counts when its setter is in the duel, and Cloud Nine cancels it', () => {
  assert.equal(duelWeather(ours('arcanine'), theirs('Steelix')), null, 'Tyranitar’s sand should not boost Steelix vs Arcanine');
  assert.equal(duelWeather(ours('tyranitar'), theirs('Steelix')), 'sand');
  assert.equal(duelWeather(ours('arcanine'), theirs('Charizard')), 'sun', 'Mega Charizard Y brings its own sun');
  assert.equal(duelWeather(ours('tyranitar'), theirs('Charizard')), 'sand', 'slower setter’s weather stays');
  assert.equal(duelWeather(ours('tyranitar'), theirs('Drampa')), null);
  assert.equal(duelWeather(ours('arcanine'), theirs('Steelix'), { weather: 'rain', fixed: true }), 'rain');
});

test('our own sand makes Mega Steelix win vs Arcanine (Sand Force), so it must not be assumed', () => {
  assert.equal(duel(ours('arcanine'), theirs('Steelix'), { weather: 'sand' }).win, false);
  assert.ok(duel(ours('arcanine'), theirs('Steelix'), { weather: duelWeather(ours('arcanine'), theirs('Steelix')) }).win);
});

const evalAll = (opps) => {
  const theirTeam = opps.map(theirs);
  const evals = PLANS.map((p) => evaluatePlan(p.slots.map(ours), theirTeam));
  return { evals, order: rankPlans(evals) };
};

test('lead order counts: vs Fake Out + sun leads, leading Gliscor beats leading Whimsicott with the same four', () => {
  const { evals } = evalAll(['Incineroar', 'Torkoal', 'Tinkaton', 'Rillaboom', 'Sinistcha', 'Garchomp']);
  const steel = evals[PLANS.indexOf(plan('Steel'))];
  const sun = evals[PLANS.indexOf(plan('Sun'))];
  assert.ok(sun.score > steel.score, `sun ${sun.score} vs steel ${steel.score}`);
});

test('only one best fit even when two plans bring the same four', () => {
  const { order } = evalAll(['Volcarona', "Sirfetch'd", 'Steelix', 'Drampa', 'Tauros', 'Scovillain']);
  assert.equal(order.length, PLANS.length);
  assert.equal(new Set(order).size, order.length);
});

test('exactly one best fit, and every plan gets reasons for each opponent', () => {
  const { evals, order } = evalAll(['Charizard', 'Steelix', 'Whimsicott', 'Gengar', 'Drampa', 'Azumarill']);
  assert.equal(new Set(order).size, PLANS.length);
  for (const e of evals) assert.equal(e.rows.length, 6);
});

test('vs the Mega Gengar / Charizard team (the Nov 10 loss), Default with Tyranitar + Sylveon ranks first', () => {
  const { evals, order } = evalAll(['Charizard', 'Steelix', 'Whimsicott', 'Gengar', 'Drampa', 'Azumarill']);
  assert.equal(PLANS[order[0]].title, 'Default', `order: ${order.map((i) => PLANS[i].title).join(' > ')}`);
  const fighting = evals[PLANS.indexOf(plan('Fighting'))];
  assert.notEqual(fighting.rows.find((r) => r.o.name === 'Charizard').status, 'strong', 'Fighting/Ground has no clean Charizard answer');
  const gengar = evals[order[0]].rows.find((r) => r.o.name === 'Gengar');
  assert.equal(gengar.answers[0].p.name, 'Tyranitar');
});

test('Fake Out leads flag your Tailwind setter', () => {
  const e = evaluatePlan(plan('Default').slots.map(ours), ['Incineroar', 'Torkoal', 'Rillaboom', 'Tinkaton'].map(theirs));
  assert.ok(e.notes.some((n) => n.kind === 'fakeout'));
});

test('duel: a weakened opponent can be finished by something that loses at full HP', () => {
  const whim = ours('whimsicott');
  const zard = theirs('Charizard');
  assert.equal(duel(whim, zard, {}).win, false);
  assert.equal(duel(whim, zard, { theirHp: 15 }).win, true);
});

test('duel: our HP left and their Tailwind change who wins', () => {
  const arc = ours('arcanine');
  const venu = theirs('Venusaur');
  assert.equal(duel(arc, venu, {}).win, false, 'Focus Sash survives Flare Blitz and Venusaur moves first');
  assert.equal(duel(arc, venu, { theirHp: 90 }).win, true, 'below full HP the Sash no longer works');
  assert.equal(duel(arc, theirs('Aerodactyl'), { ourHp: 10 }).win, false);
  assert.equal(duel(ours('garchomp'), theirs('Aerodactyl'), { tailwind: true }).first, true);
  assert.equal(duel(ours('garchomp'), theirs('Aerodactyl'), { tailwind: true, theirTailwind: true }).first, false);
});

test('orderClue: flags a slower Pokémon moving first, not priority or Prankster', () => {
  const whim = ours('whimsicott');
  const venu = theirs('Venusaur');
  const moonblast = whim.moves.find((m) => m.name === 'Moonblast');
  const tailwind = whim.moves.find((m) => m.name === 'Tailwind');
  const sludge = venu.moves.find((m) => m.name === 'Sludge Bomb');
  assert.ok(orderClue({ mon: venu, move: sludge }, { mon: whim, move: moonblast }));
  assert.equal(orderClue({ mon: whim, move: moonblast }, { mon: venu, move: sludge }), null);
  assert.equal(orderClue({ mon: whim, move: tailwind }, { mon: venu, move: sludge }), null);
  assert.equal(orderClue({ mon: venu, move: sludge }, { mon: whim, move: moonblast }, { trickRoom: true }), null);
});

test('orderClue: Grassy Glide from a Grassy Surge Pokémon is priority, not a Speed clue', () => {
  const rilla = theirs('Rillaboom');
  const chomp = ours('garchomp');
  const glide = rilla.moves.find((m) => m.name === 'Grassy Glide');
  const slide = chomp.moves.find((m) => m.name === 'Rock Slide');
  assert.equal(rilla.ability, 'Grassy Surge');
  assert.ok(speedOf(rilla) < speedOf(chomp));
  assert.equal(orderClue({ mon: rilla, move: glide }, { mon: chomp, move: slide }), null);
  assert.ok(orderClue({ mon: { ...rilla, ability: 'Overgrow' }, move: glide }, { mon: chomp, move: slide }));
});

test('speedBound: moving first sets a floor on their Speed, moving second a ceiling; Trick Room, Tailwind, paralysis and priority count', () => {
  const whim = ours('whimsicott');
  const venu = theirs('Venusaur');
  const moonblast = whim.moves.find((m) => m.name === 'Moonblast');
  const sludge = venu.moves.find((m) => m.name === 'Sludge Bomb');
  const raw = venu.stats.spe;
  const ourSpe = speedOf(whim);
  const v = { mon: venu, move: sludge };
  const w = { mon: whim, move: moonblast };
  assert.deepEqual(speedBound(v, w, raw, true), { min: ourSpe });
  assert.deepEqual(speedBound(v, w, raw, false), { max: ourSpe });
  assert.deepEqual(speedBound(v, w, raw, true, { trickRoom: true }), { max: ourSpe });
  assert.deepEqual(speedBound(v, w, raw, true, { tailwind: true }), { min: ourSpe * 2 });
  assert.deepEqual(speedBound(v, w, raw, true, { theirTailwind: true }), { min: Math.ceil(ourSpe / 2) });
  assert.ok(speedBound({ mon: withStatus(venu, 'par'), move: sludge }, w, raw, true).min >= ourSpe * 2 - 2, 'paralysed and still first: twice as fast');
  assert.equal(speedBound(v, { mon: whim, move: whim.moves.find((m) => m.name === 'Tailwind') }, raw, false), null, 'Prankster decided it');
  assert.equal(changesSpeed('Icy Wind'), true);
  assert.equal(changesSpeed('Moonblast'), false);
});

test('resist berries halve the first super-effective hit only; Assault Vest cuts special hits', () => {
  const ttar = ours('tyranitar');
  const star = theirs('Staraptor');
  const cc = star.moves.find((m) => m.name === 'Close Combat');
  const plain = { ...ttar, item: '' };
  const chople = { ...ttar, item: 'Chople Berry' };
  assert.ok(Math.abs(damage(star, chople, cc, { firstHit: true }) / damage(star, plain, cc) - 0.5) < 0.01);
  assert.equal(damage(star, chople, cc), damage(star, plain, cc), 'eaten after the first hit');
  const d = duel(chople, star);
  assert.ok(d.theirHits >= 2 || damage(star, chople, cc, { firstHit: true }) < 100, 'the berry should let it take one Close Combat');
  const sylv = ours('sylveon');
  const voice = sylv.moves.find((m) => m.name === 'Hyper Voice');
  const gar = theirs('Garchomp');
  assert.ok(Math.abs(damage(sylv, { ...gar, item: 'Assault Vest' }, voice) / damage(sylv, { ...gar, item: '' }, voice) - 2 / 3) < 0.03);
});

test('hurtsUser: recoil, Life Orb and contact into Rough Skin cost HP; Earthquake does not', () => {
  const chomp = ours('garchomp');
  const arc = ours('arcanine');
  const eq = chomp.moves.find((m) => m.name === 'Earthquake');
  const blitz = arc.moves.find((m) => m.name === 'Flare Blitz');
  const es = arc.moves.find((m) => m.name === 'Extreme Speed');
  const theirChomp = { ...theirs('Garchomp'), ability: 'Rough Skin' };
  assert.equal(hurtsUser(chomp, eq, [theirs('Tinkaton')]), false);
  assert.equal(hurtsUser(chomp, eq, [theirChomp]), false, 'Earthquake makes no contact');
  assert.equal(hurtsUser(arc, blitz, [theirs('Tinkaton')]), true);
  assert.equal(hurtsUser(arc, es, [theirChomp]), true);
  assert.equal(hurtsUser({ ...chomp, item: 'Life Orb' }, eq, []), true);
  assert.equal(hurtsUser(chomp, null, []), true, 'a move we know nothing about might');
});

test('canAffect: Earthquake never touches Gliscor; Pixilate and Scrappy change who is immune', () => {
  const chomp = ours('garchomp');
  const eq = chomp.moves.find((m) => m.name === 'Earthquake');
  assert.equal(canAffect(chomp, ours('gliscor'), eq), false);
  assert.equal(canAffect(chomp, ours('arcanine'), eq), true);
  assert.equal(canAffect(chomp, { ...ours('arcanine'), item: 'Air Balloon' }, eq), false);
  const voice = { name: 'Hyper Voice', type: 'Normal', cls: 'special', power: 90 };
  const gengar = theirs('Gengar');
  assert.equal(canAffect({ ability: 'Pixilate' }, gengar, voice), true);
  assert.equal(canAffect({ ability: 'Cute Charm' }, gengar, voice), false);
  assert.equal(canAffect({ ability: 'Scrappy' }, gengar, { name: 'Double-Edge', type: 'Normal', cls: 'physical', power: 120 }), true);
  const levitate = { ...theirs('Gengar'), types: ['Ghost', 'Poison'], ability: 'Levitate' };
  assert.equal(canAffect(chomp, levitate, eq, false), true, 'a guessed Levitate does not rule a hit out');
  assert.equal(canAffect(chomp, levitate, eq, true), false);
});

test('Liquid Voice: Primarina’s Hyper Voice is Water, super effective on Arcanine and no longer stopped by Ghosts', () => {
  const prim = theirs('Primarina');
  assert.equal(prim.ability, 'Liquid Voice');
  const voice = prim.moves.find((m) => m.name === 'Hyper Voice');
  assert.equal(attackType(prim, voice), 'Water');
  assert.equal(attackType({ ability: 'Torrent' }, voice), 'Normal');
  assert.equal(attackType(prim, prim.moves.find((m) => m.name === 'Moonblast')), 'Fairy', 'only sound moves change');
  assert.equal(canAffect(prim, theirs('Gengar'), voice), true);
  const arc = ours('arcanine');
  const water = damage(prim, arc, voice);
  const normal = damage({ ...prim, ability: 'Torrent' }, arc, voice);
  assert.ok(water > normal * 1.9, `${water} vs ${normal}`);
});

test('damageClue: much more or less damage than the usual set suggests', () => {
  const aero = theirs('Aerodactyl');
  const ttar = ours('tyranitar');
  const slide = aero.moves.find((m) => m.name === 'Rock Slide');
  const expected = damage(aero, ttar, slide);
  assert.equal(damageClue(aero, ttar, slide, expected, 100 - expected), null);
  assert.equal(damageClue(aero, ttar, slide, expected * 2, 100 - expected * 2)?.kind, 'more');
  assert.equal(damageClue(aero, ttar, slide, 5, 95)?.kind, 'less');
  assert.equal(damageClue(aero, ttar, slide, 5, 0), null);
});

test('status: paralysis halves Speed, burn halves physical damage only, max HP override changes the %', () => {
  const ttar = ours('tyranitar');
  const zard = theirs('Charizard');
  const slide = ttar.moves.find((m) => m.name === 'Rock Slide');
  assert.equal(speedOf(withStatus(ttar, 'par')), Math.floor(ttar.stats.spe / 2));
  const burned = damage(withStatus(ttar, 'brn'), zard, slide);
  assert.ok(Math.abs(burned / damage(ttar, zard, slide) - 0.5) < 0.05);
  const whim = ours('whimsicott');
  const moon = whim.moves.find((m) => m.name === 'Moonblast');
  assert.equal(damage(withStatus(whim, 'brn'), zard, moon), damage(whim, zard, moon));
  const hit = zard.moves.find((m) => m.power && m.cls !== 'status');
  assert.ok(damage(zard, withStatus(whim, null, whim.stats.hp * 2), hit) < damage(zard, whim, hit));
  assert.equal(withStatus(ttar, null), ttar);
});

test('typeHoles: Default four is weak to Ground, Water and Steel, not to Fighting (two resist)', () => {
  const holes = typeHoles(plan('Default').slots.map(ours));
  const types = holes.map((h) => h.type);
  for (const t of ['Ground', 'Water', 'Steel']) assert.ok(types.includes(t), `${t} missing from ${types.join(', ')}`);
  assert.ok(!types.includes('Fighting'));
  for (const h of holes) assert.ok(h.weak.length >= 2 && h.weak.length > h.resist.length);
});

test('Mega form: the 4-0 game Moonblast did ~35% to a Gyarados that never Mega Evolved', () => {
  const whim = ours('whimsicott');
  const moonblast = whim.moves.find((m) => m.name === 'Moonblast');
  const base = theirs('Gyarados', 'base');
  const mega = theirs('Gyarados', 'mega');
  assert.deepEqual([base.types, base.ability], [['Water', 'Flying'], 'Intimidate']);
  assert.deepEqual([mega.types, mega.ability], [['Water', 'Dark'], 'Mold Breaker']);
  assert.ok(Math.abs(damage(whim, base, moonblast, {}) - 35) < 5);
  assert.ok(damage(whim, mega, moonblast, {}) > 50);
  assert.equal(theirs('Gyarados').ability, 'Mold Breaker'); // unmarked: most players Mega Evolve it
});

test('our Mega: Garchomp holding the Garchompite counts as Mega Garchomp (more Attack, less Speed, Sand Force)', () => {
  const mega = ours('garchomp');
  const base = ours('garchomp', 'base');
  assert.deepEqual([mega.ability, mega.stats.atk, mega.stats.spe], ['Sand Force', 244, 144]);
  assert.deepEqual([base.ability, base.stats.atk, base.stats.spe], ['Rough Skin', 200, 154]);
  assert.equal(ours('tyranitar').ability, 'Sand Stream'); // has a Mega, but no stone held
  const quake = mega.moves.find((m) => m.name === 'Earthquake');
  const target = theirs('Kingambit');
  assert.ok(damage(mega, target, quake, { weather: 'sand' }) > damage(mega, target, quake, {}) * 1.25);
});

test('Endeavor drops the target to the user\'s HP; Ghosts are immune', () => {
  const whim = theirs('Whimsicott');
  const ttar = ours('tyranitar');
  const pct = endeavor(whim, ttar, 1, 100);
  const hpLeft = Math.round(ttar.stats.hp * (1 - pct / 100));
  assert.ok(hpLeft >= 1 && hpLeft <= 3, `Tyranitar left at ${hpLeft} HP`);
  assert.equal(endeavor(whim, ttar, 100, 10), 0, 'a healthier user does nothing');
  assert.equal(endeavor(whim, theirs('Gengar'), 1, 100), 0);
});

test('end-of-turn HP loss: sand spares Rock/Ground/Steel, poison and burn chip, Leftovers heals', () => {
  const whim = { ...theirs('Whimsicott'), item: 'Focus Sash' };
  assert.equal(endOfTurnLoss(whim, { weather: 'sand' }), 100 / 16);
  assert.equal(endOfTurnLoss(ours('tyranitar'), { weather: 'sand' }) <= 0, true);
  assert.equal(endOfTurnLoss(whim, { status: 'psn' }), 100 / 8);
  assert.equal(endOfTurnLoss({ ...whim, item: 'Leftovers' }, { status: 'brn' }), 0);
  assert.equal(endOfTurnLoss({ ...whim, ability: 'Magic Guard' }, { weather: 'sand', status: 'psn' }), 0);
});

test('Palafin hits like Hero once it has switched out: Wave Crash goes from ~62% to a KO on Arcanine', () => {
  const zero = theirs('Palafin');
  const hero = heroForm(zero);
  const wave = zero.moves.find((m) => m.name === 'Wave Crash');
  assert.equal(hero.stats.atk - zero.stats.atk, 90);
  assert.ok(damage(zero, ours('arcanine'), wave) < 70);
  assert.ok(damage(hero, ours('arcanine'), wave) >= 100);
  assert.equal(heroForm(hero), hero, 'only turns Hero once');
});

test('Disguise soaks the first hit: Arcanine needs two Flare Blitzes on Mimikyu', () => {
  const mim = theirs('Mimikyu');
  assert.equal(duel(ours('arcanine'), { ...mim, ability: null }).ourHits, 1);
  const d = duel(ours('arcanine'), mim);
  assert.equal(d.ourHits, 2);
  assert.ok(d.win);
  assert.ok(duel(ours('arcanine'), mim, { theirHp: 80 }).ourHits === 1, 'a broken disguise (not at full HP) is gone');
});

test('Stance Change: Aegislash attacks from Blade Forme and is frail after it has attacked', () => {
  const aeg = theirs('Aegislash');
  const plain = { ...aeg, ability: null };
  const hit = aeg.moves.find((m) => m.name === 'Poltergeist');
  assert.ok(damage(aeg, ours('arcanine'), hit) > damage(plain, ours('arcanine'), hit) * 1.5);
  const d = duel(ours('arcanine'), aeg);
  assert.ok(d.first && d.win);
  assert.ok(d.ourPct > 150, 'Flare Blitz into Blade Forme');
});

test('a Mega that only some players use is judged both ways: the worse duel counts', () => {
  const both = { ...theirs('Garchomp', 'base'), alt: theirs('Garchomp', 'mega') };
  const lineup = PLANS[0].slots.map((id) => ours(id));
  const one = evaluatePlan(lineup, [theirs('Garchomp', 'base')]).rows[0];
  const two = evaluatePlan(lineup, [both]).rows[0];
  assert.ok(two.points <= one.points);
  assert.ok(two.answers.every((a) => duel(a.p, both.alt).win), 'an answer has to beat the Mega too');
});

test('vs Trick Room teams (the two Nov 11 losses), the Trick Room plan outscores the Tailwind plans', () => {
  const trPlan = ['tyranitar', 'garchomp', 'sylveon', 'arcanine'];
  const others = [['whimsicott', 'garchomp', 'sylveon', 'arcanine'], ['whimsicott', 'sylveon', 'tyranitar', 'arcanine'], ['whimsicott', 'garchomp', 'gliscor', 'arcanine']];
  for (const six of [['Farigiraf', 'Hatterene', 'Golisopod', 'Indeedee-F', 'Torkoal', 'Oranguru'], ['Runerigus', 'Armarouge', 'Steelix', 'Machamp', 'Golurk', 'Milotic']]) {
    const opps = six.map((n) => theirs(n));
    assert.ok(trickRoomSetters(opps).length);
    const fit = evaluatePlan(trPlan.map((id) => ours(id)), opps);
    assert.ok(fit.rows.every((r) => r.tr), 'each opponent is also judged under Trick Room');
    for (const s of others) assert.ok(fit.score > evaluatePlan(s.map((id) => ours(id)), opps).score, `${trPlan} vs ${s} on ${six}`);
  }
  assert.equal(evaluatePlan(trPlan.map((id) => ours(id)), [theirs('Garchomp'), theirs('Gyarados')]).rows[0].tr, undefined, 'no setter, no Trick Room');
});

test('pairPlan: Follow Me pulls single-target hits onto the redirector, so a spread move wins; Stalwart ignores it', () => {
  const options = [
    { move: 'Close Combat', target: 'B', pri: 0, dmg: { A: 30, B: 100 } },
    { move: 'Close Combat', target: 'A', pri: 0, dmg: { A: 30, B: 100 } },
    { move: 'Rock Slide', target: null, pri: 0, dmg: { A: 60, B: 60 } },
  ];
  const foes = (pull) => [{ id: 'A', left: 100, speed: 50, pull }, { id: 'B', left: 100, speed: 50 }];
  const pick = (pull, extra = {}) => pairPlan([{ id: 'x', speed: 100, options, ...extra }], foes(pull)).picks[0].opt;
  assert.equal(pick(0).target, 'B');
  assert.equal(pick(0.9).move, 'Rock Slide');
  assert.equal(pick(0.9, { unpulled: true }).target, 'B');
});

test('pairPlan: Wide Guard blanks spread moves so a single-target hit is preferred', () => {
  const options = [
    { move: 'Rock Slide', target: null, pri: 0, dmg: { A: 80, B: 80 } },
    { move: 'Iron Head', target: 'A', pri: 0, dmg: { A: 50, B: 0 } },
  ];
  const foes = (guard) => [{ id: 'A', left: 100, speed: 50, guard }, { id: 'B', left: 100, speed: 50 }];
  const pick = (guard) => pairPlan([{ id: 'x', speed: 100, options }], foes(guard)).picks[0].opt;
  assert.equal(pick(0).move, 'Rock Slide');
  assert.equal(pick(0.8).move, 'Iron Head');
});

test('Trick Room counts as often as they run it: Chandelure (under half) still counts, two setters add up, at most half', () => {
  const chand = theirs('Chandelure');
  const pct = chand.moves.find((m) => m.name === 'Trick Room').pct;
  assert.ok(pct >= 20 && pct < 50);
  assert.equal(trickRoomSetters([chand]).length, 0, 'not a usual setter');
  assert.ok(Math.abs(trickRoomWeight([chand]) - pct / 100) < 1e-9);
  const tr = (p) => ({ name: 'X', moves: [{ name: 'Trick Room', pct: p }] });
  assert.equal(trickRoomWeight([tr(10)]), 0, 'too rare to count');
  assert.ok(Math.abs(trickRoomWeight([tr(20), tr(20)]) - 0.36) < 1e-9);
  assert.equal(trickRoomWeight([tr(90)]), 0.5);
  const opps = ['Blastoise', 'Scizor', 'Chandelure', 'Sylveon', 'Bellibolt', 'Rillaboom'].map((n) => theirs(n));
  const fit = evaluatePlan(['whimsicott', 'sylveon', 'tyranitar', 'arcanine'].map((id) => ours(id)), opps);
  assert.ok(fit.rows.every((r) => r.tr), 'each of theirs is also judged under Trick Room');
  assert.deepEqual(fit.trickRoom.map((o) => o.name), ['Chandelure']);
  assert.ok(Math.abs(fit.trickRoomWeight - pct / 100) < 1e-9);
});

test('Intimidate: Mirror Armor bounces it back (Arcanine into Corviknight), Defiant turns it into a boost', () => {
  const corv = theirs('Corviknight');
  const flare = ours('arcanine').moves.find((m) => m.name === 'Flare Blitz');
  const plain = damage(ours('arcanine'), { ...corv, ability: null }, flare);
  assert.ok(Math.abs(damage(ours('arcanine'), corv, flare) - plain * 2 / 3) < 3);
  const brave = corv.moves.find((m) => m.name === 'Brave Bird');
  assert.ok(Math.abs(damage({ ...corv, ability: null }, ours('arcanine'), brave) - damage(corv, ours('arcanine'), brave) * 2 / 3) < 1, 'and ignores ours');
  assert.ok(damage({ ...corv, ability: 'Defiant' }, ours('arcanine'), brave) > damage({ ...corv, ability: null }, ours('arcanine'), brave) * 2);
});

test('stat stages scale stats; tracked stages replace the assumed Intimidate drop', () => {
  const chomp = ours('garchomp');
  const eq = chomp.moves.find((m) => m.name === 'Earthquake');
  const boosted = withBoosts(chomp, { atk: 2, spe: -1 });
  assert.equal(boosted.stats.atk, Math.floor(chomp.stats.atk * 2));
  assert.equal(boosted.stats.spe, Math.floor((chomp.stats.spe * 2) / 3));
  assert.equal(withBoosts(chomp, null), chomp);
  const gyara = { ...theirs('Gyarados'), ability: 'Intimidate' };
  const assumed = damage(chomp, gyara, { ...eq, type: 'Rock', name: 'Rock Slide' });
  const live = damage(withBoosts(chomp, {}), gyara, { ...eq, type: 'Rock', name: 'Rock Slide' });
  const dropped = damage(withBoosts(chomp, { atk: -1 }), gyara, { ...eq, type: 'Rock', name: 'Rock Slide' });
  assert.ok(live > assumed, 'in battle, Intimidate only counts once the camera reads the drop');
  assert.ok(Math.abs(dropped - assumed) / assumed < 0.05, 'a read -1 matches the assumed Intimidate');
});

test('synergy: partner-hitting spread moves, team weather, Fake Out support, shared weaknesses', () => {
  const mon = (name, types, moves, extra = {}) => ({ name, types, ability: null, item: null, moves: moves.map((m) => ({ priority: 0, ...m })), ...extra });
  const eq = { name: 'Earthquake', type: 'Ground', cls: 'physical', power: 100, spread: true, ally: true };
  const quaker = mon('Quaker', ['Ground'], [eq]);
  const flyer = mon('Flyer', ['Flying'], [{ name: 'Tailwind', type: 'Flying', cls: 'status' }]);
  const fire = mon('Fire', ['Fire'], [{ name: 'Fake Out', type: 'Normal', cls: 'physical', power: 40 }, { name: 'Flare Blitz', type: 'Fire', cls: 'physical', power: 120 }]);
  const pick = (xs, kind) => xs.find((x) => x.kind === kind);

  const spread = pick(synergies([quaker, flyer, fire]), 'spread');
  assert.equal(spread.points, -0.12, 'Flying partner immune (+0.25), Fire partner weak (-0.5), at half weight');
  assert.match(spread.text, /Fire \(super-effective\).*Flyer is immune/);

  assert.equal(pick(synergies([flyer, fire]), 'support').points, 0.5, 'Fake Out next to a Tailwind setter');
  assert.equal(pick(synergies([quaker, flyer]), 'support'), undefined);

  const sander = mon('Sander', ['Rock'], [], { weather: 'sand' });
  const sash = mon('Sash', ['Grass'], [], { item: 'Focus Sash' });
  const force = mon('Force', ['Ground'], [], { ability: 'Sand Force' });
  assert.equal(pick(synergies([sander, force]), 'weather').points, 0.25);
  assert.equal(pick(synergies([sander, sash]), 'weather').points, -0.25, 'sand breaks a Focus Sash');
  const rainer = mon('Rainer', ['Water'], [], { weather: 'rain' });
  assert.equal(pick(synergies([rainer, fire]), 'weather').points, -0.25, 'rain weakens a Fire attacker');
  assert.equal(pick(synergies([sander, rainer]), 'weather').points, -0.25, 'two weathers undo each other');

  const grass = mon('Grass', ['Grass'], []);
  const bug = mon('Bug', ['Bug'], []);
  const them = mon('Them', ['Fire'], [{ name: 'Heat Wave', type: 'Fire', cls: 'special', power: 95, spread: true, pct: 80 }], { lead: 60 });
  const s = synergies([grass, bug], [them]);
  assert.equal(pick(s, 'leadspread').points, -0.25, 'their likely lead spreads into both our leads');
  assert.equal(pick(s, 'holes').points, -0.25, 'both weak to a type they carry');
  const them2 = mon('Them2', ['Fire'], [{ name: 'Flamethrower', type: 'Fire', cls: 'special', power: 90, pct: 70 }]);
  assert.equal(pick(synergies([grass, bug], [them, them2]), 'holes').points, -0.5, 'two of theirs carry it: twice the cost');
  assert.equal(pick(synergies([grass, bug]), 'holes'), undefined, 'holes only count against a team that carries the type');

  const fast = (name, spe, moves = []) => mon(name, ['Normal'], moves, { stats: { spe } });
  const tw = pick(synergies([fast('Setter', 120, [{ name: 'Tailwind', type: 'Flying', cls: 'status' }]), fast('Slow', 80)], [fast('A', 100), fast('B', 170), fast('C', 70)]), 'tailwind');
  assert.equal(tw.points, 0.15, 'Tailwind lets the partner outspeed one more of theirs (A, not B or C)');
  const trSetter = fast('C', 70, [{ name: 'Trick Room', type: 'Psychic', cls: 'status', pct: 76 }]);
  const twTR = pick(synergies([fast('Setter', 120, [{ name: 'Tailwind', type: 'Flying', cls: 'status' }]), fast('Slow', 80)], [fast('A', 100), fast('B', 170), trSetter]), 'tailwind');
  assert.ok(twTR.points === 0.08 && /Trick Room/.test(twTR.text), 'half against a team with a Trick Room setter');

  const foes = [fast('A', 100), fast('B', 170), fast('C', 150), fast('D', 90)];
  const slowFour = [fast('A', 80), fast('B', 90), fast('C', 100), fast('D', 110)];
  const pace = pick(synergies(slowFour, foes), 'pace');
  assert.ok(pace && pace.points < 0 && /no Tailwind/.test(pace.text), 'no Tailwind: slow partners are stranded');
  assert.equal(pick(synergies([fast('Setter', 120, [{ name: 'Tailwind', type: 'Flying', cls: 'status' }]), ...slowFour.slice(1)], foes), 'pace'), undefined, 'Tailwind on the four: pace penalty off');
  const axis = speedAxis(slowFour, foes);
  assert.ok(axis.stranded.length >= 2 && axis.avg.tw > axis.avg.base, 'speed axis: Tailwind lifts the average outspeed count');

  const fits = evaluatePlan(['garchomp', 'whimsicott', 'arcanine', 'sylveon'].map((id) => ours(id)), [theirs('Garchomp'), theirs('Incineroar')]);
  assert.ok(fits.synergy.length && fits.score === fits.rows.reduce((a, r) => a + r.points, 0) + fits.leads.reduce((a, l) => a + l.points, 0)
    + fits.notes.reduce((a, n) => a + (n.points ?? 0), 0) + fits.synergy.reduce((a, x) => a + x.points, 0) + DOUBLES_WEIGHT * fits.doubles, 'synergy points are in the plan score');
  assert.ok(fits.speed?.avg, 'plan fit includes the speed axis');
});

test('two against two: a spread move counts on both foes, one that hits the partner costs', () => {
  const mon = (name, types, moves, spe = 100) => ({ name, types, ability: null, item: null, stats: { hp: 175, atk: 150, def: 100, spa: 150, spd: 100, spe }, moves: moves.map((m) => ({ priority: 0, ...m })) });
  const single = { name: 'Rock Smash', type: 'Rock', cls: 'physical', power: 75 };
  const slide = { name: 'Rock Slide', type: 'Rock', cls: 'physical', power: 75, spread: true };
  const quake = { name: 'Earthquake', type: 'Ground', cls: 'physical', power: 100, spread: true, ally: true };
  const foes = [mon('A', ['Fire'], [{ name: 'Tackle', type: 'Normal', cls: 'physical', power: 40 }], 50), mon('B', ['Flying'], [{ name: 'Tackle', type: 'Normal', cls: 'physical', power: 40 }], 50)];
  const partner = (types) => mon('Partner', types, [single]);
  assert.ok(pairTurn([mon('Slider', ['Rock'], [slide]), partner(['Normal'])], foes) > pairTurn([mon('Single', ['Rock'], [single]), partner(['Normal'])], foes), 'Rock Slide hits both');
  assert.ok(pairTurn([mon('Quaker', ['Ground'], [quake]), partner(['Flying'])], foes) > pairTurn([mon('Quaker', ['Ground'], [quake]), partner(['Fire'])], foes), 'Earthquake next to a Flying partner costs nothing');
  const edge = (moves) => doublesEdge([mon('X', ['Rock'], moves), partner(['Normal'])], foes);
  assert.ok(edge([slide]) > edge([single]), 'and the plan score sees it');
});

test('pairPlan: both of ours pick together, in the order they move', () => {
  const opt = (move, target, dmg, extra = {}) => ({ move, target, pri: 0, dmg, cost: 0, ...extra });
  const foes = [{ id: 'X', left: 100, speed: 100 }, { id: 'Y', left: 100, speed: 100 }];
  const pickOf = (r, id) => r.picks.find((p) => p.id === id).opt;

  // Left KOs X for sure; right could too, so it takes Y instead of overkilling X.
  let r = pairPlan([
    { id: 'L', speed: 150, options: [opt('Big', 'X', { X: 130 }), opt('Big', 'Y', { Y: 40 })] },
    { id: 'R', speed: 120, options: [opt('Hit', 'X', { X: 120 }), opt('Hit', 'Y', { Y: 70 })] },
  ], foes);
  assert.equal(pickOf(r, 'L').target, 'X');
  assert.equal(pickOf(r, 'R').target, 'Y');

  // Neither KOs X alone, together they do (and Y is barely scratched): both into X.
  r = pairPlan([
    { id: 'L', speed: 150, options: [opt('A', 'X', { X: 60 }), opt('A', 'Y', { Y: 10 })] },
    { id: 'R', speed: 120, options: [opt('B', 'X', { X: 55 }), opt('B', 'Y', { Y: 10 })] },
  ], foes);
  assert.equal(pickOf(r, 'L').target, 'X');
  assert.equal(pickOf(r, 'R').target, 'X');
  const last = r.picks.find((p) => p.id === 'R').hits[0];
  assert.ok(last.chance > 0.9 && last.step === 1, 'the slower one finishes it');

  // A shaky KO (about half the rolls) gets a backup hit when the other target can't be hurt much.
  r = pairPlan([
    { id: 'L', speed: 150, options: [opt('A', 'X', { X: 100 })] },
    { id: 'R', speed: 120, options: [opt('B', 'X', { X: 30 }), opt('B', 'Y', { Y: 15 })] },
  ], foes);
  assert.equal(pickOf(r, 'R').target, 'X');

  // Focus Sash: a KO-sized hit leaves it at 1 HP, so the partner finishes it.
  r = pairPlan([
    { id: 'L', speed: 150, options: [opt('A', 'X', { X: 150 }), opt('A', 'Y', { Y: 20 })] },
    { id: 'R', speed: 120, options: [opt('B', 'X', { X: 20 }), opt('B', 'Y', { Y: 30 })] },
  ], [{ id: 'X', left: 100, speed: 100, endure: true }, { id: 'Y', left: 100, speed: 100 }]);
  assert.equal(pickOf(r, 'L').target, 'X');
  assert.equal(pickOf(r, 'R').target, 'X');

  // Spread moves hit both; hurting our own partner costs points.
  r = pairPlan([
    { id: 'L', speed: 150, options: [opt('Quake', null, { X: 45, Y: 45 }, { cost: 0.1 }), opt('Single', 'X', { X: 60 })] },
  ], foes);
  assert.equal(pickOf(r, 'L').move, 'Quake');
  r = pairPlan([
    { id: 'L', speed: 150, options: [opt('Quake', null, { X: 45, Y: 45 }, { cost: 1 }), opt('Single', 'X', { X: 60 })] },
  ], foes);
  assert.equal(pickOf(r, 'L').move, 'Single');

  // Priority: a finishing hit that lands before the foe moves is worth more.
  r = pairPlan([
    { id: 'L', speed: 50, options: [opt('Quick', 'X', { X: 30 }, { pri: 1 }), opt('Slow', 'X', { X: 35 })] },
  ], [{ id: 'X', left: 25, speed: 100 }]);
  assert.equal(pickOf(r, 'L').move, 'Quick');

  // Both choices KO with the partner's follow-up: the harder hit wins (Power Gem over Dragon Pulse into Froslass).
  r = pairPlan([
    { id: 'L', speed: 200, options: [opt('Dragon Pulse', 'X', { X: 64 }), opt('Power Gem', 'X', { X: 81 })] },
    { id: 'R', speed: 100, options: [opt('Hyper Voice', null, { X: 61 })] },
  ], [{ id: 'X', left: 100, speed: 150 }]);
  assert.equal(pickOf(r, 'L').move, 'Power Gem');
});

test('sendInPicks: the one that finishes the job with the partner, unless it gets knocked out coming in', () => {
  const opt = (move, target, dmg) => ({ move, target, pri: 0, dmg, cost: 0 });
  const foes = [{ id: 'X', left: 60, speed: 100 }];
  const stay = { id: 'G', speed: 150, options: [opt('Pulse', 'X', { X: 35 })] };
  const strong = { id: 'S', speed: 80, options: [opt('Voice', 'X', { X: 40 })] };
  const weak = { id: 'A', speed: 120, options: [opt('Blitz', 'X', { X: 10 })] };
  const risk = (mon, pct, first) => [{ mon, foe: 'X', move: 'Slam', pct, left: 100, first }];
  let r = sendInPicks([
    { id: 'S', actors: [stay, strong], risks: risk('S', 30, true) },
    { id: 'A', actors: [stay, weak], risks: risk('A', 30, false) },
  ], foes);
  assert.equal(r[0].id, 'S', 'together they KO X');
  assert.equal(r[0].danger, 0);

  // The same one would be knocked out before it moves: the other goes in.
  r = sendInPicks([
    { id: 'S', actors: [stay, strong], risks: risk('S', 120, true) },
    { id: 'A', actors: [stay, weak], risks: risk('A', 30, false) },
  ], foes);
  assert.equal(r[0].id, 'A');
  assert.equal(r[1].danger, 1);
  assert.equal(r[1].threats[0].move, 'Slam');

  // Knocked out after it moves costs half; two foes that only KO together cost less.
  r = sendInPicks([{ id: 'S', actors: [stay, strong], risks: risk('S', 120, false) }], foes);
  assert.equal(r[0].danger, 0.5);
  r = sendInPicks([{ id: 'S', actors: [stay, strong], risks: [...risk('S', 60, true), { mon: 'S', foe: 'Y', move: 'Ball', pct: 50, left: 100, first: true }] }], foes);
  assert.equal(r[0].danger, 0.3);
});

test('move habits: how often one of ours really uses a move, and Tailwind credit scaled by it', () => {
  const log = (moves) => ({ turns: moves.map((move, i) => ({ turn: i + 1, by: 'you:glis', move })) });
  const h = moveHabits([log(['Knock Off', 'Tailwind']), log(['Knock Off']), log(['High Horsepower']), { turns: [] }, log(['Protect'])], 'glis');
  assert.equal(h.battles, 4, 'only battles where it made a move');
  assert.equal(h.rates.Tailwind, (1 + 1) / (4 + 2));
  assert.equal(usesMove({ habits: h }, 'Tailwind'), 1 / 3);
  assert.equal(usesMove({ habits: h }, 'Earthquake'), 1 / 6, 'never used: smoothed, not zero');
  assert.equal(usesMove({}, 'Tailwind'), 1, 'no logged battles: assume it does');

  const lineup = ['whimsicott', 'tyranitar', 'sylveon', 'arcanine'].map((id) => ours(id));
  const opps = ['Garchomp', 'Incineroar', 'Sneasler', 'Kingambit', 'Dragapult', 'Talonflame'].map((n) => theirs(n));
  const sure = evaluatePlan(lineup, opps);
  const rarely = evaluatePlan(lineup.map((p) => ({ ...p, habits: { battles: 10, rates: { Tailwind: 0.1 } } })), opps);
  assert.ok(rarely.score < sure.score || !sure.rows.some((r) => r.status === 'tailwind'), 'a setter that rarely sets Tailwind earns less for it');
  assert.ok(!rarely.rows.some((r) => r.status === 'tailwind'));
});

test('one Mega per battle: with two stones the lineup counts the better choice of Mega', () => {
  const forms = (id) => ({ base: ours(id, 'base'), mega: ours(id, 'mega') });
  const four = [forms('garchomp'), forms('tyranitar'), { base: ours('whimsicott'), mega: null }, { base: ours('arcanine'), mega: null }];
  const opps = ['Incineroar', 'Sylveon', 'Kingambit', 'Gholdengo'].map((n) => theirs(n));
  const fit = evaluateLineup(four, opps);
  const each = [0, 1].map((k) => evaluatePlan(four.map((m, i) => (i === k ? m.mega : m.base)), opps).score);
  assert.ok([0, 1].includes(fit.mega));
  assert.equal(fit.score, Math.max(...each));
  const one = evaluateLineup([forms('garchomp'), ...four.slice(1).map((m) => ({ base: m.base, mega: null }))], opps);
  assert.equal(one.mega, 0);
  assert.equal(evaluateLineup(four.map((m) => ({ base: m.base, mega: null })), opps).mega, null);
});

test('win chance fitted to results rises with the score; rank agreement', () => {
  const points = [10, 12, 14, 15, 16, 18, 20, 22, 24, 26].map((score, i) => ({ score, win: i >= 3 && i !== 5 }));
  const fit = fitWinChance(points);
  assert.ok(fit.chance(26) > fit.chance(18) && fit.chance(18) > fit.chance(10));
  assert.ok(fit.chance(26) < 1 && fit.chance(10) > 0);
  assert.equal(fitWinChance(points.slice(0, 5)), null);
  assert.equal(rankAgreement([{ score: 2, win: true }, { score: 1, win: false }]), 1);
  assert.equal(rankAgreement([{ score: 1, win: true }, { score: 1, win: false }]), 0.5);
  assert.equal(rankAgreement([{ score: 1, win: true }]), null);
});
