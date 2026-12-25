// Pure rules of the chain: no three.js, no DOM, so the simulator (sim/chain-sim.mjs) runs the same
// code as the game. Every number lives in public/data/predation.json "chain".
import { takesAt } from './offshore.js';
import { fishInfo, rosterFor, timeAllows } from './fishData.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, k) => a + (b - a) * k;

// Only used when predation.json could not be read: enough to keep the game playable.
const FALLBACK = {
  links: [
    { mult: 1, secs: 3.6, calm: 0.28, hot: 0.85, snap: 1.6, every: [2.4, 3.6], tell: 0.75, special: 0, extras: 0 },
    { mult: 2, secs: 5.4, calm: 0.36, hot: 1.3, snap: 1, every: [2, 3.1], tell: 0.62, special: 0.3, extras: 0 },
  ],
  monsterMult: 10,
  skill: { good: 1.5, perfect: 2 },
  sizes: { normal: { scale: 1, mult: 1 }, big: { oneIn: 9, scale: 1.4, mult: 2 }, giant: { oneIn: 70, scale: 2, mult: 5 }, colossal: { oneIn: 2500, scale: 3.2, mult: 25 } },
  show: { thrill: [10, 200, 2000, 100000], own: [5, 20, 100, 1000], count: [0, 0, 1, 2, 3], seconds: [1.55, 1.85, 2.2, 2.8, 4.2], again: 0.6 },
  gear: { rod: 0.45, line: 0.35, reel: 0.2, rate: 0.75, secs: 0.55, snap: 0.5 },
  startLevel: {},
  underRated: { power: 0.3, max: 2 },
  choice: { seconds: 3.2, introSeconds: 6 },
  save: { minCount: 2, timeout: 12, heldTimeout: 120, tension: 0.5 },
  consolation: { share: 0.25, min: 2 },
  next: { grow: [1.22, 1.7, 3.2], tiers: [] },
  bite: { seconds: [2, 3.4], first: 1.2, summon: [3.5, 5.5], hookWindow: 0.9, tiers: { common: 100, uncommon: 42, rare: 14, epic: 5, big: 3, legendary: 1, monster: 0 }, monsterAtRating: 4 },
  intro: { firstFish: 'glasswing_sardine', second: ['signalflag_tuna'], tease: { after: 30, latest: 70, fish: 'mossneck', seconds: 3.4 } },
};

export function chainConfig(state) {
  const c = state.data?.predation?.chain || {};
  const out = { ...FALLBACK, ...c };
  for (const k of ['gear', 'underRated', 'choice', 'save', 'consolation', 'next', 'bite', 'intro', 'show', 'skill']) out[k] = { ...FALLBACK[k], ...c[k] };
  return out;
}

export const maxLinks = (cfg) => cfg.links.length;
export const multFor = (cfg, count) => cfg.links[clamp(count, 1, cfg.links.length) - 1].mult;

/** How long a fish of size 0..1 looks (big, giant and colossal scale it up: rarity.js). */
export const DISPLAY_SCALE = 1.5;
export function sizeLook(u) {
  return 0.72 + 0.56 * Math.max(0, Math.min(1, u));
}
export const lengthOf = (behaviour, u) => (behaviour?.length || 0.8) * DISPLAY_SCALE * sizeLook(u);

/** The size a species needs to reach `length`, or null when it never gets that big. */
export function sizeFor(behaviour, length) {
  if (lengthOf(behaviour, 0) >= length) return 0;
  const u = (length / ((behaviour?.length || 0.8) * DISPLAY_SCALE) - 0.72) / 0.56;
  return u > 1 ? null : u;
}

/** The player's tackle as one number: 1 = the starter set. */
export function gripOf(cfg, gear = {}) {
  const g = cfg.gear;
  return Math.max(0.5, (gear.rodPower || 1) * g.rod + (gear.lineStrength || 1) * g.line + (gear.reelSpeed || 1) * g.reel);
}

/** Which row of the table a fight uses: the link, or deeper for a big first fish. Never goes back. */
export function levelFor(cfg, tier, count, previous = 0) {
  return clamp(Math.max(count, cfg.startLevel[tier] || 1, previous ? previous + 1 : 1), 1, cfg.links.length);
}

