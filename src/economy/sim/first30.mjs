// The first tides without a screen: node src/economy/sim/first30.mjs [players] [minutes]
// Real prices and rules (rules.js, power.js, advice.js) and the chain table of public/data/predation.json.
// The player is a model: casts, fights, sometimes leaves the fish out, buys the cheapest useful thing and
// starts a New Tide as soon as the coins are there. Landing odds per link: src/fishing/sim/chain-sim.mjs.
import { readFileSync } from 'node:fs';
import { deriveGear, fishValue, incomeRates, hireCost, crewSlots, rollWeight, variantOdds, groupOf } from '../rules.js';
import { nextUpgrade, nextBuild } from '../advice.js';
import { factorsOf, productOf, powerOf, tideState, riseTide, luckOf, luckLadder, markHaul } from '../power.js';
import { addCount } from '../counters.js';
import { format } from '../format.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../../public/data/${f}.json`, import.meta.url)));
const data = { fish: load('fish'), items: load('items'), economy: load('economy'), variants: load('variants'), islands: load('islands'), predation: load('predation') };
data.predation.chain ??= JSON.parse(process.env.CHAIN ?? 'null') ?? undefined;
const chain = data.predation.chain ?? {};
const MULT = chain.links?.map((l) => l.mult) ?? [1, 2, 5, 20, 100];
const FIRST = chain.bite?.tiers ?? { common: 100, uncommon: 42, rare: 14, epic: 5, big: 3, legendary: 1 };
const NEXT = chain.next?.tiers ?? [null, { common: 2, uncommon: 6, rare: 1 }, { uncommon: 2, rare: 6, epic: 1 }, { rare: 2, epic: 5, big: 5, legendary: 0.4 }, { epic: 1, big: 2, legendary: 1, monster: 6 }];
const G = { rod: 0.45, line: 0.35, reel: 0.2, ...chain.gear };
const SIZES = Object.entries(chain.sizes ?? { big: { oneIn: 9, max: 0.4 }, giant: { oneIn: 70, max: 0.2 }, colossal: { oneIn: 2500, max: 0.05 } }).filter(([id]) => id !== 'normal').reverse();
// grip -> chance to land link 1..5 and seconds per fight (halfway between the simulator's "new" and "used" player)
const GRIP = [1, 1.18, 1.65, 2.15, 3.5];
const LAND = [[0.98, 0.9, 0.72, 0.4, 0.04], [0.985, 0.93, 0.76, 0.5, 0.08], [0.99, 0.96, 0.88, 0.68, 0.4], [1, 0.98, 0.93, 0.79, 0.62], [1, 1, 0.98, 0.92, 0.82]];
const SECS = [[6.1, 9.3, 13.3, 17.2, 21], [5.9, 8.4, 12, 14.8, 21], [4.8, 6.4, 9.3, 11.3, 15.5], [4.3, 5.8, 7.9, 9.3, 12], [2.5, 4.7, 5.8, 7, 8.8]];
const DARE = [0.8, 0.6, 0.42, 0.3];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function at(table, grip, i) {
  let k = 0;
  while (k < GRIP.length - 2 && grip > GRIP[k + 1]) k += 1;
  const f = Math.max(0, Math.min(1, (grip - GRIP[k]) / (GRIP[k + 1] - GRIP[k])));
  return table[k][i] + (table[k + 1][i] - table[k][i]) * f;
}
function newPlayer() {
  const s = data.economy.start;
  return { coins: s.coins, gear: { hook: 'bent_pin', sinker: 'pebble_sinker', float: 'cork_float', leader: null, lure: null, ...s.gear }, owned: { rods: [s.gear.rod], reels: [s.gear.reel], lines: [s.gear.line], hooks: ['bent_pin'], tools: [], baits: ['breadcrust'] },
    stacks: {}, condition: {}, fishdex: {}, workers: [], island: { plots: [...s.island.plots], piers: [], boat: 'rowboat', buildings: { ...s.island.buildings } } };
}
const roster = {};
for (const [id, f] of Object.entries(data.fish)) if (f.island === 'driftwood_cove') (roster[f.tier] ??= []).push(id);
const pick = (weights, r) => { const list = Object.entries(weights).filter(([, w]) => w > 0); let x = r() * list.reduce((a, [, w]) => a + w, 0); for (const [k, w] of list) if ((x -= w) <= 0) return k; return list[0][0]; };
const fishOf = (tiers, r) => { const t = pick(Object.fromEntries(Object.entries(tiers).filter(([k]) => roster[k])), r); return roster[t][Math.floor(r() * roster[t].length)]; };

