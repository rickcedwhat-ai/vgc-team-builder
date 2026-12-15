// Index the same move facts used for opponent sets. Usage belongs to a particular
// species, so don't carry it over to a move on our own roster.
export function moveFacts(species) {
  const moves = new Map();
  for (const s of species) {
    for (const m of s.moves ?? []) {
      if (moves.has(m.name)) continue;
      moves.set(m.name, {
        name: m.name, type: m.type, cls: m.cat.toLowerCase(), power: m.power ?? null,
        priority: m.priority ?? 0, spread: !!m.spread, ally: !!m.ally, hits: m.hits,
      });
    }
  }
  // Not every roster move makes the monthly top-eight usage lists.
  for (const [name, type, cls, power, priority = 0] of [
    ['Lash Out', 'Dark', 'physical', 75], ['Meteor Mash', 'Steel', 'physical', 90],
    ['Spicy Extract', 'Grass', 'status', null], ['Endeavor', 'Normal', 'physical', null],
    ['Tailwind', 'Flying', 'status', null], ['Protect', 'Normal', 'status', null, 4],
    ['Helping Hand', 'Normal', 'status', null, 5], ['Yawn', 'Normal', 'status', null],
    ['Roar', 'Normal', 'status', null, -6], ['Reflect', 'Psychic', 'status', null],
  ]) {
    if (!moves.has(name)) moves.set(name, { name, type, cls, power, priority, spread: false, ally: false });
  }
  return moves;
}
