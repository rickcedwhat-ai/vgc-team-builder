import {
  STATS, NATURES, TYPES, ATE_ABILITIES, WEATHER_ABILITIES, WEATHER, WEATHER_MOVES, TERRAIN, TERRAIN_ABILITIES, TERRAIN_MOVES,
  effectiveness, calcStats, hitMult, evaluatePlan, rankPlans, bestMove, damage, duel, duelWeather, speedOf,
  priorityOf, orderClue, damageClue, withStatus, typeHoles, grounded, endeavor, endOfTurnLoss, heroForm, hurtsUser, canAffect,
} from './battle.js';
import { matchScore, norm as normQuery, parseClause, splitClauses } from './quicklog.js';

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
  pickerSort: 'name',
  meta: null,
  oppQuery: '',
  oppIndex: 0,
  oppReplace: null, // index in opponent being swapped for the next one picked
  oppTypes: [],
  btQuick: '',
  // unsaved: camera notes logged here since the last save (re-applied if the save is refused, since they're claimed).
  camera: { live: false, notes: [], auto: localStorage.getItem('camera-auto') !== 'off', ask: null, failed: [], busy: false, unsaved: [] },
  btHistory: [],
  btBase: null,
  weather: 'auto',
  quiz: { pool: 60, mode: 'choice', current: null, options: [], answer: null, recent: [], right: 0, total: 0, streak: 0 },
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
  d.team.plans ??= [];
  for (const plan of d.team.plans) {
    plan.title ??= '';
    plan.when ??= '';
    plan.turn1 ??= '';
    plan.slots = [0, 1, 2, 3].map((i) => plan.slots?.[i] ?? '');
  }
  if (!(d.team.activePlan in d.team.plans)) d.team.activePlan = null;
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

function formFor(p) {
  if (state.showMega && p.mega) {
    return { types: p.mega.types, baseStats: p.mega.baseStats, abilityOverride: p.mega.ability, spriteId: p.mega.spriteId ?? p.dexId };
  }
  return { types: p.types, baseStats: p.baseStats, abilityOverride: null, spriteId: p.dexId };
}


function statsFor(p, mode = state.mode) {
  const b = buildFor(p, mode);
  return calcStats(formFor(p).baseStats, b.statPoints, b.nature);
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

function loadMeta() {
  fetch('/meta.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => {
      if (!m) return;
      state.meta = m;
      metaById = new Map(m.species.map((s) => [toId(s.name), s]));
      requestRender();
    })
    .catch(() => {});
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
    const ate = ATE_ABILITIES[mega?.ability ?? ability];
    const stab = new Set([...m.types, ...(mega?.types ?? [])]);
    const attacks = m.moves
      .filter((mv, i) => mv.cat !== 'Status' && (i < 4 || mv.pct >= (stab.has(mv.type) ? 10 : 20)))
      .map((mv) => ({ name: mv.name, pct: mv.pct, cls: mv.cat.toLowerCase(), type: ate && mv.type === 'Normal' ? ate : mv.type }))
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
      const i = name ? ready(lookup('move', name)) : null;
      return i && i.cls !== 'status' ? { name, cls: i.cls, type: effectiveMoveType(p, i) } : null;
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
  if (!p.mega || form === 'base') return null;
  return form === 'mega' || isMegaStone(buildFor(p).item) ? p.mega : null;
}

