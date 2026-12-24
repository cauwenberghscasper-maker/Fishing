// The first 30 minutes without a screen: node src/economy/sim/first30.mjs [players]
// Real prices, real rules (rules.js, advice.js) and the chain table of public/data/predation.json; the
// player is a model: casts, fights, sometimes leaves the fish out, buys the cheapest useful thing.
// Prints when the first upgrade comes, coins per minute and how long the player waits for something new.
import { readFileSync } from 'node:fs';
import { deriveGear, priceOf, incomeRates, hireCost, crewSlots, rollWeight, sizeClassFor, rollVariant, groupOf } from '../rules.js';
import { nextUpgrade, nextBuild } from '../advice.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../../public/data/${f}.json`, import.meta.url)));
const data = { fish: load('fish'), items: load('items'), economy: load('economy'), variants: load('variants'), islands: load('islands') };
const chain = load('predation').chain ?? {};
const LINKS = chain.links ?? [{ mult: 1, secs: 3.6 }, { mult: 2, secs: 5.4 }, { mult: 4, secs: 7.5 }, { mult: 8, secs: 9.5 }, { mult: 16, secs: 12 }];
const FIRST = chain.bite?.tiers ?? { common: 100, uncommon: 42, rare: 14, epic: 5, big: 3, legendary: 1 };
const NEXT = chain.next?.tiers ?? [null, { common: 2, uncommon: 6, rare: 1 }, { uncommon: 2, rare: 6, epic: 1 }, { rare: 2, epic: 5, big: 5, legendary: 0.4 }, { epic: 1, big: 2, legendary: 1, monster: 6 }];
const G = chain.gear ?? { rod: 0.45, line: 0.35, reel: 0.2, secs: 0.55 };
// An ordinary player: chance to land link n with starter gear, and how often they dare to go on.
const LAND = [0.98, 0.9, 0.74, 0.55, 0.32];
const DARE = [0.72, 0.5, 0.36, 0.3];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function newPlayer() {
  const s = data.economy.start;
  return {
    coins: s.coins, gear: { hook: 'bent_pin', sinker: 'pebble_sinker', float: 'cork_float', leader: null, lure: null, ...s.gear },
    owned: { rods: [s.gear.rod], reels: [s.gear.reel], lines: [s.gear.line], hooks: ['bent_pin'], tools: [], baits: ['breadcrust'] },
    stacks: {}, condition: {}, fishdex: {}, workers: [], market: { saturation: {} }, unlockedIslands: ['driftwood_cove'],
    island: { plots: [...s.island.plots], piers: [], boat: 'rowboat', buildings: { ...s.island.buildings } },
  };
}

function pickFish(tiers, r) {
  const list = Object.entries(data.fish).filter(([, f]) => tiers?.[f.tier] && f.island === 'driftwood_cove').map(([id, f]) => [id, tiers[f.tier] / Object.values(data.fish).filter((x) => x.tier === f.tier).length]);
  let x = r() * list.reduce((a, [, w]) => a + w, 0);
  for (const [id, w] of list) if ((x -= w) <= 0) return id;
  return list[0][0];
}

