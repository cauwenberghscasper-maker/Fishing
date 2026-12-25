// From the shore to the bite: aiming (drag from the fisher or the cast button), tap-on-water casts, the
// lure's flight, the short wait, the hook, reeling in an empty line, and sunken chests.
import * as THREE from 'three';
import { fishInfo } from './fishData.js';

import { MONSTER_SEA, offshore, takesAt } from './offshore.js';

const HOLD = 0.45;   // hold this long while you wait: the line comes back in
const AIM_TIME_SCALE = 0.25;
const clamp = THREE.MathUtils.clamp;

export function createCast(ctx) {
  const { state, events, loop, cameraRig, player, island, water, splashes, fishSystem, hud, line, rod, lure, tip, aim, treasure, feel, intro, sfx } = ctx;
  const flight = { active: false, t: 0, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), apex: 2, cast: null };
  let retrieve = null;    // the empty line coming back
  let haul = null;        // a sunken chest coming up on the line
  let hold = null;        // press-and-hold while waiting reels the line in; a tap twitches the lure
  let last = null;        // the last cast
  let toldDeep = false;
  let bait = null;        // the lure object the fish system reads
  const V = new THREE.Vector3();

  // --- where to ------------------------------------------------------------------------------
  const wet = (x, z) => island.waterDepthAt(x, z) >= 0.5 && !island.deckAt(x, z);
  const reach = () => state.gear?.castDistance || 14;

  /** The nearest castable water to a point, within the rod's reach. */
  function waterNear(x, z) {
    const p = player.position;
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
    const want = clamp(d, 2.5, reach());
    for (let off = 0; off < reach(); off += 0.5) {
      for (const r of [want + off, want - off]) {
        if (r < 2 || r > reach()) continue;
        const wx = p.x + (dx / d) * r, wz = p.z + (dz / d) * r;
        if (wet(wx, wz)) return { x: wx, z: wz };
      }
    }
    return null;
  }

  /** A good cast without aiming: a fish in reach, else open water in front: down the screen,
   *  where nothing stands between the camera and the fish. Behind the island only when there is nothing else. */
  function goodSpot() {
    const p = player.position;
    const near = fishSystem.list
      .filter((f) => !f.controlled && !f.gone && !(f.info.minRating > (state.gear?.rating ?? 0)))
      .map((f) => ({ x: f.pos.x, z: f.pos.z, d: Math.hypot(f.pos.x - p.x, f.pos.z - p.z) }))
      .filter((o) => o.d > 3 && o.d < reach() && wet(o.x, o.z))
      .map((o) => ({ ...o, cost: o.d + Math.max(0, p.z + 1.5 - o.z) * 2.5 }))
      .sort((a, b) => a.cost - b.cost)[0];
    if (near && !intro.wantsCast) return near;
    for (const a of [0, 0.35, -0.35, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, 3.1]) {
      for (const k of [0.65, 0.85, 1, 0.5]) {
        const x = p.x + Math.sin(a) * reach() * k, z = p.z + Math.cos(a) * reach() * k;
        if (island.waterDepthAt(x, z) > 1.2 && !island.deckAt(x, z)) return { x, z };
      }
    }
    return waterNear(p.x, p.z + reach());
  }

  // --- aim -----------------------------------------------------------------------------------
  /** at: the water under the finger. The ring is there at once, and letting go throws. */
  function beginAim(x, y, at = null) {
    if (ctx.mode !== 'explore' || ctx.modal) return false;
    aim.begin(x, y, at);
    loop.setTimeScale(AIM_TIME_SCALE, 6);
    ctx.setMode('aim');
    player.pose('castWind', { once: true, then: 'aimLoop', timeScale: 1.6 });
    events.emit('aim:start', {});
    return true;
  }

  function endAim() {
    const direct = aim.direct, quick = !direct && !aim.info.hasAim && aim.moved < 14;
    const to = { x: aim.target.x, z: aim.target.z }, seen = aim.info.hasAim, r = aim.release();
    loop.setTimeScale(1, 10);
    // A plain tap on the button (or the fisher) casts to a good spot by itself.
    // Pointing at the water always throws: too shallow or a deck there means the nearest good water.
    const near = direct && r.cancelled ? (seen && waterNear(to.x, to.z)) || goodSpot() : null;
    const spot = quick ? goodSpot() : near ?? (r.cancelled ? null : r);
    events.emit('aim:end', { cancelled: !spot });
    if (!spot) {
      if (r.reason === 'land') hud.toast('No water there');
      player.pose(null);
      ctx.setMode('explore');
      return;
    }
    startFlight(quick || near ? asCast(spot.x, spot.z, false) : r);
  }

  function cancelAim() {
    if (ctx.mode !== 'aim') return;
    aim.end();
    loop.setTimeScale(1, 10);
    events.emit('aim:end', { cancelled: true });
    player.pose(null);
    ctx.setMode('explore');
  }

  function asCast(x, z, perfect) {
    const distance = Math.hypot(x - player.position.x, z - player.position.z);
    return { x, z, perfect, depth: island.waterDepthAt(x, z), distance, apex: 1.2 + distance * 0.2 };
  }

  /** Cast straight to a point (tap on the water). Returns false when there is no water that way. */
  function castTo(x, z, perfect = false) {
    if (ctx.mode !== 'explore' || ctx.modal) return false;
    const spot = waterNear(x, z);
    if (!spot) return false;
    events.emit('aim:start', {});
    events.emit('aim:end', { cancelled: false });
    startFlight(asCast(spot.x, spot.z, perfect));
    return true;
  }

  /** Five hauls with the same rod (not the very first one): now something bites that it cannot hold. */
  function rodTest() {
    const need = intro.active ? null : state.economy?.rodNeeded?.();
    return need ? { tease: true, fishId: need.fishId, rod: need } : {};
  }

  // --- flight --------------------------------------------------------------------------------
  function startFlight(cast) {
    rod.tipWorld(tip);
    Object.assign(flight, { active: true, t: 0, dur: Math.min(1.1, 0.42 + cast.distance * 0.022), apex: cast.apex, cast });
    flight.from.copy(tip);
    flight.to.set(cast.x, 0, cast.z);
    lure.pos.copy(tip);
    lure.inWater = false;
    line.show(tip, lure.pos, 0.3);
    player.pose('cast', { once: true });
    player.faceTowards(cast.x, cast.z);
    ctx.setMode('wait');
  }

  function updateFlight(dt) {
    flight.t += dt;
    const k = Math.min(1, flight.t / flight.dur);
    lure.pos.lerpVectors(flight.from, flight.to, k);
    lure.pos.y += flight.apex * 4 * k * (1 - k);
    line.setLength(flight.from.distanceTo(lure.pos) * 1.08 + 0.3);
    if (k >= 1) land();
  }

  function land() {
    flight.active = false;
    const c = flight.cast;
    last = { ...c };
    lure.inWater = true;
    lure.pos.set(c.x, water.surfaceY(c.x, c.z), c.z);
    splashes.splash(c.x, c.z, 0.8);
    water.addRipple(c.x, c.z, 1.0);
    water.addRipple(c.x, c.z, 0.5, 0.25);
    sfx('plop');
    cameraRig.shake(0.08);
    // Landed on a sunken chest (sea.js): it comes up on the line instead of a fish.
    const chest = ctx.sea?.claimChest?.(c.x, c.z);
    if (chest) { startHaul(chest); return; }
    intro.cast();
    const out = offshore(island, c.x, c.z), deep = out >= MONSTER_SEA;
    bait = { x: c.x, z: c.z, perfect: c.perfect, attraction: state.gear?.baitAttraction || 1, ...rodTest(), ...intro.lure(deep) };
    if (bait.tease && !takesAt(fishInfo(state, bait.fishId), out)) bait.fishId = out >= 12 ? 'rigging_shark' : 'hullback_sunfish';   // the big ones stay far out
    if (deep && !toldDeep) { toldDeep = true; hud.toast('Monster water!', 1.6); }
    fishSystem.setLure(bait);
    events.emit('cast:land', { x: c.x, z: c.z, depth: Math.round(c.depth * 100) / 100, perfect: Boolean(c.perfect) });
    if (c.perfect) { hud.toast('Perfect cast', 1.1); sfx('perfect'); }
    rod.tipWorld(tip);
    line.setLength(tip.distanceTo(lure.pos) * 1.05);
    player.pose('waitIdle');
    ctx.refresh();
  }

  // --- sunken chest --------------------------------------------------------------------------
  function startHaul(spot) {
    fishSystem.setLure(null);
    hud.toast(spot.chest === 'gold' ? 'A golden chest!' : 'A chest!', 1.6);
    sfx('perfect');
    feel.buzz('haul');
    const p = player.position, dx = spot.x - p.x, dz = spot.z - p.z, d = Math.hypot(dx, dz) || 1;
    haul = { t: 0, spot, c: null, from: new THREE.Vector3(spot.x, -1.2, spot.z), to: new THREE.Vector3(p.x + (dx / d) * 1.3, 0, p.z + (dz / d) * 1.3), dur: clamp(d * 0.06, 1.3, 3) };
    treasure.lift(spot).then((c) => { if (haul) haul.c = c; else c.group.removeFromParent(); });
    player.pose('reel');
  }

  function updateHaul(dt) {
    const H = haul, pos = lure.pos, rise = 0.9;
    H.t += dt;
    rod.tipWorld(tip);
    if (H.t < rise) {
      const k = H.t / rise;
      pos.set(H.from.x, THREE.MathUtils.lerp(H.from.y, 0, k * k), H.from.z);
      if (Math.random() < dt * 14) splashes.splash(H.from.x + (Math.random() - 0.5), H.from.z + (Math.random() - 0.5), 0.3);
      if (Math.random() < dt * 6) water.addRipple(H.from.x, H.from.z, 0.6);
      cameraRig.shake(0.02);
    } else {
      const k = Math.min(1, (H.t - rise) / H.dur);
      pos.lerpVectors(V.set(H.from.x, 0, H.from.z), H.to, k * k * (3 - 2 * k));
      pos.y = Math.max(water.surfaceY(pos.x, pos.z) - 0.1, 0) + Math.sin(k * Math.PI) * 0.8 * (k > 0.7 ? 1 : 0.3);
      if (Math.random() < dt * 10 && k < 0.85) water.addRipple(pos.x, pos.z, 0.35);
      if (k >= 1) {
        if (H.c) treasure.land(H.c, H.to.x, H.to.z, player.position.x, player.position.z, H.spot.chest);
        haul = null;
        ctx.home();
        return;
      }
    }
    if (H.c) {
      H.c.group.position.copy(pos);
      H.c.group.rotation.y += dt * 0.8;
      H.c.group.rotation.z = Math.sin(H.t * 5) * 0.12;
    }
    line.setLength(tip.distanceTo(pos));
    cameraRig.frame(player.position.x, player.position.z, pos.x, pos.z, { bias: 0.6, margin: 5 });
  }

  // --- waiting -------------------------------------------------------------------------------
  /** Set the hook. quick: the player struck in time (a small head start in the fight). */
  function hook(quick) {
    if (ctx.mode !== 'wait' || flight.active || retrieve || haul) return false;
    const r = fishSystem.tryHook();
    if (r.result !== 'hooked') return false;
    hold = null;
    ctx.hooked(r.fish, { quick, bait });
    return true;
  }

  function startRetrieve() {
    events.emit('cast:retrieve', {});
    fishSystem.setLure(null);
    retrieve = { t: 0, from: lure.pos.clone() };
    player.pose('reel');
  }

  function updateRetrieve(dt) {
    retrieve.t += dt;
    const k = Math.min(1, retrieve.t / 0.5);
    rod.tipWorld(tip);
    lure.pos.lerpVectors(retrieve.from, tip, k * k);
    if (k < 0.8) lure.pos.y = Math.max(lure.pos.y, water.surfaceY(lure.pos.x, lure.pos.z));
    if (Math.random() < dt * 8 && k < 0.7) water.addRipple(lure.pos.x, lure.pos.z, 0.2);
    line.setLength(tip.distanceTo(lure.pos) + 0.1);
    if (k >= 1) { retrieve = null; ctx.home(); }
  }

  function twitch() {
    if (flight.active || retrieve || haul) return;
    fishSystem.twitch();
    lure.dip = Math.max(lure.dip, 0.12);
    splashes.splash(lure.pos.x, lure.pos.z, 0.3);
    feel.buzz('tick');
  }

  function update(dt, realDt) {
    if (ctx.mode === 'aim') {
      const p = player.position;
      aim.update(realDt, tip, p, ctx.screenOf(V.set(p.x, p.y + 0.9, p.z)));
      if (aim.info.hasAim) player.faceTowards(aim.target.x, aim.target.z);
      const fx = aim.takeFeel();
      if (fx.perfectEdge) { feel.buzz('tick'); sfx('tick'); }
      if (fx.fishEdge) feel.buzz('tick');
      if (fx.powerStep) { sfx('creak', fx.powerStep); feel.buzz('tick'); }
      if (aim.direct) return;   // the picture stands still under the finger
      if (aim.info.hasAim) cameraRig.frame(p.x, p.z, aim.target.x, aim.target.z, { bias: 0.5, margin: 4 });
      else cameraRig.setFocus(p.x, 0, p.z + 1.5);
      return;
    }
    if (flight.active) updateFlight(dt);
    else if (haul) updateHaul(dt);
    else if (retrieve) updateRetrieve(dt);
    else {
      if (hold) { hold.t += realDt; if (hold.t >= HOLD) { hold = null; startRetrieve(); } }
      const bp = fishSystem.biteProgress();
      // The hook sets itself when the window closes: a bite is never a miss.
      if (bp && bp.remaining <= 0.02) { hook(false); return; }
      lure.dip = Math.max(0, lure.dip - dt * 0.5);
      lure.pos.y = water.surfaceY(lure.pos.x, lure.pos.z) - (bp ? 0.24 + Math.sin(performance.now() * 0.03) * 0.05 : lure.dip);
      lure.bobTimer -= dt;
      if (lure.bobTimer <= 0) { water.addRipple(lure.pos.x, lure.pos.z, 0.14); lure.bobTimer = 1.8; }
      line.setLength(tip.distanceTo(lure.pos) * (bp ? 1.0 : 1.06));
    }
    if (ctx.mode !== 'wait') return;
    cameraRig.frame(player.position.x, player.position.z, lure.pos.x, lure.pos.z, { bias: 0.6, margin: 5 });
    ctx.refresh();
  }

  return {
    beginAim, endAim, cancelAim, castTo, startFlight, asCast, hook, twitch, update, startHaul, goodSpot,
    press() {
      if (flight.active || haul || retrieve) return;
      if (fishSystem.biteProgress()) hook(true); else hold = { t: 0 };
    },
    /** Take the line back in, now. */
    retrieve() { if (flight.active || haul || retrieve || ctx.mode !== 'wait') return; hold = null; startRetrieve(); },
    get holdK() { return hold ? Math.min(1, hold.t / HOLD) : 0; },
    release(cancelled) { if (hold) { hold = null; if (!cancelled) twitch(); } },
    get busy() { return Boolean(flight.active || haul || retrieve); },
    get flying() { return flight.active; },
    get hauling() { return Boolean(haul); },
    get last() { return last; },
  };
}
