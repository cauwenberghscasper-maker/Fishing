// Fishing controller: explore → aim → cast → wait → fight (the chain) → catch → explore.
//   cast.js      aiming, tap casts, the lure, the hook, chests
//   session.js   the fight and the chain (fight.js, chain.js, balance.js)
//   catchShow.js the haul: every fish in one line
//   controls.js  one thumb, or mouse and keyboard
// Events: docs/MAKEOVER.md (the chain) and docs/INTERFACES.md (everything else).
import * as THREE from 'three';
import { createAim } from './aim.js';
import { createLine } from './line.js';
import { createRod } from './rod.js';
import { createHud } from './hud.js';
import { createCast } from './cast.js';
import { createSession } from './session.js';
import { createControls } from './controls.js';
import { createCatchShow } from './catchShow.js';
import { preloadCard } from './lineup.js';
import { createFeel } from './feel.js';
import { createIntro } from './intro.js';
import { createTreasure } from './treasure.js';
import { createGlow } from './glow.js';
import { glowLevel, sizeScale } from './rarity.js';
import { chainConfig } from './balance.js';
import { frameFor } from './hudFrame.js';
import { installDebug } from './debug.js';
import { monsterPoint } from './offshore.js';
import { createHowto } from './howto.js';
import { audio } from '../core/audio.js';
import { loadModel, pickAsset } from '../core/assets.js';
import { onPlatformState } from '../portal/index.js';

const CAMERA = { explore: 'explore', aim: 'aim', wait: 'wait', fight: 'fight', catch: 'catch' };

