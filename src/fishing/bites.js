// Who takes the lure, and when. A bite always comes within a few seconds of the splash, wherever you
// cast: the fish you aimed at if there is one, else one that happens to be near, else a new one swims
// in from just out of sight. The fish times its swim to arrive on the beat, so there is always
// something to watch and never a wait. Tuning: predation.json "chain.bite".
import * as THREE from 'three';
import { TIER_RANK, fishInfo, rosterFor, timeAllows } from './fishData.js';
import { chainConfig } from './balance.js';
import { offshore, takesAt } from './offshore.js';
import { masteryConfig } from './mastery.js';

const rand = (a, b) => a + Math.random() * (b - a);

export function createBites({ state, events, island, water, splashes, lighting, list, makeFish, setState, steerTo, clearPath, onNibble }) {
  const recent = [];     // the last few species landed: variety
  events.on('fish:caught', ({ fishId } = {}) => { if (fishId) { recent.push(fishId); if (recent.length > 5) recent.shift(); } });
  const cfg = () => chainConfig(state).bite;

  const allowed = (info) => !info.minRating || (state.gear?.rating ?? 0) >= info.minRating;

  /** How likely each tier is to be the first fish on this cast. */
  function tierWeights(lure) {
    const c = cfg(), out = {};
    const far = THREE.MathUtils.smoothstep(Math.hypot(lure.x, lure.z), 20, 60);
    const luck = state.world.luck || 0, st = masteryConfig(state).streak;
    const fx = state.world.season?.effects;
    const charm = state.profile?.charm?.kind === 'rare' && state.profile.charm.casts > 0;
    for (const [tier, base] of Object.entries(c.tiers)) {
      const rank = TIER_RANK[tier] ?? 0;
      let w = tier === 'monster' ? c.monsterAtRating * (fx?.monster ?? 1) : base;
      if (rank < 6) {
        w *= rank === 0 ? 1 - 0.5 * far : 1 + rank * far;
        if (lure.perfect) w *= 1 + rank * 0.5;
        if (charm) w *= 1 + rank * 2;
        if (luck) w *= 1 + rank * luck * st.rareWeight * 0.5;
        if (fx?.rare && rank >= 2) w *= 1 + fx.rare;
      }
      out[tier] = w;
    }
    return out;
  }

  function weightOf(id, info) {
    const bait = state.gear?.baitId;
    let w = info.bait.length ? (info.bait.includes(bait) ? 1.5 : 0.7) : 1;
    w *= Math.pow(0.45, recent.filter((r) => r === id).length);
    if (!state.profile?.fishdex?.[id]) w *= 1.5;
    return w;
  }

  function pick(options) {
    let r = Math.random() * options.reduce((s, o) => s + o.w, 0);
    for (const o of options) { r -= o.w; if (r <= 0) return o; }
    return options[options.length - 1] || null;
  }

  /** A species for this cast: roll the tier, then the kind. */
  function pickSpecies(lure) {
    const hour = lighting.hour;
    const byTier = {};
    for (const id of rosterFor(state, state.world.islandId)) {
      const info = fishInfo(state, id);
      if (!info.behaviour || info.tier === 'boss' || !takesAt(info, lure.out) || !allowed(info) || !timeAllows(info.time, hour)) continue;
      (byTier[info.tier] ||= []).push({ id, w: weightOf(id, info) });
    }
    const weights = tierWeights(lure);
    const tier = pick(Object.keys(byTier).map((t) => ({ t, w: weights[t] || 0 })).filter((o) => o.w > 0))?.t;
    const got = pick(byTier[tier] || []);
    if (!got) return { id: cfgFirst(), chance: 1 };
    const open = Object.keys(byTier).reduce((s, t) => s + (weights[t] || 0), 0);
    return { id: got.id, chance: (weights[tier] / open) * (got.w / byTier[tier].reduce((s, o) => s + o.w, 0)) };
  }
  const cfgFirst = () => chainConfig(state).intro.firstFish;

  const free = (f) => !f.controlled && !f.gone && !f.held && !f.remote && !f.fadeOut && !f.air && allowed(f.info);

  function summon(lure, id) {
    const c = cfg();
    let best = null;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(c.summon[0], c.summon[1]) * (lure.first ? 0.6 : 1);
      const x = lure.x + Math.sin(a) * r, z = lure.z + Math.cos(a) * r;
      const d = island.waterDepthAt(x, z);
      if (d > 1 && clearPath(x, z, lure.x, lure.z, 0.3)) { best = { x, z }; break; }
      if (!best || d > best.d) best = { x, z, d };
    }
    const f = makeFish(id, { x: best.x, z: best.z, area: { x: best.x, z: best.z, r: 5 } }, null, lure.first ? 'basic' : null, null, lure.first ? { sizeU: 0.5, size: 'normal' } : {});
    if (f) { f.fade = 0.25; f.heading = Math.atan2(lure.x - f.pos.x, lure.z - f.pos.z); }
    return f;
  }

  /** The lure is in the water: decide the bite. Returns the fish on its way (or null). */
  function begin(lure) {
    const c = cfg();
    lure.t = 0;
    lure.out = offshore(island, lure.x, lure.z);   // the big ones only come where they live
    lure.strikeAt = lure.first ? c.first : rand(c.seconds[0], c.seconds[1]) * (lure.perfect ? 0.8 : 1);
    if (lure.fishId) return summon(lure, lure.fishId);
    // Aimed at a fish? It takes the lure (hot spots work the same way).
    const near = list().filter(free)
      .map((f) => ({ f, d: Math.hypot(f.pos.x - lure.x, f.pos.z - lure.z) }))
      .filter((o) => o.d < 3.2 + (f_hot(o.f) ? 3 : 0) && clearPath(o.f.pos.x, o.f.pos.z, lure.x, lure.z, 0.4))
      .sort((a, b) => a.d - b.d);
    if (near.length && !lure.first && Math.random() < 0.85) return near[0].f;
    const { id, chance } = lure.first ? { id: cfgFirst(), chance: 1 } : pickSpecies(lure);
    const same = list().filter((f) => f.id === id && free(f))
      .map((f) => ({ f, d: Math.hypot(f.pos.x - lure.x, f.pos.z - lure.z) }))
      .filter((o) => o.d < 8 && clearPath(o.f.pos.x, o.f.pos.z, lure.x, lure.z, 0.4))
      .sort((a, b) => a.d - b.d)[0];
    const f = same ? same.f : summon(lure, id);
    if (f) f.speciesChance = chance;
    return f;
  }
  const f_hot = (f) => Boolean(f.hotspot);

  /** The fish on its way to the lure, on the clock. */
  function swim(f, lure, dt) {
    const dx = lure.x - f.pos.x, dz = lure.z - f.pos.z;
    const dist = Math.hypot(dx, dz);
    const left = lure.strikeAt - lure.t;
    f.fade = Math.min(1, f.fade + dt * 1.6);
    if (f.state === 'bite') {
      // Holding the lure: thrash in place, tugging it under. The hook sets itself if you don't.
      f.speed *= Math.exp(-6 * dt);
      const k = 1 - Math.exp(-10 * dt);
      f.pos.x += (lure.x - Math.sin(f.heading) * f.length * 0.35 - f.pos.x) * k;
      f.pos.z += (lure.z - Math.cos(f.heading) * f.length * 0.35 - f.pos.z) * k;
      f.swim.set('thrash');
      return;
    }
    if (left <= 0) {
      setState(f, 'bite', cfg().hookWindow * (state.gear?.biteWindow || 1));
      f.biteWindow = f.timer;
      f.heading = Math.atan2(dx, dz);
      splashes.splash(lure.x, lure.z, 1.1);
      water.addRipple(lure.x, lure.z, 1.2);
      water.addRipple(lure.x, lure.z, 0.7, 0.18);
      events.emit('bite', { fishId: f.id });
      return;
    }
    f.depthTarget = 0.35;
    const reach = f.length * 0.35 + 0.15;
    if (left > 0.55 && dist < 1.5) {
      // Early: it circles, and nudges the float once.
      if (f.state !== 'inspect') { setState(f, 'inspect'); f.circleDir = Math.random() < 0.5 ? -1 : 1; f.nudged = false; }
      const ang = Math.atan2(-dx, -dz) + f.circleDir * 0.6;
      steerTo(f, lure.x + Math.sin(ang) * 1.1, lure.z + Math.cos(ang) * 1.1, dt, 5);
      f.speed += (1.3 - f.speed) * (1 - Math.exp(-4 * dt));
      f.swim.set('inspect');
      if (!f.nudged && left < 1.1) { f.nudged = true; water.addRipple(lure.x, lure.z, 0.3); onNibble(f); }
      return;
    }
    if (f.state !== 'strike') setState(f, 'strike');
    steerTo(f, lure.x, lure.z, dt, 11);
    const want = Math.max(0, dist - reach) / Math.max(0.08, left > 0.9 ? left - 0.5 : left);
    f.speed += (Math.min(11, want) - f.speed) * (1 - Math.exp(-10 * dt));
    f.swim.set(left < 0.6 ? 'bite' : 'run');
  }

  return { begin, swim };
}
