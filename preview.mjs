// Team preview from the camera: their six from the sprites on the selection screen ("Select 4 Pokémon") and our four
// from the panels that light up on "Preparing for Battle". Where things are is measured on one recorded frame of each
// screen and moved onto each new frame by fitting the screen's fixed text (the camera shifts a little between sessions).
// Sprites are matched by scripts/sprites.swift (Apple Vision feature prints) against Showdown's HOME sprites, and the
// in-game sprites kept from previews someone corrected (scripts/sprites/).
import { spawn, execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const at = (box) => [box[0] + box[2] / 2, box[1] + box[3] / 2];

// Text centers on the reference frames, their sprite centers (and the sprite box size), and our panels.
export const SCREENS = {
  select: {
    anchors: [
      [/^double ba/i, [0.5205, 0.2305]], [/^(?:ranked|casual)\W*battles/i, [0.4355, 0.231]], [/^\W*\d\d:\d\d$/, [0.26, 0.2445]],
      [/^select 4/i, [0.421, 0.3495]], [/^done$/i, [0.246, 0.823]], [/^\d\/4$/, [0.1625, 0.8245]], [/^show summary/i, [0.8175, 0.8935]],
    ],
    their: [[0.745, 0.328], [0.752, 0.4], [0.756, 0.483], [0.761, 0.572], [0.761, 0.656], [0.7675, 0.75]],
    size: [0.06, 0.09],
    // The two type icons right of each sprite (a single type sits in the right spot).
    icons: [[0.7875, 0.311], [0.7906, 0.389], [0.7956, 0.472], [0.799, 0.553], [0.804, 0.641], [0.808, 0.73]].map(([x, y]) => [[x, y], [x + 0.0207, y]]),
    icon: [0.021, 0.038],
    // The gender symbol under the icons (tells Indeedee-F from Indeedee).
    gender: [[0.7875, 0.342], [0.791, 0.422], [0.7956, 0.503], [0.8, 0.589], [0.803, 0.676], [0.81, 0.768]],
    symbol: [0.012, 0.022],
  },
  prepare: {
    anchors: [
      [/^double ba/i, [0.5205, 0.219]], [/^(?:ranked|casual)\W*battles/i, [0.4355, 0.2195]],
      [/^preparing for battle/i, [0.5105, 0.269]], [/^standing by/i, [0.2525, 0.828]],
    ],
    their: [[0.658, 0.3375], [0.663, 0.411], [0.665, 0.486], [0.668, 0.575], [0.67, 0.661], [0.674, 0.747]],
    size: [0.05, 0.08],
    ours: [[0.28, 0.3375], [0.274, 0.411], [0.2715, 0.486], [0.265, 0.575], [0.259, 0.661], [0.256, 0.747]],
    panel: [0.09, 0.05],
  },
};

// Least-squares x' = s·x + t on one axis; too little spread keeps the scale at 1.
function fitAxis(pairs) {
  const n = pairs.length;
  const mr = pairs.reduce((a, [r]) => a + r, 0) / n;
  const mo = pairs.reduce((a, [, o]) => a + o, 0) / n;
  const vr = pairs.reduce((a, [r]) => a + (r - mr) ** 2, 0);
  const spread = Math.max(...pairs.map(([r]) => r)) - Math.min(...pairs.map(([r]) => r));
  const s = spread >= 0.1 ? pairs.reduce((a, [r, o]) => a + (r - mr) * (o - mo), 0) / vr : 1;
  return [s, mo - s * mr];
}

// Which preview screen a frame shows, and how its layout moved: { kind, map([x, y]) -> [x, y], scale: [sx, sy] } or null.
export function previewScreen(lines) {
  for (const [kind, screen] of Object.entries(SCREENS)) {
    const pairs = [];
    for (const [re, ref] of screen.anchors) {
      const near = lines.filter((l) => re.test(l.text.trim())).map((l) => at(l.box))
        .filter((p) => Math.hypot(p[0] - ref[0], p[1] - ref[1]) < 0.2)
        .sort((a, b) => Math.hypot(a[0] - ref[0], a[1] - ref[1]) - Math.hypot(b[0] - ref[0], b[1] - ref[1]))[0];
      if (near) pairs.push([ref, near]);
    }
    if (pairs.length < 3 || !pairs.some(([ref]) => ref === screen.anchors[kind === 'select' ? 3 : 2][1])) continue;
    const [sx, tx] = fitAxis(pairs.map(([r, o]) => [r[0], o[0]]));
    const [sy, ty] = fitAxis(pairs.map(([r, o]) => [r[1], o[1]]));
    if ([sx, sy].some((s) => s < 0.7 || s > 1.5)) continue;
    return { kind, scale: [sx, sy], map: ([x, y]) => [sx * x + tx, sy * y + ty] };
  }
  return null;
}

// [x, y, w, h] boxes around the given centers on this frame.
export function boxes(screen, centers, size) {
  return centers.map((c) => {
    const [x, y] = screen.map(c);
    const w = size[0] * screen.scale[0];
    const h = size[1] * screen.scale[1];
    return [x - w / 2, y - h / 2, w, h].map((v) => Math.round(v * 10000) / 10000);
  });
}

// Our six as the selection screen lists them (top to bottom): the left-hand lines that are one of ours.
export function ourRows(lines, ours) {
  const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const byKey = new Map(ours.map((o) => [key(o.name), o.id]));
  const rows = lines.filter((l) => l.box[0] < 0.35 && byKey.has(key(l.text))).sort((a, b) => a.box[1] - b.box[1]).map((l) => byKey.get(key(l.text)));
  return rows.length === 6 && new Set(rows).size === 6 ? rows : null;
}

// What a species' two icon spots show: [first type, second type], or ['none', type] for a single type.
export const iconTypes = (types) => (types.length ? (types.length === 1 ? ['none', types[0]] : types.slice(0, 2)) : null);
export const speciesIcons = (meta) => Object.fromEntries(meta.species.filter((s) => s.types?.length).map((s) => [s.name, iconTypes(s.types)]));

// The gender symbol's mean color: pink ♀, blue ♂, or just the magenta panel (genderless).
export const gender = ([r, g, b]) => (g < 50 ? null : r > b + 15 ? 'f' : b > r ? 'm' : null);

// Forms that come in one gender: "-F" ones are female and their base form male (Indeedee, Basculegion, Meowstic…).
export function genderForms(names) {
  const all = new Set(names);
  const out = {};
  for (const n of names) {
    if (!n.endsWith('-F')) continue;
    out[n] = 'f';
    if (all.has(n.slice(0, -2))) out[n.slice(0, -2)] = 'm';
  }
  return out;
}

// A lit-up (picked) panel is yellow-green; the others are blue.
export const picked = ([r, g, b]) => (r + g) / 2 > b + 15;

// How much the sprite's colors and the species' usage count next to its shape (tuned on recorded previews).
// noIcon: the least a type with no reference icon yet counts as (a right icon is about 0.3 away, a wrong one 0.5 or more).
export const WEIGHTS = { color: 0.5, prior: 0.02, noIcon: 0.35 };
const WRONG_GENDER = 0.3;

// Closest reference per label from a type icon's matches ("Water~17-05-33-4-6" is a Water icon).
export const iconDists = (list) => {
  const out = new Map();
  for (const [name, d] of list) {
    const type = name.split('~')[0];
    if (!out.has(type)) out.set(type, d);
  }
  return out;
};

// Collects scores over the frames of one preview: each species' sprite distance plus how far its type icons are from
// the ones on screen (types: species -> the [left, right] icons it shows). six() is the best guess so far, one
// species per slot, no species twice (the best-scoring pairs are taken first).
export function createVotes(types, { color = WEIGHTS.color, usage = {}, prior = WEIGHTS.prior, noIcon = WEIGHTS.noIcon } = {}) {
  const sums = Array.from({ length: 6 }, () => new Map());
  const top = Math.max(1, ...Object.values(usage));
  // Rarely used species need a little more evidence (usage in %; a species with none counts as 0.1%).
  const rare = (name) => (Object.keys(usage).length ? prior * Math.log(top / Math.max(usage[name] ?? 0.1, 0.1)) : 0);
  const forms = genderForms(Object.keys(types));
  // A type with no reference icon yet: likely when the icon there looks like none of the known ones.
  const unknown = (spot) => Math.min(0.6, Math.max(noIcon, 0.85 - Math.min(...spot.values())));
  let frames = 0;
  return {
    get frames() {
      return frames;
    },
    // matches: per slot [[species, shape, colors], ...]; icons: per icon spot (two per slot) [[icon name, distance], ...];
    // genders: per slot 'f' | 'm' | null.
    add(matches, icons = [], genders = []) {
      if (matches.length !== 6 || matches.some((m) => !m.length)) return;
      frames++;
      const near = icons.length === 12 ? icons.map(iconDists) : null;
      matches.forEach((m, i) => m.forEach(([name, shape, colors = 0]) => {
        const t = types[name];
        const icon = near && t ? [0, 1].reduce((sum, k) => sum + (near[i * 2 + k].get(t[k]) ?? unknown(near[i * 2 + k])), 0) : 0;
        const wrongGender = forms[name] && genders[i] && forms[name] !== genders[i] ? WRONG_GENDER : 0;
        sums[i].set(name, (sums[i].get(name) ?? 0) + shape + color * colors + icon + rare(name) + wrongGender);
      }));
    },
    six() {
      if (!frames) return null;
      const pairs = sums.flatMap((m, i) => [...m].map(([name, d]) => [i, name, d])).sort((a, b) => a[2] - b[2]);
      const out = Array(6).fill(null);
      const used = new Set();
      for (const [i, name] of pairs) {
        if (out[i] || used.has(name)) continue;
        out[i] = name;
        used.add(name);
      }
      return out;
    },
    // Slots whose pick isn't clear: { slot: [pick, runner-ups…] } for runner-ups within `margin` of it (per frame).
    doubts(margin = DOUBT_MARGIN, most = 3) {
      const six = this.six();
      if (!six) return {};
      const out = {};
      six.forEach((pick, i) => {
        const best = sums[i].get(pick);
        const close = [...sums[i]].filter(([name, d]) => name !== pick && !six.includes(name) && (d - best) / frames < margin)
          .sort((a, b) => a[1] - b[1]).slice(0, most - 1).map(([name]) => name);
        if (close.length) out[i] = [pick, ...close];
      });
      return out;
    },
  };
}

// A runner-up this close to the pick (score per frame) gets asked about: the misreads so far were 0.054-0.068 behind,
// though plenty of right picks are that close too.
export const DOUBT_MARGIN = 0.08;

// Learned sprites are cut from the TV like the frames, so any of them sits closer than a HOME sprite (wrong species
// measured 0.58-0.93, HOME 0.9-1.05). Only the closest one counts, and only when it's this close and this far ahead of
// the next learned species (right ones measured 0.26-0.55, 0.2+ ahead).
const LEARNED_MAX = 0.6;
const LEARNED_GAP = 0.12;

// list: one slot's learned matches, closest first ([name~label, shape, colors]).
export function trustLearned(matches) {
  const list = [...matches].sort((a, b) => a[1] - b[1]);
  const [first] = list;
  if (!first || first[1] > LEARNED_MAX) return [];
  const species = (m) => m[0].split('~')[0];
  const next = list.find((m) => species(m) !== species(first));
  return !next || next[1] - first[1] >= LEARNED_GAP ? [first] : [];
}

// Their six read the same over this many selection frames before they're sent (one frame gets about 6 in 7 right).
const STEADY_FRAMES = 3;

// Turns what the preview screens showed into reader events: { kind: 'preview', mons, doubts } (their six, top to bottom) once
// a few frames agree, again whenever the guess changes, and { kind: 'picks', ids } (our four) from Preparing for Battle.
// ours: [{ id, name }] for our team's species and nicknames; team: our six ids in team order (in case the selection
// screen wasn't seen to read the order from). Call over() when a battle is on: the next selection screen is a new one.
export function createPreviewTracker({ types, usage, ours, team }) {
  let votes = null;
  let sent = '';
  let rows = null;
  let picksSent = false;
  return {
    over() {
      votes = null;
    },
    // lines: the frame's text; seen: what look() saw on it (or null).
    frame(lines, seen) {
      const out = [];
      if (seen?.screen === 'select') {
        if (!votes || picksSent) {
          votes = createVotes(types, { usage });
          sent = '';
          rows = null;
          picksSent = false;
        }
        rows = ourRows(lines, ours) ?? rows;
        votes.add(seen.matches, seen.icons, seen.genders);
        const six = votes.six();
        if (votes.frames >= STEADY_FRAMES && six.join() !== sent) {
          sent = six.join();
          out.push({ kind: 'preview', mons: six, doubts: votes.doubts() });
        }
      } else if (seen?.screen === 'prepare' && !picksSent) {
        const order = rows ?? (team.length === 6 ? team : null);
        const lit = seen.colors.map(picked);
        if (order && lit.filter(Boolean).length === 4) {
          picksSent = true;
          out.push({ kind: 'picks', ids: order.filter((_, i) => lit[i]) });
        }
      }
      return out;
    },
  };
}

// The Vision helper, compiled on first use. look(file, lines) returns what a frame showed:
// { screen: 'select', matches, icons, genders } | { screen: 'prepare', colors } | null.
export function createSpriteMatcher({ root }) {
  const source = path.join(root, 'scripts', 'sprites.swift');
  const binary = path.join(root, '.cache', 'sprite-match');
  const dir = path.join(root, '.cache', 'sprites');
  let proc = null;
  let starting = null;
  let buffered = '';
  const queue = [];

  // Reference sprites: the meta's species (Megas show as their base form at team preview).
  async function sprites() {
    const meta = JSON.parse(await readFile(path.join(root, 'public', 'meta.json'), 'utf8'));
    await mkdir(dir, { recursive: true });
    const list = meta.species.filter((s) => !/-Mega$/.test(s.name));
    for (const s of list) {
      const file = path.join(dir, `${s.name}.png`);
      if (await stat(file).catch(() => null)) continue;
      const res = await fetch(`https://play.pokemonshowdown.com/sprites/home-centered/${s.sprite}.png`).catch(() => null);
      if (res?.ok) await writeFile(file, Buffer.from(await res.arrayBuffer()));
    }
  }

  function send(cmd) {
    return new Promise((resolve) => {
      queue.push(resolve);
      proc.stdin.write(`${JSON.stringify(cmd)}\n`);
    });
  }

  async function start() {
    const fresh = await stat(binary).then((b) => stat(source).then((s) => b.mtimeMs >= s.mtimeMs)).catch(() => false);
    if (!fresh) {
      await mkdir(path.dirname(binary), { recursive: true });
      await promisify(execFile)('swiftc', ['-O', source, '-o', binary]);
    }
    await sprites();
    proc = spawn(binary, [], { stdio: ['pipe', 'pipe', 'ignore'] });
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buffered += chunk;
      let nl;
      while ((nl = buffered.indexOf('\n')) >= 0) {
        const line = buffered.slice(0, nl);
        buffered = buffered.slice(nl + 1);
        queue.shift()?.(JSON.parse(line));
      }
    });
    proc.on('exit', () => {
      proc = null;
      starting = null;
      queue.splice(0).forEach((r) => r({}));
    });
    // The panels behind their sprites are magenta.
    await send({ cmd: 'refs', dir, bg: [190, 22, 110] });
    await send({ cmd: 'refs', set: 'types', dir: path.join(root, 'scripts', 'type-icons'), bg: [190, 22, 110] });
    await loadLearned();
  }

  // Sprites cut from previews someone corrected (scripts/sprites/<Species>~<time>-<slot>.png).
  const learnedDir = path.join(root, 'scripts', 'sprites');
  let learned = 0;
  async function loadLearned() {
    await mkdir(learnedDir, { recursive: true });
    ({ refs: learned = 0 } = await send({ cmd: 'refs', set: 'learned', dir: learnedDir, bg: [190, 22, 110], framed: true }));
  }

  // Each slot's matches with the learned sprite mixed in, one entry per species (its closest).
  const merge = (matches, extra, color = WEIGHTS.color) => matches.map((list, i) => {
    const best = new Map();
    for (const [name, shape, colors = 0] of [...list, ...trustLearned(extra[i] ?? [])]) {
      const species = name.split('~')[0];
      const prev = best.get(species);
      if (!prev || shape + color * colors < prev[1] + color * prev[2]) best.set(species, [species, shape, colors]);
    }
    return [...best.values()].sort((a, b) => a[1] - b[1]);
  });

  return {
    async look(file, lines, { skipLearned = () => false } = {}) {
      const screen = previewScreen(lines);
      if (!screen) return null;
      if (!proc) await (starting ??= start());
      const S = SCREENS[screen.kind];
      if (screen.kind === 'prepare') {
        const { colors = [] } = await send({ cmd: 'color', file, boxes: boxes(screen, S.ours, S.panel) });
        return { screen: 'prepare', colors };
      }
      const sprites = boxes(screen, S.their, S.size);
      let { matches = [] } = await send({ cmd: 'match', file, top: 1000, boxes: sprites });
      let extra = [];
      if (learned) {
        ({ matches: extra = [] } = await send({ cmd: 'match', set: 'learned', file, top: 50, boxes: sprites }));
        extra = extra.map((list) => list.filter(([name]) => !skipLearned(name)));
        matches = merge(matches, extra);
      }
      const { matches: icons = [] } = await send({ cmd: 'match', set: 'types', file, top: 1000, boxes: boxes(screen, S.icons.flat(), S.icon) });
      const { colors = [] } = await send({ cmd: 'color', file, boxes: boxes(screen, S.gender, S.symbol) });
      return { screen: 'select', matches, icons, genders: colors.map(gender), sprites, learned: extra };
    },
    // Keeps slot `slot`'s sprite from a selection frame as `species` (someone said that's what it is).
    async learn(file, box, species, label) {
      if (!proc) await (starting ??= start());
      const out = await mkdtemp(path.join(root, '.cache', 'crop-'));
      await send({ cmd: 'crop', file, boxes: [box], out });
      await mkdir(learnedDir, { recursive: true });
      await rename(path.join(out, '0.png'), path.join(learnedDir, `${species}~${label}.png`));
      await rm(out, { recursive: true, force: true });
      await loadLearned();
    },
    stop() {
      proc?.kill();
    },
  };
}
