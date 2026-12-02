// Battle math shared by the UI and the tests: type chart, stats, damage estimates, one-on-one duels and plan scoring.
// Everything here is pure: fighters are plain objects, no DOM or app state.
//
// Fighter: { name, types, ability, item, stats: {hp, atk, def, spa, spd, spe}, endure, lead?, moves: [Move] }
// Move:    { name, type, cls: 'physical' | 'special' | 'status', power, priority?, spread?, hits?, pct? }

export const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

export const NATURES = {
  Hardy: [], Docile: [], Serious: [], Bashful: [], Quirky: [],
  Lonely: ['atk', 'def'], Brave: ['atk', 'spe'], Adamant: ['atk', 'spa'], Naughty: ['atk', 'spd'],
  Bold: ['def', 'atk'], Relaxed: ['def', 'spe'], Impish: ['def', 'spa'], Lax: ['def', 'spd'],
  Timid: ['spe', 'atk'], Hasty: ['spe', 'def'], Jolly: ['spe', 'spa'], Naive: ['spe', 'spd'],
  Modest: ['spa', 'atk'], Mild: ['spa', 'def'], Quiet: ['spa', 'spe'], Rash: ['spa', 'spd'],
  Calm: ['spd', 'atk'], Gentle: ['spd', 'def'], Sassy: ['spd', 'spe'], Careful: ['spd', 'spa'],
};

export const TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export const CHART = {
  Normal: { nve: ['Rock', 'Steel'], immune: ['Ghost'] },
  Fire: { se: ['Grass', 'Ice', 'Bug', 'Steel'], nve: ['Fire', 'Water', 'Rock', 'Dragon'] },
  Water: { se: ['Fire', 'Ground', 'Rock'], nve: ['Water', 'Grass', 'Dragon'] },
  Electric: { se: ['Water', 'Flying'], nve: ['Electric', 'Grass', 'Dragon'], immune: ['Ground'] },
  Grass: { se: ['Water', 'Ground', 'Rock'], nve: ['Fire', 'Grass', 'Poison', 'Flying', 'Bug', 'Dragon', 'Steel'] },
  Ice: { se: ['Grass', 'Ground', 'Flying', 'Dragon'], nve: ['Fire', 'Water', 'Ice', 'Steel'] },
  Fighting: { se: ['Normal', 'Ice', 'Rock', 'Dark', 'Steel'], nve: ['Poison', 'Flying', 'Psychic', 'Bug', 'Fairy'], immune: ['Ghost'] },
  Poison: { se: ['Grass', 'Fairy'], nve: ['Poison', 'Ground', 'Rock', 'Ghost'], immune: ['Steel'] },
  Ground: { se: ['Fire', 'Electric', 'Poison', 'Rock', 'Steel'], nve: ['Grass', 'Bug'], immune: ['Flying'] },
  Flying: { se: ['Grass', 'Fighting', 'Bug'], nve: ['Electric', 'Rock', 'Steel'] },
  Psychic: { se: ['Fighting', 'Poison'], nve: ['Psychic', 'Steel'], immune: ['Dark'] },
  Bug: { se: ['Grass', 'Psychic', 'Dark'], nve: ['Fire', 'Fighting', 'Poison', 'Flying', 'Ghost', 'Steel', 'Fairy'] },
  Rock: { se: ['Fire', 'Ice', 'Flying', 'Bug'], nve: ['Fighting', 'Ground', 'Steel'] },
  Ghost: { se: ['Psychic', 'Ghost'], nve: ['Dark'], immune: ['Normal'] },
  Dragon: { se: ['Dragon'], nve: ['Steel'], immune: ['Fairy'] },
  Dark: { se: ['Psychic', 'Ghost'], nve: ['Fighting', 'Dark', 'Fairy'] },
  Steel: { se: ['Ice', 'Rock', 'Fairy'], nve: ['Fire', 'Water', 'Electric', 'Steel'] },
  Fairy: { se: ['Fighting', 'Dragon', 'Dark'], nve: ['Fire', 'Poison', 'Steel'] },
};

export const ABILITY_DEFENSE = {
  Levitate: { Ground: 0 }, 'Earth Eater': { Ground: 0 },
  'Flash Fire': { Fire: 0 }, 'Well-Baked Body': { Fire: 0 }, Heatproof: { Fire: 0.5 },
  'Water Absorb': { Water: 0 }, 'Storm Drain': { Water: 0 }, 'Dry Skin': { Water: 0, Fire: 1.25 },
  'Volt Absorb': { Electric: 0 }, 'Lightning Rod': { Electric: 0 }, 'Motor Drive': { Electric: 0 },
  'Sap Sipper': { Grass: 0 }, 'Thick Fat': { Fire: 0.5, Ice: 0.5 }, 'Purifying Salt': { Ghost: 0.5 },
  'Water Bubble': { Fire: 0.5 },
};

export const ATE_ABILITIES = { Pixilate: 'Fairy', Aerilate: 'Flying', Refrigerate: 'Ice', Galvanize: 'Electric' };
// Sound moves: Liquid Voice makes them Water (no power boost).
const SOUND_MOVES = new Set([
  'Hyper Voice', 'Boomburst', 'Bug Buzz', 'Snarl', 'Disarming Voice', 'Echoed Voice', 'Round', 'Sparkling Aria', 'Overdrive',
  'Clanging Scales', 'Psychic Noise', 'Alluring Voice', 'Uproar', 'Relic Song', 'Torch Song', 'Eerie Spell',
]);

// The type an attack hits with: -ate abilities turn Normal moves (Pixilate Hyper Voice is Fairy), Liquid Voice turns
// sound moves into Water (Primarina's Hyper Voice).
export function attackType(att, move) {
  if (!move || move.cls === 'status') return move?.type;
  if (att?.ability === 'Liquid Voice' && SOUND_MOVES.has(move.name)) return 'Water';
  return ATE_ABILITIES[att?.ability] && move.type === 'Normal' ? ATE_ABILITIES[att.ability] : move.type;
}

export const WEATHER_ABILITIES = { Drought: 'sun', Drizzle: 'rain', 'Sand Stream': 'sand', 'Snow Warning': 'snow', 'Orichalcum Pulse': 'sun' };
export const WEATHER = {
  sun: { label: 'Sun', icon: '☀️', ball: 'Fire', boost: { Fire: 1.5, Water: 0.5 } },
  rain: { label: 'Rain', icon: '🌧️', ball: 'Water', boost: { Water: 1.5, Fire: 0.5 } },
  sand: { label: 'Sand', icon: '🏜️', ball: 'Rock', boost: {}, guard: { type: 'Rock', cls: 'special' } },
  snow: { label: 'Snow', icon: '❄️', ball: 'Ice', boost: {}, guard: { type: 'Ice', cls: 'physical' } },
};
export const WEATHER_MOVES = { 'Sunny Day': 'sun', 'Rain Dance': 'rain', Sandstorm: 'sand', Snowscape: 'snow', 'Chilly Reception': 'snow' };

// Terrain only touches grounded Pokémon: boosts their moves of its type 1.3×; Psychic blocks priority moves aimed at them,
// Grassy halves Earthquake-style hits on them, Misty halves Dragon hits on them.
export const TERRAIN = {
  electric: { label: 'Electric Terrain', icon: '⚡', boost: 'Electric' },
  grassy: { label: 'Grassy Terrain', icon: '🌿', boost: 'Grass' },
  psychic: { label: 'Psychic Terrain', icon: '🔮', boost: 'Psychic' },
  misty: { label: 'Misty Terrain', icon: '🌫️', boost: null },
};
export const TERRAIN_ABILITIES = { 'Electric Surge': 'electric', 'Hadron Engine': 'electric', 'Grassy Surge': 'grassy', 'Psychic Surge': 'psychic', 'Misty Surge': 'misty' };
export const TERRAIN_MOVES = { 'Electric Terrain': 'electric', 'Grassy Terrain': 'grassy', 'Psychic Terrain': 'psychic', 'Misty Terrain': 'misty' };
const GRASSY_HALVED = new Set(['Earthquake', 'Bulldoze', 'Magnitude']);
export const grounded = (mon) => !mon.types.includes('Flying') && mon.ability !== 'Levitate' && mon.item !== 'Air Balloon';

