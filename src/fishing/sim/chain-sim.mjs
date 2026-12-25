// The odds of a chain, played by a simulated thumb against the real fight code and the real data.
//   node src/fishing/sim/chain-sim.mjs [chains per row]
// "new" reacts slowly and sometimes keeps reeling into a run; "used" is the same person a day later.
import { readFileSync } from 'node:fs';
import { createFight } from '../fight.js';
import { chainConfig, tuneFight, levelFor, pickHunter, lengthOf, maxLinks, multFor } from '../balance.js';
import { fishInfo, rosterFor } from '../fishData.js';

const N = Number(process.argv[2]) || 1500;
const root = new URL('../../../public/data/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, root)));
const state = { data: { predation: read('predation.json'), fish: read('fish.json'), fishBehaviour: read('fish-behaviour.json') }, world: { islandId: 'driftwood_cove' }, profile: {} };
const cfg = chainConfig(state);
const sea = { island: { waterDepthAt: () => 6 }, water: { addRipple() {} }, splashes: { splash() {} } };
const DT = 1 / 60;
const gauss = (m, sd) => m + sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());

const PLAYERS = {
  new: { react: [0.42, 0.12], off: [0.86, 0.07], on: [0.5, 0.1], reads: 0.72, lapse: 0.16, lapseTime: [0.4, 1.3] },
  used: { react: [0.32, 0.08], off: [0.84, 0.05], on: [0.45, 0.08], reads: 0.92, lapse: 0.06, lapseTime: [0.3, 0.9] },
};
const GEAR = {
  starter: { rodPower: 1, lineStrength: 1, reelSpeed: 1, rating: 3 },
  'first upgrades': { rodPower: 1.15, lineStrength: 1.2, reelSpeed: 1.15, rating: 5 },
  mid: { rodPower: 1.6, lineStrength: 1.75, reelSpeed: 1.6, rating: 16 },
  high: { rodPower: 2.3, lineStrength: 2.1, reelSpeed: 1.9, rating: 60 },
  top: { rodPower: 3.8, lineStrength: 3.2, reelSpeed: 2.75, rating: 220 },
};

/** A thumb: wants the reel on or off, and gets there a reaction time later. */
function createThumb(p) {
  let on = true, change = null, off = gauss(...p.off), back = gauss(...p.on), seen = null, reads = true;
  const plan = (to) => {
    let d = Math.max(0.12, gauss(...p.react));
    if (!to && Math.random() < p.lapse) d += p.lapseTime[0] + Math.random() * (p.lapseTime[1] - p.lapseTime[0]);
    change = { to, d };
  };
  return (s) => {
    if (change) { change.d -= DT; if (change.d <= 0) { on = change.to; change = null; if (on) off = gauss(...p.off); else back = gauss(...p.on); } }
    const key = s.tell || (s.move && s.move);
    if (key && key !== seen) { if (s.tell) reads = Math.random() < p.reads; seen = key; }
    const danger = (s.tell?.hostile || (s.move && s.move.pull >= 1.2)) && reads;
    if (!change) {
      if (on && (danger || s.tension > s.zone[1] + off - 0.85)) plan(false);
      else if (!on && !danger && s.tension < s.zone[0] + back - 0.47) plan(true);
    }
    return { reeling: on, steer: 0, taps: [], swipes: [] };
  };
}

function firstFish() {
  const t = cfg.bite.tiers;
  const list = rosterFor(state, 'driftwood_cove').map((id) => fishInfo(state, id)).filter((i) => (t[i.tier] || 0) > 0);
  const per = {}; for (const i of list) per[i.tier] = (per[i.tier] || 0) + 1;
  let r = Math.random() * list.reduce((s, i) => s + t[i.tier] / per[i.tier], 0);
  for (const i of list) { r -= t[i.tier] / per[i.tier]; if (r <= 0) return i; }
  return list[0];
}

function playChain(gear, player, always = true) {
  let info = firstFish(), length = lengthOf(info.behaviour, Math.pow(Math.random(), 1.5)), level = 0;
  const thumb = createThumb(player), used = [info.id], times = [], line = [info];
  const fish = { behaviour: info.behaviour, pos: { x: 0, z: 9 }, heading: 0, swim: { set() {} } };
  level = levelFor(cfg, info.tier, 1);
  const fight = createFight({ fish, tune: tuneFight(cfg, { level, info, gear }), ...sea, playerPos: { x: 0, z: 0 }, castAngle: 0, gear, hooks: { shake() {} } });
  for (let n = 1; ; n++) {
    let t = 0, st;
    do { st = fight.update(DT, thumb(fight.state)); t += DT; } while (st === 'fighting' && t < 120);
    times.push(t);
    if (st !== 'beaten') return { landed: n - 1, reached: n, times, line, lost: true };
    if (n >= maxLinks(cfg) || !always) return { landed: n, reached: n, times, line };
    const h = pickHunter(state, { prey: { id: info.id, length }, link: n + 1, used });
    if (!h) return { landed: n, reached: n, times, line };
    if (h.length < length * 1.02) throw new Error(`${h.id} is not bigger than ${info.id}`);
    info = fishInfo(state, h.id); length = h.length; used.push(h.id); line.push(info);
    level = levelFor(cfg, info.tier === 'monster' ? 'monster' : 'common', n + 1, level);
    fight.next({ tune: tuneFight(cfg, { level, info, gear }), behaviour: info.behaviour, count: n + 1 });
  }
}

// 1. Every species can grow into a monster.
for (const id of rosterFor(state, 'driftwood_cove')) {
  const b = fishInfo(state, id).behaviour;
  let monster = 0, five = 0;
  for (let i = 0; i < 300; i++) {
    let prey = { id, length: lengthOf(b, Math.random()) }, n = 1; const used = [id]; let m = false;
    while (n < maxLinks(cfg)) { const h = pickHunter(state, { prey, link: n + 1, used }); if (!h) break; n++; used.push(h.id); prey = h; m ||= h.tier === 'monster'; }
    five += n === maxLinks(cfg); monster += m;
  }
  if (!monster || five < 300) console.log(`  ! ${id}: full chain ${five}/300, monster ${monster}/300`);
}

// 2. The odds, always leaving it out.
const pct = (v) => `${Math.round(v * 100)}%`.padStart(5);
console.log(`\nChance to land a chain of at least n, always leaving it out (${N} chains per row)`);
console.log('player gear             x1    x2    x4    x8   x16   | per link                      | seconds per fight            | monster at 5');
for (const [pn, p] of Object.entries(PLAYERS)) for (const [gn, g] of Object.entries(GEAR)) {
  const runs = Array.from({ length: N }, () => playChain(g, p));
  const L = [1, 2, 3, 4, 5];
  const landed = L.map((n) => runs.filter((r) => r.landed >= n).length / N);
  const per = L.map((n) => { const a = runs.filter((r) => r.reached >= n); return a.length ? a.filter((r) => r.landed >= n).length / a.length : 0; });
  const secs = L.map((n) => { const a = runs.filter((r) => r.landed >= n).map((r) => r.times[n - 1]); return a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1).padStart(5) : '    -'; });
  const five = runs.filter((r) => r.landed >= 5);
  console.log(`${pn.padEnd(6)} ${gn.padEnd(15)}${landed.map(pct).join(' ')}   |${per.map(pct).join(' ')} |${secs.join(' ')} | ${five.length ? pct(five.filter((r) => r.line[4].tier === 'monster').length / five.length) : '  -'}`);
}
void multFor;
