// A throwaway copy of the roster with a mocked, finished battle, served on its own port so the real roster is never touched.
// Usage: npm run demo  (http://localhost:5189, override with PORT). Each run rebuilds the mock from data/roster.json.
// npm run demo -- --live stops at the start of turn 3 instead, to try logging a turn.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'data', 'demo', 'roster.json');
const roster = JSON.parse(await readFile(path.join(root, 'data', 'roster.json'), 'utf8'));
const live = process.argv.includes('--live');

// The mock battle is played with this four; reuse a matrix pick that brings it, or add one.
const FOUR = ['whimsicott', 'tyranitar', 'sylveon', 'arcanine'];
roster.team.lineups ??= [];
roster.team.strats ??= [];
roster.team.matrix ??= [];
const lineupOf = (id) => roster.team.lineups.find((l) => l.id === id);
let activePick = null;
for (const cell of roster.team.matrix) {
  const i = cell.picks.findIndex((p) => (lineupOf(p.lineupId)?.slots || []).join() === FOUR.join());
  if (i >= 0) { activePick = { pace: cell.pace, vs: cell.vs, i }; break; }
}
if (!activePick) {
  let lineup = roster.team.lineups.find((l) => (l.slots || []).join() === FOUR.join());
  if (!lineup) {
    lineup = { id: 'demo-four', name: 'Mock battle four', about: 'Demo only', slots: FOUR };
    roster.team.lineups.push(lineup);
  }
  let strat = roster.team.strats[0] || { id: 'demo-play', name: 'Demo play', about: 'Demo only', pace: 'neutral', turn1: '' };
  if (!roster.team.strats.includes(strat)) roster.team.strats.push(strat);
  let cell = roster.team.matrix.find((c) => c.pace === 'neutral' && c.vs === 'general');
  if (!cell) {
    cell = { pace: 'neutral', vs: 'general', picks: [] };
    roster.team.matrix.push(cell);
  }
  cell.picks.unshift({ lineupId: lineup.id, stratId: strat.id });
  cell.picks = cell.picks.slice(0, 3);
  activePick = { pace: 'neutral', vs: 'general', i: 0 };
}

// Our max HP (level 50 builds): our HP is written in real HP like in game, theirs in %.
const MAX = { whimsicott: 137, tyranitar: 177, sylveon: 202, arcanine: 197 };
const pct = (tag, v) => (tag.startsWith('you:') ? Math.round((v / MAX[tag.slice(4)]) * 10000) / 100 : v);

const W = 'you:whimsicott', T = 'you:tyranitar', A = 'you:arcanine', S = 'you:sylveon';
const INC = 'them:Incineroar', RIL = 'them:Rillaboom', CHOMP = 'them:Garchomp', GAMBIT = 'them:Kingambit';

// Plays the battle through the same state the Battle page keeps (see AGENTS.md → battle).
const b = {
  step: 'play',
  leads: ['Incineroar', 'Rillaboom'],
  seen: [],
  field: { you: ['whimsicott', 'tyranitar'], them: ['Incineroar', 'Rillaboom'] },
  fainted: [], hp: {}, maxHp: {}, status: {}, turn: 1, log: [],
  tailwind: 0, theirTailwind: 0, trickRoom: 0,
  weather: { kind: 'sand', turns: 5 }, // Tyranitar's Sand Stream as it leads
  snapshots: [], result: null, note: '',
};
const snapshot = () => {
  const keep = ['turn', 'field', 'hp', 'status', 'fainted', 'weather', 'tailwind', 'theirTailwind', 'trickRoom'];
  b.snapshots = [...b.snapshots.filter((s) => s.turn !== b.turn), structuredClone(Object.fromEntries(keep.map((k) => [k, b[k]])))];
};
const faint = (tag) => {
  const [side, key] = tag.split(':');
  b.field[side] = b.field[side].filter((k) => k !== key);
  b.fainted.push(tag);
  b.hp[tag] = 0;
};
// move(by, name, target, { tag: hpAfter }): ours in real HP, theirs in %.
const move = (by, name, target, hits = {}) => {
  if (!b.log.some((e) => e.turn === b.turn)) snapshot();
  const e = { turn: b.turn, by, move: name };
  if (target) e.target = target;
  for (const [tag, after] of Object.entries(hits)) {
    const before = b.hp[tag] ?? 100;
    const left = pct(tag, after);
    (e.dmg ??= {})[tag] = { drop: Math.round((before - left) * 100) / 100, left };
    b.hp[tag] = left;
    if (left === 0) faint(tag);
  }
  if (name === 'Tailwind') b[by.startsWith('you:') ? 'tailwind' : 'theirTailwind'] = 4;
  b.log.push(e);
};
const setHp = (tag, after) => { b.hp[tag] = pct(tag, after); }; // recoil and other HP changes nobody logs as a hit
const comeIn = (side, key) => {
  b.field[side].push(key);
  if (side === 'them' && !b.leads.includes(key)) b.seen.push(key);
};
const endTurn = () => {
  b.turn += 1;
  for (const k of ['tailwind', 'theirTailwind', 'trickRoom']) b[k] = Math.max(0, b[k] - 1);
  if (b.weather) b.weather = b.weather.turns > 1 ? { ...b.weather, turns: b.weather.turns - 1 } : null;
  snapshot();
};