export function effectiveness(atkType, defTypes, ability) {
  let m = 1;
  const row = CHART[atkType];
  for (const t of defTypes) {
    if (row.immune?.includes(t)) m *= 0;
    else if (row.se?.includes(t)) m *= 2;
    else if (row.nve?.includes(t)) m *= 0.5;
  }
  const mod = ABILITY_DEFENSE[ability]?.[atkType];
  if (mod !== undefined) m = mod === 0 ? 0 : m * mod;
  return m;
}

export function calcStats(base, sp, nature) {
  const [up, down] = NATURES[nature] ?? [];
  const out = {};
  for (const s of STATS) {
    const b = Number(base[s]) || 0;
    const v = Number(sp[s]) || 0;
    if (s === 'hp') out[s] = b + v + 75;
    else out[s] = Math.floor((b + v + 20) * (s === up ? 1.1 : s === down ? 0.9 : 1));
  }
  return out;
}

// Effective multiplier: type chart × weather power change × sand/snow defense boost.
export function hitMult(move, defTypes, ability, kind) {
  const w = WEATHER[kind];
  const type = move.name === 'Weather Ball' && w ? w.ball : move.type;
  let m = effectiveness(type, defTypes, ability);
  if (w) m *= w.boost[type] ?? 1;
  if (w?.guard && move.cls === w.guard.cls && defTypes.includes(w.guard.type)) m /= 1.5;
  return Math.round(m * 100) / 100;
}

// ---------- damage ----------

const TYPE_ITEMS = {
  Charcoal: 'Fire', 'Mystic Water': 'Water', 'Miracle Seed': 'Grass', Magnet: 'Electric', 'Never-Melt Ice': 'Ice',
  'Black Belt': 'Fighting', 'Poison Barb': 'Poison', 'Soft Sand': 'Ground', 'Sharp Beak': 'Flying', 'Twisted Spoon': 'Psychic',
  'Silver Powder': 'Bug', 'Hard Stone': 'Rock', 'Spell Tag': 'Ghost', 'Dragon Fang': 'Dragon', 'Black Glasses': 'Dark',
  'Metal Coat': 'Steel', 'Silk Scarf': 'Normal', 'Fairy Feather': 'Fairy',
};
// Halve the first super-effective hit of their type (Chilan: any Normal hit), then they're eaten.
const RESIST_BERRIES = {
  'Occa Berry': 'Fire', 'Passho Berry': 'Water', 'Wacan Berry': 'Electric', 'Rindo Berry': 'Grass', 'Yache Berry': 'Ice',
  'Chople Berry': 'Fighting', 'Kebia Berry': 'Poison', 'Shuca Berry': 'Ground', 'Coba Berry': 'Flying', 'Payapa Berry': 'Psychic',
  'Tanga Berry': 'Bug', 'Charti Berry': 'Rock', 'Kasib Berry': 'Ghost', 'Haban Berry': 'Dragon', 'Colbur Berry': 'Dark',
  'Babiri Berry': 'Steel', 'Roseli Berry': 'Fairy', 'Chilan Berry': 'Normal',
};
// Moves whose listed power is 0 / variable, at a typical value.
const POWER = { 'Heavy Slam': 100, 'Heat Crash': 100, 'Low Kick': 80, 'Grass Knot': 80, Eruption: 150, 'Water Spout': 150, 'Knock Off': 97 };
const FIXED = { 'Seismic Toss': 50, 'Night Shade': 50 };
const FIRST_TURN_ONLY = new Set(['Fake Out', 'First Impression']);
const SUN_ONLY = new Set(['Solar Beam', 'Solar Blade']);

// The attacker's stat multiplier after the defender's Intimidate.
const IGNORE_INTIMIDATE = new Set(['Hyper Cutter', 'Clear Body', 'White Smoke', 'Full Metal Body', 'Inner Focus', 'Oblivious', 'Own Tempo', 'Scrappy', 'Mirror Armor']);
function intimidated(ability, physical) {
  if (ability === 'Defiant' || ability === 'Guard Dog') return physical ? 1.5 : 1;
  if (ability === 'Competitive') return physical ? 2 / 3 : 2;
  return physical && !IGNORE_INTIMIDATE.has(ability) ? 2 / 3 : 1;
}

// Average damage as % of the defender's max HP. ctx: { weather, terrain, firstHit } (firstHit: a resist berry is still there).
export function damage(att, def, move, ctx = {}) {
  if (move.cls !== 'status') att = bladed(att);
  const w = WEATHER[ctx.weather];
  const terrain = TERRAIN[ctx.terrain] ? ctx.terrain : null;
  if (terrain === 'psychic' && grounded(def) && priorityOf(att, move, terrain) > 0) return 0;
  let type = move.type;
  let power = POWER[move.name] ?? move.power;
  if (move.name === 'Weather Ball' && w) {
    type = w.ball;
    power = 100;
  }
  const ate = ATE_ABILITIES[att.ability];
  if (ate && type === 'Normal' && move.cls !== 'status') {
    type = ate;
    power *= 1.2;
  }
  if (att.ability === 'Liquid Voice' && SOUND_MOVES.has(move.name) && move.cls !== 'status') type = 'Water';
  const eff = type === 'Ground' && def.item === 'Air Balloon' && move.name !== 'Thousand Arrows' ? 0 : effectiveness(type, def.types, def.ability);
  if (!eff) return 0;
  if (FIXED[move.name]) return Math.min(100, (FIXED[move.name] / def.stats.hp) * 100);
  if (!power || move.cls === 'status') return 0;

  const physical = move.cls === 'physical';
  let a = move.name === 'Body Press' ? att.stats.def : move.name === 'Foul Play' ? def.stats.atk : physical ? att.stats.atk : att.stats.spa;
  let d = physical ? def.stats.def : def.stats.spd;
  if (physical && (att.ability === 'Huge Power' || att.ability === 'Pure Power')) a *= 2;
  if (physical && att.item === 'Choice Band') a *= 1.5;
  if (!physical && att.item === 'Choice Specs') a *= 1.5;
  if (!physical && att.ability === 'Solar Power' && ctx.weather === 'sun') a *= 1.5;
  if (def.ability === 'Intimidate' && !att.boosts) a *= intimidated(att.ability, physical);
  // Mirror Armor bounces our Intimidate back onto us.
  if (physical && att.ability === 'Intimidate' && def.ability === 'Mirror Armor' && !att.boosts) a *= 2 / 3;
  if (w?.guard && move.cls === w.guard.cls && def.types.includes(w.guard.type)) d *= 1.5;
  if (!physical && def.item === 'Assault Vest') d *= 1.5;
  if (att.ability === 'Technician' && power <= 60) power *= 1.5;
  if (att.ability === 'Tough Claws' && physical) power *= 1.3;
  if (att.ability === 'Sand Force' && ctx.weather === 'sand' && ['Rock', 'Ground', 'Steel'].includes(type)) power *= 1.3;
  if (TYPE_ITEMS[att.item] === type) power *= 1.2;
  if (terrain && TERRAIN[terrain].boost === type && grounded(att)) power *= 1.3;
  if (terrain === 'grassy' && GRASSY_HALVED.has(move.name) && grounded(def)) power *= 0.5;
  if (terrain === 'misty' && type === 'Dragon' && grounded(def)) power *= 0.5;

  let dmg = Math.floor(Math.floor((22 * power * a) / d) / 50) + 2;
  if (move.spread) dmg *= 0.75;
  if (w) dmg *= w.boost[type] ?? 1;
  const stab = att.types.includes(type) ? (att.ability === 'Adaptability' ? 2 : 1.5) : 1;
  dmg *= 0.925 * stab * eff;
  if (att.item === 'Life Orb') dmg *= 1.3;
  if (att.item === 'Expert Belt' && eff > 1) dmg *= 1.2;
  if (ctx.firstHit && RESIST_BERRIES[def.item] === type && (eff > 1 || type === 'Normal')) dmg *= 0.5;
  const hits = !move.hits ? 1 : typeof move.hits === 'number' ? move.hits : att.ability === 'Skill Link' ? move.hits[1] : 3;
  return (dmg * hits * 100) / def.stats.hp;
}