export function play(seed, minutes) {
  const r = rng(seed), p = newPlayer();
  const log = [], tides = [], rate = [];
  let t = 6, haul = 0, idle = 0, all = 0, lost = 0, bestTotal = 0, odds = null, oddsLuck = 0;
  const earn = (n) => { p.coins += n; all += n; const m = Math.floor(t / 60); rate[m] = (rate[m] ?? 0) + n; };
  const pass = (s) => { const i = incomeRates(data, p, false, powerOf(data, p)).total * s; idle += i; earn(i); t += s; };
  while (t < minutes * 60) {
    const g = deriveGear(data, p), grip = g.rodPower * G.rod + g.lineStrength * G.line + g.reelSpeed * G.reel, luck = luckOf(data, p);
    if (luck !== oddsLuck) { odds = variantOdds(data, 'driftwood_cove', luck); oddsLuck = luck; }
    haul += 1;
    pass(haul === 1 ? 3 : 5.5);
    const line = [];
    let alive = true, id = haul === 1 ? 'glasswing_sardine' : fishOf(FIRST, r);
    for (;;) {
      const n = line.length, sure = haul === 1 && n < 2;
      pass(at(SECS, grip, n));
      if (!sure && r() > at(LAND, grip, n)) { alive = false; break; }
      let size = 'normal', x = r();
      for (const [k, s] of SIZES) { const c = Math.min(s.max ?? 0.5, luck / s.oneIn); if (x < c) { size = k; break; } x -= c; }
      const f = { fishId: id, weight: rollWeight(data, id, false, r), variant: haul === 1 ? 'basic' : pick(odds, r), size };
      f.value = fishValue(data, p, f);
      line.push(f);
      if (line.length >= MULT.length) break;
      pass(2.2);
      if (!(sure || r() < DARE[n])) break;
      pass(1.6);
      id = fishOf(NEXT[n + 1], r);
    }
    if (alive) {
      const total = Math.round(line.reduce((a, f) => a + f.value, 0) * productOf(factorsOf(data, p, line, MULT[line.length - 1])));
      for (const f of line) p.fishdex[f.fishId] = 1;
      markHaul(data, p, { count: line.length, total, fish: line });
      bestTotal = Math.max(bestTotal, total);
      earn(total);
      pass(line.length > 1 ? 4 + line.length * 0.5 : 1.2);
    } else { lost += 1; earn(2); pass(2.5); }
    const tide = tideState(data, p);
    if (tide.ready) { riseTide(data, p); tides.push(t); log.push({ t, name: `NEW TIDE ${tide.level + 1}`, cost: tide.price }); pass(8); continue; }
    for (let k = 0; k < 3; k++) {
      const up = nextUpgrade(data, p), bought = ['rods', 'reels', 'lines', 'hooks'].reduce((n, s) => n + p.owned[s].length - 1, 0) + tides.length;
      const l = luckLadder(data, p), build = bought ? nextBuild(data, p, { hire: crewSlots(data, p) > p.workers.length ? hireCost(data, p) : null }) : null;
      const want = [up && { ...up, kind: 'gear' }, build, bought > 2 && !l.max && { kind: 'luck', id: `luck ${l.tier + 1}`, cost: l.cost }].filter(Boolean).sort((a, b) => a.cost - b.cost)[0];
      // near a new tide the player saves up for it
      if (!want || want.cost > p.coins || want.cost > tide.price * 0.2) break;
      p.coins -= want.cost;
      if (want.kind === 'gear') { p.owned[groupOf(want.slot)].push(want.id); p.gear[want.slot] = want.id; }
      else if (want.kind === 'luck') addCount(p, 'luck');
      else if (want.kind === 'plot') p.island.plots.push(want.id);
      else if (want.kind === 'pier') p.island.piers.push(want.id);
      else if (want.kind === 'crew') p.workers.push({ id: 'w', name: 'w' });
      else p.island.buildings[want.id] = (p.island.buildings[want.id] ?? 0) + 1;
      pass(want.kind === 'gear' ? 4 : 6);
      log.push({ t, name: want.id, cost: want.cost, kind: want.kind });
    }
  }
  return { log, tides, rate, idle: idle / all, lost, hauls: haul, bestTotal };
}

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mmss = (t) => (t > 1e8 ? '-' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
export function report(players = 200, minutes = 30) {
  const runs = Array.from({ length: players }, (_, i) => play(i + 1, minutes));
  const time = (f) => runs.map((r) => f(r) ?? 1e9);
  const first = time((r) => r.log[0]?.t), tide1 = time((r) => r.tides[0]).sort((a, b) => a - b);
  const slots = (a, b) => med(runs.map((r) => r.log.filter((l) => l.t >= a * 60 && l.t < b * 60).length));
  const gaps = runs.map((r) => { const ts = r.log.map((l) => l.t).filter((t) => t <= 1200); return Math.max(...ts.map((t, i) => t - (ts[i - 1] ?? 0)), 1200 - (ts.at(-1) ?? 0)); });
  const spans = [[0, 2], [2, 5], [5, 10], [10, 15], [15, 20], [20, 25], [25, 30]].filter(([, b]) => b <= minutes);
  return {
    firstUpgrade: mmss(med(first)), firstUpgradeWithin60s: first.filter((t) => t <= 60).length / players, firstBuild: mmss(med(time((r) => r.log.find((l) => l.kind && l.kind !== 'gear')?.t))),
    newTide: [0, 1, 2, 3, 4].map((i) => mmss(med(time((r) => r.tides[i])))), firstTideEarlyLate: [mmss(tide1[Math.floor(players * 0.1)]), mmss(tide1[Math.floor(players * 0.9)])],
    longestWaitFirst20: mmss(med(gaps)), newThings: Object.fromEntries(spans.map(([a, b]) => [`${a}-${b}`, slots(a, b)])),
    coinsPerMinute: Object.fromEntries(spans.map(([a, b]) => [`${a}-${b}`, format(med(runs.map((r) => r.rate.slice(a, b).reduce((x, y) => x + (y ?? 0), 0) / (b - a))))])),
    idleShare: +med(runs.map((r) => r.idle)).toFixed(2), hauls: med(runs.map((r) => r.hauls)), lost: med(runs.map((r) => r.lost)), bestHaul: format(med(runs.map((r) => r.bestTotal))),
    typical: runs[6].log.slice(0, 60).map((l) => `${mmss(l.t)} ${l.name} ${format(l.cost)}`).join(', '),
  };
}
if (process.argv[1]?.endsWith('first30.mjs')) console.log(JSON.stringify(report(Number(process.argv[2]) || 200, Number(process.argv[3]) || 30), null, 1));
