// Big numbers, honestly: what a line of fish is worth (every factor listed, their product exact), how
// rare each fish was (the chance it was really rolled with), and how big a show it gets. Pure, no
// three.js. Tuning: predation.json "chain.sizes" and "chain.show"; mutation multipliers, power and luck
// come from state.economy (ui agent), with safe fallbacks until it has them.
import { chainConfig } from './balance.js';
import { TIER_RANK, fishInfo } from './fishData.js';
import { variantTable } from './variants.js';

const num = (v, fallback) => (Number.isFinite(v) && v > 0 ? v : fallback);
const call = (state, name, ...args) => { try { return state.economy?.[name]?.(...args); } catch { return undefined; } };

export const luckOf = (state) => num(call(state, 'luck'), 1);
export const powerOf = (state) => num(call(state, 'power'), 1);
export const variantMult = (state, id) => (!id || id === 'basic' ? 1 : num(call(state, 'variantMult', id), num(variantTable(state)[id]?.valueMult, 1)));
export const sizeMult = (state, size) => (!size || size === 'normal' ? 1 : num(call(state, 'sizeMult', size), chainConfig(state).sizes[size]?.mult ?? 1));

/** The plain value of one fish: no mutation, no size, no chain. */
export function plainValue(state, roll) {
  const v = call(state, 'fishValue', roll);
  if (Number.isFinite(v)) return Math.max(1, Math.round(v));
  const f = state.data?.fish?.[roll.fishId];
  const [lo, hi] = f?.weight || [0, 1];
  const t = hi > lo ? Math.max(0, Math.min(1, (roll.weight - lo) / (hi - lo))) : 0.5;
  return Math.max(1, Math.round((f?.baseValue ?? 5) * (0.8 + 0.4 * t)));
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
/** 1234567 -> 1.23M. */
export function formatNumber(state, n) {
  const own = call(state, 'format', n);
  if (own !== undefined && own !== null) return String(own);
  if (n < 1000) return String(Math.round(n));
  const e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3 + 1e-9));
  const v = n / Math.pow(1000, e);
  return `${v >= 100 ? Math.floor(v) : (Math.floor(v * (v >= 10 ? 10 : 100)) / (v >= 10 ? 10 : 100))}${SUFFIX[e]}`;
}

/** Roll a size class. boost: far casts, seasons. Returns { size, chance } with the true chance. */
export function rollSize(state, boost = 1, rng = Math.random) {
  const sizes = Object.entries(chainConfig(state).sizes).filter(([id]) => id !== 'normal');
  const luck = luckOf(state) * boost;
  const chances = sizes.map(([id, s]) => [id, Math.min(s.max ?? 0.5, luck / s.oneIn)]);
  let r = rng(), rest = 1;
  for (const [id, p] of chances.reverse()) {      // the rarest first
    if (r < p) return { size: id, chance: p };
    r -= p; rest -= p;
  }
  return { size: 'normal', chance: Math.max(0.05, rest) };
}
export const sizeScale = (state, size) => chainConfig(state).sizes[size]?.scale ?? 1;

/** N of "1 in N": species x mutation x size, each with the chance it was rolled with. */
export function oddsOf(chances) {
  const p = chances.reduce((a, c) => a * (c > 0 && c <= 1 ? c : 1), 1);
  const n = 1 / p;
  if (n < 1.5) return 1;
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));   // two honest digits
  return Math.round(n / step) * step;
}

/**
 * What the line is worth. fish: [{ fishId, variant, size, value }] smallest first.
 * total is exactly base x every factor.
 */
export function worth(state, fish, chainMult) {
  const cfg = chainConfig(state);
  const base = fish.reduce((s, f) => s + f.value, 0);
  const factors = [];
  if (chainMult > 1) factors.push({ kind: 'chain', id: String(fish.length), mult: chainMult });
  const last = fish[fish.length - 1];
  if (last && fishInfo(state, last.fishId).tier === 'monster') factors.push({ kind: 'monster', id: last.fishId, mult: cfg.monsterMult });
  for (const f of fish) { const m = variantMult(state, f.variant); if (m > 1) factors.push({ kind: 'mutation', id: f.variant, mult: m }); }
  for (const f of fish) { const m = sizeMult(state, f.size); if (m > 1) factors.push({ kind: 'size', id: f.size, mult: m }); }
  for (const f of fish) if (f.hold > 1) factors.push({ kind: 'hold', id: 'hold', mult: f.hold });      // the line held in the perfect zone
  for (const f of fish) if (f.skill > 1) factors.push({ kind: 'skill', id: 'skill', mult: f.skill });   // mini-games won with this fish on the line
  const thrill = factors.reduce((p, f) => p * f.mult, 1);
  const power = powerOf(state);
  if (power > 1) factors.push({ kind: 'power', id: 'tide', mult: power });
  return { base, factors, thrill, total: Math.round(base * thrill * power) };
}

/** 0 quick pop .. 4 the sky turns. */
export function showLevel(state, fish, thrill) {
  const s = chainConfig(state).show;
  let level = s.thrill.filter((t) => thrill >= t).length;
  level = Math.max(level, s.count[Math.min(fish.length, s.count.length) - 1]);
  for (const f of fish) level = Math.max(level, glowLevel(state, f));
  return Math.min(4, level);
}

/** How brightly one fish glows under the water before you know what it is. */
export function glowLevel(state, { fishId, variant, size }) {
  const s = chainConfig(state).show;
  const tier = fishInfo(state, fishId).tier;
  const own = variantMult(state, variant) * sizeMult(state, size);
  return Math.min(4, Math.max(s.own.filter((t) => own >= t).length, tier === 'monster' ? 4 : (TIER_RANK[tier] ?? 0) >= 4 ? 3 : (TIER_RANK[tier] ?? 0) >= 3 ? 1 : 0));
}

/** The fish the show is about: the brightest one, and of those the rarest. */
export function star(state, fish) {
  const rank = (f) => glowLevel(state, f) * 1e12 + f.odds;
  return fish.reduce((best, f) => (rank(f) >= rank(best) ? f : best), fish[0]);
}