// Moves that cost the user HP when they're used (recoil, crash damage, Mind Blown, Steel Beam).
const RECOIL_MOVES = new Set([
  'Flare Blitz', 'Brave Bird', 'Double-Edge', 'Wood Hammer', 'Head Smash', 'Wild Charge', 'Volt Tackle', 'Take Down',
  'Submission', 'Head Charge', 'Light of Ruin', 'Wave Crash', 'Chloroblast', 'Mind Blown', 'Steel Beam', 'High Jump Kick',
  'Jump Kick', 'Supercell Slam', 'Struggle',
]);
// Physical moves that don't make contact (no Rough Skin, Iron Barbs or Rocky Helmet).
const NON_CONTACT = new Set([
  'Earthquake', 'Rock Slide', 'Stone Edge', 'Bulldoze', 'Rock Blast', 'Rock Tomb', 'Smack Down', 'Bullet Seed', 'Seed Bomb',
  'Icicle Crash', 'Icicle Spear', 'Ice Shard', 'Gunk Shot', 'Poison Sting', 'Scale Shot', 'Dragon Darts', 'Precipice Blades',
  'Thousand Arrows', 'Diamond Storm', 'Glacial Lance', 'Explosion', 'Self-Destruct', 'Pin Missile', 'Bone Rush', 'Bonemerang',
  'Fling', 'Magnet Bomb', 'Egg Bomb', 'Sacred Fire', 'Pyro Ball', 'Beak Blast', 'Rage Fist', 'Tera Blast', 'Salt Cure',
  'Spirit Shackle', 'Mountain Gale', 'Bitter Blade', 'Ivy Cudgel', 'Stone Axe', 'Ceaseless Edge', 'Dire Claw',
]);
const CONTACT_HURTS = new Set(['Rough Skin', 'Iron Barbs']);
// Can this hit cost the user HP? Recoil moves, Life Orb, or contact into Rough Skin, Iron Barbs or a Rocky Helmet.
// An unknown move (null) might.
export function hurtsUser(user, move, targets = []) {
  if (!move) return true;
  if (move.cls === 'status') return false;
  if (RECOIL_MOVES.has(move.name) || user?.item === 'Life Orb') return true;
  return move.cls === 'physical' && !NON_CONTACT.has(move.name) && targets.some((t) => CONTACT_HURTS.has(t?.ability) || t?.item === 'Rocky Helmet');
}

// Can this move touch that Pokémon at all? Type immunities (with the defender's ability when it's known), Air Balloon,
// -ate abilities (Pixilate Hyper Voice is Fairy) and Scrappy.
export function canAffect(att, def, move, knownAbility = true) {
  if (!move?.type || move.cls === 'status' || !def) return true;
  const type = attackType(att, move);
  if (type === 'Ground' && def.item === 'Air Balloon' && move.name !== 'Thousand Arrows') return false;
  if (att?.ability === 'Scrappy' && ['Normal', 'Fighting'].includes(type)) return effectiveness(type, def.types.filter((t) => t !== 'Ghost'), knownAbility ? def.ability : null) > 0;
  return effectiveness(type, def.types, knownAbility ? def.ability : null) > 0;
}

const usable = (mon, ctx) => mon.moves.filter((m) => m.cls !== 'status' && !FIRST_TURN_ONLY.has(m.name) && !(SUN_ONLY.has(m.name) && ctx.weather !== 'sun'));
// first: what the first hit does when it differs (Disguise, a Shield Forme Aegislash).
const hitsToKO = (pct, def, hp = 100, first = pct) => {
  if (!(pct > 0)) return Infinity;
  const n = first >= hp - 1e-9 ? 1 : 1 + Math.ceil((hp - first) / pct - 1e-9);
  return n === 1 && def.endure && hp >= 100 ? 2 : n;
};

// ---------- forms that change mid-battle (the usage stats list the starting one) ----------

// Stats move by the difference in base stats (nature ignored).
export const shifted = (mon, delta) => ({ ...mon, stats: Object.fromEntries(Object.entries(mon.stats).map(([k, v]) => [k, v + (delta[k] ?? 0)])) });
// Palafin (Zero to Hero) turns Hero once it switches out, for the rest of the battle.
const HERO = { atk: 90, def: 25, spa: 53, spd: 25 };
export const heroForm = (mon) => (mon.ability === 'Zero to Hero' && !mon.hero ? { ...shifted(mon, HERO), hero: true } : mon);
// Aegislash (Stance Change) attacks in Blade Forme and stays in it until King's Shield.
const BLADE = { atk: 90, def: -90, spa: 90, spd: -90 };
const bladed = (mon) => (mon.ability === 'Stance Change' && !mon.blade ? { ...shifted(mon, BLADE), blade: true } : mon);
// Disguise (Mimikyu) takes the first hit for 1/8 of its HP, if it's still up (full HP).
const DISGUISE_HIT = 12.5;
// Paralysis halves Speed, burn halves Attack (Guts gets 1.5× instead); a max HP override replaces the build's HP.
export function withStatus(mon, status, maxHp) {
  if (!mon || (!status && !maxHp)) return mon;
  const stats = { ...mon.stats };
  if (status === 'par') stats.spe = Math.floor(stats.spe / 2);
  if (status && mon.ability === 'Guts') stats.atk = Math.floor(stats.atk * 1.5);
  else if (status === 'brn') stats.atk = Math.floor(stats.atk / 2);
  if (maxHp) stats.hp = maxHp;
  return { ...mon, stats };
}

// Stat stages from the battle (-6..+6 per stat). A fighter with boosts (even none) is in a live battle, where an
// Intimidate drop is read off the screen instead of assumed.
const stage = (n) => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
export function withBoosts(mon, boosts) {
  if (!mon || !boosts) return mon;
  const stats = { ...mon.stats };
  for (const [k, n] of Object.entries(boosts)) if (k in stats && k !== 'hp') stats[k] = Math.floor(stats[k] * stage(Math.max(-6, Math.min(6, n))));
  return { ...mon, stats, boosts };
}

export const speedOf = (mon, tailwind = false) => mon.stats.spe * (mon.item === 'Choice Scarf' ? 1.5 : 1) * (tailwind ? 2 : 1);

// The attacker's most damaging usable move against this defender: { move, pct } or null.
export function bestMove(att, def, ctx = {}) {
  let best = null;
  for (const m of usable(att, ctx)) {
    const pct = damage(att, def, m, ctx);
    if (!best || pct > best.pct) best = { move: m.name, pct };
  }
  return best;
}

// Endeavor: the target drops to the user's HP. Returns the % of the target's max HP it takes (Ghosts are immune).
// userLeft, targetLeft: HP as % left.
export function endeavor(user, target, userLeft, targetLeft) {
  if (!effectiveness('Normal', target.types, target.ability)) return 0;
  const userHp = Math.max(1, Math.round((userLeft / 100) * user.stats.hp));
  const targetHp = (targetLeft / 100) * target.stats.hp;
  return Math.max(0, ((targetHp - userHp) / target.stats.hp) * 100);
}

// HP % lost at the end of a turn (negative: healed): sandstorm, poison (Toxic counted at its first 1/16), burn,
// Leftovers, Black Sludge, Grassy Terrain. ctx: { weather, terrain, status }.
export function endOfTurnLoss(mon, ctx = {}) {
  let loss = 0;
  if (mon.ability !== 'Magic Guard') {
    const sandproof = mon.types.some((t) => ['Rock', 'Ground', 'Steel'].includes(t)) || ['Overcoat', 'Sand Veil', 'Sand Rush', 'Sand Force'].includes(mon.ability) || mon.item === 'Safety Goggles';
    if (ctx.weather === 'sand' && !sandproof) loss += 100 / 16;
    if (ctx.status === 'psn' && mon.ability !== 'Poison Heal') loss += 100 / 8;
    if (ctx.status === 'tox' && mon.ability !== 'Poison Heal') loss += 100 / 16;
    if (ctx.status === 'brn') loss += 100 / 16;
    if (mon.item === 'Black Sludge' && !mon.types.includes('Poison')) loss += 100 / 8;
  }
  if (['psn', 'tox'].includes(ctx.status) && mon.ability === 'Poison Heal') loss -= 100 / 8;
  if (mon.item === 'Leftovers' || (mon.item === 'Black Sludge' && mon.types.includes('Poison'))) loss -= 100 / 16;
  if (ctx.terrain === 'grassy' && grounded(mon)) loss -= 100 / 16;
  return loss;
}

