// THE CHAIN. A beaten fish is worth coins now, or it is bait for something bigger. This module runs
// one chain from the hook to the haul (or the snap): the choice with the hunter's shadow circling,
// the strike, both fish on the line, the next fight. The fight itself is fight.js, the rules and
// numbers balance.js + predation.json, the events are the contract in docs/MAKEOVER.md.
//   phases: fight → choice → strike → fight … → haul | lost (frozen, may be saved) → over
import { rollCatch } from './fight.js';
import { fishInfo } from './fishData.js';
import { MONSTER_SEA } from './offshore.js';
import { BITE, lineLengths } from './lineup.js';
import { formatNumber, glowLevel, oddsOf, plainValue, showLevel, sizeScale, star, worth } from './rarity.js';
import { chainConfig, consolationFor, levelFor, lengthOf, maxLinks, multFor, pickHunter, tuneFight } from './balance.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SHOWN = { unit: 1.7, longest: 10 }, SHOWN_NEAR = { unit: 1.5, longest: 4.5 };   // close to the island nothing looks like a monster
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** A bigger body weighs more than its species can: by its real scale. */
export function heavierBy(weight, scale) { return Math.round(weight * Math.pow(scale, 1.6) * 100) / 100; }

export function createChain({ state, events, fishSystem, island, playerPos, fight, hooked, roll, intro = null, seaOut = 99, hooks }) {
  const cfg = chainConfig(state);
  const line = [{ fish: hooked, roll }];   // the smallest first; each has the one before it in its jaws
  let level = levelFor(cfg, hooked.info.tier, 1);
  let phase = 'fight';
  let hunter = null;        // { fish, angle, dir, t } circling, then striking
  let next = null;          // what balance.js picked
  let choice = null;        // { left, seconds }
  let lost = null;          // { t, held, canSave, saving }
  let saved = false;
  let t = 0;
  const shown = seaOut >= MONSTER_SEA ? SHOWN : SHOWN_NEAR;

  const top = () => line[line.length - 1];
  const count = () => line.length;
  const mult = (n = count()) => multFor(cfg, n);
  /** One fish as everyone else reads it. value = plain, without any multiplier. */
  function entryOf({ fish: f, roll: r, skill = 1 }) {
    const e = { fishId: f.id, variant: f.variant || 'basic', size: f.size || 'normal', weight: r.weight, sizeClass: r.sizeClass };
    e.value = plainValue(state, e);
    if (skill > 1) e.skill = skill;
    e.odds = oddsOf([f.speciesChance, f.chance]);
    return e;
  }
  /** Held perfect the whole time: the haul doubles (fight.js holdMult). */
  const list = () => line.map((l, i) => { const e = entryOf(l); if (i === 0 && fight.holdMult > 1) e.hold = fight.holdMult; return e; });
  /** A mini-game won with the newest fish on the line: multiplies the whole haul. */
  const addSkill = (m) => { const l = top(); l.skill = (l.skill || 1) * m; };
  const sum = () => worth(state, list(), mult());
  const total = () => sum().total;
  /** The least the next link pays: its plain fish and the next multiplier, no luck counted. */
  function nextValue() {
    if (!next) return total();
    const extra = entryOf({ fish: { id: next.id, variant: 'basic', size: 'normal' }, roll: next.roll });
    return worth(state, [...list(), extra], mult(count() + 1)).total;
  }
  const shape = (f) => ({ length: f.natural ?? f.length, scale: sizeScale(state, f.size) });

  /** The fish on the line is spent. */
  function beaten() {
    if (phase !== 'fight') return;
    if (fishSystem.authority === false || count() >= maxLinks(cfg) || !callHunter()) { phase = 'haul'; return; }
    const seconds = intro?.nudge && count() === 1 ? cfg.choice.introSeconds : cfg.choice.seconds;
    choice = { left: seconds, seconds };
    phase = 'choice';
    hooks.choice();
    events.emit('chain:choice', { count: count(), fishId: top().fish.id, value: total(), nextValue: nextValue(), nextMult: mult(count() + 1), nextTier: next.tier, nextGlow: next.glow, seconds });
  }

  // The bigger fish swims in and circles, so the temptation is something you can see.
  function callHunter() {
    const prey = top().fish;
    next = intro?.second && count() === 1 ? introHunter(prey) : null;
    next ||= pickHunter(state, { prey: { id: prey.id, length: prey.natural }, link: count() + 1, used: line.map((l) => l.fish.id), hour: fishSystem.hour ?? 16, out: seaOut });
    if (!next) return false;
    const out = Math.atan2(prey.pos.x - playerPos.x, prey.pos.z - playerPos.z);
    const r = radius(prey, Math.min(6, next.length)) + 1.5;
    let spot = null;
    for (const da of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
      const x = prey.pos.x + Math.sin(out + da) * r, z = prey.pos.z + Math.cos(out + da) * r;
      const d = island.waterDepthAt(x, z);
      if (!spot || d > spot.d) spot = { x, z, d, a: out + da };
      if (d > 1.6) break;
    }
    const f = fishSystem.spawn(next.id, spot.x, spot.z, next.variant, { sizeU: next.sizeU, size: next.size });
    if (!f) return false;
    f.speciesChance = next.chance ?? 1;
    next.roll = rollCatch(f.info, false, next.sizeU);
    next.roll.weight = heavier(next.roll.weight, f);
    next.glow = glowLevel(state, { fishId: f.id, variant: f.variant, size: f.size });
    fishSystem.take(f);
    f.fade = 0.2;
    f.length = lineLengths([...line.map((l) => shape(l.fish)), shape(f)], shown).pop();
    hunter = { fish: f, angle: spot.a, dir: Math.random() < 0.5 ? -1 : 1, t: 0 };
    f.heading = spot.a + (hunter.dir * Math.PI) / 2;
    return true;
  }

  function introHunter(prey) {
    for (const id of cfg.intro.second) {
      const info = fishInfo(state, id);
      if (info.behaviour && id !== prey.id) return { id, tier: info.tier, sizeU: 0.5, size: 'big', variant: 'basic', chance: 1, length: lengthOf(info.behaviour, 0.5) };
    }
    return null;
  }

  const heavier = (w, f) => heavierBy(w, sizeScale(state, f.size));
  const radius = (prey, len) => clamp(prey.length * 0.4 + len * 0.55 + 0.6, 2, 7.5);

  function circle(dt) {
    const f = hunter.fish, prey = top().fish.pos, r = radius(top().fish, f.length);
    hunter.t += dt;
    hunter.angle += (hunter.dir * (1.5 + f.length * 0.12) * dt) / r;
    const x = prey.x + Math.sin(hunter.angle) * r, z = prey.z + Math.cos(hunter.angle) * r;
    if (island.waterDepthAt(x, z) < 0.8) { hunter.dir *= -1; hunter.angle += hunter.dir * 0.1; }
    moveTo(f, x, z, dt, 3);
    f.heading += wrap(hunter.angle + (hunter.dir * Math.PI) / 2 - f.heading) * (1 - Math.exp(-6 * dt));
    f.highlightTarget = 0.4;
    f.depthTarget = 0.4;
    f.swim.set('run');
    if (Math.random() < dt * 2.5) hooks.ripple(f.pos.x, f.pos.z, 0.35);
  }

  function moveTo(f, x, z, dt, ease) {
    const k = 1 - Math.exp(-ease * dt);
    const dx = (x - f.pos.x) * k, dz = (z - f.pos.z) * k;
    f.pos.x += dx; f.pos.z += dz;
    f.speed = Math.min(5, Math.hypot(dx, dz) / Math.max(dt, 1e-3));
    f.fade = Math.min(1, f.fade + dt * 2);
  }

  /** The player answered (or the ring ran out: haul). */
  function choose(leave) {
    if (phase !== 'choice') return false;
    choice = null;
    events.emit('chain:choice-end', { left: Boolean(leave) });
    if (leave) { phase = 'strike'; hunter.t = 0; hunter.from = { x: hunter.fish.pos.x, z: hunter.fish.pos.z }; hooks.lunge(); } else { sendAway(); phase = 'haul'; }
    hooks.choiceEnd(Boolean(leave));
    return true;
  }

  function sendAway() {
    if (!hunter) return;
    hunter.fish.highlightTarget = 0;
    fishSystem.finish(hunter.fish, 'escaped');
    hunter = null;
  }

  // The lunge: turn in, accelerate, jaws shut on the fish that was the prize a second ago.
  const LUNGE = 0.55;
  function lunge(dt) {
    const f = hunter.fish, prey = top().fish.pos;
    hunter.t += dt;
    const k = Math.min(1, hunter.t / LUNGE), e = k * k * k;
    f.pos.x = hunter.from.x + (prey.x - hunter.from.x) * e;
    f.pos.z = hunter.from.z + (prey.z - hunter.from.z) * e;
    f.heading += wrap(Math.atan2(prey.x - hunter.from.x, prey.z - hunter.from.z) - f.heading) * (1 - Math.exp(-14 * dt));
    f.speed = 2 + 8 * k;
    f.depthTarget = 0.3;
    f.fade = 1;
    f.swim.set('bite');
    if (k >= 1) strike();
  }

  function strike() {
    const f = hunter.fish;
    hunter = null;
    f.highlightTarget = 0;
    line.push({ fish: f, roll: next.roll });
    const n = count(), monster = f.info.tier === 'monster';
    level = levelFor(cfg, monster ? 'monster' : 'common', n, level);
    phase = 'fight';
    fight.setSafe(Boolean(intro?.safeSecond && n === 2));
    const tune = tuneFight(cfg, { level, info: f.info, gear: state.gear });
    if (intro && n === 3) tune.snap *= 2.5;   // the first time "Let go!" really matters: time to learn it
    fight.next({ tune, behaviour: f.behaviour, count: n });
    const p = line[n - 2].fish.pos;
    hooks.strike({ x: p.x, z: p.z, count: n, mult: mult(), monster, fish: f, size: f.length });
    events.emit('chain:strike', { count: n, fishId: f.id, variant: f.variant || 'basic', size: f.size || 'normal', mult: mult(), monster });
  }

  // Everything on the line in one row: each fish has the tail of the one before it in its jaws.
  function follow(dt) {
    // Everyone eases to the size they have in a line this long.
    const lens = lineLengths(line.map((l) => shape(l.fish)), shown);
    line.forEach((l, i) => { l.fish.length += (lens[i] - l.fish.length) * (1 - Math.exp(-6 * dt)); });
    for (let i = 1; i < line.length; i++) {
      const prey = line[i - 1].fish, f = line[i].fish;
      const want = prey.heading + Math.sin(t * (phase === 'fight' ? 7 : 2) - i * 0.9) * 0.16;
      f.heading += wrap(want - f.heading) * (1 - Math.exp(-(12 - i * 2) * dt));
      const gap = prey.length * (BITE - 0.5) + f.length * 0.5;
      const x = prey.pos.x - Math.sin(f.heading) * gap, z = prey.pos.z - Math.cos(f.heading) * gap;
      const k = 1 - Math.exp(-22 * dt);
      f.pos.x += (x - f.pos.x) * k;
      f.pos.z += (z - f.pos.z) * k;
      f.airY = (prey.airY || 0) * 0.8;
      f.depthTarget = (prey.depthTarget || 0.45) + 0.06;
      f.fade = 1;
      f.speed = prey.speed;
      f.turnRate = prey.turnRate;
      f.swim.set(phase !== 'fight' ? 'tired' : 'thrash');
    }
  }

  /** The line gave way (fight.js: reeling on in the red). */
  function snapped() {
    if (phase !== 'fight') return;
    const canSave = count() >= cfg.save.minCount && !saved && Boolean(hooks.canSave());
    lost = { t: 0, held: 0, canSave, saving: false };
    phase = 'lost';
    hooks.lost(canSave);
    events.emit('chain:lost', { count: count(), value: total(), fish: list(), canSave, consolation: consolation(), seconds: canSave ? cfg.save.timeout : 0 });
  }
  const consolation = () => consolationFor(cfg, line.reduce((sum, l) => sum + (entryOf(l).value || 0), 0));

  const offs = [
    events.on('chain:save', () => {
      if (phase !== 'lost' || !lost.canSave) return;
      saved = true; lost = null; phase = 'fight';
      fight.resume(cfg.save.tension);
      hooks.saved();
    }),
    events.on('chain:giveup', () => { if (phase === 'lost') giveUp(); }),
    // Optional: the UI may say an ad is running, so the clock does not run out under it.
    events.on('chain:saving', () => { if (lost) lost.saving = true; }),
  ];

  function giveUp() {
    phase = 'over';
    lost = null;
    events.emit('chain:over', { count: count(), consolation: consolation() });
  }

  /** Every frame. held: a menu or an ad is up. Returns 'haul' or 'over' when the chain is done. */
  function update(dt, realDt, held = false) {
    t += dt;
    if (phase === 'choice') {
      if (!held) { choice.left -= realDt; circle(realDt); }
      if (choice.left <= 0) choose(false);
    } else if (phase === 'strike') lunge(dt);
    else if (phase === 'lost') {
      if (held || lost.saving) lost.held += realDt; else lost.t += realDt;
      if (!lost.canSave ? lost.t > 0.7 : lost.t > cfg.save.timeout || lost.held > cfg.save.heldTimeout) giveUp();
    }
    if (phase !== 'lost') follow(dt);
    return phase === 'haul' || phase === 'over' ? phase : null;
  }

  return {
    update, beaten, snapped, choose,
    /** Let go of everything that is still swimming. */
    release() {
      sendAway();
      for (const l of line) fishSystem.finish(l.fish, 'escaped');
    },
    dispose() { for (const off of offs) off(); },
    total, list, mult, addSkill,
    /** Everything chain:haul carries, and the star of the rarity show. */
    result() {
      const fish = list(), w = worth(state, fish, mult());
      return { count: count(), mult: mult(), base: w.base, factors: w.factors, total: w.total, show: showLevel(state, fish, w.thrill), fish, star: star(state, fish) };
    },
    get phase() { return phase; },
    get line() { return line; },
    get count() { return count(); },
    get level() { return level; },
    get hunter() { return hunter?.fish ?? null; },
    get next() { return next; },
    get choice() { return choice ? { ...choice, value: total(), nextMult: mult(count() + 1), text: formatNumber(state, total()), nudge: Boolean(intro?.nudge && count() === 1) } : null; },
    /** For the tests (window.__debug.chain.state()). */
    get view() {
      return { phase, count: count(), level, mult: mult(), value: total(), fish: line.map((l) => l.fish.id), sizes: line.map((l) => l.fish.size), variants: line.map((l) => l.fish.variant), lengths: line.map((l) => +l.fish.natural.toFixed(2)), next: next?.id ?? null, choiceLeft: choice?.left ?? 0, canSave: lost?.canSave ?? false, saved };
    },
  };
}
