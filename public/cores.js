// Common opponent pairs and short "vs this core" advice for the Battle pick step (pure; no DOM).

/**
 * Curated, not mined from battle history (some cores go unlogged).
 * `all`: every name must be on their six. `any`: at least one of these as well (for flex partners).
 * `leadMatch` on a result: two of the core's names are among the leads passed in.
 */
export const CORES = [
  {
    id: 'incin-rilla',
    all: ['Incineroar', 'Rillaboom'],
    label: 'Double Fake Out',
    about: 'Both carry Fake Out, Incineroar Intimidates, Rillaboom sets Grassy Terrain. Slow, bulky, punishes passive leads.',
    tip: 'Protect the Tailwind setter turn 1, then set Tailwind. Fire and Mega Chomp Z Flamethrower hit Rillaboom; Waterfall and Heat Wave hit Incineroar. Gholdengo resists Grass, but Incineroar Knock Off / Dark hits it hard.',
  },
  {
    id: 'whim-chomp',
    all: ['Whimsicott', 'Garchomp'],
    label: 'Tailwind + Chomp',
    about: 'Prankster Tailwind, then Garchomp attacks behind it (Rock Slide / Earthquake / Dragon moves).',
    tip: 'Knock out Whimsicott before Tailwind is worth it, or Intimidate Garchomp. Ice Fang Gyarados and Sylveon Hyper Voice answer Garchomp; keep Protect for Rock Slide and Earthquake.',
  },
  {
    id: 'rain-arch',
    all: ['Pelipper', 'Archaludon'],
    label: 'Rain + Electro Shot',
    about: 'Pelipper\'s Drizzle makes Archaludon\'s Electro Shot fire the same turn, with Hurricane that never misses.',
    tip: 'Rain powers up Water and Electric Shot. Heat Wave is weakened in rain, so go Garchomp Draco / Power Gem or Earth Power into Archaludon, and take Pelipper out early. Do not lead Gyarados into Electro Shot.',
  },
  {
    id: 'sun-chari-venu',
    all: ['Charizard', 'Venusaur'],
    label: 'Sun',
    about: 'Charizard (Mega Y) or Torkoal-style sun boosts Fire; Venusaur gets Chlorophyll speed and Solar Beam.',
    tip: 'Water (Gyarados Waterfall) is weakened in sun. Garchomp Power Gem / Rock Slide hit Charizard, Fire and Ice Fang hit Venusaur. Remove the sun setter first.',
  },
  {
    id: 'tr-indeedee',
    all: ['Indeedee-F'],
    any: ['Armarouge', 'Hatterene'],
    label: 'Psychic Terrain / Trick Room',
    about: 'Indeedee-F sets Psychic Terrain (blocks priority at grounded targets); Armarouge or Hatterene hit hard, often under Trick Room.',
    tip: 'Fake Out and priority into grounded targets fail in Psychic Terrain. Pressure the setter early, Gyarados Lash Out and Dark types beat Psychic, and Anti-TR chips apply if Trick Room goes up.',
  },
  {
    id: 'kingambit-sneasler',
    all: ['Kingambit', 'Sneasler'],
    label: 'Fighting + Dark',
    about: 'Sneasler (Fake Out, Close Combat, Dire Claw) and Kingambit (Sucker Punch, Kowtow Cleave) are physical pressure.',
    tip: 'Gholdengo is immune to Fighting, weak to Dark. Flamethrower beats Kingambit, Hyper Voice handles Sneasler, and Intimidate in front blunts both.',
  },
];

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Cores matched by their team, those whose members are also their leads first.
 * @param {string[]} opponent species names on their six (or seen so far)
 * @param {string[]} [leads] their likely/known leads
 */
export function matchCores(opponent, leads = [], cores = CORES) {
  const have = new Set((opponent || []).map(norm));
  const leadSet = new Set((leads || []).map(norm));
  return cores
    .filter((c) => c.all.every((n) => have.has(norm(n))) && (!c.any || c.any.some((n) => have.has(norm(n)))))
    .map((c) => {
      const names = [...c.all, ...(c.any || []).filter((n) => have.has(norm(n)))];
      return { ...c, names, leadMatch: names.filter((n) => leadSet.has(norm(n))).length >= 2 };
    })
    .sort((a, b) => Number(b.leadMatch) - Number(a.leadMatch));
}
