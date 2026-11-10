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
};

export function ours(id) {
  const p = roster.pokemon.find((x) => x.id === id);
  const b = p.current;
  return {
    name: p.species,
    types: p.types.filter(Boolean),
    ability: b.ability,
    item: b.item,
    stats: calcStats(p.baseStats, b.statPoints, b.nature),
    endure: b.item === 'Focus Sash' || b.ability === 'Sturdy',
    weather: WEATHER_ABILITIES[b.ability] ?? null,
    moves: b.moves.filter(Boolean).map((name) => ({ name, priority: 0, ...MOVES[name] })),
  };
}

// Mirrors the app's opponent model: Mega if most players use it, top-4 moves plus anything at 20%+.
export function theirs(name) {
  const m = meta.species.find((s) => s.name === name);
  const mega = m.megas.find((x) => x.pct >= 50) ?? null;
  const ability = mega?.ability ?? (m.abilities[0]?.pct >= 50 ? m.abilities[0].name : null);
  const item = mega ? null : m.items[0]?.pct >= 50 ? m.items[0].name : null;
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

export const plan = (title) => roster.team.plans.find((p) => p.title.startsWith(title));