// One-on-one: can `us` KO `them` before being KO'd, if they reply with their best move?
// ctx: { weather, terrain, tailwind, theirTailwind, trickRoom, ourHp, theirHp } (HP as % left, default 100). Speed ties count against us.
export function duel(us, them, ctx = {}) {
  const ourSpe = speedOf(us, ctx.tailwind);
  const theirSpe = speedOf(them, ctx.theirTailwind);
  const ourHp = ctx.ourHp ?? 100;
  // pct: the first hit (into a Shield Forme Aegislash that hasn't attacked yet); later: once it has.
  // Both first-hit numbers count a resist berry, which is gone after that.
  const firstCtx = { ...ctx, firstHit: true };
  const hits = (att, def) => usable(att, ctx).map((m) => ({ m, pct: damage(att, def, m, firstCtx), laterFirst: damage(att, bladed(def), m, firstCtx), later: damage(att, bladed(def), m, ctx) }));
  const ours = hits(us, them);
  const theirs = hits(them, us);
  // The first hit on def: Disguise soaks it; Aegislash is still in Shield Forme if def hasn't moved yet.
  const firstOn = (h, def, hp, movedFirst) => (!h ? 0 : def.ability === 'Disguise' && hp >= 100 && h.later > 0 ? DISGUISE_HIT : movedFirst ? h.pct : h.laterFirst);
  const outcome = (o, t) => {
    const op = o ? priorityOf(us, o.m, ctx.terrain) : 0;
    const tp = t ? priorityOf(them, t.m, ctx.terrain) : 0;
    const first = op > tp || (op === tp && (ctx.trickRoom ? ourSpe < theirSpe : ourSpe > theirSpe));
    const ourHits = hitsToKO(o?.later, them, ctx.theirHp ?? 100, firstOn(o, them, ctx.theirHp ?? 100, first));
    const theirFirst = firstOn(t, us, ourHp, !first);
    const theirHits = hitsToKO(t?.later, us, ourHp, theirFirst);
    const win = ourHits !== Infinity && (first ? ourHits <= theirHits : ourHits < theirHits);
    const landed = Math.min(theirHits, first ? ourHits - 1 : ourHits);
    return {
      win, first, ourHits, theirHits,
      ourMove: o?.m.name ?? null, ourPct: o?.later ?? 0,
      theirMove: t?.m.name ?? null, theirPct: t?.later ?? 0,
      taken: Math.min(ourHp, landed > 0 ? theirFirst + (landed - 1) * (t?.later ?? 0) : 0),
    };
  };
  const value = (r) => (r.win ? 1000 : 0) - r.taken - (r.ourHits === Infinity ? 500 : r.ourHits * 5);
  let best = null;
  for (const o of ours.length ? ours : [null]) {
    const replies = (theirs.length ? theirs : [null]).map((t) => outcome(o, t));
    const worst = replies.reduce((a, b) => (value(b) < value(a) ? b : a));
    if (!best || value(worst) > value(best)) best = worst;
  }
  return best;
}

// ---------- our two moves, picked together ----------

// Damage rolls run from 85% to 100%; `damage` gives the average.
const rollRange = (avg) => [(avg * 0.85) / 0.925, avg / 0.925];
// The chance a total of hits with these average damages takes `left` (crude: rolls spread evenly across the sum).
const koChance = (avgs, left) => {
  const lo = avgs.reduce((s, a) => s + rollRange(a)[0], 0);
  const hi = avgs.reduce((s, a) => s + rollRange(a)[1], 0);
  return hi < left ? 0 : lo >= left ? 1 : (hi - left) / (hi - lo);
};

// The best pair of actions for our Pokémon this turn, judged together, in the order they move.
// actors: [{ id, speed, options: [{ move, target (a foe id, null for a spread move), pri, dmg: { foeId: avg % }, cost }] }]
//   (cost: what it costs us, e.g. hitting our own partner). foes: [{ id, left (% HP), speed, endure, moved }].
// A single-target move whose target already fainted hits the other foe instead. A KO is worth more when it comes
// before that foe moves. A KO under 90% sure leaves room for a backup hit from the partner.
// Returns { score, picks: [{ id, opt, hits: [{ foe, pct, ko, chance, step, first }] }] } in actors' order (chance: the
// foe's KO chance once this hit lands, counting earlier hits on it this turn; step: 0 for the one that moves first;
// first: it lands before that foe moves).
// A foe with `pull` (the chance it uses Follow Me / Rage Powder this turn) takes the single-target hits aimed at its
// partner that often: each choice scores as the mix of both outcomes. Actors with `unpulled` aren't redirected.
// `guard` on a foe is the chance Wide Guard is up for their side this turn (max across foes): spread moves
// (target null) deal no damage to them when it is, so single-target options win when they often click it.
export function pairPlan(actors, foes, ctx = {}) {
  const faster = (a, b) => (ctx.trickRoom ? a < b : a > b);
  const first = (pri, speed, f) => !f.moved && (pri > 0 || (pri === 0 && faster(speed, f.speed)));
  const puller = foes.filter((f) => f.pull > 0 && f.left > 0).sort((a, b) => b.pull - a.pull)[0] ?? null;
  const guard = Math.max(0, ...foes.map((f) => (f.left > 0 ? f.guard ?? 0 : 0)));
  const run = (choice, pulledTo = null, guarded = false) => {
    const order = [...choice].sort((x, y) => y.opt.pri - x.opt.pri || (faster(x.actor.speed, y.actor.speed) ? -1 : faster(y.actor.speed, x.actor.speed) ? 1 : 0));
    const left = Object.fromEntries(foes.map((f) => [f.id, f.left]));
    const sash = Object.fromEntries(foes.map((f) => [f.id, f.endure && f.left >= 100]));
    const taken = Object.fromEntries(foes.map((f) => [f.id, []]));
    const hits = new Map();
    let redirects = 0;
    for (const [step, { actor, opt }] of order.entries()) {
      const aim = opt.target && pulledTo && !actor.unpulled && left[pulledTo] > 0 ? pulledTo : opt.target;
      const spread = !opt.target;
      let ids = (aim ? [aim] : foes.map((f) => f.id)).filter((id) => left[id] > 0);
      if (opt.target && !ids.length) {
        ids = foes.filter((f) => left[f.id] > 0).map((f) => f.id);
        redirects += ids.length;
      }
      hits.set(actor.id, ids.map((id) => {
        const pct = guarded && spread ? 0 : (opt.dmg[id] ?? 0);
        if (!(pct > 0)) return { foe: id, pct: 0, ko: false, chance: 0, step };
        const sashed = sash[id] && pct >= left[id];
        sash[id] = false;
        taken[id].push(pct);
        const chance = sashed ? 0 : koChance(taken[id], foes.find((f) => f.id === id).left);
        // Only a sure KO sends the partner's hit elsewhere; a shaky one can still use a backup hit.
        left[id] = sashed ? 1 : chance >= 0.9 ? 0 : Math.max(left[id] - pct, 0.5);
        return { foe: id, pct, ko: chance >= 0.5, chance, step, first: first(opt.pri, actor.speed, foes.find((f) => f.id === id)) };
      }));
    }
    let score = -redirects * 0.01;
    for (const f of foes) {
      const all = [...hits.values()].flat().filter((h) => h.foe === f.id && h.pct > 0);
      if (!all.length) continue;
      score += Math.min(1, taken[f.id].reduce((s, x) => s + x, 0) / Math.max(f.left, 1));
      const last = all.at(-1);
      score += last.chance * (1 + (last.first ? 0.5 : 0));
    }
    score -= choice.reduce((s, c) => s + (c.opt.cost ?? 0), 0);
    // Ties (both choices KO) go to the one that hits harder: more room for a low roll or a miss.
    score += 1e-4 * [...hits.values()].flat().reduce((s, h) => s + h.pct, 0);
    return { score, hits };
  };
  const lists = actors.map((a) => a.options.map((opt) => ({ actor: a, opt })));
  const combos = lists.length === 1 ? lists[0].map((x) => [x]) : lists.length === 2 ? lists[0].flatMap((x) => lists[1].map((y) => [x, y])) : [];
  let best = null;
  for (const choice of combos) {
    let worlds = [{ w: 1, pulledTo: null, guarded: false }];
    if (puller) {
      worlds = worlds.flatMap((s) => [
        { ...s, w: s.w * (1 - puller.pull) },
        { ...s, w: s.w * puller.pull, pulledTo: puller.id },
      ]);
    }
    if (guard > 0) {
      worlds = worlds.flatMap((s) => [
        { ...s, w: s.w * (1 - guard), guarded: false },
        { ...s, w: s.w * guard, guarded: true },
      ]);
    }
    const mixed = worlds.reduce((sum, s) => sum + run(choice, s.pulledTo, s.guarded).score * s.w, 0);
    const r = { ...run(choice), score: mixed };
    if (!best || r.score > best.score + 1e-9) best = { ...r, choice };
  }
  if (!best) return null;
  return { score: best.score, picks: best.choice.map(({ actor, opt }) => ({ id: actor.id, opt, hits: best.hits.get(actor.id) })) };
}

