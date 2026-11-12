#!/usr/bin/env node
// Builds public/meta.json from Smogon's monthly usage stats for Pokémon Champions VGC.
// Usage: node scripts/update-meta.mjs [--month 2026-10] [--format gen9championsvgc2026regmc] [--cutoff 1500]
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(/\s+/)));
const cutoff = args.cutoff ?? '1500';
const STATS = 'https://www.smogon.com/stats';
const SD = 'https://play.pokemonshowdown.com/data';

const getText = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
};
const getJson = async (url) => JSON.parse(await getText(url));
const getExports = async (url) => {
  const exports = {};
  new Function('exports', await getText(url))(exports);
  return Object.values(exports)[0];
};

async function latest() {
  const months = [...(await getText(`${STATS}/`)).matchAll(/href="(\d{4}-\d{2})\/"/g)].map((m) => m[1]).sort().reverse();
  for (const month of months.slice(0, 3)) {
    const formats = [...(await getText(`${STATS}/${month}/`)).matchAll(/href="(gen9championsvgc\d+reg\w+?)-\d+\.txt"/g)]
      .map((m) => m[1])
      .filter((f) => !f.endsWith('bo3'));
    if (formats.length) return { month, format: args.format ?? formats.sort().at(-1) };
  }
  throw new Error('No Champions VGC stats found');
}

const { month, format } = args.month ? { month: args.month, format: args.format ?? 'gen9championsvgc2026regmc' } : await latest();
console.log(`Fetching ${month} ${format} (${cutoff}+)…`);

const [chaos, leadsText, moves, dex, items, abilities] = await Promise.all([
  getJson(`${STATS}/${month}/chaos/${format}-${cutoff}.json`),
  getText(`${STATS}/${month}/leads/${format}-${cutoff}.txt`),
  getJson(`${SD}/moves.json`),
  getJson(`${SD}/pokedex.json`),
  getExports(`${SD}/items.js`),
  getExports(`${SD}/abilities.js`),
]);

const toId = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const pct = (n, total) => Math.round((n / total) * 1000) / 10;
const add = (into, from) => {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
};
const top = (counts, total, n, name) => Object.entries(counts)
  .filter(([k]) => name(k))
  .sort((a, b) => b[1] - a[1])
  .slice(0, n)
  .map(([k, v]) => ({ name: name(k), pct: pct(v, total) }));

// Smogon logs one lead per team per game, so twice the ratio is the chance of leading (avg ≈ 2 of 6).
const leads = {};
for (const m of leadsText.matchAll(/^\|\s*\d+\s*\|\s*(.+?)\s*\|\s*[\d.]+%\s*\|\s*(\d+)/gm)) leads[m[1]] = Number(m[2]);

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const NATURES = {
  Lonely: ['atk', 'def'], Brave: ['atk', 'spe'], Adamant: ['atk', 'spa'], Naughty: ['atk', 'spd'],
  Bold: ['def', 'atk'], Relaxed: ['def', 'spe'], Impish: ['def', 'spa'], Lax: ['def', 'spd'],
  Timid: ['spe', 'atk'], Hasty: ['spe', 'def'], Jolly: ['spe', 'spa'], Naive: ['spe', 'spd'],
  Modest: ['spa', 'atk'], Mild: ['spa', 'def'], Quiet: ['spa', 'spe'], Rash: ['spa', 'spd'],
  Calm: ['spd', 'atk'], Gentle: ['spd', 'def'], Sassy: ['spd', 'spe'], Careful: ['spd', 'spa'],
};
// Level 50 stats in Champions: HP = base + SP + 75, others = floor((base + SP + 20) × nature).
const statsOf = (d, spread) => {
  const [nature, sp] = spread.split(':');
  const pts = sp.split('/').map(Number);
  const [up, down] = NATURES[nature] ?? [];
  return Object.fromEntries(STAT_KEYS.map((k, i) => [k, k === 'hp'
    ? d.baseStats.hp + pts[i] + 75
    : Math.floor((d.baseStats[k] + pts[i] + 20) * (k === up ? 1.1 : k === down ? 0.9 : 1))]));
};
const speedOf = (d, spread) => statsOf(d, spread).spe;
const topSpread = (list) => {
  let best = null;
  for (const { d, entry } of list) {
    for (const [s, w] of Object.entries(entry.Spreads)) if (!best || w > best.w) best = { d, s, w };
  }
  return best ? statsOf(best.d, best.s) : null;
};
// Weighted 10th / 50th / 90th percentile Speed at level 50 across every spread players run.
function speedRange(list) {
  const pts = [];
  for (const { d, entry } of list) for (const [s, w] of Object.entries(entry.Spreads)) pts.push([speedOf(d, s), w]);
  pts.sort((a, b) => a[0] - b[0]);
  const total = pts.reduce((s, p) => s + p[1], 0);
  const at = (q) => {
    let acc = 0;
    for (const [v, w] of pts) if ((acc += w) >= q * total) return v;
    return pts.at(-1)?.[0] ?? null;
  };
  return total ? { slow: at(0.1), typical: at(0.5), fast: at(0.9) } : null;
}