/** The numbers of one fight, with the player's tackle worked in. */
export function tuneFight(cfg, { level, info, gear }) {
  const row = cfg.links[clamp(level, 1, cfg.links.length) - 1];
  let grip = gripOf(cfg, gear);
  const need = info?.minRating || 0, have = Math.max(1, gear?.rating || 1);
  if (need > have) grip /= Math.min(cfg.underRated.max, Math.pow(need / have, cfg.underRated.power));
  const rate = Math.pow(grip, cfg.gear.rate);
  return {
    level,
    grip,
    secs: row.secs / Math.pow(grip, cfg.gear.secs),
    calm: row.calm / rate,
    hot: row.hot / rate,
    zone: row.zone || [0.56, 0.81],                               // the perfect stretch of the ring
    hold: (row.hold || 3.5) * Math.pow(grip, cfg.gear.rate * 0.5),  // seconds from its start to its end while you pull
    snap: row.snap * Math.pow(grip, cfg.gear.snap),
    every: row.every,
    tell: row.tell,
    special: row.special,
    extras: row.extras,
  };
}

function eats(food, hunter, preyId) {
  const list = food[hunter]?.eats;
  return Boolean(list) && (list.includes('*') || list.includes(preyId));
}

/**
 * The next, bigger fish. prey: { id, length } (natural length, without its size class). Returns
 * { id, sizeU, length, tier, chance } or null when the prey is the biggest thing in this sea. Species already on the line are avoided when possible.
 */
export function pickHunter(state, { prey, link, used = [], hour = 12, out = 99, rng = Math.random }) {
  const cfg = chainConfig(state);
  const food = state.data?.predation?.food || {};
  const [min, ideal, max] = cfg.next.grow;
  const tiers = cfg.next.tiers[clamp(link, 1, cfg.next.tiers.length) - 1] || {};
  const all = [];
  for (const id of rosterFor(state, state.world.islandId)) {
    if (!eats(food, id, prey.id)) continue;
    const info = fishInfo(state, id);
    if (!info.behaviour || !takesAt(info, out)) continue;
    const grown = sizeFor(info.behaviour, prey.length * min);
    const least = grown ?? sizeFor(info.behaviour, prey.length * 1.03);
    if (least === null) continue;
    // Somewhere between "just big enough" and the ideal, never a tiny one of a huge kind.
    const best = sizeFor(info.behaviour, prey.length * ideal) ?? 1;
    const u = clamp(lerp(least, Math.max(least, best), rng()), least, 1);
    const length = lengthOf(info.behaviour, u);
    const ratio = length / prey.length;
    all.push({
      id, tier: info.tier, sizeU: u, length, ratio,
      roomy: grown !== null,
      awake: timeAllows(info.time, hour),
      fresh: !used.includes(id),
      weight: (food[id].weight ?? 1) * (tiers[info.tier] || 0) / (1 + Math.abs(ratio - ideal)),
    });
  }
  // No dead ends: before the last link, never a fish that nothing in this water is big enough to swallow.
  if (link < cfg.links.length) {
    const roster = rosterFor(state, state.world.islandId).map((id) => fishInfo(state, id)).filter((i) => i.behaviour && takesAt(i, out));
    const alive = all.filter((c) => roster.some((i) => eats(food, i.id, c.id) && sizeFor(i.behaviour, c.length * 1.03) !== null));
    if (alive.length) all.splice(0, all.length, ...alive);
  }
  // Relax one wish at a time: there is always something bigger until the sea runs out.
  const rules = [
    (c) => c.weight > 0 && c.awake && c.fresh && c.roomy && c.ratio <= max,
    (c) => c.weight > 0 && c.fresh && c.roomy,
    (c) => c.weight > 0 && c.fresh,
    (c) => c.fresh && c.tier !== 'monster',
    (c) => c.fresh,
    () => true,
  ];
  for (const ok of rules) {
    const list = all.filter(ok);
    if (!list.length) continue;
    const sum = list.reduce((s, c) => s + (c.weight || 0.1), 0);
    let r = rng() * sum;
    const got = list.find((c) => (r -= c.weight || 0.1) <= 0) || list[list.length - 1];
    return { ...got, chance: (got.weight || 0.1) / sum };
  }
  return null;
}

/** What the player gets when a chain is lost: a part of the plain value of its fish, no multipliers. */
export function consolationFor(cfg, plainValue) {
  return Math.max(cfg.consolation.min, Math.round((plainValue || 0) * cfg.consolation.share));
}