// One turn of two against two, everyone at full HP: how well `side` does with its best pair of attacks (pairPlan)
// against `other`. A spread move counts on both foes; one that also hits the partner costs what it takes off it.
// ctx: { weather, trickRoom }.
export function pairTurn(side, other, ctx = {}) {
  const foes = other.map((o, i) => ({ id: `f${i}`, left: 100, speed: speedOf(o), endure: !!o.endure }));
  const actors = side.map((p, i) => {
    const partner = side[1 - i];
    const options = p.moves.filter((m) => m.cls !== 'status' && !(SUN_ONLY.has(m.name) && ctx.weather !== 'sun')).flatMap((mv) => {
      const dmg = Object.fromEntries(other.map((o, k) => [`f${k}`, canAffect(p, o, mv) ? damage(p, o, mv, { weather: ctx.weather, firstHit: true }) : 0]));
      const ally = mv.ally && partner && canAffect(p, partner, mv) ? damage(p, partner, mv, { weather: ctx.weather }) : 0;
      const opt = { move: mv.name, pri: priorityOf(p, mv), dmg, cost: 0.5 * Math.min(1, ally / 100) };
      return mv.spread ? [{ ...opt, target: null }] : other.map((_, k) => ({ ...opt, target: `f${k}` }));
    });
    return { id: `a${i}`, speed: speedOf(p), options };
  }).filter((a) => a.options.length);
  return actors.length ? pairPlan(actors, foes, ctx)?.score ?? 0 : 0;
}

// Who to send in after one of ours faints: each option (one from the back, or two when both fainted) is judged on the
// next turn: the moves it and whoever is still out would pick together (pairPlan) against the foes on the field, minus
// the risk of coming in: a foe that knocks it out before it moves costs 1 (and its own hit doesn't count), one that
// does it after it moves 0.5, both foes together 0.3.
// options: [{ id, actors (pairPlan actors, the one still out included), risks: [{ mon, foe, move, pct, left, first }] }]
//   (mon: a newcomer's actor id; pct: the foe's best hit as % of its max HP; left: its HP %; first: the foe moves
//   before it). Returns the options best first, each with { score, plan, danger, threats } (threats: the risks that
//   knock it out).
export function sendInPicks(options, foes, ctx = {}) {
  return options.map((o) => {
    let danger = 0;
    const threats = [];
    const doomed = new Set();
    for (const mon of new Set(o.risks.map((r) => r.mon))) {
      const rs = o.risks.filter((r) => r.mon === mon);
      const kos = rs.filter((r) => r.pct >= r.left);
      threats.push(...kos);
      if (kos.some((r) => r.first)) {
        danger += 1;
        doomed.add(mon);
      } else if (kos.length) danger += 0.5;
      else if (rs.reduce((s, r) => s + r.pct, 0) >= rs[0].left) danger += 0.3;
    }
    const actors = o.actors.filter((a) => a.options.length && !doomed.has(a.id));
    const plan = actors.length && foes.length ? pairPlan(actors, foes, ctx) : null;
    return { ...o, plan, danger, threats, score: (plan?.score ?? 0) - danger };
  }).sort((a, c) => c.score - a.score);
}

// ---------- turn log clues ----------

// Grassy Glide has priority in Grassy Terrain (always from a Pokémon that sets it itself).
export function priorityOf(mon, move, terrain = null) {
  return (move.priority ?? 0)
    + (mon.ability === 'Prankster' && move.cls === 'status' ? 1 : 0)
    + (move.name === 'Grassy Glide' && (mon.ability === 'Grassy Surge' || (terrain === 'grassy' && grounded(mon))) ? 1 : 0);
}

// a moved before b in the same turn. Returns { first, second } when that breaks the usual Speed order
// (same priority bracket, a is slower), hinting at Choice Scarf, Tailwind, Trick Room or a different spread.
// a, b: { mon, move, tailwind }. ctx: { trickRoom }.
export function orderClue(a, b, ctx = {}) {
  if (priorityOf(a.mon, a.move) !== priorityOf(b.mon, b.move)) return null;
  const sa = speedOf(a.mon, a.tailwind);
  const sb = speedOf(b.mon, b.tailwind);
  if (sa === sb || (ctx.trickRoom ? sa < sb : sa > sb)) return null;
  return { first: a.mon.name, second: b.mon.name, sa, sb };
}

// Moves that change someone's Speed (or the order) as the turn goes, so whoever moves after one says nothing about
// the Speed it started the turn with.
const SPEED_CHANGERS = new Set([
  'Tailwind', 'Trick Room', 'Icy Wind', 'Electroweb', 'Bulldoze', 'Rock Tomb', 'Mud Shot', 'Low Sweep', 'Pounce', 'Scary Face',
  'String Shot', 'Cotton Spore', 'Dragon Dance', 'Quiver Dance', 'Shift Gear', 'Agility', 'Rock Polish', 'Autotomize', 'Flame Charge',
  'Trailblaze', 'Aqua Step', 'Esper Wing', 'Rapid Spin', 'Thunder Wave', 'Glare', 'Nuzzle', 'Stun Spore', 'Quash', 'After You', 'Instruct', 'Sticky Web', 'Tar Shot',
]);
export const changesSpeed = (move) => SPEED_CHANGERS.has(move);
// Abilities whose Speed the plain stat doesn't show (weather, terrain, items, status).
export const SPEED_ABILITIES = new Set([
  'Swift Swim', 'Chlorophyll', 'Sand Rush', 'Slush Rush', 'Surge Surfer', 'Unburden', 'Quick Feet', 'Protosynthesis', 'Quark Drive',
  'Quick Draw', 'Stall', 'Slow Start', 'Mycelium Might',
]);

// What one of theirs moving before (themFirst) or after one of ours in the same priority bracket says about its plain
// Speed stat (raw). them/us: { mon, move } as they were that turn (status and stat stages applied).
// ctx: { tailwind, theirTailwind, trickRoom, terrain }. Returns { min } or { max } on raw, or null when priority decided it.
export function speedBound(them, us, raw, themFirst, ctx = {}) {
  if (!(raw > 0) || priorityOf(them.mon, them.move, ctx.terrain) !== priorityOf(us.mon, us.move, ctx.terrain)) return null;
  const limit = speedOf(us.mon, ctx.tailwind) / (speedOf(them.mon, ctx.theirTailwind) / raw);
  return themFirst !== !!ctx.trickRoom ? { min: Math.ceil(limit - 1e-9) } : { max: Math.floor(limit + 1e-9) };
}

// HP actually lost (drop, % of max) vs the estimate. left = HP % after the hit.
// Returns { kind: 'more' | 'less', expected } or null when it's in the normal range.
export function damageClue(att, def, move, drop, left, ctx = {}) {
  const expected = damage(att, def, move, ctx);
  if (!(expected > 0) || !(drop > 0)) return null;
  if (drop > expected * 1.25 + 8) return { kind: 'more', expected };
  if (left > 0 && drop < expected * 0.7 - 8) return { kind: 'less', expected };
  return null;
}

// ---------- plan scoring ----------

const POINTS = { strong: 3, answered: 2, tailwind: 1 };
const NO_WEATHER = new Set(['Cloud Nine', 'Air Lock']);

// Weather during a one-on-one: a setter's own weather (the slower setter's wins), else the team weather.
// ctx.weather is their team's weather; ctx.fixed means the user picked one for everything.
export function duelWeather(p, o, ctx = {}) {
  return fieldWeather([p, o], ctx);
}