const groups = new Map();
for (const [name, entry] of Object.entries(chaos.data)) {
  const d = dex[toId(name)];
  if (!d) continue;
  const isMega = /^Mega/.test(d.forme ?? '');
  const base = isMega ? d.baseSpecies : name;
  if (!groups.has(base)) groups.set(base, { base, entries: [] });
  groups.get(base).entries.push({ name, d, entry, isMega });
}

const spriteId = (d) => toId(d.baseSpecies ?? d.name) + (d.forme ? `-${toId(d.forme)}` : '');

const species = [];
for (const { base, entries } of groups.values()) {
  const d = dex[toId(base)];
  if (!d) continue;
  const weight = (e) => Object.values(e.entry.Abilities).reduce((a, b) => a + b, 0);
  const total = entries.reduce((s, e) => s + weight(e), 0);
  const moveCounts = {};
  const itemCounts = {};
  const abilityCounts = {};
  for (const e of entries) {
    add(moveCounts, e.entry.Moves);
    add(itemCounts, e.entry.Items);
    if (!e.isMega) add(abilityCounts, e.entry.Abilities);
  }
  const baseWeight = entries.filter((e) => !e.isMega).reduce((s, e) => s + weight(e), 0);
  const raw = entries.reduce((s, e) => s + e.entry['Raw count'], 0);
  const led = entries.reduce((s, e) => s + (leads[e.name] ?? 0), 0);
  species.push({
    name: base,
    types: d.types,
    num: d.num,
    sprite: spriteId(d),
    usage: Math.round(entries.reduce((s, e) => s + e.entry.usage, 0) * 1000) / 10,
    lead: raw ? Math.min(100, Math.round((200 * led) / raw)) : null,
    speed: speedRange(entries.filter((e) => !e.isMega)),
    stats: topSpread(entries.filter((e) => !e.isMega)),
    moves: top(moveCounts, total, 8, (k) => moves[k]?.name).map((m) => {
      const mv = moves[toId(m.name)];
      return {
        ...m, type: mv.type, cat: mv.category, power: mv.basePower || null,
        ...(mv.priority ? { priority: mv.priority } : {}),
        ...(['allAdjacentFoes', 'allAdjacent'].includes(mv.target) ? { spread: true } : {}),
        ...(mv.target === 'allAdjacent' ? { ally: true } : {}),
        ...(mv.multihit ? { hits: mv.multihit } : {}),
      };
    }),
    abilities: baseWeight ? top(abilityCounts, baseWeight, 3, (k) => abilities[k]?.name) : [],
    items: top(itemCounts, total, 3, (k) => items[k]?.name),
    megas: entries.filter((e) => e.isMega).map((e) => ({
      name: e.name,
      types: e.d.types,
      ability: Object.values(e.d.abilities)[0],
      pct: pct(weight(e), total),
      speed: speedRange([e]),
      stats: topSpread([e]),
    })).sort((a, b) => b.pct - a.pct),
  });
}
species.sort((a, b) => b.usage - a.usage);

const out = {
  source: `Smogon usage stats, ${format}, ${month}, ${cutoff}+ rating`,
  url: `${STATS}/${month}/chaos/${format}-${cutoff}.json`,
  month,
  format,
  cutoff: Number(cutoff),
  battles: chaos.info['number of battles'],
  generatedAt: new Date().toISOString(),
  species,
};
const file = fileURLToPath(new URL('../public/meta.json', import.meta.url));
await writeFile(file, `${JSON.stringify(out)}\n`);
console.log(`Wrote ${species.length} species to public/meta.json`);