function ourFighter(p, form = null) {
  const b = buildFor(p);
  const mega = ourMega(p, form);
  const ability = mega?.ability ?? activeAbility(p);
  const moves = b.moves.map((name) => {
    const i = name ? ready(lookup('move', name)) : null;
    return i && { name, type: i.type, cls: i.cls, power: i.power, priority: i.priority ?? 0, spread: SPREAD_TARGETS.includes(i.target), ally: i.target === 'all-other-pokemon' };
  }).filter(Boolean);
  return {
    id: p.id, name: p.nickname || p.species, types: mega ? mega.types.filter(Boolean) : defTypesOf(p), ability, item: b.item,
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

function planFit(plan, opps) {
  const lineup = plan.slots.map(byId).filter(Boolean);
  const theirs = opps.map(theirFighter).filter(Boolean);
  if (lineup.length < 2 || !theirs.length) return null;
  const fixed = state.weather !== 'auto';
  return evaluatePlan(lineup.map(ourFighter), theirs, { fixed, weather: fixed ? weatherFor(lineup, opps) : autoWeather(lineup, opps).theirs ?? null });
}

// A lineup's holes without knowing the opponent: type weaknesses, and top-usage Pokémon nothing in it beats one-on-one.
const META_THREATS = 30;
let holesCache = { key: null, plans: new Map() };
function planHoles(plan) {
  const lineup = plan.slots.map(byId).filter(Boolean);
  if (!state.meta || lineup.length < 2) return null;
  const fighters = lineup.map(ourFighter);
  if (fighters.some((f, i) => f.moves.length < buildFor(lineup[i]).moves.filter(Boolean).length)) return null;
  const key = `${state.data.updatedAt}|${state.meta.month}`;
  if (holesCache.key !== key) holesCache = { key, plans: new Map() };
  const k = plan.slots.join();
  if (!holesCache.plans.has(k)) {
    const top = state.meta.species.slice(0, META_THREATS).map((s) => theirFighter(oppInfo(s.name))).filter(Boolean);
    const rows = evaluatePlan(fighters, top).rows;
    holesCache.plans.set(k, {
      types: typeHoles(fighters),
      open: rows.filter((r) => r.status === 'open'),
      tailwind: rows.filter((r) => r.status === 'tailwind'),
    });
  }
  return holesCache.plans.get(k);
}

function holesBlock(plan) {
  const h = planHoles(plan);
  if (!h) return '';
  const names = (xs) => xs.map((f) => esc(f.name)).join(', ');
  const types = h.types.slice(0, 4).map((t) => `<span class="hole" title="${t.type}: ${names(t.weak)} ${t.weak.length === 1 ? 'is' : 'are'} weak${t.x4.length ? ` (${names(t.x4)} 4×)` : ''}; ${t.resist.length ? `${names(t.resist)} resist${t.resist.length === 1 ? 's' : ''}` : 'nothing resists'}">${typeIcon(t.type)}${t.type} <span class="muted">${t.weak.length}/${plan.slots.filter(Boolean).length}</span>${t.x4.length ? ' <b>4×</b>' : ''}</span>`).join('');
  const threat = (r) => `<span class="threat" title="${esc(r.o.name)} beats ${r.beats.length ? names(r.beats) : 'none of them'} one-on-one, and nothing in this four beats it${r.status === 'tailwind' ? ' without Tailwind' : ''}">${esc(r.o.name)}</span>`;
  const more = (xs, n) => (xs.length > n ? ` <span class="muted">+${xs.length - n}</span>` : '');
  const lines = [
    types && `<p><b>Weak to</b>${types}</p>`,
    h.open.length && `<p><b>No answer to</b>${h.open.slice(0, 5).map(threat).join('')}${more(h.open, 5)}</p>`,
    h.tailwind.length && `<p><b>Only with Tailwind</b>${h.tailwind.slice(0, 4).map(threat).join('')}${more(h.tailwind, 4)}</p>`,
  ].filter(Boolean);
  return `<div class="plan-holes">${lines.join('') || '<p class="muted">No big type holes, and it has an answer to every top-30 Pokémon.</p>'}</div>`;
}

const activePlan = () => state.data.team.plans[state.data.team.activePlan] ?? null;

function effectiveMoveType(p, info) {
  const ate = ATE_ABILITIES[activeAbility(p)];
  return ate && info.type === 'Normal' && info.cls !== 'status' ? ate : info.type;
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
      if (state.selectedId === p.id || state.btAdding) requestRender();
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

// Undo for the Battle page (this tab only, last 50): the battle, their team and the picked plan before each edit.
// The note is left out of the comparison so typing it doesn't fill the history.
function battleState() {
  const { battle, opponent, team } = state.data;
  const full = JSON.stringify({ battle, opponent, activePlan: team.activePlan });
  return { full, key: JSON.stringify({ battle: { ...battle, note: '' }, opponent, activePlan: team.activePlan }), saved: state.data.battles.length };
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
    <div class="side-section">
      <h3>Team <span class="muted">${team.length}/6</span></h3>
      <ul class="mon-list">${team.map(row).join('') || '<li class="muted empty">Star Pokémon to add them</li>'}</ul>
    </div>
    <div class="side-section">
      <h3>Bench / candidates</h3>
      <ul class="mon-list">${rest.map(row).join('') || '<li class="muted empty">Nothing else yet</li>'}</ul>
    </div>
    <form class="add-form" data-add-form>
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
      <div class="detail-grid">
        <section class="card">
          <h3>Build ${planMode ? '<span class="muted">(fields that differ from in-game are highlighted)</span>' : ''}</h3>
          ${buildFields(p, b, prefix, planMode, form)}
        </section>
        <section class="card">
          <h3>Stats <span class="muted">Lv. 50${form.abilityOverride ? ' · Mega form' : ''}</span></h3>
          ${statTable(p, b, prefix, planMode, form)}
        </section>
      </div>
      <section class="card">
        <h3>Moves <span class="muted">click a move to see what else ${esc(p.species)} can learn</span></h3>
        <div class="moves">${b.moves.map((m, i) => moveField(p, m, i, prefix, planMode)).join('')}</div>
      </section>
      ${planMode ? planCard(p) : ''}`;
  }

  return `
    <div class="detail-head" style="--c1:${TYPE_COLORS[form.types[0]]};--c2:${TYPE_COLORS[form.types[1] ?? form.types[0]]}">
      ${form.spriteId ? `<img class="hero" src="${sprite(form.spriteId)}" alt="">` : '<div class="hero noimg">?</div>'}
      <div class="detail-title">
        <div class="title-line">
          <h2>${esc(state.showMega && p.mega ? p.mega.name : p.species)}</h2>
          ${form.types.map((t) => typeChip(t)).join('')}
        </div>
        <div class="title-controls">
          <input placeholder="Nickname" data-path="nickname" value="${esc(p.nickname)}">
          <select data-path="status">
            ${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button data-team-toggle="${p.id}">${inTeam(p) ? '★ On team' : '☆ Add to team'}</button>
          ${p.mega ? `<button class="${state.showMega ? 'on' : ''}" data-action="toggle-mega">${state.showMega ? 'Showing Mega' : 'Show Mega'}</button>` : ''}
          <button class="danger" data-action="remove">Remove</button>
        </div>
      </div>
    </div>
    ${tabs}
    ${body}
    <section class="card">
      <h3>Notes</h3>
      <textarea rows="3" data-path="notes" placeholder="Role, matchups, things to remember…">${esc(p.notes)}</textarea>
    </section>
    ${baseDataCard(p)}`;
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
  const type = info ? effectiveMoveType(p, info) : null;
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
    return { name, info, type: info ? effectiveMoveType(p, info) : null };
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
      <button class="lm ${isCurrent ? 'cur' : ''}" ${isCurrent || elsewhere ? 'disabled' : ''} data-choose-move="${esc(name)}" title="${esc(info?.effect ?? '')}" style="--c:${type ? TYPE_COLORS[type] : '#4a5263'}">
        <span class="lm-icon">${type ? typeIcon(type) : '<span class="q">…</span>'}</span>
        <span class="lm-name">${esc(name)}</span>
        <span class="lm-tags">${tags.join('')}</span>
        <span class="lm-cat">${info ? categoryIcon(info.cls) : ''}</span>
        <span class="lm-num">${info?.power ?? '—'}</span>
        <span class="lm-num">${info?.accuracy ?? '—'}</span>
      </button>`;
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

const metaMoveRow = (mv) => `<li style="--c:${TYPE_COLORS[mv.type]}" title="${esc(mv.type)} · ${esc(mv.cat)}${mv.power ? ` · ${mv.power} BP` : ''}">
    ${typeIcon(mv.type)}<span>${esc(mv.name)}</span><b>${Math.round(mv.pct)}%</b></li>`;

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
      ${megaLine}
      ${o.speed || o.lead != null ? `<div class="opp-pace">${o.lead != null ? `<span title="How often it's one of the two leads when on a team (average is about 33%)">Leads ${o.lead}%</span>` : ''}${o.speed ? `<span title="Speed at level 50: half of players are at or above ${o.speed.typical}; range ${o.speed.slow}–${o.speed.fast}${o.mega ? ' (as Mega)' : ''}">Spe ~${o.speed.typical}</span>` : ''}</div>` : ''}
      ${m ? `
        <ul class="opp-moves">${top4.map(metaMoveRow).join('')}</ul>
        ${extra.length ? `<div class="opp-also">Also: ${extra.map((a) => `${typeIcon(a.type)} ${esc(a.name)} ${Math.round(a.pct)}%`).join(', ')}</div>` : ''}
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

  const ladder = [
    ...opps.filter((o) => spe(o)).map((o) => ({ spe: spe(o), name: o.name, img: o.sprite, theirs: true, lead: leads.includes(o), tip: speedTip(o) })),
    ...mine.map((m) => ({ spe: m.spe, name: m.name, img: sprite(formFor(m.p).spriteId), lead: ourLeads.includes(m), tip: 'Your current build' })),
  ].sort((a, b) => b.spe - a.spe);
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
        <ol class="sp-ladder">
          ${ladder.map((r) => `<li class="${r.theirs ? 'them' : 'you'} ${r.lead ? 'lead' : ''}" title="${esc(r.tip)}"><b>${r.spe}</b><img src="${r.img}" alt="">${esc(r.name)}${r.lead ? `<small>${r.theirs ? 'likely lead' : 'your lead'}</small>` : ''}</li>`).join('')}
        </ol>
      </div>
      <p class="hint">Leads: how often each one starts when it's on a team (Smogon ${metaMonth()}, about 33% is average), so it's a guess, not a read. Their Speed is the middle value players run at level 50 (hover for the range; a Mega counts if most players use it). Yours comes from your current builds${plan ? `, with ${esc(plan.title || 'the picked lineup')}'s first two as your leads` : '; pick a lineup to compare leads'}.</p>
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
    lineup: [], picks: [], nicknames: {},
  };
}

const PROTECTS = new Set(['Protect', 'Detect', 'Spiky Shield', "King's Shield", 'Baneful Bunker', 'Silk Trap', 'Burning Bulwark']);
const FIRST_TURN = new Set(['Fake Out', 'First Impression']);
const PIVOTS = new Set(['U-turn', 'Flip Turn', 'Volt Switch', 'Parting Shot', 'Teleport', 'Baton Pass', 'Shed Tail', 'Chilly Reception']);
// Moves that drag their target out and a random teammate in.
const PHAZES = new Set(['Dragon Tail', 'Circle Throw', 'Roar', 'Whirlwind']);
const BATTLE_STEPS = [['preview', 'Team preview'], ['pick', 'Pick your four'], ['leads', 'Their leads'], ['play', 'Battle'], ['done', 'Result']];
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
    const f = info.meta ? theirFighter(info) : null;
    const revealed = [...new Set(b.log.filter((e) => e.by === tag).map((e) => e.move))];
    if (f) {
      const known = revealed.map((n) => {
        const mv = info.meta.moves.find((x) => x.name === n);
        return mv ? metaMove(mv) : apiMove(n);
      }).filter(Boolean);
      f.moves = known.length >= 4 ? known : [...known, ...f.moves.filter((mv) => !revealed.includes(mv.name))];
    }
    return { key, tag, info, f: withStatus(f, b.status[tag]), revealed };
  });
  const infos = opps.map((o) => o.info).filter((o) => o.attacks);
  const fixed = state.weather !== 'auto';
  const weather = fixed ? weatherFor(lineup, infos) : autoWeather(lineup, infos).theirs ?? null;
  return {
    b, plan, lineup, opps, wctx: live ? { fixed: true, weather: b.weather?.kind ?? null } : { fixed, weather }, terrain: live ? b.terrain?.kind ?? null : null,
    mine: lineup.map((p) => {
      const tag = `you:${p.id}`;
      const form = live ? megaForm(b, tag) : null;
      return { p, tag, mega: ourMega(p, form), f: withStatus(ourFighter(p, form), b.status[tag], b.maxHp[tag]) };
    }),
    tw: b.tailwind > 0, ttw: b.theirTailwind > 0, tr: b.trickRoom > 0,
  };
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
  return !NO_TARGET.has(e.move) && !mv?.spread && !UNTARGETED.has(mv?.target);
};

function battlePage() {
  const b = state.data.battle;
  const ctx = battleCtx();
  const step = BATTLE_STEPS.some(([k]) => k === b.step) ? b.step : 'preview';
  const idx = BATTLE_STEPS.findIndex(([k]) => k === step);
  const body = { preview: stepPreview, pick: stepPick, leads: stepLeads, play: stepPlay, done: stepDone }[step];
  return `
    <div class="page-head">
      <div><h2>Battle</h2><p class="muted">Their team, your four, their leads, then the battle turn by turn.</p></div>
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

const stepNav = (back, next, label, disabled = false) => `
  <div class="step-nav">
    ${back ? `<button data-battle-step="${back}">← Back</button>` : '<span></span>'}
    ${next ? `<button class="primary" data-battle-step="${next}" ${disabled ? 'disabled' : ''}>${label} →</button>` : ''}
  </div>`;

function stepPreview(ctx) {
  return `${opponentCard()}${speedCard()}${stepNav(null, 'pick', 'Pick your four', !ctx.opps.length)}${battleHistory()}`;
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

function pickCard(plan, i, fit, best, active) {
  const vs = fit ? fitSummary(fit) : '';
  return `
    <article class="plan-card selectable ${active ? 'active' : ''}" data-battle-plan="${i}">
      <header>
        <div class="plan-title-row">
          <h4 title="${esc(plan.when)}">${esc(plan.title || 'Untitled')}</h4>
          ${active ? '<span class="plan-badge on">Picked</span>' : '<span class="plan-badge">Pick</span>'}
        </div>
        ${vs ? `<p class="plan-vs">${esc(vs)}</p>` : plan.when ? `<p class="muted">${esc(plan.when)}</p>` : ''}
        ${fit ? fitBlock(fit, best) : ''}
      </header>
      <div class="plan-lineup">
        <div class="plan-group"><small>Lead</small><div class="plan-pair">${planMon(plan.slots[0], 1, false)}${planMon(plan.slots[1], 2, false)}</div></div>
        <div class="plan-group"><small>Back</small><div class="plan-pair">${planMon(plan.slots[2], 3, false)}${planMon(plan.slots[3], 4, false)}</div></div>
      </div>
    </article>`;
}

function stepPick(ctx) {
  const plans = state.data.team.plans;
  const infos = ctx.opps.map((o) => o.info).filter((o) => o.attacks);
  const fits = plans.map((p) => (infos.length ? planFit(p, infos) : null));
  const ranked = rankPlans(fits);
  const order = [...ranked, ...plans.map((_, i) => i).filter((i) => !ranked.includes(i))];
  const sel = state.data.team.activePlan;
  const fit = ctx.plan ? fits[sel] : null;
  return `
    <div class="page-head sub">
      <h3>Pick your four <span class="muted">best fit first · the first two lead</span></h3>
      <a data-page="team">Edit plans on Team overview</a>
    </div>
    ${ctx.b.picks?.length ? `<p class="hint">The camera saw you bring ${nameList(ctx.b.picks.map((id) => esc(byId(id)?.species ?? id)))}.</p>` : ''}
    <div class="plan-grid">${order.map((i) => pickCard(plans[i], i, fits[i], i === ranked[0], i === sel)).join('') || '<div class="card muted">No game plans yet: add some on Team overview.</div>'}</div>
    ${infos.length ? fitLegend() : '<p class="hint">Add their team in step 1 to rank these.</p>'}
    ${fit ? `<details class="card four-why"><summary>Why ${esc(ctx.plan.title || 'this lineup')} fits</summary>${fitWhy(fit)}</details>` : ''}
    ${matchupCard()}
    ${stepNav('preview', 'leads', 'Their leads', !ctx.plan)}`;
}

function stepLeads(ctx) {
  const leads = ctx.b.leads.filter((k) => state.data.opponent.includes(k));
  const picks = ctx.opps.map((o) => `
    <button class="lead-pick ${leads.includes(o.key) ? 'on' : ''}" data-battle-lead="${esc(o.key)}">
      <img src="${o.info.sprite ?? ''}" alt=""><span>${esc(o.info.name)}</span>
      <small>${o.info.lead != null ? `leads ${o.info.lead}% of games` : ''}</small>
    </button>`).join('');
  return `
    <section class="card">
      <h3>Who did they lead with? <span class="muted">pick two</span></h3>
      <div class="lead-picks">${picks}</div>
    </section>
    ${leads.length === 2 && ctx.plan ? turnOne(ctx, leads) : ''}
    ${stepNav('pick', 'play', 'Start the battle', leads.length !== 2)}`;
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
  const setsTailwind = (m) => m !== encorer && m.f.moves.some((mv) => mv.name === 'Tailwind') && fastOnes.length;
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
  // A hit's worth: the share of its remaining HP it takes, plus 1 for a likely KO (not through a Focus Sash or Sturdy).
  const hitScore = (pct, left, o) => Math.min(1, pct / Math.max(left, 1)) + (pct >= left && !(left >= 100 && o.f.endure) ? 1 : 0);
  // The best move that hits both of theirs, scored on both targets together.
  const spreadPick = (m) => {
    const foes = theirs.filter((o) => hpOf(o.tag) > 0);
    if (foes.length < 2) return null;
    let best = null;
    for (const mv of safeMoves(m).moves.filter((x) => x.spread && x.cls !== 'status')) {
      const hits = foes.map((o) => {
        const pct = damage(m.f, o.f, mv, duelCtx(ctx, m, o));
        const left = hpOf(o.tag);
        return { o, pct, ko: pct >= left && !(left >= 100 && o.f.endure) };
      });
      const score = hits.reduce((s, x) => s + hitScore(x.pct, hpOf(x.o.tag), x.o), 0);
      if (!best || score > best.score) best = { mv, hits, score };
    }
    return best;
  };
  const targets = (m) => {
    const f = safeMoves(m);
    const priority = priorityMoves({ f });
    return theirs.map((o) => {
      const left = hpOf(o.tag);
      const c = duelCtx(ctx, m, o);
      const sash = left >= 100 && o.f.endure;
      // A priority move that finishes it beats a stronger move that might come too late.
      const fin = sash ? null : priority.find((mv) => damage(f, o.f, mv, c) >= left);
      const h = fin ? { move: fin.name, pct: damage(f, o.f, fin, c) } : bestMove(f, o.f, c);
      return { o, h, left, fin, ko: !!h && h.pct >= left && !sash };
    }).filter((x) => x.h).sort((a, c) => c.ko - a.ko || !!c.fin - !!a.fin || c.h.pct / c.left - a.h.pct / a.left);
  };
  const acting = ours.filter((m) => m !== encorer && !moved.has(m.tag) && !newIn.has(m.tag) && !setsTailwind(m) && !waitOut.has(m.tag)).map((m) => {
    const options = targets(m);
    const w = spreadPick(m);
    return { m, options, wide: w && (!options[0] || w.score > hitScore(options[0].h.pct, options[0].left, options[0].o) + 0.1) ? w : null };
  });
  // One KO per target: priority finishers first, then the faster attacker; the other one aims elsewhere.
  const claims = new Map();
  const gone = new Set(); // knocked out by priority before they move
  const margin = new Map(); // how sure each claimed KO is: damage over HP left
  for (const a of acting) {
    for (const x of a.wide?.hits ?? []) {
      if (!x.ko || claims.has(x.o.tag)) continue;
      claims.set(x.o.tag, a.m);
      margin.set(x.o.tag, x.pct / Math.max(hpOf(x.o.tag), 1));
    }
  }
  for (const a of [...acting].filter((x) => !x.wide).sort((x, y) => !!y.options[0]?.fin - !!x.options[0]?.fin || ourSpe(ctx, y.m) - ourSpe(ctx, x.m))) {
    const k = a.options.find((x) => x.ko && !claims.has(x.o.tag));
    if (k) claims.set(k.o.tag, a.m);
    if (k?.fin) gone.add(k.o.tag);
  }
  for (const m of ours) {
    const hp = hpOf(m.tag);
    if (moved.has(m.tag)) {
      out.push(`<span class="muted">${esc(m.f.name)} already moved this turn.</span>`);
      continue;
    }
    if (newIn.has(m.tag)) {
      out.push(`<span class="muted">${esc(m.f.name)} came in this turn; it moves next turn.</span>`);
      continue;
    }
    if (waitOut.has(m.tag)) {
      const x = waitOut.get(m.tag);
      picks.push({ by: m.tag, move: 'Protect' });
      out.push(`<b>${esc(m.f.name)}: Protect.</b> ${esc(x.o.f.name)} (~${Math.round(x.left)}% left) faints at the end of the turn anyway; its Endeavor would drop ${esc(m.f.name)} to ~${x.to} HP.`);
      continue;
    }
    if (m === encorer) {
      picks.push({ by: m.tag, move: 'Encore', target: trSetter.tag });
      out.push(`<b>${esc(m.f.name)}: Encore on ${esc(trSetter.f.name)}.</b> Its last move was Trick Room, so Encore (Prankster goes first) makes it use Trick Room again, which ends it this turn. Only fails if it switches out or Protects.`);
      continue;
    }
    if (setsTailwind(m)) {
      const guard = guards(m);
      picks.push({ by: m.tag, move: guard ? 'Protect' : 'Tailwind' });
      out.push(guard
        ? `<b>${esc(m.f.name)}: Protect.</b> ${nameList(fakeOut.map((o) => esc(o.f.name)))} can Fake Out it. Set Tailwind next turn, once Fake Out stops working.`
        : `<b>${esc(m.f.name)}: Tailwind.</b> ${nameList(fastOnes.map((o) => esc(o.f.name)))} outspeed${fastOnes.length === 1 ? 's' : ''} most of your lineup.`);
      continue;
    }
    const { options, wide } = acting.find((a) => a.m === m);
    // Everything already claimed: back up the shakiest KO.
    const top = options.find((x) => !(claims.has(x.o.tag) && claims.get(x.o.tag) !== m))
      ?? [...options].sort((x, y) => y.ko - x.ko || (margin.get(x.o.tag) ?? 9) - (margin.get(y.o.tag) ?? 9))[0];
    const backup = top && claims.has(top.o.tag) && claims.get(top.o.tag) !== m ? claims.get(top.o.tag) : null;
    if (wide) {
      picks.push({ by: m.tag, move: wide.mv.name });
      const ally = allyHit(m, wide.mv);
      out.push(`<b>${esc(m.f.name)}: ${esc(wide.mv.name)}</b>, hitting both (${wide.hits.map((x) => `${esc(x.o.f.name)} ${roughPct(x.pct)}${x.ko ? ': likely KO' : ''}`).join(', ')}${ally?.pct > 0 ? `; also your ${esc(ally.p.f.name)} ${roughPct(ally.pct)}` : ''}).`);
      spread.push(wide.mv.name);
    } else if (top) {
      picks.push({ by: m.tag, move: top.h.move, target: top.o.tag });
      const mv = m.f.moves.find((x) => x.name === top.h.move);
      const ally = mv && allyHit(m, mv);
      out.push(`<b>${esc(m.f.name)}: ${esc(top.h.move)} on ${esc(top.o.f.name)}</b> (${roughPct(top.h.pct)}${top.left < 100 ? ` of its HP, ~${Math.round(top.left)}% left` : ''}${top.ko ? `: likely KO${top.fin ? ', and priority goes first' : ''}` : ''}${ally?.pct > 0 ? `; also hits your ${esc(ally.p.f.name)} for ${roughPct(ally.pct)}` : ''})${backup ? `, as backup in case ${esc(backup.f.name)}'s hit falls short` : ''}.`);
      if (mv?.spread) spread.push(top.h.move);
    }
    const skipped = m.f.moves.filter((x) => x.ally && allyHit(m, x)?.pct > 0 && !safeMoves(m).moves.includes(x));
    if (skipped.length) out.push(`<span class="muted">${esc(m.f.name)}: not ${nameList(skipped.map((x) => esc(x.name)))}, it would hit your ${esc(partnerOf(m).f.name)} too hard.</span>`);
    for (const o of theirs) {
      const left = hpOf(o.tag);
      if (left >= 100 || (top?.ko && top.o === o)) continue;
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
    const kos = theirs.filter((o) => !moved.has(o.tag) && !gone.has(o.tag) && !newIn.has(o.tag) && !firstKos.some((x) => x.o === o)).map((o) => ({ o, h: bestMove(o.f, m.f, duelCtx(ctx, m, o)) })).filter(kills);
    const list = (xs) => xs.map((x) => `${esc(x.o.f.name)}'s ${esc(x.h.move)}${x.mv ? ' (first turn out: it goes first)' : ''}`).join(', ');
    const before = [...firstKos, ...kos.filter((x) => !goesFirst(ctx, ourSpe(ctx, m), theirSpe(ctx, x.o)))];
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
    const first = ours.filter((m) => !moved.has(m.tag) && goesFirst(ctx, ourSpe(ctx, m), theirSpe(ctx, x.o)) && claims.get(x.o.tag) === m);
    out.push(`<b>Endeavor:</b> ${esc(x.o.f.name)} (~${Math.round(x.left)}% left) can drop ${nameList(open.map(({ m }) => esc(m.f.name)))} to ~${x.to} HP for its partner to finish${first.length ? `; ${esc(first[0].f.name)} knocks it out before it moves` : x.doomed ? '' : '. Knock it out first, or Protect the one it will likely aim at'}.`);
  }
  if (!ctx.tw && !ctx.tr && !fastOnes.length && ours.some((m) => m.f.moves.some((mv) => mv.name === 'Tailwind'))) out.push('No Tailwind needed: their team is slower than most of yours.');
  const wide = theirs.filter((o) => runs(o, 'Wide Guard'));
  if (wide.length && spread.length) out.push(`${nameList(wide.map((o) => esc(o.f.name)))} may use Wide Guard, which blocks ${nameList([...new Set(spread)].map(esc))}.`);
  const redirect = theirs.filter((o) => runs(o, 'Rage Powder') || runs(o, 'Follow Me'));
  if (redirect.length) out.push(`${nameList(redirect.map((o) => esc(o.f.name)))} may pull single-target attacks onto itself (Rage Powder / Follow Me). Moves that hit both still work.`);
  return out;
}

