#!/usr/bin/env node
// Rebuild team.matrix from plan scores (same logic as Team overview Score-fill / Done).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rosterPath = process.env.ROSTER_FILE || join(root, 'data/roster.json');
const meta = JSON.parse(readFileSync(join(root, 'public/meta.json'), 'utf8'));
const roster = JSON.parse(readFileSync(rosterPath, 'utf8'));

const { calcStats, WEATHER_ABILITIES } = await import(pathToFileURL(join(root, 'public/battle.js')).href);
const { buildMatrix, metaThreatNames, matrixEqual, MATRIX_MAX_PICKS } = await import(pathToFileURL(join(root, 'public/matrix.js')).href);

const moveMap = new Map();
for (const s of meta.species) {
  for (const mv of s.moves || []) {
    if (!moveMap.has(mv.name)) moveMap.set(mv.name, mv);
  }
}
for (const [name, extra] of Object.entries({
  Tailwind: { type: 'Flying', cat: 'Status', power: null, priority: 0 },
  Protect: { type: 'Normal', cat: 'Status', power: null, priority: 4 },
  'Helping Hand': { type: 'Normal', cat: 'Status', power: null, priority: 5 },
  Yawn: { type: 'Normal', cat: 'Status', power: null },
  Roar: { type: 'Normal', cat: 'Status', power: null, priority: -6 },
  Endeavor: { type: 'Normal', cat: 'Physical', power: null },
  Reflect: { type: 'Psychic', cat: 'Status', power: null },
})) {
  if (!moveMap.has(name)) moveMap.set(name, { name, ...extra });
}

const moveOf = (name) => {
  const mv = moveMap.get(name);
  if (!mv) return { name, type: 'Normal', cls: 'status', power: null, priority: 0 };
  return {
    name,
    type: mv.type,
    cls: (mv.cat || 'Status').toLowerCase(),
    power: mv.power ?? null,
    priority: mv.priority ?? 0,
    spread: !!mv.spread,
    hits: mv.hits,
  };
};

function formsOf(lu) {
  const forms = [];
  for (const id of lu.slots || []) {
    const p = roster.pokemon.find((x) => x.id === id);
    if (!p) continue;
    const b = p.current;
    const stone = !!b.item && b.item !== 'Eviolite' && /ite( [XYZ])?$/.test(b.item);
    const form1 = (p.megas ?? []).find((m) => m.stone === b.item) ?? p.mega;
    const megaForm = form1 && stone ? form1 : null;
    const as = (mega) => {
      const ability = mega?.ability ?? b.ability;
      return {
        name: p.species,
        types: (mega?.types ?? p.types).filter(Boolean),
        ability,
        item: b.item,
        stats: calcStats(mega?.baseStats ?? p.baseStats, b.statPoints, b.nature),
        endure: b.item === 'Focus Sash' || ability === 'Sturdy',
        weather: WEATHER_ABILITIES[ability] ?? null,
        moves: (b.moves || []).filter(Boolean).map(moveOf),
      };
    };
    forms.push({ base: as(null), mega: megaForm ? as(megaForm) : null });
  }
  return forms.length >= 2 ? forms : null;
}

function theirs(name) {
  const m = meta.species.find((s) => s.name === name);
  if (!m) return null;
  const top = [...(m.megas || [])].sort((a, c) => c.pct - a.pct)[0] ?? null;
  const mega = top?.pct >= 50 ? top : null;
  const ability = mega?.ability ?? (m.abilities[0]?.pct >= 50 ? m.abilities[0].name : null);
  const held = (m.items || []).find((i) => !(m.megas?.length && /ite( [XYZ])?$/.test(i.name)));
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
    moves: (m.moves || []).filter((mv, i) => i < 4 || mv.pct >= 20).map((mv) => ({
      name: mv.name, type: mv.type, cls: mv.cat.toLowerCase(), power: mv.power,
      priority: mv.priority ?? 0, spread: !!mv.spread, hits: mv.hits, pct: mv.pct,
    })),
  };
}

const prefer = new Map();
for (const cell of roster.team.matrix || []) {
  const map = new Map();
  for (const p of cell.picks || []) {
    if (p.lineupId && p.stratId && !map.has(p.lineupId)) map.set(p.lineupId, p.stratId);
  }
  prefer.set(`${cell.pace}|${cell.vs}`, map);
}

const next = buildMatrix({
  lineups: roster.team.lineups || [],
  strats: roster.team.strats || [],
  formsOf,
  opponentsFor: (vs, pace) => metaThreatNames(meta.species, vs, { pace }).map(theirs).filter(Boolean),
  maxPicks: MATRIX_MAX_PICKS,
  ctx: { doubles: false },
  prefer,
});

if (matrixEqual(roster.team.matrix, next)) {
  console.log('matrix already best-first; no write');
  process.exit(0);
}

roster.team.matrix = next;
roster.updatedAt = new Date().toISOString();
roster.updatedBy = 'agent';
writeFileSync(rosterPath, `${JSON.stringify(roster, null, 2)}\n`);
for (const c of next) {
  console.log(`${c.pace}/${c.vs}: ${c.picks.map((p) => p.lineupId).join(', ')}`);
}
console.log(`wrote ${rosterPath}`);
