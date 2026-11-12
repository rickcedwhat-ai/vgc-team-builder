// Who a nickname of theirs is, from what the camera saw it do. Pure; tested in test/nicknames.test.mjs.
import { effectiveness } from './battle.js';

// A move outside a species' usage list is unlikely, not impossible (the lists only hold its common moves).
const RARE_MOVE = 0.5;
// How much likelier another species has to be before a guess changes.
const SWITCH = Math.log(5);

// clues: [{ species } (its Mega Stone or Mega Evolution named it), { move }, { ability }, { eff: 'super' | 'extremely' | 'not', type }].
// candidates: [{ name, forms: [[types]…] (base and Megas), abilities: [names], moves: [{ name, pct }], usage }].
// The candidates that fit every clue, likeliest first: [{ name, score }].
export function nickOdds(clues, candidates) {
  return candidates
    .map((c) => {
      let score = Math.log((c.usage ?? 0) + 1) / 10;
      for (const k of clues) {
        if (k.species) {
          if (k.species !== c.name) return null;
          score += 100;
        }
        if (k.move) score += Math.log(Math.max(c.moves.find((m) => m.name === k.move)?.pct ?? 0, RARE_MOVE) / 100);
        if (k.ability && c.abilities.length && !c.abilities.includes(k.ability)) return null;
        if (k.eff) {
          const fits = c.forms.some((types) => [undefined, ...c.abilities].some((a) => {
            const x = effectiveness(k.type, types, a);
            return k.eff === 'extremely' ? x >= 4 : k.eff === 'super' ? x > 1 && x < 4 : x > 0 && x < 1;
          }));
          if (!fits) return null;
        }
      }
      return { name: c.name, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
}

// The name to go with: the current guess while it still fits and nothing is much likelier, else the likeliest.
export function pickNick(odds, current) {
  if (!odds.length) return null;
  const now = odds.find((o) => o.name === current);
  return now && odds[0].score - now.score < SWITCH ? now.name : odds[0].name;
}
