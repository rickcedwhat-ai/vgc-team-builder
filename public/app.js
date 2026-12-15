import {
  STATS, NATURES, TYPES, CHART, TR_MIN, attackType, WEATHER_ABILITIES, WEATHER, WEATHER_MOVES, TERRAIN, TERRAIN_ABILITIES, TERRAIN_MOVES,
  effectiveness, calcStats, hitMult, evaluatePlan, evaluateLineup, DOUBLES_WEIGHT, fitWinChance, rankAgreement, synergies, moveHabits, pairPlan, sendInPicks, rankPlans, bestMove, damage, duel, duelWeather, speedOf,
  priorityOf, orderClue, speedBound, changesSpeed, SPEED_ABILITIES, damageClue, withStatus, withBoosts, typeHoles, grounded, endeavor, endOfTurnLoss, heroForm, hurtsUser, canAffect,
} from './battle.js';
import {
  MATRIX_PACE_ORDER, MATRIX_VS_ORDER, MATRIX_VS, MATRIX_MAX_PICKS, MATRIX_POOL,
  fitTone, metaThreatNames, buildMatrix, matrixEqual,
} from './matrix.js';
import { capturePause, winScore } from './battleStatus.js';
import { moveFacts } from './movefacts.js';
import { matchCores } from './cores.js';
import { typeGrid, typeWhy, speedError, scoreSpeedRound } from './learn.js';
import { parseClause } from './quicklog.js';
import { nickLike } from './ocrlog.js';
import { nickOdds, pickNick } from './nicknames.js';

const STAT_LABEL = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const MAX_SP_TOTAL = 66;
const MAX_SP_STAT = 32;

const TYPE_COLORS = {
  Normal: '#828282', Fire: '#e4613e', Water: '#3a9de2', Electric: '#dfbc28', Grass: '#439837', Ice: '#47c8c8',
  Fighting: '#e49021', Poison: '#9354cb', Ground: '#a4733c', Flying: '#74aad0', Psychic: '#e96c8c', Bug: '#9f9f28',
  Rock: '#a9a481', Ghost: '#6f4570', Dragon: '#576fbc', Dark: '#4f4747', Steel: '#77b2cb', Fairy: '#e18ce1',
};

const CATEGORY_ICONS = {
  physical: '<svg viewBox="0 0 24 24"><path d="M12 1.5l2.4 6 6.1-2.4-2.6 5.9 5.6 1.8-5.6 2 2.6 5.8-6.1-2.4-2.4 6.3-2.4-6.3-6.1 2.4 2.6-5.8-5.6-2 5.6-1.8-2.6-5.9 6.1 2.4z" fill="#f2793f"/></svg>',
  special: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="none" stroke="#5f8fff" stroke-width="2.6"/><circle cx="12" cy="12" r="5" fill="none" stroke="#5f8fff" stroke-width="2.6"/><circle cx="12" cy="12" r="1.6" fill="#5f8fff"/></svg>',
  status: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="none" stroke="#b3b8c4" stroke-width="2.4"/><path d="M12 2.5a4.75 4.75 0 0 1 0 9.5a4.75 4.75 0 0 0 0 9.5a9.5 9.5 0 0 1 0-19z" fill="#b3b8c4"/></svg>',
};

const ITEMS = [
  'Focus Sash', 'Sitrus Berry', 'Lum Berry', 'Leftovers', 'Choice Scarf', 'Choice Specs', 'Choice Band', 'Life Orb',
  'Assault Vest', 'Safety Goggles', 'Covert Cloak', 'Clear Amulet', 'Mental Herb', 'White Herb', 'Throat Spray',
  'Rocky Helmet', 'Light Clay', 'Expert Belt', 'Weakness Policy', 'Eject Button', 'Eject Pack', 'Quick Claw',
  'King\'s Rock', 'Shuca Berry', 'Chople Berry', 'Occa Berry', 'Passho Berry', 'Wacan Berry', 'Yache Berry',
  'Coba Berry', 'Colbur Berry', 'Kasib Berry', 'Charcoal', 'Mystic Water', 'Miracle Seed', 'Black Glasses',
  'Fairy Feather', 'Dragon Fang', 'Soft Sand', 'Hard Stone', 'Metal Coat', 'Silk Scarf', 'Sharp Beak',
];

const STATUS_LABEL = { owned: 'Owned', home: 'From HOME', trial: 'Trial', candidate: 'Candidate' };

const MOVE_NAME_EXCEPTIONS = {
  'u-turn': 'U-turn', 'will-o-wisp': 'Will-O-Wisp', 'double-edge': 'Double-Edge', 'freeze-dry': 'Freeze-Dry',
  'x-scissor': 'X-Scissor', 'self-destruct': 'Self-Destruct', 'soft-boiled': 'Soft-Boiled', 'wake-up-slap': 'Wake-Up Slap',
  'baby-doll-eyes': 'Baby-Doll Eyes', 'power-up-punch': 'Power-Up Punch', 'v-create': 'V-create', 'trick-or-treat': 'Trick-or-Treat',
  'lock-on': 'Lock-On', 'mud-slap': 'Mud-Slap', 'topsy-turvy': 'Topsy-Turvy', 'multi-attack': 'Multi-Attack',
  'kings-shield': "King's Shield", 'forests-curse': "Forest's Curse", 'lands-wrath': "Land's Wrath", 'natures-madness': "Nature's Madness",
};

const state = {
  data: null,
  mtime: null,
  selectedId: null,
  page: 'pokemon',
  mode: 'current',
  showMega: false,
  scope: 'team',
  saving: false,
  editSeq: 0,
  savedSeq: 0,
  lastError: null,
  pointerDown: false,
  pendingRender: false,
  picker: null,
  pickerFilter: '',
  editPlans: false,
  matrixExtraCols: [], // typing columns added in edit mode before they have picks
  pickPop: null, // { pace, vs, i, x, y }: lineup+strat detail popover
  detailsOpen: {}, // data-details-key → open (survives poll re-renders)
  pickerSort: 'name',
  meta: null,
  metaFailed: false,
  oppQuery: '',
  oppIndex: 0,
  oppReplace: null, // index in opponent being swapped for the next one picked
  oppTypes: [],
  btMoveInfo: null, // { tag, move }: the move whose damage panel is open on the Battle page
  btAbility: null, // { tag, kind: ability | item, name }: the ability or item whose description is open on a field card
  movePop: null, // { name, x, y }: floating move description (Learn, team sheet, opp cards, …)
  typePop: null, // { type, x, y }: why that type sits where it does in the Learn → Types grid
  btReplay: null, // { from: index into battles, turn }: a saved battle shown on the Battle page as it was at that turn
  // unsaved: camera notes logged here since the last save (re-applied if the save is refused, since they're claimed).
  camera: { live: false, notes: [], ask: null, failed: [], busy: false, unsaved: [] },
  btHistory: [],
  btBase: null,
  weather: 'auto',
  // Speed ladder forecast (UI only): { tw, ttw, tr }. null = follow the battle's Tailwind / Trick Room.
  speFc: null,
  learnTab: 'meta', // meta | types | moves | speeds
  quiz: {
    pool: 60, mode: 'choice', current: null, options: [], answer: null, recent: [],
    right: 0, total: 0, streak: 0,
    moveChoices: null, movePicked: [], moveAnswer: null, top4: [],
    // After moves: usual ability, then Mega typing / Mega ability when it has a common Mega.
    abilityChoices: null, abilityGuess: null, abilityAnswer: null,
    mega: null, // primary mega being quizzed (or null)
    megaTypeChoices: null, megaTypeGuess: null, megaTypeAnswer: null,
    megaAbChoices: null, megaAbGuess: null, megaAbAnswer: null,
    finished: false,
  },
  typeLookup: ['Fire'], // types picked in Learn → Types → Look up (1–3)
  moveQuiz: {
    fields: { type: true, cat: true, power: true, accuracy: false, priority: false, effect: false },
    current: null, // { name, info, choices }
    guess: {},
    answer: null,
    recent: [],
    right: 0, total: 0, streak: 0,
  },
  // Match 6 Pokémon to 6 Speeds (meta slow / typical / fast).
  speedQuiz: {
    pool: 60,
    mode: 'typical', // typical = only the shown Spe; any = any of that mon's common Speeds on the board
    mons: null, // [{ name, types, sprite…, bands: {slow,typical,fast}, target }]
    speeds: [], // shuffled Spe numbers on the board
    guess: {}, // name → Spe
    answer: null,
    recent: [],
    right: 0, total: 0, streak: 0,
    sel: null, // the Pokémon picked up by tapping (placed on the next tapped slot)
    orderRight: 0, // rounds whose order came out fully right
    errSum: 0, best: null, // total absolute error across rounds (Speed points) and the lowest one this session
  },
};

const moveInfo = new Map();
const learnsets = new Map();

// ---------- utils ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slugify = (s) => String(s ?? '').toLowerCase().trim().replace(/[’'.:]/g, '').replace(/[\s_]+/g, '-');
const norm = (s) => slugify(s);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const titleFromSlug = (slug) => MOVE_NAME_EXCEPTIONS[slug] ?? slug.split('-').map(cap).join(' ');
const sprite = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${id}.png`;
const blankSP = () => Object.fromEntries(STATS.map((s) => [s, 0]));
const isDirty = () => state.editSeq !== state.savedSeq;

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((o, k) => o[k], obj);
  parent[last] = value;
}

function timeAgo(iso) {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4500);
}

// ---------- data access ----------

const allPokemon = () => state.data.pokemon;
const byId = (id) => allPokemon().find((p) => p.id === id);
const selected = () => byId(state.selectedId);
const teamIds = () => state.data.team.members.filter((id) => byId(id));
const inTeam = (p) => state.data.team.members.includes(p.id);
const displayName = (p) => (p.nickname ? `${p.nickname} (${p.species})` : p.species);

function normalizeBuild(b) {
  b.ability ??= '';
  b.item ??= '';
  b.nature ??= 'Hardy';
  b.moves = [0, 1, 2, 3].map((i) => b.moves?.[i] ?? '');
  b.statPoints = { ...blankSP(), ...(b.statPoints ?? {}) };
  return b;
}

function normalize() {
  const d = state.data;
  d.settings ??= {};
  d.settings.costs ??= { recruit: 2500, move: 250, nature: 500, ability: 500, statPoint: 5, megaStone: 2000 };
  d.team ??= { members: [], notes: '' };
  d.team.lineups ??= [];
  d.team.strats ??= [];
  d.team.matrix ??= [];
  // Strat pace can be tw/tr (how it plays); matrix columns are only neutral | anti-tw | anti-tr.
  const STRAT_PACE = new Set(['neutral', 'tw', 'tr', 'anti-tw', 'anti-tr']);
  const MATRIX_PACE = new Set(['neutral', 'anti-tw', 'anti-tr']);
  for (const lu of d.team.lineups) {
    lu.id ??= `lineup-${Math.random().toString(36).slice(2, 8)}`;
    lu.name ??= '';
    lu.about ??= '';
    lu.slots = [0, 1, 2, 3].map((i) => lu.slots?.[i] ?? '');
  }
  for (const st of d.team.strats) {
    st.id ??= `strat-${Math.random().toString(36).slice(2, 8)}`;
    st.name ??= '';
    st.about ??= '';
    st.turn1 ??= '';
    st.pace = STRAT_PACE.has(st.pace) ? st.pace : '';
    // Enemy-side chip badges (ours come from pace). Only known tags kept.
    const TAGS = new Set(['fo']);
    st.tags = (Array.isArray(st.tags) ? st.tags : []).map((t) => String(t).toLowerCase()).filter((t) => TAGS.has(t));
    // Once: strats that already say Fake Out in the open are FO-aware.
    if (!st.tags.includes('fo') && /\bfake out\b/i.test(`${st.about} ${st.turn1}`)) st.tags.push('fo');
  }
  // Migrate legacy team.plans → matrix once.
  if (Array.isArray(d.team.plans) && d.team.plans.length && !d.team.matrix.length) {
    const map = new Map();
    const add = (pace, vs, lineupId, stratId) => {
      const col = pace === 'tw' || pace === 'tr' ? 'neutral' : pace;
      if (!MATRIX_PACE.has(col) || !lineupId || !stratId) return;
      const k = `${col}|${vs}`;
      if (!map.has(k)) map.set(k, { pace: col, vs, picks: [] });
      const c = map.get(k);
      if (c.picks.length < MATRIX_MAX_PICKS && !c.picks.some((p) => p.lineupId === lineupId && p.stratId === stratId)) {
        c.picks.push({ lineupId, stratId });
      }
    };
    for (const p of d.team.plans) {
      const pace = STRAT_PACE.has(p.pace) ? p.pace : 'neutral';
      const types = Array.isArray(p.vs) && p.vs.length ? p.vs : ['general'];
      for (const vs of types) add(pace, String(vs).toLowerCase() || 'general', p.lineupId, p.stratId);
    }
    d.team.matrix = [...map.values()];
  }
  delete d.team.plans;
  // Fold Our TW / Our TR columns into Neutral, and legacy type rows into matchup tags.
  {
    const foldRank = { neutral: 0, tw: 1, tr: 2, 'anti-tw': 3, 'anti-tr': 4 };
    const vsRank = Object.fromEntries(MATRIX_VS_ORDER.map((v, i) => [v, i]));
    const fold = new Map();
    const sorted = [...d.team.matrix].sort((a, b) =>
      (foldRank[a.pace] ?? 9) - (foldRank[b.pace] ?? 9)
      || (vsRank[LEGACY_VS[a.vs] || a.vs] ?? 9) - (vsRank[LEGACY_VS[b.vs] || b.vs] ?? 9)
      || String(a.vs).localeCompare(String(b.vs)));
    for (const cell of sorted) {
      const pace = cell.pace === 'tw' || cell.pace === 'tr' ? 'neutral' : (MATRIX_PACE.has(cell.pace) ? cell.pace : 'neutral');
      const raw = cell.vs === 'general' || !cell.vs ? 'general' : String(cell.vs).toLowerCase();
      const vs = MATRIX_VS[raw] ? raw : (LEGACY_VS[raw] || 'general');
      const k = `${pace}|${vs}`;
      if (!fold.has(k)) fold.set(k, { pace, vs, picks: [] });
      const into = fold.get(k);
      for (const p of cell.picks || []) {
        if (!p?.lineupId || !p?.stratId) continue;
        if (into.picks.some((x) => x.lineupId === p.lineupId && x.stratId === p.stratId)) continue;
        if (into.picks.length < MATRIX_MAX_PICKS) into.picks.push({ lineupId: p.lineupId, stratId: p.stratId });
      }
    }
    d.team.matrix = [...fold.values()].filter((c) => c.picks.length);
  }
  // activePick: { pace, vs, i }. Accept legacy numeric activePlan by clearing it.
  if (d.team.activePick && typeof d.team.activePick === 'object') {
    if (d.team.activePick.pace === 'tw' || d.team.activePick.pace === 'tr') d.team.activePick.pace = 'neutral';
    const raw = String(d.team.activePick.vs || 'general').toLowerCase();
    d.team.activePick.vs = MATRIX_VS[raw] ? raw : (LEGACY_VS[raw] || 'general');
    const c = d.team.matrix.find((x) => x.pace === d.team.activePick.pace && x.vs === d.team.activePick.vs);
    if (!c || d.team.activePick.i < 0 || d.team.activePick.i >= c.picks.length) d.team.activePick = null;
  } else {
    d.team.activePick = null;
  }
  delete d.team.activePlan;
  d.opponent ??= [];
  d.battle = { ...newBattle(), ...(d.battle ?? {}) };
  d.battle.field = { you: [], them: [], ...(d.battle.field ?? {}) };
  for (const k of ['tailwind', 'theirTailwind', 'trickRoom']) if (typeof d.battle[k] !== 'number') d.battle[k] = d.battle[k] ? 4 : 0;
  d.battles ??= [];
  d.inventory ??= {};
  d.inventory.items ??= [];
  d.inventory.megaStones ??= [];
  d.inventory.trainingTickets ??= 0;
  d.inventory.teammateTickets ??= 0;
  d.pokemon ??= [];
  for (const p of d.pokemon) {
    p.types ??= ['Normal'];
    p.baseStats = { ...blankSP(), ...(p.baseStats ?? {}) };
    p.abilities ??= [];
    p.current = normalizeBuild(p.current ?? {});
    if (p.target) {
      normalizeBuild(p.target);
      p.target.buyMegaStone ??= false;
      p.target.useTrainingTicket ??= false;
    }
    p.confirmed ??= {};
    p.confirmed.moves = [0, 1, 2, 3].map((i) => !!p.confirmed.moves?.[i]);
    for (const k of ['ability', 'item', 'nature', 'statPoints']) p.confirmed[k] = !!p.confirmed[k];
    p.notes ??= '';
  }
  if (!byId(state.selectedId)) state.selectedId = teamIds()[0] ?? d.pokemon[0]?.id ?? null;
}

function trialDaysLeft(p) {
  const days = Math.floor((new Date(`${p.trialEndsOn}T23:59:59`) - Date.now()) / 86_400_000);
  return days > 0 ? `${days}d` : days === 0 ? 'today' : 'expired';
}

function guessCount(p) {
  const c = p.confirmed;
  return ['ability', 'item', 'nature', 'statPoints'].filter((k) => !c[k]).length + c.moves.filter((m) => !m).length;
}

function buildFor(p, mode = state.mode) {
  return mode === 'target' && p.target ? p.target : p.current;
}

// Our Mega form for the build's item: one of `megas` when it's that one's stone (Garchompite Z), else `mega`.
function megaOf(p, mode = state.mode) {
  const item = buildFor(p, mode).item;
  return (p.megas ?? []).find((m) => m.stone === item) ?? p.mega ?? null;
}

function formFor(p, mode = state.mode) {
  const mega = state.showMega && megaOf(p, mode);
  if (mega) return { types: mega.types, baseStats: mega.baseStats, abilityOverride: mega.ability, spriteId: mega.spriteId ?? p.dexId };
  return { types: p.types, baseStats: p.baseStats, abilityOverride: null, spriteId: p.dexId };
}


function statsFor(p, mode = state.mode) {
  const b = buildFor(p, mode);
  return calcStats(formFor(p, mode).baseStats, b.statPoints, b.nature);
}

function spTotal(sp) {
  return STATS.reduce((sum, s) => sum + (Number(sp[s]) || 0), 0);
}

function planCost(p) {
  const costs = state.data.settings.costs;
  const lines = [];
  if (p.status === 'candidate') lines.push({ label: 'Recruit', vp: costs.recruit });
  if (p.target) {
    const c = p.current;
    const t = p.target;
    const training = [];
    const newMoves = t.moves.filter((m) => m && !c.moves.some((x) => norm(x) === norm(m))).length;
    if (newMoves) training.push({ label: `${newMoves} new move${newMoves > 1 ? 's' : ''}`, vp: newMoves * costs.move });
    if (norm(t.nature) !== norm(c.nature)) training.push({ label: `Nature → ${t.nature}`, vp: costs.nature });
    if (norm(t.ability) !== norm(c.ability)) training.push({ label: `Ability → ${t.ability}`, vp: costs.ability });
    const added = STATS.reduce((sum, s) => sum + Math.max(0, (t.statPoints[s] || 0) - (c.statPoints[s] || 0)), 0);
    if (added) training.push({ label: `+${added} stat points`, vp: added * costs.statPoint });
    if (t.useTrainingTicket && training.length) {
      lines.push(...training.map((l) => ({ ...l, label: `${l.label} (Training Ticket)`, vp: 0 })));
    } else {
      lines.push(...training);
    }
    if (t.buyMegaStone) lines.push({ label: 'Mega Stone', vp: costs.megaStone });
  }
  return { lines, total: lines.reduce((s, l) => s + l.vp, 0) };
}


function activeAbility(p) {
  return formFor(p).abilityOverride ?? buildFor(p).ability;
}

// ---------- PokéAPI lookups (cached in localStorage) ----------

function cacheGet(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function cacheSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

const FETCH_LIMIT = 8;
let inFlight = 0;
const fetchQueue = [];

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const run = () => {
      inFlight++;
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${url}`);
          return r.json();
        })
        .then(resolve, reject)
        .finally(() => {
          inFlight--;
          fetchQueue.shift()?.();
        });
    };
    if (inFlight < FETCH_LIMIT) run();
    else fetchQueue.push(run);
  });
}

function englishEffect(d) {
  const entry = d.effect_entries?.find((e) => e.language.name === 'en');
  const flavor = d.flavor_text_entries?.filter((e) => e.language.name === 'en').at(-1);
  const text = entry?.short_effect ?? flavor?.flavor_text ?? flavor?.text ?? '';
  return text.replace(/\$effect_chance/g, d.effect_chance ?? '').replace(/\s+/g, ' ').trim();
}

const LOOKUP_MAPPERS = {
  move: (d) => ({
    type: cap(d.type.name),
    cls: d.damage_class.name,
    power: d.power,
    accuracy: d.accuracy,
    pp: d.pp,
    priority: d.priority,
    target: d.target.name,
    effect: englishEffect(d),
  }),
  ability: (d) => ({ effect: englishEffect(d) }),
  item: (d) => ({ effect: englishEffect(d), sprite: d.sprites?.default ?? null }),
};

function lookup(kind, name) {
  const slug = slugify(name);
  if (!slug) return null;
  const key = `v2:${kind}:${slug}`;
  if (moveInfo.has(key)) return moveInfo.get(key);
  const cached = cacheGet(key);
  if (cached) {
    moveInfo.set(key, cached);
    return cached;
  }
  moveInfo.set(key, 'pending');
  fetchJson(`https://pokeapi.co/api/v2/${kind}/${slug}`)
    .then((d) => {
      const info = LOOKUP_MAPPERS[kind](d);
      moveInfo.set(key, info);
      cacheSet(key, info);
    })
    .catch(() => moveInfo.set(key, null))
    .finally(requestRender);
  return 'pending';
}

const ready = (info) => (info && info !== 'pending' ? info : null);

function monSlug(name) {
  const s = slugify(name);
  const mega = s.match(/^mega-(.+?)(?:-([xy]))?$/);
  return mega ? `${mega[1]}-mega${mega[2] ? `-${mega[2]}` : ''}` : s;
}

function lookupMon(name) {
  const slug = monSlug(name);
  if (!slug) return null;
  const key = `v2:mon:${slug}`;
  if (moveInfo.has(key)) return moveInfo.get(key);
  const cached = cacheGet(key);
  if (cached) {
    moveInfo.set(key, cached);
    return cached;
  }
  moveInfo.set(key, 'pending');
  fetchJson(`https://pokeapi.co/api/v2/pokemon/${slug}`)
    .catch(() => fetchJson(`https://pokeapi.co/api/v2/pokemon-species/${slug}`)
      .then((s) => fetchJson(s.varieties.find((v) => v.is_default).pokemon.url)))
    .then((d) => {
      const info = { id: d.id, types: d.types.map((t) => cap(t.type.name)) };
      moveInfo.set(key, info);
      cacheSet(key, info);
    })
    .catch(() => moveInfo.set(key, null))
    .finally(requestRender);
  return 'pending';
}

const toId = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
let metaById = new Map();
let localMoves = new Map();

function loadMeta() {
  fetch('/meta.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => {
      if (!m) throw new Error('Missing matchup data');
      state.meta = m;
      localMoves = moveFacts(m.species);
      metaById = new Map(m.species.map((s) => [toId(s.name), s]));
      requestRender();
      // After tones can be scored: put greener picks above amber/red in each cell.
      queueMicrotask(() => {
        if (state.data && reorderMatrixByTone()) markEdited();
      });
    })
    .catch(() => {
      state.metaFailed = true;
      requestRender();
    });
}

const metaFor = (name) => metaById.get(toId(name)) ?? metaById.get(toId(name.replace(/^mega\s+/i, ''))) ?? null;
const sdSprite = (id) => `https://play.pokemonshowdown.com/sprites/home-centered/${id}.png`;

function lev(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// all: include the ones already on their team (naming a nickname, not adding one).
function speciesMatches(query, limit = 6, all = false) {
  const q = toId(query);
  if (!q || !state.meta) return [];
  const taken = new Set(all ? [] : state.data.opponent.map((n) => toId(metaFor(n)?.name ?? n)));
  const tol = q.length < 4 ? 0 : q.length < 7 ? 1 : 2;
  return state.meta.species
    .map((s, rank) => {
      const id = toId(s.name);
      if (taken.has(id)) return null;
      let score = id === q ? 0 : id.startsWith(q) ? 1 : id.includes(q) ? 2 : null;
      if (score === null) {
        const d = Math.min(lev(q, id), lev(q, id.slice(0, q.length)));
        if (d <= tol) score = 3 + d;
      }
      return score === null ? null : { s, score, rank };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || a.rank - b.rank)
    .slice(0, limit)
    .map((x) => x.s);
}

function addOpponent(name) {
  const list = state.data.opponent;
  const at = state.oppReplace;
  state.oppReplace = null;
  if (at != null && list[at]) {
    // In place, so their six stay in team-preview order; a camera slot keeps the fix and learns the sprite.
    const slot = cameraSlot(list[at]);
    list[at] = name;
    if (slot != null) settleSlot(slot, name);
    state.oppQuery = '';
    state.oppIndex = 0;
    return markEdited();
  }
  if (list.length >= 6) return toast('They only bring six. Remove one first.');
  list.push(name);
  const b = state.data.battle;
  if (b.fixSlot != null && b.cameraTeam) settleSlot(b.fixSlot, name);
  delete b.fixSlot;
  state.oppQuery = '';
  state.oppIndex = 0;
  markEdited();
}

// form: 'mega' (it Mega Evolved), 'base' (it didn't), or null to guess from usage (Mega if most players use it).
function oppInfo(name, form = null) {
  const m = metaFor(name);
  if (m) {
    const top = [...m.megas].sort((a, c) => c.pct - a.pct)[0] ?? null;
    const mega = form === 'base' ? null : form === 'mega' ? top : top?.pct >= 50 ? top : null;
    const ability = m.abilities[0]?.pct >= 50 ? m.abilities[0].name : null;
    const user = { ability: mega?.ability ?? ability };
    const stab = new Set([...m.types, ...(mega?.types ?? [])]);
    const attacks = m.moves
      .filter((mv, i) => mv.cat !== 'Status' && (i < 4 || mv.pct >= (stab.has(mv.type) ? 10 : 20)))
      .map((mv) => ({ name: mv.name, pct: mv.pct, cls: mv.cat.toLowerCase(), type: attackType(user, { name: mv.name, cls: mv.cat.toLowerCase(), type: mv.type }) }))
      .filter((a, i, all) => all.findIndex((b) => moveKey(b) === moveKey(a)) === i);
    const megaSetter = form ? (WEATHER_ABILITIES[mega?.ability] ? mega : null) : m.megas.find((x) => x.pct >= 30 && WEATHER_ABILITIES[x.ability]);
    const moveSetter = m.moves.find((mv) => WEATHER_MOVES[mv.name] && mv.pct >= 20);
    const setter = megaSetter ? { kind: WEATHER_ABILITIES[megaSetter.ability], by: `Mega's ${megaSetter.ability}`, pct: megaSetter.pct, sure: true }
      : WEATHER_ABILITIES[ability] ? { kind: WEATHER_ABILITIES[ability], by: ability, pct: m.abilities[0].pct, sure: true }
      : moveSetter ? { kind: WEATHER_MOVES[moveSetter.name], by: moveSetter.name, pct: moveSetter.pct, sure: false }
      : null;
    const support = SPEED_MOVES.map((name) => m.moves.find((mv) => mv.name === name && mv.pct >= 20)).filter(Boolean);
    return {
      name: m.name, meta: m, types: m.types, sprite: sdSprite(m.sprite), mega, ability, setter, guessed: !form,
      defTypes: mega?.types ?? m.types, defAbility: mega?.ability ?? ability, attacks,
      lead: m.lead ?? null, speed: mega?.speed ?? m.speed ?? null, support,
    };
  }
  const raw = lookupMon(name);
  const info = ready(raw);
  if (!info) return { name, pending: raw === 'pending' };
  return {
    name, types: info.types, sprite: sprite(info.id), defTypes: info.types, defAbility: null, setter: null,
    attacks: info.types.map((t) => ({ name: `${t} attacks`, type: t, cls: null })),
  };
}

const opponents = () => state.data.opponent.map(oppInfo);

const SPEED_MOVES = ['Fake Out', 'Tailwind', 'Trick Room', 'Icy Wind', 'Electroweb'];

// Abilities that change the Pokémon mid-battle (the math follows them).
const FORM_NOTES = {
  'Zero to Hero': 'Weak (Zero form) until it switches out once, usually with Flip Turn on turn 1. It comes back as Hero for the rest of the battle, with Attack about 90 higher. Hit it hard on turn 1, before it pivots: a Hero Palafin takes far more to bring down.',
  'Stance Change': 'Attacks in Blade Forme (Attack and Sp. Atk up 90, defenses down 90) and only gets bulky again with King\'s Shield. Hit it after it has attacked, and don\'t make contact into King\'s Shield.',
  Disguise: 'The first hit only breaks its disguise (it loses 1/8 of its HP). Break it with a weak or spread hit first, and save the big one.',
};

const moveKey = (a) => (a.name === 'Weather Ball' ? a.name : a.type);

// Their weather comes from abilities first (always on), then weather moves; ours from lineup abilities.
function autoWeather(lineup, opps) {
  const best = opps.filter((o) => o.setter?.sure).sort((a, b) => b.setter.pct - a.setter.pct)[0];
  const maybe = opps.filter((o) => o.setter && !o.setter.sure).sort((a, b) => b.setter.pct - a.setter.pct)[0] ?? null;
  const theirs = best?.setter.kind;
  const ourMon = lineup.find((p) => WEATHER_ABILITIES[activeAbility(p)]);
  const ours = ourMon ? WEATHER_ABILITIES[activeAbility(ourMon)] : undefined;
  const source = best ? `${best.name}'s ${best.setter.by}` : ourMon ? `your ${ourMon.species}'s ${activeAbility(ourMon)}` : '';
  return { theirs, ours, maybe, kind: theirs ?? ours ?? null, source };
}

function weatherFor(lineup, opps) {
  return state.weather === 'auto' ? autoWeather(lineup, opps).kind : state.weather === 'none' ? null : state.weather;
}


function bestThreat(o, p, kind) {
  let best = null;
  for (const a of o.attacks) {
    const m = hitMult(a, defTypesOf(p), activeAbility(p), kind);
    if (!best || m > best.m) best = { m, a };
  }
  return best;
}

function attackMoves(p) {
  return buildFor(p).moves
    .map((name) => {
      const i = name ? localMoves.get(name) ?? ready(lookup('move', name)) : null;
      return i && i.cls !== 'status' ? { name, cls: i.cls, type: effectiveMoveType(p, i, name) } : null;
    })
    .filter(Boolean);
}

function bestHitOn(p, o, kind) {
  const moves = attackMoves(p);
  if (!moves.length) return null;
  return moves.reduce((best, mv) => {
    const m = hitMult(mv, o.defTypes, o.defAbility, kind);
    return !best || m > best.m ? { m, mv } : best;
  }, null);
}

const defTypesOf = (p) => formFor(p).types.filter(Boolean);

const SPREAD_TARGETS = ['all-opponents', 'all-other-pokemon'];

// Our Mega form: counted when it holds a Mega Stone, unless form says otherwise ('mega' / 'base', see megaForm).
const isMegaStone = (item) => !!item && item !== 'Eviolite' && MEGA_STONE.test(item);
function ourMega(p, form = null) {
  const mega = megaOf(p);
  if (!mega || form === 'base') return null;
  return form === 'mega' || isMegaStone(buildFor(p).item) ? mega : null;
}

let habitsCache = { key: null, by: new Map() };
function habitsOf(id) {
  if (habitsCache.key !== state.data.updatedAt) habitsCache = { key: state.data.updatedAt, by: new Map() };
  if (!habitsCache.by.has(id)) habitsCache.by.set(id, moveHabits(state.data.battles, id));
  return habitsCache.by.get(id);
}

function ourFighter(p, form = null) {
  const b = buildFor(p);
  const mega = ourMega(p, form);
  const ability = mega?.ability ?? activeAbility(p);
  const moves = b.moves.filter(Boolean).map((name) => localMoves.get(name) ?? apiMove(name)).filter(Boolean);
  return {
    id: p.id, name: p.nickname || p.species, types: mega ? mega.types.filter(Boolean) : defTypesOf(p), ability, item: b.item, habits: habitsOf(p.id),
    stats: mega ? calcStats(mega.baseStats, b.statPoints, b.nature) : statsFor(p), moves,
    endure: b.item === 'Focus Sash' || ability === 'Sturdy', weather: WEATHER_ABILITIES[ability] ?? null, terrain: TERRAIN_ABILITIES[ability] ?? null,
  };
}

// Their likely set: Mega if most players use it, top-4 moves plus anything 20%+ run, the usual item if 50%+ hold it.
const MEGA_STONE = /ite( [XYZ])?$/;
const metaMove = (mv) => ({ name: mv.name, type: mv.type, cls: mv.cat.toLowerCase(), power: mv.power, priority: mv.priority ?? 0, spread: !!mv.spread, ally: !!mv.ally, hits: mv.hits, pct: mv.pct });

// A guessed Mega that 20-80% of players use could go either way: f.alt is its other form, and plans are judged on both.
// Palafin counts as Hero (what it spends most battles as) unless o.zero (it hasn't switched out yet).
const UNSURE_MEGA = [20, 80];
function theirFighter(o) {
  const m = o.meta;
  const stats = o.mega?.stats ?? m?.stats;
  if (!stats) return null;
  const held = m.items.find((i) => !(m.megas.length && MEGA_STONE.test(i.name)));
  const item = o.mega ? null : held?.pct >= 50 ? held.name : null;
  const f = {
    name: o.name, sprite: o.sprite, types: o.defTypes, ability: o.defAbility, item, stats, lead: o.lead,
    endure: item === 'Focus Sash' || o.defAbility === 'Sturdy', weather: o.setter?.sure ? o.setter.kind : null, terrain: TERRAIN_ABILITIES[o.defAbility] ?? null,
    moves: m.moves.filter((mv, i) => i < 4 || mv.pct >= 20).map(metaMove),
  };
  const top = Math.max(0, ...m.megas.map((x) => x.pct));
  if (o.guessed && top >= UNSURE_MEGA[0] && top <= UNSURE_MEGA[1]) f.alt = theirFighter(oppInfo(o.name, o.mega ? 'base' : 'mega'));
  return o.zero ? f : heroForm(f);
}

// It left the field at some point without fainting: a switching move it used, or a turn it started off the field after being on it.
function hasSwitched(b, tag) {
  if (b.log.some((e) => !e.planned && ((e.by === tag && PIVOTS.has(e.move)) || (e.target === tag && PHAZES.has(e.move))))) return true;
  const side = tag.startsWith('you:') ? 'you' : 'them';
  const key = tag.slice(tag.indexOf(':') + 1);
  const fields = [...[...(b.snapshots ?? [])].sort((x, y) => x.turn - y.turn).map((s) => s.field), b.field];
  const first = fields.findIndex((f) => f?.[side]?.includes(key));
  return first >= 0 && fields.slice(first + 1).some((f) => !f?.[side]?.includes(key));
}

// Our four for evaluateLineup: each in base form, and as its Mega when it holds the stone (one Mega per battle).
const lineupForms = (lineup) => lineup.map((p) => ({ base: ourFighter(p, 'base'), mega: ourMega(p) ? ourFighter(p, 'mega') : null }));

// The moves they showed in a battle replace the guessed ones (the rest of the guess fills up to four).
function withRevealed(f, info, revealed = []) {
  if (!f || !revealed.length) return f;
  const known = revealed.map((n) => {
    const mv = info.meta.moves.find((x) => x.name === n);
    return mv ? metaMove(mv) : apiMove(n);
  }).filter(Boolean);
  return { ...f, moves: known.length >= 4 ? known : [...known, ...f.moves.filter((mv) => !revealed.includes(mv.name))] };
}

// revealed: { species: [moves they showed] } (a logged battle). auto: ignore the weather picked on the page.
function planFit(plan, opps, { revealed = null, auto = false } = {}) {
  const slots = plan.slots ?? [];
  const lineup = slots.map(byId).filter(Boolean);
  let theirs = opps.map((o) => withRevealed(theirFighter(o), o, revealed?.[o.name])).filter(Boolean);
  if (lineup.length < 2 || !theirs.length) return null;
  // With their own terrain setter, an Unburden Pokémon's seed goes on turn 1: it plays at double Speed.
  if (theirs.some((o) => o.terrain)) theirs = theirs.map((o) => (o.ability === 'Unburden' ? { ...o, item: null, stats: { ...o.stats, spe: o.stats.spe * 2 } } : o));
  const fixed = !auto && state.weather !== 'auto';
  const fit = evaluateLineup(lineupForms(lineup), theirs, { fixed, weather: fixed ? weatherFor(lineup, opps) : autoWeather(lineup, opps).theirs ?? null });
  return { ...fit, megaId: fit.mega != null ? lineup[fit.mega].id : null };
}

// ---------- backtest: the plans replayed against the logged battles ----------

// Each logged battle with a result: their six as logged, with the Megas and moves they showed.
function backtestBattles() {
  return state.data.battles.filter((x) => x.result && x.opponent?.length >= 4).map((x) => {
    const b = { mega: x.mega ?? [], log: x.turns ?? [] };
    const infos = x.opponent.map((name) => oppInfo(name, megaForm(b, `them:${name}`))).filter((o) => o.meta);
    const revealed = Object.fromEntries(x.opponent.map((n) => [n, [...new Set(b.log.filter((e) => e.by === `them:${n}`).map((e) => e.move))]]));
    return { x, infos, revealed };
  }).filter((r) => r.infos.length >= 4);
}

function withMode(mode, fn) {
  const was = state.mode;
  state.mode = mode;
  try {
    return fn();
  } finally {
    state.mode = was;
  }
}

const lineupKey = (ids) => [...ids].filter(Boolean).sort().join();
const sameLineup = (a, b) => a?.length >= 4 && b?.length >= 4 && lineupKey(a) === lineupKey(b);

// Wins expected over the logged battles: in each, the plan the pick step would have chosen, its score as a win chance.
// swap: { out, in } puts one Pokémon in for a member in every plan.
function expectedWins(rows, fit, mode, swap = null) {
  const plans = allPlans().map((p) => ({
    ...p,
    slots: swap ? p.slots.map((id) => (id === swap.out ? swap.in : id)) : p.slots,
  }));
  return withMode(mode, () => rows.reduce((sum, r) => {
    const fits = plans.map((p) => planFit(p, r.infos, { revealed: r.revealed, auto: true }));
    const i = rankPlans(fits)[0];
    return sum + (i == null ? 0 : fit.chance(fits[i].score));
  }, 0));
}

// Today's matrix pick vs the four you actually brought in each logged battle.
function matrixPickReview(rows, chanceFit) {
  const plans = allPlans();
  if (!plans.length) return null;
  return withMode('current', () => {
    const cases = [];
    for (const r of rows) {
      const brought = (r.x.lineup ?? []).filter((id) => byId(id));
      if (brought.length < 4) continue;
      const fits = plans.map((p) => planFit(p, r.infos, { revealed: r.revealed, auto: true }));
      const bestI = rankPlans(fits)[0];
      if (bestI == null) continue;
      const pick = plans[bestI];
      const pickFit = fits[bestI];
      const broughtFit = planFit({ slots: brought }, r.infos, { revealed: r.revealed, auto: true });
      if (!broughtFit || !pickFit) continue;
      const match = sameLineup(brought, pick.slots);
      const overlap = brought.filter((id) => pick.slots.includes(id)).length;
      cases.push({
        date: r.x.date,
        result: r.x.result,
        win: r.x.result === 'win',
        planNote: r.x.plan || '',
        brought,
        broughtTitle: r.x.plan || brought.map((id) => byId(id)?.species || id).join('+'),
        broughtScore: broughtFit.score,
        pick,
        pickScore: pickFit.score,
        match,
        overlap,
        // Matrix preferred a different four and scores it higher than what you brought.
        matrixBetter: !match && pickFit.score > broughtFit.score + 0.5,
        youBetter: !match && broughtFit.score > pickFit.score + 0.5,
      });
    }
    if (!cases.length) return null;
    const matched = cases.filter((c) => c.match);
    const miss = cases.filter((c) => !c.match);
    const wl = (xs) => ({
      n: xs.length,
      wins: xs.filter((c) => c.win).length,
      losses: xs.filter((c) => !c.win).length,
    });
    const avgChance = (xs, scoreOf) => xs.length
      ? xs.reduce((s, c) => s + chanceFit.chance(scoreOf(c)), 0) / xs.length
      : null;
    return {
      n: cases.length,
      matched: wl(matched),
      missed: wl(miss),
      matchRate: matched.length / cases.length,
      // Among mismatches: how often today's matrix four outscores what you brought.
      matrixBetter: miss.filter((c) => c.matrixBetter).length,
      youBetter: miss.filter((c) => c.youBetter).length,
      broughtChance: avgChance(cases, (c) => c.broughtScore),
      pickChance: avgChance(cases, (c) => c.pickScore),
      // Worst disagreements to skim: matrix wanted something else and you lost, or matrix scored much higher.
      samples: miss
        .map((c) => ({
          ...c,
          delta: c.pickScore - c.broughtScore,
        }))
        .sort((a, b) => {
          const aw = a.win ? 0 : 1;
          const bw = b.win ? 0 : 1;
          return bw - aw || Math.abs(b.delta) - Math.abs(a.delta);
        })
        .slice(0, 12),
    };
  });
}

// Moves not loaded from PokéAPI yet would score low, so the backtest waits for them.
const movesLoaded = (ps) => ps.every((p) => ['current', 'target'].every((m) => buildFor(p, m).moves.filter(Boolean).every((n) => lookup('move', n) !== 'pending')));

let backtestCache = { key: null };
function backtest() {
  const key = `${state.data.updatedAt}|${state.meta?.month}|matrix:${state.data.team.matrix?.length}|plans:${allPlans().length}`;
  if (backtestCache.key === key) return backtestCache.value;
  if (!state.meta || !movesLoaded(allPokemon())) return null;
  const rows = backtestBattles();
  // The score of the four actually brought (in-game builds) against the result, to turn scores into win chances.
  const points = withMode('current', () => rows.flatMap((r) => {
    const ids = (r.x.lineup ?? []).filter((id) => byId(id));
    const f = ids.length >= 4 ? planFit({ slots: ids }, r.infos, { revealed: r.revealed, auto: true }) : null;
    return f ? [{ score: f.score, win: r.x.result === 'win' }] : [];
  }));
  const fit = fitWinChance(points);
  const review = fit ? matrixPickReview(rows, fit) : null;
  const value = fit && {
    rows, fit, points, review,
    agreement: rankAgreement(points),
    wins: rows.filter((r) => r.x.result === 'win').length,
    current: expectedWins(rows, fit, 'current'),
    target: expectedWins(rows, fit, 'target'),
  };
  backtestCache = { key, value };
  return value;
}

// Every Pokémon off the team tried in for every member (in the builds the page shows); runs in steps so the page stays usable.
async function runSwaps() {
  const bt = backtest();
  if (!bt || state.swaps?.running) return;
  const mode = state.mode;
  const members = state.data.team.members.map(byId).filter(Boolean);
  const bench = allPokemon().filter((p) => !state.data.team.members.includes(p.id) && buildFor(p, mode).moves.some(Boolean));
  const jobs = bench.flatMap((p) => members.map((m) => ({ in: p.id, out: m.id })));
  const base = mode === 'target' ? bt.target : bt.current;
  state.swaps = { running: true, key: backtestCache.key, mode, done: 0, total: jobs.length, results: [] };
  requestRender();
  for (const job of jobs) {
    await new Promise((r) => setTimeout(r));
    if (state.swaps.key !== backtestCache.key) break;
    state.swaps.results.push({ ...job, delta: expectedWins(bt.rows, bt.fit, mode, job) - base });
    state.swaps.done++;
    if (state.swaps.done % 4 === 0) requestRender();
  }
  state.swaps.running = false;
  requestRender();
}

function backtestCard() {
  if (!state.data.battles.length) return '';
  const bt = backtest();
  if (!bt) return `<section class="card backtest"><h3>Backtest</h3><p class="muted">${state.meta ? 'Loading move data…' : 'Loading usage stats…'}</p></section>`;
  const n = bt.rows.length;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const w = (x) => x.toFixed(1);
  const diff = bt.target - bt.current;
  const swaps = state.swaps?.key === backtestCache.key && state.swaps.mode === state.mode ? state.swaps : null;
  const name = (id) => esc(byId(id)?.nickname || byId(id)?.species || id);
  const best = swaps ? Object.values(Object.groupBy(swaps.results, (r) => r.in)).map((rs) => rs.sort((a, b) => b.delta - a.delta)) : [];
  best.sort((a, b) => b[0].delta - a[0].delta);
  const sign = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;
  const rv = bt.review;
  const four = (ids) => ids.map((id) => byId(id)?.species || id).join(', ');
  const reviewBlock = rv ? `
    <div class="bt-review">
      <h4>Matrix vs what you brought</h4>
      <div class="bt-wins">
        <div><b>${pct(rv.matchRate)}</b><small>same four as today’s matrix pick (${rv.matched.n}/${rv.n})</small></div>
        <div><b>${rv.matched.wins}–${rv.matched.losses}</b><small>when you matched the matrix</small></div>
        <div><b>${rv.missed.wins}–${rv.missed.losses}</b><small>when you brought something else</small></div>
      </div>
      <p class="hint">
        For each logged battle, the pick step’s best matrix chip (today’s lineups + builds) is compared to the four you locked in.
        ${rv.missed.n ? `Of ${rv.missed.n} mismatches, the matrix four scores higher in ${rv.matrixBetter} and yours scores higher in ${rv.youBetter} (ties ignored).` : 'No mismatches.'}
        ${rv.broughtChance != null && rv.pickChance != null
          ? ` Average fitted win chance: you brought ${pct(rv.broughtChance)} · matrix pick ${pct(rv.pickChance)}.`
          : ''}
        Old plan titles (“Default”, “Fighting heavy”) are labels only — the comparison uses the four Pokémon that actually came out.
      </p>
      ${rv.samples.length ? `
        <details class="bt-miss">
          <summary>Mismatches to skim (${rv.samples.length} shown)</summary>
          <table class="bt-miss-table">
            <thead><tr><th>Date</th><th>Result</th><th>You brought</th><th>Matrix wanted</th><th>Score</th></tr></thead>
            <tbody>
              ${rv.samples.map((c) => `
                <tr class="${c.win ? '' : 'miss-loss'}">
                  <td>${esc(c.date)}</td>
                  <td class="${c.win ? 'pos' : 'neg'}">${c.win ? 'Win' : 'Loss'}</td>
                  <td title="${esc(c.broughtTitle)}">${esc(four(c.brought))} <span class="muted">(${c.overlap}/4 overlap)</span></td>
                  <td>${esc(c.pick.title)} <span class="muted">${esc(c.pick.pace)}/${esc(c.pick.vs)}</span></td>
                  <td class="${c.delta > 0.5 ? 'pos' : c.delta < -0.5 ? 'neg' : 'muted'}">${c.broughtScore.toFixed(1)} → ${c.pickScore.toFixed(1)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </details>` : ''}
    </div>` : '';
  return `
    <section class="card backtest">
      <h3>Backtest <span class="muted">matrix picks vs ${n} logged battles</span></h3>
      <div class="bt-wins">
        <div><b>${w(bt.current)}</b><small>expected wins if always taking today’s best matrix chip</small></div>
        <div><b>${w(bt.target)}</b><small>same with planned builds <span class="${diff > 0.05 ? 'pos' : diff < -0.05 ? 'neg' : 'muted'}">${sign(diff)}</span></small></div>
        <div><b>${bt.wins}</b><small>actual wins of ${n}</small></div>
      </div>
      ${reviewBlock}
      <p class="hint">Score→win chance is fitted to the fours you actually brought (a win outscored a loss in ${pct(bt.agreement)} of pairs). Duels + one turn of every pair vs every pair + a few doubles synergies. Differences under about one expected win are noise.</p>
      <div class="bt-swaps">
        <button class="small" data-action="backtest-swaps" ${swaps?.running ? 'disabled' : ''}>${swaps?.running ? `Trying swaps… ${swaps.done}/${swaps.total}` : 'Try each benched Pokémon in for each member'}</button>
        <span class="muted">${state.mode === 'target' ? 'planned builds' : 'in-game builds'}</span>
        ${best.length ? `<table class="swap-table"><tbody>${best.map((rs) => `<tr><th>${name(rs[0].in)}</th><td>${rs.slice(0, 3).map((r) => `<span class="${r.delta > 0.05 ? 'pos' : r.delta < -0.05 ? 'neg' : 'muted'}">for ${name(r.out)} ${sign(r.delta)}</span>`).join(' · ')}</td></tr>`).join('')}</tbody></table>` : ''}
      </div>
    </section>`;
}

// Meta pool for a matrix matchup tag: General = top usage; else top species matching that tag's types.
const META_THREATS = 30;
function matrixThreats(vs, pace = 'neutral') {
  if (!state.meta?.species?.length) return [];
  return metaThreatNames(state.meta.species, vs || 'general', { pace })
    .map((name) => theirFighter(oppInfo(name)))
    .filter(Boolean);
}

// Favored / even / losing for a matrix chip vs that cell's typing (cached with planHoles).
let cellToneCache = { key: null, tones: new Map() };
function cellFitTone(plan, vs) {
  const slots = plan?.slots ?? [];
  const lineup = slots.map(byId).filter(Boolean);
  if (!state.meta || lineup.length < 2) return null;
  const forms = lineupForms(lineup);
  if (forms.some((f, i) => f.base.moves.length < buildFor(lineup[i]).moves.filter(Boolean).length)) return null;
  const key = `${state.data.updatedAt}|${state.meta.month}|${state.mode}`;
  if (cellToneCache.key !== key) cellToneCache = { key, tones: new Map() };
  const k = `${slots.join()}|${vs || 'general'}`;
  if (!cellToneCache.tones.has(k)) {
    const opps = matrixThreats(vs || 'general');
    if (opps.length < 2) {
      cellToneCache.tones.set(k, null);
    } else {
      const fit = evaluateLineup(forms, opps, { doubles: false });
      const toneInfo = fitTone(fit);
      const label = vsLabel(vs);
      const tip = toneInfo
        ? `${toneInfo.tone === 'win' ? 'Favored' : toneInfo.tone === 'loss' ? 'Losing' : 'Even'} vs ${label}: beats ${toneInfo.answered}/${toneInfo.n}, open ${toneInfo.open}${toneInfo.open ? ` (${fit.rows.filter((r) => r.status === 'open').map((r) => r.o.name).slice(0, 4).join(', ')})` : ''}`
        : '';
      cellToneCache.tones.set(k, toneInfo ? { ...toneInfo, tip } : null);
    }
  }
  return cellToneCache.tones.get(k);
}

// Tone from a live opponent planFit (Battle pick step).
function oppFitTone(fit) {
  if (!fit?.rows?.length) return null;
  const n = fit.rows.length;
  let tone = 'even';
  if (fit.open === 0 && fit.answered >= Math.ceil(n * 0.7)) tone = 'win';
  else if (fit.open >= Math.ceil(n * 0.4) || fit.answered < n * 0.5) tone = 'loss';
  return { tone, tip: `${tone === 'win' ? 'Favored' : tone === 'loss' ? 'Losing' : 'Even'} vs their six: beats ${fit.answered}/${n}, open ${fit.open}` };
}

let holesCache = { key: null, plans: new Map() };
function planHoles(plan) {
  const slots = plan?.slots ?? [];
  const lineup = slots.map(byId).filter(Boolean);
  if (!state.meta || lineup.length < 2) return null;
  const forms = lineupForms(lineup);
  if (forms.some((f, i) => f.base.moves.length < buildFor(lineup[i]).moves.filter(Boolean).length)) return null;
  const key = `${state.data.updatedAt}|${state.meta.month}`;
  if (holesCache.key !== key) holesCache = { key, plans: new Map() };
  const k = slots.join();
  if (!holesCache.plans.has(k)) {
    const top = state.meta.species.slice(0, META_THREATS).map((s) => theirFighter(oppInfo(s.name))).filter(Boolean);
    const fit = evaluateLineup(forms, top, { doubles: false });
    const rows = fit.rows;
    const chosen = forms.map((f, i) => (i === fit.mega ? f.mega : f.base));
    holesCache.plans.set(k, {
      types: typeHoles(chosen),
      synergy: synergies(chosen),
      open: rows.filter((r) => r.status === 'open'),
      tailwind: rows.filter((r) => r.status === 'tailwind'),
      n: slots.filter(Boolean).length,
    });
  }
  return holesCache.plans.get(k);
}

// What the four do for (+) or to (−) each other: team weather, partner-hitting spread moves, Fake Out support…
const signed = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2).replace(/\.?0+$/, '')}`;
function synergyLine(items) {
  const shown = (items ?? []).filter((x) => x.points);
  if (!shown.length) return '';
  const chip = (x) => `<span class="syn ${x.points > 0 ? 'pos' : 'neg'}">${esc(x.text)} <b>${signed(x.points)}</b></span>`;
  return `<p><b>Together</b>${shown.map(chip).join('')}</p>`;
}

function holesBlock(plan) {
  const h = planHoles(plan);
  if (!h) return '';
  const names = (xs) => xs.map((f) => esc(f.name)).join(', ');
  const types = h.types.slice(0, 4).map((t) => `<span class="hole" title="${t.type}: ${names(t.weak)} ${t.weak.length === 1 ? 'is' : 'are'} weak${t.x4.length ? ` (${names(t.x4)} 4×)` : ''}; ${t.resist.length ? `${names(t.resist)} resist${t.resist.length === 1 ? 's' : ''}` : 'nothing resists'}">${typeIcon(t.type)}${t.type} <span class="muted">${t.weak.length}/${h.n}</span>${t.x4.length ? ' <b>4×</b>' : ''}</span>`).join('');
  const threat = (r) => `<span class="threat" title="${esc(r.o.name)} beats ${r.beats.length ? names(r.beats) : 'none of them'} one-on-one, and nothing in this four beats it${r.status === 'tailwind' ? ' without Tailwind' : ''}">${esc(r.o.name)}</span>`;
  const more = (xs, n) => (xs.length > n ? ` <span class="muted">+${xs.length - n}</span>` : '');
  const lines = [
    synergyLine(h.synergy),
    types && `<p><b>Weak to</b>${types}</p>`,
    h.open.length && `<p><b>No answer to</b>${h.open.slice(0, 5).map(threat).join('')}${more(h.open, 5)}</p>`,
    h.tailwind.length && `<p><b>Only with Tailwind</b>${h.tailwind.slice(0, 4).map(threat).join('')}${more(h.tailwind, 4)}</p>`,
  ].filter(Boolean);
  return `<div class="plan-holes">${lines.join('') || '<p class="muted">No big type holes, and it has an answer to every top-30 Pokémon.</p>'}</div>`;
}

function lineupById(id) {
  return state.data.team.lineups?.find((l) => l.id === id) ?? null;
}
function stratById(id) {
  return state.data.team.strats?.find((s) => s.id === id) ?? null;
}

const PLAN_PACE = {
  neutral: { label: 'Neutral', tip: 'No Trick Room; Tailwind optional — Our TW / Our TR live here as chips with icons' },
  tw: { label: 'Our TW', tip: 'Built to set and win under our Tailwind' },
  tr: { label: 'Our TR', tip: 'We set Trick Room and win under it (not just flipping their TW)' },
  'anti-tw': { label: 'Anti-TW', tip: 'Prankster Trick Room to flip their Tailwind' },
  'anti-tr': { label: 'Anti-TR', tip: 'Answer their Trick Room (not our TR offense)' },
};
// MATRIX_* (pace columns, matchup rows, pick cap) come from matrix.js.
// Legacy type / Fake Out rows → matchup tags (normalize folds these).
const LEGACY_VS = {
  general: 'general', water: 'water', ice: 'water', fighting: 'fighting',
  fire: 'fire-steel', steel: 'fire-steel', 'fake-out': 'general',
  fairy: 'general', ghost: 'general', psychic: 'general', dark: 'general',
  electric: 'fire-steel', grass: 'general', ground: 'fighting', rock: 'general',
  dragon: 'general', poison: 'general', flying: 'general', bug: 'general',
  normal: 'general',
};
const vsLabel = (vs) => MATRIX_VS[vs]?.label || cap(vs || 'general');

// Chip badges: front = ours (speed control from strat.pace); back = theirs (strat.tags).
// Ours: never both TW and TR. Theirs: fo = this strat answers their Fake Out.
function stratOurIcons(strat) {
  if (!strat?.pace) return [];
  if (strat.pace === 'tw') return ['tw'];
  if (strat.pace === 'tr' || strat.pace === 'anti-tw') return ['tr'];
  return [];
}
function stratTheirIcons(strat) {
  const tags = new Set(strat?.tags || []);
  const out = [];
  if (tags.has('fo')) out.push('fo');
  return out;
}

function matrixCell(pace, vs) {
  return state.data.team.matrix.find((c) => c.pace === pace && c.vs === vs) ?? null;
}

function ensureMatrixCell(pace, vs) {
  let c = matrixCell(pace, vs);
  if (!c) {
    c = { pace, vs, picks: [] };
    state.data.team.matrix.push(c);
  }
  return c;
}

// A matrix pick resolved to slots + strat text (battleCtx still calls this activePlan).
function resolvedPick(pick, { pace = '', vs = 'general', i = 0 } = {}) {
  if (!pick?.lineupId) return null;
  const lineup = lineupById(pick.lineupId);
  const strat = stratById(pick.stratId);
  const slots = lineup?.slots ?? ['', '', '', ''];
  return {
    lineupId: pick.lineupId,
    stratId: pick.stratId,
    slots: [0, 1, 2, 3].map((j) => slots[j] ?? ''),
    turn1: strat?.turn1 || '',
    pace: pace || strat?.pace || '',
    vs: vs || 'general',
    pickIndex: i,
    about: [lineup?.about, strat?.about].filter(Boolean).join(' '),
    title: [lineup?.name, strat?.name].filter(Boolean).join(' · ') || 'Untitled',
    lineupName: lineup?.name || '',
    stratName: strat?.name || '',
    lineupAbout: lineup?.about || '',
    stratAbout: strat?.about || '',
  };
}

function allPlans() {
  const out = [];
  for (const cell of state.data.team.matrix) {
    cell.picks.forEach((pick, i) => {
      const r = resolvedPick(pick, { pace: cell.pace, vs: cell.vs, i });
      if (r) out.push(r);
    });
  }
  return out;
}

function activePlan() {
  const ap = state.data.team.activePick;
  if (!ap) return null;
  const cell = matrixCell(ap.pace, ap.vs);
  const pick = cell?.picks?.[ap.i];
  return pick ? resolvedPick(pick, { pace: ap.pace, vs: ap.vs, i: ap.i }) : null;
}

function setActivePick(pace, vs, i) {
  state.data.team.activePick = { pace, vs, i: Number(i) || 0 };
}

function setActiveFromFlatIndex(idx) {
  const p = allPlans()[idx];
  if (p) setActivePick(p.pace, p.vs, p.pickIndex);
}

function isActivePick(pace, vs, i) {
  const ap = state.data.team.activePick;
  return !!ap && ap.pace === pace && ap.vs === vs && ap.i === i;
}

function matrixTypeCols() {
  const extra = new Set(state.matrixExtraCols);
  for (const c of state.data.team.matrix) {
    const vs = c.vs || 'general';
    if (!MATRIX_VS[vs]) extra.add(vs);
  }
  return [...MATRIX_VS_ORDER, ...[...extra].filter((t) => !MATRIX_VS[t])];
}

// Which matchup rows to show on the Battle pick step for their six.
function matchupTagsFor(infos) {
  const hits = { water: 0, fighting: 0, 'fire-steel': 0 };
  for (const o of infos) {
    const types = (o.types || []).map((t) => String(t).toLowerCase());
    if (types.some((t) => t === 'water' || t === 'ice')) hits.water++;
    if (types.some((t) => t === 'fighting')) hits.fighting++;
    if (types.some((t) => t === 'fire' || t === 'steel')) hits['fire-steel']++;
  }
  return MATRIX_VS_ORDER.filter((vs) => vs === 'general' || hits[vs] >= 1);
}

function openPickPop(pace, vs, i, el) {
  const r = el.getBoundingClientRect();
  const w = Math.min(360, window.innerWidth - 16);
  const same = state.pickPop && state.pickPop.pace === pace && state.pickPop.vs === vs && state.pickPop.i === i;
  state.pickPop = same ? null : {
    pace, vs, i,
    x: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)),
    y: Math.min(r.bottom + 8, window.innerHeight - 12),
  };
}

function effectiveMoveType(p, info, name) {
  return attackType({ ability: activeAbility(p) }, { ...info, name });
}

function getLearnset(p) {
  const slug = slugify(p.species);
  if (learnsets.has(slug)) return learnsets.get(slug);
  const cached = cacheGet(`learnset:${slug}`);
  if (cached) {
    learnsets.set(slug, cached);
    return cached;
  }
  learnsets.set(slug, []);
  fetchJson(`https://pokeapi.co/api/v2/pokemon/${slug}`)
    .then((d) => {
      const moves = d.moves.map((m) => titleFromSlug(m.move.name)).sort();
      learnsets.set(slug, moves);
      cacheSet(`learnset:${slug}`, moves);
      if (state.selectedId === p.id) requestRender();
    })
    .catch(() => {});
  return [];
}

async function addPokemon(name, status) {
  const slug = slugify(name);
  if (!slug) return;
  let id = slug;
  for (let n = 2; byId(id); n++) id = `${slug}-${n}`;

  const p = {
    id,
    species: name.trim().split(/\s+/).map(cap).join(' '),
    dexId: null,
    nickname: '',
    status,
    types: ['Normal'],
    baseStats: blankSP(),
    abilities: [],
    mega: null,
    current: normalizeBuild({}),
    confirmed: { ability: false, item: false, nature: false, moves: [false, false, false, false], statPoints: false },
    target: null,
    notes: '',
  };

  try {
    const d = await fetchJson(`https://pokeapi.co/api/v2/pokemon/${slug}`);
    const statKey = { hp: 'hp', attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe' };
    p.dexId = d.id;
    p.types = d.types.map((t) => cap(t.type.name));
    for (const s of d.stats) p.baseStats[statKey[s.stat.name]] = s.base_stat;
    p.abilities = d.abilities.map((a) => titleFromSlug(a.ability.name));
    learnsets.set(slug, d.moves.map((m) => titleFromSlug(m.move.name)).sort());
    cacheSet(`learnset:${slug}`, learnsets.get(slug));

    const physical = p.baseStats.atk >= p.baseStats.spa;
    p.current.ability = p.abilities[0] ?? '';
    p.current.nature = physical ? 'Adamant' : 'Modest';
    p.current.statPoints = { ...blankSP(), hp: 2, [physical ? 'atk' : 'spa']: 32, spe: 32 };

    const mega = await fetchJson(`https://pokeapi.co/api/v2/pokemon/${slug}-mega`).catch(() => null);
    if (mega) {
      const megaStats = blankSP();
      for (const s of mega.stats) megaStats[statKey[s.stat.name]] = s.base_stat;
      p.mega = {
        name: `Mega ${p.species}`,
        spriteId: mega.id,
        types: mega.types.map((t) => cap(t.type.name)),
        ability: titleFromSlug(mega.abilities[0].ability.name),
        baseStats: megaStats,
      };
    }
  } catch {
    toast(`Couldn't find "${name}" on PokéAPI. Fill in its base stats under "Base data".`);
  }

  state.data.pokemon.push(p);
  state.selectedId = p.id;
  state.page = 'pokemon';
  state.mode = 'current';
  markEdited();
  render();
}

// ---------- persistence & sync ----------

async function load() {
  const r = await fetch('/api/roster', { cache: 'no-store' });
  state.mtime = r.headers.get('x-roster-mtime');
  state.data = await r.json();
  normalize();
  // Someone else changed the file: undoing past their edit would overwrite it.
  if (state.data.updatedBy !== 'ui') state.btHistory = [];
  state.btBase = battleState();
}

// Undo for the Battle page (this tab only, last 50): the battle, their team and the picked chip before each edit.
// The note is left out of the comparison so typing it doesn't fill the history.
function battleState() {
  const { battle, opponent, team } = state.data;
  const full = JSON.stringify({ battle, opponent, activePick: team.activePick });
  return { full, key: JSON.stringify({ battle: { ...battle, note: '' }, opponent, activePick: team.activePick }), saved: state.data.battles.length };
}

function rememberBattle() {
  const now = battleState();
  const base = state.btBase;
  state.btBase = now;
  if (!base || base.key === now.key) return;
  // Saving a battle to the log can't be undone this way (it would be saved twice).
  if (base.saved !== now.saved) state.btHistory = [];
  else state.btHistory = [...state.btHistory, base].slice(-50);
}

let saveTimer;
function markEdited() {
  rememberBattle();
  state.editSeq++;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 450);
  renderSync();
}

async function save() {
  if (state.saving) {
    saveTimer = setTimeout(save, 200);
    return;
  }
  state.saving = true;
  const seq = state.editSeq;
  const notes = state.camera.unsaved.length;
  renderSync();
  try {
    const r = await fetch('/api/roster', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-base-mtime': state.mtime ?? '' },
      body: JSON.stringify(state.data),
    });
    if (r.status === 409) {
      const redo = state.camera.unsaved;
      state.camera.unsaved = [];
      await load();
      state.savedSeq = state.editSeq;
      for (const n of redo) applyNote(n);
      state.camera.unsaved = redo;
      if (redo.length) markEdited();
      toast('roster.json was changed outside the UI (probably the agent). Loaded the latest version; re-apply your last edit if it was lost.');
      render();
      return;
    }
    if (!r.ok) throw new Error(`Save failed (${r.status})`);
    state.mtime = r.headers.get('x-roster-mtime');
    const saved = await r.json();
    state.data.updatedAt = saved.updatedAt;
    state.data.updatedBy = saved.updatedBy;
    state.savedSeq = seq;
    state.camera.unsaved = state.camera.unsaved.slice(notes);
    state.lastError = null;
  } catch (err) {
    state.lastError = err.message;
  } finally {
    state.saving = false;
    renderSync();
  }
}

// Someone is typing: the focused box was used in the last few seconds or holds text that isn't saved yet. (A box
// left focused with nothing changed doesn't count, or the page would stop updating.)
let lastInput = 0;
for (const ev of ['keydown', 'input', 'pointerdown']) document.addEventListener(ev, () => { lastInput = Date.now(); }, true);
function editingNow() {
  const el = document.activeElement;
  if (!el?.matches?.('input, textarea, select')) return false;
  return Date.now() - lastInput < 4000 || ('defaultValue' in el && el.type !== 'checkbox' && el.value !== el.defaultValue);
}

async function poll() {
  if (isDirty() || state.saving) return;
  try {
    const { mtime, app } = await fetchJson('/api/roster/mtime');
    const editing = editingNow();
    // The app's code changed: reload so this tab doesn't keep running (and saving with) the old version.
    state.app ??= app;
    if (app && app !== state.app && !editing) return location.reload();
    if (mtime === state.mtime) return;
    if (editing) return;
    const before = state.data.updatedAt;
    await load();
    render();
    if (state.data.updatedBy !== 'ui' && state.data.updatedAt !== before) toast(`Roster updated by ${state.data.updatedBy}.`);
    state.lastError = null;
  } catch (err) {
    state.lastError = 'Server unreachable';
    renderSync();
  }
}

// ---------- rendering ----------

function typeIcon(t, cls = 'ticon') {
  return `<img class="${cls}" src="/icons/types/${t.toLowerCase()}.svg" alt="${esc(t)}" title="${esc(t)}">`;
}

function typeChip(t) {
  return `<span class="type" style="--c:${TYPE_COLORS[t] ?? '#777'}">${typeIcon(t)}${esc(t)}</span>`;
}

function categoryIcon(cls) {
  return `<span class="cat-icon" title="${cap(cls)}">${CATEGORY_ICONS[cls] ?? ''}</span>`;
}

function guessBadge(key, confirmed) {
  if (confirmed) return '';
  return `<button class="badge guess" data-confirm="${key}" title="This is the agent's guess, not confirmed from your game. Click if it's correct (editing the field also confirms it).">guess · confirm?</button>`;
}

function syncText() {
  if (state.lastError) return { cls: 'err', text: state.lastError };
  if (state.saving || isDirty()) return { cls: 'busy', text: 'Saving…' };
  return { cls: 'ok', text: `Synced · last change by ${state.data.updatedBy ?? '?'} ${timeAgo(state.data.updatedAt)}` };
}

function renderSync() {
  const el = document.getElementById('sync');
  if (!el || !state.data) return;
  const { cls, text } = syncText();
  el.className = `sync ${cls}`;
  el.textContent = text;
}

function header() {
  const total = allPokemon().reduce((s, p) => s + planCost(p).total, 0);
  const vp = Number(state.data.settings.vp) || 0;
  const left = vp - total;
  const { cls, text } = syncText();
  return `
    <header class="topbar">
      <div class="brand">
        <h1>VGC Team Builder</h1>
        <span class="muted">Pokémon Champions</span>
      </div>
      <nav class="nav">
        <button class="${state.page === 'pokemon' ? 'on' : ''}" data-page="pokemon">Pokémon</button>
        <button class="${state.page === 'team' ? 'on' : ''}" data-page="team">Team overview</button>
        <button class="${state.page === 'battle' ? 'on' : ''}" data-page="battle">Battle</button>
        <button class="${state.page === 'learn' ? 'on' : ''}" data-page="learn">Learn</button>
      </nav>
      <div class="vp">
        <label>VP <input class="num" inputmode="numeric" autocomplete="off" data-root-path="settings.vp" data-type="number" value="${vp}"></label>
        <span>Planned <b>${total.toLocaleString()}</b></span>
        <span class="${left < 0 ? 'neg' : 'pos'}">Left <b>${left.toLocaleString()}</b></span>
      </div>
      <div id="sync" class="sync ${cls}">${esc(text)}</div>
    </header>`;
}

function sidebar() {
  const team = teamIds().map(byId);
  const rest = allPokemon().filter((p) => !inTeam(p));
  const row = (p) => {
    const g = guessCount(p);
    const cost = planCost(p).total;
    return `
      <li class="mon-row ${state.page === 'pokemon' && p.id === state.selectedId ? 'active' : ''}" data-select="${p.id}">
        <button class="star ${inTeam(p) ? 'on' : ''}" data-team-toggle="${p.id}" title="${inTeam(p) ? 'Remove from team' : 'Add to team'}">★</button>
        ${p.dexId ? `<img src="${sprite(p.dexId)}" alt="" loading="lazy">` : '<span class="noimg">?</span>'}
        <div class="mon-row-main">
          <div class="mon-row-name">${esc(p.nickname || p.species)}</div>
          <div class="mon-row-meta">${p.types.map((t) => typeIcon(t)).join('')}
          ${p.status !== 'owned' ? `<span class="tag status-${p.status}">${STATUS_LABEL[p.status]}${p.status === 'trial' && p.trialEndsOn ? ` ${trialDaysLeft(p)}` : ''}</span>` : ''}
          ${g ? `<span class="tag guesses" title="${g} guessed field(s)">${g}?</span>` : ''}
          ${cost ? `<span class="tag plan" title="Planned VP">${cost.toLocaleString()} VP</span>` : ''}
          </div>
        </div>
      </li>`;
  };
  return `
    <div class="side-section side-team">
      <h3>Team <span class="muted">${team.length}/6</span></h3>
      <ul class="mon-list">${team.map(row).join('') || '<li class="muted empty">Star Pokémon to add them</li>'}</ul>
    </div>
    <div class="side-section side-bench desk-only">
      <h3>Bench / candidates</h3>
      <ul class="mon-list">${rest.map(row).join('') || '<li class="muted empty">Nothing else yet</li>'}</ul>
    </div>
    <form class="add-form desk-only" data-add-form>
      <h3>Add Pokémon</h3>
      <input name="species" placeholder="Species (e.g. Garchomp)" required autocomplete="off" data-key="add-species">
      <select name="status" data-key="add-status">
        <option value="candidate">Candidate (would recruit)</option>
        <option value="owned">Owned</option>
        <option value="home">From HOME (free)</option>
        <option value="trial">Trial</option>
      </select>
      <button type="submit" class="primary">Add</button>
    </form>`;
}

function detail() {
  const p = selected();
  if (!p) return '<div class="empty-state">Add a Pokémon to get started.</div>';
  const form = formFor(p);
  const planMode = state.mode === 'target';
  const b = buildFor(p);
  const prefix = planMode ? 'target' : 'current';

  const tabs = `
    <div class="tabs">
      <button class="${!planMode ? 'on' : ''}" data-mode="current">In-game build</button>
      <button class="${planMode ? 'on' : ''}" data-mode="target">Planned changes${p.target ? ` · ${planCost(p).total.toLocaleString()} VP` : ''}</button>
    </div>`;

  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  const plan = planMode && p.target ? planCard(p) : '';

  let body;
  if (planMode && !p.target) {
    body = `
      <div class="empty-state">
        <p>No planned changes for ${esc(p.species)} yet.</p>
        ${p.status === 'trial' ? '<p class="warn">Trial recruits can\'t be trained. Recruit it permanently first.</p>' : ''}
        <button class="primary" data-action="start-plan">Start a plan from the in-game build</button>
      </div>`;
  } else {
    body = `
      ${planMode && p.status === 'trial' ? '<p class="warn">Trial recruits can\'t be trained. Change status to Candidate if you intend to recruit it.</p>' : ''}
      ${mobile ? plan : ''}
      <div class="detail-grid">
        <section class="card">
          <h3>Build ${planMode ? '<span class="muted desk-only">(fields that differ from in-game are highlighted)</span>' : ''}</h3>
          ${buildFields(p, b, prefix, planMode, form)}
        </section>
        <section class="card">
          <h3>Stats <span class="muted">Lv. 50${form.abilityOverride ? ' · Mega form' : ''}</span></h3>
          ${statTable(p, b, prefix, planMode, form)}
        </section>
      </div>
      <section class="card">
        <h3>Moves <span class="muted desk-only">click a move to see what else ${esc(p.species)} can learn</span></h3>
        <div class="moves">${b.moves.map((m, i) => moveField(p, m, i, prefix, planMode)).join('')}</div>
      </section>
      ${mobile ? '' : plan}`;
  }

  return `
    <div class="detail-head" style="--c1:${TYPE_COLORS[form.types[0]]};--c2:${TYPE_COLORS[form.types[1] ?? form.types[0]]}">
      ${form.spriteId ? `<img class="hero" src="${sprite(form.spriteId)}" alt="">` : '<div class="hero noimg">?</div>'}
      <div class="detail-title">
        <div class="title-line">
          <h2>${esc(state.showMega && megaOf(p) ? megaOf(p).name : p.species)}</h2>
          ${form.types.map((t) => typeChip(t)).join('')}
        </div>
        <div class="title-controls">
          <input class="desk-only" placeholder="Nickname" data-path="nickname" value="${esc(p.nickname)}">
          <select data-path="status">
            ${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button data-team-toggle="${p.id}">${inTeam(p) ? '★ On team' : '☆ Add to team'}</button>
          ${megaOf(p) ? `<button class="${state.showMega ? 'on' : ''}" data-action="toggle-mega">${state.showMega ? 'Showing Mega' : 'Show Mega'}</button>` : ''}
          <button class="danger desk-only" data-action="remove">Remove</button>
        </div>
      </div>
    </div>
    ${tabs}
    ${body}
    <section class="card desk-only">
      <h3>Notes</h3>
      <textarea rows="3" data-path="notes" placeholder="Role, matchups, things to remember…">${esc(p.notes)}</textarea>
    </section>
    <div class="desk-only">${baseDataCard(p)}</div>`;
}

function diffClass(p, planMode, key) {
  if (!planMode) return '';
  return norm(p.target[key]) !== norm(p.current[key]) ? 'changed' : '';
}

function buildFields(p, b, prefix, planMode, form) {
  const abilityOpts = [...new Set([...p.abilities, b.ability].filter(Boolean))];
  const natureLabel = (n) => {
    const [up, down] = NATURES[n];
    return up ? `${n} (+${STAT_LABEL[up]} −${STAT_LABEL[down]})` : `${n} (neutral)`;
  };
  const abilityInfo = ready(lookup('ability', b.ability));
  const megaAbilityInfo = form.abilityOverride ? ready(lookup('ability', form.abilityOverride)) : null;
  const itemInfo = b.item ? ready(lookup('item', b.item)) : null;
  return `
    <div class="field-row ${diffClass(p, planMode, 'ability')}">
      <label>Ability</label>
      <select data-path="${prefix}.ability">
        ${abilityOpts.map((a) => `<option ${a === b.ability ? 'selected' : ''}>${esc(a)}</option>`).join('')}
      </select>
      ${planMode ? '<span></span>' : guessBadge('ability', p.confirmed.ability)}
      ${abilityInfo?.effect ? `<div class="field-hint">${esc(abilityInfo.effect)}</div>` : ''}
    </div>
    ${form.abilityOverride ? `<div class="mega-ability"><b>Mega ability: ${esc(form.abilityOverride)}</b>${megaAbilityInfo?.effect ? ` · ${esc(megaAbilityInfo.effect)}` : ''}</div>` : ''}
    <div class="field-row ${diffClass(p, planMode, 'item')}">
      <label>Item</label>
      <div class="item-input">
        ${itemInfo?.sprite ? `<img src="${esc(itemInfo.sprite)}" alt="">` : '<span class="item-blank"></span>'}
        <input list="items" data-path="${prefix}.item" value="${esc(b.item)}" placeholder="None">
      </div>
      ${planMode ? '<span></span>' : guessBadge('item', p.confirmed.item)}
      ${itemInfo?.effect ? `<div class="field-hint">${esc(itemInfo.effect)}</div>` : ''}
    </div>
    <div class="field-row ${diffClass(p, planMode, 'nature')}">
      <label>Nature</label>
      <select data-path="${prefix}.nature">
        ${Object.keys(NATURES).map((n) => `<option value="${n}" ${n === b.nature ? 'selected' : ''}>${natureLabel(n)}</option>`).join('')}
      </select>
      ${planMode ? '' : guessBadge('nature', p.confirmed.nature)}
    </div>`;
}

function moveTags(p, info, type, changed) {
  const tags = [];
  if (changed) tags.push('<span class="mtag new">New</span>');
  if (!info) return tags;
  if (info.cls !== 'status' && formFor(p).types.includes(type)) tags.push('<span class="mtag stab" title="Same-type attack bonus (1.5×)">STAB</span>');
  if (info.target === 'all-opponents') tags.push('<span class="mtag spread" title="Hits both opponents (0.75× damage each)">Spread</span>');
  if (info.target === 'all-other-pokemon') tags.push('<span class="mtag ally" title="Hits both opponents and your partner">Hits ally</span>');
  if (info.priority) tags.push(`<span class="mtag prio" title="Move priority">${info.priority > 0 ? '+' : ''}${info.priority} prio</span>`);
  if (type && type !== info.type) tags.push(`<span class="mtag ate" title="Type changed by ${esc(activeAbility(p))}">${esc(activeAbility(p))}</span>`);
  return tags;
}

function moveField(p, m, i, prefix, planMode) {
  const raw = m ? lookup('move', m) : null;
  const info = ready(raw);
  const type = info ? effectiveMoveType(p, info, m) : null;
  const changed = planMode && m && !p.current.moves.some((x) => norm(x) === norm(m));
  const effect = info ? info.effect : raw === 'pending' ? 'Loading move data…' : m ? 'Move not found on PokéAPI' : 'Empty slot';
  const stats = info
    ? `<div class="move-stats">
        ${categoryIcon(info.cls)}
        <span class="ms"><b>${info.power ?? '—'}</b><small>Power</small></span>
        <span class="ms"><b>${info.accuracy ? `${info.accuracy}` : '—'}</b><small>Acc</small></span>
        <span class="ms"><b>${info.pp ?? '—'}</b><small>PP</small></span>
      </div>`
    : '';
  const open = state.picker === i;
  return `
    <div class="move ${changed ? 'changed' : ''} ${type ? '' : 'untyped'} ${open ? 'open' : ''}" style="--c:${type ? TYPE_COLORS[type] : '#4a5263'}">
      <div class="move-head" data-pick-move="${i}" role="button" tabindex="0" aria-expanded="${open}" title="${open ? 'Close the move list' : 'Show moves you can pick for this slot'}">
        <div class="move-icon">${type ? typeIcon(type, 'ticon-lg') : '<span class="q">?</span>'}</div>
        <div class="move-main">
          <div class="move-name">${m ? esc(m) : `<span class="muted">Move ${i + 1} · empty</span>`}</div>
          <div class="move-effect" title="${esc(effect)}">${esc(effect)}</div>
        </div>
        <div class="move-right">
          ${stats}
          <div class="move-tags">${moveTags(p, info, type, changed).join('')}${planMode ? '' : guessBadge(`moves.${i}`, p.confirmed.moves[i])}</div>
        </div>
        <span class="chev">${open ? '▴' : '▾'}</span>
      </div>
      ${open ? movePicker(p, m, i, planMode) : ''}
    </div>`;
}

function movePicker(p, current, slot, planMode) {
  const build = buildFor(p);
  const learnset = getLearnset(p);
  const q = state.pickerFilter.trim().toLowerCase();
  const rows = learnset.map((name) => {
    const info = ready(lookup('move', name));
    return { name, info, type: info ? effectiveMoveType(p, info, name) : null };
  }).filter(({ name, info, type }) =>
    !q || name.toLowerCase().includes(q) || type?.toLowerCase() === q || info?.cls === q);

  const sorters = {
    name: (a, b) => a.name.localeCompare(b.name),
    type: (a, b) => (a.type ?? '~').localeCompare(b.type ?? '~') || a.name.localeCompare(b.name),
    power: (a, b) => (b.info?.power ?? -1) - (a.info?.power ?? -1) || a.name.localeCompare(b.name),
  };
  rows.sort(sorters[state.pickerSort]);

  const moveCost = Number(state.data.settings.costs.move) || 0;
  const list = rows.map(({ name, info, type }) => {
    const isCurrent = norm(name) === norm(current);
    const elsewhere = !isCurrent && build.moves.some((x) => norm(x) === norm(name));
    const isNew = planMode && !p.current.moves.some((x) => norm(x) === norm(name));
    const tags = [];
    if (info && info.cls !== 'status' && formFor(p).types.includes(type)) tags.push('<span class="mtag stab">STAB</span>');
    if (info?.target === 'all-opponents') tags.push('<span class="mtag spread">Spread</span>');
    if (info?.target === 'all-other-pokemon') tags.push('<span class="mtag ally">Hits ally</span>');
    if (info?.priority) tags.push(`<span class="mtag prio">${info.priority > 0 ? '+' : ''}${info.priority}</span>`);
    if (isCurrent) tags.push('<span class="mtag cur">This slot</span>');
    else if (elsewhere) tags.push('<span class="mtag known">Known</span>');
    else if (isNew && moveCost) tags.push(`<span class="mtag cost">${moveCost} VP</span>`);
    return `
      <div class="lm-row" style="--c:${type ? TYPE_COLORS[type] : '#4a5263'}">
        <button class="lm ${isCurrent ? 'cur' : ''}" ${isCurrent || elsewhere ? 'disabled' : ''} data-choose-move="${esc(name)}" title="${esc(info?.effect ?? '')}">
          <span class="lm-icon">${type ? typeIcon(type) : '<span class="q">…</span>'}</span>
          <span class="lm-name">${esc(name)}</span>
          <span class="lm-tags">${tags.join('')}</span>
          <span class="lm-cat">${info ? categoryIcon(info.cls) : ''}</span>
          <span class="lm-num">${info?.power ?? '—'}</span>
          <span class="lm-num">${info?.accuracy ?? '—'}</span>
        </button>
        <button type="button" class="move-i lm-info" data-move-info="${esc(name)}" title="Move info">i</button>
      </div>`;
  }).join('');

  const sortBtn = (k, label) => `<button class="${state.pickerSort === k ? 'on' : ''}" data-picker-sort="${k}">${label}</button>`;
  return `
    <div class="picker">
      <div class="picker-bar">
        <input data-key="picker-filter" value="${esc(state.pickerFilter)}" placeholder="Filter: name, type, physical…" autocomplete="off">
        <div class="seg">${sortBtn('name', 'A–Z')}${sortBtn('type', 'Type')}${sortBtn('power', 'Power')}</div>
        ${current ? '<button data-choose-move="">Clear slot</button>' : ''}
      </div>
      <div class="lm-head"><span></span><span>Move</span><span></span><span>Cat</span><span>Pow</span><span>Acc</span></div>
      <div class="lm-list" data-scroll-key="picker">
        ${list || `<div class="muted lm-empty">${learnset.length ? 'No moves match that filter.' : 'Loading learnable moves…'}</div>`}
      </div>
      <div class="picker-foot muted">${rows.length} of ${learnset.length} moves. The list comes from PokéAPI and covers every game, so a few may not be in Champions.</div>
    </div>`;
}

function statTable(p, b, prefix, planMode, form) {
  const stats = calcStats(form.baseStats, b.statPoints, b.nature);
  const cur = planMode ? calcStats(form.baseStats, p.current.statPoints, p.current.nature) : null;
  const [up, down] = NATURES[b.nature] ?? [];
  const total = spTotal(b.statPoints);
  const rows = STATS.map((s) => {
    const val = stats[s];
    const delta = cur ? val - cur[s] : 0;
    const pct = Math.min(100, (val / (s === 'hp' ? 260 : 240)) * 100);
    const over = (Number(b.statPoints[s]) || 0) > MAX_SP_STAT;
    return `
      <tr>
        <th class="${s === up ? 'up' : s === down ? 'down' : ''}">${STAT_LABEL[s]}${s === up ? ' ▲' : s === down ? ' ▼' : ''}</th>
        <td class="muted">${form.baseStats[s]}</td>
        <td><input class="num ${over ? 'bad' : ''}" inputmode="numeric" autocomplete="off" data-path="${prefix}.statPoints.${s}" data-type="number" value="${b.statPoints[s]}"></td>
        <td class="final">${val}${delta ? `<span class="delta ${delta > 0 ? 'pos' : 'neg'}">${delta > 0 ? '+' : ''}${delta}</span>` : ''}</td>
        <td class="bar-cell"><div class="bar" style="width:${pct}%;--h:${Math.max(0, Math.min(150, val * 0.85 - 25))}"></div></td>
      </tr>`;
  }).join('');
  const spe = stats.spe;
  return `
    <table class="stats">
      <thead><tr><th></th><th>Base</th><th>SP</th><th>Stat</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="sp-footer">
      <span class="${total > MAX_SP_TOTAL ? 'neg' : total < MAX_SP_TOTAL ? 'warn-text' : ''}">Stat points ${total}/${MAX_SP_TOTAL}${total < MAX_SP_TOTAL ? ` (${MAX_SP_TOTAL - total} unspent)` : ''}</span>
      ${planMode ? '' : guessBadge('statPoints', p.confirmed.statPoints)}
    </div>
    <div class="hint">Speed: ${spe} · +1: ${Math.floor(spe * 1.5)} · Tailwind: ${spe * 2}</div>`;
}

function planCard(p) {
  const { lines, total } = planCost(p);
  return `
    <section class="card plan-card">
      <h3>VP cost of this plan</h3>
      <ul class="cost-lines">
        ${lines.map((l) => `<li><span>${esc(l.label)}</span><b>${l.vp.toLocaleString()}</b></li>`).join('') || '<li class="muted">No changes yet</li>'}
        <li class="total"><span>Total</span><b>${total.toLocaleString()} VP</b></li>
      </ul>
      <div class="plan-opts">
        <label><input type="checkbox" data-path="target.useTrainingTicket" ${p.target.useTrainingTicket ? 'checked' : ''}> Use a Training Ticket</label>
        <label><input type="checkbox" data-path="target.buyMegaStone" ${p.target.buyMegaStone ? 'checked' : ''}> Buy Mega Stone</label>
      </div>
      <div class="plan-actions">
        <button class="primary" data-action="apply-plan">Done in-game: apply plan and deduct VP</button>
        <button data-action="discard-plan">Discard plan</button>
      </div>
    </section>`;
}

function baseDataCard(p) {
  return `
    <details class="card base-data">
      <summary>Base data <span class="muted">(species info; auto-filled from PokéAPI)</span></summary>
      <div class="base-grid">
        <label>Species <input data-path="species" value="${esc(p.species)}"></label>
        <label>Dex # <input class="num" inputmode="numeric" autocomplete="off" data-path="dexId" data-type="number" value="${p.dexId ?? ''}"></label>
        <label>Type 1 <select data-path="types.0">${TYPES.map((t) => `<option ${p.types[0] === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Type 2 <select data-path="types.1"><option value="">—</option>${TYPES.map((t) => `<option ${p.types[1] === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="wide">Abilities <input data-path="abilities" data-type="list" value="${esc(p.abilities.join(', '))}"></label>
        ${STATS.map((s) => `<label>Base ${STAT_LABEL[s]} <input class="num" inputmode="numeric" autocomplete="off" data-path="baseStats.${s}" data-type="number" value="${p.baseStats[s]}"></label>`).join('')}
      </div>
    </details>`;
}

function analysisMembers() {
  const plan = activePlan();
  if (state.scope === 'lineup' && plan) return plan.slots.map(byId).filter(Boolean);
  return state.scope === 'all' ? allPokemon() : teamIds().map(byId);
}

const FRACTIONS = { 0: '0', 0.25: '¼', 0.5: '½', 0.75: '¾' };
const multLabel = (m) => (m === null || m === undefined ? '—' : FRACTIONS[m] ?? `${+m.toFixed(2)}×`);

const metaMonth = () => {
  const [y, m] = (state.meta?.month ?? '').split('-').map(Number);
  return y ? new Date(y, m - 1).toLocaleString('en', { month: 'short', year: 'numeric' }) : '';
};

const MOVE_TARGET = {
  'selected-pokemon': 'One adjacent',
  'selected-pokemon-me-first': 'One adjacent',
  'all-opponents': 'Both opponents',
  'all-other-pokemon': 'Everyone else',
  'entire-field': 'Whole field',
  'users-field': 'Your side',
  'opponents-field': 'Their side',
  'user': 'Self',
  'user-and-allies': 'You and ally',
  'all-allies': 'Ally',
  'ally': 'Ally',
  'random-opponent': 'Random foe',
  'all-pokemon': 'Everyone',
  'specific-move': 'Varies',
};

function toggleMovePop(name, el, kind = 'move') {
  if (!name) return;
  if (state.movePop?.name === name && (state.movePop.kind ?? 'move') === kind) {
    state.movePop = null;
    return;
  }
  const r = el.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 16);
  state.movePop = {
    name,
    kind,
    x: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)),
    y: Math.min(r.bottom + 8, window.innerHeight - 12),
  };
}

function toggleTypePop(type, el) {
  if (!type) return;
  if (state.typePop?.type === type) {
    state.typePop = null;
    return;
  }
  const r = el.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 16);
  state.typePop = {
    type,
    x: Math.max(8, Math.min(r.left - 8, window.innerWidth - w - 8)),
    y: Math.min(r.bottom + 8, window.innerHeight - 12),
  };
}

// One explanation per icon, even though it has an offense and a defense side: the most striking relation that agrees
// with the cell it sits in (see typeWhy in learn.js).
function typePopHtml() {
  const pop = state.typePop;
  if (!pop || state.page !== 'learn' || state.learnTab !== 'types') return '';
  const picked = state.typeLookup;
  const name = picked.join(' / ');
  const why = typeWhy(picked, pop.type);
  const sentence = (x) => `${x.charAt(0).toUpperCase()}${x.slice(1)}.`;
  const body = why.pick ? `
      <p class="tl-pop-pair">${typeChip(why.pick.atk)}<i>hits</i>${typeChip(why.pick.def)}<b>${why.pick.mult}</b></p>
      <p class="move-pop-effect">${esc(sentence(why.pick.note))}</p>
      ${why.pick.also.length ? `<p class="muted tl-pop-also">Same against ${why.pick.also.map((t) => esc(t)).join(' and ')}.</p>` : ''}`
    : '<p class="move-pop-effect muted">Neutral both ways, nothing special to remember.</p>';
  return `
    <div class="move-pop type-pop" style="left:${pop.x}px;top:${pop.y}px;--c:${TYPE_COLORS[pop.type]}" role="dialog" aria-label="${esc(pop.type)}">
      <div class="move-pop-head">
        ${typeIcon(pop.type, 'ticon-lg')}
        <b>${esc(pop.type)}</b>
        <button type="button" class="x" data-type-pop-close title="Close">×</button>
      </div>
      <div class="move-pop-facts"><span>Hits ${esc(name)}: <b>${why.into}</b></span><i>·</i><span>${esc(name)} hits it: <b>${why.out}</b></span></div>
      ${body}
    </div>`;
}

function movePopHtml() {
  const pop = state.movePop;
  if (!pop) return '';
  const kind = pop.kind ?? 'move';
  const raw = lookup(kind, pop.name);
  const info = ready(raw);
  const type = kind === 'move' ? info?.type : null;
  const facts = info && kind === 'move' ? [
    type ? typeChip(type) : '',
    `<span class="mv-cat">${categoryIcon(info.cls)}${cap(info.cls)}</span>`,
    info.power != null ? `${info.power} power` : '— power',
    info.accuracy != null ? `${info.accuracy}% acc` : '— acc',
    info.pp != null ? `${info.pp} PP` : '',
    info.priority ? `${info.priority > 0 ? '+' : ''}${info.priority} prio` : '',
    MOVE_TARGET[info.target] || '',
  ].filter(Boolean) : [];
  const body = raw === 'pending' ? '<p class="muted">Loading…</p>'
    : info ? `<p class="move-pop-effect">${esc(info.effect || 'No description.')}</p>`
      : `<p class="muted">No data for this ${kind}.</p>`;
  return `
    <div class="move-pop" style="left:${pop.x}px;top:${pop.y}px;--c:${type ? TYPE_COLORS[type] : 'var(--border)'}" role="dialog" aria-label="${esc(pop.name)}">
      <div class="move-pop-head">
        ${type ? typeIcon(type, 'ticon-lg') : ''}
        <b>${esc(pop.name)}</b>
        <button type="button" class="x" data-move-pop-close title="Close">×</button>
      </div>
      ${facts.length ? `<div class="move-pop-facts">${facts.join('<i>·</i>')}</div>` : ''}
      ${body}
    </div>`;
}

const metaMoveRow = (mv) => `<li style="--c:${TYPE_COLORS[mv.type]}">
    <button type="button" class="move-ref" data-move-info="${esc(mv.name)}" title="Move info">
      ${typeIcon(mv.type)}<span>${esc(mv.name)}</span><b>${Math.round(mv.pct)}%</b>
    </button></li>`;

const monImg = (s, cls = '') => `<img class="${cls}" src="${sdSprite(s.sprite)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='https://play.pokemonshowdown.com/sprites/gen5/${s.sprite}.png'">`;

function browsePicker() {
  const taken = new Set(state.data.opponent.map((n) => toId(metaFor(n)?.name ?? n)));
  const all = state.meta.species.filter((s) => !taken.has(toId(s.name)));
  const types = state.oppTypes;
  const list = types.length ? all.filter((s) => types.every((t) => s.types.includes(t))) : all.slice(0, 48);
  const label = types.join(' + ');
  return `
    <div class="browse">
      <div class="browse-types">
        <button class="${types.length ? '' : 'on'}" data-opp-type="">Top 48</button>
        ${TYPES.map((t) => `<button class="${types.includes(t) ? 'on' : ''}" data-opp-type="${t}" title="${t}">${typeIcon(t)}</button>`).join('')}
      </div>
      <div class="browse-grid">
        ${list.map((s) => `<button class="bmon" data-opp-add="${esc(s.name)}" title="${esc(s.name)} · ${s.types.join('/')} · on ${s.usage}% of teams">${monImg(s)}<span>${esc(s.name)}</span></button>`).join('')}
      </div>
      <p class="hint">${types.length ? `${list.length} ${label} Pokémon, most used first.${types.length === 1 ? ' Pick a second type to narrow it down.' : ''}` : 'The 48 most used. Pick one or two types to see every Pokémon with them.'} Click one to add it.</p>
    </div>`;
}

function oppChip(o, i) {
  const remove = `<button class="opp-x" data-opp-remove="${i}" title="Remove">×</button><button class="opp-swap" data-opp-replace="${i}" title="Wrong one? Replace it (keeps its place)">⇄</button>`;
  const swapping = state.oppReplace === i ? ' replacing' : '';
  if (!o.types) {
    return `<div class="opp-mon missing${swapping}">${remove}<div class="opp-q">${o.pending ? '…' : '?'}</div><span class="opp-name">${esc(o.name)}</span><small class="muted">${o.pending ? 'loading' : 'not found'}</small></div>`;
  }
  const m = o.meta;
  const megas = m?.megas.filter((x) => x.pct >= 10) ?? [];
  const megaLine = megas.map((x) => `<div class="opp-mega" title="${esc(x.name)}: ${x.types.join('/')}, ${esc(x.ability)}">
      Mega ${x.pct}% · ${esc(x.ability)} ${x.types.join() === m.types.join() ? '' : x.types.map((t) => typeIcon(t)).join('')}</div>`).join('');
  const top4 = m?.moves.slice(0, 4) ?? [];
  const extra = m ? o.attacks.filter((a) => !top4.some((t) => t.name === a.name || (t.cat !== 'Status' && t.type === a.type))) : [];
  const ability = m?.abilities[0];
  const item = m?.items[0];
  return `
    <div class="opp-mon${swapping}" style="--c1:${TYPE_COLORS[o.types[0]]};--c2:${TYPE_COLORS[o.types[1] ?? o.types[0]]}">
      ${remove}
      <img src="${o.sprite}" alt="" onerror="this.onerror=null;this.src='${m ? `https://play.pokemonshowdown.com/sprites/gen5/${m.sprite}.png` : ''}'">
      <span class="opp-name">${esc(o.name)}</span>
      <span class="opp-types">${o.types.map((t) => typeIcon(t)).join('')}</span>
      ${o.setter ? `<div class="opp-weather" title="${esc(o.setter.by)}, ${Math.round(o.setter.pct)}% of players">${WEATHER[o.setter.kind].icon} ${o.setter.sure ? 'Sets' : 'May set'} ${WEATHER[o.setter.kind].label.toLowerCase()}${o.setter.sure ? '' : ` (${esc(o.setter.by)} ${Math.round(o.setter.pct)}%)`}</div>` : ''}
      ${trPctOf(o) >= 10 ? `<div class="opp-tr" title="${Math.round(trPctOf(o))}% of ${esc(o.name)} players run Trick Room: if it goes up, the slowest move first for 5 turns">⏳ ${trPctOf(o) >= 50 ? 'Sets' : 'May set'} Trick Room (${Math.round(trPctOf(o))}%)</div>` : ''}
      ${megaLine}
      ${o.speed || o.lead != null ? `<div class="opp-pace">${o.lead != null ? `<span title="How often it's one of the two leads when on a team (average is about 33%)">Leads ${o.lead}%</span>` : ''}${o.speed ? `<span title="Speed at level 50: half of players are at or above ${o.speed.typical}; range ${o.speed.slow}–${o.speed.fast}${o.mega ? ' (as Mega)' : ''}">Spe ~${o.speed.typical}</span>` : ''}</div>` : ''}
      ${m ? `
        <ul class="opp-moves">${top4.map(metaMoveRow).join('')}</ul>
        ${extra.length ? `<div class="opp-also">Also: ${extra.map((a) => `<button type="button" class="move-ref inline" data-move-info="${esc(a.name)}">${typeIcon(a.type)} ${esc(a.name)} ${Math.round(a.pct)}%</button>`).join(', ')}</div>` : ''}
        <div class="opp-extra">${ability ? `${esc(ability.name)} ${Math.round(ability.pct)}%` : ''}${item ? ` · ${esc(item.name)} ${Math.round(item.pct)}%` : ''}</div>`
        : '<small class="muted">No usage data: types only</small>'}
    </div>`;
}

function opponentCard() {
  const opps = opponents();
  if (state.oppReplace != null && !opps[state.oppReplace]) state.oppReplace = null;
  const swap = opps[state.oppReplace];
  const full = opps.length >= 6 && !swap;
  const matches = speciesMatches(state.oppQuery);
  const idx = Math.min(state.oppIndex, Math.max(matches.length - 1, 0));
  const suggest = state.oppQuery && matches.length ? `
    <div class="opp-suggest">
      ${matches.map((s, i) => `
        <button class="opp-sug ${i === idx ? 'on' : ''}" data-opp-add="${esc(s.name)}">
          <img src="${sdSprite(s.sprite)}" alt="">
          <span>${esc(s.name)}</span>
          <span class="opp-types">${s.types.map((t) => typeIcon(t)).join('')}</span>
          <small>${s.usage}%</small>
        </button>`).join('')}
    </div>` : state.oppQuery && state.meta ? '<div class="opp-suggest"><div class="opp-sug none">No match. Enter adds it as typed.</div></div>' : '';
  return `
    <section class="card opp-card">
      <div class="opp-head">
        <h3>Opponent's team <span class="muted">from team preview · ${opps.length}/6</span></h3>
        ${opps.length ? '<button class="small" data-action="clear-opponent">Clear</button>' : ''}
      </div>
      ${full ? '' : `
        <div class="opp-add-row">
          <div class="opp-add">
            <input data-key="opp-add" value="${esc(state.oppQuery)}" autocomplete="off" spellcheck="false"
              placeholder="${swap ? `What is it instead of ${esc(swap.name)}?` : opps.length ? 'Next one…' : 'Type a Pokémon and press Enter, then the next one'}">
            ${suggest}
          </div>
          ${swap ? `<span class="opp-swapping">Replacing ${esc(swap.name)} <button class="small" data-action="cancel-replace">Cancel</button></span>` : ''}
        </div>
        ${state.meta ? browsePicker() : ''}`}
      ${opps.length > 6 ? `<p class="warn">${esc(nameList(opps.slice(6).map((o) => o.name)))} came out but isn't one of the six listed: remove (×) the one that's wrong and it takes its place.</p>` : ''}
      ${opps.length ? `<div class="opp-row">${opps.map(oppChip).join('')}</div>` : ''}
      ${state.meta && opps.length ? `<p class="hint">Moves, abilities and items: % of players running them, from <a href="${esc(state.meta.url)}" target="_blank" rel="noopener">Smogon usage stats</a> (Champions VGC, ${metaMonth()}, ${state.meta.cutoff}+ rating, ${(state.meta.battles / 1e6).toFixed(1)}M battles). Held items stay hidden in-game, so these are odds.</p>` : ''}
    </section>`;
}

const speedTip = (o) => (o.speed ? `${o.speed.slow}–${o.speed.fast} across 80% of players${o.mega ? ', as Mega' : ''}` : '');
const nameList = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');

// Speed ladder forecast: toggles don't touch battle.tailwind / theirTailwind / trickRoom.
function speFcState(b = state.data?.battle) {
  return state.speFc ?? {
    tw: (b?.tailwind ?? 0) > 0,
    ttw: (b?.theirTailwind ?? 0) > 0,
    tr: (b?.trickRoom ?? 0) > 0,
  };
}
function speFcDirty(b = state.data?.battle) {
  if (!state.speFc) return false;
  const a = { tw: (b?.tailwind ?? 0) > 0, ttw: (b?.theirTailwind ?? 0) > 0, tr: (b?.trickRoom ?? 0) > 0 };
  return state.speFc.tw !== a.tw || state.speFc.ttw !== a.ttw || state.speFc.tr !== a.tr;
}
function speFcTogglesHtml(b = state.data?.battle) {
  const fc = speFcState(b);
  const dirty = speFcDirty(b);
  const btn = (key, label, tip) =>
    `<button type="button" class="sp-fc-btn ${fc[key] ? 'on' : ''}" data-spe-fc="${key}" title="${esc(tip)}">${label}</button>`;
  return `
    <div class="sp-fc" title="Forecast only — doesn't change the battle">
      <span class="sp-fc-label">Forecast</span>
      ${btn('tw', 'Our TW', 'Show speeds as if our Tailwind is up')}
      ${btn('ttw', 'Their TW', 'Show speeds as if their Tailwind is up')}
      ${btn('tr', 'TR', 'Show order as if Trick Room is up (slowest first)')}
      ${dirty ? '<button type="button" class="link sp-fc-reset" data-spe-fc="reset" title="Back to the field\'s Tailwind / Trick Room">Match field</button>' : ''}
    </div>`;
}
function speLadderHtml(rows, { tr = false, dirty = false } = {}) {
  const sorted = [...rows].sort((a, c) => (tr ? a.spe - c.spe : c.spe - a.spe));
  return `<ol class="sp-ladder">${sorted.map((r) => {
    const changed = dirty && r.speNow != null && Math.round(r.speNow) !== Math.round(r.spe);
    const nums = changed
      ? `<span class="sp-nums" title="Forecast ${Math.round(r.spe)} · now ${Math.round(r.speNow)}"><b>${Math.round(r.spe)}</b><small class="sp-was">${Math.round(r.speNow)}</small></span>`
      : `<b title="${esc(r.tip || '')}">${Math.round(r.spe)}</b>`;
    return `<li class="${r.you ? 'you' : 'them'} ${r.on ? 'lead' : ''} ${r.unseen ? 'unseen' : ''} ${changed ? 'fc-changed' : ''}" title="${esc(r.tip || '')}">${nums}<img src="${r.img}" alt="">${esc(r.name)}${r.on ? '<small>on field</small>' : r.lead ? `<small>${r.you ? 'your lead' : 'likely lead'}</small>` : ''}</li>`;
  }).join('')}</ol>`;
}

function speedCard() {
  const opps = opponents().filter((o) => o.types);
  if (opps.length < 2 || !state.meta) return '';
  const plan = activePlan();
  const mine = (plan ? plan.slots : teamIds()).map(byId).filter(Boolean)
    .map((p) => ({ p, name: p.nickname || p.species, spe: statsFor(p).spe }));
  const ourLeads = plan ? mine.slice(0, 2) : [];
  const ranked = [...opps].sort((a, b) => (b.lead ?? -1) - (a.lead ?? -1));
  const leads = ranked.slice(0, 2);
  const back = ranked.slice(2);
  const spe = (o) => o.speed?.typical ?? null;
  const uses = (move) => opps.map((o) => ({ o, mv: o.support?.find((s) => s.name === move) })).filter((x) => x.mv);
  const ourTailwind = mine.find((m) => buildFor(m.p).moves.includes('Tailwind'));

  const notes = [];
  const known = leads.filter((o) => spe(o));
  if (known.length) {
    const desc = nameList(known.map((o) => `${esc(o.name)} (~${spe(o)})`));
    if (ourLeads.length) {
      const threats = known.map((o) => ({
        o, beats: ourLeads.filter((m) => spe(o) > m.spe), ties: ourLeads.filter((m) => spe(o) === m.spe),
      })).filter((t) => t.beats.length || t.ties.length);
      if (!threats.length) {
        notes.push(`Their likely leads, ${desc}, are slower than both of your leads. You move first without Tailwind, so turn 1 can go to attacking or Protect.`);
      } else {
        const lines = threats.map((t) => [
          t.beats.length ? `${esc(t.o.name)} outspeeds your ${nameList(t.beats.map((m) => esc(m.name)))}` : '',
          t.ties.length ? `${esc(t.o.name)} ties your ${nameList(t.ties.map((m) => esc(m.name)))} (coin flip who goes first)` : '',
        ].filter(Boolean).join('; '));
        const tw = ourTailwind ? ` Tailwind doubles your Speed for 4 turns (${nameList(ourLeads.map((m) => `${esc(m.name)} ${m.spe * 2}`))}).` : '';
        notes.push(`Their likely leads: ${desc}. ${lines.join('; ')}.${tw}`);
      }
    } else {
      notes.push(`Their likely leads: ${desc}.`);
    }
  }
  const mid = [...mine].sort((a, b) => a.spe - b.spe)[Math.floor((mine.length - 1) / 2)]?.spe;
  const rated = opps.filter((o) => spe(o));
  if (mid && rated.length >= 3) {
    const faster = rated.filter((o) => spe(o) > mid).length;
    const pace = faster * 3 >= rated.length * 2 ? 'Fast team' : faster * 3 <= rated.length ? 'Slow team' : 'Mixed speed';
    notes.push(`<b>${pace}:</b> ${faster} of ${rated.length} usually outspeed most of your ${plan ? 'lineup' : 'team'} (Speed ${mid}).${pace === 'Slow team' ? ' Tailwind is rarely worth a turn here.' : pace === 'Fast team' && ourTailwind ? ` ${esc(ourTailwind.name)}'s Tailwind flips that.` : ''}`);
  }
  const usageNote = (move, text) => {
    const list = uses(move);
    if (list.length) notes.push(`<b>${move}:</b> ${nameList(list.map(({ o, mv }) => `${esc(o.name)} (${Math.round(mv.pct)}%)`))}. ${text}`);
  };
  usageNote('Fake Out', 'Only works on its first turn out. Protect whichever of yours they want to stop (usually your Tailwind setter), or keep Whimsicott in the back.');
  const encorer = mine.find((m) => buildFor(m.p).ability === 'Prankster' && buildFor(m.p).moves.includes('Encore'));
  usageNote('Trick Room', `If it goes up, the slowest Pokémon move first for 5 turns. ${encorer ? `${esc(encorer.name)} can undo it: Encore the setter the turn after (Prankster goes first), so it has to use Trick Room again, which ends it. Otherwise hit` : 'Hit'} the setter hard or stall it out with Protect.`);
  usageNote('Tailwind', 'They can double their Speed too. If both sides have it up, the normal Speed order is back.');
  for (const o of opps) {
    const form = FORM_NOTES[o.defAbility];
    if (form) notes.push(`<b>${esc(o.name)} (${esc(o.defAbility)}):</b> ${form}`);
  }

  const fc = speFcState(null);
  const dirty = !!(state.speFc && (fc.tw || fc.ttw || fc.tr));
  const ladder = [
    ...opps.filter((o) => spe(o)).map((o) => {
      const base = spe(o);
      return {
        spe: base * (fc.ttw ? 2 : 1), speNow: base, name: o.name, img: o.sprite,
        you: false, lead: leads.includes(o), tip: speedTip(o),
      };
    }),
    ...mine.map((m) => ({
      spe: m.spe * (fc.tw ? 2 : 1), speNow: m.spe, name: m.name, img: sprite(formFor(m.p).spriteId),
      you: true, lead: ourLeads.includes(m), tip: 'Your current build',
    })),
  ];
  const monRow = (o) => `<span class="sp-mon" title="Leads ${o.lead ?? '?'}% of its games${o.speed ? ` · Spe ~${spe(o)}` : ''}"><img src="${o.sprite}" alt="">${esc(o.name)}<small>${o.lead != null ? `${o.lead}%` : '?'}</small></span>`;
  return `
    <section class="card speed-card">
      <h3>Leads and speed</h3>
      <div class="sp-cols">
        <div>
          <div class="sp-group"><span class="sp-label">Likely leads</span>${leads.map(monRow).join('')}</div>
          ${back.length ? `<div class="sp-group"><span class="sp-label">Likely back</span>${back.map(monRow).join('')}</div>` : ''}
          <ul class="sp-notes">${notes.map((n) => `<li>${n}</li>`).join('')}</ul>
        </div>
        <div class="sp-ladder-wrap">
          ${speFcTogglesHtml(null)}
          <h4 class="sp-ladder-title">${dirty ? 'Speed forecast' : 'Speed'}${fc.tr ? ' <span class="muted">Trick Room: slowest first</span>' : ''}</h4>
          ${speLadderHtml(ladder, { tr: fc.tr, dirty })}
        </div>
      </div>
      <p class="hint">Leads: how often each one starts when it's on a team (Smogon ${metaMonth()}, about 33% is average), so it's a guess, not a read. Their Speed is the middle value players run at level 50 (hover for the range; a Mega counts if most players use it). Yours comes from your current builds${plan ? `, with ${esc(plan.title || 'the picked lineup')}'s first two as your leads` : '; pick a lineup to compare leads'}. Forecast toggles only change this ladder.</p>
    </section>`;
}

function matchupCard() {
  const plan = activePlan();
  const opps = opponents().filter((o) => o.attacks);
  if (!plan || !opps.length) return '';
  const lineup = plan.slots.map(byId).filter(Boolean);
  const auto = autoWeather(lineup, opps);
  const kind = weatherFor(lineup, opps);
  const w = WEATHER[kind];
  const cls = (m, good) => (m === null || m === undefined || m === 1 ? 'mu-n' : (m > 1) === good ? 'mu-g' : 'mu-b');
  const wMark = (move, defTypes, ability, m) => (w && hitMult(move, defTypes, ability, null) !== m ? `<i class="mu-w" title="Changed by ${w.label.toLowerCase()}">${w.icon}</i>` : '');
  const rows = opps.map((o) => `
    <tr>
      <th><div class="mu-opp"><img src="${o.sprite}" alt=""><span>${esc(o.name)}${o.mega ? '<small>as Mega</small>' : ''}</span></div></th>
      ${lineup.map((p) => {
        const you = bestHitOn(p, o, kind);
        const them = bestThreat(o, p, kind);
        const tm = them?.m;
        return `<td>
          <div class="mu-pair"><span class="mu-you ${cls(you?.m, true)}" title="${esc(p.species)}'s best move vs ${esc(o.name)}: ${esc(you?.mv.name ?? '—')}">${multLabel(you?.m)}${you ? wMark(you.mv, o.defTypes, o.defAbility, you.m) : ''}</span><span class="mu-them ${cls(tm, false)}" title="${esc(o.name)}'s best common attack vs ${esc(p.species)}: ${esc(them?.a.name ?? '—')}">${multLabel(tm)}${them ? wMark(them.a, defTypesOf(p), activeAbility(p), tm) : ''}</span></div>
          <small class="mu-move">${tm >= 1.5 ? esc(them.a.name) : '&nbsp;'}</small>
        </td>`;
      }).join('')}
    </tr>`).join('');
  const wLabel = (k) => (k ? `${WEATHER[k].icon} ${WEATHER[k].label}` : 'No weather');
  const option = (val, label) => `<option value="${val}" ${state.weather === val ? 'selected' : ''}>${label}</option>`;
  const clash = state.weather === 'auto' && auto.theirs && auto.ours && auto.theirs !== auto.ours
    ? `<p class="hint mu-clash">Your lineup sets ${WEATHER[auto.ours].label.toLowerCase()} too. Only one weather is up at a time: when both setters lead, the slower one's goes up last and stays; later, whoever switches in last wins. Switch the weather above to see the grid under ${WEATHER[auto.ours].label.toLowerCase()}.</p>` : '';
  const maybe = auto.maybe && auto.maybe.setter.kind !== kind
    ? `<p class="hint mu-clash">${esc(auto.maybe.name)} may set ${WEATHER[auto.maybe.setter.kind].label.toLowerCase()} with ${esc(auto.maybe.setter.by)} (${Math.round(auto.maybe.setter.pct)}% run it). Pick ${wLabel(auto.maybe.setter.kind)} above to see that case.</p>` : '';
  return `
    <section class="card mu-card">
      <div class="mu-head">
        <h3>${esc(plan.title || 'Lineup')} vs their team</h3>
        <div class="weather-pick">
          <span>${wLabel(kind)}</span>
          <small class="muted">${state.weather === 'auto' ? (auto.source ? `from ${esc(auto.source)}` : 'nobody sets weather') : 'set by you'}</small>
          <select data-key="weather" title="Weather used for this grid">
            ${option('auto', `Auto (${wLabel(auto.kind)})`)}${option('none', 'No weather')}
            ${Object.keys(WEATHER).map((k) => option(k, wLabel(k))).join('')}
          </select>
        </div>
      </div>
      ${clash}${maybe}
      <div class="table-scroll">
        <table class="mu">
          <thead><tr><th></th>${lineup.map((p) => `<th><img src="${sprite(formFor(p).spriteId)}" alt="" title="${esc(p.species)}"><span>${esc(p.nickname || p.species)}</span></th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="hint"><span class="mu-you mu-g">2×</span> your best move against them · <span class="mu-them mu-b">2×</span> their best common attack against you (named when it's super-effective). Their attacks come from the usage stats: top-4 moves plus any attack at least 1 in 5 run (1 in 10 for same-type). A Mega that more than half of players use counts with its Mega typing and ability. Weather (icon next to a number) is included: sun and rain make Fire/Water 1.5× or ½, sand makes Rock types take ⅔ from special moves, snow makes Ice types take ⅔ from physical moves, and Weather Ball takes the weather's type.</p>
    </section>`;
}

// ---------- battle page ----------

function newBattle() {
  return {
    step: 'preview', leads: [], seen: [], field: { you: [], them: [] }, fainted: [], hp: {}, maxHp: {}, status: {}, turn: 1, log: [],
    tailwind: 0, theirTailwind: 0, trickRoom: 0, weather: null, terrain: null, mega: [], snapshots: [], result: null, note: '',
    lineup: [], picks: [], nicknames: {}, abilities: {}, boosts: {},
  };
}

const PROTECTS = new Set(['Protect', 'Detect', 'Spiky Shield', "King's Shield", 'Baneful Bunker', 'Silk Trap', 'Burning Bulwark']);
const FIRST_TURN = new Set(['Fake Out', 'First Impression']);
const PIVOTS = new Set(['U-turn', 'Flip Turn', 'Volt Switch', 'Parting Shot', 'Teleport', 'Baton Pass', 'Shed Tail', 'Chilly Reception']);
// Moves that drag their target out and a random teammate in.
const PHAZES = new Set(['Dragon Tail', 'Circle Throw', 'Roar', 'Whirlwind']);
const BATTLE_STEPS = [['preview', 'Team preview'], ['pick', 'Pick your four'], ['play', 'Battle'], ['done', 'Result']];
const SUPPORT_MOVES = ['Fake Out', 'Protect', 'Detect', 'Wide Guard', 'Rage Powder', 'Follow Me', 'Tailwind', 'Trick Room', 'Icy Wind', 'Electroweb', 'Spore', 'Will-O-Wisp', 'Parting Shot', 'Perish Song', 'Encore', 'Yawn', 'Sunny Day', 'Rain Dance'];
// Moves that hit themselves, their side or the whole field: the turn log doesn't ask for a target.
const NO_TARGET = new Set([
  'Protect', 'Detect', 'Spiky Shield', "King's Shield", 'Baneful Bunker', 'Silk Trap', 'Burning Bulwark', 'Endure', 'Tailwind', 'Trick Room',
  'Wide Guard', 'Quick Guard', 'Follow Me', 'Rage Powder', 'Sunny Day', 'Rain Dance', 'Sandstorm', 'Snowscape', 'Dragon Dance', 'Swords Dance',
  'Nasty Plot', 'Calm Mind', 'Bulk Up', 'Quiver Dance', 'Shell Smash', 'Belly Drum', 'Substitute', 'Reflect', 'Light Screen', 'Aurora Veil',
  'Roost', 'Recover', 'Slack Off', 'Shore Up', 'Synthesis', 'Moonlight', 'Morning Sun', 'Haze', 'Perish Song', 'Agility', 'Iron Defense',
  'Coil', 'Victory Dance', 'Life Dew', 'Coaching', 'Helping Hand', 'Ally Switch',
]);
// Field effects: battle key -> [label, turns it lasts, counting the turn it goes up].
const EFFECTS = { tailwind: ['Your Tailwind', 4], theirTailwind: ['Their Tailwind', 4], trickRoom: ['Trick Room', 5] };
const WEATHER_TURNS = 5;
const TERRAIN_TURNS = 5;
const STATUSES = { brn: 'Burned', par: 'Paralyzed', psn: 'Poisoned', tox: 'Badly poisoned', slp: 'Asleep', frz: 'Frozen' };

const hpOf = (tag) => state.data.battle.hp[tag] ?? 100;
const round2 = (n) => Math.round(n * 100) / 100;
const monSprite = (p) => sprite(formFor(p).spriteId);

// One Mega per side per battle. Marked: Mega. Another one of theirs Mega Evolved, or it already moved unmarked: its normal form.
// Otherwise null (guess from usage).
function megaForm(b, tag) {
  if (b.mega.includes(tag)) return 'mega';
  const side = tag.slice(0, tag.indexOf(':') + 1);
  if (b.mega.some((t) => t.startsWith(side))) return 'base';
  return b.log.some((e) => e.by === tag && !e.planned) ? 'base' : null;
}

function markMega(b, tag, on = !b.mega.includes(tag)) {
  const side = tag.slice(0, tag.indexOf(':') + 1);
  b.mega = b.mega.filter((t) => !t.startsWith(side));
  if (!on) return;
  b.mega.push(tag);
  const ctx = battleCtx();
  setField(b, [...ctx.opps, ...ctx.mine].find((x) => x.tag === tag));
}

// A weather or terrain setter came in (or Mega Evolved into one).
function setField(b, x) {
  if (x?.f?.weather && b.weather?.kind !== x.f.weather) b.weather = { kind: x.f.weather, turns: WEATHER_TURNS };
  if (x?.f?.terrain && b.terrain?.kind !== x.f.terrain) b.terrain = { kind: x.f.terrain, turns: TERRAIN_TURNS };
}

function battleCtx() {
  const b = state.data.battle;
  const plan = activePlan();
  // The four we brought: the ones the camera saw come out (b.lineup) or picked at team preview (b.picks), then the
  // rest of the picked plan.
  const shown = [...new Set([...(b.lineup ?? []), ...(b.picks ?? [])])];
  const lineup = [...shown, ...(plan?.slots ?? []).filter((id) => id && !shown.includes(id))].slice(0, 4).map(byId).filter(Boolean);
  // Once the battle is on, the weather is whatever is up on the field.
  const live = b.step === 'play' || b.step === 'done';
  const opps = state.data.opponent.map((key) => {
    const tag = `them:${key}`;
    const info = oppInfo(key, live ? megaForm(b, tag) : null);
    if (live) info.zero = !hasSwitched(b, tag);
    let f = info.meta ? theirFighter(info) : null;
    // An ability the game has shown replaces the guess.
    const shown = live ? b.abilities?.[tag] : null;
    if (f && shown && f.ability !== shown) {
      f = { ...f, ability: shown, endure: f.item === 'Focus Sash' || shown === 'Sturdy', weather: WEATHER_ABILITIES[shown] ?? null, terrain: TERRAIN_ABILITIES[shown] ?? null };
    }
    const revealed = [...new Set(b.log.filter((e) => e.by === tag).map((e) => e.move))];
    f = withRevealed(f, info, revealed);
    if (live && f?.ability === 'Unburden' && itemUsedUp(b, key)) f = { ...f, item: null, unburden: true, stats: { ...f.stats, spe: f.stats.spe * 2 } };
    return { key, tag, info, base: f, f: withBoosts(withStatus(f, b.status[tag]), live ? b.boosts?.[tag] ?? {} : null), revealed };
  });
  const infos = opps.map((o) => o.info).filter((o) => o.attacks);
  const fixed = state.weather !== 'auto';
  const weather = fixed ? weatherFor(lineup, infos) : autoWeather(lineup, infos).theirs ?? null;
  const ctx = {
    b, plan, lineup, opps, wctx: live ? { fixed: true, weather: b.weather?.kind ?? null } : { fixed, weather }, terrain: live ? b.terrain?.kind ?? null : null,
    mine: lineup.map((p) => {
      const tag = `you:${p.id}`;
      const form = live ? megaForm(b, tag) : null;
      const base = ourFighter(p, form);
      return { p, tag, mega: ourMega(p, form), base, f: withBoosts(withStatus(base, b.status[tag], b.maxHp[tag]), live ? b.boosts?.[tag] ?? {} : null) };
    }),
    tw: b.tailwind > 0, ttw: b.theirTailwind > 0, tr: b.trickRoom > 0,
    speedNotes: [],
  };
  if (live) learnSpeed(ctx);
  for (const o of opps.filter((x) => x.f?.unburden)) {
    ctx.speedNotes.push({ text: `<b>${esc(o.f.name)}</b>'s Unburden: its item is likely used up (a terrain seed once terrain went up, or a White Herb after its own stat drop), so its Speed is doubled to ${Math.round(speedOf(o.f))}.` });
  }
  return ctx;
}

// Moves that lower the user's own stats (a White Herb undoes it and is gone).
const SELF_DROP = new Set([
  'Close Combat', 'Superpower', 'Draco Meteor', 'Leaf Storm', 'Overheat', 'Fleur Cannon', 'Psycho Boost', 'Make It Rain',
  'Armor Cannon', 'Headlong Rush', 'Hammer Arm', 'Ice Hammer', 'V-create', 'Dragon Ascent', 'Clanging Scales', 'Spin Out',
]);
// Has their Pokémon likely used up its item? A terrain seed goes as soon as terrain is up while it's out; a White Herb
// after a move that drops its own stats.
function itemUsedUp(b, key) {
  const tag = `them:${key}`;
  const outIn = (s) => s?.terrain && s.field?.them?.includes(key);
  return outIn(b) || (b.snapshots ?? []).some(outIn) || b.log.some((e) => e.by === tag && !e.planned && SELF_DROP.has(e.move));
}

// Their Speed from the turn order so far: one of theirs that moved before one of ours it shouldn't outspeed (same
// priority) is at least that fast, and one that moved after one of ours it should outspeed is at most that fast.
// Turns where a Speed-changing move came first, a status or Mega Evolution changed, or a weather/item Speed ability
// is around are skipped. The rest replace their usual Speed stat for the advice.
function learnSpeed(ctx) {
  const b = ctx.b;
  const megaNow = new Set(b.mega ?? []);
  const bounds = {};
  for (const snap of b.snapshots ?? []) {
    const t = snap.turn;
    const entries = b.log.filter((e) => e.turn === t && !e.planned);
    if (!entries.length) continue;
    const after = (b.snapshots ?? []).find((s) => s.turn === t + 1) ?? b;
    const megaThen = new Set(after.mega ?? b.mega ?? []);
    const steady = (tag) => megaThen.has(tag) === megaNow.has(tag) && (snap.status?.[tag] ?? null) === (after.status?.[tag] ?? null);
    const asThen = (x) => withBoosts(withStatus(x.base, snap.status?.[x.tag]), snap.boosts?.[x.tag] ?? {});
    const at = entries.map((e) => {
      const x = ctx.mine.find((m) => m.tag === e.by) ?? ctx.opps.find((o) => o.tag === e.by);
      const move = x?.base ? moveOf(ctx, e.by, e.move) : null;
      return move && steady(e.by) && !SPEED_ABILITIES.has(x.base.ability) ? { e, x, move, mine: e.by.startsWith('you:') } : null;
    });
    const sctx = { tailwind: snap.tailwind > 0, theirTailwind: snap.theirTailwind > 0, trickRoom: snap.trickRoom > 0, terrain: snap.terrain?.kind ?? null };
    for (let j = 0; j < entries.length; j++) {
      for (let i = 0; i < j; i++) {
        const [a, c] = [at[i], at[j]];
        if (!a || !c || a.mine === c.mine) continue;
        const [them, us] = a.mine ? [c, a] : [a, c];
        const bound = speedBound({ mon: asThen(them.x), move: them.move }, { mon: asThen(us.x), move: us.move }, them.x.base.stats.spe, !a.mine, sctx);
        if (!bound) continue;
        const k = (bounds[them.x.tag] ??= { min: 0, max: Infinity, why: {} });
        if (bound.min > k.min) Object.assign(k, { min: bound.min }, { why: { ...k.why, min: { turn: t, us: us.x.f.name } } });
        if (bound.max < k.max) Object.assign(k, { max: bound.max }, { why: { ...k.why, max: { turn: t, us: us.x.f.name } } });
      }
      if (changesSpeed(entries[j].move)) break;
    }
  }
  for (const o of ctx.opps) {
    const k = bounds[o.tag];
    if (!k || !o.base || k.min > k.max) continue;
    const usual = o.base.stats.spe;
    const spe = Math.max(k.min, Math.min(k.max, usual));
    if (spe === usual) continue;
    const base = { ...o.base, stats: { ...o.base.stats, spe } };
    o.base = base;
    o.f = withBoosts(withStatus(base, b.status[o.tag]), b.boosts?.[o.tag] ?? {});
    const w = spe > usual ? k.why.min : k.why.max;
    const scarf = spe > usual && o.info.speed?.fast && spe > o.info.speed.fast ? ` (faster than most players run it, ~${o.info.speed.fast} at most: max Speed or a Choice Scarf)` : '';
    ctx.speedNotes.push({
      turn: w.turn,
      text: `<b>${esc(o.f.name)}</b> moved ${spe > usual ? 'before' : 'after'} your ${esc(w.us)} on turn ${w.turn}, so its Speed is counted as ${spe > usual ? 'at least' : 'at most'} ${spe} from here on, not ${usual}${scarf}.`,
    });
  }
}

const maxHpOf = (ctx, tag) => ctx.mine.find((m) => m.tag === tag)?.f.stats.hp ?? null;
const rawHp = (ctx, tag, pct = hpOf(tag)) => Math.round((pct * maxHpOf(ctx, tag)) / 100);
// Ours as real HP (always visible in game), theirs as %.
const hpShort = (ctx, tag, pct = hpOf(tag)) => (maxHpOf(ctx, tag) ? `${rawHp(ctx, tag, pct)} HP` : `${Math.round(pct)}%`);

// The slowest weather (or terrain) setter on the field goes last, so its weather is the one that stays.
function leadWeather(ctx, b, key = 'weather') {
  const on = [
    ...b.field.you.map((id) => ctx.mine.find((m) => m.p.id === id)),
    ...b.field.them.map((k) => ctx.opps.find((o) => o.key === k)),
  ].filter((x) => x?.f?.[key]);
  if (!on.length) return null;
  const last = on.sort((a, c) => speedOf(c.f) - speedOf(a.f)).at(-1);
  return { kind: last.f[key], turns: key === 'weather' ? WEATHER_TURNS : TERRAIN_TURNS };
}

const duelCtx = (ctx, m, o) => ({
  weather: duelWeather(m.f, o.f, ctx.wctx), terrain: ctx.terrain, tailwind: ctx.tw, theirTailwind: ctx.ttw, trickRoom: ctx.tr, ourHp: hpOf(m.tag), theirHp: hpOf(o.tag),
});
const ourSpe = (ctx, m) => speedOf(m.f, ctx.tw);
const theirSpe = (ctx, o) => speedOf(o.f, ctx.ttw);
const goesFirst = (ctx, a, b) => (ctx.tr ? a < b : a > b);
const fighterOf = (ctx, tag) => (ctx.mine.find((m) => m.tag === tag) ?? ctx.opps.find((o) => o.tag === tag))?.f ?? null;
// Ours always; theirs once the game has shown it (an ability popup).
const abilityKnown = (ctx, tag) => tag.startsWith('you:') || !!ctx.b.abilities?.[tag];
const tagName = (ctx, tag) => ctx.mine.find((m) => m.tag === tag)?.f.name ?? ctx.opps.find((o) => o.tag === tag)?.info.name ?? tag.split(':').slice(1).join(':');

function moveOf(ctx, tag, name) {
  const m = ctx.mine.find((x) => x.tag === tag);
  if (m) return m.f.moves.find((mv) => mv.name === name) ?? null;
  const o = ctx.opps.find((x) => x.tag === tag);
  const known = o?.f?.moves.find((mv) => mv.name === name);
  if (known) return known;
  const raw = o?.info.meta?.moves.find((mv) => mv.name === name);
  return raw ? metaMove(raw) : apiMove(name);
}

const UNTARGETED = new Set(['user', 'users-field', 'user-and-allies', 'all-allies', 'opponents-field', 'entire-field', 'all-pokemon']);

// A move outside the usage stats, from PokéAPI (null until it has loaded).
function apiMove(name) {
  const l = ready(lookup('move', name));
  if (!l) return null;
  return { name, type: l.type, cls: l.cls, power: l.power, priority: l.priority ?? 0, spread: SPREAD_TARGETS.includes(l.target), ally: l.target === 'all-other-pokemon', target: l.target, pct: 0 };
}

const needsTarget = (ctx, e) => {
  const mv = moveOf(ctx, e.by, e.move);
  const target = mv?.target ?? (mv?.cls === 'status' ? ready(lookup('move', e.move))?.target : null);
  return !NO_TARGET.has(e.move) && !mv?.spread && !UNTARGETED.has(target);
};

function battlePage() {
  if (state.btReplay) return replayPage(state.btReplay);
  const b = state.data.battle;
  const ctx = battleCtx();
  const step = BATTLE_STEPS.some(([k]) => k === b.step) ? b.step : 'preview';
  const idx = BATTLE_STEPS.findIndex(([k]) => k === step);
  const body = { preview: stepPreview, pick: stepPick, play: stepPlay, done: stepDone }[step];
  return `
    <div class="page-head">
      <div><h2>Battle</h2><p class="muted">Their team, your four, then the battle turn by turn as the camera reads it.</p></div>
      <span class="step-end">
        ${state.camera.live
          ? '<button class="small cam-live" data-action="cam-open" title="The camera is reading the TV (its tab shows a mini preview while you\'re elsewhere). Click to go to it.">● Camera live</button>'
          : '<button class="small" data-action="cam-open" title="Open the camera page and start the camera">Camera off · start it</button>'}
        ${state.btHistory?.length ? `<button class="small" data-action="undo-battle" title="Undo the last change (Ctrl/⌘+Z)">↶ Undo</button>` : ''}
        ${step !== 'preview' || state.data.opponent.length ? '<button class="small" data-action="reset-battle">New battle</button>' : ''}
      </span>
    </div>
    <ol class="steps">${BATTLE_STEPS.map(([k, label], i) => `<li><button class="${k === step ? 'on' : i < idx ? 'done' : ''}" data-battle-step="${k}"><b>${i + 1}</b>${label}</button></li>`).join('')}</ol>
    ${doubtBox()}
    ${step === 'play' ? '' : nickAsk()}
    ${body(ctx)}`;
}

// A saved battle, turn by turn, on the live layout. The camera keeps logging the battle going on meanwhile.
function replayPage({ from, turn }) {
  const r = state.data.battles[from];
  const head = r ? `${r.result === 'win' ? `Win${r.score ? ` ${r.score}` : ''}` : r.result === 'loss' ? 'Loss' : 'No result'} · ${esc(r.date)} vs ${(r.opponent ?? []).map(esc).join(', ')}${r.plan ? ` · ${esc(r.plan)}` : ''}` : '';
  return `
    <div class="page-head">
      <div><h2>Battle replay</h2><p class="muted">${head}</p></div>
      <span class="step-end">
        ${state.camera.live ? '<small class="cam-live">● Camera live: still logging the battle going on</small>' : ''}
        <button class="small" data-bt-replay="">Close the replay</button>
      </span>
    </div>
    ${r?.note ? `<p class="replay-note">${esc(r.note)}</p>` : ''}
    ${replayView(from, turn)}`;
}

const stepNav = (back, next, label, disabled = false) => `
  <div class="step-nav">
    ${back ? `<button data-battle-step="${back}">← Back</button>` : '<span></span>'}
    ${next ? `<button class="primary" data-battle-step="${next}" ${disabled ? 'disabled' : ''}>${label} →</button>` : ''}
  </div>`;

function stepPreview(ctx) {
  return `${opponentCard()}${coreTips(ctx, { compact: true })}${speedCard()}${stepNav(null, 'pick', 'Pick your four', !ctx.opps.length)}${battleHistory()}`;
}

// Known opponent pairs on their six (public/cores.js): what the pair does and how to play into it.
function coreTips(ctx, { compact = false } = {}) {
  const found = matchCores(state.data.opponent, ctx.b.leads);
  if (!found.length) return '';
  const card = (c) => `
    <div class="core-tip ${c.leadMatch ? 'lead' : ''}">
      <div class="core-tip-head"><b>${esc(c.names.join(' + '))}</b> <span class="muted">${esc(c.label)}${c.leadMatch ? ' · they led it' : ''}</span></div>
      ${compact ? '' : `<p class="core-tip-about">${esc(c.about)}</p>`}
      <p class="core-tip-play">${esc(c.tip)}</p>
    </div>`;
  return `<section class="card core-tips"><h4>Their common ${found.length > 1 ? 'pairs' : 'pair'}</h4>${found.map(card).join('')}</section>`;
}

// What this four does against the team you're facing: who takes whom, what's left open, how the leads match up.
function fitSummary(fit) {
  const takes = new Map();
  for (const r of fit.rows) {
    const a = r.answers[0];
    if (a) takes.set(a.p.name, [...(takes.get(a.p.name) ?? []), r.o.name]);
  }
  const names = (status) => fit.rows.filter((r) => r.status === status).map((r) => r.o.name);
  const parts = [...takes].map(([p, os]) => `${p} takes ${nameList(os)}`);
  const only = new Map();
  for (const r of fit.rows.filter((x) => x.answers.length === 1)) only.set(r.answers[0].p.name, [...(only.get(r.answers[0].p.name) ?? []), r.o.name]);
  parts.push(...[...only].map(([p, os]) => `only ${p} beats ${nameList(os)}`));
  if (names('tailwind').length) parts.push(`${nameList(names('tailwind'))} only with Tailwind up`);
  if (names('open').length) parts.push(`nothing here beats ${nameList(names('open'))}`);
  const both = fit.leads.filter((l) => l.beatsBoth).map((l) => l.o.name);
  const met = fit.leads.filter((l) => l.by.length).map((l) => l.o.name);
  if (both.length) parts.push(`${nameList(both)} beat${both.length > 1 ? '' : 's'} both your leads`);
  else if (fit.leads.length && met.length === fit.leads.length) parts.push(`your leads handle their likely leads, ${nameList(met)}`);
  if (fit.trickRoom.length) {
    const open = fit.rows.filter((r) => r.tr.status === 'open').map((r) => r.o.name);
    parts.push(open.length ? `under Trick Room, nothing beats ${nameList(open)}` : 'holds up under Trick Room');
  }
  const text = parts.join('; ');
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : '';
}

const REDIRECTS = ['Follow Me', 'Rage Powder'];

// % of its players that run Trick Room (an opponent info from oppInfo).
const trPctOf = (o) => o.meta?.moves.find((mv) => mv.name === 'Trick Room')?.pct ?? 0;

// Their Trick Room setters, said up front so a slow-looking team isn't mistaken for just slow.
function trickRoomBanner(infos) {
  const setters = infos.filter((o) => trPctOf(o) >= 10).sort((a, c) => trPctOf(c) - trPctOf(a));
  if (!setters.length) return '';
  const list = nameList(setters.map((o) => `<b>${esc(o.name)}</b> (${Math.round(trPctOf(o))}% run it)`));
  return `<div class="tr-banner"><b>⏳ Trick Room on their team:</b> ${list}. If it goes up, the slowest move first for 5 turns and your Tailwind only makes yours slower. Each card's “Trick Room” chip says what's left open under it.</div>`;
}

// Battle pick: recommend the best-scoring chip up front; matrix rows stay as alternates.
// A missing attack can flip the winner. Resolve every candidate before ranking any of them.
function moveWait(plans) {
  if (!state.meta) return state.metaFailed ? 'Matchup data unavailable. Reload to try again.' : 'Loading matchup data…';
  const ids = new Set(plans.flatMap((p) => p.slots));
  const names = new Set([...ids].map(byId).filter(Boolean).flatMap((p) => buildFor(p).moves));
  const missing = [...names].filter((n) => n && !localMoves.has(n) && !apiMove(n));
  if (!missing.length) return '';
  const failed = missing.filter((n) => lookup('move', n) === null);
  return failed.length ? `Move data unavailable for ${nameList(failed)}. Check the move names or reconnect and reload.`
    : `Loading moves for all lineups… ${nameList(missing)}`;
}

function stepPick(ctx) {
  const infos = ctx.opps.map((o) => o.info).filter((o) => o.attacks);
  const cols = matchupTagsFor(infos);
  const plans = allPlans();
  const wait = moveWait(plans);
  if (wait && ctx.opps.length) return `<section class="card" role="status">${esc(wait)}</section>${stepNav('preview', 'play', 'Start with selected four', !activePlan())}`;
  const fits = plans.map((p) => (infos.length ? planFit(p, infos) : null));
  const ranked = rankPlans(fits);
  const best = ranked[0] != null ? plans[ranked[0]] : null;
  const bestFit = best && ranked[0] != null ? fits[ranked[0]] : null;
  const fitOf = (pace, vs, i) => {
    const idx = plans.findIndex((p) => p.pace === pace && p.vs === vs && p.pickIndex === i);
    return idx >= 0 ? fits[idx] : null;
  };
  const isBest = (pace, vs, i) => best && best.pace === pace && best.vs === vs && best.pickIndex === i;

  const sections = cols.map((vs) => {
    const cells = MATRIX_PACE_ORDER.map((pace) => {
      const entries = orderCellPicks(pace, vs, { fitOf });
      if (!entries.length) return '';
      // Battle pick: top 2 per pace cell — the rest live on Team overview.
      const top = entries.slice(0, 2);
      return `
        <div class="mx-battle-cell">
          <div class="mx-battle-col" title="${esc(PLAN_PACE[pace]?.tip || '')}">${esc(PLAN_PACE[pace]?.label || pace)}</div>
          ${renderChipList(top, { selectable: true, isBest, named: true })}
        </div>`;
    }).filter(Boolean);
    if (!cells.length) return '';
    const tag = MATRIX_VS[vs];
    const title = `<span title="${esc(tag?.tip || '')}">${esc(vsLabel(vs))}</span>`;
    return `<section class="mx-battle-row"><h4>${title}</h4><div class="mx-battle-cells">${cells.join('')}</div></section>`;
  }).filter(Boolean).join('');

  const ap = activePlan();
  const apFit = ap && infos.length ? planFit(ap, infos) : null;
  const show = ap || best;
  const showFit = ap ? apFit : bestFit;
  const selectedBest = !!(ap && best && isBest(ap.pace, ap.vs, ap.pickIndex));
  const recommended = best ? pickRecommendCard(best, bestFit, { selected: selectedBest }) : '';

  return `
    <div class="page-head sub">
      <h3>Pick your four <span class="muted">best fit first · first two lead</span></h3>
      <a data-page="team">Edit matrix on Team overview</a>
    </div>
    ${trickRoomBanner(infos)}
    ${coreTips(ctx)}
    ${ctx.b.picks?.length ? `<p class="hint">The camera saw you bring ${nameList(ctx.b.picks.map((id) => esc(byId(id)?.species ?? id)))}.</p>` : ''}
    ${infos.length ? recommended : '<p class="hint">Add their team in step 1 to rank these.</p>'}
    ${ap && best && !selectedBest
      ? `<p class="pick-alt-note">You selected <b>${esc(ap.title)}</b> instead of the top-scored chip.</p>` : ''}
    ${showFit ? `<details class="card four-why" data-details-key="four-why"${state.detailsOpen['four-why'] ? ' open' : ''}><summary>Matchup detail · ${esc(show.title || 'this lineup')}</summary>${fitWhy(showFit)}</details>` : ''}
    ${sections ? `<details class="card pick-alts" data-details-key="pick-alts"${state.detailsOpen['pick-alts'] ? ' open' : ''}><summary>Other matrix chips <span class="muted">by matchup · Neutral / Anti-TW / Anti-TR</span></summary>${sections}</details>` : '<div class="card muted">No matrix picks yet — add them on Team overview.</div>'}
    ${matchupCard()}
    ${stepNav('preview', 'play', ap ? 'Start the battle' : (best ? 'Bring recommended' : 'Start the battle'), !(ap || best))}`;
}

// Stone holders on this four, and which one the fit score Megad (one Mega per battle).
function planMegaPick(plan, fit = null) {
  const holders = (plan?.slots ?? []).map(byId).filter((p) => p && ourMega(p));
  if (!holders.length) return null;
  const chosen = (fit?.megaId && holders.find((p) => p.id === fit.megaId)) || holders[0];
  const rest = holders.filter((p) => p.id !== chosen.id);
  return { chosen, rest, holders };
}

function pickRecommendCard(plan, fit, { selected = false } = {}) {
  if (!plan) return '';
  const tone = fit ? oppFitTone(fit) : null;
  const leads = [0, 1].map((j) => byId(plan.slots[j])).filter(Boolean);
  const back = [2, 3].map((j) => byId(plan.slots[j])).filter(Boolean);
  const megaPick = planMegaPick(plan, fit);
  const mon = (p, lead) => {
    const asMega = megaPick?.chosen?.id === p.id;
    const mega = asMega ? megaOf(p) : null;
    const src = mega
      ? sprite(mega.spriteId ?? p.dexId)
      : (p.dexId ? sprite(p.dexId) : '');
    const label = asMega ? `Mega ${p.nickname || p.species}` : (p.nickname || p.species);
    return `<div class="pick-rec-mon ${asMega ? 'mega' : ''}" title="${esc(label)}${lead ? ' (lead)' : ''}">
      ${src ? `<img src="${src}" alt="">` : '<span class="noimg">?</span>'}
      <span>${asMega ? `<span class="mega-spark">✦</span> ` : ''}${esc(asMega ? `Mega ${p.nickname || p.species}` : (p.nickname || p.species))}</span>
    </div>`;
  };
  const beats = fit ? `Beats <b>${fit.answered}/${fit.rows.length}</b>${fit.open ? ` · open ${fit.open}` : ''} · score ${fit.score.toFixed(1)}` : '';
  const why = fit && fitSummary(fit) ? `<p class="pick-rec-why">${esc(fitSummary(fit))}</p>` : '';
  const megaLine = megaPick
    ? `<p class="pick-rec-mega"><span class="mega-spark">✦</span> <b>Mega ${esc(megaPick.chosen.nickname || megaPick.chosen.species)}</b>${
      megaPick.rest.length
        ? ` — not ${esc(nameList(megaPick.rest.map((p) => p.nickname || p.species)))} (one Mega per battle; score used this one)`
        : ''
    }</p>`
    : '';
  const pace = PLAN_PACE[plan.pace];
  const tags = [
    pace ? `<span class="plan-tag pace-${plan.pace}">${esc(pace.label)}</span>` : '',
    plan.vs && plan.vs !== 'general' ? `<span class="plan-tag vs">${esc(vsLabel(plan.vs))}</span>` : '',
    ...(stratById(plan.stratId)?.tags || []).includes('fo') ? ['<span class="plan-tag">FO</span>'] : [],
    megaPick ? `<span class="plan-tag mega">✦ Mega ${esc(megaPick.chosen.nickname || megaPick.chosen.species)}</span>` : '',
  ].filter(Boolean).join('');
  return `
    <section class="card pick-rec ${selected ? 'on' : ''} ${tone?.tone ? `mx-${tone.tone}` : ''}">
      <div class="pick-rec-head">
        <span class="pick-rec-badge">${selected ? 'Selected' : 'Bring this'}</span>
        <h3>${esc(plan.lineupName || 'Lineup')}${plan.stratName ? ` · ${esc(plan.stratName)}` : ''}</h3>
        <div class="pick-rec-tags">${tags}</div>
      </div>
      <div class="pick-rec-line">
        <div class="pick-rec-group"><small>Lead</small><div class="pick-rec-pair">${leads.map((p) => mon(p, true)).join('')}</div></div>
        <div class="pick-rec-group"><small>Back</small><div class="pick-rec-pair">${back.map((p) => mon(p, false)).join('')}</div></div>
      </div>
      ${megaLine}
      ${beats ? `<p class="pick-rec-score">${beats}</p>` : ''}
      ${why}
      ${plan.turn1 ? `<p class="pick-rec-t1"><b>Turn 1:</b> ${esc(plan.turn1)}</p>` : ''}
      <div class="pick-rec-actions">
        <button type="button" class="primary" data-pick-go data-pick-pace="${esc(plan.pace)}" data-pick-vs="${esc(plan.vs)}" data-pick-i="${plan.pickIndex}">
          ${selected ? 'Start battle →' : 'Bring this four →'}
        </button>
        <button type="button" class="small" data-pick-pop="${esc(plan.pace)}|${esc(plan.vs)}|${plan.pickIndex}">Details</button>
      </div>
    </section>`;
}

// m's attacks as pairPlan options against the foes still up: its damage to each, and a cost when it also hits our
// partner (allyHit(m, mv) → { p, pct } or null). Fake Out and the like only on its first turn out.
function attackOptions(ctx, m, foesUp, { moves = m.f.moves, firstOut = false, allyHit = () => null } = {}) {
  return moves.filter((mv) => mv.cls !== 'status' && (!FIRST_TURN.has(mv.name) || firstOut)).flatMap((mv) => {
    const pri = priorityOf(m.f, mv, ctx.terrain);
    const dmg = Object.fromEntries(foesUp.map((o) => [o.tag,
      (ctx.terrain === 'psychic' && pri > 0 && grounded(o.f)) || !canAffect(m.f, o.f, mv, abilityKnown(ctx, o.tag)) ? 0
        : damage(m.f, o.f, mv, { ...duelCtx(ctx, m, o), firstHit: hpOf(o.tag) >= 100 })]));
    const ally = allyHit(m, mv);
    const opt = { move: mv.name, pri, dmg, ally, cost: ally ? 0.5 * Math.min(1, ally.pct / Math.max(hpOf(ally.p.tag), 1)) : 0 };
    return mv.spread ? [{ ...opt, target: null }] : foesUp.map((o) => ({ ...opt, target: o.tag }));
  });
}
const foeOf = (ctx, o) => ({ id: o.tag, left: hpOf(o.tag), speed: theirSpe(ctx, o), endure: !!o.f.endure, moved: false });
const koWord = (c) => (c >= 0.9 ? 'KO' : c >= 0.5 ? 'likely KO' : `${Math.round(c * 100)}% to KO`);

// Chance their side has Wide Guard this turn (blocks Rock Slide, EQ, Hyper Voice…). Same shape as Follow Me pull:
// certain once used this turn, else usage % × 0.6; bumped if they Wide Guarded last turn (Toxapex / Araquanid often repeat).
function wideGuardOdds(ctx, o) {
  const b = ctx.b;
  if (!o?.f || hpOf(o.tag) <= 0 || (b.cameIn ?? []).includes(o.tag)) return 0;
  const done = b.log.find((e) => e.turn === b.turn && !e.planned && e.by === o.tag);
  if (done) return done.move === 'Wide Guard' ? 1 : 0;
  const meta = o.info?.meta?.moves?.find((mv) => mv.name === 'Wide Guard');
  const mv = o.f.moves.find((x) => x.name === 'Wide Guard') ?? (meta ? metaMove(meta) : null);
  if (!mv && !o.revealed?.includes('Wide Guard')) return 0;
  const pct = mv?.pct ?? meta?.pct ?? (o.revealed?.includes('Wide Guard') ? 100 : 0);
  if (!o.revealed?.includes('Wide Guard') && pct < 20) return 0;
  let odds = o.revealed?.includes('Wide Guard') ? 0.85 : (pct / 100) * 0.6;
  if (b.log.some((e) => e.turn === b.turn - 1 && e.by === o.tag && e.move === 'Wide Guard')) odds = Math.max(odds, 0.75);
  return odds;
}

// After one of ours faints: who to send in from the back (sendInPicks), judged on the next turn with whoever is still
// out, against the foes on the field.
function sendInAdvice(ctx, oursOn, theirsOn) {
  const b = ctx.b;
  const empty = 2 - oursOn.length;
  const bench = ctx.mine.filter((m) => !b.fainted.includes(m.tag) && !oursOn.includes(m));
  const foesUp = theirsOn.filter((o) => hpOf(o.tag) > 0);
  if (!empty || !bench.length || !foesUp.length || !b.fainted.some((t) => t.startsWith('you:'))) return '';
  const stay = oursOn.filter((m) => hpOf(m.tag) > 0);
  const firstOut = (m) => !b.log.some((e) => e.by === m.tag && !e.planned);
  const choices = empty >= 2 && bench.length >= 2 ? bench.flatMap((x, i) => bench.slice(i + 1).map((y) => [x, y])) : bench.map((x) => [x]);
  const options = choices.map((ins) => {
    const team = [...stay, ...ins];
    const allyHit = (m, mv) => {
      const p = mv.ally && team.find((x) => x !== m);
      return p ? { p, pct: damage(m.f, p.f, mv, { weather: ctx.wctx.weather, terrain: ctx.terrain }) } : null;
    };
    return {
      id: ins.map((m) => m.tag).join('+'),
      ins,
      actors: team.map((m) => ({ id: m.tag, speed: ourSpe(ctx, m), options: attackOptions(ctx, m, foesUp, { firstOut: firstOut(m), allyHit }) })),
      risks: ins.flatMap((m) => foesUp.map((o) => {
        const h = bestMove(o.f, m.f, duelCtx(ctx, m, o));
        const mv = h && o.f.moves.find((x) => x.name === h.move);
        const pri = mv ? priorityOf(o.f, mv, ctx.terrain) : 0;
        return { mon: m.tag, foe: o, move: h?.move, pct: h?.pct ?? 0, left: hpOf(m.tag), first: pri > 0 || goesFirst(ctx, theirSpe(ctx, o), ourSpe(ctx, m)) };
      })),
    };
  });
  const ranked = sendInPicks(options, foesUp.map((o) => ({ ...foeOf(ctx, o), guard: wideGuardOdds(ctx, o) })), { trickRoom: ctx.tr });
  const names = (r) => nameList(r.ins.map((m) => esc(m.f.name)));
  const why = (r) => {
    const parts = [];
    const picks = r.plan?.picks ?? [];
    if (picks.length) {
      parts.push(`Next turn ${picks.map((p) => `${esc(tagName(ctx, p.id))}'s ${esc(p.opt.move)}${p.opt.target ? ` on ${esc(tagName(ctx, p.opt.target))}` : ''}`).join(' + ')}`);
      const kos = foesUp.map((o) => ({ o, c: Math.max(0, ...picks.flatMap((p) => p.hits.filter((h) => h.foe === o.tag).map((h) => h.chance))) })).filter((x) => x.c >= 0.5);
      parts[0] += kos.length ? ` (${kos.map((x) => `${koWord(x.c)} on ${esc(x.o.f.name)}`).join(', ')})` : '';
    }
    for (const t of r.threats) parts.push(`${esc(t.foe.f.name)}'s ${esc(t.move)} can knock out ${esc(tagName(ctx, t.mon))}${t.first ? ' before it moves' : ''}`);
    if (!r.threats.length) {
      const worst = r.risks.filter((x) => x.pct > 0).sort((a, c) => c.pct / c.left - a.pct / a.left)[0];
      if (worst) parts.push(`${parts.length ? 'worst' : 'Worst'} hit: ${esc(worst.foe.f.name)}'s ${esc(worst.move)}, ${roughPct(worst.pct)} to ${esc(tagName(ctx, worst.mon))}`);
    }
    return parts.join('; ');
  };
  const [top, ...rest] = ranked;
  const close = rest[0] && top.score - rest[0].score < 0.2;
  return `
    <div class="send-in">
      <span class="send-in-icon">⇄</span>
      <div><b>Send in ${names(top)}${close ? ' <i>(close call)</i>' : ''}</b>
        <small>${why(top)}.</small>
        ${rest.map((r) => `<small class="alt">${names(r)} instead: ${why(r)}.</small>`).join('')}</div>
    </div>`;
}

// Suggestions for our Pokémon on the field (ours, theirs: battleCtx entries). Uses HP left, Tailwind and Trick Room.
// picks collects the suggested move per Pokémon ({ by, move, target }) for "Plan these".
function turnOneAdvice(ctx, ours, theirs, picks = []) {
  const out = [];
  const runs = (o, name, min = 30) => o.revealed.includes(name) || (o.f.moves.find((mv) => mv.name === name)?.pct ?? 0) >= min;
  // Switched in this turn: it doesn't move until the next one.
  const newIn = new Set(ctx.b.cameIn ?? []);
  const fresh = (o) => !ctx.b.log.some((e) => e.by === o.tag) && !newIn.has(o.tag);
  const fakeOut = theirs.filter((o) => fresh(o) && runs(o, 'Fake Out'));
  const fastOnes = ctx.tw || ctx.tr ? [] : ctx.opps.filter((o) => o.f && !ctx.b.fainted.includes(o.tag) && ctx.mine.filter((m) => theirSpe(ctx, o) > speedOf(m.f)).length >= 2);
  const spread = [];
  const moved = new Set(ctx.b.log.filter((e) => e.turn === ctx.b.turn && !e.planned).map((e) => e.by));
  if (ctx.tr) out.push(`Trick Room is up (${ctx.b.trickRoom} turn${ctx.b.trickRoom === 1 ? '' : 's'} left): the slowest move first.`);
  // Their Trick Room: a Prankster Encore goes first and makes the setter use it again, which ends it.
  const lastMove = (tag) => ctx.b.log.findLast((e) => e.by === tag && !e.planned)?.move;
  const trSetter = ctx.tr && ctx.b.trickRoom >= 3 ? theirs.find((o) => hpOf(o.tag) > 0 && !newIn.has(o.tag) && lastMove(o.tag) === 'Trick Room') : null;
  const encoreBlock = trSetter && (trSetter.f.types.includes('Dark') ? `${esc(trSetter.f.name)} is Dark-type, and Prankster moves fail on it`
    : ['Magic Bounce', 'Aroma Veil'].includes(trSetter.f.ability) ? `${esc(trSetter.f.name)}'s ${esc(trSetter.f.ability)} stops it`
    : theirs.find((x) => ['Armor Tail', 'Queenly Majesty', 'Dazzling'].includes(x.f.ability)) ? `${esc(theirs.find((x) => ['Armor Tail', 'Queenly Majesty', 'Dazzling'].includes(x.f.ability)).f.ability)} blocks Prankster moves`
    : ctx.terrain === 'psychic' && grounded(trSetter.f) ? 'Psychic Terrain blocks Prankster moves on it' : null);
  const canEncore = (m) => m.f.ability === 'Prankster' && m.f.moves.some((mv) => mv.name === 'Encore') && !moved.has(m.tag) && !newIn.has(m.tag) && hpOf(m.tag) > 0;
  const encorer = trSetter && !encoreBlock ? ours.find(canEncore) : null;
  if (trSetter && encoreBlock && ours.some(canEncore)) out.push(`<span class="muted">Encore won't undo their Trick Room: ${encoreBlock}.</span>`);
  // Their Trick Room setter out there and able to move: once it's up, Tailwind only makes ours slower, so hold it
  // until the setter is gone. Below half, unless its partner outspeeds both of ours (Trick Room would slow it down).
  const trPct = (o) => (o.revealed.includes('Trick Room') ? 100 : o.f.moves.find((mv) => mv.name === 'Trick Room')?.pct ?? 0);
  const trPartner = (o) => theirs.find((x) => x !== o && hpOf(x.tag) > 0);
  const fastPartner = (o) => {
    const p = trPartner(o);
    const mine = ours.filter((m) => hpOf(m.tag) > 0);
    return !!p && mine.length > 0 && mine.every((m) => theirSpe(ctx, p) > ourSpe(ctx, m));
  };
  const trSetters = ctx.tr ? [] : theirs.filter((o) => hpOf(o.tag) > 0 && !newIn.has(o.tag) && trPct(o) >= TR_MIN).sort((a, c) => trPct(c) - trPct(a));
  const trComing = trSetters.find((o) => trPct(o) >= 50 || !fastPartner(o)) ?? null;
  const trDoubt = trComing ? null : trSetters[0] ?? null;
  if (trComing && ours.some((m) => m.f.moves.some((mv) => mv.name === 'Tailwind'))) {
    const pct = trPct(trComing);
    const p = trPartner(trComing);
    const odds = trComing.revealed.includes('Trick Room') ? 'has Trick Room' : `sets Trick Room in ${Math.round(pct)}% of games`;
    const why = pct < 50 && p ? `, and ${esc(p.f.name)} next to it is ${theirSpe(ctx, p) < Math.min(...ours.map((m) => ourSpe(ctx, m))) ? 'slow, a Trick Room partner' : 'no faster than yours'}` : '';
    out.push(`<span class="muted">No Tailwind until ${esc(trComing.f.name)} is gone: it ${odds}${why}, and under Trick Room Tailwind only makes yours slower.</span>`);
  }
  if (trDoubt) out.push(`⏳ Watch for Trick Room: ${esc(trDoubt.f.name)} sets it in ${Math.round(trPct(trDoubt))}% of games, but ${esc(trPartner(trDoubt).f.name)} next to it outspeeds yours, so they're likely not going for it. If it goes up, the slowest move first for 5 turns.`);
  const setsTailwind = (m) => m !== encorer && !trComing && m.f.moves.some((mv) => mv.name === 'Tailwind') && fastOnes.length;
  // A second Protect in a row usually fails; Psychic Terrain already stops Fake Out on a grounded Pokémon.
  const protectedLast = (m) => ctx.b.log.some((e) => e.turn === ctx.b.turn - 1 && e.by === m.tag && PROTECTS.has(e.move));
  const fakedOut = (m) => fakeOut.length && !(ctx.terrain === 'psychic' && grounded(m.f));
  const guards = (m) => setsTailwind(m) && fakedOut(m) && !protectedLast(m) && m.f.moves.some((mv) => mv.name === 'Protect');
  // Endeavor from a worn-down Pokémon drops one of ours to its HP for its partner to finish. If it faints at the end
  // of the turn anyway (sand, poison, burn), Protect and let it.
  const endeavors = theirs.filter((o) => !moved.has(o.tag) && !newIn.has(o.tag) && hpOf(o.tag) > 0 && hpOf(o.tag) <= 50 && runs(o, 'Endeavor', 10)).map((o) => {
    const left = hpOf(o.tag);
    const hits = ours.filter((m) => !moved.has(m.tag) && hpOf(m.tag) > 0).map((m) => ({ m, pct: endeavor(o.f, m.f, left, hpOf(m.tag)) })).filter((x) => x.pct >= 25);
    const loss = endOfTurnLoss(o.f, { weather: ctx.wctx.weather, terrain: ctx.terrain, status: ctx.b.status[o.tag] });
    return { o, left, hits, doomed: loss >= left, to: Math.max(1, Math.round((left / 100) * o.f.stats.hp)) };
  }).filter((x) => x.hits.length);
  const waitOut = new Map();
  for (const x of endeavors.filter((e) => e.doomed)) {
    for (const { m } of x.hits) if (!protectedLast(m) && m.f.moves.some((mv) => mv.name === 'Protect')) waitOut.set(m.tag, x);
  }
  // Their likely attacks that knock m out before it moves (priority counts; ourPri: the priority of what m would use),
  // in at least `min` of the damage rolls.
  // Their partner's Helping Hand (1.5×): certain once used this turn, else how often it's carried, discounted for the
  // turns it does something else.
  const handOf = (o) => {
    const x = theirs.find((y) => y !== o && hpOf(y.tag) > 0 && !newIn.has(y.tag));
    if (!x) return null;
    const done = ctx.b.log.find((e) => e.turn === ctx.b.turn && !e.planned && e.by === x.tag);
    const mv = x.f.moves.find((y) => y.name === 'Helping Hand');
    const odds = done ? (done.move === 'Helping Hand' ? 1 : 0) : mv ? (x.revealed.includes(mv.name) ? 1 : (mv.pct ?? 100) / 100) * 0.6 : 0;
    return odds ? { x, odds } : null;
  };
  const koThreats = (m, ourPri = 0, min = 0.5) => {
    const hp = hpOf(m.tag);
    return theirs.filter((o) => hpOf(o.tag) > 0 && !moved.has(o.tag) && !newIn.has(o.tag)).flatMap((o) => o.f.moves
      .filter((mv) => mv.cls !== 'status' && !FIRST_TURN.has(mv.name) && (o.revealed.includes(mv.name) || (mv.pct ?? 100) >= 20))
      .map((mv) => {
        const pct = damage(o.f, m.f, mv, duelCtx(ctx, m, o));
        const hand = handOf(o);
        const alone = koChance(pct, hp);
        const helped = hand ? koChance(pct * 1.5, hp) : alone;
        const chance = hand ? alone * (1 - hand.odds) + helped * hand.odds : alone;
        return { o, mv, pri: priorityOf(o.f, mv, ctx.terrain), pct, chance, hand: helped > alone ? hand : null };
      })
      .filter((x) => x.chance > 0 && x.chance >= min && !(hp >= 100 && m.f.endure) && !(x.pri > 0 && ctx.terrain === 'psychic' && grounded(m.f))
        && (x.pri > ourPri || (x.pri === ourPri && goesFirst(ctx, theirSpe(ctx, o), ourSpe(ctx, m))))));
  };
  // The ones of theirs left that only m beats one-on-one: losing it to a 1-in-4 roll costs more than a turn of Protect.
  const seenNow = battleField(ctx).seen;
  const aliveOurs = ctx.mine.filter((x) => hpOf(x.tag) > 0);
  const soleFor = (m) => ctx.opps.filter((o) => o.f && hpOf(o.tag) > 0 && (seenNow.has(o.key) || seenNow.size < 4)).filter((o) => {
    const wins = aliveOurs.filter((x) => duel(x.f, o.f, duelCtx(ctx, x, o)).win);
    return wins.length === 1 && wins[0] === m;
  });
  const ownPri = (m) => (setsTailwind(m) ? priorityOf(m.f, m.f.moves.find((mv) => mv.name === 'Tailwind'), ctx.terrain) : 0);
  const protectOf = (m) => m.f.moves.find((mv) => PROTECTS.has(mv.name));
  const canGuard = (m) => m !== encorer && !moved.has(m.tag) && !newIn.has(m.tag) && hpOf(m.tag) > 0 && !waitOut.has(m.tag) && !guards(m) && !protectedLast(m) && protectOf(m);
  const shielded = new Set(ours.filter((m) => guards(m) || waitOut.has(m.tag) || ctx.b.log.some((e) => e.turn === ctx.b.turn && e.by === m.tag && PROTECTS.has(e.move))).map((m) => m.tag));
  const priorityMoves = (m) => m.f.moves.filter((mv) => mv.cls !== 'status' && (mv.priority ?? 0) > 0).sort((a, c) => c.priority - a.priority);
  // Moves like Earthquake also hit our partner: skipped when they'd KO it or take 30%+ of its HP.
  const partnerOf = (m) => ours.find((x) => x !== m && hpOf(x.tag) > 0);
  const allyHit = (m, mv) => {
    const p = mv.ally && partnerOf(m);
    return p && !shielded.has(p.tag) ? { p, pct: damage(m.f, p.f, mv, { weather: ctx.wctx.weather, terrain: ctx.terrain }) } : null;
  };
  const safeMoves = (m) => {
    const moves = m.f.moves.filter((mv) => {
      const a = allyHit(m, mv);
      return !a || (a.pct < 30 && a.pct < hpOf(a.p.tag));
    });
    return moves.length === m.f.moves.length ? m.f : { ...m.f, moves };
  };
  // Both attackers' moves are picked together (pairPlan): every move and target of one against every one of the other,
  // in the order they'll move, so they split KOs, double into what neither takes alone and back up a shaky KO.
  const foesUp = theirs.filter((o) => hpOf(o.tag) > 0);
  const firstTurnOut = (m) => !ctx.b.log.some((e) => e.by === m.tag && !e.planned);
  // Follow Me / Rage Powder: certain once used this turn, else how often it's carried, discounted for the turns it
  // does something else.
  const redirectOf = (o) => o.f.moves.find((mv) => REDIRECTS.includes(mv.name)) ?? null;
  const pullOf = (o) => {
    if (newIn.has(o.tag) || foesUp.length < 2) return 0;
    const done = ctx.b.log.find((e) => e.turn === ctx.b.turn && !e.planned && e.by === o.tag);
    if (done) return REDIRECTS.includes(done.move) ? 1 : 0;
    const mv = redirectOf(o);
    return mv ? (o.revealed.includes(mv.name) ? 1 : (mv.pct ?? 100) / 100) * 0.6 : 0;
  };
  const unpulled = (m) => ['Stalwart', 'Propeller Tail'].includes(m.f.ability)
    || (foesUp.some((o) => redirectOf(o)?.name === 'Rage Powder') && (m.f.types.includes('Grass') || m.f.ability === 'Overcoat' || m.f.item === 'Safety Goggles'));
  const planWithout = (skip) => {
    const actors = ours.filter((m) => m !== encorer && !moved.has(m.tag) && !newIn.has(m.tag) && !setsTailwind(m) && !waitOut.has(m.tag) && !skip.has(m.tag) && hpOf(m.tag) > 0).map((m) => ({
      id: m.tag,
      speed: ourSpe(ctx, m),
      unpulled: unpulled(m),
      options: attackOptions(ctx, m, foesUp, { moves: safeMoves(m).moves, firstOut: firstTurnOut(m), allyHit }),
    })).filter((a) => a.options.length);
    return actors.length && foesUp.length
      ? pairPlan(actors, foesUp.map((o) => ({ ...foeOf(ctx, o), moved: moved.has(o.tag), pull: pullOf(o), guard: wideGuardOdds(ctx, o) })), { trickRoom: ctx.tr })
      : null;
  };
  // Knocked out (90%+ sure) before they get to move.
  const goneIn = (p) => new Set((p?.picks ?? []).flatMap((x) => x.hits.filter((h) => h.chance >= 0.9 && h.first).map((h) => h.foe)));
  let plan = planWithout(new Set());
  let gone = goneIn(plan);
  // One of ours that would be knocked out before it moves (by a foe the partner doesn't take out first) Protects, and
  // the partner plays the turn alone.
  const sole = new Map(ours.map((m) => [m.tag, soleFor(m)]));
  const endangered = new Map(ours.filter(canGuard).map((m) => [m.tag, koThreats(m, ownPri(m), sole.get(m.tag).length ? 0.25 : 0.5).filter((x) => !gone.has(x.o.tag))]).filter(([, xs]) => xs.length));
  if (endangered.size) {
    for (const tag of endangered.keys()) shielded.add(tag);
    plan = planWithout(new Set(endangered.keys()));
    gone = goneIn(plan);
  }
  // Smaller risks that don't call for Protect on their own: said, so the call is yours.
  for (const m of ours.filter((x) => canGuard(x) && !endangered.has(x.tag))) {
    const x = koThreats(m, ownPri(m), 0.2).filter((t) => !gone.has(t.o.tag)).sort((a, c) => c.chance - a.chance)[0];
    if (x) out.push(`⚠ ${esc(x.o.f.name)}'s ${esc(x.mv.name)}${x.hand ? ` with ${esc(x.hand.x.f.name)}'s Helping Hand` : ''} can knock out ${esc(m.f.name)} before it moves (${Math.round(x.chance * 100)}% chance this turn). Protect if you can't afford to lose it.`);
  }
  const pickOf = (m) => plan?.picks.find((p) => p.id === m.tag) ?? null;
  const main = [];
  const sideOf = (m) => (ours.length > 1 ? `<span class="adv-side">${ours.indexOf(m) === 0 ? 'Left' : 'Right'}</span>` : '');
  const megaNow = megaReady(ctx, ours);
  for (const m of ours) {
    const hp = hpOf(m.tag);
    const head = (text) => `${sideOf(m)}<b>${esc(m.f.name)}: ${megaNow[0] === m ? '<span class="mega-first">✦ Mega Evolve</span>, then ' : ''}${text}</b>`;
    if (moved.has(m.tag)) {
      main.push(`${sideOf(m)}<span class="muted">${esc(m.f.name)} already moved this turn.</span>`);
      continue;
    }
    if (newIn.has(m.tag)) {
      main.push(`${sideOf(m)}<span class="muted">${esc(m.f.name)} came in this turn; it moves next turn.</span>`);
      continue;
    }
    if (waitOut.has(m.tag)) {
      const x = waitOut.get(m.tag);
      picks.push({ by: m.tag, move: 'Protect' });
      main.push(`${head('Protect.')} ${esc(x.o.f.name)} (~${Math.round(x.left)}% left) faints at the end of the turn anyway; its Endeavor would drop ${esc(m.f.name)} to ~${x.to} HP.`);
      continue;
    }
    if (m === encorer) {
      picks.push({ by: m.tag, move: 'Encore', target: trSetter.tag });
      main.push(`${head(`Encore on ${esc(trSetter.f.name)}.`)} Its last move was Trick Room, so Encore (Prankster goes first) makes it use Trick Room again, which ends it this turn. Only fails if it switches out or Protects.`);
      continue;
    }
    if (endangered.has(m.tag)) {
      const byFoe = [...new Map(endangered.get(m.tag).sort((a, c) => c.pri - a.pri || c.pct - a.pct).map((x) => [x.o.tag, x])).values()];
      picks.push({ by: m.tag, move: protectOf(m).name });
      const odds = Math.max(...byFoe.map((x) => x.chance));
      const only = sole.get(m.tag);
      main.push(`${head(`${esc(protectOf(m).name)}.`)} ${nameList(byFoe.map((x) => `${esc(x.o.f.name)}'s ${esc(x.mv.name)}${x.pri > 0 ? ' (priority)' : ''}${x.hand ? ` (with ${esc(x.hand.x.f.name)}'s Helping Hand)` : ''}`))} can knock it out${hp < 100 ? ` (~${Math.round(hp)}% left)` : ''} before it moves${odds < 0.9 ? ` (${Math.round(odds * 100)}% chance)` : ''}${odds < 0.5 && only.length ? `, and it's your only answer to ${nameList(only.map((o) => esc(o.f.name)))}` : ''}. Switch it out next turn if that's still true.`);
      continue;
    }
    if (setsTailwind(m)) {
      const guard = guards(m);
      picks.push({ by: m.tag, move: guard ? 'Protect' : 'Tailwind' });
      main.push(guard
        ? `${head('Protect.')} ${nameList(fakeOut.map((o) => esc(o.f.name)))} can Fake Out it. Set Tailwind next turn, once Fake Out stops working.`
        : `${head('Tailwind.')} ${nameList(fastOnes.map((o) => esc(o.f.name)))} outspeed${fastOnes.length === 1 ? 's' : ''} most of your lineup.`);
      continue;
    }
    const pick = pickOf(m);
    if (pick) {
      const { opt, hits } = pick;
      const partner = plan.picks.find((p) => p !== pick);
      const partnerName = partner && esc(tagName(ctx, partner.id));
      // What this hit does to one foe, and how the partner's hit on the same foe adds up.
      const hitText = (h) => {
        const foe = esc(tagName(ctx, h.foe));
        if (!h.pct) return `${foe}: no effect`;
        const left = hpOf(h.foe);
        const other = partner?.hits.find((x) => x.foe === h.foe && x.pct > 0);
        let text = `${foe} · ${roughPct(h.pct)} damage${left < 100 ? ` · ${Math.round(left)}% HP now` : ''}`;
        if (other && other.step < h.step) text += ` · ${koWord(h.chance)} after ${partnerName}'s ${esc(partner.opt.move)}`;
        else if (h.chance >= 0.1) text += ` · ${koWord(h.chance)}`;
        if (other && other.step > h.step && other.chance > h.chance + 0.05) text += `; ${partnerName}'s ${esc(partner.opt.move)} follows up (${koWord(other.chance)})`;
        if (h.chance >= 0.5 && opt.pri > 0 && h.first) text += ', and priority goes first';
        return text;
      };
      picks.push({ by: m.tag, move: opt.move, ...(opt.target ? { target: opt.target } : {}) });
      const ally = opt.ally?.pct > 0 ? `; also hits your ${esc(opt.ally.p.f.name)} for ${roughPct(opt.ally.pct)}` : '';
      const redirectNote = opt.target && hits[0] && hits[0].foe !== opt.target ? ` (if ${esc(tagName(ctx, opt.target))} is already down, it hits ${esc(tagName(ctx, hits[0].foe))})` : '';
      const target = opt.target ? esc(tagName(ctx, opt.target)) : 'both foes';
      main.push(`${head(`${esc(opt.move)} on ${target}`)}${hits.map(hitText).join('<br>')}${ally}${redirectNote}`);
      if (!opt.target) spread.push(opt.move);
    }
    const kosFoe = (o) => pick?.hits.some((h) => h.foe === o.tag && h.chance >= 0.5);
    const skipped = m.f.moves.filter((x) => x.ally && allyHit(m, x)?.pct > 0 && !safeMoves(m).moves.includes(x));
    if (skipped.length) out.push(`<span class="muted">${esc(m.f.name)}: not ${nameList(skipped.map((x) => esc(x.name)))}, it would hit your ${esc(partnerOf(m).f.name)} too hard.</span>`);
    for (const o of theirs) {
      const left = hpOf(o.tag);
      if (left >= 100 || kosFoe(o)) continue;
      const fin = priorityMoves(m).find((mv) => damage(m.f, o.f, mv, duelCtx(ctx, m, o)) >= left);
      if (fin) out.push(`${esc(m.f.name)}'s ${esc(fin.name)} finishes ${esc(o.f.name)} (~${Math.round(left)}% left) before it moves.`);
    }
    const kills = (x) => x.h && x.h.pct >= hp && !(hp >= 100 && m.f.endure);
    // Fake Out and First Impression: only on its first turn out, and they go first.
    const firstHits = theirs.filter((o) => fresh(o) && !gone.has(o.tag)).flatMap((o) => {
      const known = o.revealed.length >= 4 ? o.f.moves : [...o.f.moves, ...(o.info.meta?.moves ?? []).filter((mv) => !o.f.moves.some((x) => x.name === mv.name)).map(metaMove)];
      return known
        .filter((mv) => FIRST_TURN.has(mv.name) && (o.revealed.includes(mv.name) || (mv.pct ?? 0) >= 5))
        .map((mv) => ({ o, mv, likely: o.revealed.includes(mv.name) || mv.pct >= 30, h: { move: mv.name, pct: damage(o.f, m.f, mv, duelCtx(ctx, m, o)) } }));
    });
    const firstKos = firstHits.filter((x) => x.likely && kills(x));
    const priKos = koThreats(m).filter((x) => x.pri > 0 && !gone.has(x.o.tag) && !firstKos.some((y) => y.o === x.o)).map((x) => ({ o: x.o, h: { move: x.mv.name, pct: x.pct }, pri: true }));
    const kos = theirs.filter((o) => !moved.has(o.tag) && !gone.has(o.tag) && !newIn.has(o.tag) && !firstKos.some((x) => x.o === o) && !priKos.some((x) => x.o === o)).map((o) => ({ o, h: bestMove(o.f, m.f, duelCtx(ctx, m, o)) })).filter(kills);
    const list = (xs) => xs.map((x) => `${esc(x.o.f.name)}'s ${esc(x.h.move)}${x.mv ? ' (first turn out: it goes first)' : x.pri ? ' (priority)' : ''}`).join(', ');
    const before = [...firstKos, ...priKos, ...kos.filter((x) => !goesFirst(ctx, ourSpe(ctx, m), theirSpe(ctx, x.o)))];
    for (const x of firstHits.filter((y) => !y.likely && kills(y))) {
      out.push(`<span class="muted">${esc(x.o.f.name)} may carry ${esc(x.mv.name)} (${Math.round(x.mv.pct)}% of sets): it goes first on its first turn out and would knock out ${esc(m.f.name)}.</span>`);
    }
    for (const x of firstHits.filter((y) => y.likely && y.mv.name !== 'Fake Out' && !kills(y) && y.h.pct >= 30)) {
      out.push(`${esc(x.o.f.name)}'s ${esc(x.mv.name)} goes first on its first turn out: ${roughPct(x.h.pct)} to ${esc(m.f.name)}.`);
    }
    const after = kos.filter((x) => goesFirst(ctx, ourSpe(ctx, m), theirSpe(ctx, x.o)));
    if (before.length) out.push(`${esc(m.f.name)}${hp < 100 ? ` (~${hp}% left)` : ''} can be knocked out before it moves (${list(before)}): consider ${protectedLast(m) ? 'switching (a second Protect in a row usually fails)' : 'Protect or switching'}.`);
    else if (after.length) out.push(`${esc(m.f.name)} moves first but can then be knocked out (${list(after)}).`);
  }
  for (const x of endeavors) {
    const open = x.hits.filter(({ m }) => !waitOut.has(m.tag));
    if (!open.length) continue;
    const first = ours.filter((m) => pickOf(m)?.hits.some((h) => h.foe === x.o.tag && h.chance >= 0.5 && h.first));
    out.push(`<b>Endeavor:</b> ${esc(x.o.f.name)} (~${Math.round(x.left)}% left) can drop ${nameList(open.map(({ m }) => esc(m.f.name)))} to ~${x.to} HP for its partner to finish${first.length ? `; ${esc(first[0].f.name)} knocks it out before it moves` : x.doomed ? '' : '. Knock it out first, or Protect the one it will likely aim at'}.`);
  }
  if (!ctx.tw && !ctx.tr && !fastOnes.length && ours.some((m) => m.f.moves.some((mv) => mv.name === 'Tailwind'))) out.push('No Tailwind needed: their team is slower than most of yours.');
  const wide = theirs.map((o) => ({ o, odds: wideGuardOdds(ctx, o) })).filter((x) => x.odds > 0);
  if (wide.length) {
    const who = nameList(wide.map(({ o }) => esc(o.f.name)));
    const pct = Math.round(Math.max(...wide.map((x) => x.odds)) * 100);
    const ourSpreads = [...new Set(ours.flatMap((m) => m.f.moves.filter((mv) => mv.spread && mv.cls !== 'status').map((mv) => mv.name)))];
    if (spread.length) {
      out.push(`⚠ ${who} may Wide Guard (~${pct}%): that blocks ${nameList([...new Set(spread)].map(esc))}. Prefer a single-target move (Knock Off, Iron Head, Moonblast…) unless you are baiting it.`);
    } else if (ourSpreads.length) {
      out.push(`⚠ ${who} may Wide Guard (~${pct}%): Rock Slide / Earthquake / Hyper Voice and other spreads would blank. Single-target is safer.`);
    }
  }
  const redirect = theirs.filter((o) => runs(o, 'Rage Powder') || runs(o, 'Follow Me'));
  if (redirect.length) out.push(`${nameList(redirect.map((o) => esc(o.f.name)))} may pull single-target attacks onto itself (Rage Powder / Follow Me). Moves that hit both still work.`);
  return { actions: main, notes: out };
}

// Ours on the field that hold their Mega Stone, can move this turn, while nobody on our side has Mega Evolved yet.
function megaReady(ctx, ours) {
  const b = ctx.b;
  if (b.mega.some((t) => t.startsWith('you:')) || b.editing) return [];
  const moved = new Set(b.log.filter((e) => e.turn === b.turn && !e.planned).map((e) => e.by));
  return ours.filter((m) => megaOf(m.p) && isMegaStone(buildFor(m.p).item) && hpOf(m.tag) > 0 && !moved.has(m.tag) && !(b.cameIn ?? []).includes(m.tag));
}

// The first row of its move list: Mega Evolve before picking a move.
function megaRow(m, ready) {
  const mega = megaOf(m.p);
  const spe = [ourFighter(m.p, 'base').stats.spe, ourFighter(m.p, 'mega').stats.spe];
  const others = ready.filter((x) => x !== m);
  return `
    <li class="mvl-row mega-row">
      <div class="mvl-head"><span class="mega-spark">✦</span><b>Mega Evolve first</b>${others.length ? `<small class="mvl-pct">or ${nameList(others.map((x) => esc(x.f.name)))}: one per battle</small>` : ''}</div>
      <small class="mega-why">Press the button before picking a move: ${esc(mega.ability)}, ${mega.types.map(esc).join('/')}${spe[0] !== spe[1] ? `, Speed ${spe[0]} → ${spe[1]}` : ''}.</small>
    </li>`;
}

function battleField(ctx) {
  const b = ctx.b;
  const opp = state.data.opponent;
  const fainted = new Set(b.fainted);
  const leads = b.leads.filter((k) => opp.includes(k));
  const seen = new Set([...leads, ...b.seen.filter((k) => opp.includes(k))]);
  const ids = ctx.mine.map((m) => m.p.id);
  const you = b.field.you.filter((id) => ids.includes(id) && !fainted.has(`you:${id}`)).slice(0, 2);
  const them = b.field.them.filter((k) => opp.includes(k) && !fainted.has(`them:${k}`)).slice(0, 2);
  return { fainted, leads, seen, you, them };
}

function onField(ctx) {
  const F = battleField(ctx);
  return {
    oursOn: F.you.map((id) => ctx.mine.find((m) => m.p.id === id)).filter(Boolean),
    theirsOn: F.them.map((k) => ctx.opps.find((o) => o.key === k)).filter((o) => o?.f),
  };
}

// Order and damage surprises in one turn's log (what happened, not what's only planned).
function turnClues(ctx, all) {
  const entries = all.filter((e) => !e.planned);
  const out = new Set((ctx.speedNotes ?? []).map((n) => n.text));
  const read = (e) => {
    const m = ctx.mine.find((x) => x.tag === e.by);
    const o = ctx.opps.find((x) => x.tag === e.by);
    const f = m?.f ?? o?.f;
    const move = moveOf(ctx, e.by, e.move);
    return f && move ? { e, f, move, side: m ? 'you' : 'them' } : null;
  };
  const xs = entries.map(read);
  xs.forEach((a, i) => xs.slice(i + 1).forEach((c) => {
    if (a?.side !== 'them' || c?.side !== 'you') return;
    const clue = orderClue({ mon: a.f, move: a.move, tailwind: ctx.ttw }, { mon: c.f, move: c.move, tailwind: ctx.tw }, { trickRoom: ctx.tr });
    if (clue) out.add(`<b>${esc(a.f.name)}</b> moved before your ${esc(c.f.name)} (usual Speed ${Math.round(clue.sa)} vs ${Math.round(clue.sb)}): likely a Choice Scarf, a faster spread or a Speed boost.`);
  }));
  for (const a of xs) {
    if (!a) continue;
    for (const [k, v] of Object.entries(a.e.dmg ?? {})) {
      const def = ctx.mine.find((x) => x.tag === k) ?? ctx.opps.find((x) => x.tag === k);
      if (!def?.f) continue;
      const weather = a.side === 'you' ? duelWeather(a.f, def.f, ctx.wctx) : duelWeather(def.f, a.f, ctx.wctx);
      const c = damageClue(a.f, def.f, a.move, v.drop, v.left, { weather, terrain: ctx.terrain });
      if (!c || (c.kind === 'more' && isCrit(a.e, k))) continue;
      const head = `${esc(a.f.name)}'s ${esc(a.move.name)} did ${Math.round(v.drop)}% to ${esc(def.f.name)}, expected ${c.expected >= 100 ? 'a KO' : `~${Math.round(c.expected)}%`}`;
      if (c.kind === 'less' && v.left + v.drop >= 100 && v.left <= 10 && c.expected >= 100) out.add(`${head}: it hung on, so likely a Focus Sash or Sturdy (gone now).`);
      else if (a.side === 'them') out.add(`${head}: ${c.kind === 'more' ? 'likely a Choice Band/Specs, Life Orb, a stat boost or a crit.' : 'a weaker set than usual, or your Intimidate, screens or a resist berry.'}`);
      else out.add(`${head}: ${c.kind === 'more' ? 'less bulky than the usual set (or a crit).' : 'a bulkier spread, Assault Vest, a resist berry, or Intimidate/screens on their side.'}`);
    }
  }
  return [...out];
}

function turnTabs(b, shown) {
  if (b.turn < 2) return '';
  const n = Array.from({ length: b.turn }, (_, i) => i + 1);
  return `<div class="turn-tabs"><span class="sp-label">Turns</span>${n.map((t) => `<button class="small ${t === shown ? 'on' : ''}" data-bt-view="${t}">${t === b.turn && !b.result ? `${t} · ${b.editing ? 'fixing' : 'now'}` : t}</button>`).join('')}</div>`;
}

// ---------- replay: a past turn on the live layout, read-only ----------

// What a replay is built from: the battle going on now ('live') or a saved one (its index in battles).
function activePickFromTitle(title) {
  if (!title) return null;
  const p = allPlans().find((x) => x.title === title);
  return p ? { pace: p.pace, vs: p.vs, i: p.pickIndex } : null;
}

function replaySource(from) {
  if (from === 'live') {
    const b = state.data.battle;
    return {
      log: b.log.filter((e) => !e.planned), snapshots: b.snapshots ?? [], leads: b.leads, lineup: battleCtx().mine.map((m) => m.p.id),
      opponent: state.data.opponent, mega: b.mega, abilities: b.abilities ?? {}, maxHp: b.maxHp ?? {}, blocked: b.blocked ?? [],
      advice: Object.fromEntries((b.snapshots ?? []).filter((s) => s.advice?.length).map((s) => [s.turn, s.advice])),
      last: b.turn, activePick: state.data.team.activePick, result: b.result,
    };
  }
  const r = state.data.battles[from];
  if (!r) return null;
  return {
    log: r.turns ?? [], snapshots: r.snapshots ?? [], leads: r.leads ?? [], lineup: r.lineup ?? [], opponent: r.opponent ?? [],
    mega: r.mega ?? [], abilities: r.abilities ?? {}, maxHp: r.maxHp ?? {}, blocked: r.blocked ?? [], advice: r.advice ?? {},
    last: Math.max(1, ...(r.turns ?? []).map((e) => e.turn)), activePick: activePickFromTitle(r.plan), result: r.result, record: r,
  };
}

// Renders fn() as if view were the battle on the page. Only for rendering: nothing may save in between.
function withBattle(view, fn) {
  const d = state.data;
  const keep = [d.battle, d.opponent, d.team.activePick];
  d.battle = view.battle;
  d.opponent = view.opponent;
  d.team.activePick = view.activePick ?? null;
  try {
    return fn();
  } finally {
    [d.battle, d.opponent, d.team.activePick] = keep;
  }
}

// Turn-start states for a battle saved without them, rebuilt from its log: who was out (those that moved or were hit,
// the rest carried over), HP and KOs, Tailwind / Trick Room / weather / terrain from the moves and setters coming in.
// Status and stat stages weren't logged, so they're missing.
function rebuildSnapshots(src) {
  const view = { battle: { ...newBattle(), step: 'play', lineup: [...src.lineup], leads: [...src.leads] }, opponent: src.opponent, activePick: src.activePick };
  const setterOf = withBattle(view, () => {
    const ctx = battleCtx();
    return (tag, key) => fighterOf(ctx, tag)?.[key] ?? null;
  });
  const b = { field: { you: src.lineup.slice(0, 2), them: src.leads.slice(0, 2) }, hp: {}, fainted: [], weather: null, terrain: null, tailwind: 0, theirTailwind: 0, trickRoom: 0 };
  const enter = (tag) => {
    for (const key of ['weather', 'terrain']) {
      const kind = setterOf(tag, key);
      if (kind && b[key]?.kind !== kind) b[key] = { kind, turns: key === 'weather' ? WEATHER_TURNS : TERRAIN_TURNS };
    }
  };
  [...b.field.you.map((k) => `you:${k}`), ...b.field.them.map((k) => `them:${k}`)].forEach(enter);
  const snaps = [];
  const last = Math.max(0, ...src.log.map((e) => e.turn));
  for (let t = 1; t <= last; t++) {
    const entries = src.log.filter((e) => e.turn === t);
    for (const side of ['you', 'them']) {
      const pre = `${side}:`;
      const here = [...new Set(entries.flatMap((e) => [e.by, e.target, ...Object.keys(e.dmg ?? {})]).filter((x) => x?.startsWith(pre)).map((x) => x.slice(pre.length)))]
        .filter((k) => !b.fainted.includes(pre + k));
      const f = b.field[side].filter((k) => !b.fainted.includes(pre + k));
      for (const k of here.filter((x) => !f.includes(x))) {
        if (f.length < 2) f.push(k);
        else {
          const out = f.findIndex((x) => !here.includes(x));
          if (out < 0) continue;
          f[out] = k;
        }
        enter(pre + k);
      }
      b.field[side] = f;
    }
    snaps.push(structuredClone({ turn: t, field: b.field, hp: b.hp, status: {}, fainted: b.fainted, weather: b.weather, terrain: b.terrain, tailwind: b.tailwind, theirTailwind: b.theirTailwind, trickRoom: b.trickRoom, boosts: {} }));
    for (const e of entries) {
      applyEffects(b, { ...e });
      for (const [k, v] of Object.entries(e.dmg ?? {})) {
        b.hp[k] = v.left;
        if (v.left === 0 && !b.fainted.includes(k)) b.fainted.push(k);
      }
    }
    for (const k of Object.keys(EFFECTS)) b[k] = Math.max(0, b[k] - 1);
    if (b.weather) b.weather = b.weather.turns > 1 ? { ...b.weather, turns: b.weather.turns - 1 } : null;
    if (b.terrain) b.terrain = b.terrain.turns > 1 ? { ...b.terrain, turns: b.terrain.turns - 1 } : null;
  }
  return snaps;
}

// The battle as turn n started: its snapshot, the moves logged before it, and who had been seen by then.
function replayState(src, n) {
  const rebuilt = !src.snapshots.length;
  const snaps = rebuilt ? rebuildSnapshots(src) : src.snapshots.map(({ advice, ...s }) => s);
  const s = snaps.filter((x) => x.turn <= n).at(-1) ?? { field: { you: src.lineup.slice(0, 2), them: src.leads.slice(0, 2) }, hp: {}, fainted: [] };
  const log = structuredClone(src.log.filter((e) => e.turn < n));
  const seen = new Set(src.leads);
  for (const x of snaps.filter((y) => y.turn <= n)) x.field.them.forEach((k) => seen.add(k));
  for (const e of log) if (e.by.startsWith('them:')) seen.add(e.by.slice(5));
  const battle = {
    ...newBattle(), step: 'play', turn: n, log, leads: [...src.leads], seen: [...seen], lineup: [...src.lineup], maxHp: src.maxHp, blocked: src.blocked,
    snapshots: snaps.filter((x) => x.turn <= n), field: structuredClone(s.field), hp: { ...s.hp }, status: { ...(s.status ?? {}) }, fainted: [...s.fainted],
    weather: s.weather ?? null, terrain: s.terrain ?? null, tailwind: s.tailwind ?? 0, theirTailwind: s.theirTailwind ?? 0, trickRoom: s.trickRoom ?? 0,
    boosts: structuredClone(s.boosts ?? {}), abilities: s.abilities ?? src.abilities,
    // Old snapshots don't say when a Mega happened: count it from the first turn it had moved by.
    mega: s.mega ?? src.mega.filter((t) => log.some((e) => e.by === t)),
  };
  return { battle, opponent: src.opponent, activePick: src.activePick, rebuilt };
}

// Turn n of a battle (from: 'live' or a saved one's index) on the live layout, as it started.
function replayView(from, n) {
  const src = replaySource(from);
  if (!src) return '<section class="card"><p class="muted">That battle isn\'t in the log any more.</p></section>';
  const turn = Math.min(Math.max(1, n), src.last);
  const view = replayState(src, turn);
  return withBattle(view, () => stepPlay(battleCtx(), { from, src, turn, rebuilt: view.rebuilt, entries: src.log.filter((e) => e.turn === turn) }));
}

const replayGo = (from, t, label, cls = '') => (from === 'live'
  ? `<button class="${cls}" data-bt-view="${t}">${label}</button>`
  : `<button class="${cls}" data-bt-replay="${from}" data-bt-turn="${t}">${label}</button>`);

function replayTabs({ from, src, turn }) {
  const nowTab = from === 'live' && !src.result;
  return `<div class="turn-tabs"><span class="sp-label">Turns</span>${Array.from({ length: src.last }, (_, i) => i + 1)
    .map((t) => replayGo(from, t, t === src.last && nowTab ? `${t} · now` : `${t}`, `small ${t === turn ? 'on' : ''}`)).join('')}</div>`;
}

function replayNav({ from, src, turn }) {
  const nowNext = from === 'live' && !src.result && turn + 1 === src.last;
  const exit = from !== 'live' ? '<button data-bt-replay="">Close the replay</button>'
    : src.result ? '<button data-battle-step="done">Back to the result</button>'
      : nowNext ? '' : `<button data-bt-view="${src.last}">Back to now</button>`;
  return `
    <div class="step-nav">
      ${turn > 1 ? replayGo(from, turn - 1, `← Turn ${turn - 1}`) : '<span></span>'}
      <span class="step-end">${exit}${turn < src.last ? replayGo(from, turn + 1, `Turn ${turn + 1}${nowNext ? ' (now)' : ''} →`, 'primary') : ''}</span>
    </div>`;
}

// e.crit: the tags it landed a critical hit on ('*': all it hit).
const isCrit = (e, tag) => !!e.crit && (e.crit.includes(tag) || e.crit.includes('*'));

function logLine(ctx, e) {
  const hits = Object.entries(e.dmg ?? {});
  const onlyTarget = hits.length === 1 && hits[0][0] === e.target;
  const lost = (k, v) => (maxHpOf(ctx, k) ? `${rawHp(ctx, k, v.drop)} HP` : `${Math.round(v.drop)}%`);
  const dmg = hits.map(([k, v]) => `${onlyTarget ? '' : `${esc(tagName(ctx, k))} `}−${lost(k, v)}${v.left === 0 ? ' (KO)' : ''}${isCrit(e, k) ? ' (crit)' : ''}`).join(', ');
  return `<li class="${e.by.startsWith('you:') ? 'you' : 'them'}">
    <span><b>${esc(tagName(ctx, e.by))}</b> ${esc(e.move)}${e.target ? ` <span class="muted">→</span> ${esc(tagName(ctx, e.target))}` : ''}${dmg ? ` <span class="dmg">${dmg}</span>` : ''}</span>
  </li>`;
}

// Every move the species can learn (PokéAPI), falling back to its usage-stat moves while that loads.
function learnableMoves(o) {
  const learn = getLearnset({ species: o.info.meta?.name ?? o.key });
  return learn.length ? learn : (o.info.meta?.moves ?? []).map((mv) => mv.name);
}

const BOOST_LABELS = { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const BLOCKED_NOTE = 'Someone stood in front of the TV during this turn, so the camera may have missed moves or HP changes.';
const turnsLeft = (n) => `${n} turn${n === 1 ? '' : 's'} left`;
// The type a move hits with (Pixilate Hyper Voice is Fairy).
const moveType = (f, mv) => attackType(f, mv);
const runsMove = (o, name, min = 20) => o.revealed?.includes(name) || (o.info?.meta?.moves.find((mv) => mv.name === name)?.pct ?? 0) >= min;

// The share of damage rolls (85–100% of the top roll; avg: the middle one, in % of max HP) that take hp% or more.
function koChance(avg, hp) {
  const lo = (avg * 0.85) / 0.925;
  const hi = avg / 0.925;
  return hi < hp ? 0 : lo >= hp ? 1 : (hi - hp) / (hi - lo);
}

// The damage one move does to each Pokémon on the field it can hit (the foes, and its own partner for moves like
// Earthquake): [{ tag, label, range, verdict, cls }], ours in HP and theirs in %, with a KO verdict (cls: ko / maybe /
// sash / none / '').
function moveHits(ctx, att, mv, { oursOn, theirsOn } = onField(ctx)) {
  if (!att?.f || !mv || mv.cls === 'status') return [];
  const you = att.tag.startsWith('you:');
  const type = moveType(att.f, mv);
  const pri = priorityOf(att.f, mv, ctx.terrain);
  const foes = (you ? theirsOn : oursOn).filter((x) => x.f && hpOf(x.tag) > 0);
  const partner = (you ? oursOn : theirsOn).find((x) => x.tag !== att.tag && x.f && hpOf(x.tag) > 0);
  const targets = mv.spread ? [...foes, ...(mv.ally && partner ? [partner] : [])] : foes;
  const why = (t) => {
    if (type === 'Ground' && t.f.item === 'Air Balloon') return 'Air Balloon';
    if (ctx.terrain === 'psychic' && pri > 0 && grounded(t.f)) return 'Psychic Terrain blocks priority';
    return effectiveness(type, t.f.types) ? t.f.ability : `${t.f.types.join('/')} type`;
  };
  return targets.map((t) => {
    const left = hpOf(t.tag);
    const mine = t.tag.startsWith('you:');
    const label = `${t === partner ? (you ? 'Your ' : 'Their ') : ''}${esc(tagName(ctx, t.tag))}`;
    const blocked = ctx.terrain === 'psychic' && pri > 0 && grounded(t.f);
    const avg = !blocked && canAffect(att.f, t.f, mv, abilityKnown(ctx, t.tag)) ? damage(att.f, t.f, mv, { weather: ctx.wctx.weather, terrain: ctx.terrain, firstHit: left >= 100 }) : 0;
    if (!avg) return { tag: t.tag, label, range: 'No effect', verdict: esc(why(t)), cls: 'none', short: '' };
    const lo = (avg * 0.85) / 0.925;
    const hi = avg / 0.925;
    const sash = left >= 100 && t.f.endure;
    const holder = t.f.item === 'Focus Sash' ? 'its Focus Sash' : 'Sturdy';
    const verdict = hi < left ? `${Math.ceil(left / avg)} hits to KO`
      : sash ? `${holder} leaves it at 1 HP`
        : lo >= left ? 'KO' : `may KO (${Math.round(((hi - left) / (hi - lo)) * 100)}% of rolls)`;
    const [a, z] = mine ? [rawHp(ctx, t.tag, Math.min(lo, 100)), rawHp(ctx, t.tag, Math.min(hi, 100))] : [Math.round(lo), Math.round(Math.min(hi, 999))];
    const range = `${a === z ? a : `${a}–${z}`}${mine ? ' HP' : '%'}`;
    const cls = hi < left ? '' : sash ? 'sash' : lo >= left ? 'ko' : 'maybe';
    // Where its HP bar lands (% of max HP): surely kept, maybe kept (the damage roll), surely lost.
    const floor = sash ? 1 : 0;
    const bar = { left, keep: Math.max(floor, left - hi), roll: Math.max(floor, left - lo), after: Math.max(floor, left - avg) };
    return { tag: t.tag, label, range, verdict: `${verdict}${left < 100 ? ` · ${hpShort(ctx, t.tag)} left` : ''}`, cls, bar, short: cls === 'ko' ? 'KO' : cls === 'maybe' ? 'may KO' : cls === 'sash' ? '1 HP' : '' };
  });
}

// A target's HP bar after the hit: what it surely keeps, the damage roll's range, and the HP it surely loses.
function dmgBar({ left, keep, roll, after }) {
  const tone = after <= 25 ? 'low' : after <= 50 ? 'mid' : '';
  const seg = (cls, from, to) => (to > from ? `<i class="${cls}" style="left:${from}%;width:${to - from}%"></i>` : '');
  return `<span class="dbar ${tone}">${seg('keep', 0, keep)}${seg('roll', keep, roll)}${seg('lose', roll, Math.min(100, left))}</span>`;
}

// What one move does this turn: its numbers, the damage to each Pokémon it can hit (as % of their HP, with a KO
// verdict), who it moves before, and anything that would stop it.
function movePanel(ctx, sel) {
  const { oursOn, theirsOn } = onField(ctx);
  const att = [...oursOn, ...theirsOn].find((x) => x.tag === sel.tag);
  if (!att?.f) return '';
  const you = att.tag.startsWith('you:');
  const mv = moveOf(ctx, att.tag, sel.move);
  const close = `<button class="x" data-bt-info="${esc(sel.tag)}" data-bt-mv="${esc(sel.move)}" title="Close">×</button>`;
  if (!mv) return `<div class="mv-panel"><div class="mv-head"><b>${esc(sel.move)}</b><span class="muted">Loading…</span>${close}</div></div>`;
  const type = moveType(att.f, mv);
  const l = ready(lookup('move', mv.name));
  const pri = priorityOf(att.f, mv, ctx.terrain);
  const foes = (you ? theirsOn : oursOn).filter((x) => x.f && hpOf(x.tag) > 0);
  const spe = (x) => (x.tag.startsWith('you:') ? ourSpe(ctx, x) : theirSpe(ctx, x));
  const facts = [
    typeChip(type),
    `<span class="mv-cat">${categoryIcon(mv.cls)}${cap(mv.cls)}</span>`,
    mv.power ? `${mv.power} power` : '',
    l?.accuracy ? `${l.accuracy}% accurate` : '',
    pri ? `priority ${pri > 0 ? '+' : ''}${pri}` : '',
    mv.spread ? (mv.ally ? 'hits everyone else on the field' : 'hits both of theirs') : '',
  ].filter(Boolean);
  const rows = moveHits(ctx, att, mv, { oursOn, theirsOn })
    .map((h) => `<li class="${h.cls}"><b>${h.label}</b><span>${h.range}</span><small>${h.verdict}</small></li>`).join('');
  const notes = [];
  if (l?.effect) notes.push(esc(l.effect));
  if (mv.spread && foes.length) {
    const guards = foes.map((o) => ({ o, odds: wideGuardOdds(ctx, o) })).filter((x) => x.odds > 0);
    if (guards.length) {
      const pct = Math.round(Math.max(...guards.map((x) => x.odds)) * 100);
      notes.push(`⚠ ${nameList(guards.map(({ o }) => esc(tagName(ctx, o.tag))))} may Wide Guard (~${pct}%) — this move does nothing to them if they do.`);
    }
  }
  if (!mv.spread && mv.cls !== 'status' && foes.length > 1) {
    const pull = foes.filter((o) => runsMove(o, 'Follow Me') || runsMove(o, 'Rage Powder'));
    if (pull.length) notes.push(`${nameList(pull.map((o) => esc(tagName(ctx, o.tag))))} may pull it onto itself (Follow Me / Rage Powder).`);
  }
  if (hurtsUser(att.f, mv, foes.map((o) => o.f)) && mv.cls !== 'status') notes.push('It costs the user HP (recoil, Life Orb or contact damage).');
  const others = [...oursOn, ...theirsOn].filter((x) => x !== att && x.f && hpOf(x.tag) > 0);
  const before = others.filter((x) => goesFirst(ctx, spe(att), spe(x))).map((x) => esc(tagName(ctx, x.tag)));
  const after = others.filter((x) => goesFirst(ctx, spe(x), spe(att))).map((x) => esc(tagName(ctx, x.tag)));
  const order = pri > 0 ? 'Goes before anything without priority.'
    : pri < 0 ? 'Goes after everything else.'
      : `Speed ${Math.round(spe(att))}${ctx.tr ? ' (Trick Room)' : ''}: ${before.length ? `before ${nameList(before)}` : ''}${before.length && after.length ? ', ' : ''}${after.length ? `after ${nameList(after)}` : ''}${!before.length && !after.length ? 'a Speed tie' : ''}.`;
  return `
    <div class="mv-panel ${you ? 'you' : 'them'}">
      <div class="mv-head"><b>${esc(tagName(ctx, att.tag))}'s ${esc(mv.name)}</b><span class="mv-facts">${facts.join('<i>·</i>')}</span>${close}</div>
      ${rows ? `<ul class="mv-dmg">${rows}</ul>` : ''}
      <p class="mv-order">${order}</p>
      ${notes.length ? `<ul class="mv-notes">${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}
    </div>`;
}

// replay: { from, src, turn, rebuilt, entries } when showing a past turn (see replayView), read-only.
function stepPlay(ctx, replay = null) {
  const b = ctx.b;
  if (!replay && state.btView && (state.btView < b.turn || b.result)) return replayView('live', state.btView);
  const F = battleField(ctx);
  const { fainted, seen } = F;
  const mineBy = (id) => ctx.mine.find((m) => m.p.id === id);
  const oppBy = (k) => ctx.opps.find((o) => o.key === k);
  const alive = ctx.mine.filter((m) => !fainted.has(m.tag));
  const place = (o) => (F.them.includes(o.key) ? 0 : seen.has(o.key) ? 1 : 2);
  const theirLeft = ctx.opps
    .filter((o) => !fainted.has(o.tag) && (seen.has(o.key) || seen.size < 4))
    .sort((a, c) => place(a) - place(c));
  const thisTurn = turnLog(b);
  const { oursOn, theirsOn } = onField(ctx);
  const field = { oursOn, theirsOn };
  const interrupted = !replay && capturePause(state.camera, b);
  const pause = interrupted || moveWait([{ slots: ctx.mine.map((m) => m.p.id) }]);
  const megaNow = pause ? [] : megaReady(ctx, oursOn);
  const picks = [];
  const { actions, notes } = !pause && oursOn.length && theirsOn.length
    ? turnOneAdvice(ctx, oursOn, theirsOn, picks) : { actions: [], notes: [] };
  const warning = notes.find((s) => s.includes('⚠') || s.includes('knocked out before it moves'));
  const details = notes.filter((s) => s !== warning);
  const sel = state.btMoveInfo && [...oursOn, ...theirsOn].some((x) => x.tag === state.btMoveInfo.tag) ? state.btMoveInfo : null;

  const theirMoves = (o) => {
    if (o.revealed.length >= 4 || !o.info.meta) return o.revealed.map((name) => ({ name }));
    return [...o.revealed.map((name) => ({ name })), ...o.info.meta.moves.filter((mv) => !o.revealed.includes(mv.name)).map((mv) => ({ name: mv.name, pct: mv.pct }))].slice(0, 4);
  };
  const fieldCard = (side, x) => {
    const you = side === 'you';
    const name = you ? x.f.name : x.info.name;
    const spe = x.f ? (you ? ourSpe(ctx, x) : theirSpe(ctx, x)) : null;
    const hp = hpOf(x.tag);
    const st = b.status[x.tag];
    const megaOn = b.mega.includes(x.tag);
    const mega = you ? x.mega : x.info.mega;
    const megaTag = !mega ? ''
      : megaOn ? `<span class="mega-tag" title="${esc(mega.ability)}, ${mega.types.join('/')}">Mega</span>`
        : `<span class="mega-tag guess" title="Counted as Mega (${you ? `holds ${esc(buildFor(x.p).item)}` : `${mega.pct}% of players`}) until it moves without Mega Evolving">Mega?</span>`;
    const types = x.f?.types ?? x.info?.types ?? [];
    const boosts = Object.entries(b.boosts?.[x.tag] ?? {}).map(([k, n]) => `<span class="boost ${n > 0 ? 'up' : 'down'}">${BOOST_LABELS[k]} ${n > 0 ? '+' : ''}${n}</span>`).join('');
    const shown = b.abilities?.[x.tag];
    const link = (kind, name, bold = false) => {
      const on = state.btAbility?.tag === x.tag && state.btAbility.name === name;
      return `<button class="info-link ${on ? 'on' : ''}" data-bt-ab="${esc(name)}" data-bt-kind="${kind}" data-bt-tag="${esc(x.tag)}" title="What it does">${bold ? `<b>${esc(name)}</b>` : esc(name)}</button>`;
    };
    const abilities = you || megaOn || shown ? `${link('ability', you || megaOn ? x.f.ability : shown, true)}${!you && shown ? ' <small>shown</small>' : ''}`
      : (x.info.meta?.abilities ?? []).filter((a, i) => i === 0 || a.pct >= 5).slice(0, 3).map((a) => `${link('ability', a.name)} <small>${Math.round(a.pct)}%</small>`).join(' · ') || '?';
    const item = you ? (buildFor(x.p).item ? link('item', buildFor(x.p).item) : '<span class="muted">none</span>')
      : (x.info.meta?.items ?? []).filter((i) => !(x.info.meta.megas.length && MEGA_STONE.test(i.name))).slice(0, 2).map((i) => `${link('item', i.name)} <small>${Math.round(i.pct)}%</small>`).join(' · ') || '?';
    const open = state.btAbility?.tag === x.tag ? state.btAbility : null;
    const what = open ? lookup(open.kind, open.name) : null;
    const note = open ? `<p class="ab-desc"><b>${esc(open.name)}</b> ${esc(ready(what)?.effect || (what === 'pending' ? 'Loading…' : 'No description found.'))}</p>` : '';
    const moves = you ? buildFor(x.p).moves.filter(Boolean).map((name) => ({ name })) : theirMoves(x);
    const tag = esc(x.tag);
    return `
      <div class="fd-mon">
        <div class="fd-top">
          <img src="${(you ? (x.mega?.spriteId ? sprite(x.mega.spriteId) : monSprite(x.p)) : x.info.sprite) ?? ''}" alt="">
          <div class="fd-name"><b>${esc(name)}${megaTag}${st ? `<span class="st st-${st}" title="${STATUSES[st]}">${st.toUpperCase()}</span>` : ''}</b>
            <span class="fd-types">${types.map(typeChip).join('')}</span></div>
          <small class="fd-spe" title="Speed now${ctx.tw && you ? ' (Tailwind)' : ctx.ttw && !you ? ' (Tailwind)' : ''}">Spe <b>${spe != null ? Math.round(spe) : '?'}</b></small>
        </div>
        <div class="hp-row"><div class="hp ${hp <= 25 ? 'low' : hp <= 50 ? 'mid' : ''}"><i style="width:${hp}%"></i></div><span class="hp-text">${you ? `${rawHp(ctx, x.tag)} / ${x.f.stats.hp}` : `${Math.round(hp)}%`}</span></div>
        ${boosts ? `<div class="fd-boosts">${boosts}</div>` : ''}
        <dl class="fd-facts"><dt>Ability</dt><dd>${abilities}</dd><dt>Item</dt><dd>${item}</dd></dl>
        ${note}
        <ul class="mvl">
          ${you && megaNow.includes(x) ? megaRow(x, megaNow) : ''}
          ${moves.map(({ name: mvName, pct }) => {
            const mv = moveOf(ctx, x.tag, mvName);
            const t = mv ? moveType(x.f, mv) : null;
            // Replaying: what it really used that turn.
            const used = (replay ? replay.entries : thisTurn).some((e) => e.by === x.tag && e.move === mvName && !e.planned);
            const sug = you && (!used || replay) ? picks.find((p) => p.by === x.tag && p.move === mvName) : null;
            const on = sel?.tag === x.tag && sel.move === mvName;
            const cls = [sug ? 'sug' : used ? 'used' : !you && x.revealed.includes(mvName) ? 'seen' : '', on ? 'open' : ''].join(' ');
            const l = mv ? ready(lookup('move', mv.name)) : null;
            const pri = mv && x.f ? priorityOf(x.f, mv, ctx.terrain) : mv?.priority ?? 0;
            const meta = mv ? [
              categoryIcon(mv.cls),
              l?.accuracy && l.accuracy < 100 ? `${l.accuracy}%` : '',
              pri ? `${pri > 0 ? '+' : ''}${pri}` : '',
              mv.spread ? (mv.ally ? 'hits all' : 'hits both') : '',
            ].filter(Boolean).join(' ') : 'Loading…';
            const hits = mv && x.f ? moveHits(ctx, x, mv, field) : [];
            const aimed = (h) => sug && (sug.target ? sug.target === h.tag : !h.tag.startsWith(x.tag.split(':')[0]));
            return `<li class="mvl-row ${cls}" ${t ? `style="--c:${TYPE_COLORS[t]}"` : ''}>
              <button class="mvl-head" data-bt-info="${tag}" data-bt-mv="${esc(mvName)}" title="${used ? 'Used this turn. ' : sug ? 'Suggested. ' : ''}${mv ? `${cap(mv.cls)}${mv.power ? `, ${mv.power} power` : ''}${l?.accuracy ? `, ${l.accuracy}% accurate` : ''}${pri ? `, priority ${pri > 0 ? '+' : ''}${pri}` : ''}. ` : ''}Tap for the damage numbers, who it moves before and what could stop it">
                ${t ? typeIcon(t) : ''}<b>${esc(mvName)}</b><span class="mvl-meta">${meta}</span>${sug ? '<span class="mvl-tag">Suggested</span>' : ''}${used ? `<span class="mvl-tag used">${replay ? 'Used then' : 'Used'}</span>` : ''}${pct != null ? `<small class="mvl-pct" title="Share of players who run it">${Math.round(pct)}%</small>` : ''}
              </button>
              ${hits.length ? `<ul class="mvl-hits">${hits.map((h) => `<li class="${h.cls} ${aimed(h) ? 'aim' : ''}" title="${h.range}: ${h.verdict}"><span>${h.label}</span>${h.bar ? dmgBar(h.bar) : `<em>${h.range}</em>`}<b>${h.short}</b></li>`).join('')}</ul>` : ''}
            </li>`;
          }).join('')}
        </ul>
      </div>`;
  };
  const empty = '<div class="fd-mon empty"><span>Empty</span></div>';
  const chip = (name, img, note = '', out = false) => `<span class="sp-mon fd-chip ${out ? 'out' : ''}"><img src="${img ?? ''}" alt="">${esc(name)}${note ? `<small>${note}</small>` : ''}</span>`;
  const sideBox = (label, cls, slots, back, out, extra = '') => `
    <div class="fd-side ${cls}">
      <span class="fd-label">${label}</span>
      <div class="fd-slots">${slots}</div>
      <div class="fd-rest">
        <div class="fd-row"><span class="sp-label">Back</span>${back || '<span class="muted">nobody</span>'}</div>
        ${out ? `<div class="fd-row"><span class="sp-label">Fainted</span>${out}</div>` : ''}
        ${extra}
      </div>
    </div>`;

  const ourSlots = [0, 1].map((i) => (mineBy(F.you[i]) ? fieldCard('you', mineBy(F.you[i])) : empty)).join('');
  const ourBack = alive.filter((m) => !F.you.includes(m.p.id)).map((m) => chip(m.f.name, monSprite(m.p), hpOf(m.tag) < 100 ? hpShort(ctx, m.tag) : '')).join('');
  const ourOut = ctx.mine.filter((m) => fainted.has(m.tag)).map((m) => chip(m.f.name, monSprite(m.p), '', true)).join('');
  const theirSlots = [0, 1].map((i) => (oppBy(F.them[i]) ? fieldCard('them', oppBy(F.them[i])) : empty)).join('');
  const theirBack = theirLeft.filter((o) => !F.them.includes(o.key)).map((o) => chip(o.info.name, o.info.sprite, !seen.has(o.key) ? 'not seen' : hpOf(o.tag) < 100 ? hpShort(ctx, o.tag) : '')).join('');
  const theirOut = ctx.opps.filter((o) => fainted.has(o.tag)).map((o) => chip(o.info.name, o.info.sprite, '', true)).join('');
  const notBrought = seen.size >= 4 ? ctx.opps.filter((o) => !seen.has(o.key)).map((o) => esc(o.info.name)) : [];
  const effects = [
    b.tailwind && `Your Tailwind · ${turnsLeft(b.tailwind)}`,
    b.theirTailwind && `Their Tailwind · ${turnsLeft(b.theirTailwind)}`,
    b.trickRoom && `Trick Room · ${turnsLeft(b.trickRoom)}`,
    b.weather && `${WEATHER[b.weather.kind].icon} ${WEATHER[b.weather.kind].label} · ${turnsLeft(b.weather.turns)}`,
    b.terrain && `${TERRAIN[b.terrain.kind].icon} ${TERRAIN[b.terrain.kind].label} · ${turnsLeft(b.terrain.turns)}`,
  ].filter(Boolean).map((t) => `<span class="fx-chip">${t}</span>`).join('');

  const now = replay ? replay.entries : b.log.filter((e) => e.turn === b.turn && !e.planned);
  const clues = turnClues(ctx, now);
  // Replaying: what the page suggested as the turn started back then, where it differs from what it suggests now.
  const then = replay?.src.advice[b.turn] ?? [];
  const sameAdvice = then.length === picks.length && then.every((p) => picks.some((q) => q.by === p.by && q.move === p.move && (q.target ?? null) === (p.target ?? null)));
  const thenText = then.length && !sameAdvice
    ? `<p class="advice-then"><b>Suggested back then</b>${then.map((p) => `${esc(tagName(ctx, p.by))}: ${esc(p.move)}${p.target ? ` on ${esc(tagName(ctx, p.target))}` : ''}`).join(' · ')}</p>` : '';
  // Turn 1: the plan's opening and their support moves.
  const support = b.turn === 1 ? theirsOn.map((o) => {
    const list = (o.info.meta?.moves ?? []).filter((mv) => SUPPORT_MOVES.includes(mv.name) && mv.pct >= 25);
    return list.length ? `<li><b>${esc(o.f.name)}:</b> ${list.map((mv) => `${esc(mv.name)} ${Math.round(mv.pct)}%`).join(', ')}</li>` : '';
  }).join('') : '';
  const rows = theirLeft.filter((o) => o.f).map((o) => {
    const left = hpOf(o.tag);
    const duels = alive.map((m) => ({ m, d: duel(m.f, o.f, duelCtx(ctx, m, o)) }));
    const wins = duels.filter((x) => x.d.win).sort((a, c) => a.d.taken - c.d.taken);
    const before = alive.filter((m) => goesFirst(ctx, theirSpe(ctx, o), ourSpe(ctx, m))).map((m) => m.f.name);
    const finish = left < 100 ? alive.flatMap((m) => m.f.moves
      .filter((mv) => mv.cls !== 'status' && (mv.priority ?? 0) > 0 && damage(m.f, o.f, mv, duelCtx(ctx, m, o)) >= left)
      .map((mv) => `${m.f.name}'s ${mv.name}`)) : [];
    let text;
    if (wins.length) {
      text = `${duelText(wins[0].m.f.name, wins[0].d)}.${wins.length > 1 ? ` Also ${nameList(wins.slice(1).map((x) => x.m.f.name))}.` : ''}`;
    } else {
      const most = alive.map((m) => ({ m, h: bestMove(m.f, o.f, duelCtx(ctx, m, o)) })).filter((x) => x.h).sort((a, c) => c.h.pct - a.h.pct)[0];
      text = `Nobody you have left beats it one-on-one.${most ? ` Most damage: ${most.m.f.name}'s ${most.h.move} (${roughPct(most.h.pct)}). Hit it with both.` : ''}`;
    }
    if (finish.length) text = `${nameList(finish)} finishes it first. ${text}`;
    const cls = wins.length || finish.length ? (finish.length || wins[0].d.taken <= 50 ? 'pt-strong' : 'pt-answered') : 'pt-open';
    const where = ['on the field', 'in the back', 'may still come in'][place(o)];
    return `<li class="${cls}"><img src="${o.info.sprite}" alt=""><div><b>${esc(o.info.name)}</b> <small class="muted">${where}${left < 100 ? ` · ~${left}% left` : ''}</small>
      <p>${esc(text)}${before.length ? ` <span class="muted">It moves before your ${esc(nameList(before))}.</span>` : ''}</p></div></li>`;
  }).join('');
  const fc = speFcState(b);
  const dirty = speFcDirty(b);
  const ladder = [
    ...alive.map((m) => ({
      name: m.f.name, img: monSprite(m.p), you: true, on: F.you.includes(m.p.id),
      spe: speedOf(m.f, fc.tw), speNow: ourSpe(ctx, m), tip: fc.tw !== ctx.tw ? (fc.tw ? 'With our Tailwind' : 'Without our Tailwind') : '',
    })),
    ...theirLeft.filter((o) => o.f).map((o) => ({
      name: o.f.name, img: o.info.sprite, on: F.them.includes(o.key), unseen: !seen.has(o.key),
      spe: speedOf(o.f, fc.ttw), speNow: theirSpe(ctx, o), tip: fc.ttw !== ctx.ttw ? (fc.ttw ? 'With their Tailwind' : 'Without their Tailwind') : '',
    })),
  ];

  return `
    ${b.editing ? `<section class="card fix-banner"><b>A fix to turn ${b.turn} was left open.</b> <button class="primary small" data-action="end-turn">Finish it: back to turn ${b.editing.saved.turn} →</button></section>` : ''}
    ${replay ? '<div class="replay-view">' : ''}
    <section class="card field-card">
      <div class="bt-head">
        <h3>Turn ${b.turn}${replay ? ' <span class="muted">as it started</span>' : ''}</h3>
        <div class="effects">${effects}</div>
      </div>
      ${replay ? replayTabs(replay) : turnTabs(b, b.turn)}
      ${replay?.rebuilt ? '<p class="hint">This battle was saved before turn states were kept, so who was out, HP and field effects are rebuilt from its log (status and stat changes are missing).</p>' : ''}
      ${pause ? `<p class="cam-blocked" role="status"><b>Advice paused</b> · ${esc(pause)}${interrupted ? ' · Last field read shown below.' : ''}</p>` : sendInAdvice(ctx, oursOn, theirsOn)}
      ${actions.length ? `<div class="turn-heading">${replay ? 'Replay · Current suggestions for this turn' : 'Suggested actions'}</div>
        <div class="turn-actions">${actions.map((s) => `<div>${s}</div>`).join('')}</div>`
        : pause ? '' : '<p class="hint">Waiting for both sides to be on the field.</p>'}
      ${warning ? `<p class="turn-warning">${warning}</p>` : ''}
      <div class="fd-sides">
        ${sideBox('You', 'you', ourSlots, ourBack, ourOut)}
        ${sideBox('Them', 'them', theirSlots, theirBack, theirOut, notBrought.length ? `<div class="fd-row muted">Not brought: ${nameList(notBrought)}</div>` : '')}
      </div>
      ${sel ? movePanel(ctx, sel) : '<p class="hint">Tap a move for its damage to each Pokémon on the field and who it moves before.</p>'}
    </section>
    <section class="card turn-card">
      ${replay ? '' : cameraBox()}
      <div class="turn-grid">
        <div>
          ${details.length ? `<h4>Turn notes</h4><ul class="t1-advice">${details.map((s) => `<li>${s}</li>`).join('')}</ul>` : ''}
          ${thenText}
          ${!pause && b.turn === 1 && ctx.plan?.turn1 ? `<p class="plan-turn1"><b>Plan</b>${esc(ctx.plan.turn1)}</p>` : ''}
          ${support ? `<h4>Their support moves</h4><ul class="t1-support">${support}</ul>` : ''}
        </div>
        <div>
          <h4>${replay ? 'What happened' : 'This turn'}</h4>
          ${b.blocked?.includes(b.turn) ? `<p class="cam-blocked">${BLOCKED_NOTE}</p>` : ''}
          <ol class="turn-log">${now.map((e) => logLine(ctx, e)).join('') || `<li class="muted">${replay ? 'Nothing was logged this turn.' : 'Nothing yet: the camera logs moves as the game shows them.'}</li>`}</ol>
          ${clues.length ? `<ul class="clues">${clues.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
        </div>
      </div>
    </section>
    <div class="bt-cols">
      <section class="card"><h3>Who handles what <span class="muted">${theirLeft.length} of theirs left</span></h3><ul class="bt-answers">${rows || '<li class="muted">Nothing left on their side.</li>'}</ul></section>
      <section class="card sp-now-card">
        <h3>${dirty ? 'Speed forecast' : 'Speed now'}${fc.tr ? ' <span class="muted">Trick Room: slowest first</span>' : ctx.tr && !fc.tr ? ' <span class="muted">field has Trick Room</span>' : ''}</h3>
        ${speFcTogglesHtml(b)}
        ${speLadderHtml(ladder, { tr: fc.tr, dirty })}
        ${dirty ? '<p class="hint">Big number is the forecast; faded is Speed on the field right now. Toggles don\'t set Tailwind or Trick Room.</p>' : '<p class="hint">Toggle Our TW / Their TW / TR to preview the order without changing the battle.</p>'}
      </section>
    </div>
    ${replay ? `${replayNav(replay)}</div>` : `
    <div class="step-nav">
      <button data-battle-step="pick">← Back</button>
      <span class="step-end"><button data-battle-result="loss">We lost</button><button class="primary" data-battle-result="win">We won</button></span>
    </div>`}`;
}

function battleSummary(ctx, forfeit = false) {
  const b = ctx.b;
  const fainted = new Set(b.fainted);
  const lost = ctx.mine.filter((m) => fainted.has(m.tag)).map((m) => m.f.name);
  const left = ctx.mine.length - lost.length;
  const backs = [...new Set(b.seen)].filter((k) => state.data.opponent.includes(k) && !b.leads.includes(k));
  const turns = b.log.length ? Math.max(...b.log.map((e) => e.turn)) : 0;
  return { lost, left, backs, turns, score: winScore(b, ctx.mine.map((m) => m.tag), forfeit) };
}

function stepDone(ctx) {
  const b = ctx.b;
  const s = battleSummary(ctx);
  return `
    <section class="card result-card ${b.result ?? ''}">
      <h3>${b.result === 'win' ? `Win${s.score ? ` ${s.score}` : ''}` : b.result === 'loss' ? 'Loss' : 'Result'}</h3>
      <p>${ctx.plan ? `${esc(ctx.plan.title)}: ` : ''}${ctx.mine.map((m) => esc(m.f.name)).join(', ')} vs ${state.data.opponent.map(esc).join(', ')}.</p>
      <p class="muted">They led ${nameList(b.leads.map(esc)) || 'with ?'}${s.backs.length ? ` and brought ${nameList(s.backs.map(esc))}` : ''}. ${s.lost.length ? `You lost ${nameList(s.lost.map(esc))}.` : 'No allied KOs recorded.'}${s.turns ? ` ${b.log.length} moves logged over ${s.turns} turn${s.turns === 1 ? '' : 's'}.` : ''}</p>
      <textarea rows="3" data-root-path="battle.note" placeholder="What happened? What would you do differently? (optional)">${esc(b.note)}</textarea>
      <div class="step-nav">
        <button data-battle-step="play">← Back</button>
        ${b.log.length ? '<button data-bt-view="1">Replay from turn 1</button>' : ''}
        <button class="primary" data-action="save-battle">Save to the battle log and start the next battle</button>
      </div>
    </section>
    ${battleHistory()}`;
}

function battleHistory() {
  const all = state.data.battles;
  const shown = state.btHistoryAll ? all.length : 8;
  const list = all.map((x, i) => ({ x, i })).slice(-shown).reverse();
  if (!list.length) return '';
  return `
    <section class="card">
      <h3>Recent battles${all.length > 8 ? ` <button class="link" data-action="history-all">${state.btHistoryAll ? 'Show the last 8' : `Show all ${all.length}`}</button>` : ''}</h3>
      <ul class="bt-history">${list.map(({ x, i }) => `
        <li class="${x.result}">
          <b>${x.result === 'win' ? 'Win' : x.result === 'loss' ? 'Loss' : 'No result'}${x.score ? ` ${x.score}` : ''}</b>
          <span class="muted">${esc(x.date)}</span> vs ${x.opponent.map(esc).join(', ')}${x.plan ? ` <span class="muted">· ${esc(x.plan)}</span>` : ''}
          ${x.turns?.length ? `<button class="small replay-btn" data-bt-replay="${i}" data-bt-turn="1" title="Step through it turn by turn on the battle layout">▶ Replay</button>` : ''}
          ${x.note ? `<p>${esc(x.note)}</p>` : ''}
          ${x.turns?.length ? pastTurns(x.turns, x.advice, x.blocked) : ''}
        </li>`).join('')}</ul>
    </section>`;
}

// A saved battle's turn log, read-only: ours in real HP, theirs in %. advice: { turn: [{ by, move, target }] }, what
// the page suggested; shown where ours did something else.
function pastTurns(turns, advice = {}, blocked = []) {
  const name = (tag) => {
    const [side, ...rest] = tag.split(':');
    const key = rest.join(':');
    const p = side === 'you' ? byId(key) : null;
    return p ? p.nickname || p.species : key;
  };
  const lost = (tag, v) => {
    const p = tag.startsWith('you:') ? byId(tag.slice(4)) : null;
    return p ? `${Math.round((v.drop * statsFor(p).hp) / 100)} HP` : `${Math.round(v.drop)}%`;
  };
  const line = (e) => {
    const hits = Object.entries(e.dmg ?? {});
    const only = hits.length === 1 && hits[0][0] === e.target;
    const dmg = hits.map(([k, v]) => `${only ? '' : `${esc(name(k))} `}−${lost(k, v)}${v.left === 0 ? ' (KO)' : ''}${isCrit(e, k) ? ' (crit)' : ''}`).join(', ');
    const sug = advice[e.turn]?.find((p) => p.by === e.by);
    const other = sug && (sug.move !== e.move || (sug.target && e.target && sug.target !== e.target));
    const tip = other ? ` <small class="muted past-sug">suggested ${esc(sug.move)}${sug.target ? ` → ${esc(name(sug.target))}` : ''}</small>` : '';
    return `<li class="${e.by.startsWith('you:') ? 'you' : 'them'}"><span><b>${esc(name(e.by))}</b> ${esc(e.move)}${e.target ? ` <span class="muted">→</span> ${esc(name(e.target))}` : ''}${dmg ? ` <span class="dmg">${dmg}</span>` : ''}${tip}</span></li>`;
  };
  const nums = [...new Set(turns.map((e) => e.turn))];
  return `
    <details class="earlier"><summary>${nums.length} turn${nums.length === 1 ? '' : 's'}, ${turns.length} moves</summary>
      ${nums.map((t) => `<h5>Turn ${t}${blocked.includes(t) ? ' <small class="cam-blocked">camera blocked: moves may be missing</small>' : ''}</h5><ol class="turn-log">${turns.filter((e) => e.turn === t).map(line).join('')}</ol>`).join('')}
    </details>`;
}

function saveBattle(forfeit = false) {
  const ctx = battleCtx();
  const b = ctx.b;
  const s = battleSummary(ctx, forfeit);
  const advice = Object.fromEntries((b.snapshots ?? []).filter((x) => x.advice?.length).map((x) => [x.turn, x.advice]));
  state.data.battles.push({
    date: new Date().toISOString().slice(0, 10),
    result: b.result,
    score: s.score,
    plan: ctx.plan?.title ?? null,
    lineup: ctx.mine.map((m) => m.p.id),
    opponent: [...state.data.opponent],
    leads: [...b.leads],
    brought: [...new Set([...b.leads, ...b.seen])],
    fainted: [...b.fainted],
    ...(b.mega.length ? { mega: [...b.mega] } : {}),
    turns: b.log.filter((e) => !e.planned).map((e) => ({ ...e })),
    ...(Object.keys(advice).length ? { advice } : {}),
    // Each turn as it started, for the replay (the advice is kept above).
    ...(b.snapshots?.length ? { snapshots: b.snapshots.map(({ advice: _, ...s }) => s) } : {}),
    ...(Object.keys(b.abilities ?? {}).length ? { abilities: { ...b.abilities } } : {}),
    ...(Object.keys(b.maxHp ?? {}).length ? { maxHp: { ...b.maxHp } } : {}),
    ...(b.blocked?.length ? { blocked: [...b.blocked] } : {}),
    note: b.note.trim(),
  });
  state.data.battle = newBattle();
  state.data.opponent = [];
  state.weather = 'auto';
  state.btView = null;
  markEdited();
  toast('Saved to the battle log');
}

function faint(b, tag) {
  const [side, ...rest] = tag.split(':');
  const key = rest.join(':');
  b.field[side] = b.field[side].filter((k) => k !== key);
  if (!b.fainted.includes(tag)) b.fainted = [...b.fainted, tag];
  b.hp[tag] = 0;
  delete b.status[tag];
  if (b.boosts) delete b.boosts[tag];
  // It can't make the move planned for it any more, and moves planned at it go to the one left on its side.
  b.log = b.log.filter((e) => !(e.planned && e.by === tag));
  const left = b.field[side].filter((k) => !b.fainted.includes(`${side}:${k}`));
  retarget(b, tag, left.length === 1 ? `${side}:${left[0]}` : undefined);
}

// Our planned moves aimed at a Pokémon that left the field hit whoever is there now.
function retarget(b, from, to) {
  for (const e of turnLog(b)) {
    if (!e.planned || e.target !== from) continue;
    if (to) e.target = to;
    else delete e.target;
  }
}

function unfaint(b, tag) {
  if (!b.fainted.includes(tag)) return;
  b.fainted = b.fainted.filter((x) => x !== tag);
  const side = tag.startsWith('you:') ? 'you' : 'them';
  const key = tag.slice(tag.indexOf(':') + 1);
  if (b.field[side].length < 2 && !b.field[side].includes(key)) b.field[side].push(key);
}

// This turn's log: what happened, in order, then our planned moves (planned: true) that haven't happened yet.
const turnLog = (b) => b.log.filter((e) => e.turn === b.turn);
// Where the next thing that happens goes: after what already happened, before what's still planned.
function insertAt(b) {
  let k = b.log.length;
  while (k > 0 && b.log[k - 1].turn === b.turn && b.log[k - 1].planned) k--;
  return k;
}

// Could this logged move have hit that Pokémon? (Status moves, moves aimed elsewhere and type immunities can't.)
// e.spread: the camera saw a move we don't know yet hit more than one.
function canHit(ctx, e, tag) {
  if (!e || e.by === tag) return false;
  if (e.dmg?.[tag]) return true;
  const mv = moveOf(ctx, e.by, e.move);
  if (mv?.cls === 'status' || NO_TARGET.has(e.move)) return false;
  if (mv && !canAffect(fighterOf(ctx, e.by), fighterOf(ctx, tag), mv, abilityKnown(ctx, tag))) return false;
  if (e.target) return e.target === tag;
  if (e.spread && !mv) return true;
  if (tag.slice(0, 3) === e.by.slice(0, 3)) return !!mv?.ally;
  return !!mv?.spread || needsTarget(ctx, e);
}

// Set HP on the field. The damage goes on the latest move this turn that could have hit it (not a Wish or Protect after it).
// If that one already has its damage, or nothing could have, our planned move aimed at it is what just happened.
function setHp(b, tag, v) {
  const ctx = battleCtx();
  const last = [...turnLog(b)].reverse().find((e) => !e.planned && canHit(ctx, e, tag));
  const planned = v < hpOf(tag) && !(last && !last.dmg?.[tag]) && turnLog(b).find((e) => e.planned && canHit(ctx, e, tag));
  if (planned) return setEntryHp(b, confirmEntry(b, planned), tag, v);
  if (last && (v < hpOf(tag) || last.dmg?.[tag])) return setEntryHp(b, last, tag, v);
  b.hp[tag] = v;
  if (v === 0) faint(b, tag);
  else unfaint(b, tag);
}

// HP left after one logged move hit it. Later hits this turn keep their damage, so the current HP shifts by the same amount.
function setEntryHp(b, e, tag, v) {
  const cur = hpOf(tag);
  const old = e.dmg?.[tag];
  const before = old ? old.left + old.drop : cur;
  const now = Math.max(0, Math.min(100, round2(cur + v - (old ? old.left : cur))));
  const dmg = { ...(e.dmg ?? {}) };
  if (before - v > 0) dmg[tag] = { drop: round2(before - v), left: v };
  else delete dmg[tag];
  e.dmg = dmg;
  if (e.target === undefined && !e.spread && tag !== e.by && needsTarget(battleCtx(), e)) e.target = tag;
  b.hp[tag] = now;
  if (now === 0) faint(b, tag);
  else unfaint(b, tag);
}

// The field as a turn starts, so past turns can be looked at again.
const TURN_STATE = ['turn', 'field', 'hp', 'status', 'fainted', 'weather', 'terrain', 'tailwind', 'theirTailwind', 'trickRoom', 'boosts', 'mega', 'abilities'];
function takeSnapshot(b) {
  if (b.editing) return;
  const snap = JSON.parse(JSON.stringify(Object.fromEntries(TURN_STATE.map((k) => [k, b[k]]))));
  // What the page suggested for ours as the turn started, to check later against what was picked.
  if (b === state.data.battle && state.meta && !capturePause(state.camera, b)) {
    const ctx = battleCtx();
    const { oursOn, theirsOn } = onField(ctx);
    const picks = [];
    if (oursOn.length && theirsOn.length) turnOneAdvice(ctx, oursOn, theirsOn, picks);
    if (picks.length) snap.advice = picks;
  }
  b.snapshots = [...b.snapshots.filter((s) => s.turn !== b.turn), snap].sort((x, y) => x.turn - y.turn);
}

// Tailwind, Trick Room and weather go up when the move happens (not when it's only planned).
function applyEffects(b, e) {
  if (e.move === 'Tailwind') b[e.by.startsWith('you:') ? 'tailwind' : 'theirTailwind'] = EFFECTS.tailwind[1];
  if (e.move === 'Trick Room') b.trickRoom = b.trickRoom ? 0 : EFFECTS.trickRoom[1];
  if (WEATHER_MOVES[e.move]) {
    e.prevWeather = b.weather;
    b.weather = { kind: WEATHER_MOVES[e.move], turns: WEATHER_TURNS };
  }
  if (TERRAIN_MOVES[e.move]) {
    e.prevTerrain = b.terrain ?? null;
    b.terrain = { kind: TERRAIN_MOVES[e.move], turns: TERRAIN_TURNS };
  }
}

function undoEffects(b, e) {
  if (e.move === 'Tailwind') b[e.by.startsWith('you:') ? 'tailwind' : 'theirTailwind'] = 0;
  if (e.move === 'Trick Room') b.trickRoom = b.trickRoom ? 0 : EFFECTS.trickRoom[1];
  if ('prevWeather' in e) b.weather = e.prevWeather;
  if ('prevTerrain' in e) b.terrain = e.prevTerrain;
  delete e.prevWeather;
  delete e.prevTerrain;
}

// The only Pokémon a single-target move can be aimed at, if there's just one.
function autoTarget(ctx, e) {
  if (e.target !== undefined || !needsTarget(ctx, e)) return;
  const foe = e.by.startsWith('you:') ? 'them' : 'you';
  const F = battleField(ctx);
  if (F[foe].length === 1) e.target = `${foe}:${F[foe][0]}`;
}

// Something happened: a Pokémon used a move. One move per Pokémon per turn, so tapping it again doesn't log it twice.
function logMove(b, by, move, quiet = false) {
  if (!turnLog(b).length) takeSnapshot(b);
  const ctx = battleCtx();
  const name = tagName(ctx, by);
  const done = turnLog(b).find((e) => e.by === by && !e.planned);
  if (done) {
    if (done.move === move) {
      if (!quiet) toast(`${name}'s ${move} is already logged this turn`);
      return done;
    }
    undoEffects(b, done);
    done.move = move;
    if (!needsTarget(ctx, done)) delete done.target;
    applyEffects(b, done);
    toast(`Changed ${name}'s move to ${move}`);
    return done;
  }
  const planned = turnLog(b).find((e) => e.by === by && e.planned);
  if (planned) {
    planned.move = move;
    return confirmEntry(b, planned);
  }
  const e = { turn: b.turn, by, move };
  autoTarget(ctx, e);
  b.log.splice(insertAt(b), 0, e);
  applyEffects(b, e);
  return e;
}

// Our move for this turn, before it happens. Tapping the same move again un-plans it.
function planMove(b, by, move) {
  const ctx = battleCtx();
  if (turnLog(b).some((e) => e.by === by && !e.planned)) return logMove(b, by, move);
  if (!turnLog(b).length) takeSnapshot(b);
  let e = turnLog(b).find((x) => x.by === by && x.planned);
  if (e?.move === move) {
    b.log.splice(b.log.indexOf(e), 1);
    e = null;
  } else if (e) {
    e.move = move;
    delete e.target;
    autoTarget(ctx, e);
  } else {
    e = { turn: b.turn, by, move, planned: true };
    autoTarget(ctx, e);
    b.log.push(e);
  }
  sortPlanned(b, ctx);
  return e;
}

// Plan the suggested move for each of ours that has nothing planned or logged yet. Returns how many it planned.
function planSuggested(b) {
  if (capturePause(state.camera, b)) return 0;
  const ctx = battleCtx();
  const { oursOn, theirsOn } = onField(ctx);
  const picks = [];
  if (oursOn.length && theirsOn.length) turnOneAdvice(ctx, oursOn, theirsOn, picks);
  let n = 0;
  for (const p of picks) {
    if (turnLog(b).some((e) => e.by === p.by)) continue;
    const e = planMove(b, p.by, p.move);
    if (e && p.target && needsTarget(ctx, e)) e.target = p.target;
    n++;
  }
  return n;
}

// Which of two moves goes first: priority, then Speed (Trick Room flips it). Negative when x goes first.
function moveOrder(ctx) {
  const key = (e) => {
    const x = ctx.mine.find((m) => m.tag === e.by) ?? ctx.opps.find((o) => o.tag === e.by);
    const mv = moveOf(ctx, e.by, e.move);
    const spe = !x?.f ? 0 : e.by.startsWith('you:') ? ourSpe(ctx, x) : theirSpe(ctx, x);
    return { pri: x?.f && mv ? priorityOf(x.f, mv, ctx.terrain) : 0, spe };
  };
  return (x, y) => {
    const a = key(x);
    const c = key(y);
    return c.pri - a.pri || (ctx.tr ? a.spe - c.spe : c.spe - a.spe);
  };
}

function sortPlanned(b, ctx) {
  const planned = b.log.filter((e) => e.turn === b.turn && e.planned);
  b.log = b.log.filter((e) => !planned.includes(e));
  planned.sort(moveOrder(ctx));
  b.log.push(...planned);
}

// A planned move happened: it goes right after the last thing that happened.
function confirmEntry(b, e) {
  b.log.splice(b.log.indexOf(e), 1);
  delete e.planned;
  b.log.splice(insertAt(b), 0, e);
  applyEffects(b, e);
  return e;
}

// Planned moves nobody confirmed happened too: each goes before the first logged move it would beat on priority and Speed.
function settlePlanned(b) {
  const first = moveOrder(battleCtx());
  for (const e of turnLog(b).filter((x) => x.planned)) {
    b.log.splice(b.log.indexOf(e), 1);
    delete e.planned;
    const after = b.log.find((x) => x.turn === b.turn && !x.planned && first(e, x) < 0);
    b.log.splice(after ? b.log.indexOf(after) : insertAt(b), 0, e);
    applyEffects(b, e);
  }
}

function endTurn(b) {
  if (b.editing) return finishEdit(b);
  settlePlanned(b);
  b.turn += 1;
  delete b.cameIn;
  for (const k of Object.keys(EFFECTS)) b[k] = Math.max(0, b[k] - 1);
  if (b.weather) b.weather = b.weather.turns > 1 ? { ...b.weather, turns: b.weather.turns - 1 } : null;
  if (b.terrain) b.terrain = b.terrain.turns > 1 ? { ...b.terrain, turns: b.terrain.turns - 1 } : null;
  takeSnapshot(b);
}

// How a later state (k turn ends after the fixed turn) changes when the fixed turn ended on `after` instead of `before`.
function carryFix(s, before, after, k) {
  const tick = (v) => Math.max(0, v - k);
  const tickW = (w) => (w && w.turns > k ? { ...w, turns: w.turns - k } : null);
  const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  for (const key of Object.keys(EFFECTS)) {
    if (after[key] !== before[key] && s[key] === tick(before[key])) s[key] = tick(after[key]);
  }
  for (const key of ['weather', 'terrain']) {
    if (!same(after[key], before[key]) && same(s[key], tickW(before[key]))) s[key] = tickW(after[key]);
  }
  for (const t of new Set([...Object.keys(before.hp), ...Object.keys(after.hp)])) {
    const d = (after.hp[t] ?? 100) - (before.hp[t] ?? 100);
    const cur = s.hp[t] ?? 100;
    if (d && cur > 0) s.hp[t] = Math.max(1, Math.min(100, round2(cur + d)));
  }
  for (const t of new Set([...Object.keys(before.status), ...Object.keys(after.status)])) {
    if (after.status[t] === before.status[t] || s.status[t] !== before.status[t]) continue;
    if (after.status[t]) s.status[t] = after.status[t];
    else delete s.status[t];
  }
  for (const t of after.fainted.filter((x) => !before.fainted.includes(x) && !s.fainted.includes(x))) {
    s.fainted.push(t);
    s.hp[t] = 0;
    const [side, key] = [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)];
    s.field[side] = s.field[side].filter((x) => x !== key);
  }
  for (const t of before.fainted.filter((x) => !after.fainted.includes(x) && s.fainted.includes(x))) {
    s.fainted = s.fainted.filter((x) => x !== t);
    s.hp[t] = after.hp[t] ?? 100;
  }
}

function finishEdit(b) {
  const { turn: n, saved, before } = b.editing;
  settlePlanned(b);
  const after = structuredClone(Object.fromEntries(TURN_STATE.map((k) => [k, b[k]])));
  for (const s of [...saved.snapshots.filter((x) => x.turn > n), saved]) carryFix(s, before, after, s.turn - n);
  const later = saved.log.filter((e) => e.turn > n);
  for (const e of later) {
    for (const [t, v] of Object.entries(e.dmg ?? {})) {
      const d = (after.hp[t] ?? 100) - (before.hp[t] ?? 100);
      if (d && v.left > 0) v.left = Math.max(1, Math.min(100, round2(v.left + d)));
    }
  }
  const fixed = { log: [...b.log.filter((e) => e.turn <= n), ...later], snapshots: [...b.snapshots.filter((s) => s.turn <= n), ...saved.snapshots.filter((s) => s.turn > n)] };
  const keep = { mega: b.mega, maxHp: b.maxHp, seen: [...new Set([...saved.seen, ...b.seen])] };
  delete b.editing;
  Object.assign(b, saved, fixed, keep);
  if (b.result) b.step = 'done';
}

function sendIn(b, side, key, outKey = null) {
  const live = b.field[side].filter((k) => !b.fainted.includes(`${side}:${k}`) && k !== outKey);
  if (live.includes(key)) return null;
  if (live.length >= 2) return 'Both spots are taken: switch one out or mark it fainted first';
  b.field[side] = [...live, key];
  // Stat changes go away when it leaves the field.
  if (b.boosts) delete b.boosts[`${side}:${key}`];
  // Anything but a lead coming out on turn 1 is a switch or a replacement: it doesn't move until next turn.
  const lead = b.turn === 1 && !outKey && (side === 'you' ? (b.lineup?.length ?? 0) <= 2 : b.leads.includes(key));
  if (!lead) b.cameIn = [...new Set([...(b.cameIn ?? []), `${side}:${key}`])];
  for (const e of turnLog(b)) {
    if (e.planned && e.target?.startsWith(`${side}:`) && !b.field[side].includes(e.target.slice(side.length + 1))) e.target = `${side}:${key}`;
  }
  if (side === 'them' && !b.leads.includes(key) && !b.seen.includes(key)) b.seen = [...b.seen, key];
  const ctx = battleCtx();
  setField(b, side === 'you' ? ctx.mine.find((m) => m.p.id === key) : ctx.opps.find((o) => o.key === key));
  return null;
}

// ---------- quick log: type what happened ----------

// Everyone the quick log can name: our four and their six, with the moves each one might use.
function quickMons(ctx) {
  const F = battleField(ctx);
  return [
    ...ctx.mine.filter((m) => !F.fainted.has(m.tag)).map((m) => ({
      tag: m.tag, side: 'you', field: F.you.includes(m.p.id),
      names: [m.p.species, m.p.nickname, m.f.name].filter(Boolean), moves: buildFor(m.p).moves.filter(Boolean),
    })),
    ...ctx.opps.filter((o) => !F.fainted.has(o.tag)).map((o) => ({
      tag: o.tag, side: 'them', field: F.them.includes(o.key), names: [o.info.name, o.key],
      moves: [...new Set([...o.revealed, ...(o.info.meta?.moves ?? []).map((mv) => mv.name), ...learnableMoves(o)])],
    })),
  ];
}

// HP % from a typed number: ours in real HP unless it says %, theirs in %; "-30" means it lost that much.
function typedHp(ctx, tag, h, before) {
  const max = maxHpOf(ctx, tag);
  const pct = max && h.unit !== 'pct' ? (h.value / max) * 100 : h.value;
  return Math.max(0, Math.min(100, round2(h.drop ? before - pct : pct)));
}

function applyClause(b, c) {
  const ctx = battleCtx();
  const side = (tag) => tag.slice(0, tag.indexOf(':'));
  const key = (tag) => tag.slice(tag.indexOf(':') + 1);
  switch (c.kind) {
    case 'end': endTurn(b); return null;
    case 'plan': return planSuggested(b) ? null : 'Nothing to suggest: your moves are already planned';
    case 'mega':
      if (!(c.tag.startsWith('you:') ? byId(key(c.tag))?.mega : ctx.opps.find((o) => o.tag === c.tag)?.info.meta?.megas.length)) return `${tagName(ctx, c.tag)} has no Mega Evolution to track`;
      markMega(b, c.tag, true);
      return null;
    case 'in': return sendIn(b, side(c.tag), key(c.tag), c.out ? key(c.out) : null);
    case 'out': b.field[side(c.tag)] = b.field[side(c.tag)].filter((k) => k !== key(c.tag)); return null;
    case 'faint': {
      // Fainting right after a hit: that hit took the rest (its HP may have been read while the bar was still draining).
      const last = [...turnLog(b)].reverse().find((e) => !e.planned);
      if (last && hpOf(c.tag) > 0 && (canHit(ctx, last, c.tag) || (last.by === c.tag && last.dmg?.[c.tag]))) setEntryHp(b, last, c.tag, 0);
      faint(b, c.tag);
      return null;
    }
    case 'crit': {
      const e = [...turnLog(b)].reverse().find((x) => !x.planned && (!c.tag || canHit(ctx, x, c.tag)));
      if (!e) return 'No move this turn to mark as a critical hit';
      e.crit = [...new Set([...(e.crit ?? []), c.tag ?? e.target ?? '*'])];
      return null;
    }
    case 'status':
      if (c.status) b.status[c.tag] = c.status;
      else delete b.status[c.tag];
      return null;
    case 'ability':
      if (c.tag.startsWith('them:')) b.abilities = { ...b.abilities, [c.tag]: c.ability };
      return null;
    case 'boost': {
      const cur = { ...(b.boosts?.[c.tag] ?? {}) };
      for (const [k, n] of Object.entries(c.boosts)) {
        cur[k] = Math.max(-6, Math.min(6, (cur[k] ?? 0) + n));
        if (!cur[k]) delete cur[k];
      }
      b.boosts = { ...b.boosts, [c.tag]: cur };
      return null;
    }
    case 'hp': {
      const v = typedHp(ctx, c.tag, c.hp[0], hpOf(c.tag));
      if (!c.cause) {
        setHp(b, c.tag, v);
        return null;
      }
      b.hp[c.tag] = v;
      if (v === 0) faint(b, c.tag);
      else unfaint(b, c.tag);
      return null;
    }
    case 'weather': b.weather = c.value ? { kind: c.value, turns: b.weather?.kind === c.value ? b.weather.turns : WEATHER_TURNS } : null; return null;
    case 'terrain': b.terrain = c.value ? { kind: c.value, turns: b.terrain?.kind === c.value ? b.terrain.turns : TERRAIN_TURNS } : null; return null;
    default: {
      const e = logMove(b, c.by, c.move, true);
      const mv = moveOf(ctx, c.by, c.move);
      if (c.spread && !mv) {
        e.spread = true;
        delete e.target;
      } else if (c.target && !mv?.spread && !c.spread && c.target !== c.by) e.target = c.target;
      const foe = c.by.startsWith('you:') ? 'them' : 'you';
      const F = battleField(ctx);
      const hitTags = c.hp.map((h) => h.tag).filter((t) => t && t !== c.by);
      for (const h of c.hp) {
        const tag = h.tag ?? e.target ?? (F[foe].length === 1 ? `${foe}:${F[foe][0]}` : null);
        if (!tag) return `Whose HP is ${h.value}? Put a name before the number`;
        // HP this move can't have caused (Trick Room, or read late after a partner's hit) goes on the move that could.
        // Its own HP only stays on a move that costs HP (recoil, Life Orb, contact into Rough Skin).
        const recoil = tag === e.by && hurtsUser(fighterOf(ctx, e.by), mv, (hitTags.length ? hitTags : [e.target]).map((t) => t && fighterOf(ctx, t)));
        if (!recoil && !canHit(ctx, e, tag)) {
          setHp(b, tag, typedHp(ctx, tag, h, hpOf(tag)));
          continue;
        }
        const before = e.dmg?.[tag] ? e.dmg[tag].left + e.dmg[tag].drop : hpOf(tag);
        setEntryHp(b, e, tag, typedHp(ctx, tag, h, before));
      }
      return null;
    }
  }
}

// ---------- camera: notes read off the TV by another device (capture.html) ----------

// Camera mode: notes log themselves as they come in. The battle starts when the leads come out, a turn ends when the
// move menu comes back, their Pokémon join their team as they show up (ours join the lineup), and the result saves
// the battle. The one thing it asks is who a nickname is. Notes are claimed first so two open tabs never log one twice.
let cameraTab = null;

async function pollCamera() {
  if (!state.data || state.camera.busy) return;
  state.camera.busy = true;
  try {
    const response = await fetch('/api/capture', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Capture unavailable');
    const { live, blocked, notes } = await response.json();
    const before = JSON.stringify([state.camera.live, state.camera.blocked, state.camera.notes, state.camera.ask, state.camera.failed]);
    if (state.data.battle.step !== 'play') state.camera.interrupted = false;
    else if (blocked || (!live && (state.camera.live || state.data.battle.cameraTeam))) state.camera.interrupted = true;
    state.camera.live = live;
    state.camera.blocked = live && blocked;
    state.camera.notes = notes;
    // Only a tab showing the Battle page logs (any open tab could claim the notes).
    const logged = state.page === 'battle' && state.meta && !state.data.battle.editing && !isDirty() && !state.saving && (await autoLog(notes));
    // A render held back while someone typed happens once they stop.
    if (logged || JSON.stringify([state.camera.live, state.camera.blocked, state.camera.notes, state.camera.ask, state.camera.failed]) !== before) state.camera.stale = true;
    if (state.camera.stale && state.page === 'battle' && !editingNow()) {
      state.camera.stale = false;
      requestRender();
    }
  } catch {
    if (state.camera.live) {
      state.camera.live = state.camera.blocked = false;
      state.camera.interrupted = state.data.battle.step === 'play';
      if (state.page === 'battle') requestRender();
    }
  } finally {
    state.camera.busy = false;
  }
}

function cameraHandled(ids) {
  const gone = new Set(ids);
  state.camera.notes = state.camera.notes.filter((n) => !gone.has(n.id));
  fetch('/api/capture/handled', { method: 'POST', body: JSON.stringify({ ids }) }).catch(() => {});
}

// A nickname nobody has named yet in this note: { side, nick }.
function unnamed(n) {
  const r = (n.refs ?? []).find((x) => x.nick && !(state.data.battle.nicknames ?? {})[`${x.them ? 'them' : 'you'}:${x.mon}`]);
  return r ? { side: r.them ? 'them' : 'you', nick: r.mon } : null;
}

// What a note tells about who their nicknamed ones are, kept in battle.nickClues ({ 'them:<nick>': [clue…] }, each
// with the note's id so a note read again adds nothing): its Mega Stone or Mega Evolution, its moves and abilities,
// and how effective our moves were on it.
function nickClues(n) {
  const b = state.data.battle;
  const add = (nick, clue) => {
    const k = `them:${nick}`;
    const list = b.nickClues?.[k] ?? [];
    if (list.some((c) => c.id === clue.id)) return;
    b.nickClues = { ...b.nickClues, [k]: [...list, clue] };
  };
  const actor = n.refs?.[0];
  if (actor?.them && actor.nick) {
    if (n.identify) add(actor.mon, { id: `${n.id}s`, species: n.identify });
    if (n.move) add(actor.mon, { id: `${n.id}m`, move: n.move });
    if (n.ability) add(actor.mon, { id: `${n.id}a`, ability: n.ability });
  }
  for (const [i, x] of (n.effects ?? []).entries()) {
    if (!x.them || !x.nick || actor?.them) continue;
    const m = battleCtx().mine.find((o) => o.p.id === ourId(actor.mon));
    const mv = m?.f.moves.find((v) => v.name === n.move);
    if (mv) add(x.mon, { id: `${n.id}e${i}`, eff: x.eff, type: moveType(m.f, mv), move: n.move });
  }
}

// Their team as nickname candidates: types of each form, abilities, usual moves.
function nickCandidate(name) {
  const m = metaFor(name);
  if (!m) return null;
  return {
    name,
    forms: [m.types, ...(m.megas ?? []).map((x) => x.types)],
    abilities: [...m.abilities.map((a) => a.name), ...(m.megas ?? []).map((x) => x.ability)],
    moves: m.moves,
    usage: m.usage,
  };
}

// Who a nickname of theirs could be: their team, less the ones that are someone else.
function nickOptions(key) {
  const b = state.data.battle;
  const now = b.nicknames?.[key];
  const others = new Set(Object.entries(b.nicknames ?? {}).filter(([k]) => k !== key && k.startsWith('them:')).map(([, v]) => v));
  const present = new Set([...b.field.them, ...b.fainted, ...b.log.flatMap((e) => [e.by, e.target]), ...Object.keys(b.hp)]
    .filter((t) => t?.startsWith('them:')).map((t) => t.slice(5)));
  return state.data.opponent.filter((s) => s === now || (!others.has(s) && !present.has(s))).map(nickCandidate).filter(Boolean);
}

// Name a nickname of theirs from its clues: a guess (battle.nickGuess) until a Mega Stone, a Mega Evolution, the
// clues leaving only one, or you say so. A guess that changes renames it everywhere in the battle.
function guessNick(nick) {
  const b = state.data.battle;
  const key = `them:${nick}`;
  const clues = b.nickClues?.[key] ?? [];
  const now = b.nicknames?.[key];
  const sure = clues.find((c) => c.species);
  if (now && !b.nickGuess?.[key] && (!sure || sure.species === now)) return;
  const odds = nickOdds(clues, nickOptions(key));
  const pick = pickNick(odds, now);
  if (!pick) return;
  if (now && now !== pick) renameTheirs(b, now, pick);
  b.nicknames = { ...b.nicknames, [key]: pick };
  const guess = { ...b.nickGuess };
  if (sure || (odds.length === 1 && clues.length)) delete guess[key];
  else guess[key] = true;
  b.nickGuess = guess;
}

// One of theirs was logged as the wrong species: move everything it did to the right one.
function renameTheirs(b, from, to) {
  const json = JSON.stringify({ ...b, nicknames: undefined }).split(`"them:${from}"`).join(`"them:${to}"`);
  const next = JSON.parse(json);
  const plain = (list) => list?.map((x) => (x === from ? to : x));
  next.field.them = plain(next.field.them);
  next.leads = plain(next.leads);
  next.seen = plain(next.seen);
  for (const s of next.snapshots ?? []) if (s.field) s.field.them = plain(s.field.them);
  Object.assign(b, next, { nicknames: b.nicknames });
}

// You said who a nickname is.
function confirmNick(key, name) {
  const b = state.data.battle;
  const now = b.nicknames?.[key];
  if (now && now !== name && key.startsWith('them:')) renameTheirs(b, now, name);
  b.nicknames = { ...b.nicknames, [key]: name };
  const guess = { ...b.nickGuess };
  delete guess[key];
  b.nickGuess = guess;
}

// A nickname nobody has named that reads like one already named ("AD" for "AUW"): the one it's like, if only one is,
// among that side's ones on the field (or, coming in, not fainted).
function nickFromKnown(n) {
  const ask = unnamed(n);
  if (!ask) return;
  const b = state.data.battle;
  const coming = / in$/.test(n.text);
  const can = Object.entries(b.nicknames ?? {}).filter(([k, v]) => k.startsWith(`${ask.side}:`)
    && (coming ? !b.fainted.includes(`${ask.side}:${v}`) : b.field[ask.side].includes(v))
    && nickLike(ask.nick, k.slice(ask.side.length + 1)));
  if (new Set(can.map(([, v]) => v)).size === 1) b.nicknames = { ...b.nicknames, [`${ask.side}:${ask.nick}`]: can[0][1] };
}

async function autoLog(notes) {
  const ready = [];
  for (const n of notes) {
    if (!n.final) break;
    ready.push(n);
  }
  for (const n of ready) {
    nickFromKnown(n);
    nickClues(n);
    for (const r of [...(n.refs ?? []), ...(n.effects ?? [])]) if (r.them && r.nick) guessNick(r.mon);
  }
  const stop = ready.findIndex(unnamed);
  state.camera.ask = stop < 0 ? null : unnamed(ready[stop]);
  const take = stop < 0 ? ready : ready.slice(0, stop);
  if (!take.length) return;
  const res = await fetch('/api/capture/claim', { method: 'POST', body: JSON.stringify({ ids: take.map((n) => n.id) }) });
  const mine = new Set((await res.json()).ids);
  let changed = false;
  for (const n of take.filter((x) => mine.has(x.id))) {
    const err = applyNote(n);
    if (err) state.camera.failed = [...state.camera.failed, { text: n.text, err }].slice(-6);
    else {
      state.camera.unsaved.push(n);
      if (state.camera.live && !state.camera.blocked && (n.refs?.length || n.text === 'next')) state.camera.interrupted = false;
    }
    changed = true;
  }
  state.camera.notes = state.camera.notes.filter((n) => !mine.has(n.id));
  if (changed) markEdited();
  return changed;
}

// Ours by species or nickname, from the team first.
function ourId(name) {
  const k = toId(name);
  const fits = (p) => toId(p.species) === k || (p.nickname && toId(p.nickname) === k);
  return (teamIds().map(byId).find(fits) ?? allPokemon().find(fits))?.id ?? null;
}

// One of ours came out: it's in the lineup, and the plan that brings the most of what we've shown is the picked one.
function bringOurs(b, id) {
  if (b.lineup.includes(id) || b.lineup.length >= 4) return;
  b.lineup = [...b.lineup, id];
  const plans = allPlans();
  const known = [...new Set([...b.lineup, ...(b.picks ?? [])])];
  const count = (plan) => known.filter((x) => plan.slots.includes(x)).length + (plan.slots[0] === b.lineup[0] || plan.slots[1] === b.lineup[0] ? 0.5 : 0);
  const cur = activePlan();
  const best = plans.map((plan, i) => ({ i, n: count(plan) })).sort((x, y) => y.n - x.n || x.i - y.i)[0];
  if (best && best.n >= 1 && (!cur || count(cur) < best.n)) setActiveFromFlatIndex(best.i);
}

// Their Pokémon came out: it's on their team. The game says "Ninetales" for Alolan Ninetales too, so a name with
// regional forms is the form most players use.
function bringTheirs(name) {
  const same = (k) => toId(k) === toId(name) || toId(k.split('-')[0]) === toId(name);
  const b = state.data.battle;
  const key = state.data.opponent.find(same);
  const form = key ?? (state.meta?.species ?? []).find((s) => same(s.name))?.name ?? name;
  // One the camera wasn't sure about settles it (a runner-up takes its guess's place).
  const doubt = Object.entries(b.doubts ?? {}).find(([, options]) => options.includes(form));
  if (doubt) {
    const [slot, options] = doubt;
    const at = state.data.opponent.indexOf(options[0]);
    if (!key && at >= 0) state.data.opponent[at] = form;
    else if (!key) state.data.opponent.push(form);
    settleSlot(Number(slot), form);
    return form;
  }
  if (key) return key;
  state.data.opponent.push(form);
  return form;
}

// The camera saw the next battle start: the last one is saved if it wasn't (without a result if it was still going).
function cameraNewBattle() {
  const b = state.data.battle;
  if (b.log.some((e) => !e.planned)) {
    if (!b.result) b.note = [b.note, 'The camera missed the result.'].filter(Boolean).join(' ');
    saveBattle();
  }
  state.data.battle = newBattle();
  state.data.opponent = [];
  state.weather = 'auto';
  state.btView = null;
  state.camera.failed = [];
}

// Team preview read off the screen: their six (the page stays on team preview until you move on, with the best fit
// picked until ours are known), then the four we locked in (the plan that brings them is the picked one).
function applyPreview(n) {
  let b = state.data.battle;
  if (b.camWait || b.step === 'play' || b.step === 'done') {
    cameraNewBattle();
    b = state.data.battle;
  }
  if (n.preview) {
    // Their team as typed in stays; the camera only replaces what it filled in itself.
    if (state.data.opponent.length && !b.cameraTeam) return null;
    const first = !b.cameraTeam;
    // Slots someone answered or fixed by hand keep their answer when the camera changes its mind.
    const settled = b.settled ?? {};
    b.cameraSix = [...n.preview];
    state.data.opponent = n.preview.map((s, i) => (i in settled ? settled[i] : s)).filter(Boolean);
    b.doubts = Object.fromEntries(Object.entries(n.doubts ?? {}).filter(([i]) => !(i in settled)));
    b.cameraTeam = true;
    if (first && !b.picks?.length && !activePlan()) {
      const infos = battleCtx().opps.map((o) => o.info).filter((o) => o.attacks);
      const plans = allPlans();
      const best = infos.length && !moveWait(plans) ? rankPlans(plans.map((p) => planFit(p, infos)))[0] : null;
      if (best != null) setActiveFromFlatIndex(best);
    }
    return null;
  }
  const ids = n.picks.filter(byId);
  if (ids.length !== 4) return `Couldn't place the four picked (${n.picks.join(', ')})`;
  b.picks = ids;
  const plans = allPlans();
  const overlap = (plan) => ids.filter((id) => plan.slots.includes(id)).length;
  const best = plans.map((plan, i) => ({ i, n: overlap(plan) })).sort((x, y) => y.n - x.n || x.i - y.i)[0];
  const cur = activePlan();
  if (best && (!cur || overlap(cur) < best.n)) setActiveFromFlatIndex(best.i);
  return null;
}

// Their Pokémon in camera slot `slot` is `name` (an answer, or a fix by hand): it stays, and the server keeps its sprite.
function settleSlot(slot, name) {
  const b = state.data.battle;
  b.settled = { ...b.settled, [slot]: name };
  if (b.doubts) delete b.doubts[slot];
  if (name) fetch('/api/capture/learn', { method: 'POST', body: JSON.stringify({ slot, species: name }) }).catch(() => {});
}

// The camera's slot for one of their team as it shows now (null if the camera didn't fill it in).
function cameraSlot(name) {
  const b = state.data.battle;
  if (!b.cameraTeam || !b.cameraSix) return null;
  const i = b.cameraSix.findIndex((s, k) => (k in (b.settled ?? {}) ? b.settled[k] : s) === name);
  return i < 0 ? null : i;
}

function answerDoubt(slot, name) {
  const b = state.data.battle;
  const options = b.doubts?.[slot];
  if (!options) return;
  const list = state.data.opponent;
  const at = list.indexOf(options[0]);
  if (name !== options[0] && !list.includes(name)) {
    if (at >= 0) list[at] = name;
    else list.push(name);
  }
  settleSlot(slot, name);
  markEdited();
  requestRender();
}

const ordinal = (n) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;

function doubtBox() {
  const doubts = Object.entries(state.data.battle.doubts ?? {});
  if (!doubts.length) return '';
  return `
    <div class="cam-ask">
      <b>The camera isn't sure about ${doubts.length === 1 ? 'one of their team' : `${doubts.length} of their team`}.</b>
      <span class="muted">Its guess is in already; tap the right one (it learns the sprite).</span>
      ${doubts.map(([slot, options]) => `<span class="cam-ask-row"><span class="muted">Their ${ordinal(Number(slot) + 1)} from the top:</span>${options.map((name, i) => {
        const s = metaFor(name);
        return `<button class="bmon ${i ? '' : 'guess'}" data-cam-doubt="${slot}" data-name="${esc(name)}" title="${i ? '' : 'The camera’s guess'}">${s ? monImg(s) : ''}<span>${esc(name)}</span>${s ? `<span class="opp-types">${s.types.map((t) => typeIcon(t)).join('')}</span>` : ''}</button>`;
      }).join('')}<button class="bmon other" data-cam-other="${slot}" title="None of these: pick it yourself (it learns the sprite)"><span class="opp-q">?</span><span>Other…</span></button></span>`).join('')}
    </div>`;
}

// Apply one camera note. Returns an error (the note is dropped) or null.
function applyNote(n) {
  let b = state.data.battle;
  if (n.newBattle) {
    cameraNewBattle();
    return null;
  }
  if (n.preview || n.picks) return applyPreview(n);
  // After a battle is saved, nothing counts until the next one starts (the result screens read as noise).
  if (b.camWait) {
    if (!/ in$/.test(n.text)) return null;
    delete b.camWait;
  }
  if (n.blocked) {
    if (b.step === 'play' && !b.blocked?.includes(b.turn)) b.blocked = [...(b.blocked ?? []), b.turn];
    return null;
  }
  if (n.result) {
    if (b.step !== 'play' || !b.log.some((e) => !e.planned)) return null;
    // A misread banner early on would save it: until a side is down three (a KO the camera missed, a forfeit), it's yours to log.
    const down = (side) => b.fainted.filter((t) => t.startsWith(side)).length;
    if (!n.forfeit && down('you:') < 3 && down('them:') < 3) return `The camera read "${n.result === 'win' ? 'won' : 'lost'}" with Pokémon still standing; if the battle is over, log the result yourself`;
    endBattle(n.result, n.forfeit);
    return null;
  }
  if (b.step !== 'play') {
    if (b.step === 'done') return null;
    Object.assign(b, { step: 'play', field: { you: [], them: [] }, leads: [], seen: [], lineup: [], snapshots: [], abilities: {}, boosts: {}, blocked: [] });
    delete b.cameIn;
    takeSnapshot(b);
  }
  let text = n.text;
  for (const r of n.refs ?? []) {
    const side = r.them ? 'them' : 'you';
    let name = r.mon;
    if (r.nick) {
      name = b.nicknames[`${side}:${r.mon}`];
      if (!name) return `Who's ${r.mon}?`;
      const said = r.mon.toLowerCase().replace(/[^a-z0-9]/g, '');
      text = text.replace(`${r.them ? 'their' : 'my'} ${said}`, `${r.them ? 'their' : 'my'} ${name.toLowerCase()}`);
    }
    if (r.them) bringTheirs(name);
    else {
      const id = ourId(name);
      if (!id) return `${name} isn't in your roster`;
      bringOurs(b, id);
    }
  }
  const ctx = battleCtx();
  if (alreadyDone(ctx, text)) return null;
  const c = parseClause(text, quickMons(ctx));
  if (c.error) return c.error;
  if (c.kind === 'ability' && n.ability) c.ability = n.ability;
  if (c.kind === 'end') {
    if (!turnLog(b).some((e) => !e.planned)) return null;
    b.log = b.log.filter((e) => !(e.planned && e.turn === b.turn));
  }
  const who = c.kind === 'move' ? c.by : c.tag;
  const side = who?.slice(0, who.indexOf(':'));
  const key = who?.slice(who.indexOf(':') + 1);
  // Their leads are the first two seen on turn 1 (coming out, or moving when we missed them coming out).
  if ((c.kind === 'in' || c.kind === 'move') && side === 'them' && b.turn === 1 && b.leads.length < 2 && !b.seen.length && !b.leads.includes(key)) {
    b.leads = [...b.leads, key];
  }
  if (c.kind === 'in') {
    // Both spots taken means a switch or faint was missed: the one that acted longest ago left.
    const on = b.field[side].filter((k) => !b.fainted.includes(`${side}:${k}`));
    if (on.length >= 2 && !on.includes(key)) {
      // One that used U-turn, Flip Turn and the like this turn is the one leaving.
      const now = turnLog(b).filter((e) => !e.planned);
      const pivoted = on.filter((k) => now.some((e) => e.by === `${side}:${k}` && PIVOTS.has(e.move)));
      const dragged = on.filter((k) => now.some((e) => e.target === `${side}:${k}` && PHAZES.has(e.move)));
      const last = (k) => b.log.findLastIndex((e) => e.by === `${side}:${k}` && !e.planned);
      const leaving = dragged.length === 1 ? dragged[0] : pivoted.length === 1 ? pivoted[0] : on.sort((x, y) => last(x) - last(y))[0];
      b.field[side] = b.field[side].filter((k) => k !== leaving);
    }
  }
  // Something that moves is out there, even if we missed it coming in.
  if (c.kind === 'move' && !b.field[side].includes(key)) sendIn(b, side, key);
  const err = applyClause(b, c);
  // A side down all four ends it (the WON/LOST banner is the backup: timeouts, forfeits, a KO the camera missed).
  if (!err && b.step === 'play') {
    const out = (s) => b.fainted.filter((t) => t.startsWith(`${s}:`)).length >= 4;
    if (out('you') !== out('them')) endBattle(out('them') ? 'win' : 'loss');
  }
  return err;
}

function endBattle(result, forfeit = false) {
  const b = state.data.battle;
  b.log = b.log.filter((e) => !e.planned);
  b.result = result;
  b.step = 'done';
  if (forfeit) b.note = [b.note, result === 'win' ? 'They forfeited.' : 'We forfeited.'].filter(Boolean).join(' ');
  saveBattle(forfeit);
  state.data.battle.camWait = true;
}

// Camera notes that are already true: "their charizard ko" after a move took it to 0%, "my garchomp in" when it's out.
function alreadyDone(ctx, text) {
  const m = text.match(/^(my|their) (.+) (ko|in)$/);
  if (!m) return null;
  const side = m[1] === 'my' ? 'you' : 'them';
  const F = battleField(ctx);
  const named = (tag) => norm(tagName(ctx, tag)) === norm(m[2]);
  if (m[3] === 'ko') return [...F.fainted].some((tag) => tag.startsWith(`${side}:`) && named(tag)) ? 'already fainted' : null;
  return F[side].some((k) => named(`${side}:${k}`)) ? 'already in' : null;
}

// Name a nickname the camera read: theirs to a species, ours to one of the team.
function nameNick(value) {
  const { ask } = state.camera;
  if (!ask || !value) return;
  const b = state.data.battle;
  let name = value;
  if (ask.side === 'them') {
    const s = speciesMatches(value, 1, true)[0];
    if (!s) return toast(`No Pokémon called ${value}`);
    name = s.name;
  }
  confirmNick(`${ask.side}:${ask.nick}`, name);
  state.camera.ask = null;
  markEdited();
  requestRender();
  pollCamera();
}

// Nicknames of theirs named by a guess: what it's going on, and a tap to say who it really is (logging goes on).
function nickGuesses() {
  const b = state.data.battle;
  const keys = Object.keys(b.nickGuess ?? {}).filter((k) => b.nicknames?.[k]);
  return keys.map((key) => {
    const now = b.nicknames[key];
    const clues = b.nickClues?.[key] ?? [];
    const why = [
      ...new Set(clues.filter((c) => c.move && !c.eff).map((c) => `used ${c.move}`)),
      ...clues.filter((c) => c.eff).map((c) => `${c.move} was ${c.eff === 'not' ? 'not very' : c.eff} effective`),
      ...clues.filter((c) => c.ability).map((c) => `has ${c.ability}`),
    ];
    const odds = nickOdds(clues, nickOptions(key)).map((o) => o.name);
    const rest = [...odds, ...nickOptions(key).map((c) => c.name)].filter((n, i, all) => n !== now && all.indexOf(n) === i);
    return `
      <div class="cam-ask cam-guess">
        <b>“${esc(key.slice(5))}” looks like ${esc(now)}</b>
        <span class="muted">${why.length ? `It ${esc(why.join(', '))}.` : 'Nothing to go on yet: their most used one left.'} Logged as ${esc(now)} until something shows otherwise.</span>
        <span class="cam-ask-row"><button class="small primary" data-nick-fix="${esc(key)}" data-name="${esc(now)}">It is ${esc(now)}</button>${rest.map((n) => `<button class="small" data-nick-fix="${esc(key)}" data-name="${esc(n)}"${odds.includes(n) ? '' : ' title="Doesn\'t fit what it did"'}>${esc(n)}</button>`).join('')}</span>
      </div>`;
  }).join('');
}

// The camera read a nickname it can't place: logging waits for an answer.
function nickAsk() {
  const { ask } = state.camera;
  if (!ask) return nickGuesses();
  return nickGuesses() + `
      <div class="cam-ask">
        <b>Who's “${esc(ask.nick)}”?</b> <span class="muted">${ask.side === 'them' ? 'Their' : 'Your'} Pokémon has a nickname. Logging waits here until you say.</span>
        ${ask.side === 'them'
          ? `<span class="cam-ask-row">${state.data.opponent.filter((n) => !Object.values(state.data.battle.nicknames ?? {}).includes(n)).map((n) => `<button class="small" data-cam-nick="${esc(n)}">${esc(n)}</button>`).join('')}</span>
            <span class="cam-ask-row"><input data-key="cam-nick" list="cam-species" placeholder="Species" autocomplete="off"><datalist id="cam-species">${(state.meta?.species ?? []).map((sp) => `<option value="${esc(sp.name)}">`).join('')}</datalist><button class="small primary" data-cam-nick="">Set</button></span>`
          : `<span class="cam-ask-row">${teamIds().map(byId).map((p) => `<button class="small" data-cam-nick="${esc(p.id)}">${esc(displayName(p))}</button>`).join('')}</span>`}
      </div>`;
}

function cameraBox() {
  const { live, blocked, notes, failed } = state.camera;
  const reading = notes.filter((n) => !n.final);
  if (!live && !failed.length && !state.camera.ask && !Object.keys(state.data.battle.nickGuess ?? {}).length) return '';
  return `
    <div class="cam">
      <div class="cam-head"><b>From the camera</b> <small class="${live ? 'cam-live' : 'muted'}">${live ? '● live' : 'camera off'}</small></div>
      ${blocked ? '<p class="cam-blocked">Someone is in front of the TV: the camera can\'t read the battle.</p>' : ''}
      ${nickAsk()}
      ${failed.length ? `<ul class="quick-preview cam-notes">${failed.map((f) => `<li class="err"><span>Couldn't log “${esc(f.text)}”: ${esc(f.err)}</span></li>`).join('')}</ul><button class="link" data-action="cam-dismiss">Dismiss</button>` : ''}
      ${reading.length ? `<p class="hint">Reading: ${reading.map((n) => esc(n.text)).join(', ')}…</p>` : ''}
    </div>`;
}

function undoBattle() {
  const prev = state.btHistory.pop();
  if (!prev) return toast('Nothing to undo');
  const snap = JSON.parse(prev.full);
  state.data.battle = snap.battle;
  state.data.opponent = snap.opponent;
  state.data.team.activePick = snap.activePick ?? null;
  state.btBase = battleState();
  markEdited();
  requestRender();
}

function battleClick(t) {
  const b = state.data.battle;
  const d = t.dataset;
  if (b.editing && (d.battleStep || d.battleResult)) finishEdit(b);
  if (d.btInfo) {
    const same = state.btMoveInfo?.tag === d.btInfo && state.btMoveInfo.move === d.btMv;
    state.btMoveInfo = same ? null : { tag: d.btInfo, move: d.btMv };
    requestRender();
    return true;
  } else if (d.btAb) {
    const same = state.btAbility?.tag === d.btTag && state.btAbility.name === d.btAb;
    state.btAbility = same ? null : { tag: d.btTag, kind: d.btKind, name: d.btAb };
    requestRender();
    return true;
  } else if (d.btReplay !== undefined) {
    state.btReplay = d.btReplay === '' ? null : { from: Number(d.btReplay), turn: Number(d.btTurn ?? 1) };
    state.btMoveInfo = null;
    state.btAbility = null;
    if (state.btReplay) state.page = 'battle';
    requestRender();
    window.scrollTo(0, 0);
    return true;
  } else if (d.battleStep) {
    // Start with no chip locked: take the current best-scoring matrix pick.
    if (d.battleStep === 'play' && !activePlan()) {
      const infos = (state.data.opponent || []).map((n) => oppInfo(n)).filter((o) => o?.attacks);
      if (state.data.opponent.length) {
        const plans = allPlans();
        const wait = moveWait(plans);
        if (wait) { toast(wait); return true; }
        const i = infos.length ? rankPlans(plans.map((p) => planFit(p, infos)))[0] : null;
        if (i != null) setActivePick(plans[i].pace, plans[i].vs, plans[i].pickIndex);
      }
    }
    b.step = d.battleStep;
    if (b.step === 'play') {
      const plan = activePlan();
      const fresh = !b.fainted.length && !b.seen.length && !b.log.length;
      if (fresh || !b.field.you.length) b.field.you = plan ? plan.slots.slice(0, 2).filter(Boolean) : [];
      if (fresh || !b.field.them.length) b.field.them = [...b.leads];
      if (fresh) {
        b.weather = leadWeather(battleCtx(), b);
        b.terrain = leadWeather(battleCtx(), b, 'terrain');
        b.snapshots = [];
        takeSnapshot(b);
      }
    }
    state.btView = null;
  } else if (d.btView) {
    const n = Number(d.btView);
    state.btView = n < b.turn || b.result ? n : null;
    if (b.step === 'play') {
      requestRender();
      return true;
    }
    b.step = 'play';
  } else if (d.action === 'end-turn' && b.editing) {
    finishEdit(b);
  } else if (d.action === 'undo-battle') {
    undoBattle();
    return true;
  } else if (d.battleResult) {
    b.result = d.battleResult;
    b.step = 'done';
    cameraHandled(state.camera.notes.filter((n) => n.result).map((n) => n.id));
  } else if (d.action === 'save-battle') return saveBattle();
  else if (d.action === 'reset-battle') {
    if (!confirm('Start a new battle? This clears their team and this battle’s progress (finished battles stay in the log).')) return;
    state.data.battle = newBattle();
    state.data.opponent = [];
    state.weather = 'auto';
    state.speFc = null;
    fetch('/api/capture/reset', { method: 'POST' }).then(pollCamera).catch(() => {});
  } else if (d.speFc !== undefined) {
    if (d.speFc === 'reset') state.speFc = null;
    else {
      const cur = speFcState(b);
      state.speFc = { ...cur, [d.speFc]: !cur[d.speFc] };
    }
    requestRender();
    return true;
  } else if (d.action === 'cam-open') {
    // The camera page opened from here can be found again; one opened by hand can't (browsers keep tabs apart).
    if (!state.camera.live) cameraTab = window.open('/capture.html?start', 'vgc-camera');
    else if (cameraTab && !cameraTab.closed) cameraTab.focus();
    else toast('The camera is running in another tab or device');
    return true;
  } else if (d.action === 'history-all') {
    state.btHistoryAll = !state.btHistoryAll;
    requestRender();
    return true;
  } else if (d.action === 'cam-dismiss') {
    state.camera.failed = [];
    requestRender();
    return true;
  } else if (d.camNick !== undefined) {
    nameNick(d.camNick || document.querySelector('[data-key="cam-nick"]')?.value.trim());
    return true;
  } else if (d.nickFix !== undefined) {
    confirmNick(d.nickFix, d.name);
    markEdited();
    requestRender();
    return true;
  } else if (d.camDoubt !== undefined) {
    answerDoubt(Number(d.camDoubt), d.name);
    return true;
  } else if (d.camOther !== undefined) {
    // None of the options: replace the camera's guess in its spot with whatever is picked next.
    const at = state.data.opponent.indexOf(b.doubts?.[d.camOther]?.[0]);
    if (at < 0) return true;
    state.oppReplace = at;
    state.oppQuery = '';
    setTimeout(() => document.querySelector('[data-key="opp-add"]')?.focus(), 30);
    if (b.step === 'preview') {
      requestRender();
      return true;
    }
    b.step = 'preview';
  } else return false;
  markEdited();
  return true;
}

const QUIZ_KEY = 'learn:stats';
const quizStats = () => {
  try {
    return JSON.parse(localStorage.getItem(QUIZ_KEY)) ?? {};
  } catch {
    return {};
  }
};
const quizPool = () => (state.meta ? state.meta.species.slice(0, state.quiz.pool || undefined) : []);
const baseId = (name) => toId(name.split('-')[0]);
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);

function quizWeight(s, stats) {
  const st = stats[toId(s.name)];
  if (!st) return 3;
  if (st.streak >= 3) return 0.25;
  return 1 + 2 * (st.seen - st.right) / st.seen + (st.streak ? 0 : 1.5);
}

function nextQuestion() {
  const q = state.quiz;
  const pool = quizPool();
  if (!pool.length) return;
  const stats = quizStats();
  const candidates = pool.filter((s) => !q.recent.includes(s.name));
  const weights = candidates.map((s) => quizWeight(s, stats));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  const pick = candidates.find((_, i) => (r -= weights[i]) <= 0) ?? candidates[0];
  const similar = shuffle(pool.filter((s) => s !== pick && s.types.some((t) => pick.types.includes(t))));
  const others = shuffle(pool.filter((s) => s !== pick && !similar.includes(s)));
  q.current = pick;
  q.options = shuffle([pick, ...[...similar.slice(0, 2), ...others].slice(0, 3)]);
  q.answer = null;
  q.typed = '';
  q.moveChoices = null;
  q.movePicked = [];
  q.moveAnswer = null;
  q.top4 = [];
  q.abilityChoices = null;
  q.abilityGuess = null;
  q.abilityAnswer = null;
  q.mega = null;
  q.megaTypeChoices = null;
  q.megaTypeGuess = null;
  q.megaTypeAnswer = null;
  q.megaAbChoices = null;
  q.megaAbGuess = null;
  q.megaAbAnswer = null;
  q.finished = false;
  q.recent = [...q.recent, pick.name].slice(-Math.min(8, Math.floor(pool.length / 3)));
}

// After the name is answered: its top 10 usage moves shuffled; pick the top 4. Skip if it has fewer than 4.
function setupMoveQuiz(s) {
  const q = state.quiz;
  const moves = s.moves ?? [];
  if (moves.length < 4) {
    q.moveChoices = null;
    q.top4 = [];
    q.movePicked = [];
    q.moveAnswer = null;
    return;
  }
  const top = moves.slice(0, Math.min(10, moves.length));
  q.top4 = top.slice(0, 4).map((m) => m.name);
  q.moveChoices = shuffle(top.map((m) => m.name));
  q.movePicked = [];
  q.moveAnswer = null;
}

function quizStSave(stats) {
  localStorage.setItem(QUIZ_KEY, JSON.stringify(stats));
}

function quizSpeciesStat(name) {
  const stats = quizStats();
  const st = (stats[toId(name)] ??= { seen: 0, right: 0, streak: 0, moveSeen: 0, moveRight: 0 });
  return { stats, st };
}

const typesKey = (types) => (types || []).filter(Boolean).join(' / ') || '—';

function primaryMega(s) {
  const list = [...(s?.megas || [])].filter((m) => (m.pct ?? 0) >= 5).sort((a, b) => b.pct - a.pct);
  return list[0] ?? null;
}

function abilityPoolNames() {
  const names = new Set();
  for (const s of state.meta?.species ?? []) {
    for (const a of s.abilities ?? []) if (a?.name) names.add(a.name);
    for (const m of s.megas ?? []) if (m?.ability) names.add(m.ability);
  }
  return [...names];
}

function setupAbilityQuiz(s) {
  const q = state.quiz;
  const truth = s.abilities?.[0]?.name;
  if (!truth) {
    q.abilityChoices = null;
    return;
  }
  const pool = abilityPoolNames().filter((n) => n !== truth);
  q.abilityChoices = shuffle([truth, ...shuffle(pool).slice(0, 3)]);
  q.abilityGuess = null;
  q.abilityAnswer = null;
}

function setupMegaQuizzes(s) {
  const q = state.quiz;
  const mega = primaryMega(s);
  q.mega = mega;
  q.megaTypeChoices = null;
  q.megaTypeGuess = null;
  q.megaTypeAnswer = null;
  q.megaAbChoices = null;
  q.megaAbGuess = null;
  q.megaAbAnswer = null;
  if (!mega) return;
  const truth = typesKey(mega.types);
  const others = [];
  for (const sp of state.meta.species) {
    for (const m of sp.megas ?? []) {
      const k = typesKey(m.types);
      if (k && k !== truth) others.push(k);
    }
    const base = typesKey(sp.types);
    if (base && base !== truth) others.push(base);
  }
  q.megaTypeChoices = shuffle([truth, ...shuffle([...new Set(others)]).slice(0, 3)]);
  if (mega.ability) {
    const pool = abilityPoolNames().filter((n) => n !== mega.ability);
    q.megaAbChoices = shuffle([mega.ability, ...shuffle(pool).slice(0, 3)]);
  }
}

// After moves: ability → mega typing → mega ability → finish.
function continueMetaQuiz() {
  const q = state.quiz;
  if (q.finished) return;
  if (!q.abilityAnswer) {
    if (!q.abilityChoices) {
      setupAbilityQuiz(q.current);
      if (q.abilityChoices) return;
      setupMegaQuizzes(q.current);
      if (q.megaTypeChoices) return;
      finishQuizRound();
      return;
    }
    return;
  }
  if (!q.megaTypeAnswer && !q.mega && q.megaTypeChoices == null) {
    setupMegaQuizzes(q.current);
  }
  if (!q.mega) {
    finishQuizRound();
    return;
  }
  if (!q.megaTypeAnswer) return;
  if (q.megaAbChoices && !q.megaAbAnswer) return;
  finishQuizRound();
}

function answerAbility(name) {
  const q = state.quiz;
  if (!q.abilityChoices || q.abilityAnswer) return;
  const truth = q.current.abilities?.[0]?.name;
  const correct = name === truth;
  q.abilityGuess = name;
  q.abilityAnswer = { correct, truth };
  q.total++;
  if (correct) q.right++;
  const { stats, st } = quizSpeciesStat(q.current.name);
  st.abilitySeen = (st.abilitySeen ?? 0) + 1;
  if (correct) st.abilityRight = (st.abilityRight ?? 0) + 1;
  quizStSave(stats);
  setupMegaQuizzes(q.current);
  continueMetaQuiz();
}

function answerMegaTypes(label) {
  const q = state.quiz;
  if (!q.megaTypeChoices || q.megaTypeAnswer) return;
  const truth = typesKey(q.mega.types);
  const correct = label === truth;
  q.megaTypeGuess = label;
  q.megaTypeAnswer = { correct, truth };
  q.total++;
  if (correct) q.right++;
  const { stats, st } = quizSpeciesStat(q.current.name);
  st.megaTypeSeen = (st.megaTypeSeen ?? 0) + 1;
  if (correct) st.megaTypeRight = (st.megaTypeRight ?? 0) + 1;
  quizStSave(stats);
  continueMetaQuiz();
}

function answerMegaAbility(name) {
  const q = state.quiz;
  if (!q.megaAbChoices || q.megaAbAnswer) return;
  const truth = q.mega?.ability;
  const correct = name === truth;
  q.megaAbGuess = name;
  q.megaAbAnswer = { correct, truth };
  q.total++;
  if (correct) q.right++;
  const { stats, st } = quizSpeciesStat(q.current.name);
  st.megaAbSeen = (st.megaAbSeen ?? 0) + 1;
  if (correct) st.megaAbRight = (st.megaAbRight ?? 0) + 1;
  quizStSave(stats);
  continueMetaQuiz();
}

// Name + moves + ability + mega bits all right → streak; learned = 3 such rounds in a row.
function finishQuizRound() {
  const q = state.quiz;
  const nameOk = !!q.answer?.correct;
  const moveOk = !q.moveChoices || !!q.moveAnswer?.correct;
  const abOk = !q.abilityChoices || !!q.abilityAnswer?.correct;
  const mtOk = !q.megaTypeChoices || !!q.megaTypeAnswer?.correct;
  const maOk = !q.megaAbChoices || !!q.megaAbAnswer?.correct;
  const both = nameOk && moveOk && abOk && mtOk && maOk;
  if (both) q.streak++;
  else q.streak = 0;
  const { stats, st } = quizSpeciesStat(q.current.name);
  if (both) st.streak++;
  else st.streak = 0;
  quizStSave(stats);
  q.finished = true;
}

function answerQuiz(guess) {
  const q = state.quiz;
  if (!q.current || q.answer) return;
  const name = q.current.name;
  const g = toId(guess);
  const exact = g === toId(name);
  const close = !exact && g.length >= 4 && (lev(g, toId(name)) <= 2 || g === baseId(name));
  const correct = exact || close;
  q.answer = { guess, correct, close };
  q.total++;
  if (correct) q.right++;
  const { stats, st } = quizSpeciesStat(name);
  st.seen++;
  if (correct) st.right++;
  quizStSave(stats);
  setupMoveQuiz(q.current);
  if (!q.moveChoices) continueMetaQuiz();
}

function toggleQuizMove(name) {
  const q = state.quiz;
  if (!q.moveChoices || q.moveAnswer) return;
  const i = q.movePicked.indexOf(name);
  if (i >= 0) q.movePicked.splice(i, 1);
  else if (q.movePicked.length < 4) q.movePicked.push(name);
}

function answerMoves() {
  const q = state.quiz;
  if (!q.moveChoices || q.moveAnswer || q.movePicked.length !== 4) return;
  const top = new Set(q.top4);
  const correct = q.movePicked.length === 4 && q.movePicked.every((n) => top.has(n));
  q.moveAnswer = { correct, picked: [...q.movePicked] };
  q.total++;
  if (correct) q.right++;
  const { stats, st } = quizSpeciesStat(q.current.name);
  st.moveSeen = (st.moveSeen ?? 0) + 1;
  if (correct) st.moveRight = (st.moveRight ?? 0) + 1;
  quizStSave(stats);
  continueMetaQuiz();
}

// ---------- Learn quiz storage ----------

const MOVE_QUIZ_KEY = 'learn:moves';
const SPEED_QUIZ_KEY = 'learn:speeds';
const MOVE_FIELDS_KEY = 'learn:moveFields';

const moveQuizStats = () => {
  try { return JSON.parse(localStorage.getItem(MOVE_QUIZ_KEY)) ?? {}; }
  catch { return {}; }
};
const loadMoveFields = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(MOVE_FIELDS_KEY));
    if (saved && typeof saved === 'object') Object.assign(state.moveQuiz.fields, saved);
  } catch { /* ignore */ }
};
loadMoveFields();

// ---------- Move trivia quiz ----------

function movePool() {
  if (!state.meta) return [];
  const byName = new Map();
  for (const s of state.meta.species) {
    for (const m of s.moves ?? []) {
      if (!m?.name) continue;
      const prev = byName.get(m.name);
      byName.set(m.name, { name: m.name, type: m.type, cat: m.cat, power: m.power ?? null, pct: (prev?.pct ?? 0) + (m.pct ?? 0) });
    }
  }
  return [...byName.values()].sort((a, b) => b.pct - a.pct);
}

function moveQuizWeight(name, stats) {
  const st = stats[toId(name)];
  if (!st) return 3.5;
  if (st.streak >= 3) return 0.25;
  return 1 + 2.5 * (st.seen - st.right) / Math.max(1, st.seen) + (st.streak ? 0 : 1.2);
}

function nextMoveQuestion() {
  const q = state.moveQuiz;
  const pool = movePool();
  if (!pool.length) return;
  const stats = moveQuizStats();
  const candidates = pool.filter((m) => !q.recent.includes(m.name));
  const weights = candidates.map((m) => moveQuizWeight(m.name, stats));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  const pick = candidates.find((_, i) => (r -= weights[i]) <= 0) ?? candidates[0];
  const info = lookup('move', pick.name);
  const readyInfo = ready(info);
  q.current = { name: pick.name, meta: pick, info: readyInfo };
  q.guess = {};
  q.answer = null;
  q.choices = readyInfo ? buildMoveChoices(pick, readyInfo, pool) : null;
  q.recent = [...q.recent, pick.name].slice(-10);
}

function buildMoveChoices(meta, info, pool) {
  const typeOpts = shuffle([info.type, ...shuffle(TYPES.filter((t) => t !== info.type)).slice(0, 3)]);
  const catOpts = shuffle(['physical', 'special', 'status']);
  const powers = [...new Set(pool.map((m) => m.power).filter((p) => p != null))];
  const truePow = info.power;
  let powerOpts;
  if (truePow == null) powerOpts = shuffle([null, ...shuffle(powers).slice(0, 3)]);
  else {
    const near = powers.filter((p) => p !== truePow).sort((a, b) => Math.abs(a - truePow) - Math.abs(b - truePow));
    powerOpts = shuffle([truePow, ...near.slice(0, 3)]);
  }
  const accTrue = info.accuracy;
  const accPool = [null, 70, 80, 85, 90, 95, 100];
  const accOpts = shuffle([accTrue, ...shuffle(accPool.filter((a) => a !== accTrue)).slice(0, 3)]);
  // Real priorities run -7 (Trick Room) to +5 (Helping Hand); wrong answers are the nearest ones.
  const prioTrue = info.priority ?? 0;
  const prioPool = [-7, -6, -5, -4, -3, -1, 0, 1, 2, 3, 4, 5].filter((p) => p !== prioTrue);
  const prioOpts = [prioTrue, ...shuffle(prioPool).sort((a, b) => Math.abs(a - prioTrue) - Math.abs(b - prioTrue)).slice(0, 3)].sort((a, b) => b - a);
  const effects = [];
  for (const m of pool) {
    const i = ready(lookup('move', m.name));
    if (i?.effect && i.effect !== info.effect) effects.push(i.effect);
    if (effects.length >= 12) break;
  }
  const effectOpts = shuffle([info.effect, ...shuffle(effects).slice(0, 3)].filter(Boolean));
  return { typeOpts, catOpts, powerOpts, accOpts, prioOpts, effectOpts };
}

function checkMoveQuiz() {
  const q = state.moveQuiz;
  if (!q.current?.info || q.answer) return;
  const f = q.fields;
  const info = q.current.info;
  const g = q.guess;
  const parts = [];
  if (f.type) parts.push(g.type === info.type);
  if (f.cat) parts.push(g.cat === info.cls);
  if (f.power) parts.push((g.power ?? null) === (info.power ?? null));
  if (f.accuracy) parts.push((g.accuracy ?? null) === (info.accuracy ?? null));
  if (f.priority) parts.push((g.priority ?? 0) === (info.priority ?? 0));
  if (f.effect) parts.push(g.effect === info.effect);
  if (!parts.length) return;
  const correct = parts.every(Boolean);
  q.answer = { correct, parts };
  q.total++;
  if (correct) { q.right++; q.streak++; } else q.streak = 0;
  const stats = moveQuizStats();
  const st = (stats[toId(q.current.name)] ??= { seen: 0, right: 0, streak: 0 });
  st.seen++;
  if (correct) { st.right++; st.streak++; } else st.streak = 0;
  localStorage.setItem(MOVE_QUIZ_KEY, JSON.stringify(stats));
}

function learnTabs() {
  const tab = (id, label) => `<button class="${state.learnTab === id ? 'on' : ''}" data-learn-tab="${id}">${label}</button>`;
  return `<div class="tabs learn-tabs">${tab('meta', 'Meta')}${tab('types', 'Types')}${tab('moves', 'Moves')}${tab('speeds', 'Speeds')}</div>`;
}

// ---------- Speed ladder quiz ----------

const speedQuizStats = () => {
  try { return JSON.parse(localStorage.getItem(SPEED_QUIZ_KEY)) ?? {}; }
  catch { return {}; }
};

const speBands = (s) => {
  const sp = s?.speed;
  if (!sp) return null;
  const slow = sp.slow ?? null;
  const typical = sp.typical ?? sp.slow ?? null;
  const fast = sp.fast ?? sp.typical ?? null;
  if (typical == null) return null;
  return { slow: slow ?? typical, typical, fast: fast ?? typical };
};

function speedQuizWeight(name, stats) {
  const st = stats[toId(name)];
  if (!st) return 3.5;
  if (st.streak >= 3) return 0.25;
  return 1 + 2.5 * (st.seen - st.right) / Math.max(1, st.seen) + (st.streak ? 0 : 1.2);
}

function speedPool() {
  if (!state.meta) return [];
  const n = state.speedQuiz.pool || 0;
  const list = n ? state.meta.species.slice(0, n) : state.meta.species;
  return list.filter((s) => speBands(s));
}

// Prefer typical Spe; if that Spe is taken, try fast then slow. Reject species that collide entirely.
function pickSpeedRound(count = 6) {
  const pool = speedPool();
  if (pool.length < count) return null;
  const stats = speedQuizStats();
  const recent = new Set(state.speedQuiz.recent);
  const weighted = shuffle(pool.filter((s) => !recent.has(s.name)));
  const candidates = (weighted.length >= count ? weighted : shuffle(pool)).map((s) => ({
    s,
    w: speedQuizWeight(s.name, stats),
  }));
  // Weighted sample without replacement into a try-order.
  const order = [];
  const bag = [...candidates];
  while (bag.length && order.length < Math.min(bag.length, count * 4)) {
    const total = bag.reduce((a, x) => a + x.w, 0);
    let r = Math.random() * total;
    const i = bag.findIndex((x) => (r -= x.w) <= 0);
    const pick = bag.splice(i < 0 ? 0 : i, 1)[0];
    order.push(pick.s);
  }
  const used = new Set();
  const mons = [];
  for (const s of order) {
    if (mons.length >= count) break;
    const bands = speBands(s);
    const prefer = state.speedQuiz.mode === 'any'
      ? [bands.typical, bands.fast, bands.slow]
      : [bands.typical, bands.fast, bands.slow];
    const target = [...new Set(prefer)].find((spe) => spe != null && !used.has(spe));
    if (target == null) continue;
    used.add(target);
    mons.push({
      name: s.name,
      types: s.types,
      sprite: s.sprite,
      num: s.num,
      usage: s.usage,
      bands,
      target,
    });
  }
  if (mons.length < count) return null;
  return {
    mons,
    speeds: shuffle(mons.map((m) => m.target)),
  };
}

function nextSpeedQuestion() {
  const q = state.speedQuiz;
  const round = pickSpeedRound(6);
  if (!round) {
    q.mons = null;
    return;
  }
  q.mons = round.mons;
  q.speeds = round.speeds;
  q.guess = {};
  q.sel = null;
  q.answer = null;
  q.recent = [...q.recent, ...round.mons.map((m) => m.name)].slice(-18);
}

// Put a Pokémon on a slot of the ladder; whoever was there swaps into its old slot (or back to the tray).
function placeSpeed(name, spe) {
  const q = state.speedQuiz;
  if (!q.mons || q.answer) return;
  const prev = q.guess[name];
  const occupant = Object.keys(q.guess).find((n) => q.guess[n] === spe && n !== name);
  if (occupant) {
    if (prev != null) q.guess[occupant] = prev;
    else delete q.guess[occupant];
  }
  q.guess[name] = spe;
}

function unplaceSpeed(name) {
  const q = state.speedQuiz;
  if (!q.mons || q.answer) return;
  delete q.guess[name];
}

// Tap fallback for drag and drop: tap a Pokémon, then the slot (or the tray to take it back).
function tapSpeedCard(name) {
  const q = state.speedQuiz;
  if (q.answer) return;
  q.sel = q.sel === name ? null : name;
}

function tapSpeedSlot(spe) {
  const q = state.speedQuiz;
  if (q.answer) return;
  if (q.sel) {
    placeSpeed(q.sel, spe);
    q.sel = null;
    return;
  }
  const holder = Object.keys(q.guess).find((n) => q.guess[n] === spe);
  if (holder) q.sel = holder;
}

function tapSpeedTray() {
  const q = state.speedQuiz;
  if (q.answer || !q.sel) return;
  unplaceSpeed(q.sel);
  q.sel = null;
}


// Scored on the order of the ladder and on total absolute error in Speed points (0 = perfect); right/streak still mean "error 0".
function checkSpeedQuiz() {
  const q = state.speedQuiz;
  if (!q.mons || q.answer) return;
  if (q.mons.some((m) => q.guess[m.name] == null)) return;
  const { rows, total, hit, perfect: correct, order } = scoreSpeedRound(q.mons, q.guess, q.mode);
  q.answer = { correct, hit, rows, total, order };
  q.sel = null;
  if (order.ordered) q.orderRight = (q.orderRight ?? 0) + 1;
  q.total++;
  q.errSum = (q.errSum ?? 0) + total;
  q.best = q.best == null ? total : Math.min(q.best, total);
  if (correct) { q.right++; q.streak++; } else q.streak = 0;
  const stats = speedQuizStats();
  for (const r of rows) {
    const st = (stats[toId(r.name)] ??= { seen: 0, right: 0, streak: 0 });
    st.seen++;
    if (r.ok) { st.right++; st.streak++; } else st.streak = 0;
  }
  localStorage.setItem(SPEED_QUIZ_KEY, JSON.stringify(stats));
}

function learnMetaPage() {
  const q = state.quiz;
  if (!q.current) nextQuestion();
  const s = q.current;
  const stats = quizStats();
  const pool = quizPool();
  const learned = pool.filter((p) => stats[toId(p.name)]?.streak >= 3).length;
  const trouble = pool
    .map((p) => ({ p, st: stats[toId(p.name)] }))
    .filter((x) => x.st && x.st.seen > x.st.right)
    .sort((a, b) => (b.st.seen - b.st.right) / b.st.seen - (a.st.seen - a.st.right) / a.st.seen || b.st.seen - a.st.seen)
    .slice(0, 12);
  const a = q.answer;
  const ma = q.moveAnswer;
  const pickingMoves = a && q.moveChoices && !ma;
  const pickingAbility = a && (!q.moveChoices || ma) && q.abilityChoices && !q.abilityAnswer;
  const pickingMegaType = a && q.abilityAnswer && q.megaTypeChoices && !q.megaTypeAnswer;
  const pickingMegaAb = a && q.megaTypeAnswer && q.megaAbChoices && !q.megaAbAnswer;
  const done = !!q.finished;
  const seg = (key, val, label) => `<button class="${q[key] === val ? 'on' : ''}" data-quiz-${key}="${val}">${label}</button>`;
  // infoKind: 'ability' adds an (i) after each choice that opens what the ability does, so you can guess better.
  const choiceOpt = (list, picked, truth, dataAttr, encode = (x) => x, infoKind = '') => `
    <div class="quiz-options">${list.map((o, i) => {
      let state_ = '';
      if (picked != null) {
        const ok = encode(o) === truth;
        const sel = encode(o) === encode(picked);
        state_ = ok ? 'right' : sel ? 'wrong' : 'dim';
      }
      return `<button class="quiz-opt ${state_}" data-${dataAttr}="${esc(encode(o))}" ${picked != null ? 'disabled' : ''}><kbd>${i + 1}</kbd> <span>${esc(typeof o === 'string' ? o : encode(o))}</span>${infoKind ? `<i class="move-i" data-${infoKind}-info="${esc(encode(o))}" title="What it does">i</i>` : ''}</button>`;
    }).join('')}</div>`;
  const nameAsk = q.mode === 'choice'
    ? `<div class="quiz-options">${q.options.map((o, i) => {
        const state_ = !a ? '' : o === s ? 'right' : toId(o.name) === toId(a.guess) ? 'wrong' : 'dim';
        return `<button class="quiz-opt ${state_}" data-quiz-answer="${esc(o.name)}" ${a ? 'disabled' : ''}><kbd>${i + 1}</kbd> ${esc(o.name)}</button>`;
      }).join('')}</div>`
    : `<div class="quiz-type">
        <input data-key="quiz-input" value="${esc(a ? a.guess : q.typed ?? '')}" placeholder="Type its name and press Enter" autocomplete="off" spellcheck="false" ${a ? 'disabled' : ''}>
        ${a ? '' : '<button class="small" data-quiz-answer="">Show me</button>'}
      </div>`;
  const nameLine = a ? `
    <div class="quiz-result ${a.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${a.correct ? (a.close ? `Close enough: it's <b>${esc(s.name)}</b>` : 'Correct!') : `It's <b>${esc(s.name)}</b>${a.guess ? ` (you said ${esc(a.guess)})` : ''}`}</div>
    </div>` : '';
  const movePick = pickingMoves ? `
    <div class="quiz-moves-ask">
      <div class="quiz-moves-prompt">Which 4 moves does it use most? <span class="muted">${q.movePicked.length}/4</span></div>
      <div class="quiz-move-grid">${q.moveChoices.map((name, i) => {
        const on = q.movePicked.includes(name);
        return `<button class="quiz-move-opt ${on ? 'on' : ''}" data-quiz-move="${esc(name)}"><kbd>${i < 9 ? i + 1 : 0}</kbd> <span>${esc(name)}</span><i class="move-i" data-move-info="${esc(name)}" title="Move info">i</i></button>`;
      }).join('')}</div>
      <button class="primary" data-quiz-moves-check ${q.movePicked.length === 4 ? '' : 'disabled'}>Check <kbd>Enter</kbd></button>
    </div>` : '';
  const hit = ma ? q.top4.filter((n) => ma.picked.includes(n)).length : 0;
  const showN = ma ? Math.max(4, ...ma.picked.map((n) => {
    const i = s.moves.findIndex((m) => m.name === n);
    return i < 0 ? 4 : i + 1;
  })) : 4;
  const moveReveal = ma ? `
    <div class="quiz-result ${ma.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${ma.correct ? 'Top 4 nailed!' : `${hit}/4 — top ${showN} by usage`}</div>
      <ul class="opp-moves quiz-moves">${s.moves.slice(0, showN).map((mv, i) => {
        const got = ma.picked.includes(mv.name);
        const top = i < 4;
        const mark = top ? (got ? '✓' : 'missed') : (got ? 'yours' : '');
        return `<li class="${top ? (got ? 'got' : 'miss') : (got ? 'extra' : 'rest')}" style="--c:${TYPE_COLORS[mv.type]}">
          <button type="button" class="move-ref" data-move-info="${esc(mv.name)}" title="Move info">
            ${typeIcon(mv.type)}<span>${esc(mv.name)}</span><b>${Math.round(mv.pct)}%</b>${mark ? `<em>${mark}</em>` : '<em></em>'}
          </button></li>`;
      }).join('')}</ul>
    </div>` : '';
  const abilityAsk = pickingAbility ? `
    <div class="quiz-moves-ask">
      <div class="quiz-moves-prompt">Usual ability? <span class="muted">${Math.round(s.abilities[0]?.pct ?? 0)}%+ on ladder</span></div>
      ${choiceOpt(q.abilityChoices, null, null, 'quiz-ability', (x) => x, 'ability')}
    </div>` : '';
  const abilityReveal = q.abilityAnswer ? `
    <div class="quiz-result ${q.abilityAnswer.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${q.abilityAnswer.correct ? 'Ability right' : `Ability: <b>${esc(q.abilityAnswer.truth)}</b>`}</div>
      ${choiceOpt(q.abilityChoices, q.abilityGuess, q.abilityAnswer.truth, 'quiz-ability', (x) => x, 'ability')}
    </div>` : '';
  const megaLabel = q.mega ? (q.mega.name?.replace(/^.*?-/, 'Mega ') || 'Mega') : '';
  const megaTypeAsk = pickingMegaType ? `
    <div class="quiz-moves-ask">
      <div class="quiz-moves-prompt">${esc(megaLabel)} typing? <span class="muted">${Math.round(q.mega.pct)}% Mega</span></div>
      ${choiceOpt(q.megaTypeChoices, null, null, 'quiz-mega-type')}
    </div>` : '';
  const megaTypeReveal = q.megaTypeAnswer ? `
    <div class="quiz-result ${q.megaTypeAnswer.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${q.megaTypeAnswer.correct ? 'Mega typing right' : `Mega typing: <b>${esc(q.megaTypeAnswer.truth)}</b>`}</div>
      ${choiceOpt(q.megaTypeChoices, q.megaTypeGuess, q.megaTypeAnswer.truth, 'quiz-mega-type')}
    </div>` : '';
  const megaAbAsk = pickingMegaAb ? `
    <div class="quiz-moves-ask">
      <div class="quiz-moves-prompt">${esc(megaLabel)} ability?</div>
      ${choiceOpt(q.megaAbChoices, null, null, 'quiz-mega-ab', (x) => x, 'ability')}
    </div>` : '';
  const megaAbReveal = q.megaAbAnswer ? `
    <div class="quiz-result ${q.megaAbAnswer.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${q.megaAbAnswer.correct ? 'Mega ability right' : `Mega ability: <b>${esc(q.megaAbAnswer.truth)}</b>`}</div>
      ${choiceOpt(q.megaAbChoices, q.megaAbGuess, q.megaAbAnswer.truth, 'quiz-mega-ab', (x) => x, 'ability')}
    </div>` : '';
  const facts = done ? `
    <div class="quiz-facts">
      <span class="opp-types">${s.types.map((t) => typeChip(t)).join('')}</span>
      <span class="muted">On ${s.usage}% of teams · #${state.meta.species.indexOf(s) + 1} most used</span>
      ${s.megas.filter((m) => m.pct >= 5).map((m) => `<span class="opp-mega">${esc(m.name || 'Mega')} ${m.pct}% · ${m.types.map((t) => typeChip(t)).join('')}${m.ability ? ` · ${esc(m.ability)}` : ''}</span>`).join('')}
      ${WEATHER_ABILITIES[s.abilities[0]?.name] ? `<span class="opp-weather">${WEATHER[WEATHER_ABILITIES[s.abilities[0].name]].icon} Sets ${WEATHER[WEATHER_ABILITIES[s.abilities[0].name]].label.toLowerCase()}</span>` : ''}
    </div>
    ${!q.moveChoices ? `<ul class="opp-moves quiz-moves">${s.moves.slice(0, 4).map(metaMoveRow).join('')}</ul>` : ''}
    <div class="opp-extra">${s.abilities[0] ? `${esc(s.abilities[0].name)} ${Math.round(s.abilities[0].pct)}%` : ''}${s.items[0] ? ` · ${esc(s.items[0].name)} ${Math.round(s.items[0].pct)}%` : ''}</div>
    <button class="primary" data-quiz-next>Next <kbd>Enter</kbd></button>` : '';
  return `
    <p class="muted learn-blurb">Name it, top moves, usual ability, then Mega typing / ability when it has one. Misses come back more often.</p>
    <div class="quiz-bar">
      <div class="seg">${seg('pool', 30, 'Top 30')}${seg('pool', 60, 'Top 60')}${seg('pool', 120, 'Top 120')}${seg('pool', 0, `All ${state.meta.species.length}`)}</div>
      <div class="seg">${seg('mode', 'choice', 'Pick from 4')}${seg('mode', 'type', 'Type the name')}</div>
      <div class="quiz-score">
        <span><b>${q.right}</b>/${q.total} this session</span>
        <span>Streak <b>${q.streak}</b></span>
        <span>Learned <b>${learned}</b>/${pool.length} <small class="muted">(3 right in a row)</small></span>
      </div>
    </div>
    <section class="card quiz-card">
      <div class="quiz-stage" style="--c1:${TYPE_COLORS[s.types[0]]};--c2:${TYPE_COLORS[s.types[1] ?? s.types[0]]}">
        ${monImg(s, 'quiz-img')}
      </div>
      <div class="quiz-side">
        ${a ? '' : nameAsk}
        ${nameLine}
        ${movePick}
        ${moveReveal}
        ${abilityAsk}
        ${abilityReveal}
        ${megaTypeAsk}
        ${megaTypeReveal}
        ${megaAbAsk}
        ${megaAbReveal}
        ${facts}
      </div>
    </section>
    ${trouble.length ? `
      <section class="card">
        <h3>Keep missing</h3>
        <div class="browse-grid">${trouble.map(({ p, st }) => `<div class="bmon static" title="${esc(p.name)}">${monImg(p)}<span>${esc(p.name)}</span><small>${st.right}/${st.seen}</small></div>`).join('')}</div>
        <p class="hint"><button class="small" data-action="reset-quiz">Reset meta progress</button></p>
      </section>` : ''}`;
}

// Learn → Types: pick up to three types and see the whole chart for them in one grid.
function learnTypesPage() {
  const picked = (state.typeLookup ?? []).filter((t) => TYPES.includes(t)).slice(0, 3);
  if (!picked.length) picked.push('Fire');
  const grid = typeGrid(picked);
  const name = picked.join(' / ');
  const picker = TYPES.map((x) => `
    <button type="button" class="tq-chip tl-pick ${picked.includes(x) ? 'on' : ''}" data-tl-type="${x}" style="--c:${TYPE_COLORS[x]}">${typeIcon(x)}<span>${x}</span></button>`).join('');
  const ti = ({ type, badge, offBadge }) => {
    const tip = [badge ? `they hit ${name} ${badge}` : '', offBadge ? `${name} can't hit it (${offBadge})` : ''].filter(Boolean).join(', ');
    return `<button type="button" class="ti ${state.typePop?.type === type ? 'sel' : ''}" data-tl-why="${type}" style="--c:${TYPE_COLORS[type]}" title="${esc(type)}${tip ? `: ${esc(tip)}` : ''}"><img src="/icons/types/${type.toLowerCase()}.svg" alt="${esc(type)}">${badge ? `<b class="bd">${badge}</b>` : ''}${offBadge ? `<b class="bd off">${offBadge}</b>` : ''}</button>`;
  };
  const ROW = { weak: 'They hit<br>me hard', even: 'They hit<br>me normal', resist: 'They hit<br>me weak' };
  const COL = { resist: 'I hit<br>weak', even: 'I hit<br>normal', strong: 'I hit<br>hard' };
  const body = grid.rows.map((r) => `
    <div class="tg-lab">${ROW[r]}</div>
    ${grid.cols.map((c) => `<div class="tg-cell ${grid.tone(r, c)}">${grid.cells[r][c].map(ti).join('')}</div>`).join('')}`).join('');
  const foot = `<div></div>${grid.cols.map((c) => `<div class="tg-lab col">${COL[c]}</div>`).join('')}`;
  return `
    <p class="muted learn-blurb">Tap up to 3 types (a dual type, or a move or ability that adds one). Each type below sits where it lands for ${esc(name)}${picked.length > 1 ? ': “I hit” is the best of its types' : ''}. Tap an icon for why.</p>
    <section class="card"><div class="tl-picker">${picker}</div></section>
    <section class="card tg-card">
      <h3 class="tg-title">${picked.map((t) => typeIcon(t)).join('')} ${esc(name)}</h3>
      <div class="tg" style="--n:${grid.cols.length}">${body}${foot}</div>
      <p class="tg-legend"><b class="bd">4×</b> their hit on ${esc(name)} when it's 4×, ¼× or 0× · <b class="bd off">0×</b> ${picked.length > 1 ? 'none of your types can hit it' : 'you can’t hit it'}</p>
    </section>`;
}

function learnMovesPage() {
  const q = state.moveQuiz;
  if (!q.current) nextMoveQuestion();
  if (q.current && !q.current.info) {
    const info = ready(lookup('move', q.current.name));
    if (info) {
      q.current.info = info;
      q.choices = buildMoveChoices(q.current.meta, info, movePool());
    }
  }
  const f = q.fields;
  const toggle = (key, label) => `
    <label class="mq-field" data-mq-field="${key}"><input type="checkbox" ${f[key] ? 'checked' : ''}> ${label}</label>`;
  if (!q.current) return '<div class="empty">Loading moves…</div>';
  if (!q.current.info || !q.choices) {
    return `
      <p class="muted learn-blurb">Guess facts about a move. Toggle what to test below.</p>
      <div class="mq-fields">${toggle('type', 'Type')}${toggle('cat', 'Physical / Special / Status')}${toggle('power', 'Power')}${toggle('accuracy', 'Accuracy')}${toggle('priority', 'Priority')}${toggle('effect', 'Effect')}</div>
      <section class="card"><p class="muted">Loading <b>${esc(q.current.name)}</b>…</p></section>`;
  }
  const info = q.current.info;
  const c = q.choices;
  const g = q.guess;
  const disabled = q.answer ? 'disabled' : '';
  const optBtn = (field, val, label) => {
    const selected = Object.prototype.hasOwnProperty.call(g, field) && (g[field] ?? null) === (val ?? null);
    let cls = selected ? 'on' : '';
    if (q.answer) {
      const truth = field === 'cat' ? info.cls
        : field === 'power' ? (info.power ?? null)
          : field === 'accuracy' ? (info.accuracy ?? null)
            : field === 'priority' ? (info.priority ?? 0)
            : field === 'type' ? info.type
              : info.effect;
      const ok = (val ?? null) === (truth ?? null);
      if (ok) cls = 'right';
      else if (selected) cls = 'wrong';
      else cls = 'dim';
    }
    const v = val == null ? '' : String(val);
    return `<button type="button" class="mq-opt ${cls}" data-mq-guess="${field}" data-mq-val="${esc(v)}" data-mq-null="${val == null ? '1' : '0'}" ${disabled}>${label}</button>`;
  };
  const sections = [];
  if (f.type) sections.push(`<div class="mq-block"><h4>Type</h4><div class="mq-opts">${c.typeOpts.map((t) => optBtn('type', t, `${typeIcon(t)} ${t}`)).join('')}</div></div>`);
  if (f.cat) sections.push(`<div class="mq-block"><h4>Category</h4><div class="mq-opts">${c.catOpts.map((cat) => optBtn('cat', cat, `${categoryIcon(cat)} ${cap(cat)}`)).join('')}</div></div>`);
  if (f.power) sections.push(`<div class="mq-block"><h4>Power</h4><div class="mq-opts">${c.powerOpts.map((p) => optBtn('power', p, p == null ? '—' : String(p))).join('')}</div></div>`);
  if (f.accuracy) sections.push(`<div class="mq-block"><h4>Accuracy</h4><div class="mq-opts">${c.accOpts.map((a) => optBtn('accuracy', a, a == null ? '—' : `${a}%`)).join('')}</div></div>`);
  if (f.priority) sections.push(`<div class="mq-block"><h4>Priority</h4><div class="mq-opts">${c.prioOpts.map((p) => optBtn('priority', p, p > 0 ? `+${p}` : p < 0 ? `−${-p}` : '0')).join('')}</div></div>`);
  if (f.effect) sections.push(`<div class="mq-block"><h4>Effect</h4><div class="mq-opts mq-effects">${c.effectOpts.map((ef) => optBtn('effect', ef, esc(ef))).join('')}</div></div>`);
  const needed = ['type', 'cat', 'power', 'accuracy', 'priority', 'effect'].filter((k) => f[k]);
  const readyGuess = needed.every((k) => Object.prototype.hasOwnProperty.call(g, k));
  const stats = moveQuizStats();
  const learned = Object.values(stats).filter((st) => st.streak >= 3).length;
  const result = q.answer ? `
    <div class="quiz-result ${q.answer.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${q.answer.correct ? 'Nailed it!' : 'Miss — correct answers highlighted'}</div>
      <p class="hint">${typeChip(info.type)} ${categoryIcon(info.cls)}${cap(info.cls)} · ${info.power ?? '—'} power · ${info.accuracy != null ? `${info.accuracy}%` : '—'} acc${info.priority ? ` · ${info.priority > 0 ? '+' : '−'}${Math.abs(info.priority)} priority` : ''}</p>
      <p class="move-pop-effect">${esc(info.effect || '')}</p>
      <button class="primary" data-mq-next>Next <kbd>Enter</kbd></button>
    </div>` : `<button class="primary" data-mq-check ${readyGuess && needed.length ? '' : 'disabled'}>Check</button>`;
  return `
    <p class="muted learn-blurb">Guess the facts you care about. Low scores and new moves show up more.</p>
    <div class="mq-fields">${toggle('type', 'Type')}${toggle('cat', 'Phys / Spec / Status')}${toggle('power', 'Power')}${toggle('accuracy', 'Accuracy')}${toggle('priority', 'Priority')}${toggle('effect', 'Effect')}</div>
    <div class="quiz-bar">
      <div class="quiz-score">
        <span><b>${q.right}</b>/${q.total}</span>
        <span>Streak <b>${q.streak}</b></span>
        <span>Solid <b>${learned}</b> <small class="muted">moves</small></span>
      </div>
      <button class="small" data-action="reset-move-quiz">Reset moves</button>
    </div>
    <section class="card">
      <h3 class="mq-name">${esc(q.current.name)}</h3>
      ${needed.length ? sections.join('') : '<p class="muted">Turn on at least one field to test.</p>'}
      ${result}
    </section>`;
}

function learnSpeedsPage() {
  const q = state.speedQuiz;
  if (!q.mons) nextSpeedQuestion();
  if (!q.mons) return '<div class="empty">Not enough Speed data in meta yet.</div>';
  const stats = speedQuizStats();
  const pool = speedPool();
  const learned = pool.filter((s) => stats[toId(s.name)]?.streak >= 3).length;
  const seg = (key, val, label) => `<button class="${q[key] === val ? 'on' : ''}" data-sq-${key}="${val}">${label}</button>`;
  const allGuessed = q.mons.every((m) => q.guess[m.name] != null);
  // Pokémon cards are dragged (pointer events, see the sqDrag block below) or tapped; once checked they're plain.
  const card = (m, extra = '') => `
    <div class="sq-mon-card ${q.sel === m.name ? 'sel' : ''} ${extra}" title="${esc(`${m.name}: slow ${m.bands.slow} · typical ${m.bands.typical} · fast ${m.bands.fast}`)}" ${q.answer ? '' : `data-sq-card="${esc(m.name)}"`}>
      ${monImg(m)}<div><b>${esc(m.name)}</b><span class="opp-types">${m.types.map((t) => typeChip(t)).join('')}</span></div>
    </div>`;
  const tray = q.mons.filter((m) => q.guess[m.name] == null);
  const ladder = [...q.speeds].sort((a, b) => b - a).map((spe, i) => {
    const holder = q.mons.find((m) => q.guess[m.name] === spe);
    const r = holder && q.answer?.rows.find((x) => x.name === holder.name);
    const cls = !r ? '' : r.ok ? 'ok' : 'bad';
    // Right: just the Pokémon and "exact". Wrong: what I put, an arrow, and who it should have been.
    const should = r && !r.ok ? q.mons.find((m) => m.target === spe) : null;
    const body = !holder ? '<span class="sq-empty">drop here</span>'
      : should ? `<div class="sq-swap">${card(holder)}<span class="sq-arrow">→</span>${card(should, 'want')}<b class="sq-err" title="Speed points off for ${esc(holder.name)}">off ${r.err}</b></div>`
        : `${card(holder)}${r ? '<b class="sq-err ok">exact</b>' : ''}`;
    return `
      <div class="sq-slot ${holder ? 'filled' : ''} ${cls}" data-sq-slot="${spe}">
        <span class="sq-rank">${i + 1}</span><b class="sq-spe-val">${spe}</b>
        <div class="sq-slot-body">${body}</div>
      </div>`;
  }).join('');
  const rows = `
    ${q.answer ? '' : `<div class="sq-tray ${q.sel && q.guess[q.sel] != null ? 'take' : ''}" data-sq-tray>
      ${tray.length ? tray.map(card).join('') : '<span class="sq-empty">All placed. Drag to swap, then Check.</span>'}
    </div>`}
    <div class="sq-ladder"><span class="sq-end">Fastest</span>${ladder}<span class="sq-end">Slowest</span></div>`;
  const result = q.answer ? `
    <div class="quiz-result ${q.answer.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${q.answer.correct ? 'Speed ladder nailed! Order right, total error 0' : `Order ${q.answer.order.ordered ? 'right' : `${q.answer.order.pairsRight}/${q.answer.order.pairsTotal} pairs`} · total error ${q.answer.total} Spe`}</div>
      ${q.answer.correct ? '' : `<p class="hint">${q.answer.hit}/6 exact · average ${(q.answer.total / q.mons.length).toFixed(1)} Spe off per Pokémon.${q.best === q.answer.total && q.total > 1 ? ' Best round this session.' : ''}</p>`}
      <button class="primary" data-sq-next>Next <kbd>Enter</kbd></button>
    </div>` : `<button class="primary" data-sq-check ${allGuessed ? '' : 'disabled'}>Check</button>`;
  const trouble = pool
    .map((p) => ({ p, st: stats[toId(p.name)] }))
    .filter((x) => x.st && x.st.seen > x.st.right)
    .sort((a, b) => (b.st.seen - b.st.right) / b.st.seen - (a.st.seen - a.st.right) / a.st.seen || b.st.seen - a.st.seen)
    .slice(0, 12);
  return `
    <p class="muted learn-blurb">Drag each Pokémon onto the level-50 Spe it has from usage (slow / typical / fast builds), or tap it and then a slot. Scored on the order of the ladder (pairs the right way round) and on total error: every Spe point you're off adds up, so swapping neighbours costs little and a fast one at the bottom costs a lot. Misses come back more often.</p>
    <div class="quiz-bar">
      <div class="seg">${seg('pool', 30, 'Top 30')}${seg('pool', 60, 'Top 60')}${seg('pool', 120, 'Top 120')}${seg('pool', 0, `All ${state.meta.species.length}`)}</div>
      <div class="seg">${seg('mode', 'typical', 'Shown Spe')}${seg('mode', 'any', 'Any common Spe')}</div>
      <div class="quiz-score">
        <span>Avg error <b>${q.total ? Math.round(q.errSum / q.total) : '—'}</b> <small class="muted">Spe / round</small></span>
        <span>Best <b>${q.best ?? '—'}</b></span>
        <span>Order right <b>${q.orderRight ?? 0}</b>/${q.total}</span>
        <span>Perfect <b>${q.right}</b>/${q.total}</span>
        <span>Streak <b>${q.streak}</b></span>
        <span>Solid <b>${learned}</b>/${pool.length} <small class="muted">(3 exact in a row)</small></span>
      </div>
      <button class="small" data-action="reset-speed-quiz">Reset speeds</button>
    </div>
    <section class="card sq-card">
      ${rows}
      ${result}
    </section>
    ${trouble.length ? `
      <section class="card">
        <h3>Keep missing</h3>
        <div class="browse-grid">${trouble.map(({ p, st }) => `<div class="bmon static" title="${esc(p.name)}">${monImg(p)}<span>${esc(p.name)}</span><small>${st.right}/${st.seen}</small></div>`).join('')}</div>
      </section>` : ''}`;
}

function learnPage() {
  if (!state.meta) return '<div class="empty">Loading usage stats…</div>';
  const body = state.learnTab === 'types' ? learnTypesPage()
    : state.learnTab === 'moves' ? learnMovesPage()
      : state.learnTab === 'speeds' ? learnSpeedsPage()
        : learnMetaPage();
  return `
    <div class="page-head learn-head">
      <h2>Learn</h2>
      ${learnTabs()}
    </div>
    ${body}`;
}

function teamPage() {
  const members = analysisMembers();
  const costs = state.data.settings.costs;
  const spendLines = allPokemon().map((p) => ({ p, c: planCost(p) })).filter((x) => x.c.total);

  const speed = members
    .map((p) => ({ p, spe: statsFor(p).spe }))
    .sort((a, b) => b.spe - a.spe);

  const defRows = TYPES.map((t) => {
    const mults = members.map((p) => effectiveness(t, formFor(p).types.filter(Boolean), activeAbility(p)));
    const weak = mults.filter((m) => m > 1).length;
    const resist = mults.filter((m) => m < 1).length;
    const flag = weak >= 3 && weak > resist ? 'danger-row' : weak >= 2 && resist === 0 ? 'warn-row' : '';
    const cell = (m) => `<td class="m m${String(m).replace('.', '_')}">${m === 1 ? '' : m === 0 ? '0' : m === 0.5 ? '½' : m === 0.25 ? '¼' : `${m}×`}</td>`;
    return `<tr class="${flag}"><th>${typeChip(t)}</th>${mults.map(cell).join('')}<td class="sum ${weak ? 'neg' : ''}">${weak}</td><td class="sum ${resist ? 'pos' : ''}">${resist}</td></tr>`;
  }).join('');

  const attackTypes = new Set();
  let pendingMoves = false;
  for (const p of members) {
    for (const m of buildFor(p).moves) {
      if (!m) continue;
      const info = lookup('move', m);
      if (info === 'pending') pendingMoves = true;
      else if (info && info.cls !== 'status') attackTypes.add(effectiveMoveType(p, info, m));
    }
  }
  const coverage = TYPES.map((def) => {
    const best = Math.max(0, ...[...attackTypes].map((a) => effectiveness(a, [def])));
    return `<span class="cov ${best > 1 ? 'se' : best < 1 ? 'nve' : ''}" style="--c:${TYPE_COLORS[def]}" title="Best: ${best}×">${typeIcon(def)}${def}</span>`;
  }).join('');

  return `
    <div class="page-head">
      <div>
        <h2>Team overview</h2>
        <p class="muted">${state.mode === 'target' ? 'Showing planned builds where they exist' : 'Showing in-game builds'} · <a data-action="toggle-mode">${state.mode === 'target' ? 'show in-game builds' : 'show planned builds'}</a></p>
      </div>
    </div>
    ${gamePlans()}
    ${backtestCard()}
    <div class="page-head sub"><h3>Your team</h3></div>
    ${teamSheet()}
    <div class="page-head sub">
      <h3>Analysis</h3>
      <div class="tabs small">
        ${activePlan() ? `<button class="${state.scope === 'lineup' ? 'on' : ''}" data-scope="lineup">Lineup</button>` : ''}
        <button class="${state.scope === 'team' || (state.scope === 'lineup' && !activePlan()) ? 'on' : ''}" data-scope="team">Team</button>
        <button class="${state.scope === 'all' ? 'on' : ''}" data-scope="all">Whole roster</button>
      </div>
    </div>
    <div class="team-grid">
    <section class="card">
      <h3>Defensive matchups</h3>
      <div class="table-scroll">
        <table class="matchups">
          <thead><tr><th></th>${members.map((p) => `<th title="${esc(p.species)}">${p.dexId ? `<img src="${sprite(formFor(p).spriteId)}" alt="${esc(p.species)}">` : esc(p.species.slice(0, 3))}</th>`).join('')}<th title="Weak">W</th><th title="Resist / immune">R</th></tr></thead>
          <tbody>${defRows}</tbody>
        </table>
      </div>
      <p class="hint">Red outline: 3+ members weak. Includes abilities like Flash Fire / Sap Sipper.</p>
    </section>

    <section class="card">
      <h3>Speed tiers</h3>
      <table class="speed">
        <thead><tr><th></th><th>Spe</th><th>+1</th><th>Tailwind</th></tr></thead>
        <tbody>${speed.map(({ p, spe }) => `<tr><th><a data-select="${p.id}">${esc(p.nickname || p.species)}</a></th><td>${spe}</td><td>${Math.floor(spe * 1.5)}</td><td>${spe * 2}</td></tr>`).join('')}</tbody>
      </table>
      <p class="hint">Under Trick Room, the bottom of this list moves first.</p>
    </section>

    <section class="card">
      <h3>Offensive coverage ${pendingMoves ? '<span class="muted">(loading move data…)</span>' : ''}</h3>
      <div class="coverage">${coverage}</div>
      <p class="hint">Colored = at least one damaging move hits that type super-effectively.</p>
    </section>

    <section class="card">
      <h3>VP plan</h3>
      <ul class="cost-lines">
        ${spendLines.map(({ p, c }) => `<li><a data-select="${p.id}">${esc(displayName(p))}</a><b>${c.total.toLocaleString()}</b></li>`).join('') || '<li class="muted">No planned spending</li>'}
      </ul>
      <details>
        <summary class="muted">VP prices</summary>
        <div class="cost-grid">
          ${Object.entries(costs).map(([k, v]) => `<label>${k} <input class="num" inputmode="numeric" autocomplete="off" data-root-path="settings.costs.${k}" data-type="number" value="${v}"></label>`).join('')}
        </div>
        ${state.data.settings.costsSource ? `<p class="hint">${esc(state.data.settings.costsSource)}</p>` : ''}
      </details>
    </section>

    ${inventoryCard()}

    <section class="card span-2">
      <h3>Team notes</h3>
      <textarea rows="6" data-root-path="team.notes" placeholder="Game plan, leads, threats…">${esc(state.data.team.notes)}</textarea>
    </section>
    </div>`;
}

function teamSheet() {
  const members = teamIds().map(byId);
  if (!members.length) return '<div class="card muted">Star Pokémon in the sidebar to build a team.</div>';
  const lineup = activePlan()?.slots ?? null;
  return `<div class="sheet">${members.map((p) => {
    const slot = lineup ? lineup.indexOf(p.id) : -1;
    const b = buildFor(p);
    const form = formFor(p);
    const st = statsFor(p);
    const itemInfo = b.item ? ready(lookup('item', b.item)) : null;
    const moves = b.moves.map((m) => {
      const info = m ? ready(lookup('move', m)) : null;
      const t = info ? effectiveMoveType(p, info, m) : null;
      if (!m) return `<li style="--c:#4a5263"><span class="ticon"></span><span class="muted">—</span></li>`;
      return `<li style="--c:${t ? TYPE_COLORS[t] : '#4a5263'}"><button type="button" class="move-ref" data-move-info="${esc(m)}" title="Move info">${t ? typeIcon(t) : '<span class="ticon"></span>'}<span>${esc(m)}</span></button></li>`;
    }).join('');
    return `
      <article class="sheet-card ${lineup && slot < 0 ? 'out' : ''}" data-select="${p.id}" title="Open ${esc(p.species)}" style="--c1:${TYPE_COLORS[form.types[0]]};--c2:${TYPE_COLORS[form.types[1] ?? form.types[0]]}">
        ${slot >= 0 ? `<span class="sheet-slot">${slot < 2 ? 'Lead' : 'Back'} ${slot + 1}</span>` : lineup ? '<span class="sheet-slot off">Sits out</span>' : ''}
        <div class="sheet-top">
          ${form.spriteId ? `<img class="sheet-sprite" src="${sprite(form.spriteId)}" alt="">` : '<div class="sheet-sprite noimg">?</div>'}
          <div class="sheet-id">
            <div class="sheet-name">${esc(p.nickname || p.species)}</div>
            <div class="sheet-types">${form.types.map((t) => typeChip(t)).join('')}</div>
            <div class="sheet-meta">${esc(form.abilityOverride ?? b.ability)}</div>
            <div class="sheet-meta">${itemInfo?.sprite ? `<img src="${esc(itemInfo.sprite)}" alt="">` : ''}${esc(b.item || 'No item')}</div>
          </div>
        </div>
        <ul class="sheet-moves">${moves}</ul>
        <div class="sheet-stats">${STATS.map((s) => `<span><small>${STAT_LABEL[s]}</small><b>${st[s]}</b></span>`).join('')}</div>
      </article>`;
  }).join('')}</div>`;
}

function planMon(id, n, link = true) {
  const p = byId(id);
  if (!p) return `<div class="plan-mon empty"><span class="plan-n">${n}</span><div class="plan-sprite noimg">?</div><span class="plan-name muted">Empty</span></div>`;
  const form = formFor(p);
  const tag = link ? 'button' : 'div';
  return `
    <${tag} class="plan-mon" ${link ? `data-select="${p.id}" title="Open ${esc(p.species)}"` : ''} style="--c1:${TYPE_COLORS[form.types[0]]};--c2:${TYPE_COLORS[form.types[1] ?? form.types[0]]}">
      <span class="plan-n">${n}</span>
      ${form.spriteId ? `<img class="plan-sprite" src="${sprite(form.spriteId)}" alt="">` : '<div class="plan-sprite noimg">?</div>'}
      <span class="plan-name">${esc(p.nickname || p.species)}</span>
    </${tag}>`;
}

const roughPct = (n) => `~${Math.min(100, Math.round(n))}%`;

function duelText(name, d) {
  const ko = d.ourHits === 1 ? `KOs in one hit with ${d.ourMove}` : `KOs in ${d.ourHits} hits with ${d.ourMove} (${roughPct(d.ourPct)} each)`;
  return `${name} ${d.first ? 'moves first and ' : ''}${ko}, ${d.taken < 1 ? 'taking no damage' : `taking ${roughPct(d.taken)}`}`;
}

function fitRowText(r) {
  const top = r.answers[0];
  const both = r.o.alt ? ` (Mega or not)` : '';
  const text = top ? `${r.o.name}${both}: ${duelText(top.p.name, top.d)}${r.answers.length > 1 ? `. Also beaten by ${nameList(r.answers.slice(1).map((a) => a.p.name))}` : ''}.`
    : r.status === 'tailwind' ? `${r.o.name}${both}: only with Tailwind up. ${duelText(r.tailwind[0].p.name, r.tailwind[0].tw)}.`
    : `${r.o.name}${both}: nothing in this lineup beats it one-on-one${r.beats.length ? `, and it beats ${nameList(r.beats.map((p) => p.name))}` : ''}.`;
  if (!r.tr) return text;
  const t = r.tr.answers[0];
  return `${text} Under Trick Room: ${t ? duelText(t.p.name, t.d) : 'nothing beats it'}.`;
}

function fitLeadText(fit) {
  if (!fit.leads.length) return '';
  const parts = fit.leads.map((l) => (l.by.length ? `${l.o.name}: ${nameList(l.by.map((p) => p.name))} beat${l.by.length > 1 ? '' : 's'} it`
    : l.beatsBoth ? `${l.o.name} beats both your leads` : `${l.o.name}: no clean answer up front`));
  const notes = fit.notes.map((n) => (n.kind === 'fakeout'
    ? `${nameList(n.by.map((o) => o.name))} may Fake Out ${n.setter.name}: Protect it turn 1`
    : 'Both are slower than your leads: no Tailwind needed turn 1'));
  return `Vs likely leads ${fit.leads.map((l) => l.o.name).join(' + ')}: ${[...parts, ...notes].join('. ')}.`;
}

function planTagsHtml(plan) {
  const pace = PLAN_PACE[plan.pace];
  const chips = [];
  if (pace) chips.push(`<span class="plan-tag pace-${plan.pace}" title="${esc(pace.tip)}">${esc(pace.label)}</span>`);
  const vsList = Array.isArray(plan.vs) ? plan.vs : plan.vs ? [plan.vs] : [];
  for (const t of vsList) {
    const tag = MATRIX_VS[t];
    chips.push(`<span class="plan-tag vs" title="${esc(tag?.tip || vsLabel(t))}">${esc(vsLabel(t))}</span>`);
  }
  return chips.length ? `<div class="plan-tags">${chips.join('')}</div>` : '';
}

const TONE_ORDER = { win: 0, even: 1, loss: 2 };
const rankLabel = (n) => (n === 0 ? '1st' : n === 1 ? '2nd' : n === 2 ? '3rd' : `${n + 1}th`);

function chipToneInfo(pick, vs, fit = null) {
  const r = resolvedPick(pick, { vs });
  if (!r) return null;
  return fit ? oppFitTone(fit) : cellFitTone(r, vs);
}

// Best tone first (green → amber → red), then higher score. Keeps matrix index `i` for select/pop.
function orderCellPicks(pace, vs, { fitOf = null } = {}) {
  const cell = matrixCell(pace, vs);
  const picks = cell?.picks ?? [];
  return picks
    .map((pick, i) => {
      const fit = fitOf?.(pace, vs, i) ?? null;
      const tone = chipToneInfo(pick, vs, fit);
      return { pace, vs, i, pick, fit, tone };
    })
    .sort((a, b) => (TONE_ORDER[a.tone?.tone] ?? 9) - (TONE_ORDER[b.tone?.tone] ?? 9)
      || (b.tone?.score ?? b.fit?.score ?? 0) - (a.tone?.score ?? a.fit?.score ?? 0)
      || a.i - b.i);
}

// Persist pick order so 1st in the file matches best tone (fixes amber-above-green).
function reorderMatrixByTone() {
  if (moveWait(allPlans())) return false;
  let changed = false;
  for (const cell of state.data.team.matrix) {
    if ((cell.picks?.length ?? 0) < 2) continue;
    const ordered = orderCellPicks(cell.pace, cell.vs).map((x) => x.pick);
    const same = ordered.every((p, i) => p.lineupId === cell.picks[i].lineupId && p.stratId === cell.picks[i].stratId);
    if (same) continue;
    const ap = state.data.team.activePick;
    if (ap && ap.pace === cell.pace && ap.vs === cell.vs) {
      const was = cell.picks[ap.i];
      const ni = ordered.findIndex((p) => p.lineupId === was?.lineupId && p.stratId === was?.stratId);
      if (ni >= 0) ap.i = ni;
    }
    cell.picks = ordered;
    changed = true;
  }
  return changed;
}

// Rebuild every matrix cell from plan scores (lineup × matchup pool). Keeps prior strat pairings when still eligible.
function preferStratByCell() {
  const map = new Map();
  for (const cell of state.data.team.matrix || []) {
    const prefer = new Map();
    for (const p of cell.picks || []) {
      if (p.lineupId && p.stratId && !prefer.has(p.lineupId)) prefer.set(p.lineupId, p.stratId);
    }
    map.set(`${cell.pace}|${cell.vs}`, prefer);
  }
  return map;
}

function refreshMatrixBest() {
  if (!state.meta?.species?.length) return false;
  const lineups = state.data.team.lineups || [];
  const strats = state.data.team.strats || [];
  if (!lineups.length || !strats.length) return false;
  const wait = moveWait(lineups);
  if (wait) { toast(wait); return false; }
  const next = buildMatrix({
    lineups,
    strats,
    formsOf: (lu) => {
      const mons = (lu.slots || []).map(byId).filter(Boolean);
      if (mons.length < 2) return null;
      return lineupForms(mons);
    },
    opponentsFor: (vs, pace) => matrixThreats(vs, pace),
    maxPicks: MATRIX_MAX_PICKS,
    ctx: { doubles: false },
    prefer: preferStratByCell(),
  });
  if (matrixEqual(state.data.team.matrix, next)) return false;
  const ap = state.data.team.activePick;
  let keep = null;
  if (ap) {
    const was = matrixCell(ap.pace, ap.vs)?.picks?.[ap.i];
    if (was) keep = { pace: ap.pace, vs: ap.vs, lineupId: was.lineupId, stratId: was.stratId };
  }
  state.data.team.matrix = next;
  if (keep) {
    const cell = matrixCell(keep.pace, keep.vs);
    const i = cell?.picks?.findIndex((p) => p.lineupId === keep.lineupId && p.stratId === keep.stratId) ?? -1;
    state.data.team.activePick = i >= 0 ? { pace: keep.pace, vs: keep.vs, i } : null;
  } else if (ap) {
    state.data.team.activePick = null;
  }
  cellToneCache = { key: null, tones: new Map() };
  return true;
}

const CHIP_ICO = {
  tw: { label: 'TW', tip: 'We rely on Tailwind' },
  tr: { label: 'TR', tip: 'We rely on Trick Room' },
  fo: { label: 'FO', tip: 'Answers their Fake Out' },
};
function chipIconsHtml(keys, side) {
  if (!keys.length) return '';
  return `<span class="mx-pace-icons ${side}">${keys.map((k) => {
    const ico = CHIP_ICO[k] || { label: k.toUpperCase(), tip: k };
    return `<span class="mx-ico ${k}" title="${esc(ico.tip)}">${esc(ico.label)}</span>`;
  }).join('')}</span>`;
}

function pickChipHtml(pace, vs, i, pick, {
  selectable = false, fit = null, best = false, tone = null, displayRank = null, named = false,
} = {}) {
  const r = resolvedPick(pick, { pace, vs, i });
  if (!r) return '';
  const active = isActivePick(pace, vs, i);
  const rank = displayRank != null ? rankLabel(displayRank) : rankLabel(i);
  const cellTone = tone || (!fit ? cellFitTone(r, vs) : oppFitTone(fit));
  const toneCls = cellTone?.tone ? `mx-${cellTone.tone}` : '';
  // Battle pick step still shows plan score; matrix overview leaves beats N/8 for the popover.
  const score = fit
    ? `<small class="mx-score" title="Plan score vs their six">${fit.score.toFixed(1)}</small>`
    : '';
  const strat = stratById(pick.stratId);
  const ours = chipIconsHtml(stratOurIcons(strat), 'ours');
  const theirs = chipIconsHtml(stratTheirIcons(strat), 'theirs');
  const tip = [
    r.stratName ? `${r.lineupName} · ${r.stratName}` : (r.lineupName || ''),
    cellTone?.tip || (selectable ? 'Bring this four' : 'Details'),
  ].filter(Boolean).join(' — ');
  const mons = `<span class="mx-chip-mons">${[0, 1, 2, 3].map((j) => {
    const p = byId(r.slots[j]);
    if (!p) return '<span class="mx-chip-mon empty" title="Empty">?</span>';
    const form = formFor(p);
    const src = form.spriteId ? sprite(form.spriteId) : '';
    const label = p.nickname || p.species;
    return src
      ? `<img class="mx-chip-mon" src="${src}" alt="${esc(label)}" title="${esc(label)}${j < 2 ? ' (lead)' : ''}">`
      : `<span class="mx-chip-mon empty" title="${esc(label)}">?</span>`;
  }).join('')}</span>`;
  const label = named && (r.lineupName || r.stratName)
    ? `<span class="mx-chip-label">${esc(r.lineupName || '')}${r.stratName ? ` · ${esc(r.stratName)}` : ''}</span>`
    : '';
  // Front = ours (TW/TR); sprites; back = theirs (FO…).
  const body = `<span class="mx-rank">${esc(rank)}</span>${ours}${mons}${theirs}${score}${label}`;
  const cls = `mx-chip ${named ? 'named' : ''} ${toneCls} ${active ? 'on' : ''} ${best ? 'best' : ''}`;
  if (selectable) {
    return `
      <div class="${cls}" title="${esc(tip)}">
        <button type="button" class="mx-chip-main" data-pick-select data-pick-pace="${esc(pace)}" data-pick-vs="${esc(vs)}" data-pick-i="${i}" title="${esc(tip)}">
          ${body}
        </button>
        <button type="button" class="mx-chip-info" data-pick-pop="${esc(pace)}|${esc(vs)}|${i}" title="Details">ⓘ</button>
      </div>`;
  }
  return `
    <div class="${cls}" title="${esc(tip)}">
      <button type="button" class="mx-chip-main" data-pick-pop="${esc(pace)}|${esc(vs)}|${i}" title="${esc(tip)}">${body}</button>
    </div>`;
}

function renderChipList(entries, { selectable = false, isBest = null, named = false } = {}) {
  const sorted = [...entries].sort((a, b) => (TONE_ORDER[a.tone?.tone] ?? 9) - (TONE_ORDER[b.tone?.tone] ?? 9)
    || (b.tone?.score ?? b.fit?.score ?? 0) - (a.tone?.score ?? a.fit?.score ?? 0)
    || a.i - b.i);
  return sorted.map((e, displayRank) => pickChipHtml(e.pace, e.vs, e.i, e.pick, {
    selectable,
    fit: e.fit,
    tone: e.tone,
    displayRank,
    named,
    best: isBest?.(e.pace, e.vs, e.i),
  })).join('');
}

// Matrix pick = lineup + strat. Strat lives here (not in a separate list): how this four plays in this cell.
function pickDetailCard(resolved) {
  if (!resolved) return '<p class="muted">Missing lineup or strat.</p>';
  const members = teamIds().map(byId);
  const out = members.filter((p) => !resolved.slots.includes(p.id));
  const editing = state.editPlans;
  const si = state.data.team.strats.findIndex((s) => s.id === resolved.stratId);
  const stratEdit = editing && si >= 0 ? `
    <div class="pick-strat editing">
      <div class="pick-strat-head"><b>Strat</b> <span class="muted">how this four plays here</span></div>
      <input class="plan-title-input" data-root-path="team.strats.${si}.name" value="${esc(resolved.stratName)}" placeholder="Strat name">
      <label class="plan-pace-edit">Pace
        <select data-root-path="team.strats.${si}.pace">
          <option value="">—</option>
          ${Object.entries(PLAN_PACE).map(([k, v]) => `<option value="${k}" ${resolved.pace === k || state.data.team.strats[si].pace === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select>
      </label>
      <textarea rows="2" data-root-path="team.strats.${si}.about" placeholder="When / how this strat plays">${esc(state.data.team.strats[si].about || '')}</textarea>
      <textarea rows="2" data-root-path="team.strats.${si}.turn1" placeholder="Turn 1 plan">${esc(state.data.team.strats[si].turn1 || '')}</textarea>
      <label class="plan-tag-edit"><input type="checkbox" data-strat-tag="fo" data-strat-i="${si}" ${(state.data.team.strats[si].tags || []).includes('fo') ? 'checked' : ''}> Answers Fake Out <span class="muted">(FO badge on the chip)</span></label>
      <button type="button" class="danger small" data-del-strat="${si}">Delete strat</button>
    </div>` : `
    <div class="pick-strat">
      <div class="pick-strat-head">
        <b>Strat</b>
        ${resolved.stratName ? `<span class="pick-strat-name">${esc(resolved.stratName)}</span>` : '<span class="muted">No strat</span>'}
        ${planTagsHtml({ pace: resolved.pace || stratById(resolved.stratId)?.pace, vs: resolved.vs })}
        ${stratTheirIcons(stratById(resolved.stratId)).includes('fo') ? '<span class="plan-tag pace-fo" title="Answers their Fake Out">FO</span>' : ''}
      </div>
      ${resolved.stratAbout ? `<p class="plan-about">${esc(resolved.stratAbout)}</p>` : ''}
      ${resolved.turn1 ? `<p class="muted"><b>T1</b> ${esc(resolved.turn1)}</p>` : '<p class="muted">No turn-1 note.</p>'}
    </div>`;
  return `
    <div class="pick-detail">
      <h3>${esc(resolved.lineupName || 'Untitled lineup')}</h3>
      <div class="plan-lineup">
        <div class="plan-group"><small>Lead</small><div class="plan-pair">${planMon(resolved.slots[0], 1, false)}${planMon(resolved.slots[1], 2, false)}</div></div>
        <div class="plan-group"><small>Back</small><div class="plan-pair">${planMon(resolved.slots[2], 3, false)}${planMon(resolved.slots[3], 4, false)}</div></div>
      </div>
      ${resolved.lineupAbout ? `<p class="plan-about">${esc(resolved.lineupAbout)}</p>` : ''}
      ${stratEdit}
      ${(() => {
        const tone = cellFitTone(resolved, resolved.vs || 'general');
        if (!tone) return '';
        return `<p class="mx-beat-line" title="${esc(tone.tip)}"><b>Beats ${tone.answered}/${tone.n}</b> vs ${esc(vsLabel(resolved.vs || 'general'))}${tone.open ? ` · open ${tone.open}` : ''}</p>`;
      })()}
      ${holesBlock(resolved)}
      ${out.length ? `<p class="plan-out muted">Sits out: ${out.map((p) => esc(p.nickname || p.species)).join(', ')}</p>` : ''}
    </div>`;
}

function pickPopHtml() {
  const pop = state.pickPop;
  if (!pop) return '';
  const cell = matrixCell(pop.pace, pop.vs);
  const pick = cell?.picks?.[pop.i];
  const resolved = pick ? resolvedPick(pick, { pace: pop.pace, vs: pop.vs, i: pop.i }) : null;
  return `
    <div class="pick-pop" style="left:${pop.x}px;top:${pop.y}px" role="dialog">
      <button type="button" class="x" data-pick-pop-close title="Close">×</button>
      ${pickDetailCard(resolved)}
    </div>`;
}

function gamePlans() {
  const lineups = state.data.team.lineups;
  const strats = state.data.team.strats;
  const editing = state.editPlans;
  const members = teamIds().map(byId);
  const cols = matrixTypeCols();
  const options = (sel) => `<option value="">—</option>${members.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.nickname || p.species)}</option>`).join('')}`;
  const lineupOpts = (sel) => `<option value="">—</option>${lineups.map((l) => `<option value="${esc(l.id)}" ${l.id === sel ? 'selected' : ''}>${esc(l.name || l.id)}</option>`).join('')}`;
  const stratOpts = (sel) => `<option value="">—</option>${strats.map((s) => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.name || s.id)}</option>`).join('')}`;

  const typeLabel = (vs) => {
    const tag = MATRIX_VS[vs];
    const short = vs === 'general' ? 'Gen'
      : vs === 'water' ? 'Water'
        : vs === 'fighting' ? 'Fight'
          : vs === 'fire-steel' ? 'F/S'
            : vsLabel(vs);
    return `<span class="mx-vs-lab" title="${esc(tag?.tip || vsLabel(vs))}">${esc(short)}</span>`;
  };

  const cellHtml = (pace, vs) => {
    const cell = matrixCell(pace, vs);
    const picks = cell?.picks ?? [];
    if (editing) {
      const rows = Array.from({ length: MATRIX_MAX_PICKS }, (_, i) => {
        const p = picks[i] || { lineupId: '', stratId: '' };
        return `<div class="mx-edit-row">
          <span class="mx-rank">${i + 1}</span>
          <select data-mx-pace="${esc(pace)}" data-mx-vs="${esc(vs)}" data-mx-i="${i}" data-mx-field="lineupId" title="Lineup">${lineupOpts(p.lineupId)}</select>
          <select data-mx-pace="${esc(pace)}" data-mx-vs="${esc(vs)}" data-mx-i="${i}" data-mx-field="stratId" title="Strat">${stratOpts(p.stratId)}</select>
        </div>`;
      }).join('');
      return `<td class="mx-cell editing">${rows}</td>`;
    }
    const entries = orderCellPicks(pace, vs);
    if (!entries.length) {
      return `<td class="mx-cell empty mx-hole" title="No pick for this matchup × pace — a hole to fill"><span class="muted">—</span></td>`;
    }
    return `<td class="mx-cell">${renderChipList(entries)}</td>`;
  };

  // Matchup tags as rows, paces as columns — Neutral | Anti-TW | Anti-TR (Our TW/TR live in Neutral with icons).
  const grid = `
    <div class="mx-scroll">
      <table class="mx-grid">
        <thead><tr><th title="Matchup"></th>${MATRIX_PACE_ORDER.map((pace) => `<th title="${esc(PLAN_PACE[pace]?.tip || '')}">${esc(PLAN_PACE[pace]?.label || pace)}</th>`).join('')}</tr></thead>
        <tbody>
          ${cols.map((vs) => `
            <tr>
              <th>${typeLabel(vs)}${editing && vs !== 'general' ? ` <button type="button" class="x tiny" data-mx-rm-col="${esc(vs)}" title="Hide row">×</button>` : ''}</th>
              ${MATRIX_PACE_ORDER.map((pace) => cellHtml(pace, vs)).join('')}
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  const addCol = editing ? `
    <div class="mx-add-col">
      <span class="muted">Add matchup row</span>
      ${MATRIX_VS_ORDER.filter((t) => !cols.includes(t)).map((t) => `<button type="button" class="small" data-mx-add-col="${t}" title="${esc(MATRIX_VS[t]?.tip || '')}">${esc(vsLabel(t))}</button>`).join('') || '<span class="muted">All matchups shown</span>'}
    </div>` : '';

  // Strats used with this lineup across the matrix (one lineup can pair with several).
  const stratsFor = (lineupId) => {
    const seen = new Set();
    const out = [];
    for (const cell of state.data.team.matrix) {
      for (const p of cell.picks) {
        if (p.lineupId !== lineupId || seen.has(p.stratId)) continue;
        seen.add(p.stratId);
        const st = stratById(p.stratId);
        if (st) out.push(st);
      }
    }
    return out;
  };

  const lineupCard = (lu, i) => {
    const withStrats = stratsFor(lu.id);
    const stratChips = withStrats.length
      ? `<div class="lineup-strats">${withStrats.map((st) => `<span class="plan-tag" title="${esc(st.about || '')}">${esc(st.name || st.id)}</span>`).join('')}</div>`
      : '<p class="muted lineup-strats-empty">No matrix strat yet</p>';
    return editing ? `
    <article class="plan-card editing">
      <input class="plan-title-input" data-root-path="team.lineups.${i}.name" value="${esc(lu.name)}" placeholder="Lineup name">
      <textarea rows="2" data-root-path="team.lineups.${i}.about" placeholder="What this four is good at">${esc(lu.about)}</textarea>
      <div class="plan-edit-slots">
        ${lu.slots.map((id, k) => `<label>${k < 2 ? 'Lead' : 'Back'} ${k + 1}<select data-root-path="team.lineups.${i}.slots.${k}">${options(id)}</select></label>`).join('')}
      </div>
      ${stratChips}
      <button class="danger small" data-del-lineup="${i}">Delete lineup</button>
    </article>` : `
    <article class="plan-card">
      <header><h4>${esc(lu.name || 'Untitled')}</h4>${lu.about ? `<p class="plan-about">${esc(lu.about)}</p>` : ''}</header>
      <div class="plan-lineup">
        <div class="plan-group"><small>Lead</small><div class="plan-pair">${planMon(lu.slots[0], 1)}${planMon(lu.slots[1], 2)}</div></div>
        <div class="plan-group"><small>Back</small><div class="plan-pair">${planMon(lu.slots[2], 3)}${planMon(lu.slots[3], 4)}</div></div>
      </div>
      ${stratChips}
    </article>`;
  };

  return `
    <div class="page-head sub">
      <h3>Matchup matrix <span class="muted">matchup × Neutral / Anti-TW / Anti-TR · TW/TR icons on chips</span></h3>
      <div class="tabs small">
        ${editing ? '<button data-action="add-lineup">+ Lineup</button><button data-action="add-strat">+ Strat</button>' : ''}
        <button type="button" data-action="refresh-matrix" title="Re-rank every cell from plan scores vs that matchup’s meta pool">Score-fill</button>
        <button class="${editing ? 'on' : ''}" data-action="toggle-plan-edit">${editing ? 'Done' : 'Edit'}</button>
      </div>
    </div>
    ${grid}
    ${addCol}
    <div class="page-head sub"><h3>Lineups <span class="muted">the fours · strats show on matrix chips and in the pick popover</span></h3></div>
    <div class="plan-grid">${lineups.map(lineupCard).join('') || '<div class="card muted">No lineups yet.</div>'}</div>
    ${editing ? '<p class="hint">Each matrix cell is a lineup <b>with</b> a strat. Add a strat here, pick it in a cell, then open the chip’s popover to edit how it plays (pace for TW/TR badges, “Answers Fake Out” for the FO badge). Unused strats stay available in the cell dropdowns.</p>' : `<p class="hint">Rows are matchup reads (<b>General</b>, <b>Water-heavy</b>, <b>Fighting-heavy</b>, <b>Fire / Steel</b>); columns are <b>Neutral</b>, <b>Anti-TW</b>, <b>Anti-TR</b>. Chip badges: front = ours (TW/TR), back = theirs (FO). Color = fit tone; tap for names, strat, and who’s open. Empty red = real hole.</p>`}`;
}

const fitLegend = () => `<p class="hint">Best fit: each lineup is checked one-on-one against each of their Pokémon, using their usual Smogon set and your builds (damage, Speed, priority, Focus Sash, Intimidate, weather): who knocks out whom first. The icons show how it handles each one (hover for why): <span class="pt-key pt-strong">beats it, taking half or less</span> <span class="pt-key pt-answered">beats it</span> <span class="pt-key pt-tailwind">only with Tailwind</span> <span class="pt-key pt-open">nothing beats it</span>. Lead pairs also score against their two most likely leads, and every pair of yours against every pair of theirs for one turn ("2 vs 2": your best two attacks together, where spread moves hit both, against theirs). Speed shows how many of theirs each of yours outspeeds on average — normal → under Tailwind → under Trick Room — and lineups with no Tailwind are docked when half the four are outsped by most of theirs. Ties go to the higher plan in the list.</p>`;

function speedChip(fit) {
  const s = fit.speed;
  if (!s) return '';
  const line = (rows) => rows.map((r) => `${r.name} ${r.outspeeds}/${s.n} (Spe ${Math.round(r.spe)})`).join('\n');
  const tip = [
    `Average of how many of their ${s.n} each of yours outspeeds.`,
    `Normal:\n${line(s.base)}`,
    `Tailwind:\n${line(s.tw)}`,
    `Trick Room (slowest first):\n${line(s.tr)}`,
    s.stranded.length ? `Without help: ${s.stranded.join(', ')} outspeed fewer than half of theirs.` : '',
  ].filter(Boolean).join('\n\n');
  const cls = !s.hasTw && s.stranded.length ? 'fit-neg' : s.avg.tw - s.avg.base >= 1 ? 'fit-pos' : 'fit-mid';
  return `<span class="${cls}" title="${esc(tip)}">Spe ${s.avg.base}→${s.avg.tw} TW${s.avg.tr != null ? ` · ${s.avg.tr} TR` : ''}</span>`;
}

function fitBlock(fit, best) {
  const names = (status) => fit.rows.filter((r) => r.status === status).map((r) => esc(r.o.name));
  const open = names('open');
  const tw = names('tailwind');
  const trOpen = fit.trickRoom.length ? fit.rows.filter((r) => r.tr.status === 'open').map((r) => esc(r.o.name)) : null;
  const syn = Math.round(fit.synergy.reduce((s, x) => s + x.points, 0) * 100) / 100;
  const duo = Math.round(DOUBLES_WEIGHT * (fit.doubles ?? 0) * 100) / 100;
  return `
    <div class="plan-fit">
      <span class="fit-pos" title="Opponents a Pokémon in this lineup beats one-on-one">Beats ${fit.answered}/${fit.rows.length}</span>
      ${tw.length ? `<span class="fit-mid" title="Only beaten once Tailwind is up">Needs Tailwind: ${tw.join(', ')}</span>` : ''}
      ${open.length ? `<span class="fit-neg" title="Nothing in this lineup beats them one-on-one">Open: ${open.join(', ')}</span>` : ''}
      ${trOpen ? `<span class="${trOpen.length ? 'fit-neg' : 'fit-pos'}" title="${esc(nameList(fit.trickRoom.map((o) => `${o.name} (${Math.round(o.moves.find((mv) => mv.name === 'Trick Room')?.pct ?? 100)}% run it)`)))} may set Trick Room, so each of theirs counts ${Math.round(fit.trickRoomWeight * 100)}% as it goes under Trick Room">Trick Room: ${trOpen.length ? `open ${trOpen.join(', ')}` : 'beats all'}</span>` : ''}
      ${speedChip(fit)}
      ${syn ? `<span class="${syn > 0 ? 'fit-pos' : 'fit-neg'}" title="${esc(fit.synergy.filter((x) => x.points).map((x) => `${signed(x.points)} ${x.text}`).join('\n'))}">Together ${signed(syn)}</span>` : ''}
      ${duo ? `<span class="${duo > 0 ? 'fit-pos' : 'fit-neg'}" title="Each pair of yours against each pair of theirs for one turn: your best two attacks together (spread moves hit both) against theirs. Positive: your pairs hit harder than theirs.">2 vs 2 ${signed(duo)}</span>` : ''}
      ${best ? '<span class="fit-best">Best fit</span>' : ''}
    </div>
    <div class="plan-threats">${fit.rows.map((r) => `<span class="pt pt-${r.status}" title="${esc(fitRowText(r))}"><img src="${r.o.sprite}" alt="${esc(r.o.name)}"></span>`).join('')}</div>`;
}

const fitWhy = (fit) => {
  const mega = fit?.megaId ? byId(fit.megaId) : null;
  return `
  ${mega ? `<p class="pick-rec-mega"><span class="mega-spark">✦</span> Score assumes <b>Mega ${esc(mega.nickname || mega.species)}</b></p>` : ''}
  <ul class="plan-why">${fit.rows.map((r) => `<li class="pt-${r.status}">${esc(fitRowText(r))}</li>`).join('')}</ul>
  ${fit.leads.length ? `<p class="plan-leads">${esc(fitLeadText(fit))}</p>` : ''}
  ${synergyLine(fit.synergy) && `<div class="plan-holes">${synergyLine(fit.synergy)}</div>`}`;
};

function inventoryCard() {
  const inv = state.data.inventory;
  const held = new Map();
  for (const p of teamIds().map(byId)) {
    const item = buildFor(p).item;
    if (item) held.set(norm(item), [...(held.get(norm(item)) ?? []), p.nickname || p.species]);
  }
  const dupes = [...held.values()].filter((names) => names.length > 1);
  return `
    <section class="card">
      <h3>Inventory</h3>
      ${dupes.map((names) => `<p class="warn">Item clause: ${esc(names.join(' and '))} hold the same item.</p>`).join('')}
      <div class="inv-grid">
        <label class="wide">Held items <input data-root-path="inventory.items" data-type="list" value="${esc(inv.items.join(', '))}"></label>
        <label class="wide">Mega Stones <input data-root-path="inventory.megaStones" data-type="list" value="${esc(inv.megaStones.join(', '))}" placeholder="None yet"></label>
        <label>Training Tickets <input class="num" inputmode="numeric" autocomplete="off" data-root-path="inventory.trainingTickets" data-type="number" value="${inv.trainingTickets}"></label>
        <label>Teammate Tickets <input class="num" inputmode="numeric" autocomplete="off" data-root-path="inventory.teammateTickets" data-type="number" value="${inv.teammateTickets}"></label>
      </div>
      ${inv.notes ? `<p class="hint">${esc(inv.notes)}</p>` : ''}
    </section>`;
}

function readHash() {
  const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
  state.page = ['team', 'battle', 'learn'].includes(page) ? page : 'pokemon';
  if (page === 'pokemon' && id && byId(id)) state.selectedId = id;
}

function syncHash() {
  const hash = state.page === 'pokemon' ? `#pokemon/${state.selectedId ?? ''}` : `#${state.page}`;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

function focusKey(el) {
  if (!el?.dataset) return null;
  if (el.dataset.path) return `[data-path="${el.dataset.path}"]`;
  if (el.dataset.rootPath) return `[data-root-path="${el.dataset.rootPath}"]`;
  if (el.dataset.key) return `[data-key="${el.dataset.key}"]`;
  return null;
}

function render() {
  if (!state.data) return;
  const active = document.activeElement;
  const key = focusKey(active);
  const sel = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  const typed = active?.dataset?.type === 'number' ? active.value : null;
  const addValue = document.querySelector('[data-key="add-species"]')?.value ?? '';
  const addStatus = document.querySelector('[data-key="add-status"]')?.value ?? 'candidate';
  const prevMain = document.querySelector('main');
  const scrollMain = prevMain?.classList.contains(`page-${state.page}`) ? prevMain.scrollTop : 0;
  const prevSide = document.querySelector('.sidebar');
  const scrollSide = prevSide?.scrollTop ?? 0;
  const innerScroll = [...document.querySelectorAll('[data-scroll-key]')].map((el) => [el.dataset.scrollKey, el.scrollTop]);
  // Keep <details> open across poll/camera re-renders (Other matrix chips, matchup detail, …).
  for (const el of document.querySelectorAll('[data-details-key]')) {
    state.detailsOpen[el.dataset.detailsKey] = el.open;
  }

  syncHash();
  document.body.dataset.page = state.page;
  document.getElementById('app').innerHTML = `
    ${header()}
    <div class="layout ${state.page === 'battle' ? 'no-side' : ''}">
      ${state.page === 'battle' ? '' : `<aside class="sidebar" data-scroll-key="sidebar">${sidebar()}</aside>`}
      <main class="page-${state.page}">${state.page === 'team' ? teamPage() : state.page === 'battle' ? battlePage() : state.page === 'learn' ? learnPage() : detail()}</main>
    </div>
    ${movePopHtml()}
    ${typePopHtml()}
    ${pickPopHtml()}
    <datalist id="items">${[...new Set([...state.data.inventory.items, ...state.data.inventory.megaStones, ...ITEMS])].map((i) => `<option value="${esc(i)}">`).join('')}</datalist>`;

  const addInput = document.querySelector('[data-key="add-species"]');
  if (addInput) addInput.value = addValue;
  const addSelect = document.querySelector('[data-key="add-status"]');
  if (addSelect) addSelect.value = addStatus;
  // Restore scroll before refocusing — otherwise a focused Add form field jumps the sidebar to the top.
  const side = document.querySelector('.sidebar');
  if (side) side.scrollTop = scrollSide;
  document.querySelector('main').scrollTop = scrollMain;
  for (const [k, top] of innerScroll) {
    const el = document.querySelector(`[data-scroll-key="${k}"]`);
    if (el) el.scrollTop = top;
  }
  if (state.page === 'learn' && !key) document.querySelector('[data-key="quiz-input"]:not([disabled])')?.focus({ preventScroll: true });
  if (key) {
    const el = document.querySelector(key);
    if (el) {
      el.focus({ preventScroll: true });
      if (typed !== null) el.value = typed;
      if (sel && el.setSelectionRange) {
        try {
          el.setSelectionRange(sel[0], sel[1]);
        } catch {}
      }
    }
  }
}

let renderQueued = false;
function requestRender() {
  if (state.pointerDown) {
    state.pendingRender = true;
    return;
  }
  if (renderQueued) return;
  renderQueued = true;
  setTimeout(() => {
    renderQueued = false;
    render();
  }, 0);
}

// ---------- events ----------

const CONFIRM_KEY = (path) => path.match(/^current\.(ability|item|nature|statPoints|moves\.\d)/)?.[1] ?? null;

function applyField(el) {
  const p = selected();
  const rootPath = el.dataset.rootPath;
  const path = el.dataset.path;
  let value = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.type === 'number') {
    const digits = value.replace(/\D/g, '');
    if (digits !== value) el.value = digits;
    value = digits === '' ? 0 : Number(digits);
  }
  if (el.dataset.type === 'list') value = value.split(',').map((s) => s.trim()).filter(Boolean);

  if (rootPath) {
    setPath(state.data, rootPath, value);
  } else if (path && p) {
    if (path === 'types.1' && !value) p.types = [p.types[0]];
    else setPath(p, path, value);
    confirmPath(p, path);
  } else {
    return false;
  }
  markEdited();
  return true;
}

function confirmPath(p, path) {
  const ck = CONFIRM_KEY(path);
  if (!ck) return;
  if (ck.startsWith('moves.')) p.confirmed.moves[Number(ck.split('.')[1])] = true;
  else p.confirmed[ck] = true;
}

function closePicker() {
  state.picker = null;
  state.pickerFilter = '';
}

let justFocusedNum = null;
document.addEventListener('focusin', (e) => {
  if (!e.target.matches?.('input.num')) return;
  e.target.select();
  justFocusedNum = e.target;
});
document.addEventListener('mouseup', (e) => {
  if (e.target === justFocusedNum) e.preventDefault();
  justFocusedNum = null;
});

document.addEventListener('pointerdown', () => (state.pointerDown = true), true);
document.addEventListener('pointerup', () => {
  setTimeout(() => {
    state.pointerDown = false;
    if (state.pendingRender) {
      state.pendingRender = false;
      requestRender();
    }
  }, 0);
}, true);

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.key === 'picker-filter') {
    state.pickerFilter = el.value;
    return requestRender();
  }
  if (el.dataset.key === 'weather') {
    state.weather = el.value;
    return requestRender();
  }
  if (el.dataset.key === 'quiz-input') {
    state.quiz.typed = el.value;
    return;
  }
  if (el.dataset.key === 'opp-add') {
    state.oppQuery = el.value;
    state.oppIndex = 0;
    return requestRender();
  }
  if (el.dataset.mxField !== undefined) {
    const pace = el.dataset.mxPace;
    const vs = el.dataset.mxVs;
    const i = Number(el.dataset.mxI);
    const field = el.dataset.mxField;
    const cell = ensureMatrixCell(pace, vs);
    while (cell.picks.length <= i) cell.picks.push({ lineupId: '', stratId: '' });
    cell.picks[i] = { ...cell.picks[i], [field]: el.value };
    markEdited();
    return requestRender();
  }
  if (el.dataset.stratTag !== undefined) {
    const si = Number(el.dataset.stratI);
    const tag = el.dataset.stratTag;
    const st = state.data.team.strats[si];
    if (!st) return;
    const tags = new Set(st.tags || []);
    if (el.checked) tags.add(tag);
    else tags.delete(tag);
    st.tags = [...tags];
    markEdited();
    return requestRender();
  }
  if (!applyField(el)) return;
  if (el.dataset.type === 'number' || el.type === 'checkbox' || el.tagName === 'SELECT') requestRender();
  else renderSync();
});

document.addEventListener('change', (e) => {
  if (e.target.dataset.path || e.target.dataset.rootPath) requestRender();
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-add-form]');
  if (!form) return;
  e.preventDefault();
  const species = form.species.value.trim();
  const status = form.status.value;
  form.species.value = '';
  addPokemon(species, status);
});

function pruneMatrix() {
  for (const cell of state.data.team.matrix) {
    cell.picks = (cell.picks || []).filter((p) => p.lineupId && p.stratId).slice(0, MATRIX_MAX_PICKS);
  }
  state.data.team.matrix = state.data.team.matrix.filter((c) => c.picks.length);
  const ap = state.data.team.activePick;
  if (ap) {
    const c = matrixCell(ap.pace, ap.vs);
    if (!c || ap.i < 0 || ap.i >= c.picks.length) state.data.team.activePick = null;
  }
}

// ---- Speeds ladder: drag a Pokémon onto a slot (or back to the tray). A tap without moving falls through to click. ----
let sqDrag = null;
let sqJustDragged = false;
const sqTarget = (x, y) => document.elementFromPoint(x, y)?.closest('[data-sq-slot], [data-sq-tray]');
const sqClearOver = (keep) => document.querySelectorAll('.sq-over').forEach((el) => { if (el !== keep) el.classList.remove('sq-over'); });
document.addEventListener('pointerdown', (e) => {
  const card = e.target.closest?.('[data-sq-card]');
  if (!card || e.button > 0 || state.page !== 'learn' || state.learnTab !== 'speeds' || state.speedQuiz.answer) return;
  sqDrag = { name: card.dataset.sqCard, el: card, x: e.clientX, y: e.clientY, ghost: null, dx: 0, dy: 0 };
});
document.addEventListener('pointermove', (e) => {
  if (!sqDrag) return;
  if (!sqDrag.ghost) {
    if (Math.hypot(e.clientX - sqDrag.x, e.clientY - sqDrag.y) < 6) return;
    const r = sqDrag.el.getBoundingClientRect();
    const g = sqDrag.el.cloneNode(true);
    g.classList.add('sq-ghost');
    g.removeAttribute('data-sq-card');
    g.style.width = `${r.width}px`;
    document.body.appendChild(g);
    sqDrag.ghost = g;
    sqDrag.dx = sqDrag.x - r.left;
    sqDrag.dy = sqDrag.y - r.top;
    sqDrag.el.classList.add('dragging');
  }
  sqDrag.ghost.style.left = `${e.clientX - sqDrag.dx}px`;
  sqDrag.ghost.style.top = `${e.clientY - sqDrag.dy}px`;
  const over = sqTarget(e.clientX, e.clientY);
  sqClearOver(over);
  over?.classList.add('sq-over');
  e.preventDefault();
}, { passive: false });
const endSqDrag = (e, cancelled) => {
  const d = sqDrag;
  sqDrag = null;
  if (!d?.ghost) return;
  d.ghost.remove();
  sqClearOver(null);
  sqJustDragged = true;
  setTimeout(() => { sqJustDragged = false; }, 60);
  const target = cancelled ? null : sqTarget(e.clientX, e.clientY);
  if (target?.dataset.sqSlot !== undefined) placeSpeed(d.name, Number(target.dataset.sqSlot));
  else if (target?.dataset.sqTray !== undefined) unplaceSpeed(d.name);
  state.speedQuiz.sel = null;
  render();
};
document.addEventListener('pointerup', (e) => endSqDrag(e, false));
document.addEventListener('pointercancel', (e) => endSqDrag(e, true));
// The click that follows a drag must not also select/place.
document.addEventListener('click', (e) => { if (sqJustDragged) { e.stopPropagation(); e.preventDefault(); } }, true);

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-confirm], [data-team-toggle], [data-select], [data-page], [data-mode], [data-scope], [data-action], [data-pick-move], [data-choose-move], [data-picker-sort], [data-del-lineup], [data-del-strat], [data-opp-add], [data-opp-remove], [data-opp-replace], [data-opp-type], [data-quiz-pool], [data-quiz-mode], [data-quiz-answer], [data-quiz-next], [data-quiz-move], [data-quiz-moves-check], [data-quiz-ability], [data-quiz-mega-type], [data-quiz-mega-ab], [data-move-info], [data-ability-info], [data-move-pop-close], [data-pick-pop], [data-pick-pop-close], [data-pick-select], [data-pick-go], [data-mx-add-col], [data-mx-rm-col], [data-battle-step], [data-bt-info], [data-bt-ab], [data-bt-replay], [data-bt-view], [data-battle-result], [data-cam-nick], [data-nick-fix], [data-cam-doubt], [data-cam-other], [data-spe-fc], [data-learn-tab], [data-mq-guess], [data-mq-check], [data-mq-next], [data-mq-field], [data-tl-type], [data-tl-why], [data-type-pop-close], [data-sq-card], [data-sq-slot], [data-sq-tray], [data-sq-check], [data-sq-next], [data-sq-pool], [data-sq-mode]');
  if (!t) {
    let closed = false;
    if (state.movePop && !e.target.closest('.move-pop')) { state.movePop = null; closed = true; }
    if (state.typePop && !e.target.closest('.type-pop')) { state.typePop = null; closed = true; }
    if (state.pickPop && !e.target.closest('.pick-pop')) { state.pickPop = null; closed = true; }
    if (closed) requestRender();
    return;
  }
  if (!t.dataset.moveInfo && t.dataset.abilityInfo === undefined && !('movePopClose' in t.dataset) && state.movePop && !t.closest('.move-pop')) state.movePop = null;
  if (t.dataset.tlWhy === undefined && !('typePopClose' in t.dataset) && state.typePop && !t.closest('.type-pop')) state.typePop = null;
  if (!('pickPop' in t.dataset) && !('pickPopClose' in t.dataset) && state.pickPop && !t.closest('.pick-pop')) state.pickPop = null;
  // A replayed turn is read-only: only looking around and moving between turns.
  if (t.closest('.replay-view') && !['btInfo', 'btAb', 'btReplay', 'btView', 'battleStep', 'speFc'].some((k) => k in t.dataset)) return;
  const p = selected();
  if (t.dataset.select || t.dataset.page || t.dataset.mode || t.dataset.action === 'toggle-mode') closePicker();

  if (battleClick(t) !== false) {
    // handled by the battle page
  } else if (t.dataset.pickGo !== undefined) {
    setActivePick(t.dataset.pickPace, t.dataset.pickVs, t.dataset.pickI);
    state.scope = 'lineup';
    // Same as Start the battle: lock the four and open the field.
    battleClick({ dataset: { battleStep: 'play' } });
    markEdited();
  } else if (t.dataset.pickSelect !== undefined) {
    setActivePick(t.dataset.pickPace, t.dataset.pickVs, t.dataset.pickI);
    state.scope = 'lineup';
    markEdited();
  } else if (t.dataset.pickPop !== undefined) {
    const [pace, vs, i] = t.dataset.pickPop.split('|');
    openPickPop(pace, vs, Number(i), t);
  } else if ('pickPopClose' in t.dataset) {
    state.pickPop = null;
  } else if (t.dataset.mxAddCol) {
    const col = t.dataset.mxAddCol;
    if (!state.matrixExtraCols.includes(col)) state.matrixExtraCols.push(col);
  } else if (t.dataset.mxRmCol) {
    const col = t.dataset.mxRmCol;
    state.matrixExtraCols = state.matrixExtraCols.filter((x) => x !== col);
    state.data.team.matrix = state.data.team.matrix.filter((c) => c.vs !== col);
    if (state.data.team.activePick?.vs === col) state.data.team.activePick = null;
    markEdited();
  } else if (t.dataset.pickMove !== undefined) {
    const i = Number(t.dataset.pickMove);
    if (state.picker === i) closePicker();
    else {
      state.picker = i;
      state.pickerFilter = '';
    }
  } else if (t.dataset.chooseMove !== undefined) {
    const path = `${state.mode === 'target' ? 'target' : 'current'}.moves.${state.picker}`;
    setPath(p, path, t.dataset.chooseMove);
    confirmPath(p, path);
    closePicker();
    markEdited();
  } else if (t.dataset.pickerSort) {
    state.pickerSort = t.dataset.pickerSort;
  } else if (t.dataset.action === 'toggle-plan-edit') {
    if (state.editPlans) {
      pruneMatrix();
      // Leaving edit: re-score every cell from today’s lineups (best lineup+strat first).
      refreshMatrixBest();
    }
    state.editPlans = !state.editPlans;
    if (!state.editPlans) markEdited();
  } else if (t.dataset.action === 'refresh-matrix') {
    if (refreshMatrixBest()) markEdited();
  } else if (t.dataset.action === 'add-lineup') {
    state.data.team.lineups.push({
      id: `lineup-${Date.now().toString(36)}`,
      name: '', about: '',
      slots: teamIds().slice(0, 4).concat(['', '', '', '']).slice(0, 4),
    });
    markEdited();
  } else if (t.dataset.action === 'add-strat') {
    state.data.team.strats.push({
      id: `strat-${Date.now().toString(36)}`,
      name: '', about: '', pace: 'neutral', turn1: '',
    });
    markEdited();
  } else if (t.dataset.delLineup !== undefined) {
    const i = Number(t.dataset.delLineup);
    const lu = state.data.team.lineups[i];
    if (!confirm(`Delete lineup "${lu.name || lu.id}"? Matrix picks that used it are removed.`)) return;
    state.data.team.lineups.splice(i, 1);
    refreshMatrixBest() || pruneMatrix();
    markEdited();
  } else if (t.dataset.delStrat !== undefined) {
    const i = Number(t.dataset.delStrat);
    const st = state.data.team.strats[i];
    if (!confirm(`Delete strat "${st.name || st.id}"? Matrix picks that used it are removed.`)) return;
    const id = st.id;
    state.data.team.strats.splice(i, 1);
    for (const cell of state.data.team.matrix) {
      cell.picks = cell.picks.filter((p) => p.stratId !== id);
    }
    pruneMatrix();
    markEdited();
  } else if (t.dataset.action === 'clear-opponent') {
    state.oppReplace = null;
    state.data.opponent = [];
    markEdited();
  } else if (t.dataset.oppType !== undefined) {
    const type = t.dataset.oppType;
    const types = state.oppTypes;
    state.oppTypes = !type ? [] : types.includes(type) ? types.filter((x) => x !== type) : [...types, type].slice(-2);
  } else if (t.dataset.quizPool !== undefined) {
    Object.assign(state.quiz, { pool: Number(t.dataset.quizPool), current: null, recent: [] });
  } else if (t.dataset.quizMode) {
    state.quiz.mode = t.dataset.quizMode;
  } else if (t.dataset.quizAnswer !== undefined) {
    answerQuiz(t.dataset.quizAnswer);
  } else if (t.dataset.moveInfo !== undefined) {
    e.preventDefault();
    toggleMovePop(t.dataset.moveInfo, t);
  } else if (t.dataset.abilityInfo !== undefined) {
    e.preventDefault();
    toggleMovePop(t.dataset.abilityInfo, t, 'ability');
  } else if ('movePopClose' in t.dataset) {
    state.movePop = null;
  } else if (t.dataset.tlWhy !== undefined) {
    toggleTypePop(t.dataset.tlWhy, t);
  } else if ('typePopClose' in t.dataset) {
    state.typePop = null;
  } else if (t.dataset.quizMove !== undefined) {
    toggleQuizMove(t.dataset.quizMove);
  } else if (t.dataset.quizMovesCheck !== undefined) {
    answerMoves();
  } else if (t.dataset.quizAbility !== undefined) {
    answerAbility(t.dataset.quizAbility);
  } else if (t.dataset.quizMegaType !== undefined) {
    answerMegaTypes(t.dataset.quizMegaType);
  } else if (t.dataset.quizMegaAb !== undefined) {
    answerMegaAbility(t.dataset.quizMegaAb);
  } else if (t.dataset.quizNext !== undefined) {
    nextQuestion();
  } else if (t.dataset.action === 'reset-quiz') {
    if (!confirm('Reset your Learn meta progress?')) return;
    localStorage.removeItem(QUIZ_KEY);
  } else if (t.dataset.action === 'reset-move-quiz') {
    if (!confirm('Reset move-trivia progress?')) return;
    localStorage.removeItem(MOVE_QUIZ_KEY);
    Object.assign(state.moveQuiz, { current: null, guess: {}, answer: null, choices: null, recent: [], right: 0, total: 0, streak: 0 });
  } else if (t.dataset.action === 'reset-speed-quiz') {
    if (!confirm('Reset Speeds progress?')) return;
    localStorage.removeItem(SPEED_QUIZ_KEY);
    Object.assign(state.speedQuiz, {
      mons: null, speeds: [], guess: {}, sel: null, answer: null, recent: [], right: 0, total: 0, streak: 0, errSum: 0, best: null, orderRight: 0,
    });
  } else if (t.dataset.learnTab) {
    state.learnTab = t.dataset.learnTab;
  } else if (t.dataset.sqPool !== undefined) {
    state.speedQuiz.pool = Number(t.dataset.sqPool);
    state.speedQuiz.mons = null;
    state.speedQuiz.recent = [];
  } else if (t.dataset.sqMode) {
    state.speedQuiz.mode = t.dataset.sqMode;
    state.speedQuiz.mons = null;
  } else if (t.dataset.sqCard !== undefined) {
    tapSpeedCard(t.dataset.sqCard);
  } else if (t.dataset.sqSlot !== undefined) {
    tapSpeedSlot(Number(t.dataset.sqSlot));
  } else if (t.dataset.sqTray !== undefined) {
    tapSpeedTray();
  } else if (t.dataset.sqCheck !== undefined) {
    checkSpeedQuiz();
  } else if (t.dataset.sqNext !== undefined) {
    nextSpeedQuestion();
  } else if (t.dataset.tlType) {
    // Toggle: up to 3, at least 1; a fourth tap drops the oldest.
    const cur = state.typeLookup.filter((x) => x !== t.dataset.tlType);
    if (cur.length === state.typeLookup.length) state.typeLookup = [...state.typeLookup, t.dataset.tlType].slice(-3);
    else if (cur.length) state.typeLookup = cur;
  } else if (t.dataset.mqField) {
    const key = t.dataset.mqField;
    const box = t.matches('input[type="checkbox"]') ? t : t.querySelector('input[type="checkbox"]');
    // Label click toggles the box before this handler; sync from the box.
    const on = box ? box.checked : !state.moveQuiz.fields[key];
    state.moveQuiz.fields[key] = on;
    localStorage.setItem(MOVE_FIELDS_KEY, JSON.stringify(state.moveQuiz.fields));
    state.moveQuiz.guess = {};
    state.moveQuiz.answer = null;
  } else if (t.dataset.mqGuess) {
    const field = t.dataset.mqGuess;
    const isNull = t.dataset.mqNull === '1';
    let val = isNull ? null : t.dataset.mqVal;
    if (!isNull && (field === 'power' || field === 'accuracy' || field === 'priority')) val = Number(val);
    state.moveQuiz.guess[field] = val;
  } else if (t.dataset.mqCheck !== undefined) {
    checkMoveQuiz();
  } else if (t.dataset.mqNext !== undefined) {
    nextMoveQuestion();
  } else if (t.dataset.oppAdd) {
    addOpponent(t.dataset.oppAdd);
  } else if (t.dataset.oppReplace !== undefined) {
    const i = Number(t.dataset.oppReplace);
    state.oppReplace = state.oppReplace === i ? null : i;
    state.oppQuery = '';
    if (state.oppReplace != null) setTimeout(() => document.querySelector('[data-key="opp-add"]')?.focus(), 30);
  } else if (t.dataset.action === 'cancel-replace') {
    state.oppReplace = null;
  } else if (t.dataset.oppRemove !== undefined) {
    state.oppReplace = null;
    const list = state.data.opponent;
    const i = Number(t.dataset.oppRemove);
    const [name] = list.splice(i, 1);
    // Swapping out one the camera read: the one added next is what that slot really was. With more than six, the
    // one that came out without being on the list already is.
    const slot = cameraSlot(name);
    if (slot != null && list.length >= 6 && i < 6) {
      const extra = list.pop();
      list.splice(i, 0, extra);
      settleSlot(slot, extra);
    } else if (slot != null) {
      settleSlot(slot, null);
      state.data.battle.fixSlot = slot;
    }
    markEdited();
  } else if (t.dataset.confirm) {
    const k = t.dataset.confirm;
    if (k.startsWith('moves.')) {
      const i = Number(k.split('.')[1]);
      p.confirmed.moves[i] = !p.confirmed.moves[i];
    } else {
      p.confirmed[k] = !p.confirmed[k];
    }
    markEdited();
  } else if (t.dataset.teamToggle) {
    e.stopPropagation();
    const id = t.dataset.teamToggle;
    const members = state.data.team.members;
    if (members.includes(id)) members.splice(members.indexOf(id), 1);
    else if (teamIds().length >= 6) return toast('Team already has 6. Unstar someone first.');
    else members.push(id);
    markEdited();
  } else if (t.dataset.select) {
    state.selectedId = t.dataset.select;
    state.page = 'pokemon';
  } else if (t.dataset.page) {
    state.page = t.dataset.page;
    state.movePop = null;
    state.pickPop = null;
  } else if (t.dataset.action === 'toggle-mode') {
    state.mode = state.mode === 'target' ? 'current' : 'target';
  } else if (t.dataset.action === 'backtest-swaps') {
    runSwaps();
    return;
  } else if (t.dataset.mode) {
    state.mode = t.dataset.mode;
  } else if (t.dataset.scope) {
    state.scope = t.dataset.scope;
  } else if (t.dataset.action === 'toggle-mega') {
    state.showMega = !state.showMega;
  } else if (t.dataset.action === 'start-plan') {
    p.target = { ...structuredClone(p.current), buyMegaStone: false, useTrainingTicket: false };
    markEdited();
  } else if (t.dataset.action === 'discard-plan') {
    if (!confirm(`Discard the planned changes for ${p.species}?`)) return;
    p.target = null;
    markEdited();
  } else if (t.dataset.action === 'apply-plan') {
    const { total } = planCost(p);
    if (!confirm(`Mark ${displayName(p)}'s plan as done in-game?\n\nThis copies the plan into the in-game build, marks it confirmed, and deducts ${total.toLocaleString()} VP.`)) return;
    const { buyMegaStone, useTrainingTicket, ...build } = p.target;
    p.current = normalizeBuild(structuredClone(build));
    p.confirmed = { ability: true, item: true, nature: true, moves: [true, true, true, true], statPoints: true };
    if (p.status === 'candidate') p.status = 'owned';
    state.data.settings.vp = (Number(state.data.settings.vp) || 0) - total;
    p.target = null;
    state.mode = 'current';
    markEdited();
  } else if (t.dataset.action === 'remove') {
    if (!confirm(`Remove ${displayName(p)} from the roster?`)) return;
    state.data.pokemon = allPokemon().filter((x) => x.id !== p.id);
    state.data.team.members = state.data.team.members.filter((id) => id !== p.id);
    state.selectedId = null;
    normalize();
    markEdited();
  }
  requestRender();
});

window.addEventListener('focusout', () => setTimeout(() => {
  if (!document.activeElement?.matches?.('input, textarea, select')) poll();
}, 50));

document.addEventListener('mousedown', (e) => {
  if (e.target.closest('[data-opp-add]')) e.preventDefault();
});

function oppKey(e) {
  const query = e.target.value.trim();
  const matches = speciesMatches(query);
  if (e.key === 'Enter') {
    e.preventDefault();
    const name = matches[Math.min(state.oppIndex, matches.length - 1)]?.name ?? query;
    if (name) addOpponent(name);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!matches.length) return;
    e.preventDefault();
    const n = matches.length;
    state.oppIndex = (Math.min(state.oppIndex, n - 1) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
  } else if (e.key === 'Escape') {
    if (!state.oppQuery) state.oppReplace = null;
    state.oppQuery = '';
  } else if (e.key === 'Backspace' && !e.target.value && state.data.opponent.length && state.oppReplace == null) {
    state.data.opponent.pop();
    markEdited();
  } else {
    return;
  }
  requestRender();
}

function quizKey(e) {
  const typing = e.target.matches?.('input, textarea, select');
  if (state.learnTab === 'moves') {
    if (typing) return;
    const mq = state.moveQuiz;
    if (e.key === 'Enter' && mq.answer) { e.preventDefault(); nextMoveQuestion(); }
    else if (e.key === 'Enter' && mq.current?.info && !mq.answer) { e.preventDefault(); checkMoveQuiz(); }
    else return;
    requestRender();
    return;
  }
  if (state.learnTab === 'speeds') {
    if (typing) return;
    const sq = state.speedQuiz;
    if (e.key === 'Enter' && sq.answer) { e.preventDefault(); nextSpeedQuestion(); }
    else if (e.key === 'Enter' && sq.mons && !sq.answer) { e.preventDefault(); checkSpeedQuiz(); }
    else return;
    requestRender();
    return;
  }
  const q = state.quiz;
  if (e.target.dataset?.key === 'quiz-input' && e.key === 'Enter' && !q.answer) {
    e.preventDefault();
    answerQuiz(e.target.value.trim());
  } else if (typing) {
    return;
  } else if (e.key === 'Enter' && q.answer && q.moveChoices && !q.moveAnswer) {
    e.preventDefault();
    answerMoves();
  } else if (e.key === 'Enter' && q.finished) {
    e.preventDefault();
    nextQuestion();
  } else if (q.mode === 'choice' && !q.answer && /^[1-4]$/.test(e.key) && q.options[Number(e.key) - 1]) {
    answerQuiz(q.options[Number(e.key) - 1].name);
  } else if (q.answer && q.moveChoices && !q.moveAnswer && /^[0-9]$/.test(e.key)) {
    const i = e.key === '0' ? 9 : Number(e.key) - 1;
    if (q.moveChoices[i]) toggleQuizMove(q.moveChoices[i]);
  } else if (q.abilityChoices && !q.abilityAnswer && /^[1-4]$/.test(e.key) && q.abilityChoices[Number(e.key) - 1]) {
    answerAbility(q.abilityChoices[Number(e.key) - 1]);
  } else if (q.megaTypeChoices && !q.megaTypeAnswer && /^[1-4]$/.test(e.key) && q.megaTypeChoices[Number(e.key) - 1]) {
    answerMegaTypes(q.megaTypeChoices[Number(e.key) - 1]);
  } else if (q.megaAbChoices && !q.megaAbAnswer && /^[1-4]$/.test(e.key) && q.megaAbChoices[Number(e.key) - 1]) {
    answerMegaAbility(q.megaAbChoices[Number(e.key) - 1]);
  } else {
    return;
  }
  requestRender();
}

document.addEventListener('keydown', (e) => {
  if (e.target.dataset?.key === 'opp-add') return oppKey(e);
  const bd = e.target.dataset ?? {};
  if (bd.key === 'cam-nick' && e.key === 'Enter') {
    e.preventDefault();
    return nameNick(e.target.value.trim());
  }
  if (state.page === 'battle' && e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.target.matches?.('input, textarea, select')) {
    e.preventDefault();
    return undoBattle();
  }
  if (e.key === 'Escape' && (state.movePop || state.typePop)) {
    e.preventDefault();
    state.movePop = null;
    state.typePop = null;
    requestRender();
    return;
  }
  if (state.page === 'learn') return quizKey(e);
  if (e.key === 'Escape' && state.picker !== null) {
    closePicker();
    requestRender();
  } else if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.pickMove !== undefined) {
    e.preventDefault();
    e.target.click();
  }
});

window.addEventListener('hashchange', () => {
  readHash();
  closePicker();
  render();
});

await load();
readHash();
render();
loadMeta();
setInterval(poll, 1500);
setInterval(pollCamera, 1500);
setInterval(renderSync, 15000);
