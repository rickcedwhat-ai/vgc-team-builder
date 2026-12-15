import { readFileSync } from 'node:fs';
import { calcStats, WEATHER_ABILITIES } from '../public/battle.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
export const meta = read('../public/meta.json');
export const roster = read('../data/roster.json');

// The app gets these from PokéAPI at runtime; tests use a fixed copy.
const MOVES = {
  Moonblast: { type: 'Fairy', cls: 'special', power: 95 },
  Tailwind: { type: 'Flying', cls: 'status', power: null },
  Protect: { type: 'Normal', cls: 'status', power: null, priority: 4 },
  Encore: { type: 'Normal', cls: 'status', power: null },
  'Rock Slide': { type: 'Rock', cls: 'physical', power: 75, spread: true },
  'Knock Off': { type: 'Dark', cls: 'physical', power: 65 },
  'Dragon Dance': { type: 'Dragon', cls: 'status', power: null },
  'Flare Blitz': { type: 'Fire', cls: 'physical', power: 120 },
  'Play Rough': { type: 'Fairy', cls: 'physical', power: 90 },
  'Extreme Speed': { type: 'Normal', cls: 'physical', power: 80, priority: 2 },
  'Hyper Voice': { type: 'Normal', cls: 'special', power: 90, spread: true },
  'Shadow Ball': { type: 'Ghost', cls: 'special', power: 80 },
  Yawn: { type: 'Normal', cls: 'status', power: null },
  'High Horsepower': { type: 'Ground', cls: 'physical', power: 95 },
  Earthquake: { type: 'Ground', cls: 'physical', power: 100, spread: true, ally: true },
  'Dragon Claw': { type: 'Dragon', cls: 'physical', power: 80 },
  'Shadow Claw': { type: 'Ghost', cls: 'physical', power: 70 },
  Sandstorm: { type: 'Rock', cls: 'status', power: null },
  'Dragon Pulse': { type: 'Dragon', cls: 'special', power: 85 },
  'Earth Power': { type: 'Ground', cls: 'special', power: 90 },
  'Power Gem': { type: 'Rock', cls: 'special', power: 80 },
};

// Builds the tests were written against, so retraining in the game doesn't break them (Garchomp: the physical
// Mega Garchomp set it had until Nov 12; Tyranitar: Dragon Dance and 2 Speed points, also until Nov 12;
// Gliscor: High Horsepower and Tailwind, until Nov 12).
// Whimsicott, Arcanine and Sylveon use their sets from 7bc4775.
const PINNED = {
  whimsicott: { ability: 'Prankster', item: 'Focus Sash', nature: 'Timid', moves: ['Moonblast', 'Tailwind', 'Protect', 'Encore'], statPoints: { hp: 2, atk: 0, def: 0, spa: 32, spd: 0, spe: 32 } },
  arcanine: { ability: 'Intimidate', item: 'Sitrus Berry', nature: 'Adamant', moves: ['Flare Blitz', 'Play Rough', 'Extreme Speed', 'Protect'], statPoints: { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 2 } },
  sylveon: { ability: 'Pixilate', item: 'Fairy Feather', nature: 'Modest', moves: ['Hyper Voice', 'Moonblast', 'Yawn', 'Protect'], statPoints: { hp: 32, atk: 0, def: 0, spa: 32, spd: 0, spe: 2 } },
  gliscor: { ability: 'Hyper Cutter', item: 'Leftovers', nature: 'Adamant', moves: ['High Horsepower', 'Protect', 'Knock Off', 'Tailwind'], statPoints: { hp: 0, atk: 32, def: 2, spa: 0, spd: 0, spe: 32 } },
  garchomp: { ability: 'Rough Skin', item: 'Garchompite', nature: 'Adamant', moves: ['Earthquake', 'Rock Slide', 'Dragon Claw', 'Protect'], statPoints: { hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 } },
  tyranitar: { ability: 'Sand Stream', item: 'Life Orb', nature: 'Adamant', moves: ['Rock Slide', 'Knock Off', 'Protect', 'Dragon Dance'], statPoints: { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 2 } },
};

// Mirrors the app: Mega when it holds a Mega Stone (form 'mega' / 'base' forces it).
export function ours(id, form = null) {
  const p = roster.pokemon.find((x) => x.id === id);
  const b = PINNED[id] ?? p.current;
  const stone = !!b.item && b.item !== 'Eviolite' && /ite( [XYZ])?$/.test(b.item);
  const form1 = (p.megas ?? []).find((m) => m.stone === b.item) ?? p.mega;
  const mega = form1 && form !== 'base' && (form === 'mega' || stone) ? form1 : null;
  const ability = mega?.ability ?? b.ability;
  return {
    name: p.species,
    types: (mega?.types ?? p.types).filter(Boolean),
    ability,
    item: b.item,
    stats: calcStats(mega?.baseStats ?? p.baseStats, b.statPoints, b.nature),
    endure: b.item === 'Focus Sash' || ability === 'Sturdy',
    weather: WEATHER_ABILITIES[ability] ?? null,
    moves: b.moves.filter(Boolean).map((name) => ({ name, priority: 0, ...MOVES[name] })),
  };
}

// Mirrors the app's opponent model: Mega if most players use it (form 'mega' / 'base' forces it), top-4 moves plus anything at 20%+.
export function theirs(name, form = null) {
  const m = meta.species.find((s) => s.name === name);
  const top = [...m.megas].sort((a, c) => c.pct - a.pct)[0] ?? null;
  const mega = form === 'base' ? null : form === 'mega' ? top : top?.pct >= 50 ? top : null;
  const ability = mega?.ability ?? (m.abilities[0]?.pct >= 50 ? m.abilities[0].name : null);
  const held = m.items.find((i) => !(m.megas.length && /ite( [XYZ])?$/.test(i.name)));
  const item = mega ? null : held?.pct >= 50 ? held.name : null;
  return {
    name,
    types: mega?.types ?? m.types,
    ability,
    item,
    stats: mega?.stats ?? m.stats,
    endure: item === 'Focus Sash' || ability === 'Sturdy',
    weather: WEATHER_ABILITIES[ability] ?? null,
    lead: m.lead,
    moves: m.moves
      .filter((mv, i) => i < 4 || mv.pct >= 20)
      .map((mv) => ({ name: mv.name, type: mv.type, cls: mv.cat.toLowerCase(), power: mv.power, priority: mv.priority ?? 0, spread: !!mv.spread, hits: mv.hits, pct: mv.pct })),
  };
}

// The lineups the plan tests were written against (Nov 10, before Garchomp), so editing the roster's plans doesn't break them.
export const PLANS = [
  { title: 'Default', slots: ['whimsicott', 'tyranitar', 'sylveon', 'arcanine'] },
  { title: 'Fighting or Ground heavy', slots: ['whimsicott', 'sylveon', 'gliscor', 'arcanine'] },
  { title: 'Steel, Electric or Fire heavy', slots: ['whimsicott', 'arcanine', 'gliscor', 'tyranitar'] },
  { title: 'Water or Ice heavy', slots: ['whimsicott', 'sylveon', 'tyranitar', 'arcanine'] },
  { title: 'Sun or Fake Out leads', slots: ['gliscor', 'arcanine', 'tyranitar', 'whimsicott'] },
];
export const plan = (title) => PLANS.find((p) => p.title.startsWith(title));