// The weather with these Pokémon on the field: the slowest setter's (its ability goes off last), else ctx.weather.
function fieldWeather(mons, ctx = {}) {
  if (ctx.fixed) return ctx.weather ?? null;
  if (mons.some((m) => NO_WEATHER.has(m.ability))) return null;
  const setters = mons.filter((m) => m.weather).sort((a, b) => speedOf(a) - speedOf(b));
  return setters[0]?.weather ?? ctx.weather ?? null;
}

// Attacking types that hit at least two of the lineup super-effectively and more of them than resist it,
// worst first: [{ type, weak, resist, x4 }] (lists of fighters).
export function typeHoles(lineup) {
  return TYPES.map((type) => {
    const ms = lineup.map((p) => ({ p, m: effectiveness(type, p.types, p.ability) }));
    const pick = (f) => ms.filter(f).map((x) => x.p);
    return { type, weak: pick((x) => x.m > 1), resist: pick((x) => x.m < 1), x4: pick((x) => x.m >= 4) };
  })
    .filter((h) => h.weak.length >= 2 && h.weak.length > h.resist.length)
    .sort((a, b) => (b.weak.length - b.resist.length) - (a.weak.length - a.resist.length) || b.x4.length - a.x4.length || b.weak.length - a.weak.length);
}

// How a four-Pokémon plan handles one opponent team. lineup is in slot order (first two lead).
// Fighters may carry `weather` (the weather their ability sets).
// Their possible Trick Room setters (min: % of their players that run it), most likely first.
const trPct = (o) => o.moves.find((m) => m.name === 'Trick Room')?.pct ?? (o.moves.some((m) => m.name === 'Trick Room') ? 100 : 0);
export const trickRoomSetters = (opps, min = 50) => opps.filter((o) => trPct(o) >= min).sort((a, b) => trPct(b) - trPct(a));
// How much a plan's Trick Room side counts: the odds that any of their setters (20%+) runs it, at most half.
export const TR_MIN = 20;
export const trickRoomWeight = (opps) => Math.min(0.5, 1 - trickRoomSetters(opps, TR_MIN).reduce((p, o) => p * (1 - trPct(o) / 100), 1));

// o.alt: its other form (a Mega some players skip), judged too: a duel counts at its worse of the two.
const worse = (a, b) => (!b ? a : a.win !== b.win ? (a.win ? b : a) : b.taken > a.taken ? b : a);
const duelForms = (p, o, c) => worse(duel(p, o, c), o.alt && duel(p, o.alt, c));
const beatenBy = (o, p, c) => duel(o, p, c).win || !!(o.alt && duel(o.alt, p, c).win);

// How often one of ours used each move, over the logged battles where it made a move: { battles, rates: { move: share } }.
// Smoothed toward a coin flip ((used + 1) / (battles + 2)) so a couple of battles don't decide it.
export function moveHabits(battles, id) {
  const tag = `you:${id}`;
  const acted = battles.map((b) => (b.turns ?? []).filter((e) => e.by === tag && !e.planned)).filter((es) => es.length);
  const counts = {};
  for (const es of acted) for (const m of new Set(es.map((e) => e.move))) counts[m] = (counts[m] ?? 0) + 1;
  return { battles: acted.length, rates: Object.fromEntries(Object.entries(counts).map(([m, n]) => [m, (n + 1) / (acted.length + 2)])) };
}
// How likely a fighter is to use a move it carries: its habit (p.habits from moveHabits) if it has played, else 1.
export const usesMove = (p, move) => (p.habits?.battles ? p.habits.rates[move] ?? 1 / (p.habits.battles + 2) : 1);

// ---------- two against two ----------

// Each pair of ours against each pair of theirs, one turn both ways (pairTurn): our best pair of attacks minus theirs,
// averaged. This is where spread moves count on both foes (the one-on-one duels can't see that). Under their Trick Room
// it counts by trickRoomWeight, like the duels. Checked against the logged battles (rankAgreement of the brought four,
// Nov 12, 55 battles): 0.56 without it, 0.61 at this weight (older half 0.59 → 0.60, newer half 0.53 → 0.60).
export const DOUBLES_WEIGHT = 4;
const pairsOf = (xs) => xs.flatMap((a, i) => xs.slice(i + 1).map((b) => [a, b]));
const keys = new WeakMap();
const keyOf = (p) => {
  if (!keys.has(p)) keys.set(p, [p.name, p.ability, p.item, Object.values(p.stats).join(','), p.moves.map((m) => `${m.name}:${m.type}:${m.power}:${m.spread ? 1 : 0}${m.ally ? 1 : 0}`).join(',')].join('|'));
  return keys.get(p);
};
const turnMemo = new Map();
function pairTurnMemo(side, other, ctx) {
  const k = `${side.map(keyOf).join('&')}>${other.map(keyOf).join('&')}|${ctx.weather}|${ctx.trickRoom ? 1 : 0}`;
  if (!turnMemo.has(k)) {
    if (turnMemo.size > 200000) turnMemo.clear();
    turnMemo.set(k, pairTurn(side, other, ctx));
  }
  return turnMemo.get(k);
}
export function doublesEdge(lineup, opps, ctx = {}) {
  const ours = pairsOf(lineup);
  const theirs = pairsOf(opps);
  if (!ours.length || !theirs.length) return 0;
  const trW = trickRoomWeight(opps);
  let sum = 0;
  for (const a of ours) for (const b of theirs) {
    const weather = fieldWeather([...a, ...b], ctx);
    const edge = (trickRoom) => pairTurnMemo(a, b, { weather, trickRoom }) - pairTurnMemo(b, a, { weather, trickRoom });
    sum += trW ? edge(false) * (1 - trW) + edge(true) * trW : edge(false);
  }
  return sum / (ours.length * theirs.length);
}

// When they bring a Trick Room setter, each opponent scores half as it does under Trick Room (row.tr).
// Tailwind counts as much as the most reliable setter actually sets it (usesMove); below half it doesn't count as an answer.
export function evaluatePlan(lineup, opps, ctx = {}) {
  const twOdds = Math.max(0, ...lineup.filter((p) => p.moves.some((m) => m.name === 'Tailwind')).map((p) => usesMove(p, 'Tailwind')));
  const hasTailwind = twOdds > 0;
  const setters = trickRoomSetters(opps, TR_MIN);
  const trWeight = trickRoomWeight(opps);
  const judge = (o, trickRoom) => {
    const duels = lineup.map((p) => {
      const c = { weather: duelWeather(p, o, ctx), trickRoom };
      const d = duelForms(p, o, c);
      const tw = !d.win && hasTailwind && !trickRoom ? duelForms(p, o, { ...c, tailwind: true }) : null;
      return { p, d, tw: tw?.win ? tw : null, beaten: beatenBy(o, p, c) };
    });
    const answers = duels.filter((x) => x.d.win).sort((a, b) => a.d.taken - b.d.taken || a.d.ourHits - b.d.ourHits);
    const tailwind = duels.filter((x) => x.tw).sort((a, b) => a.tw.taken - b.tw.taken);
    const beats = duels.filter((x) => x.beaten).map((x) => x.p);
    let status = answers[0]?.d.taken <= 50 ? 'strong' : answers.length ? 'answered' : tailwind.length ? 'tailwind' : 'open';
    const openPoints = beats.length >= 3 ? -5 : -3;
    const points = (status === 'tailwind' ? twOdds * POINTS.tailwind + (1 - twOdds) * openPoints : POINTS[status] ?? openPoints) + (answers.length >= 2 ? 1 : 0);
    if (status === 'tailwind' && twOdds < 0.5) status = 'open';
    return { o, status, answers, tailwind, beats, points };
  };
  const rows = opps.map((o) => {
    const row = judge(o, false);
    if (!setters.length) return row;
    const tr = judge(o, true);
    return { ...row, tr, points: row.points * (1 - trWeight) + tr.points * trWeight };
  });

  const ourLeads = lineup.slice(0, 2);
  const theirLeads = opps.filter((o) => o.lead != null).sort((a, b) => b.lead - a.lead).slice(0, 2);
  const leads = theirLeads.map((o) => {
    const row = rows.find((r) => r.o === o);
    const answers = row.answers.filter((a) => ourLeads.includes(a.p));
    const by = answers.map((a) => a.p);
    const strong = answers[0]?.d.taken <= 50;
    const beatsBoth = ourLeads.length > 0 && ourLeads.every((p) => row.beats.includes(p));
    return { o, by, strong, beatsBoth, points: by.length ? (strong ? 1.5 : 1) : beatsBoth ? -1 : 0 };
  });

  const notes = [];
  const setter = ourLeads.find((p) => p.moves.some((m) => m.name === 'Tailwind'));
  const fakeOut = theirLeads.filter((o) => o.moves.some((m) => m.name === 'Fake Out' && (m.pct ?? 100) >= 30));
  if (setter && fakeOut.length) notes.push({ kind: 'fakeout', setter, by: fakeOut, points: -0.5 });
  if (theirLeads.length && ourLeads.length && theirLeads.every((o) => ourLeads.every((p) => speedOf(p) > speedOf(o)))) {
    notes.push({ kind: 'slow', leads: theirLeads });
  }

  const synergy = synergies(lineup, opps);
  const speed = speedAxis(lineup, opps);
  const doubles = ctx.doubles === false ? 0 : doublesEdge(lineup, opps, ctx);
  const score = rows.reduce((s, r) => s + r.points, 0) + leads.reduce((s, l) => s + l.points, 0)
    + notes.reduce((s, n) => s + (n.points ?? 0), 0) + synergy.reduce((s, x) => s + x.points, 0) + DOUBLES_WEIGHT * doubles;
  return {
    score, rows, leads, notes, synergy, speed, doubles, trickRoom: setters, trickRoomWeight: trWeight,
    open: rows.filter((r) => r.status === 'open').length,
    answered: rows.filter((r) => r.status === 'strong' || r.status === 'answered').length,
    strong: rows.filter((r) => r.status === 'strong').length,
  };
}