export function createFishing({ state, events, loop, input, cameraRig, player, island, water, splashes, fishSystem, under, surface, hudRoot }) {
  const hud = createHud({ root: hudRoot, onChoose: (leave) => session.choose(leave) });
  const aim = createAim({ island, fishSystem, water, state });
  const line = createLine();
  const rod = createRod();
  surface.add(aim.group, line.mesh);
  under.add(rod.root);
  const lure = { pos: new THREE.Vector3(), model: null, dip: 0, bobTimer: 0, inWater: false };
  const tip = new THREE.Vector3(), hand = new THREE.Vector3(), V = new THREE.Vector3();
  const treasure = createTreasure({ under, surface, island, water, splashes, events, audio });
  events.on('treasure:closed', () => treasure.close());

  let mode = 'explore', quiet = 0;
  let modal = false;
  let paused = false;
  let after = null;        // the haul is out: { t, opened, closed } waiting for the UI's reveal
  let stage = null;        // the rarity show before the haul is told: { t, seconds, payloads, haul }
  let ambient = false;     // the first session's monster swam by

  const ctx = {
    state, events, loop, input, cameraRig, player, island, water, splashes, fishSystem, surface, hud, hudRoot, line, rod, lure, tip, aim, treasure,
    feel: createFeel({ state, loop, cameraRig }),
    intro: createIntro({ state }),
    sfx: (name, ...args) => { try { audio[name]?.(...args); } catch { /* sound never stops the game */ } },
    sea: null,
    get mode() { return mode; },
    get modal() { return modal; },
    get paused() { return paused; },
    setMode, home, refresh, screenOf,
    fisherOnScreen: () => screenOf(V.set(player.position.x, player.position.y + 0.9, player.position.z)),
    hooked: (fish, how) => session.start(fish, how),
    showCatch, skipShow,
  };
  const { feel, intro, sfx } = ctx;
  const howto = createHowto({ state, events, root: hudRoot });
  ctx.howto = howto;
  const cast = createCast(ctx);
  ctx.cast = cast;
  const session = createSession(ctx);
  const controls = createControls(ctx, { cast, session });
  ctx.controls = controls;
  const show = createCatchShow({ surface, water, splashes, cameraRig, rod, hooks: { landed, scale: (size) => sizeScale(state, size), look: (v) => state.data?.variantsLook?.[v] } });
  const glow = createGlow({ surface, water, events });
  const seen = [0, 0, 0, 0, 0];   // how often each level of the rarity show has played
  ctx.session = session;

  async function loadGear(itemId) {
    await rod.load(itemId);
    if (lure.model) return;
    const id = pickAsset('world', ['bobber', 'float', 'lure']) || pickAsset('character', ['bobber', 'float', 'lure']);
    if (!id) return;
    const m = await loadModel(pickAsset('world', [id]) ? 'world' : 'character', id);
    if (!m || lure.model) return;
    lure.model = m.scene;
    lure.model.visible = false;
    surface.add(lure.model);
  }

  function setMode(next) {
    mode = next;
    state.world.mode = modal && next === 'explore' ? 'menu' : next;
    cameraRig.setMode(CAMERA[next] || 'explore');
    const busy = next !== 'explore';
    if (busy) input.lock('fishing'); else input.unlock('fishing');
    player.lockMovement(busy);
    refresh();
  }

  /** Back on the shore, line in. */
  function home() {
    line.hide();
    lure.inWater = false;
    player.pose(null);
    controls.drop();
    setMode('explore');
  }

  function refresh() {
    if (mode === 'explore') hud.setMainLabel('Cast', { ariaLabel: 'Tap to cast, or drag to aim' });
    else if (mode === 'aim') hud.setMainLabel('Aim');
    else if (mode === 'wait') hud.setMainLabel(fishSystem.biteProgress() ? 'Hook!' : '', { hidden: cast.busy, ariaLabel: 'Hook the fish' });
    else if (mode === 'fight') {
      const cue = session.cue;
      hud.setMainLabel('Reel', { hidden: !cue, ariaLabel: 'Hold to reel, let go when the fish runs' });
    } else hud.setMainLabel('', { hidden: true });
  }

  function screenOf(v) {
    V.copy(v).project(cameraRig.camera);
    return { x: (V.x * 0.5 + 0.5) * hudRoot.clientWidth, y: (-V.y * 0.5 + 0.5) * hudRoot.clientHeight, visible: V.z < 1 };
  }

  // --- the haul --------------------------------------------------------------------------------
  function showCatch(fish, result) {
    setMode('catch');
    for (const f of fish) fishSystem.finish(f, 'held');
    show.start(fish, result);
    feel.hit(0.08, 0.38, 0.9 + fish.length * 0.12);
    feel.shake(0.4 + fish.length * 0.14, 0.45);
    feel.buzz('haul');
    sfx('splash', 1.4 + fish.length * 0.3);
    player.pose('struggle');
    const c = chainConfig(state).show, { payloads, haul, star } = result, level = haul.show;
    const seconds = c.seconds[level] * (seen[level]++ || state.settings?.calm ? c.again : 1);
    stage = { t: 0, seconds, payloads, haul, skipped: false };
    events.emit('rarity:show', { level, fishId: star.fishId, variant: star.variant, size: star.size, odds: star.odds, count: haul.count, seconds, object: fish.find((f) => f.id === star.fishId)?.object });
  }

  /** The whole line hangs in the air. */
  function landed(fish) {
    for (const f of fish) events.emit('fish:landed-show', { uid: f.uid, fishId: f.id, variant: f.variant || 'basic', object: f.object });
  }

  // The rarity show plays first (world and sound), then the catch is told. A tap skips ahead.
  function updateStage(realDt) {
    stage.t += realDt;
    if (stage.t >= stage.seconds * 0.55) show.light();
    if (stage.t < stage.seconds) return;
    const { payloads, haul } = stage;
    stage = null;
    after = { t: 0, opened: modal, closed: false };
    for (const p of payloads) events.emit('fish:caught', p);
    events.emit('chain:haul', haul);
  }
  function skipShow() {
    if (stage && stage.t > 0.25 && !stage.skipped) { stage.skipped = true; stage.seconds = Math.min(stage.seconds, stage.t + 0.35); show.light(); events.emit('rarity:skip', {}); } else if (after && !modal && after.t > 0.2) after.closed = true;
  }

  function updateCatch(dt, realDt) {
    const head = show.update(dt);
    if (head) { lure.pos.copy(head); line.setTension(1); line.setLength(tip.distanceTo(head)); }
    const p = player.position, a = show.anchor;
    if (a) {
      const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz) || 1, r = show.reach + 1.2;
      cameraRig.frame(p.x, p.z, p.x + (dx / d) * r, p.z + (dz / d) * r, { bias: 0.55, margin: 2.6 });
    }
    if (stage) updateStage(realDt);
    if (!after) return;
    if (modal) after.opened = true;
    after.t += modal ? 0 : realDt;
    // The reveal closed (or there was none): let go of the catch.
    if (after.closed || (after.opened && !modal && after.t > 0.05) || after.t > 1.4) {
      for (const f of [...fishSystem.list]) if (f.held) fishSystem.finish(f, 'caught');
      show.stop();
      after = null;
      home();
    }
  }
  events.on('reveal:closed', () => { if (after) after.closed = true; });

  // --- the world around it ---------------------------------------------------------------------
  events.on('ui:modal', ({ open } = {}) => {
    modal = Boolean(open);
    if (modal) {
      if (mode === 'aim') cast.cancelAim();
      controls.drop();
      if (mode === 'explore') state.world.mode = 'menu';
    } else if (mode === 'explore' && state.world.mode === 'menu') state.world.mode = 'explore';   // not while a building is being placed
  });
  onPlatformState?.((s) => { paused = Boolean(s?.paused); if (paused) controls.drop(); });

  // Rod condition: said plainly, once (the shop counter repairs it).
  events.on('gear:strained', () => setTimeout(() => hud.toast('Your rod creaks. Mend it at the shop', 2.2), 2200));
  events.on('gear:broken', () => setTimeout(() => { sfx('snap'); hud.toast('Your rod broke! Mend it at the shop', 2.6); }, 2200));

  fishSystem.onNibble(() => { lure.dip = 0.1; sfx('nibble'); feel.buzz('tick'); });
  events.on('bite', ({ fishId } = {}) => {
    sfx('bite');
    feel.buzz('bite');
    cameraRig.shake(0.18);
    if (fishId) preloadCard(fishId);
    refresh();
  });

  // New player who has not cast for a while: something huge shows itself, far out: a longer throw will reach it.
  let passing = null;
  function monsterPasses(realDt) {
    if (passing) { passing.t -= realDt; const f = passing.fish; if (passing.t <= 0 || f.gone || input.joystick.active) passing = null; else cameraRig.frame(player.position.x, player.position.z, f.pos.x, f.pos.z, { bias: 0.6, margin: 5 }); return; }
    if (ambient || !intro.active || intro.teased || intro.view.t < intro.tease.after || mode !== 'explore' || modal) return;
    ambient = true;
    const spot = monsterPoint(island, player.position.x, player.position.z, true);
    intro.passed();
    if (!spot) return;
    const f = fishSystem.spawn(intro.tease.fish, spot.x, spot.z);
    if (!f) return;
    f.heading = Math.PI / 2;
    f.fade = 0.5;
    passing = { fish: f, t: 3 };
    hud.toast('Monsters live far out', 2.6);
    feel.shake(0.3, 1.2);
    feel.buzz('monster');
    events.emit('monster:seen', { uid: f.uid, fishId: f.id });
  }

  // --- frame -----------------------------------------------------------------------------------
  function poseRod(realDt) {
    player.handAnchor.getWorldPosition(hand);
    let yaw = player.facing, pitch = 0.78, bend = 0.04;
    const towards = (v) => Math.atan2(v.x - player.position.x, v.z - player.position.z);
    if (mode === 'aim') {
      const p = aim.power;
      pitch = 0.9 + p * 0.95;            // drawn back over the shoulder
      bend = 0.05 + p * 0.25;            // the rod loads up as you pull
      if (aim.info.hasAim) yaw = towards(aim.target);
    } else if (mode === 'wait') {
      pitch = cast.flying ? 0.35 : 0.62;
      bend = fishSystem.biteProgress() ? 0.55 : 0.08 + lure.dip * 2;
      yaw = towards(lure.pos);
    } else if (mode === 'fight') {
      const T = session.tension, load = Math.min(0.25, ((session.chain?.count || 1) - 1) * 0.07);
      pitch = 0.95 + T * 0.25;
      bend = 0.18 + T * 0.8 + load;
      yaw = session.yaw + Math.sin(performance.now() * 0.03) * T * 0.025;
    } else if (mode === 'catch') {
      pitch = 1.15;
      bend = 0.75;
      yaw = towards(show.anchor || lure.pos);
    }
    if (mode !== 'explore' && mode !== 'aim') player.faceTowards(player.position.x + Math.sin(yaw), player.position.z + Math.cos(yaw));
    rod.pose(hand, yaw, pitch, bend, realDt);
    rod.tipWorld(tip);
  }

  /** Something rare on its way: it glows before you know what it is. */
  function updateGlow(realDt) {
    const h = session.chain?.hunter, f = h || (mode === 'wait' && !cast.busy ? fishSystem.engaged : session.teasing ? session.hookedFish : null);
    glow.follow(f, f ? glowLevel(state, { fishId: f.id, variant: f.variant, size: f.size }) : 0);
    glow.update(realDt);
  }

  function update(dt, realDt) {
    if (ctx.sea) treasure.sync(ctx.sea.spots);
    treasure.update(dt, performance.now() / 1000);
    feel.update(realDt);
    intro.update(realDt);   // menus count too: the monster comes soon after the shop
    poseRod(realDt);
    const inp = controls.read();
    if (mode === 'aim' || mode === 'wait') { if (!modal || mode === 'aim') cast.update(dt, realDt); } else if (mode === 'fight') session.update(dt, realDt, inp);
    else if (mode === 'catch') updateCatch(dt, realDt);
    else { cameraRig.setFocus(player.position.x, 0, player.position.z); monsterPasses(realDt); }

    if (line.active) {
      if (mode === 'wait') line.setTension(cast.hauling ? 0.75 : fishSystem.biteProgress() ? 0.6 : 0);
      line.update(dt, tip, lure.pos, cameraRig.camera, (x, z) => water.surfaceY(x, z));
    }
    if (lure.model) {
      lure.model.visible = line.active && mode !== 'catch';
      lure.model.position.copy(lure.pos);
    }
    // The very first hint: a hand taps the water, up the screen from the fisher.
    // Later too, when somebody who has not caught much yet stands still: there is no cast button to point at.
    quiet = mode === 'explore' && !modal && !input.joystick.active && !document.querySelector('.hint:not([hidden])') ? quiet + realDt : 0;
    const free = mode === 'explore' && !modal && !passing && state.world.mode === 'explore', caught = state.profile?.stats?.caught ?? 0;
    const spotFor = () => { const s = cast.goodSpot(); return s ? screenOf(new THREE.Vector3(s.x, 0, s.z)) : null; };
    howto.update(realDt, { free, stickOn: free || (mode === 'wait' && !cast.busy && !modal), waiting: mode === 'wait' && !cast.busy && !modal, holdK: cast.holdK, busyHint: Boolean(document.querySelector('.hint:not([hidden])')), joystick: input.joystick, moving: free && Math.hypot(input.moveVector().x, input.moveVector().y) > 0.2, caught, water: free && howto.wantsThrow ? spotFor() : null });
    if (free && !howto.wantsThrow && quiet > 6 && caught < 15) {
      const s = cast.goodSpot();
      if (s) { const p = screenOf(new THREE.Vector3(s.x, 0, s.z)); hud.fight.setHand({ x: p.x, y: Math.max(hudRoot.clientHeight * 0.2, p.y) }); }
    } else if (mode !== 'fight') hud.fight.setHand(null);
    updateGlow(realDt);
    hud.draw(frameFor(ctx), realDt);
    line.setLight(1);
  }

  setMode('explore');
  // The world's own messages (seasons, hot spots, grounds) wait for a quiet moment: never over a cast
  // or a fight, and not in the first session.
  const quietHud = { ...hud, toast: (text, sec) => { if (mode === 'explore' && !intro.active) hud.toast(text, sec); } };
  const api = {
    hud: quietHud, rod, line, aim, loadGear, update,
    get mode() { return mode; },
    get fight() { return session.fight; },
    get lure() { return lure; },
    refresh,
    get fightFishUid() { return session.hookedFish?.uid ?? null; },
    setSea(s) { ctx.sea = s; },
    // Co-op: a friend helps land the fish (net:help).
    helpFromFriend() {
      const f = session.fight;
      if (!f || f.state.status !== 'fighting') return;
      f.state.stamina = Math.max(0, f.state.stamina - 0.08);
      f.state.tension = Math.max(0.2, f.state.tension - 0.1);
      hud.toast('A friend lends a hand!', 1.0);
    },
  };
  return installDebug(api, ctx);
}
