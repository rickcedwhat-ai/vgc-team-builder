// A throwaway copy of the roster with a mocked battle, served on its own port so the real roster is never touched.
// Usage: npm run demo  (http://localhost:5189, override with PORT). Each run rebuilds the mock from data/roster.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'data', 'demo', 'roster.json');
const roster = JSON.parse(await readFile(path.join(root, 'data', 'roster.json'), 'utf8'));

const planIndex = roster.team.plans.findIndex((p) => p.title === 'Default');
if (planIndex < 0) throw new Error('The mock battle is built around the "Default" game plan');

// Our max HP (level 50 builds) so our hits can be written in real HP like in game.
const MAX = { whimsicott: 137, tyranitar: 177, sylveon: 202, arcanine: 197 };
const pct = (tag, v) => {
  const id = tag.startsWith('you:') && tag.slice(4);
  return id ? Math.round((v / MAX[id]) * 10000) / 100 : v;
};

// hit(turn, by, move, target, { tag: [before, after] }) with ours in HP and theirs in %.
const hit = (turn, by, move, target, changes = {}) => {
  const e = { turn, by, move };
  if (target) e.target = target;
  const dmg = Object.fromEntries(Object.entries(changes).map(([tag, [before, after]]) => {
    const left = pct(tag, after);
    return [tag, { drop: Math.round((pct(tag, before) - left) * 100) / 100, left }];
  }));
  if (Object.keys(dmg).length) e.dmg = dmg;
  return e;
};

const W = 'you:whimsicott', T = 'you:tyranitar', A = 'you:arcanine', S = 'you:sylveon';
const INC = 'them:Incineroar', RIL = 'them:Rillaboom', CHOMP = 'them:Garchomp', GAMBIT = 'them:Kingambit';

const turns = [
  // Turn 1: Fake Out on Whimsicott, Grassy Glide (priority in their terrain) on Tyranitar, Rock Slide back.
  hit(1, INC, 'Fake Out', W, { [W]: [137, 110] }),
  hit(1, RIL, 'Grassy Glide', T, { [T]: [177, 52] }),
  hit(1, T, 'Rock Slide', null, { [INC]: [100, 62], [RIL]: [100, 70] }),
  // Turn 2: Tailwind goes up, Tyranitar goes down before it moves, Arcanine comes in.
  hit(2, W, 'Tailwind'),
  hit(2, RIL, 'Grassy Glide', T, { [T]: [52, 0] }),
  hit(2, INC, 'Darkest Lariat', W, { [W]: [110, 52] }),
  // Turn 3: Encore locks Incineroar, Arcanine removes Rillaboom (and takes recoil), Garchomp comes in.
  hit(3, W, 'Encore', INC),
  hit(3, A, 'Flare Blitz', RIL, { [RIL]: [70, 0] }),
  hit(3, INC, 'Darkest Lariat', A, { [A]: [160, 118] }),
  // Turn 4: Moonblast on Garchomp, then Extreme Speed (in progress: no target picked yet).
  hit(4, W, 'Moonblast', CHOMP, { [CHOMP]: [100, 22] }),
];
const inProgress = [...turns, { turn: 4, by: A, move: 'Extreme Speed' }];

roster.opponent = ['Incineroar', 'Rillaboom', 'Garchomp', 'Kingambit', 'Sneasler', 'Gholdengo'];
roster.team.activePlan = planIndex;
roster.battle = {
  step: 'play',
  leads: ['Incineroar', 'Rillaboom'],
  seen: ['Garchomp'],
  field: { you: ['whimsicott', 'arcanine'], them: ['Incineroar', 'Garchomp'] },
  fainted: [T, RIL],
  hp: { [W]: pct(W, 52), [T]: 0, [A]: pct(A, 118), [INC]: 62, [RIL]: 0, [CHOMP]: 22 },
  maxHp: {},
  status: { [INC]: 'brn' },
  turn: 4,
  log: inProgress,
  tailwind: 2,
  theirTailwind: 0,
  trickRoom: 0,
  weather: { kind: 'sand', turns: 2 },
  result: null,
  note: '',
};

// The same game played out, as it would look in the battle log once saved.
const finished = [
  ...turns,
  hit(4, A, 'Extreme Speed', CHOMP, { [CHOMP]: [22, 0] }),
  hit(4, INC, 'Darkest Lariat', A, { [A]: [118, 80] }),
  hit(5, GAMBIT, 'Sucker Punch', W, { [W]: [52, 0] }),
  hit(5, A, 'Flare Blitz', GAMBIT, { [GAMBIT]: [100, 30] }),
  hit(5, INC, 'Flare Blitz', A, { [A]: [80, 62] }),
  hit(6, A, 'Extreme Speed', GAMBIT, { [GAMBIT]: [30, 0] }),
  hit(6, S, 'Hyper Voice', null, { [INC]: [62, 0] }),
];
roster.battles = [...(roster.battles ?? []), {
  date: new Date().toISOString().slice(0, 10),
  result: 'win',
  score: '2-0',
  plan: 'Default',
  lineup: [...roster.team.plans[planIndex].slots],
  opponent: [...roster.opponent],
  leads: ['Incineroar', 'Rillaboom'],
  brought: ['Incineroar', 'Rillaboom', 'Garchomp', 'Kingambit'],
  fainted: [T, RIL, CHOMP, W, GAMBIT, INC],
  turns: finished,
  note: 'Mock battle (demo data)',
}];

roster.updatedBy = 'agent';
roster.updatedAt = new Date().toISOString();
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(roster, null, 2) + '\n');

process.env.ROSTER_FILE = out;
process.env.PORT ??= '5189';
await import('../server.mjs');