// One of ours on the field holds its Mega Stone and nobody on our side has Mega Evolved yet.
function megaReminder(ctx, ours, live = true) {
  const b = ctx.b;
  if (b.mega.some((t) => t.startsWith('you:')) || b.editing) return '';
  const moved = new Set(b.log.filter((e) => e.turn === b.turn && !e.planned).map((e) => e.by));
  const ready = ours.filter((m) => m.p.mega && isMegaStone(buildFor(m.p).item) && hpOf(m.tag) > 0 && !moved.has(m.tag) && !(b.cameIn ?? []).includes(m.tag));
  if (!ready.length) return '';
  const m = ready[0];
  const mega = m.p.mega;
  const spe = [ourFighter(m.p, 'base').stats.spe, ourFighter(m.p, 'mega').stats.spe];
  return `
    <div class="mega-now">
      <span class="mega-spark">✦</span>
      <div><b>Mega Evolve ${esc(m.p.nickname || m.p.species)} this turn${ready.length > 1 ? ` <i>(or ${nameList(ready.slice(1).map((x) => esc(x.p.nickname || x.p.species)))}: only one per battle)</i>` : ''}</b>
        <small>Turn it on before picking its move: ${esc(mega.ability)}, ${mega.types.map(esc).join('/')}${spe[0] !== spe[1] ? `, Speed ${spe[0]} → ${spe[1]}` : ''}.</small></div>
      ${live ? `<button class="small" data-bt-mega="${esc(m.tag)}" title="Mark it as Mega Evolved (the camera does this by itself)">It Mega Evolved</button>` : ''}
    </div>`;
}

function turnOne(ctx, leads) {
  const ours = ctx.mine.slice(0, 2);
  const theirs = ctx.opps.filter((o) => leads.includes(o.key) && o.f);
  if (!theirs.length) return '';
  const order = [
    ...ours.map((m) => ({ name: m.f.name, img: monSprite(m.p), spe: speedOf(m.f), you: true })),
    ...theirs.map((o) => ({ name: o.f.name, img: o.info.sprite, spe: speedOf(o.f) })),
  ].sort((a, b) => b.spe - a.spe);
  const support = theirs.map((o) => {
    const list = o.info.meta.moves.filter((mv) => SUPPORT_MOVES.includes(mv.name) && mv.pct >= 25);
    return list.length ? `<li><b>${esc(o.f.name)}:</b> ${list.map((mv) => `${esc(mv.name)} ${Math.round(mv.pct)}%`).join(', ')}</li>` : '';
  }).join('');
  return `
    <section class="card turn1-card">
      <h3>Turn 1: ${ours.map((m) => esc(m.f.name)).join(' + ')} vs ${theirs.map((o) => esc(o.f.name)).join(' + ')}</h3>
      ${megaReminder(ctx, ours, false)}
      <div class="t1-grid">
        <div>
          <ul class="t1-advice">${turnOneAdvice(ctx, ours, theirs).map((s) => `<li>${s}</li>`).join('')}</ul>
          ${ctx.plan.turn1 ? `<p class="plan-turn1"><b>Plan</b>${esc(ctx.plan.turn1)}</p>` : ''}
          ${support ? `<h4>Their support moves</h4><ul class="t1-support">${support}</ul>` : ''}
        </div>
        <div>
          <h4>Moves first</h4>
          <ol class="sp-ladder">${order.map((r) => `<li class="${r.you ? 'you' : 'them'}"><b>${r.spe}</b><img src="${r.img}" alt="">${esc(r.name)}</li>`).join('')}</ol>
        </div>
      </div>
      ${hitTables(ctx, ours, theirs)}
      <p class="hint">Damage is an average roll against their usual set, as % of the target's HP (moves that hit both are already reduced). Their Speed is the usual value; no Tailwind yet.</p>
    </section>`;
}

