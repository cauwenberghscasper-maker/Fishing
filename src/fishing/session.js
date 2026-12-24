// One fight from the hook to the haul or the snap: glues the fight, the chain, the perfect-fight gauge,
// the superpowers and the rarer minigames together, and feeds the HUD. The chain's rules are chain.js.
import * as THREE from 'three';
import { createFight, rollCatch } from './fight.js';
import { createChain } from './chain.js';
import { createMastery, updateStreak } from './mastery.js';
import { createSurge } from './surge.js';
import { createMinigames } from './minigames.js';
import { createPowerRunner, powerFor } from './powers.js';
import { chainConfig, levelFor, tuneFight } from './balance.js';
import { isElemental, variantInfo } from './variants.js';
import { createLineup, preloadCard } from './lineup.js';
import { canReward } from '../portal/index.js';

const round2 = (v) => Math.round(v * 100) / 100;

export function createSession(ctx) {
  const { state, events, loop, input, cameraRig, player, island, water, splashes, fishSystem, hud, line, rod, lure, tip, feel, intro, sfx } = ctx;
  const V = new THREE.Vector3();
  let fight = null, chain = null, mastery = null, surge = null, minigames = null;
  let perfect = false;
  let intros = null;
  let throttle = 0, tick = 0, red = false;
  let tease = null;      // { fish, t, dur } the monster that lets go again
  const debug = { canSave: null };
  const lineup = createLineup({ parent: ctx.surface, cameraRig, renderOrder: 14 });
  const A = new THREE.Vector3(), B = new THREE.Vector3();

  // --- superpowers -----------------------------------------------------------------------------
  function makePower(fish) {
    const def = isElemental(state, fish.variant) ? powerFor(state, fish.variant) : null;
    if (!def) return null;
    return createPowerRunner(def, {
      fish, variant: fish.variant, events,
      hooks: {
        project: (v) => ctx.screenOf(V.set(v.x, v.y ?? 0, v.z)),
        playerPos: player.position,
        linePoint: (t) => { const p = line.points; return p[Math.max(0, Math.min(p.length - 1, Math.round(t * (p.length - 1))))].clone(); },
        shake: feel.shake, slowmo: feel.slow, toast: hud.toast,
        splash: (x, z, st) => { splashes.splash(x, z, st); water.addRipple(x, z, st); },
        // Ember: you may walk out of the impact zones while you keep the line.
        setWalk: (on) => {
          if (on) { input.unlock('fishing'); player.lockMovement(false); } else if (ctx.mode === 'fight') { input.lock('fishing'); player.lockMovement(true); }
        },
      },
    });
  }

  function transform(fish, to) {
    if (!fish || fish.variant === to) return;
    fish.variant = to;
    if (fish.object) fish.object.userData.variant = to;
    events.emit('fish:variant', { uid: fish.uid, fishId: fish.id, variant: to, object: fish.object });
    const v = variantInfo(state, to);
    splashes.splash(fish.pos.x, fish.pos.z, 2.4); water.addRipple(fish.pos.x, fish.pos.z, 2.0);
    feel.shake(0.5, 0.5); feel.slow(0.4, 0.8); feel.buzz('haul'); sfx('perfect');
    hud.toast(`${v.name || to}! x${v.valueMult ?? 1}`, 2);
    if (v.kind === 'element') { const p = makePower(fish); if (p) fight?.setPower(p); }
  }

  // --- start -----------------------------------------------------------------------------------
  function start(fish, { quick = false, bait = null } = {}) {
    if (bait?.tease || (fish.info.minRating || 0) > (state.gear?.rating ?? 0)) { startTease(fish); return; }
    fishSystem.take(fish);
    fishSystem.setLure(null);
    perfect = Boolean(ctx.cast.last?.perfect);
    const roll = rollCatch(fish.info, perfect, 0, fish.sizeU);
    fish.catchRoll = roll;
    intros = intro.chain();
    const cfg = chainConfig(state);
    const tune = tuneFight(cfg, { level: levelFor(cfg, fish.info.tier, 1), info: fish.info, gear: state.gear });
    if (intros?.safeFirst) { tune.secs = Math.min(tune.secs, 2.8); tune.every = [30, 30]; }
    fight = createFight({
      fish, tune, island, water, splashes, playerPos: player.position, gear: state.gear || {}, safe: Boolean(intros?.safeFirst),
      castAngle: Math.atan2(lure.pos.x - player.position.x, lure.pos.z - player.position.z),
      hooks: {
        shake: (a) => cameraRig.shake(a),
        tell: (id, m, tell) => { events.emit('fight:tell', { move: id, hostile: tell.hostile, seconds: tell.dur }); if (tell.hostile) feel.buzz('warn'); },
        move: (id, m) => { if (m.air) sfx('splash', m.air.height > 1 ? 1.4 : 0.5); },
        bow: () => { hud.toast('Bowed!', 0.8); feel.buzz('good'); mastery?.bow(); },
        thrash: () => sfx('splash', 0.4),
      },
    });
    if (intros?.safeFirst) fight.state.nextMove = 99;
    chain = createChain({
      state, events, fishSystem, island, playerPos: player.position, fight, hooked: fish, roll, intro: intros,
      hooks: {
        settle, canSave: () => debug.canSave ?? canReward('save_chain'),
        ripple: (x, z, st) => water.addRipple(x, z, st),
        choice: onChoice, choiceEnd: onChoiceEnd, lunge: onLunge, strike: onStrike, lost: onLost, saved: onSaved,
      },
    });
    newLink(fish);
    if (quick) mastery.strike();
    lineup.clear();
    lineup.add(fish.info.model || fish.id);
    sfx('hook');
    feel.buzz('hook');
    feel.hit(0.05);
    events.emit('hook:result', { fishId: fish.id, success: true });
    events.emit('fight:start', { fishId: fish.id, weight: roll.weight, sizeClass: roll.sizeClass, strength: round2(roll.strength * (fish.behaviour.pull ?? 0.4)) });
    ctx.setMode('fight');
    ctx.controls.adopt();
    player.pose('reel');
  }

  /** Everything that starts fresh with each fish that joins the line. */
  function newLink(fish) {
    const tune = fight.tune;
    mastery = createMastery({
      state, fight,
      hooks: { grade: (g) => { if (surge?.maybeStart(g.id)) return; if (g.id === 'perfect') { hud.toast('Perfect fight!', 1.2); sfx('perfect'); feel.buzz('good'); } } },
    });
    minigames = Math.random() < tune.extras ? createMinigames({
      state, fight, behaviour: fish.behaviour,
      hooks: {
        snag: () => feel.buzz('warn'), pump: () => feel.buzz('warn'), hold: () => feel.buzz('warn'),
        arrow: (ok) => { if (ok) sfx('tick'); feel.buzz(ok ? 'tick' : 'warn'); },
        snagEnd: (ok, clean) => { if (ok) { mastery?.countered(); if (clean) sfx('perfect'); } feel.shake(ok ? 0.12 : 0.3, 0.3); },
      },
    }) : null;
    surge = Math.random() < tune.extras ? createSurge({
      state, fish,
      hooks: {
        begin: () => { feel.buzz('warn'); feel.slow(0.55, 3.6); },
        beat: (hit) => { if (hit) sfx('tick'); feel.buzz(hit ? 'good' : 'tick'); },
        end: ({ to }) => { if (to) transform(fish, to); },
      },
    }) : null;
    // An elemental fish only uses its power once the chain is under way, or if it is a big one.
    fight.setPower(tune.level >= 2 || fish.info.tier !== 'common' ? makePower(fish) : null);
  }

  /** What one fish of the chain is worth. final: the fight is over, so its grade counts. */
  function settle(fish, roll, final) {
    const r = final && mastery ? mastery.rewardFor(fish.variant || 'basic') : { grade: null, valueMult: 1, variant: fish.variant || 'basic' };
    const e = { fishId: fish.id, variant: r.variant, weight: roll.weight, sizeClass: roll.sizeClass };
    if (r.grade) e.mastery = { grade: r.grade, valueMult: r.valueMult };
    const info = state.data?.fish?.[fish.id];
    e.value = state.economy?.price?.({ ...e, bonus: r.valueMult }) ?? Math.round((info?.baseValue ?? 5) * r.valueMult);
    return e;
  }

  // --- the chain's moments ---------------------------------------------------------------------
  function onChoice() {
    ctx.controls.drop();
    ctx.refresh();
    feel.hit(0.06, 0.4, 0.7);
    loop.setTimeScale(0.55, 8);
    feel.buzz('choice');
    preloadCard(chain?.next?.id);
    const h = chain.hunter;
    if (h) events.emit('chain:hunter', { uid: h.uid, fishId: h.id, length: h.length, tier: h.info.tier, object: h.object });
  }
  function onChoiceEnd() {
    hud.fight.setChoice(null);
    hud.fight.setHand(null);
    loop.setTimeScale(1, 12);
  }
  function onLunge() { feel.slow(0.35, 0.5); feel.shake(0.15, 0.5); }
  function onStrike({ x, z, count, monster, fish, size }) {
    const big = Math.min(3.2, 1.4 + size * 0.35);
    splashes.splash(x, z, big); water.addRipple(x, z, 2.2); water.addRipple(x, z, 1.3, 0.18); water.addRipple(x, z, 0.8, 0.34);
    feel.hit(0.12, 0.25, monster ? 0.8 : 0.4);
    feel.shake(monster ? 1.2 : 0.5 + count * 0.1, monster ? 0.9 : 0.45);
    feel.buzz(monster ? 'monster' : 'strike');
    lineup.add(fish.info.model || fish.id);
    newLink(fish);
    ctx.refresh();
  }
  function onLost(canSave) {
    ctx.controls.drop();
    sfx('snap');
    feel.buzz('snap');
    hud.snapFlash();
    feel.shake(0.6, 0.35);
    if (canSave) loop.setTimeScale(0.02, 14);   // frozen until the player answers
    else feel.slow(0.3, 0.6);
    ctx.refresh();
  }
  function onSaved() { loop.setTimeScale(1, 6); feel.slow(0.4, 0.5); feel.buzz('save'); ctx.refresh(); }

  // --- the end ---------------------------------------------------------------------------------
  function finish(how) {
    const row = chain.line, count = row.length, mult = chain.mult();
    loop.setTimeScale(1, 10);
    if (how === 'haul') {
      const fish = chain.list(), total = chain.total();
      const payloads = row.map((l, i) => {
        const { value, ...e } = l.entry;
        void value;
        return { ...e, islandId: state.world.islandId, perfectCast: perfect, chain: { index: i + 1, count, mult } };
      });
      updateStreak(state, 'caught', count >= 3 ? { streak: 1 } : null);
      ctx.showCatch(row.map((l) => l.fish), { payloads, haul: { count, mult, total, fish } });
    } else {
      updateStreak(state, 'snap', null);
      for (const l of row) events.emit('fish:lost', { fishId: l.fish.id, variant: l.fish.variant || 'basic', reason: 'snap' });
      hud.toast('Snap!', 1.4);
      chain.release();
    }
    clear();
    if (how !== 'haul') ctx.home();
  }

  function clear() {
    chain?.dispose();
    lineup.clear();
    fight?.power?.stop(fight);
    fight = chain = mastery = surge = minigames = null;
    red = false;
    hud.fight.setChoice(null);
    hud.fight.setHand(null);
    hud.fight.showFight(false);
    hud.fight.setCue(null);
    hud.fight.setChain([], 1);
  }

  // --- the monster that lets go ----------------------------------------------------------------
  function startTease(fish) {
    fishSystem.take(fish);
    fishSystem.setLure(null);
    fish.fade = 1;
    const p = player.position;
    tease = { fish, t: 0, dur: intro.tease.seconds, a: Math.atan2(lure.pos.x - p.x, lure.pos.z - p.z), d: Math.hypot(lure.pos.x - p.x, lure.pos.z - p.z) };
    ctx.setMode('fight');
    ctx.controls.drop();
    feel.hit(0.12, 0.3, 0.7);
    feel.shake(1.1, 1.0);
    feel.buzz('monster');
    splashes.splash(lure.pos.x, lure.pos.z, 3);
    water.addRipple(lure.pos.x, lure.pos.z, 2.4);
    player.pose('struggle');
    events.emit('monster:tease', { uid: fish.uid, fishId: fish.id, seconds: tease.dur, object: fish.object });
  }

  function updateTease(dt) {
    const T = tease, f = T.fish, p = player.position;
    T.t += dt;
    const k = Math.min(1, T.t / T.dur);
    const d = T.d + 5 * k * k, a = T.a + Math.sin(T.t * 1.7) * 0.18;
    lure.pos.set(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d);
    lure.pos.y = water.surfaceY(lure.pos.x, lure.pos.z) - 0.3;
    const h = a + Math.sin(T.t * 1.1) * 0.7;
    f.heading += Math.atan2(Math.sin(h - f.heading), Math.cos(h - f.heading)) * (1 - Math.exp(-4 * dt));
    f.pos.x = lure.pos.x + Math.sin(f.heading) * f.length * 0.1;
    f.pos.z = lure.pos.z + Math.cos(f.heading) * f.length * 0.1;
    f.depthTarget = 0.8;
    f.speed = 3;
    f.swim.set('thrash');
    line.setTension(1);
    line.setLength(tip.distanceTo(lure.pos));
    if (Math.random() < dt * 5) { splashes.splash(lure.pos.x, lure.pos.z, 1 + k); water.addRipple(lure.pos.x, lure.pos.z, 1.2); feel.shake(0.25 + k * 0.4, 0.3); }
    cameraRig.frame(p.x, p.z, lure.pos.x, lure.pos.z, { bias: 0.65, margin: 7 });
    hud.fight.setFight({ tension: Math.min(1, 0.7 + k), stamina: 1, danger: k * 0.7, mastery: 0 });
    if (k < 1) return;
    tease = null;
    fishSystem.finish(f, 'escaped');
    events.emit('monster:tease-end', { fishId: f.id });
    hud.toast('Too big. For now.', 2);
    feel.buzz('hook');
    ctx.home();
  }

  // --- every frame -----------------------------------------------------------------------------
  function update(dt, realDt, inp) {
    if (tease) { updateTease(dt); return; }
    if (!fight) return;
    const held = ctx.modal || ctx.paused;
    const phase = chain.phase;
    if (phase === 'fight' && !held) {
      mastery.update(dt, inp);
      const surgeOwns = surge?.update(dt, inp.tap);
      minigames?.update(dt, { gestures: inp.gestures, tap: inp.tap && !surgeOwns, steer: inp.steer });
      const status = fight.update(dt, { ...inp, busy: Boolean(minigames?.busy || surge?.running) });
      if (status === 'beaten') chain.beaten(); else if (status === 'snap') chain.snapped();
    } else if (phase !== 'lost' && !held) fight.rest(dt);
    const done = chain.update(held ? 0 : dt, realDt, held);
    if (done) { finish(done); return; }
    show(dt, realDt, inp);
  }

  function show(dt, realDt, inp) {
    const s = fight.state, now = chain.phase, p = player.position;
    const fp = fight.fishPoint(), fish = chain.line[0].fish;
    const mouth = fish.length * 0.5;
    const mx = fp.x + Math.sin(fish.heading) * mouth, mz = fp.z + Math.cos(fish.heading) * mouth;
    lure.pos.set(mx, water.surfaceY(mx, mz) + (fish.airY > 0 ? fish.airY : -0.1), mz);
    drawLine(now);
    line.setTension(s.tension);
    line.setLength(tip.distanceTo(lure.pos) * (1 + (1 - s.tension) * 0.08));
    player.pose(s.tension > 0.72 ? 'struggle' : 'reel');
    const danger = Math.min(1, s.overload / s.snapTime);
    hud.fight.showFight(now === 'fight');
    const cue = api.cue;
    hud.fight.setCue(cue === 'letgo' ? 'letgo' : cue === 'reel' && !inp.reeling && (intros || s.idle > 1.2) ? 'reel' : null);
    hud.fight.setFight({ tension: s.tension, stamina: s.stamina, danger, mastery: mastery.value });
    hud.fight.setChain(chain.line.map((l) => l.fish.id), chain.mult());
    const c = chain.choice;
    if (c) hud.fight.setChoice({ ...c, nextId: chain.next?.id, monster: chain.next?.tier === 'monster' });
    // One moving hand at a time: hold to reel, then leave it out.
    if (c?.nudge) hud.fight.setHand(hud.fight.leaveCentre());
    else if (intros && now === 'fight' && chain.count === 1 && !inp.reeling && !ctx.modal) { const b = hud.buttonCentre(); hud.fight.setHand({ x: b.x, y: b.y, hold: true }); } else hud.fight.setHand(null);
    if (now === 'fight') {
      const isRed = s.tension > 0.88;
      if (isRed !== red) { red = isRed; events.emit('fight:danger', { on: red }); if (red) feel.buzz('warn'); }
      if (red && inp.reeling) feel.shake(0.06 + danger * 0.2, 0.08);
      throttle -= realDt;
      if (throttle <= 0) {
        throttle = 0.1;
        const payload = { tension: round2(s.tension), stamina: round2(s.stamina) };
        if (fight.boss) payload.hp = round2(fight.boss.hp);
        events.emit('fight:update', payload);
      }
      if (inp.reeling) { tick -= realDt; if (tick <= 0) { sfx('reelTick', s.tension); tick = 0.07; } }
      ctx.refresh();
    }
    // Everything on the line stays on screen, and the hunter with it.
    const last = chain.hunter && (now === 'choice' || now === 'strike') ? chain.hunter : chain.line[chain.count - 1].fish;
    // Close on the fish: only the last metres of line are kept in the frame, not the whole island.
    const back = Math.min(1, 5.5 / Math.max(1, s.distance));
    const ax = fp.x + (p.x - fp.x) * back, az = fp.z + (p.z - fp.z) * back;
    const end = now === 'choice' || now === 'strike' ? chain.line[chain.count - 1].fish : last;
    const reach = end.length * 0.6, d = Math.hypot(end.pos.x - ax, end.pos.z - az) || 1;
    const fx = end.pos.x + ((end.pos.x - ax) / d) * reach, fz = end.pos.z + ((end.pos.z - az) / d) * reach;
    cameraRig.frame(ax, az, fx, fz, { bias: 0.5, margin: now === 'choice' ? 2.6 + last.length * 0.6 : 2.8 });
  }

  /** The fish on the line, painted, half out of the water, each in the next one's jaws. */
  function drawLine(now) {
    lineup.begin();
    chain.line.forEach(({ fish: f }, i) => {
      const half = f.length * 0.5, sx = Math.sin(f.heading) * half, sz = Math.cos(f.heading) * half;
      const y = water.surfaceY(f.pos.x, f.pos.z) + (f.airY > 0 ? f.airY : 0.02);
      const thrash = now === 'fight' ? Math.sin(performance.now() * 0.02 + i * 1.3) * 0.12 * (0.4 + fight.state.tension) : 0;
      lineup.place(i, A.set(f.pos.x + sx, y, f.pos.z + sz), B.set(f.pos.x - sx, y, f.pos.z - sz), { spin: thrash, tint: f.airY > 0 ? 1 : 0.55, opacity: 0.96 });
    });
  }

  // Countering a superpower is the most masterful thing you can do in a fight.
  events.on('power:end', ({ success, remote } = {}) => { if (success && !remote) mastery?.countered(); });

  const api = {
    start, update, makePower,
    choose(leave) { return chain ? chain.choose(leave) : false; },
    get active() { return Boolean(fight || tease); },
    get teasing() { return Boolean(tease); },
    get fight() { return fight; },
    get chain() { return chain; },
    get surge() { return surge; },
    get minigames() { return minigames; },
    get mastery() { return mastery; },
    get bowWindow() { return Boolean(fight?.state.bowWindow); },
    get hookedFish() { return chain?.line[0].fish ?? tease?.fish ?? null; },
    /** What the reel button should say: null while there is nothing to reel. */
    get cue() {
      if (!chain || chain.phase !== 'fight') return null;
      const s = fight.state;
      const go = Boolean(s.tell?.hostile) || s.tension > 0.86 || (s.move && (s.move.pull ?? 1) >= 1.2);
      return go ? 'letgo' : 'reel';
    },
    get yaw() { return tease ? Math.atan2(lure.pos.x - player.position.x, lure.pos.z - player.position.z) : fight?.state.angle ?? 0; },
    get tension() { return tease ? 1 : fight?.state.tension ?? 0; },
    /** Tests: end the fight now. 'caught' beats the fish and hauls in; anything else snaps for good. */
    force(status) {
      if (!chain) return false;
      if (status === 'caught') {
        if (chain.phase === 'fight') { fight.state.status = 'beaten'; fight.state.stamina = 0; chain.beaten(); }
        chain.choose(false);
        if (chain.phase === 'haul') finish('haul');
      } else { if (chain.phase === 'fight') chain.snapped(); if (chain) finish('over'); }
      return true;
    },
    /** Tests: the fish is spent now (opens the choice). */
    beat() { if (chain?.phase !== 'fight') return false; fight.state.status = 'beaten'; fight.state.stamina = 0; chain.beaten(); return true; },
    snap() { if (chain?.phase !== 'fight') return false; fight.state.status = 'snap'; chain.snapped(); return true; },
    debug,
  };
  return api;
}