export function play(seed, minutes = 30) {
  const r = rng(seed);
  const p = newPlayer();
  const log = [], chains = [0, 0, 0, 0, 0, 0], perMin = Array(minutes).fill(0);
  let t = 6, haul = 0, idle = 0, lost = 0;
  const earn = (n) => { p.coins += n; const m = Math.floor(t / 60); if (m < minutes) perMin[m] += n; };
  const pass = (s) => { const i = incomeRates(data, p, false).total * s; idle += i; earn(i); t += s; };
  while (t < minutes * 60) {
    const g = deriveGear(data, p);
    const grip = g.rodPower * G.rod + g.lineStrength * G.line + g.reelSpeed * G.reel;
    haul += 1;
    pass(haul === 1 ? 3 : 5.5);
    let count = 0, sum = 0, alive = true;
    let id = haul === 1 ? 'glasswing_sardine' : pickFish(FIRST, r);
    for (;;) {
      pass(LINKS[count].secs * 1.35 / Math.pow(grip, G.secs ?? 0.55) + 1);
      const sure = haul === 1 && count < 2;
      if (!sure && r() > 1 - (1 - LAND[count]) / Math.pow(grip, 1.3)) { alive = false; break; }
      const w = rollWeight(data, id, false, r);
      sum += priceOf(data, p, false, { fishId: id, variant: rollVariant(data, 'driftwood_cove', null, r), weight: w, sizeClass: sizeClassFor(data, id, w).id }, 0, null);
      p.fishdex[id] = 1;
      count += 1;
      if (count >= LINKS.length) break;
      pass(2.2);
      if (!(sure || r() < DARE[count - 1])) break;
      pass(1.6);
      id = pickFish(NEXT[count], r);
    }
    if (alive) { earn(Math.round(sum * LINKS[count - 1].mult)); chains[count] += 1; pass(count > 1 ? 3 + count * 0.5 : 1.2); } else { lost += 1; earn(2); pass(2.5); }
    // the shop: the cheapest useful thing, at most two buys a visit
    for (let k = 0; k < 2; k++) {
      const slots = crewSlots(data, p);
      const up = nextUpgrade(data, p);
      const upgrades = ['rods', 'reels', 'lines', 'hooks'].reduce((n, s) => n + p.owned[s].length - 1, 0);
      const build = upgrades ? nextBuild(data, p, { hire: slots > p.workers.length ? hireCost(data, p) : null }) : null;
      const want = [up && { ...up, kind: 'gear' }, build].filter(Boolean).sort((a, b) => a.cost - b.cost)[0];
      if (!want || want.cost > p.coins) break;
      p.coins -= want.cost;
      if (want.kind === 'gear') { p.owned[groupOf(want.slot)].push(want.id); p.gear[want.slot] = want.id; }
      else if (want.kind === 'plot') p.island.plots.push(want.id);
      else if (want.kind === 'pier') p.island.piers.push(want.id);
      else if (want.kind === 'crew') p.workers.push({ id: 'w', name: 'w' });
      else p.island.buildings[want.id] = (p.island.buildings[want.id]?.level ?? p.island.buildings[want.id] ?? 0) + 1;
      pass(want.kind === 'gear' ? 5 : 7);
      log.push({ t, name: want.id, cost: want.cost, kind: want.kind });
    }
  }
  return { log, chains, perMin, idle, lost, grip: 0, hauls: haul, coins: p.coins };
}

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
export function report(players = 400) {
  const runs = Array.from({ length: players }, (_, i) => play(i + 1));
  const first = runs.map((r) => r.log[0]?.t ?? 9999);
  const firstBuild = runs.map((r) => r.log.find((l) => l.kind !== 'gear')?.t ?? 9999);
  const gaps = runs.map((r) => { const ts = r.log.map((l) => l.t).filter((t) => t <= 1200); return Math.max(...ts.map((t, i) => t - (ts[i - 1] ?? 0)), 1200 - (ts.at(-1) ?? 0)); });
  const buys = (a, b) => med(runs.map((r) => r.log.filter((l) => l.t >= a * 60 && l.t < b * 60).length));
  const rate = (a, b) => Math.round(med(runs.map((r) => r.perMin.slice(a, b).reduce((x, y) => x + y, 0) / (b - a))));
  return {
    firstUpgradeMedian: Math.round(med(first)), firstUpgradeWithin60: +(first.filter((t) => t <= 60).length / players).toFixed(2), firstBuildMedian: Math.round(med(firstBuild)),
    longestWait20Median: Math.round(med(gaps)), buys: Object.fromEntries([[0, 5], [5, 10], [10, 15], [15, 20], [20, 30]].map(([a, b]) => [`${a}-${b}`, buys(a, b)])),
    coinsPerMinute: Object.fromEntries([[0, 2], [2, 5], [5, 10], [10, 15], [15, 20], [20, 30]].map(([a, b]) => [`${a}-${b}`, rate(a, b)])),
    idleShare: +(runs.reduce((a, r) => a + r.idle, 0) / runs.reduce((a, r) => a + r.perMin.reduce((x, y) => x + y, 0), 0)).toFixed(2),
    chains: runs[0].chains.map((_, i) => +(runs.reduce((a, r) => a + r.chains[i], 0) / players).toFixed(1)), lost: +(runs.reduce((a, r) => a + r.lost, 0) / players).toFixed(1), hauls: +(runs.reduce((a, r) => a + r.hauls, 0) / players).toFixed(1),
    typical: runs[7].log.map((l) => `${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')} ${l.name} ${l.cost}`),
  };
}
if (process.argv[1]?.endsWith('first30.mjs')) console.log(JSON.stringify(report(Number(process.argv[2]) || 400), null, 1));