function hitTables(ctx, ours, theirs) {
  const cell = (h, tag) => `<td class="${h?.pct >= hpOf(tag) ? 'ko' : ''}">${h ? `${esc(h.move)} <b>${roughPct(h.pct)}</b>` : '—'}</td>`;
  const yourHits = ours.map((m) => `<tr><th>${esc(m.f.name)}</th>${theirs.map((o) => cell(bestMove(m.f, o.f, duelCtx(ctx, m, o)), o.tag)).join('')}</tr>`).join('');
  const theirHits = theirs.map((o) => `<tr><th>${esc(o.f.name)}</th>${ours.map((m) => cell(bestMove(o.f, m.f, duelCtx(ctx, m, o)), m.tag)).join('')}</tr>`).join('');
  const head = (xs) => xs.map((x) => `<th>${esc(x.f.name)}${hpOf(x.tag) < 100 ? ` <small>${hpShort(ctx, x.tag)}</small>` : ''}</th>`).join('');
  return `
    <div class="t1-tables">
      <div><h4>Your best hit</h4><table class="t1-table"><thead><tr><th></th>${head(theirs)}</tr></thead><tbody>${yourHits}</tbody></table></div>
      <div><h4>Their best hit</h4><table class="t1-table"><thead><tr><th></th>${head(ours)}</tr></thead><tbody>${theirHits}</tbody></table></div>
    </div>`;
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
  const out = new Set();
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

// A past turn, read-only: the field as it started, the moves logged, and the HP each Pokémon ended on.
function replayTurn(ctx, n) {
  const b = ctx.b;
  const snap = b.snapshots.find((s) => s.turn === n);
  const next = b.snapshots.find((s) => s.turn === n + 1);
  const endHp = (tag) => (next ? next.hp[tag] : b.hp[tag]) ?? 100;
  const entries = b.log.map((e, i) => [e, i]).filter(([e]) => e.turn === n);
  const rctx = snap ? {
    ...ctx, wctx: { fixed: true, weather: snap.weather?.kind ?? null }, terrain: snap.terrain?.kind ?? null, tw: snap.tailwind > 0, ttw: snap.theirTailwind > 0, tr: snap.trickRoom > 0,
  } : ctx;
  const hpText = (tag, v) => (maxHpOf(ctx, tag) ? `${rawHp(ctx, tag, v)}` : `${Math.round(v)}%`);
  const mon = (side, key) => {
    const tag = `${side}:${key}`;
    const m = side === 'you' ? ctx.mine.find((x) => x.p.id === key) : ctx.opps.find((x) => x.key === key);
    if (!m) return '';
    const start = snap.hp[tag] ?? 100;
    const end = endHp(tag);
    const st = snap.status[tag];
    const name = side === 'you' ? m.f.name : m.info.name;
    const img = side === 'you' ? monSprite(m.p) : m.info.sprite;
    return `
      <div class="fd-mon">
        <div class="fd-top">
          <img src="${img ?? ''}" alt="">
          <div class="fd-name"><b>${esc(name)}${st ? `<span class="st st-${st}" title="${STATUSES[st]}">${st.toUpperCase()}</span>` : ''}</b>
            <small>${hpText(tag, start)}${end !== start ? ` → ${end === 0 ? 'fainted' : hpText(tag, end)}` : ''}${maxHpOf(ctx, tag) ? ` / ${maxHpOf(ctx, tag)}` : ''}</small></div>
        </div>
        <div class="hp ${end <= 25 ? 'low' : end <= 50 ? 'mid' : ''}"><b class="lost" style="width:${start}%"></b><i style="width:${end}%"></i></div>
      </div>`;
  };
  const effects = snap ? [
    snap.tailwind && `Your Tailwind (${snap.tailwind} left)`,
    snap.theirTailwind && `Their Tailwind (${snap.theirTailwind} left)`,
    snap.trickRoom && `Trick Room (${snap.trickRoom} left)`,
    snap.weather && `${WEATHER[snap.weather.kind].icon} ${WEATHER[snap.weather.kind].label} (${snap.weather.turns} left)`,
    snap.terrain && `${TERRAIN[snap.terrain.kind].icon} ${TERRAIN[snap.terrain.kind].label} (${snap.terrain.turns} left)`,
  ].filter(Boolean) : [];
  const fieldSide = (side, label) => `
    <div class="fd-side ${side}">
      <span class="fd-label">${label}</span>
      <div class="fd-slots">${snap.field[side].map((k) => mon(side, k)).join('') || '<div class="fd-mon empty"><span>Empty</span></div>'}</div>
    </div>`;
  const clues = turnClues(rctx, entries.map(([e]) => e));
  return `
    <section class="card field-card replay">
      <div class="bt-head">
        <h3>Turn ${n} <span class="muted">as it started</span></h3>
        ${!b.editing && next ? `<button class="small" data-action="edit-turn" data-turn="${n}" title="Add, remove or change its moves and HP; the later turns are kept and pick up the changes">Fix this turn</button>` : ''}
      </div>
      ${turnTabs(b, n)}
      ${snap ? `
        <div class="fd-sides">${fieldSide('you', 'You')}${fieldSide('them', 'Them')}</div>
        <p class="hint">${effects.length ? `Up: ${effects.join(' · ')}. ` : ''}Bars show the HP each one ended the turn on (faded: where it started).${snap.fainted.length ? ` Fainted before this turn: ${nameList(snap.fainted.map((t) => esc(tagName(ctx, t))))}.` : ''}</p>`
        : '<p class="muted">No field snapshot for this turn (it was logged before turn history existed), but its moves are below.</p>'}
    </section>
    <section class="card turn-card">
      <h3>What happened in turn ${n}</h3>
      <ol class="turn-log">${entries.map(([e, i]) => logLine(ctx, e, i, true)).join('') || '<li class="muted">Nothing was logged this turn.</li>'}</ol>
      ${clues.length ? `<ul class="clues">${clues.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
    </section>
    <div class="step-nav">
      ${n > 1 ? `<button data-bt-view="${n - 1}">← Turn ${n - 1}</button>` : '<span></span>'}
      <span class="step-end">
        ${n < b.turn ? `<button data-bt-view="${n + 1}">${n + 1 === b.turn && !b.result ? `Turn ${n + 1} (now)` : `Turn ${n + 1}`} →</button>` : ''}
        ${b.result ? '<button class="primary" data-battle-step="done">Back to the result</button>'
          : n + 1 === b.turn ? '' : `<button class="primary" data-bt-view="${b.turn}">Back to now</button>`}
      </span>
    </div>`;
}

// e.crit: the tags it landed a critical hit on ('*': all it hit).
const isCrit = (e, tag) => !!e.crit && (e.crit.includes(tag) || e.crit.includes('*'));

function logLine(ctx, e, i, readOnly = false) {
  const hits = Object.entries(e.dmg ?? {});
  const onlyTarget = hits.length === 1 && hits[0][0] === e.target;
  const lost = (k, v) => (maxHpOf(ctx, k) ? `${rawHp(ctx, k, v.drop)} HP` : `${Math.round(v.drop)}%`);
  const dmg = hits.map(([k, v]) => `${onlyTarget ? '' : `${esc(tagName(ctx, k))} `}−${lost(k, v)}${v.left === 0 ? ' (KO)' : ''}${isCrit(e, k) ? ' (crit)' : ''}`).join(', ');
  return `<li class="${e.by.startsWith('you:') ? 'you' : 'them'}">
    <span><b>${esc(tagName(ctx, e.by))}</b> ${esc(e.move)}${e.target ? ` <span class="muted">→</span> ${esc(tagName(ctx, e.target))}` : ''}${dmg ? ` <span class="dmg">${dmg}</span>` : ''}</span>
    ${readOnly ? '' : `<button class="x" data-bt-undo="${i}" title="Remove from the log">×</button>`}
  </li>`;
}

// One row of the current turn: reorder, who did what to whom, the HP each one was left on, and ✓ for a planned move.
function turnRow(ctx, e, i, first, last) {
  const side = e.by.startsWith('you:') ? 'you' : 'them';
  const foe = side === 'you' ? 'them' : 'you';
  const F = battleField(ctx);
  const tags = (s) => F[s].map((k) => `${s}:${k}`);
  const mv = moveOf(ctx, e.by, e.move);
  const single = needsTarget(ctx, e);
  const aimable = [...tags(foe), ...tags(side).filter((t) => t !== e.by)];
  if (e.target && !aimable.includes(e.target)) aimable.push(e.target);
  const target = single ? `<select class="tl-target" data-bt-etarget="${i}">
      <option value="">${e.target === null ? 'no one' : 'who?'}</option>
      ${aimable.map((t) => `<option value="${esc(t)}" ${t === e.target ? 'selected' : ''}>${esc(tagName(ctx, t))}</option>`).join('')}
    </select>` : '';
  const hitList = e.planned || mv?.cls === 'status' || NO_TARGET.has(e.move) ? [] : single ? (e.target ? [e.target] : []) : mv?.spread ? tags(foe) : [];
  const hits = [...new Set([...hitList, ...Object.keys(e.dmg ?? {})])];
  // A planned attack that can't touch a foe it aims at (Earthquake into Levitate, priority into Psychic Terrain).
  const fighter = (t) => (ctx.mine.find((m) => m.tag === t) ?? ctx.opps.find((o) => o.tag === t))?.f;
  const attacker = fighter(e.by);
  const immune = e.planned && side === 'you' && attacker && mv && mv.cls !== 'status' && mv.power
    ? (single ? (e.target?.startsWith(`${foe}:`) ? [e.target] : []) : mv.spread ? tags(foe) : [])
      .filter((t) => fighter(t) && !damage(attacker, fighter(t), mv, { weather: ctx.wctx.weather, terrain: ctx.terrain }))
    : [];
  const why = (t) => {
    const f = fighter(t);
    if (f.item === 'Air Balloon' && mv.type === 'Ground') return 'Air Balloon';
    if (ctx.terrain === 'psychic' && priorityOf(attacker, mv, ctx.terrain) > 0 && grounded(f)) return 'Psychic Terrain';
    return effectiveness(mv.type, f.types) ? f.ability : f.types.join('/');
  };
  const hpIn = (t) => {
    const d = e.dmg?.[t];
    const max = maxHpOf(ctx, t);
    const val = d ? (max ? rawHp(ctx, t, d.left) : Math.round(d.left)) : '';
    const now = max ? rawHp(ctx, t) : Math.round(hpOf(t));
    return `<label class="tl-hp ${t.startsWith('you:') ? 'you' : 'them'}" title="HP ${esc(tagName(ctx, t))} was left on after this (blank: not hit)">
      ${esc(tagName(ctx, t))} <input class="num" inputmode="numeric" autocomplete="off" data-key="bt-ehp-${i}-${esc(t)}" data-bt-ehp="${i}" data-bt-etag="${esc(t)}" value="${val}" placeholder="${now}">${max ? `<small>/ ${max}</small>` : '<small>%</small>'}</label>`;
  };
  return `
    <li class="${side} ${e.planned ? 'planned' : ''}">
      <span class="tl-ord">
        <button class="tl-arrow" data-bt-shift="${i}" data-bt-dir="-1" ${first ? 'disabled' : ''} title="Earlier">▲</button>
        <button class="tl-arrow" data-bt-shift="${i}" data-bt-dir="1" ${last ? 'disabled' : ''} title="Later">▼</button>
      </span>
      <div class="tl-body">
        <div class="tl-line"><b>${esc(tagName(ctx, e.by))}</b> ${esc(e.move)}${single ? ` <span class="muted">→</span> ${target}` : ''}${e.planned ? ' <small class="tl-tag">planned</small>' : ''}</div>
        ${hits.length ? `<div class="tl-hits">${hits.map(hpIn).join('')}</div>` : ''}
        ${immune.length ? `<div class="tl-warn">Won't affect ${nameList(immune.map((t) => `${esc(tagName(ctx, t))} (${esc(why(t))})`))}.</div>` : ''}
      </div>
      ${e.planned ? `<button class="small primary tl-done" data-bt-done="${i}" title="It happened: moves it after the last thing that happened">✓ Happened</button>` : ''}
      <button class="x" data-bt-undo="${i}" title="${e.planned ? 'Un-plan it' : 'Remove from the log'}">×</button>
    </li>`;
}

function quickBox(ctx) {
  const mons = quickMons(ctx);
  const preview = splitClauses(state.btQuick).map((text) => {
    const c = parseClause(text, mons);
    const cls = c.error ? 'err' : c.kind === 'move' ? (c.by.startsWith('you:') ? 'you' : 'them') : !c.tag ? '' : c.tag.startsWith('you:') ? 'you' : 'them';
    return `<li class="${cls}">${describeClause(ctx, c)}</li>`;
  }).join('');
  return `
    <div class="quick">
      <div class="quick-row">
        <input data-key="bt-quick" value="${esc(state.btQuick)}" autocomplete="off" spellcheck="false"
          placeholder="Type what happened (/ jumps here), e.g. glim toxic spikes, sylv protect, whim moonblast sylv 40">
        <button class="small" data-action="quick-log" ${state.btQuick.trim() ? '' : 'disabled'}>Log ↵</button>
      </div>
      ${preview ? `<ul class="quick-preview">${preview}</ul>` : `
        <p class="hint">Short names work (whim, ttar, sylv; rs = Rock Slide). After a move: who it hit and the HP left (yours in HP, theirs in %; <code>-40</code> = lost 40, <code>ko</code> = fainted).
        Also <code>aero in for glim</code>, <code>glim out</code>, <code>arc burned</code>, <code>ttar 120</code>, <code>gyara mega</code>, <code>my arc …</code> / <code>their arc …</code>, <code>sug</code> for the suggested moves, and <code>next</code> to end the turn. Commas separate. Enter logs it; Enter on an empty box uses the suggested moves.</p>`}
    </div>`;
}

// Every move the species can learn (PokéAPI), falling back to its usage-stat moves while that loads.
function learnableMoves(o) {
  const learn = getLearnset({ species: o.info.meta?.name ?? o.key });
  return learn.length ? learn : (o.info.meta?.moves ?? []).map((mv) => mv.name);
}

function moveAdder(o, shown) {
  const common = (o.info.meta?.moves ?? []).map((mv) => mv.name);
  const opts = [...new Set([...common, ...learnableMoves(o)])].filter((n) => !shown.includes(n));
  return `
    <form class="mv-add" data-bt-add-form="${esc(o.tag)}">
      <input data-key="bt-add" list="bt-learn" value="${esc(state.btAddText ?? '')}" placeholder="Type a move…" autocomplete="off" spellcheck="false">
      <datalist id="bt-learn">${opts.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <button class="mv" type="submit">Log</button>
    </form>`;
}

function addTypedMove(form) {
  const tag = form.dataset.btAddForm;
  const typed = form.querySelector('input').value.trim();
  const o = battleCtx().opps.find((x) => x.tag === tag);
  if (!typed || !o) return;
  // A partly typed name ("avalan", "air sla") becomes the closest move it can learn.
  const q = normQuery(typed);
  const best = learnableMoves(o).map((n) => ({ n, s: matchScore(q, n) })).filter((x) => x.s >= 45).sort((a, c) => c.s - a.s)[0];
  const move = best?.n ?? typed;
  state.btAdding = null;
  state.btAddText = '';
  logMove(state.data.battle, tag, move);
  markEdited();
  requestRender();
}

// HP % for a click/hover at clientX on an HP bar, snapped to 5.
function hpAt(bar, clientX) {
  const r = bar.getBoundingClientRect();
  return Math.max(0, Math.min(100, Math.round(((clientX - r.left) / r.width) * 20) * 5));
}

function stepPlay(ctx) {
  const b = ctx.b;
  if (state.btView && (state.btView < b.turn || b.result)) return replayTurn(ctx, state.btView);
  const F = battleField(ctx);
  const { fainted, seen } = F;
  const mineBy = (id) => ctx.mine.find((m) => m.p.id === id);
  const oppBy = (k) => ctx.opps.find((o) => o.key === k);
  const alive = ctx.mine.filter((m) => !fainted.has(m.tag));
  const place = (o) => (F.them.includes(o.key) ? 0 : seen.has(o.key) ? 1 : 2);
  const theirLeft = ctx.opps
    .filter((o) => !fainted.has(o.tag) && (seen.has(o.key) || seen.size < 4))
    .sort((a, c) => place(a) - place(c));
  const last = lastDone(b);
  const aiming = last && last.target === undefined && needsTarget(ctx, last) ? last : null;
  const thisTurn = turnLog(b);
  const { oursOn, theirsOn } = onField(ctx);
  const picks = [];
  const advice = oursOn.length && theirsOn.length ? turnOneAdvice(ctx, oursOn, theirsOn, picks) : [];
  const unplanned = picks.filter((p) => !thisTurn.some((e) => e.by === p.by));

  const act = (a, side, key) => `data-bt-act="${a}" data-bt-side="${side}" data-bt-key="${esc(key)}"`;
  const theirChips = (o) => {
    if (o.revealed.length >= 4 || !o.info.meta) return o.revealed;
    return [...o.revealed, ...o.info.meta.moves.map((mv) => mv.name).filter((n) => !o.revealed.includes(n))].slice(0, 4);
  };
  const fieldCard = (side, x) => {
    const you = side === 'you';
    const name = you ? x.f.name : x.info.name;
    const spe = x.f ? (you ? ourSpe(ctx, x) : theirSpe(ctx, x)) : null;
    const hp = hpOf(x.tag);
    const moves = you ? buildFor(x.p).moves.filter(Boolean) : theirChips(x);
    const key = you ? x.p.id : x.key;
    const aim = aiming && aiming.by.split(':')[0] !== side;
    const st = b.status[x.tag];
    const tag = esc(x.tag);
    const megaOn = b.mega.includes(x.tag);
    const mega = you ? x.mega : x.info.mega;
    const megaTag = !mega ? ''
      : megaOn ? `<span class="mega-tag" title="${esc(mega.ability)}, ${mega.types.join('/')}">Mega</span>`
        : `<span class="mega-tag guess" title="Counted as Mega (${you ? `holds ${esc(buildFor(x.p).item)}` : `${mega.pct}% of players`}). Mark it in ⋯ when it Mega Evolves; once it moves without, it counts as normal.">Mega?</span>`;
    const canMega = you ? !!x.p.mega : x.info.meta?.megas.length;
    const fill = `<i style="width:${hp}%"></i>`;
    const hpCls = `hp ${hp <= 25 ? 'low' : hp <= 50 ? 'mid' : ''}`;
    const hpRow = you
      ? `<div class="${hpCls}">${fill}</div>
         <label class="hp-num" title="Its HP right now"><input class="num" inputmode="numeric" autocomplete="off" value="${rawHp(ctx, x.tag)}" data-key="bt-hp-${tag}" data-bt-hpraw="${tag}"><span>/ ${x.f.stats.hp}</span></label>`
      : `<div class="${hpCls}" data-bt-hp="${tag}" data-at="Click to set" title="Click where its HP bar is now (far left = fainted)">${fill}<em></em></div>
         <label class="hp-num" title="Its HP % right now"><input class="num" inputmode="numeric" autocomplete="off" value="${Math.round(hp)}" data-key="bt-hp-${tag}" data-bt-hppct="${tag}"><span>%</span></label>`;
    const menu = state.btMenu !== x.tag ? '' : `
      <div class="fd-menu">
        <div class="fd-menu-row">
          <button class="small" ${act('out', side, key)} title="Goes to the back">Switch out</button>
          <button class="small fd-faint" ${act('faint', side, key)}>Fainted</button>
          ${canMega ? `<button class="small fd-mega ${megaOn ? 'on' : ''}" data-bt-mega="${tag}" title="${megaOn ? 'Click if it didn’t Mega Evolve after all' : 'Its Mega typing, ability and stats from now on (only one Mega per team)'}">Mega Evolved</button>` : ''}
        </div>
        <span class="sp-label">Status</span>
        <div class="fd-menu-row">${Object.entries(STATUSES).map(([k, label]) => `<button class="small st st-${k} ${st === k ? 'on' : ''}" data-bt-status="${k}" data-bt-tag="${tag}">${label}</button>`).join('')}</div>
        ${you ? `<label class="fd-maxhp">Max HP <input class="num" inputmode="numeric" autocomplete="off" value="${x.f.stats.hp}" data-key="bt-max-${tag}" data-bt-maxhp="${tag}"><small>build: ${statsFor(x.p).hp}</small></label>` : ''}
      </div>`;
    return `
      <div class="fd-mon ${aim ? 'aim' : ''}">
        <div class="fd-top">
          <img src="${(you ? (x.mega?.spriteId ? sprite(x.mega.spriteId) : monSprite(x.p)) : x.info.sprite) ?? ''}" alt="">
          <div class="fd-name"><b>${esc(name)}${megaTag}${st ? `<span class="st st-${st}" title="${STATUSES[st]}">${st.toUpperCase()}</span>` : ''}</b><small>Speed ${spe ?? '?'}</small></div>
          <button class="fd-menu-btn ${menu ? 'on' : ''}" data-bt-menu="${tag}" title="Switch out, fainted, status${you ? ', max HP' : ''}${canMega ? ', Mega Evolution' : ''}">⋯</button>
        </div>
        ${menu}
        <div class="hp-row">${hpRow}</div>
        <div class="fd-moves">
          ${moves.map((mv) => {
            const e = thisTurn.find((l) => l.by === x.tag && l.move === mv);
            const sug = you && !e && unplanned.find((p) => p.by === x.tag && p.move === mv);
            const cls = e ? (e.planned ? 'planned' : 'used') : sug ? 'sug' : !you && x.revealed.includes(mv) ? 'seen' : '';
            return you
              ? `<button class="mv ${cls}" data-bt-by="${tag}" data-bt-plan="${esc(mv)}" ${sug?.target ? `data-bt-ptarget="${esc(sug.target)}"` : ''} title="${e?.planned ? 'Planned: tap again to un-plan' : e ? 'Used this turn' : `${sug ? 'Suggested. ' : ''}Plan: ${esc(name)} uses ${esc(mv)} this turn`}">${esc(mv)}</button>`
              : `<button class="mv ${cls}" data-bt-by="${tag}" data-bt-move="${esc(mv)}" title="${e ? 'Logged this turn' : `Log: ${esc(name)} used ${esc(mv)}`}">${esc(mv)}</button>`;
          }).join('')}
          ${you || moves.length > 4 || x.revealed.length >= 4 ? '' : state.btAdding === x.tag ? moveAdder(x, moves) : `<button class="mv more" data-bt-add-open="${tag}" title="Type a move that isn't listed">+ Other move</button>`}
        </div>
        ${aim ? `<button class="fd-target" data-bt-target="${tag}">Hit by ${esc(aiming.move)}</button>` : ''}
      </div>`;
  };
  const empty = '<div class="fd-mon empty"><span>Empty</span><small>Click who comes in</small></div>';
  const chip = (a, side, key, name, img, note = '') => `<button class="sp-mon fd-chip ${a}" ${act(a, side, key)} title="${a === 'in' ? 'Send in' : 'Undo fainted'}"><img src="${img ?? ''}" alt="">${esc(name)}${note ? `<small>${note}</small>` : ''}</button>`;
  const side = (label, cls, slots, back, out, extra = '') => `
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
  const ourBack = alive.filter((m) => !F.you.includes(m.p.id)).map((m) => chip('in', 'you', m.p.id, m.f.name, monSprite(m.p), hpOf(m.tag) < 100 ? hpShort(ctx, m.tag) : '')).join('');
  const ourOut = ctx.mine.filter((m) => fainted.has(m.tag)).map((m) => chip('revive', 'you', m.p.id, m.f.name, monSprite(m.p))).join('');
  const theirSlots = [0, 1].map((i) => (oppBy(F.them[i]) ? fieldCard('them', oppBy(F.them[i])) : empty)).join('');
  const theirBack = theirLeft.filter((o) => !F.them.includes(o.key)).map((o) => chip('in', 'them', o.key, o.info.name, o.info.sprite, !seen.has(o.key) ? 'not seen' : hpOf(o.tag) < 100 ? hpShort(ctx, o.tag) : '')).join('');
  const theirOut = ctx.opps.filter((o) => fainted.has(o.tag)).map((o) => chip('revive', 'them', o.key, o.info.name, o.info.sprite)).join('');
  const notBrought = seen.size >= 4 ? ctx.opps.filter((o) => !seen.has(o.key)).map((o) => esc(o.info.name)) : [];
  const effects = Object.entries(EFFECTS).map(([k, [label, n]]) => `<button class="small ${b[k] ? 'on' : ''}" data-bt-effect="${k}" title="${b[k] ? 'Click to turn off' : `Click when it goes up (lasts ${n} turns)`}">${label}${b[k] ? `: ${b[k]} turn${b[k] === 1 ? '' : 's'} left` : ''}</button>`).join('');
  const turnsLeft = (n) => `${n} turn${n === 1 ? '' : 's'} left`;
  const weather = Object.entries(WEATHER).map(([k, w]) => {
    const on = b.weather?.kind === k;
    return `<button class="small wx ${on ? 'on' : ''}" data-bt-weather="${k}" title="${on ? 'Click to clear the weather' : `Click when ${w.label.toLowerCase()} goes up (lasts ${WEATHER_TURNS} turns)`}">${w.icon}${on ? ` ${w.label}: ${turnsLeft(b.weather.turns)}` : ''}</button>`;
  }).join('');
  const terrain = Object.entries(TERRAIN).map(([k, t]) => {
    const on = b.terrain?.kind === k;
    return `<button class="small wx ${on ? 'on' : ''}" data-bt-terrain="${k}" title="${on ? 'Click to clear the terrain' : `Click when ${t.label} goes up (lasts ${TERRAIN_TURNS} turns)`}">${t.icon}${on ? ` ${t.label}: ${turnsLeft(b.terrain.turns)}` : ''}</button>`;
  }).join('');

  const now = b.log.map((e, i) => [e, i]).filter(([e]) => e.turn === b.turn);
  const clues = turnClues(ctx, now.map(([e]) => e));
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
  const ladder = [
    ...alive.map((m) => ({ name: m.f.name, img: monSprite(m.p), spe: ourSpe(ctx, m), you: true, on: F.you.includes(m.p.id) })),
    ...theirLeft.filter((o) => o.f).map((o) => ({ name: o.f.name, img: o.info.sprite, spe: theirSpe(ctx, o), on: F.them.includes(o.key), unseen: !seen.has(o.key) })),
  ].sort((a, c) => (ctx.tr ? a.spe - c.spe : c.spe - a.spe));

  return `
    ${b.editing ? `<section class="card fix-banner"><b>Fixing turn ${b.turn}.</b> This is how it ended: add, remove or change its moves, HP and status. ${b.editing.saved.turn > b.turn + 1 ? `Turns ${b.turn + 1}–${b.editing.saved.turn} are` : `Turn ${b.turn + 1} is`} kept and pick up any HP, status, Tailwind, Trick Room or weather change when you’re done. <button class="primary small" data-action="end-turn">Done fixing: back to turn ${b.editing.saved.turn} →</button></section>` : ''}
    <section class="card field-card">
      <div class="bt-head">
        <h3>Field <span class="muted">turn ${b.turn}${b.editing ? ' (fixing)' : ''}</span></h3>
        <div class="effects">${effects}<span class="fx-sep"></span>${weather}<span class="fx-sep"></span>${terrain}</div>
      </div>
      ${turnTabs(b, b.turn)}
      <div class="fd-sides">
        ${side('You', 'you', ourSlots, ourBack, ourOut)}
        ${side('Them', 'them', theirSlots, theirBack, theirOut, notBrought.length ? `<div class="fd-row muted">Not brought: ${nameList(notBrought)}</div>` : '')}
      </div>
      <p class="hint">Your move buttons plan the turn; theirs log what they did. HP: type yours, click their bar (or type the %); it goes on the last move that could have hit it. ⋯ has switching, fainting and status. Tailwind, Trick Room and weather count down when you end the turn.</p>
    </section>
    <section class="card turn-card">
      <div class="bt-head">
        <h3>Turn ${b.turn}</h3>
        <span class="step-end">
          ${cameraOn() && !b.editing ? '<small class="muted">The camera logs moves and ends turns</small>' : ''}
          ${unplanned.length && !cameraOn() ? `<button class="small use-sug" data-action="plan-suggested" title="Plan the suggested moves (Enter in the empty box below does the same)">Use suggested: ${unplanned.map((p) => `${esc(tagName(ctx, p.by))} ${esc(p.move)}${p.target ? ` → ${esc(tagName(ctx, p.target))}` : ''}`).join(', ')}</button>` : ''}
          ${b.editing ? `<button class="primary small" data-action="end-turn">Done fixing: back to turn ${b.editing.saved.turn} →</button>`
            : cameraOn() ? '' : `<button class="primary small" data-action="end-turn" title="Planned moves still waiting count as used, in Speed order">End turn ${b.turn} →</button>`}
        </span>
      </div>
      ${megaReminder(ctx, oursOn)}
      ${cameraBox(ctx)}
      ${quickBox(ctx)}
      <div class="turn-grid">
        <div>
          <h4>Suggested</h4>
          <ul class="t1-advice">${advice.map((s) => `<li>${s}</li>`).join('') || '<li class="muted">Put one of yours and one of theirs on the field.</li>'}</ul>
        </div>
        <div>
          <h4>This turn <span class="muted">in order</span></h4>
          ${aiming ? `<p class="aim-hint">Who did ${esc(tagName(ctx, aiming.by))}'s ${esc(aiming.move)} hit? Pick it in the row, press “Hit by” on the field, or click its HP bar. <button class="link" data-bt-target="">Skip</button></p>` : ''}
          <ol class="turn-log timeline">${now.map(([e, i], k) => turnRow(ctx, e, i, k === 0, k === now.length - 1)).join('') || '<li class="muted">Plan your moves (tap them on your Pokémon or “Use suggested”), then log theirs as they happen: tap their move, or type it above.</li>'}</ol>
          ${now.some(([e]) => e.planned) ? '<p class="hint">A planned move happens when you set the HP of what it hit (or press ✓). Ending the turn slots anything still planned in by priority and Speed. ▲▼ fix the order.</p>' : ''}
          ${clues.length ? `<ul class="clues">${clues.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
        </div>
      </div>
      ${oursOn.length && theirsOn.length ? `<details class="dmg-details"><summary>Damage tables</summary>${hitTables(ctx, oursOn, theirsOn)}</details>` : ''}
    </section>
    <div class="bt-cols">
      <section class="card"><h3>Who handles what <span class="muted">${theirLeft.length} of theirs left</span></h3><ul class="bt-answers">${rows || '<li class="muted">Nothing left on their side.</li>'}</ul></section>
      <section class="card"><h3>Speed now${ctx.tr ? ' <span class="muted">Trick Room: slowest first</span>' : ''}</h3>
        <ol class="sp-ladder">${ladder.map((r) => `<li class="${r.you ? 'you' : 'them'} ${r.on ? 'lead' : ''} ${r.unseen ? 'unseen' : ''}"><b>${Math.round(r.spe)}</b><img src="${r.img}" alt="">${esc(r.name)}${r.on ? '<small>on field</small>' : ''}</li>`).join('')}</ol>
      </section>
    </div>
    <div class="step-nav">
      <button data-battle-step="leads">← Back</button>
      <span class="step-end"><button data-battle-result="loss">We lost</button><button class="primary" data-battle-result="win">We won</button></span>
    </div>`;
}

function battleSummary(ctx) {
  const b = ctx.b;
  const fainted = new Set(b.fainted);
  const lost = ctx.mine.filter((m) => fainted.has(m.tag)).map((m) => m.f.name);
  const left = ctx.mine.length - lost.length;
  const backs = [...new Set(b.seen)].filter((k) => state.data.opponent.includes(k) && !b.leads.includes(k));
  const turns = b.log.length ? Math.max(...b.log.map((e) => e.turn)) : 0;
  return { lost, left, backs, turns, score: b.result === 'win' && ctx.mine.length ? `${left}-0` : null };
}

function stepDone(ctx) {
  const b = ctx.b;
  const s = battleSummary(ctx);
  return `
    <section class="card result-card ${b.result ?? ''}">
      <h3>${b.result === 'win' ? `Win${s.score ? ` ${s.score}` : ''}` : b.result === 'loss' ? 'Loss' : 'Result'}</h3>
      <p>${ctx.plan ? `${esc(ctx.plan.title)}: ` : ''}${ctx.mine.map((m) => esc(m.f.name)).join(', ')} vs ${state.data.opponent.map(esc).join(', ')}.</p>
      <p class="muted">They led ${nameList(b.leads.map(esc)) || 'with ?'}${s.backs.length ? ` and brought ${nameList(s.backs.map(esc))}` : ''}. ${s.lost.length ? `You lost ${nameList(s.lost.map(esc))}.` : 'Nothing of yours fainted.'}${s.turns ? ` ${b.log.length} moves logged over ${s.turns} turn${s.turns === 1 ? '' : 's'}.` : ''}</p>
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
  const list = state.data.battles.slice(-8).reverse();
  if (!list.length) return '';
  return `
    <section class="card">
      <h3>Recent battles</h3>
      <ul class="bt-history">${list.map((x) => `
        <li class="${x.result}">
          <b>${x.result === 'win' ? 'Win' : x.result === 'loss' ? 'Loss' : 'No result'}${x.score ? ` ${x.score}` : ''}</b>
          <span class="muted">${esc(x.date)}</span> vs ${x.opponent.map(esc).join(', ')}${x.plan ? ` <span class="muted">· ${esc(x.plan)}</span>` : ''}
          ${x.note ? `<p>${esc(x.note)}</p>` : ''}
          ${x.turns?.length ? pastTurns(x.turns, x.advice) : ''}
        </li>`).join('')}</ul>
    </section>`;
}

// A saved battle's turn log, read-only: ours in real HP, theirs in %. advice: { turn: [{ by, move, target }] }, what
// the page suggested; shown where ours did something else.
function pastTurns(turns, advice = {}) {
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
      ${nums.map((t) => `<h5>Turn ${t}</h5><ol class="turn-log">${turns.filter((e) => e.turn === t).map(line).join('')}</ol>`).join('')}
    </details>`;
}

function saveBattle() {
  const ctx = battleCtx();
  const b = ctx.b;
  const s = battleSummary(ctx);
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
const lastDone = (b) => [...turnLog(b)].reverse().find((e) => !e.planned) ?? null;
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
const TURN_STATE = ['turn', 'field', 'hp', 'status', 'fainted', 'weather', 'terrain', 'tailwind', 'theirTailwind', 'trickRoom'];
function takeSnapshot(b) {
  if (b.editing) return;
  const snap = JSON.parse(JSON.stringify(Object.fromEntries(TURN_STATE.map((k) => [k, b[k]]))));
  // What the page suggested for ours as the turn started, to check later against what was picked.
  if (b === state.data.battle && state.meta) {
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

function shiftEntry(b, i, dir) {
  const j = i + dir;
  if (!b.log[i] || !b.log[j] || b.log[j].turn !== b.log[i].turn) return;
  [b.log[i], b.log[j]] = [b.log[j], b.log[i]];
}

function undoLog(b, i) {
  const [e] = b.log.splice(i, 1);
  if (!e || e.planned) return;
  for (const [k, v] of Object.entries(e.dmg ?? {})) {
    if (v.left === 0) unfaint(b, k);
    else if (b.fainted.includes(k)) continue;
    b.hp[k] = Math.min(100, round2(hpOf(k) + v.drop));
  }
  undoEffects(b, e);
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

// Fixing a past turn: the battle goes back to how turn n ended (before Tailwind, Trick Room and weather ticked down)
// and the later turns wait in b.editing.saved. Done puts them back with the fix's HP, status, fainted, Tailwind,
// Trick Room and weather differences carried forward.
function editTurn(b, n) {
  const snap = b.snapshots.find((s) => s.turn === n);
  const next = b.snapshots.find((s) => s.turn === n + 1);
  if (b.editing || !snap || !next || n >= b.turn) return 'Can’t fix that turn: it has no saved field to go back to';
  const saved = structuredClone(b);
  const untick = (now, start) => (now > 0 ? now + 1 : start === 1 ? 1 : 0);
  const end = structuredClone(next);
  delete end.advice;
  end.turn = n;
  for (const k of Object.keys(EFFECTS)) end[k] = untick(next[k], snap[k]);
  end.weather = next.weather ? { ...next.weather, turns: next.weather.turns + 1 } : snap.weather?.turns === 1 ? snap.weather : null;
  end.terrain = next.terrain ? { ...next.terrain, turns: next.terrain.turns + 1 } : snap.terrain?.turns === 1 ? snap.terrain : null;
  Object.assign(b, structuredClone(end), {
    log: saved.log.filter((e) => e.turn <= n),
    snapshots: saved.snapshots.filter((s) => s.turn <= n),
    step: 'play',
    result: null,
    editing: { turn: n, saved, before: end },
  });
  return null;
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

// What a clause will do, in words (the preview under the quick log box).
function describeClause(ctx, c) {
  if (c.error) return c.error;
  const n = (tag) => esc(tagName(ctx, tag));
  const hp = (h) => {
    const tag = h.tag ?? c.target;
    const num = maxHpOf(ctx, tag ?? '') && h.unit !== 'pct' ? `${h.value} HP` : `${h.value}%`;
    return `${tag ? n(tag) : '?'} ${h.value === 0 && !h.drop ? 'fainted' : h.drop ? `lost ${num}` : `${num} left`}`;
  };
  switch (c.kind) {
    case 'end': return `End turn ${ctx.b.turn}`;
    case 'plan': return 'Plan the suggested moves';
    case 'mega': return `${n(c.tag)} Mega Evolves`;
    case 'in': return `${n(c.tag)} comes in${c.out ? ` for ${n(c.out)}` : ''}`;
    case 'out': return `${n(c.tag)} switches out`;
    case 'faint': return `${n(c.tag)} fainted`;
    case 'crit': return c.tag ? `Critical hit on ${n(c.tag)}` : 'Critical hit';
    case 'status': return c.status ? `${n(c.tag)} is ${STATUSES[c.status].toLowerCase()}` : `${n(c.tag)} is cured`;
    case 'hp': return `${n(c.tag)} now ${hp(c.hp[0]).split(' ').slice(1).join(' ')}${c.cause ? ` (${esc(c.cause)})` : ''}`;
    default: {
      const spread = moveOf(ctx, c.by, c.move)?.spread;
      const target = c.target && !spread ? ` → ${n(c.target)}` : '';
      const hits = c.hp.length ? `: ${c.hp.map(hp).join(', ')}` : c.miss ? ': missed / blocked' : '';
      return `${n(c.by)} ${esc(c.move)}${c.known ? '' : ' <small>(not in its usual moves)</small>'}${target}${hits}${c.unread ? ` <small class="muted">ignored: ${esc(c.unread)}</small>` : ''}`;
    }
  }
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

// Apply the quick log box one clause at a time (so "aero in, aero rock slide" works); anything unreadable stays in the box.
function applyQuick() {
  const b = state.data.battle;
  if (!state.btQuick.trim()) {
    if (!planSuggested(b)) return toast('Nothing to suggest: your moves are already planned');
    markEdited();
    return requestRender();
  }
  const left = [];
  for (const text of splitClauses(state.btQuick)) {
    const c = parseClause(text, quickMons(battleCtx()));
    const err = c.error ?? applyClause(b, c);
    if (err) {
      left.push(text);
      toast(err);
    }
  }
  state.btQuick = left.join(', ');
  markEdited();
  requestRender();
}

// ---------- camera: notes read off the TV by another device (capture.html) ----------

// Camera mode: notes log themselves as they come in. The battle starts when the leads come out, a turn ends when the
// move menu comes back, their Pokémon join their team as they show up (ours join the lineup), and the result saves
// the battle. The one thing it asks is who a nickname is. Notes are claimed first so two open tabs never log one twice.
const cameraOn = () => state.camera.auto && state.camera.live;
let cameraTab = null;

async function pollCamera() {
  if (!state.data || state.camera.busy) return;
  state.camera.busy = true;
  try {
    const { live, notes } = await (await fetch('/api/capture')).json();
    const before = JSON.stringify([state.camera.live, state.camera.notes, state.camera.ask, state.camera.failed]);
    state.camera.live = live;
    state.camera.notes = notes;
    // Only a tab showing the Battle page logs (any open tab could claim the notes).
    const logged = state.camera.auto && state.page === 'battle' && state.meta && !state.data.battle.editing && !isDirty() && !state.saving && (await autoLog(notes));
    // A render held back while someone typed happens once they stop.
    if (logged || JSON.stringify([state.camera.live, state.camera.notes, state.camera.ask, state.camera.failed]) !== before) state.camera.stale = true;
    if (state.camera.stale && state.page === 'battle' && !editingNow()) {
      state.camera.stale = false;
      requestRender();
    }
  } catch {} finally {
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

async function autoLog(notes) {
  const ready = [];
  for (const n of notes) {
    if (!n.final) break;
    ready.push(n);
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
    else state.camera.unsaved.push(n);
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
  const plans = state.data.team.plans;
  const known = [...new Set([...b.lineup, ...(b.picks ?? [])])];
  const count = (plan) => known.filter((x) => plan.slots.includes(x)).length + (plan.slots[0] === b.lineup[0] || plan.slots[1] === b.lineup[0] ? 0.5 : 0);
  const cur = activePlan();
  const best = plans.map((plan, i) => ({ i, n: count(plan) })).sort((x, y) => y.n - x.n || x.i - y.i)[0];
  if (best && best.n >= 1 && (!cur || count(cur) < best.n)) state.data.team.activePlan = best.i;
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
    if (first && !b.picks?.length) {
      const infos = battleCtx().opps.map((o) => o.info).filter((o) => o.attacks);
      const best = infos.length ? rankPlans(state.data.team.plans.map((p) => planFit(p, infos)))[0] : null;
      if (best != null) state.data.team.activePlan = best;
    }
    return null;
  }
  const ids = n.picks.filter(byId);
  if (ids.length !== 4) return `Couldn't place the four picked (${n.picks.join(', ')})`;
  b.picks = ids;
  const plans = state.data.team.plans;
  const overlap = (plan) => ids.filter((id) => plan.slots.includes(id)).length;
  const best = plans.map((plan, i) => ({ i, n: overlap(plan) })).sort((x, y) => y.n - x.n || x.i - y.i)[0];
  const cur = activePlan();
  if (best && (!cur || overlap(cur) < best.n)) state.data.team.activePlan = best.i;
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
    Object.assign(b, { step: 'play', field: { you: [], them: [] }, leads: [], seen: [], lineup: [], snapshots: [] });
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
  saveBattle();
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

// Log camera notes by hand (auto-log off), in order; stops at the first that can't be logged so nothing lands out of order.
function logCamera(ids) {
  const done = [];
  for (const n of state.camera.notes.filter((x) => ids.includes(x.id))) {
    const err = applyNote(n);
    if (err) {
      toast(`Camera: ${err}`);
      break;
    }
    done.push(n.id);
  }
  if (!done.length) return requestRender();
  cameraHandled(done);
  markEdited();
  requestRender();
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
  b.nicknames = { ...b.nicknames, [`${ask.side}:${ask.nick}`]: name };
  state.camera.ask = null;
  markEdited();
  requestRender();
  pollCamera();
}

// The camera read a nickname it can't place: logging waits for an answer.
function nickAsk() {
  const { ask } = state.camera;
  if (!ask) return '';
  return `
      <div class="cam-ask">
        <b>Who's “${esc(ask.nick)}”?</b> <span class="muted">${ask.side === 'them' ? 'Their' : 'Your'} Pokémon has a nickname. Logging waits here until you say.</span>
        ${ask.side === 'them'
          ? `<span class="cam-ask-row">${state.data.opponent.filter((n) => !Object.values(state.data.battle.nicknames ?? {}).includes(n)).map((n) => `<button class="small" data-cam-nick="${esc(n)}">${esc(n)}</button>`).join('')}</span>
            <span class="cam-ask-row"><input data-key="cam-nick" list="cam-species" placeholder="Species" autocomplete="off"><datalist id="cam-species">${(state.meta?.species ?? []).map((sp) => `<option value="${esc(sp.name)}">`).join('')}</datalist><button class="small primary" data-cam-nick="">Set</button></span>`
          : `<span class="cam-ask-row">${teamIds().map(byId).map((p) => `<button class="small" data-cam-nick="${esc(p.id)}">${esc(displayName(p))}</button>`).join('')}</span>`}
      </div>`;
}

function cameraBox(ctx) {
  const { live, notes, ask, failed, auto } = state.camera;
  if (!live && !notes.length && !ask) return '';
  const head = `
      <div class="cam-head">
        <b>From the camera</b> <small class="${live ? 'cam-live' : 'muted'}">${live ? '● live' : 'camera off'}</small>
        <span class="step-end">
          ${!auto && notes.length ? '<button class="small" data-action="cam-log-all">Log all</button> <button class="small" data-action="cam-clear">Clear</button>' : ''}
          <button class="small ${auto ? 'on' : ''}" data-action="cam-auto" title="${auto ? 'Logging everything the camera reads as it comes in. Click to log by hand instead.' : 'Click to log everything the camera reads as it comes in'}">Auto-log: ${auto ? 'on' : 'off'}</button>
        </span>
      </div>`;
  const asking = nickAsk();
  if (auto) {
    const reading = notes.filter((n) => !n.final);
    return `
    <div class="cam">
      ${head}${asking}
      ${failed.length ? `<ul class="quick-preview cam-notes">${failed.map((f) => `<li class="err"><span>Couldn't log “${esc(f.text)}”: ${esc(f.err)}</span></li>`).join('')}</ul><button class="link" data-action="cam-dismiss">Dismiss</button>` : ''}
      ${reading.length ? `<p class="hint">Reading: ${reading.map((n) => esc(n.text)).join(', ')}…</p>` : ''}
    </div>`;
  }
  const mons = quickMons(ctx);
  const rows = notes.map((n) => {
    if (n.result) return `<li><span>Battle over: ${n.result === 'win' ? 'you won' : 'you lost'}</span><button class="small primary" data-cam-log="${n.id}">Save it</button><button class="x" data-cam-skip="${n.id}" title="Ignore">×</button></li>`;
    if (n.newBattle) return `<li><span>Next battle${n.opponent ? ` vs ${esc(n.opponent)}` : ''}</span><button class="small" data-cam-log="${n.id}">Start it</button><button class="x" data-cam-skip="${n.id}" title="Ignore">×</button></li>`;
    const done = alreadyDone(ctx, n.text);
    if (done) return `<li class="muted"><span>${esc(n.text.replace(/^(my|their) /, '').replace(/ (ko|in)$/, ''))}: ${done}</span><button class="x" data-cam-skip="${n.id}" title="Ignore">×</button></li>`;
    const c = parseClause(n.text, mons);
    const cls = c.error ? 'err' : c.kind === 'move' ? (c.by.startsWith('you:') ? 'you' : 'them') : !c.tag ? '' : c.tag.startsWith('you:') ? 'you' : 'them';
    return `<li class="${cls}">
      <span>${c.error ? esc(n.text) : describeClause(ctx, c)}${n.final ? '' : ' <small class="muted">still reading HP…</small>'}</span>
      <button class="small" data-cam-log="${n.id}">Log</button>
      <button class="x" data-cam-skip="${n.id}" title="Ignore">×</button>
    </li>`;
  }).join('');
  return `
    <div class="cam">
      ${head}${asking}
      ${rows ? `<ul class="quick-preview cam-notes">${rows}</ul>` : '<p class="hint">Nothing read yet. Moves show up here as the game shows them.</p>'}
    </div>`;
}

// HP left after one logged move (ours in real HP, theirs in %; "-40" = lost 40, blank = it wasn't hit).
function entryHpInput(el) {
  const b = state.data.battle;
  const e = b.log[Number(el.dataset.btEhp)];
  const tag = el.dataset.btEtag;
  if (!e) return;
  const raw = el.value.trim().toLowerCase();
  const before = e.dmg?.[tag] ? e.dmg[tag].left + e.dmg[tag].drop : hpOf(tag);
  const m = raw.match(/^(-)?(\d+(?:\.\d+)?)(%)?$/);
  if (!raw) {
    if (e.dmg?.[tag]) setEntryHp(b, e, tag, before);
  } else if (['ko', 'x'].includes(raw)) setEntryHp(b, e, tag, 0);
  else if (m) setEntryHp(b, e, tag, typedHp(battleCtx(), tag, { value: Number(m[2]), unit: m[3] ? 'pct' : null, drop: !!m[1] }, before));
  else return requestRender();
  markEdited();
  requestRender();
}

// Typed HP (ours in real HP, theirs in %) and max HP overrides.
function battleInput(el) {
  const b = state.data.battle;
  const d = el.dataset;
  const n = parseFloat(el.value);
  if (!Number.isFinite(n)) return requestRender();
  const ctx = battleCtx();
  if (d.btMaxhp) {
    const m = ctx.mine.find((x) => x.tag === d.btMaxhp);
    if (!m) return;
    if (n < 1 || Math.round(n) === statsFor(m.p).hp) delete b.maxHp[d.btMaxhp];
    else b.maxHp[d.btMaxhp] = Math.round(n);
  } else if (d.btHpraw) {
    const max = maxHpOf(ctx, d.btHpraw);
    setHp(b, d.btHpraw, round2((Math.max(0, Math.min(max, n)) / max) * 100));
  } else setHp(b, d.btHppct, Math.max(0, Math.min(100, Math.round(n))));
  markEdited();
  requestRender();
}

function undoBattle() {
  const prev = state.btHistory.pop();
  if (!prev) return toast('Nothing to undo');
  const { battle, opponent, activePlan } = JSON.parse(prev.full);
  state.data.battle = battle;
  state.data.opponent = opponent;
  state.data.team.activePlan = activePlan;
  state.btMenu = null;
  state.btBase = battleState();
  markEdited();
  requestRender();
}

function battleClick(t, e) {
  const b = state.data.battle;
  const d = t.dataset;
  if (b.editing && (d.battleStep || d.battleResult)) finishEdit(b);
  if (d.action === 'edit-turn') {
    const err = editTurn(b, Number(d.turn));
    if (err) {
      toast(err);
      return true;
    }
    state.btView = null;
  } else if (d.battleStep) {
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
  } else if (d.battlePlan !== undefined) {
    state.data.team.activePlan = Number(d.battlePlan);
    state.scope = 'lineup';
  } else if (d.battleLead !== undefined) {
    b.leads = b.leads.includes(d.battleLead) ? b.leads.filter((k) => k !== d.battleLead) : [...b.leads, d.battleLead].slice(-2);
    b.field.them = [];
  } else if (d.btHp) {
    if (!e?.detail) return true;
    setHp(b, d.btHp, hpAt(t, e.clientX));
  } else if (d.btAddOpen !== undefined) {
    state.btAdding = state.btAdding === d.btAddOpen ? null : d.btAddOpen;
    state.btAddText = '';
    requestRender();
    setTimeout(() => document.querySelector('[data-key="bt-add"]')?.focus(), 30);
    return true;
  } else if (d.btMove) {
    logMove(b, d.btBy, d.btMove);
  } else if (d.btPlan) {
    const e = planMove(b, d.btBy, d.btPlan);
    if (e && d.btPtarget && !e.target) e.target = d.btPtarget;
  } else if (d.btMega) {
    markMega(b, d.btMega);
    state.btMenu = null;
  } else if (d.btDone !== undefined) {
    if (b.log[Number(d.btDone)]?.planned) confirmEntry(b, b.log[Number(d.btDone)]);
  } else if (d.btShift !== undefined) {
    shiftEntry(b, Number(d.btShift), Number(d.btDir));
  } else if (d.action === 'plan-suggested') {
    if (!planSuggested(b)) return true;
  } else if (d.btTarget !== undefined) {
    const last = lastDone(b);
    if (last) last.target = d.btTarget || null;
  } else if (d.btUndo !== undefined) undoLog(b, Number(d.btUndo));
  else if (d.btEffect) b[d.btEffect] = b[d.btEffect] ? 0 : EFFECTS[d.btEffect][1];
  else if (d.btView) {
    const n = Number(d.btView);
    state.btView = n < b.turn || b.result ? n : null;
    if (b.step === 'play') {
      requestRender();
      return true;
    }
    b.step = 'play';
  } else if (d.btWeather) b.weather = b.weather?.kind === d.btWeather ? null : { kind: d.btWeather, turns: WEATHER_TURNS };
  else if (d.btTerrain) b.terrain = b.terrain?.kind === d.btTerrain ? null : { kind: d.btTerrain, turns: TERRAIN_TURNS };
  else if (d.btMenu !== undefined) {
    state.btMenu = state.btMenu === d.btMenu ? null : d.btMenu;
    requestRender();
    return true;
  } else if (d.btStatus) {
    if (b.status[d.btTag] === d.btStatus) delete b.status[d.btTag];
    else b.status[d.btTag] = d.btStatus;
    state.btMenu = null;
  } else if (d.action === 'end-turn') {
    endTurn(b);
  } else if (d.action === 'quick-log') {
    applyQuick();
    return true;
  } else if (d.action === 'undo-battle') {
    undoBattle();
    return true;
  } else if (d.btAct) {
    const { btSide: side, btKey: key } = d;
    const tag = `${side}:${key}`;
    const live = b.field[side].filter((k) => !b.fainted.includes(`${side}:${k}`));
    state.btMenu = null;
    if (d.btAct === 'in') {
      const err = sendIn(b, side, key);
      if (err) {
        toast(err);
        return true;
      }
    } else if (d.btAct === 'out') b.field[side] = live.filter((k) => k !== key);
    else if (d.btAct === 'faint') faint(b, tag);
    else if (d.btAct === 'revive') {
      b.fainted = b.fainted.filter((x) => x !== tag);
      delete b.hp[tag];
    }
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
    fetch('/api/capture/reset', { method: 'POST' }).then(pollCamera).catch(() => {});
  } else if (d.camLog !== undefined || d.action === 'cam-log-all') {
    logCamera(d.camLog !== undefined ? [Number(d.camLog)] : state.camera.notes.map((n) => n.id));
    return true;
  } else if (d.camSkip !== undefined || d.action === 'cam-clear') {
    cameraHandled(d.camSkip !== undefined ? [Number(d.camSkip)] : state.camera.notes.map((n) => n.id));
    requestRender();
    return true;
  } else if (d.action === 'cam-open') {
    // The camera page opened from here can be found again; one opened by hand can't (browsers keep tabs apart).
    if (!state.camera.live) cameraTab = window.open('/capture.html?start', 'vgc-camera');
    else if (cameraTab && !cameraTab.closed) cameraTab.focus();
    else toast('The camera is running in another tab or device');
    return true;
  } else if (d.action === 'cam-auto') {
    state.camera.auto = !state.camera.auto;
    localStorage.setItem('camera-auto', state.camera.auto ? 'on' : 'off');
    requestRender();
    pollCamera();
    return true;
  } else if (d.action === 'cam-dismiss') {
    state.camera.failed = [];
    requestRender();
    return true;
  } else if (d.camNick !== undefined) {
    nameNick(d.camNick || document.querySelector('[data-key="cam-nick"]')?.value.trim());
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
  q.recent = [...q.recent, pick.name].slice(-Math.min(8, Math.floor(pool.length / 3)));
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
  if (correct) {
    q.right++;
    q.streak++;
  } else {
    q.streak = 0;
  }
  const stats = quizStats();
  const st = (stats[toId(name)] ??= { seen: 0, right: 0, streak: 0 });
  st.seen++;
  if (correct) {
    st.right++;
    st.streak++;
  } else {
    st.streak = 0;
  }
  localStorage.setItem(QUIZ_KEY, JSON.stringify(stats));
}

function learnPage() {
  if (!state.meta) return '<div class="empty">Loading usage stats…</div>';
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
  const seg = (key, val, label) => `<button class="${q[key] === val ? 'on' : ''}" data-quiz-${key}="${val}">${label}</button>`;
  const reveal = a ? `
    <div class="quiz-result ${a.correct ? 'ok' : 'bad'}">
      <div class="quiz-verdict">${a.correct ? (a.close ? `Close enough: it's <b>${esc(s.name)}</b>` : 'Correct!') : `It's <b>${esc(s.name)}</b>${a.guess ? ` (you said ${esc(a.guess)})` : ''}`}</div>
      <div class="quiz-facts">
        <span class="opp-types">${s.types.map((t) => typeChip(t)).join('')}</span>
        <span class="muted">On ${s.usage}% of teams · #${state.meta.species.indexOf(s) + 1} most used</span>
        ${s.megas.filter((m) => m.pct >= 10).map((m) => `<span class="opp-mega">Mega ${m.pct}% · ${esc(m.ability)}</span>`).join('')}
        ${WEATHER_ABILITIES[s.abilities[0]?.name] ? `<span class="opp-weather">${WEATHER[WEATHER_ABILITIES[s.abilities[0].name]].icon} Sets ${WEATHER[WEATHER_ABILITIES[s.abilities[0].name]].label.toLowerCase()}</span>` : ''}
      </div>
      <ul class="opp-moves quiz-moves">${s.moves.slice(0, 4).map(metaMoveRow).join('')}</ul>
      <div class="opp-extra">${s.abilities[0] ? `${esc(s.abilities[0].name)} ${Math.round(s.abilities[0].pct)}%` : ''}${s.items[0] ? ` · ${esc(s.items[0].name)} ${Math.round(s.items[0].pct)}%` : ''}</div>
      <button class="primary" data-quiz-next>Next <kbd>Enter</kbd></button>
    </div>` : '';
  const ask = q.mode === 'choice'
    ? `<div class="quiz-options">${q.options.map((o, i) => {
        const state_ = !a ? '' : o === s ? 'right' : toId(o.name) === toId(a.guess) ? 'wrong' : 'dim';
        return `<button class="quiz-opt ${state_}" data-quiz-answer="${esc(o.name)}" ${a ? 'disabled' : ''}><kbd>${i + 1}</kbd> ${esc(o.name)}</button>`;
      }).join('')}</div>`
    : `<div class="quiz-type">
        <input data-key="quiz-input" value="${esc(a ? a.guess : q.typed ?? '')}" placeholder="Type its name and press Enter" autocomplete="off" spellcheck="false" ${a ? 'disabled' : ''}>
        ${a ? '' : '<button class="small" data-quiz-answer="">Show me</button>'}
      </div>`;
  return `
    <div class="page-head learn-head">
      <h2>Learn the meta</h2>
      <p class="muted">Name the Pokémon from its picture. Drawn from the most used Pokémon in Champions VGC; ones you miss come back more often.</p>
    </div>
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
        ${ask}
        ${reveal}
      </div>
    </section>
    ${trouble.length ? `
      <section class="card">
        <h3>Keep missing</h3>
        <div class="browse-grid">${trouble.map(({ p, st }) => `<div class="bmon static" title="${esc(p.name)}">${monImg(p)}<span>${esc(p.name)}</span><small>${st.right}/${st.seen}</small></div>`).join('')}</div>
        <p class="hint"><button class="small" data-action="reset-quiz">Reset progress</button></p>
      </section>` : ''}`;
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
      else if (info && info.cls !== 'status') attackTypes.add(effectiveMoveType(p, info));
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
      const t = info ? effectiveMoveType(p, info) : null;
      return `<li style="--c:${t ? TYPE_COLORS[t] : '#4a5263'}">${t ? typeIcon(t) : '<span class="ticon"></span>'}<span>${esc(m || '—')}</span></li>`;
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

function gamePlans() {
  const plans = state.data.team.plans;
  const editing = state.editPlans;
  const members = teamIds().map(byId);
  const options = (sel) => `<option value="">—</option>${members.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.nickname || p.species)}</option>`).join('')}`;

  const card = (plan, i) => {
    const out = members.filter((p) => !plan.slots.includes(p.id));
    const dupes = plan.slots.filter((id, k) => id && plan.slots.indexOf(id) !== k);
    if (editing) {
      return `
        <article class="plan-card editing">
          <input class="plan-title-input" data-root-path="team.plans.${i}.title" value="${esc(plan.title)}" placeholder="Scenario name">
          <input data-root-path="team.plans.${i}.when" value="${esc(plan.when)}" placeholder="When to use it (e.g. vs Fighting-heavy teams)">
          <div class="plan-edit-slots">
            ${plan.slots.map((id, k) => `<label>${k < 2 ? 'Lead' : 'Back'} ${k + 1}<select data-root-path="team.plans.${i}.slots.${k}">${options(id)}</select></label>`).join('')}
          </div>
          <textarea rows="2" data-root-path="team.plans.${i}.turn1" placeholder="Turn 1 plan">${esc(plan.turn1)}</textarea>
          <button class="danger small" data-del-plan="${i}">Delete scenario</button>
        </article>`;
    }
    const active = state.data.team.activePlan === i;
    return `
      <article class="plan-card ${active ? 'active' : ''}">
        <header>
          <div class="plan-title-row">
            <h4>${esc(plan.title || 'Untitled')}</h4>
            ${active ? '<span class="plan-badge on">Picked for this battle</span>' : ''}
          </div>
          ${plan.when ? `<p class="muted">${esc(plan.when)}</p>` : ''}
        </header>
        <div class="plan-lineup">
          <div class="plan-group"><small>Lead</small><div class="plan-pair">${planMon(plan.slots[0], 1)}${planMon(plan.slots[1], 2)}</div></div>
          <div class="plan-group"><small>Back</small><div class="plan-pair">${planMon(plan.slots[2], 3)}${planMon(plan.slots[3], 4)}</div></div>
        </div>
        ${dupes.length ? '<p class="warn">The same Pokémon is in two slots.</p>' : ''}
        ${holesBlock(plan)}
        ${out.length ? `<p class="plan-out muted">Sits out: ${out.map((p) => esc(p.nickname || p.species)).join(', ')}</p>` : ''}
      </article>`;
  };

  return `
    <div class="page-head sub">
      <h3>Game plans <span class="muted">which four to bring, in order</span></h3>
      <div class="tabs small">
        ${editing ? '<button data-action="add-plan">+ Add scenario</button>' : ''}
        <button class="${editing ? 'on' : ''}" data-action="toggle-plan-edit">${editing ? 'Done' : 'Edit'}</button>
      </div>
    </div>
    <div class="plan-grid">${plans.map(card).join('') || '<div class="card muted">No game plans yet. Click Edit to add one.</div>'}</div>
    ${editing ? '' : `<p class="hint">Pick one for a match on the <a data-page="battle">Battle page</a>, where they are ranked against the opponent and the turn 1 plan shows up.
      Weak to: attacking types that hit at least two of the four super-effectively and more of them than resist it.
      No answer to: among the ${META_THREATS} most used Pokémon, ones nothing in the four beats one-on-one with their usual set (hover for who they beat).</p>`}`;
}

const fitLegend = () => `<p class="hint">Best fit: each lineup is checked one-on-one against each of their Pokémon, using their usual Smogon set and your builds (damage, Speed, priority, Focus Sash, Intimidate, weather): who knocks out whom first. The icons show how it handles each one (hover for why): <span class="pt-key pt-strong">beats it, taking half or less</span> <span class="pt-key pt-answered">beats it</span> <span class="pt-key pt-tailwind">only with Tailwind</span> <span class="pt-key pt-open">nothing beats it</span>. Lead pairs also score against their two most likely leads. Ties go to the higher plan in the list.</p>`;

function fitBlock(fit, best) {
  const names = (status) => fit.rows.filter((r) => r.status === status).map((r) => esc(r.o.name));
  const open = names('open');
  const tw = names('tailwind');
  const trOpen = fit.trickRoom.length ? fit.rows.filter((r) => r.tr.status === 'open').map((r) => esc(r.o.name)) : null;
  return `
    <div class="plan-fit">
      <span class="fit-pos" title="Opponents a Pokémon in this lineup beats one-on-one">Beats ${fit.answered}/${fit.rows.length}</span>
      ${tw.length ? `<span class="fit-mid" title="Only beaten once Tailwind is up">Needs Tailwind: ${tw.join(', ')}</span>` : ''}
      ${open.length ? `<span class="fit-neg" title="Nothing in this lineup beats them one-on-one">Open: ${open.join(', ')}</span>` : ''}
      ${trOpen ? `<span class="${trOpen.length ? 'fit-neg' : 'fit-pos'}" title="${esc(nameList(fit.trickRoom.map((o) => o.name)))} usually set${fit.trickRoom.length > 1 ? '' : 's'} Trick Room, so each of theirs counts half as it goes under Trick Room">Trick Room: ${trOpen.length ? `open ${trOpen.join(', ')}` : 'beats all'}</span>` : ''}
      ${best ? '<span class="fit-best">Best fit</span>' : ''}
    </div>
    <div class="plan-threats">${fit.rows.map((r) => `<span class="pt pt-${r.status}" title="${esc(fitRowText(r))}"><img src="${r.o.sprite}" alt="${esc(r.o.name)}"></span>`).join('')}</div>`;
}

const fitWhy = (fit) => `
  <ul class="plan-why">${fit.rows.map((r) => `<li class="pt-${r.status}">${esc(fitRowText(r))}</li>`).join('')}</ul>
  ${fit.leads.length ? `<p class="plan-leads">${esc(fitLeadText(fit))}</p>` : ''}`;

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
  const prevMain = document.querySelector('main');
  const scrollMain = prevMain?.classList.contains(`page-${state.page}`) ? prevMain.scrollTop : 0;
  const innerScroll = [...document.querySelectorAll('[data-scroll-key]')].map((el) => [el.dataset.scrollKey, el.scrollTop]);

  syncHash();
  document.getElementById('app').innerHTML = `
    ${header()}
    <div class="layout">
      <aside class="sidebar">${sidebar()}</aside>
      <main class="page-${state.page}">${state.page === 'team' ? teamPage() : state.page === 'battle' ? battlePage() : state.page === 'learn' ? learnPage() : detail()}</main>
    </div>
    <datalist id="items">${[...new Set([...state.data.inventory.items, ...state.data.inventory.megaStones, ...ITEMS])].map((i) => `<option value="${esc(i)}">`).join('')}</datalist>`;

  document.querySelector('[data-key="add-species"]').value = addValue;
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
  if (el.dataset.key === 'bt-add') {
    state.btAddText = el.value;
    const picked = !e.inputType || e.inputType === 'insertReplacementText';
    if (picked && [...(el.list?.options ?? [])].some((opt) => opt.value === el.value)) addTypedMove(el.form);
    return;
  }
  if (el.dataset.key === 'bt-quick') {
    state.btQuick = el.value;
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
  if (!applyField(el)) return;
  if (el.dataset.type === 'number' || el.type === 'checkbox' || el.tagName === 'SELECT') requestRender();
  else renderSync();
});

document.addEventListener('mousemove', (e) => {
  const bar = e.target.closest?.('[data-bt-hp]');
  if (!bar) return;
  const v = hpAt(bar, e.clientX);
  bar.style.setProperty('--at', `${v}%`);
  bar.dataset.at = v ? `Set to ${v}%` : 'Fainted';
});

document.addEventListener('click', (e) => {
  if (state.btMenu && !e.target.closest('.fd-menu, [data-bt-menu]')) {
    state.btMenu = null;
    requestRender();
  }
});

document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.btHpraw || d.btHppct || d.btMaxhp) return battleInput(e.target);
  if (d.btEhp !== undefined) return entryHpInput(e.target);
  if (d.btEtarget !== undefined) {
    const entry = state.data.battle.log[Number(d.btEtarget)];
    if (entry) entry.target = e.target.value || null;
    markEdited();
    return requestRender();
  }
  if (e.target.dataset.path || e.target.dataset.rootPath) requestRender();
});

document.addEventListener('submit', (e) => {
  if (e.target.matches('[data-bt-add-form]')) {
    e.preventDefault();
    return addTypedMove(e.target);
  }
  const form = e.target.closest('[data-add-form]');
  if (!form) return;
  e.preventDefault();
  const species = form.species.value.trim();
  const status = form.status.value;
  form.species.value = '';
  addPokemon(species, status);
});

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-confirm], [data-team-toggle], [data-select], [data-page], [data-mode], [data-scope], [data-action], [data-pick-move], [data-choose-move], [data-picker-sort], [data-del-plan], [data-opp-add], [data-opp-remove], [data-opp-replace], [data-opp-type], [data-quiz-pool], [data-quiz-mode], [data-quiz-answer], [data-quiz-next], [data-battle-step], [data-battle-plan], [data-battle-lead], [data-bt-act], [data-bt-hp], [data-bt-add-open], [data-bt-menu], [data-bt-status], [data-bt-mega], [data-bt-weather], [data-bt-terrain], [data-bt-view], [data-bt-move], [data-bt-plan], [data-bt-done], [data-bt-shift], [data-bt-target], [data-bt-undo], [data-bt-effect], [data-battle-result], [data-cam-log], [data-cam-skip], [data-cam-nick], [data-cam-doubt], [data-cam-other]');
  if (!t) return;
  const p = selected();
  if (t.dataset.select || t.dataset.page || t.dataset.mode || t.dataset.action === 'toggle-mode') closePicker();

  if (battleClick(t, e) !== false) {
    // handled by the battle page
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
    state.editPlans = !state.editPlans;
  } else if (t.dataset.action === 'add-plan') {
    state.data.team.plans.push({ title: '', when: '', slots: teamIds().slice(0, 4).concat(['', '', '', '']).slice(0, 4), turn1: '' });
    markEdited();
  } else if (t.dataset.delPlan !== undefined) {
    const plan = state.data.team.plans[Number(t.dataset.delPlan)];
    if (!confirm(`Delete the "${plan.title || 'Untitled'}" scenario?`)) return;
    const i = Number(t.dataset.delPlan);
    const team = state.data.team;
    team.plans.splice(i, 1);
    if (team.activePlan === i) team.activePlan = null;
    else if (team.activePlan > i) team.activePlan--;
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
  } else if (t.dataset.quizNext !== undefined) {
    nextQuestion();
  } else if (t.dataset.action === 'reset-quiz') {
    if (!confirm('Reset your Learn progress?')) return;
    localStorage.removeItem(QUIZ_KEY);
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
  } else if (t.dataset.action === 'toggle-mode') {
    state.mode = state.mode === 'target' ? 'current' : 'target';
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
  const q = state.quiz;
  const typing = e.target.matches?.('input, textarea, select');
  if (e.target.dataset?.key === 'quiz-input' && e.key === 'Enter' && !q.answer) {
    e.preventDefault();
    answerQuiz(e.target.value.trim());
  } else if (typing) {
    return;
  } else if (e.key === 'Enter' && q.answer) {
    e.preventDefault();
    nextQuestion();
  } else if (q.mode === 'choice' && !q.answer && /^[1-4]$/.test(e.key) && q.options[Number(e.key) - 1]) {
    answerQuiz(q.options[Number(e.key) - 1].name);
  } else {
    return;
  }
  requestRender();
}

document.addEventListener('keydown', (e) => {
  if (e.target.dataset?.key === 'opp-add') return oppKey(e);
  const bd = e.target.dataset ?? {};
  if ((bd.btHpraw || bd.btHppct || bd.btMaxhp || bd.btEhp !== undefined) && e.key === 'Enter') return e.target.blur();
  if (bd.key === 'cam-nick' && e.key === 'Enter') {
    e.preventDefault();
    return nameNick(e.target.value.trim());
  }
  if (state.page === 'battle' && e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.target.matches?.('input, textarea, select')) {
    e.preventDefault();
    return undoBattle();
  }
  if (e.key === '/' && !e.target.matches?.('input, textarea, select') && document.querySelector('[data-key="bt-quick"]')) {
    e.preventDefault();
    return document.querySelector('[data-key="bt-quick"]').focus();
  }
  if (bd.key === 'bt-quick' && (e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Enter') return applyQuick();
    state.btQuick = '';
    return requestRender();
  }
  if (e.target.dataset?.key === 'bt-add' && e.key === 'Escape') {
    state.btAdding = null;
    return requestRender();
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
