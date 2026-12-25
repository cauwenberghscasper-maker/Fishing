// POWER, LUCK and the New Tide: what stays when everything else starts over. Pure rules on the profile.
// The tide level, luck level and trophy marks are kept in counters.js (profile.stacks "_tide", "_luck", ...).
import { getCount, setCount } from './counters.js';
import { itemOf, variantOf } from './rules.js';

// ---------------------------------------------------------------- trophies: each one adds ×0.25 to the power
const species = (p) => Object.keys(p.fishdex ?? {}).length;
export const TROPHIES = [
  { id: 'chain3', name: 'Triple', icon: 'chain', goal: 3, now: (p) => getCount(p, 'best') },
  { id: 'species5', name: '5 kinds', icon: 'fish', goal: 5, now: species },
  { id: 'big', name: 'Big one', icon: 'size', goal: 2, now: (p) => getCount(p, 'size') },
  { id: 'chain4', name: 'Chain of 4', icon: 'chain', goal: 4, now: (p) => getCount(p, 'best') },
  { id: 'species12', name: '12 kinds', icon: 'fish', goal: 12, now: species },
  { id: 'mut10', name: '×10 fish', icon: 'gem', goal: 10, now: (p) => getCount(p, 'mut') },
  { id: 'giant', name: 'Giant', icon: 'size', goal: 5, now: (p) => getCount(p, 'size') },
  { id: 'chain5', name: 'Chain of 5', icon: 'chain', goal: 5, now: (p) => getCount(p, 'best') },
  { id: 'haul1m', name: '1M haul', icon: 'coin', goal: 1e6, now: (p) => getCount(p, 'bestpay') },
  { id: 'species22', name: '22 kinds', icon: 'fish', goal: 22, now: species },
  { id: 'monster', name: 'Sea monster', icon: 'monster', goal: 1, now: (p) => getCount(p, 'monster') },
  { id: 'haul1b', name: '1B haul', icon: 'coin', goal: 1e9, now: (p) => getCount(p, 'bestpay') },
  { id: 'mut100', name: '×100 fish', icon: 'gem', goal: 100, now: (p) => getCount(p, 'mut') },
  { id: 'colossal', name: 'Colossal', icon: 'size', goal: 25, now: (p) => getCount(p, 'size') },
  { id: 'species33', name: 'Every kind', icon: 'fish', goal: 33, now: species },
];
export const trophyState = (profile) => TROPHIES.map((t) => ({ ...t, have: Math.min(t.goal, t.now(profile)), done: t.now(profile) >= t.goal }));
export const trophyCount = (profile) => TROPHIES.filter((t) => t.now(profile) >= t.goal).length;
/** Each trophy adds a quarter (it was a whole ×1 until 25 Dec: gold came in far too fast). */
export const trophyMult = (profile) => 1 + trophyCount(profile) * 0.25;

// ---------------------------------------------------------------- New Tide
export const tideLevel = (profile) => getCount(profile, 'tide');
const table = (data) => data.economy?.tides ?? { mults: [1, 5, 40], prices: [1e6, 1e9], growMult: 10, growPrice: 1500 };
export function tideMult(data, level) {
  const t = table(data), last = t.mults.length - 1;
  return level <= last ? t.mults[level] : t.mults[last] * Math.pow(t.growMult, level - last);
}
export function tidePrice(data, level) {
  const t = table(data), last = t.prices.length - 1;
  return level <= last ? t.prices[level] : t.prices[last] * Math.pow(t.growPrice, level - last);
}
/** Whole number: the tide's multiplier x (1 + trophies). */
export const powerOf = (data, profile) => tideMult(data, tideLevel(profile)) * trophyMult(profile);

export function tideState(data, profile) {
  const level = tideLevel(profile), price = tidePrice(data, level);
  return { level, price, mult: tideMult(data, level), next: tideMult(data, level + 1), ready: profile.coins >= price, share: Math.min(1, profile.coins / price) };
}

/** Start over with coins and gear; the logbook, trophies, land and buildings stay. */
export function riseTide(data, profile) {
  const t = tideState(data, profile);
  if (!t.ready) return null;
  const start = data.economy?.start ?? {};
  profile.coins = start.coins ?? 15;
  const starter = (group) => Object.entries(data.items?.[group] ?? {}).filter(([, i]) => i.cost === 0).map(([id]) => id);
  for (const group of Object.keys(profile.owned)) profile.owned[group] = starter(group);
  profile.gear = { ...profile.gear, hook: starter('hooks')[0], ...start.gear, leader: null, lure: null };
  for (const k of Object.keys(profile.stacks ?? {})) if (!k.startsWith('_')) delete profile.stacks[k];
  setCount(profile, 'luck', 0);
  setCount(profile, 'tide', t.level + 1);
  return { level: t.level + 1, mult: t.next };
}

// ---------------------------------------------------------------- luck
export function luckLadder(data, profile) {
  const def = data.economy?.luck ?? { base: 400, growth: 5, step: 0.25, tiers: 12 };
  const tier = getCount(profile, 'luck');
  const max = tier >= def.tiers;
  return { tier, max, cost: max ? null : Math.round(def.base * Math.pow(def.growth, tier)), step: def.step };
}
export function luckOf(data, profile, tier = getCount(profile, 'luck')) {
  const hook = itemOf(data, 'hook', profile.gear?.hook)?.stats?.luck ?? 1;
  return Math.round(hook * (1 + tier * (data.economy?.luck?.step ?? 0.25)) * 100) / 100;
}

// ---------------------------------------------------------------- multipliers of one fish
export const variantMult = (data, id) => (!id || id === 'basic' ? 1 : variantOf(data, id).valueMult ?? 1);
export const sizeMult = (data, size) => data.predation?.chain?.sizes?.[size]?.mult ?? { big: 2, giant: 5, colossal: 25 }[size] ?? 1;

/** Every multiplier on a line of fish, in the order they slam in. fishing/rarity.js builds the same list. */
export function factorsOf(data, profile, fish, chainMult = 1) {
  const out = [];
  if (chainMult > 1) out.push({ kind: 'chain', id: String(fish.length), mult: chainMult });
  if (data.fish?.[fish.at(-1)?.fishId]?.tier === 'monster') out.push({ kind: 'monster', id: fish.at(-1).fishId, mult: data.predation?.chain?.monsterMult ?? 10 });
  for (const f of fish) { const m = variantMult(data, f.variant); if (m > 1) out.push({ kind: 'mutation', id: f.variant, mult: m }); }
  for (const f of fish) { const m = sizeMult(data, f.size); if (m > 1) out.push({ kind: 'size', id: f.size, mult: m }); }
  const power = powerOf(data, profile);
  if (power > 1) out.push({ kind: 'power', id: 'tide', mult: power });
  return out;
}
export const productOf = (factors) => factors.reduce((a, f) => a * f.mult, 1);

/** Marks for the trophies. Called once per haul. */
export function markHaul(data, profile, haul) {
  const up = (key, v) => { if (v > getCount(profile, key)) setCount(profile, key, v); };
  up('best', haul.count);
  up('bestpay', Math.min(haul.total, 1e15));
  for (const f of haul.fish) {
    up('mut', variantMult(data, f.variant));
    up('size', sizeMult(data, f.size));
    if (['monster', 'boss'].includes(data.fish?.[f.fishId]?.tier)) up('monster', 1);
  }
}
