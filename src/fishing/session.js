// One fight from the hook to the haul or the snap: glues the fight, the chain, the superpowers and the
// rare minigames together. The chain's rules are chain.js, the looks fightView.js.
import * as THREE from 'three';
import { createFight, rollCatch } from './fight.js';
import { createChain, heavierBy } from './chain.js';
import { createMastery, updateStreak } from './mastery.js';
import { createMinigames } from './minigames.js';
import { TIER_RANK } from './fishData.js';
import { createPowerRunner, powerFor } from './powers.js';
import { createFightView } from './fightView.js';
import { createTease } from './tease.js';
import { chainConfig, levelFor, tuneFight } from './balance.js';
import { isElemental, variantInfo } from './variants.js';
import { sizeMult, sizeScale, variantMult } from './rarity.js';
import { preloadCard } from './lineup.js';
import { canReward } from '../portal/index.js';

export function createSession(ctx) {
  const { state, events, loop, input, player, island, water, splashes, fishSystem, hud, line, lure, feel, intro, sfx } = ctx;
  const V = new THREE.Vector3();
  const view = createFightView(ctx), tease = createTease(ctx);
  let fight = null, chain = null, mastery = null, minigames = null;
  let perfect = false;
  let played = false;    // the fish before this one had its mini-game
  let first = null;      // the first session's script for this chain (intro.js)
  const debug = { canSave: null };

  // An elemental fish's superpower for the fight.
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

  // --- start -----------------------------------------------------------------------------------
  function start(fish, { quick = false, bait = null } = {}) {
    if (bait?.tease || (fish.info.minRating || 0) > (state.gear?.rating ?? 0)) { tease.start(fish, bait?.rod); return; }
    played = false;
    fishSystem.take(fish);
    fishSystem.setLure(null);
    perfect = Boolean(ctx.cast.last?.perfect);
    const roll = rollCatch(fish.info, perfect, fish.sizeU);
    roll.weight = heavierBy(roll.weight, sizeScale(state, fish.size));
    first = intro.chain();
    const cfg = chainConfig(state);
    const tune = tuneFight(cfg, { level: levelFor(cfg, fish.info.tier, 1), info: fish.info, gear: state.gear });
    if (first) tune.secs = Math.min(tune.secs, 2.8);
    fight = createFight({
      fish, tune, island: fishSystem.sea, water, splashes, playerPos: player.position, gear: state.gear || {}, safe: Boolean(first),
      castAngle: Math.atan2(lure.pos.x - player.position.x, lure.pos.z - player.position.z),
      hooks: {
        shake: (a) => feel.shake(a, 0.3),
        tell: (id, m, tell) => { events.emit('fight:tell', { move: id, hostile: tell.hostile, seconds: tell.dur }); if (tell.hostile) feel.buzz('warn'); },
        move: (id, m) => { if (m.air) sfx('splash', m.air.height > 1 ? 1.4 : 0.5); },
        bow: () => { hud.toast('Bowed!', 0.8); feel.buzz('good'); mastery?.bow(); },
        thrash: () => sfx('splash', 0.4),
      },
    });
    if (first) fight.state.nextMove = 99;
    chain = createChain({
      state, events, fishSystem, island: fishSystem.sea, playerPos: player.position, fight, hooked: fish, roll, intro: first, seaOut: bait?.out ?? 99,
      hooks: { canSave: () => debug.canSave ?? canReward('save_chain'), ripple: (x, z, st) => water.addRipple(x, z, st), choice: onChoice, choiceEnd: onChoiceEnd, lunge: onLunge, strike: onStrike, lost: onLost, saved: onSaved },
    });
    newLink(fish);
    hud.fight.slam(special(fish));
    if (quick) mastery.strike();
    sfx('hook');
    feel.buzz('hook');
    feel.hit(0.05);
    events.emit('hook:result', { fishId: fish.id, success: true });
    events.emit('fight:start', { fishId: fish.id, variant: fish.variant || 'basic', size: fish.size || 'normal', weight: roll.weight, sizeClass: roll.sizeClass, strength: Math.round(roll.strength * (fish.behaviour.pull ?? 0.4) * 100) / 100 });
    ctx.setMode('fight');
    ctx.controls.adopt();
    player.pose('reel');
  }

  /** The multipliers a fish brings by itself, as words to slam on the screen. */
  function special(fish) {
    const out = [];
    const v = variantMult(state, fish.variant), z = sizeMult(state, fish.size);
    if (z > 1) out.push({ big: `x${z}`, small: fish.size, kind: 'size' });
    if (v > 1) out.push({ big: `x${v}`, small: variantInfo(state, fish.variant).name || fish.variant, kind: 'mutation', color: state.data?.variantsLook?.[fish.variant]?.color });
    return out;
  }

  /** The first fish are only for learning to reel: hardly any special moves, no mini-games but a monster's. */
  const isNew = () => (state.profile?.stats?.caught || 0) < 7;

  /** The tricks of this kind of fish (minigames.js), and what winning one does to the haul. */
  function makeTricks(fishId, more = {}) {
    return createMinigames({
      state, fight, fishId, ease: isNew() ? 1.35 : 1, count: state.data?.fish?.[fishId]?.tier === 'monster' ? 9 : 1, ...more, size: () => ({ W: ctx.hudRoot.clientWidth, H: ctx.hudRoot.clientHeight }),
      hooks: {
        start: () => { feel.buzz('warn'); sfx('tick'); ctx.controls.fresh(); },
        hit: (ok) => { if (ok) sfx('tick'); feel.buzz(ok ? 'tick' : 'warn'); },
        end: (ok, perfect) => {
          feel.shake(ok ? 0.12 : 0.3, 0.3);
          if (!ok) return;
          mastery?.countered();
          const mult = chainConfig(state).skill[perfect ? 'perfect' : 'good'];
          chain.addSkill(mult);
          hud.fight.slam([{ big: `x${mult}`, small: perfect ? 'Perfect!' : 'Skill', kind: 'skill', color: '#5df0c8' }]);
          feel.hit(0.06, 0.4, 0.4); sfx('perfect');
          events.emit('fight:skill', { mult, perfect: Boolean(perfect) });
        },
      },
    });
  }

  /** Everything that starts fresh with each fish that joins the line. */
  function newLink(fish) {
    const tune = fight.tune;
    if (isNew()) tune.special *= 0.35;
    view.lineup.add(fish.info.model || fish.id, state.data?.variantsLook?.[fish.variant]);
    mastery = createMastery({ state, fight, hooks: { grade: (g) => { if (g.id === 'perfect') { sfx('perfect'); feel.buzz('good'); } } } });
    // Every kind of fish has its own trick (data/tricks.json). A new kind always shows it, a common one you
    // know not every time. The first chain is only for learning to reel, the next ones are more forgiving.
    const known = (state.profile?.fishdex?.[fish.id]?.count ?? state.profile?.fishdex?.[fish.id]?.caught ?? 0) > 1;
    // Never two fish in a row, only the monsters play all of theirs.
    const chance = state.data?.tricks?.chance?.[fish.info.tier] ?? 1;
    const plays = !first && !played && (!known || Math.random() < chance);
    played = plays;
    minigames = plays ? makeTricks(fish.id) : null;
    // An elemental fish only uses its power once the chain is under way, or if it is a big one.
    fight.setPower(tune.level >= 2 || fish.info.tier !== 'common' ? makePower(fish) : null);
  }

  // --- the chain's moments ---------------------------------------------------------------------
  function onChoice() {
    ctx.controls.drop();
    ctx.refresh();
    feel.hit(0.06, 0.4, 0.7);
    loop.setTimeScale(0.55, 8);
    feel.buzz('choice');
    const h = chain.hunter;
    if (!h) return;
    preloadCard(h.info.model || h.id);
    events.emit('chain:hunter', { uid: h.uid, fishId: h.id, length: h.length, tier: h.info.tier, glow: chain.next.glow, object: h.object });
  }
  function onChoiceEnd() {
    hud.fight.setChoice(null);
    hud.fight.setHand(null);
    loop.setTimeScale(1, 12);
  }
  function onLunge() { feel.slow(0.35, 0.5); feel.shake(0.15, 0.5); }
  function onStrike({ x, z, count, mult, monster, fish, size }) {
    splashes.splash(x, z, Math.min(3.2, 1.4 + size * 0.35));
    water.addRipple(x, z, 2.2); water.addRipple(x, z, 1.3, 0.18); water.addRipple(x, z, 0.8, 0.34);
    feel.hit(0.12, 0.25, monster ? 0.8 : 0.4);
    feel.shake(monster ? 1.2 : 0.5 + count * 0.1, monster ? 0.9 : 0.45);
    feel.buzz(monster ? 'monster' : 'strike');
    newLink(fish);
    hud.fight.slam([{ big: `x${mult}`, small: `${count} fish`, kind: 'chain' }, ...(monster ? [{ big: `x${chainConfig(state).monsterMult}`, small: 'sea monster', kind: 'monster' }] : []), ...special(fish)]);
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
    const row = chain.line;
    loop.setTimeScale(1, 10);
    if (how === 'haul') {
      const { star, ...haul } = chain.result();
      const payloads = haul.fish.map((e, i) => ({ ...e, islandId: state.world.islandId, perfectCast: perfect, chain: { index: i + 1, count: haul.count, mult: haul.mult } }));
      updateStreak(state, 'caught', haul.count >= 3 ? { streak: 1 } : null);
      ctx.showCatch(row.map((l) => l.fish), { payloads, haul, star });
    } else {
      updateStreak(state, 'snap', null);
      for (const l of row) events.emit('fish:lost', { fishId: l.fish.id, variant: l.fish.variant || 'basic', reason: 'snap' });
      hud.toast('Snap!', 1.4);
      chain.release();
    }
    chain.dispose();
    fight.power?.stop(fight);
    fight = chain = mastery = minigames = null;
    view.clear();
    if (how !== 'haul') ctx.home();
  }

  // --- every frame -----------------------------------------------------------------------------
  function update(dt, realDt, inp) {
    if (tease.active) { tease.update(dt); return; }
    if (!fight) return;
    const held = ctx.modal || ctx.paused;
    const phase = chain.phase;
    if (phase === 'fight' && !held) {
      mastery.update(dt, inp);
      minigames?.update(dt, { downs: inp.downs, swipes: inp.swipes, origin: inp.origin, point: inp.point, held: inp.reeling, steer: inp.steer });
      if (minigames?.pending) fight.state.stamina = Math.max(0.08, fight.state.stamina);
      const status = fight.update(dt, { ...inp, reeling: inp.reeling && !minigames?.busy, busy: Boolean(minigames?.busy) });
      if (status === 'beaten') chain.beaten(); else if (status === 'snap') chain.snapped();
    } else if (phase !== 'lost' && !held) fight.rest(dt);
    const done = chain.update(held ? 0 : dt, realDt, held);
    if (done) { finish(done); return; }
    view.update(dt, realDt, inp, { chain, fight, firstTime: Boolean(first), cue: api.cue });
  }

  // Countering a superpower is the most masterful thing you can do in a fight.
  events.on('power:end', ({ success, remote } = {}) => { if (success && !remote) mastery?.countered(); });

  /** Tests: the fish is spent, or the line goes, right now. */
  function force(status) {
    if (chain?.phase !== 'fight') return false;
    fight.state.status = status;
    if (status === 'beaten') { fight.state.stamina = 0; chain.beaten(); } else chain.snapped();
    return true;
  }

  const api = {
    start, update, debug,
    choose(leave) { return chain ? chain.choose(leave) : false; },
    get teasing() { return tease.active; },
    get fight() { return fight; },
    get chain() { return chain; },
    get minigames() { return minigames; },
    get mastery() { return mastery; },
    /** Tests: play trick number i of this fish now. */
    playTrick(fishId, i = 0) { if (!fight) return false; minigames = makeTricks(fishId, { count: 9 }); const p = state.data.tricks.fish[fishId].play[i]; return minigames.force(p[0], p[1]); },
    get bowWindow() { return Boolean(fight?.state.bowWindow); },
    get hookedFish() { return chain?.line[0].fish ?? tease.fish; },
    /** What the reel button should say: null while there is nothing to reel. */
    get cue() {
      if (!chain || chain.phase !== 'fight') return null;
      if (minigames?.busy) return null;
      const s = fight.state;
      return s.tell?.hostile || s.tension > s.zone[1] + 0.05 || (s.move && (s.move.pull ?? 1) >= 1.2) ? 'letgo' : 'reel';
    },
    get yaw() { return tease.active ? Math.atan2(lure.pos.x - player.position.x, lure.pos.z - player.position.z) : fight?.state.angle ?? 0; },
    get tension() { return tease.active ? 1 : fight?.state.tension ?? 0; },
    beat: () => force('beaten'),
    snap: () => force('snap'),
    /** Tests: end the fight now. 'caught' beats the fish and hauls in; anything else snaps for good. */
    force(status) {
      if (!chain) return false;
      if (status === 'caught') { force('beaten'); chain.choose(false); if (chain.phase === 'haul') finish('haul'); } else { force('snap'); finish('over'); }
      return true;
    },
  };
  return api;
}