// How the four race their six: each of ours, how many of theirs it outspeeds at normal Speed, under Tailwind, and under
// Trick Room (slowest first). stranded: ours that outspeed fewer than half of theirs without help — the partners Tailwind
// is for. Used on pick cards and as the "pace" synergy when a lineup has no Tailwind.
export function speedAxis(lineup, opps) {
  if (!lineup.length || !opps.length) return null;
  if (!lineup.every((p) => p.stats?.spe != null) || !opps.every((o) => o.stats?.spe != null)) return null;
  const beat = (us, them, tr) => (tr ? us < them : us > them);
  const row = (tw, tr) => lineup.map((p) => {
    const spe = speedOf(p, tw);
    const n = opps.filter((o) => beat(spe, speedOf(o), tr)).length;
    return { name: p.name, spe, outspeeds: n };
  });
  const base = row(false, false);
  const tw = row(true, false);
  const tr = row(false, true);
  const avg = (xs) => Math.round((xs.reduce((s, x) => s + x.outspeeds, 0) / xs.length) * 10) / 10;
  const stranded = base.filter((r) => r.outspeeds < opps.length / 2).map((r) => r.name);
  const hasTw = lineup.some((p) => has(p, new Set(['Tailwind'])));
  return { base, tw, tr, avg: { base: avg(base), tw: avg(tw), tr: avg(tr) }, stranded, hasTw, n: opps.length };
}

// ---------- synergy: what the four do for (or to) each other in doubles ----------