// Damage stays near the app's estimates so the replay doesn't flag made-up clues.
snapshot();
// Turn 1: Fake Out on Whimsicott, Grassy Glide (priority in Rillaboom's terrain) on Tyranitar, Rock Slide into both.
move(INC, 'Fake Out', W, { [W]: 107 });
move(RIL, 'Grassy Glide', T, { [T]: 52 });
move(T, 'Rock Slide', null, { [INC]: 60, [RIL]: 71 });
endTurn();
// Turn 2: Tailwind goes up, Tyranitar falls before it moves, Arcanine replaces it (Intimidate).
move(W, 'Tailwind');
move(RIL, 'Grassy Glide', T, { [T]: 0 });
move(INC, 'Darkest Lariat', W, { [W]: 61 });
comeIn('you', 'arcanine');
endTurn();

function playToTheEnd() {
  // Turn 3: Encore locks Incineroar into Darkest Lariat, Flare Blitz takes Rillaboom (recoil), Garchomp comes in.
  move(W, 'Encore', INC);
  move(A, 'Flare Blitz', RIL, { [RIL]: 0 });
  setHp(A, 148);
  move(INC, 'Darkest Lariat', A, { [A]: 110 });
  comeIn('them', 'Garchomp');
  endTurn();
  // Turn 4: Extreme Speed chips Garchomp first, Moonblast finishes it, Kingambit comes in.
  move(A, 'Extreme Speed', CHOMP, { [CHOMP]: 72 });
  move(W, 'Moonblast', CHOMP, { [CHOMP]: 0 });
  move(INC, 'Darkest Lariat', A, { [A]: 72 });
  comeIn('them', 'Kingambit');
  endTurn();
  // Turn 5: Sucker Punch takes Whimsicott, Flare Blitz burns Kingambit (heavy recoil), Parting Shot has no one to switch to.
  // Sylveon replaces Whimsicott; Tailwind and sand both run out.
  move(GAMBIT, 'Sucker Punch', W, { [W]: 0 });
  move(A, 'Flare Blitz', GAMBIT, { [GAMBIT]: 10 });
  b.status[GAMBIT] = 'brn';
  setHp(A, 10);
  move(INC, 'Parting Shot', A);
  comeIn('you', 'sylveon');
  endTurn();
  // Turn 6: Extreme Speed finishes Kingambit, Hyper Voice finishes Incineroar before it moves.
  move(A, 'Extreme Speed', GAMBIT, { [GAMBIT]: 0 });
  delete b.status[GAMBIT];
  move(S, 'Hyper Voice', null, { [INC]: 0 });
  b.result = 'win';
  b.step = 'done';
  b.note = 'Mock battle (demo data): Fake Out + Grassy Glide took Tyranitar early; Tailwind, Encore and Extreme Speed carried the rest. Flare Blitz recoil left Arcanine on 10 HP.';
}
if (!live) playToTheEnd();

roster.opponent = ['Incineroar', 'Rillaboom', 'Garchomp', 'Kingambit', 'Sneasler', 'Gholdengo'];
delete roster.team.plans;
delete roster.team.activePlan;
roster.team.activePick = activePick;
roster.battle = b;
roster.updatedBy = 'agent';
roster.updatedAt = new Date().toISOString();
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(roster, null, 2) + '\n');

process.env.ROSTER_FILE = out;
process.env.PORT ??= '5189';
await import('../server.mjs');