const WEATHER_FANS = {
  sun: { abilities: ['Chlorophyll', 'Solar Power', 'Flower Gift', 'Protosynthesis', 'Harvest', 'Leaf Guard'], boosts: 'Fire', weakens: 'Water' },
  rain: { abilities: ['Swift Swim', 'Rain Dish', 'Hydration', 'Dry Skin'], boosts: 'Water', weakens: 'Fire' },
  sand: { abilities: ['Sand Force', 'Sand Rush', 'Sand Veil'], bulk: 'Rock' },
  snow: { abilities: ['Slush Rush', 'Ice Body', 'Snow Cloak'], bulk: 'Ice' },
};
// Checked against the logged battles (rankAgreement of the brought four, Nov 12, 40 battles): Tailwind scaled by how often
// the setter really sets it improved the fit; the others lowered it at full weight and were about neutral at half.
const SYNERGY_WEIGHT = { weather: 0.5, spread: 0.5, holes: 0.5, leadspread: 0.5, intimidate: 0.5, pace: 1 };
const SAND_PROOF = new Set(['Overcoat', 'Magic Guard', 'Sand Veil', 'Sand Rush', 'Sand Force']);
const REDIRECT = new Set(['Follow Me', 'Rage Powder']);
const SPEED_SETUP = new Set(['Tailwind', 'Trick Room']);
const attacks = (p) => p.moves.filter((m) => m.cls !== 'status');
const moveType = attackType;
const has = (p, names) => p.moves.some((m) => names.has(m.name));
const sumCapped = (xs, lo, hi) => Math.max(lo, Math.min(hi, xs.reduce((s, x) => s + x, 0)));
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// [{ kind, points, text }]: positive helps, negative hurts. Without opps only the lineup's own synergies count.
// weather: our setter's weather and who it helps or hurts. spread: a move that also hits the partner (Earthquake).
// support: Fake Out or redirection next to a Tailwind / Trick Room setter. With opps: holes (a type several of ours are
// weak to that they attack with), leadspread (their likely leads' spread move hits both our leads super-effectively),
// intimidate (our lead's Intimidate softens their physical leads for its partner too).
export function synergies(lineup, opps = []) {
  const out = [];
  const name = (p) => p.name;

  const kinds = [...new Set(lineup.map((p) => p.weather).filter(Boolean))];
  if (kinds.length > 1) out.push({ kind: 'weather', points: -0.5, text: `${list(kinds)} setters undo each other` });
  for (const kind of kinds.length === 1 ? kinds : []) {
    const fan = WEATHER_FANS[kind];
    const setter = lineup.find((p) => p.weather === kind);
    const helped = [];
    const hurt = [];
    for (const p of lineup.filter((x) => x !== setter)) {
      const types = attacks(p).map((m) => moveType(p, m));
      if (fan.abilities.includes(p.ability)) helped.push(`${p.name}'s ${p.ability}`);
      else if (fan.boosts && types.includes(fan.boosts)) helped.push(`${p.name}'s ${fan.boosts} moves`);
      else if (fan.bulk && p.types.includes(fan.bulk)) helped.push(`${p.name}'s bulk`);
      if (fan.weakens && p.types.includes(fan.weakens) && types.includes(fan.weakens)) hurt.push({ p, points: -0.5, why: `${p.name}'s ${fan.weakens} moves` });
      if (kind === 'sand' && !['Rock', 'Ground', 'Steel'].some((t) => p.types.includes(t)) && !SAND_PROOF.has(p.ability) && p.item !== 'Safety Goggles') {
        const sash = p.item === 'Focus Sash';
        hurt.push({ p, points: sash ? -0.5 : -0.25, why: sash ? `${p.name}'s Focus Sash` : `${p.name} (chip damage)` });
      }
    }
    const points = sumCapped([helped.length * 0.5, ...hurt.map((h) => h.points)], -1.5, 1.5);
    if (!helped.length && !hurt.length) continue;
    const parts = [helped.length && `helps ${list(helped)}`, hurt.length && `hurts ${list(hurt.map((h) => h.why))}`].filter(Boolean);
    out.push({ kind: 'weather', points, text: `${setter.name}'s ${kind} ${parts.join(', ')}` });
  }

  for (const p of lineup) {
    const m = attacks(p).find((x) => x.ally);
    if (!m) continue;
    const partners = lineup.filter((x) => x !== p).map((x) => ({ x, eff: x.ability === 'Telepathy' ? 0 : effectiveness(moveType(p, m), x.types, x.ability) }));
    const immune = partners.filter((t) => t.eff === 0).map((t) => name(t.x));
    const weak = partners.filter((t) => t.eff > 1).map((t) => name(t.x));
    const hit = partners.filter((t) => t.eff > 0 && t.eff <= 1).map((t) => name(t.x));
    const use = usesMove(p, m.name);
    const points = sumCapped([immune.length * 0.25, weak.length * -0.5, hit.length * -0.25], -1, 0.5) * use;
    const struck = [...weak.map((n) => `${n} (super-effective)`), ...hit];
    const parts = [struck.length && `hits ${list(struck)}`, immune.length && `${list(immune)} ${immune.length > 1 ? 'are' : 'is'} immune`].filter(Boolean);
    const habit = p.habits?.battles ? ` (used in ${Math.round(use * 100)}% of battles)` : '';
    out.push({ kind: 'spread', points, text: `${p.name}'s ${m.name}${habit} ${parts.join('; ')}` });
  }

  const leads = lineup.slice(0, 2);
  const setter = leads.find((p) => has(p, SPEED_SETUP));
  const helper = setter && leads.find((p) => p !== setter && (has(p, new Set(['Fake Out'])) || has(p, REDIRECT)));
  if (helper) {
    const how = has(helper, new Set(['Fake Out'])) ? 'Fake Out' : helper.moves.find((m) => REDIRECT.has(m.name)).name;
    const what = setter.moves.find((m) => SPEED_SETUP.has(m.name)).name;
    out.push({ kind: 'support', points: 0.5, text: `${helper.name}'s ${how} covers ${setter.name}'s ${what}` });
  }

  if (!opps.length) return weighed(out);
  const used = (m) => m.cls !== 'status' && (m.pct ?? 100) >= 30;

  const tailwinder = lineup.filter((p) => has(p, new Set(['Tailwind']))).sort((a, b) => usesMove(b, 'Tailwind') - usesMove(a, 'Tailwind'))[0];
  if (tailwinder) {
    const odds = usesMove(tailwinder, 'Tailwind');
    const flips = lineup.filter((p) => p !== tailwinder).map((p) => ({ p, n: opps.filter((o) => speedOf(p) <= speedOf(o) && speedOf(p, true) > speedOf(o)).length })).filter((x) => x.n);
    const n = flips.reduce((s, x) => s + x.n, 0);
    const habit = tailwinder.habits?.battles ? ` (sets it in ${Math.round(odds * 100)}% of battles)` : '';
    // Against a Trick Room setter it only counts for the part of the game it isn't up (under it, Tailwind slows ours).
    const tr = trickRoomSetters(opps, TR_MIN);
    const trW = trickRoomWeight(opps);
    const points = Math.round(Math.min(1.5, n * 0.15) * odds * (1 - trW) * 100) / 100;
    const half = tr.length ? ` (${trW >= 0.5 ? 'half' : `${Math.round((1 - trW) * 100)}%`}: under ${list(tr.map(name))}'s Trick Room it only makes yours slower)` : '';
    if (n) out.push({ kind: 'tailwind', points, text: `${tailwinder.name}'s Tailwind${habit} lets ${list(flips.map((x) => `${x.p.name} (${x.n})`))} outspeed ${n === 1 ? 'one' : n} more of theirs${half}` });
  } else if (lineup.every((p) => p.stats?.spe != null) && opps.every((o) => o.stats?.spe != null)) {
    // No Tailwind: partners that outspeed fewer than half of theirs are racing cold. Calibrated so a bulky four
    // without Whimsicott into a fast six (Salamence / Sneasler / Charizard…) stops beating a Whim-back sheet on score alone.
    const stranded = lineup.filter((p) => opps.filter((o) => speedOf(o) > speedOf(p)).length >= opps.length / 2);
    if (stranded.length) {
      const points = Math.round(Math.min(1.5, stranded.length * 0.4) * -100) / 100;
      out.push({
        kind: 'pace',
        points,
        text: `${list(stranded.map(name))} outspeed${stranded.length > 1 ? '' : 's'} fewer than half of theirs with no Tailwind on this four`,
      });
    }
  }
  // Each hole costs more the more of theirs carry the type and the more of ours it hits (4× counts extra).
  const holes = typeHoles(lineup)
    .map((h) => ({ ...h, by: opps.filter((o) => o.moves.some((m) => used(m) && moveType(o, m) === h.type)) }))
    .filter((h) => h.by.length);
  if (holes.length) {
    const points = sumCapped(holes.map((h) => -0.25 * h.by.length * (h.weak.length - h.resist.length + (h.x4.length ? 1 : 0))), -3, 0);
    out.push({ kind: 'holes', points, text: `${holes.map((h) => `${h.type} hits ${list(h.weak.map(name))}, and ${list(h.by.map(name))} carr${h.by.length > 1 ? 'y' : 'ies'} it`).join('; ')}` });
  }

  const theirLeads = opps.filter((o) => o.lead != null).sort((a, b) => b.lead - a.lead).slice(0, 2);
  if (leads.length === 2) {
    const both = theirLeads.flatMap((o) => o.moves.filter((m) => used(m) && m.spread && leads.every((p) => effectiveness(moveType(o, m), p.types, p.ability) > 1)).map((m) => `${o.name}'s ${m.name}`));
    if (both.length) out.push({ kind: 'leadspread', points: Math.max(-1, both.length * -0.5), text: `${list(both)} hit${both.length > 1 ? '' : 's'} both your leads super-effectively` });
  }

  const intimidator = leads.find((p) => p.ability === 'Intimidate');
  if (intimidator) {
    const physical = theirLeads.filter((o) => {
      const hits = o.moves.filter(used);
      const phys = hits.filter((m) => m.cls === 'physical').reduce((s, m) => s + (m.pct ?? 100), 0);
      return hits.length && phys >= 0.6 * hits.reduce((s, m) => s + (m.pct ?? 100), 0) && !IGNORE_INTIMIDATE.has(o.ability) && !['Defiant', 'Competitive', 'Guard Dog'].includes(o.ability);
    });
    if (physical.length) out.push({ kind: 'intimidate', points: physical.length * 0.25, text: `${intimidator.name}'s Intimidate softens ${list(physical.map(name))} for its partner too` });
  }
  return weighed(out);
}
const weighed = (xs) => xs.map((x) => ({ ...x, points: Math.round(x.points * (SYNERGY_WEIGHT[x.kind] ?? 1) * 100) / 100 }));

// One Mega Evolution per battle. members: [{ base, mega }] (mega null without its stone). With two or more stones the
// lineup is judged once per choice of Mega (the others in base form) and the best one counts; .mega is its index.
export function evaluateLineup(members, opps, ctx = {}) {
  const holders = members.flatMap((m, i) => (m.mega ? [i] : []));
  const judge = (k = null) => ({ ...evaluatePlan(members.map((m, i) => (i === k ? m.mega : m.base)), opps, ctx), mega: k });
  if (holders.length <= 1) return judge(holders[0]);
  return holders.map(judge).sort((a, b) => b.score - a.score)[0];
}

// Win chance from a plan score, fitted to logged results ([{ score, win }]): logistic regression on the standardized
// score, with a light pull of the slope toward 0 so a few dozen battles can't overfit. null with fewer than 8.
export function fitWinChance(points) {
  if (points.length < 8) return null;
  const n = points.length;
  const mean = points.reduce((s, p) => s + p.score, 0) / n;
  const sd = Math.sqrt(points.reduce((s, p) => s + (p.score - mean) ** 2, 0) / n) || 1;
  let a = 0;
  let b = 0;
  for (let it = 0; it < 3000; it++) {
    let ga = 0;
    let gb = b;
    for (const p of points) {
      const x = (p.score - mean) / sd;
      const err = 1 / (1 + Math.exp(-(a + b * x))) - (p.win ? 1 : 0);
      ga += err;
      gb += err * x;
    }
    a -= (0.5 * ga) / n;
    b -= (0.5 * gb) / n;
  }
  return { chance: (score) => 1 / (1 + Math.exp(-(a + (b * (score - mean)) / sd))), mean, sd, slope: b / sd };
}

// How often a win scored higher than a loss, over every win/loss pair (0.5: the score says nothing; ties count half).
export function rankAgreement(points) {
  const wins = points.filter((p) => p.win).map((p) => p.score);
  const losses = points.filter((p) => !p.win).map((p) => p.score);
  if (!wins.length || !losses.length) return null;
  let right = 0;
  for (const w of wins) for (const l of losses) right += w > l ? 1 : w === l ? 0.5 : 0;
  return right / (wins.length * losses.length);
}

// Plan indexes best first: score, then fewer open threats, then more strong answers, then list order.
export function rankPlans(evals) {
  return evals
    .map((e, i) => ({ e, i }))
    .filter((x) => x.e)
    .sort((a, b) => b.e.score - a.e.score || a.e.open - b.e.open || b.e.strong - a.e.strong || a.i - b.i)
    .map((x) => x.i);
}
