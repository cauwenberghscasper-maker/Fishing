// Reel and fight. One thumb: hold to reel, let go when the fish runs, lean sideways to steer.
// The line snaps for one reason only: reeling on while the tension is in the red. Letting go always
// saves it, and every run is announced first (state.tell). When the fish is spent the status turns
// 'beaten' and chain.js asks: haul in, or leave it out? next() starts the fight with the bigger fish.
// Numbers: predation.json "chain" through balance.js (tune). Moves: moves.js.
import { MOVES } from './moves.js';
import { createBossController } from './boss.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const RED = 0.985;
const MAX_ANGLE = 1.15;

/** Moves you answer by letting go of the reel. */
export const isHostile = (m) => Boolean(m) && ((m.pull ?? 1) >= 1.2 || (m.reelTension ?? 1) >= 1.3 || Boolean(m.spikeIfReeling));

export function createFight({ fish, tune: firstTune, island, water, splashes, playerPos, castAngle, hooks, safe = false, gear = {}, power: firstPower = null }) {
  let tune = firstTune;
  let power = firstPower;
  let lead = fish.behaviour;                 // whose moves it fights with: the newest, biggest fish
  let boss = createBossController(lead);
  let near = 3.4;                            // it never comes closer than this before the haul
  const s = {
    tension: 0.35, stamina: 1,
    distance: Math.max(near, Math.hypot(fish.pos.x - playerPos.x, fish.pos.z - playerPos.z)),
    angle: Math.atan2(fish.pos.x - playerPos.x, fish.pos.z - playerPos.z),
    side: Math.random() < 0.5 ? -1 : 1, sideTimer: rand(1.5, 3),
    move: null, moveId: null, moveT: 0, moveDur: 0, nextMove: rand(1.3, 2), queued: null,
    tell: null,                              // { id, t, dur, hostile } the warning before a move
    overload: 0, snapTime: tune.snap, idle: 0, hop: 0, bowed: false, bowWindow: false,
    t: 0, lastSplash: 0, good: 0, zone: tune.zone, inZone: false, grace: 1.7, hold: { in: 0, all: 0 }, damageMult: 1, safe, count: 1, status: 'fighting',
  };
  const anchorAngle = castAngle;

  const moveList = () => (boss ? boss.moves : lead.moves || []).filter((id) => MOVES[id] && id !== 'run');

  function fishPoint() {
    return { x: playerPos.x + Math.sin(s.angle) * s.distance, z: playerPos.z + Math.cos(s.angle) * s.distance };
  }

  /** Tension the fish or its powers add: it can only reach the red while the player is reeling. */
  function bump(v, reeling) {
    s.tension = reeling ? Math.min(1, s.tension + v) : Math.max(s.tension, Math.min(0.9, s.tension + v));
  }

  function announce() {
    const list = moveList();
    const id = s.queued || (list.length && Math.random() < tune.special ? list[Math.floor(Math.random() * list.length)] : 'run');
    s.queued = null;
    s.tell = { id, t: 0, dur: tune.tell, hostile: isHostile(MOVES[id]) };
    hooks.tell?.(id, MOVES[id], s.tell);
  }

  function startMove(id, reeling) {
    const m = MOVES[id];
    s.tell = null;
    s.move = m; s.moveId = id; s.moveT = 0; s.moveDur = rand(m.dur[0], m.dur[1]) * (m.air ? 1 : 0.75);
    s.bowed = false; s.hop = 0;
    if (m.spike && reeling) bump(m.spike * Math.min(1, tune.hot / 2), true);
    if (m.flipSide) s.side *= -1;
    if (m.shake) hooks.shake(m.shake);
    const p = fishPoint();
    if (m.air) { splashes.splash(p.x, p.z, m.air.height > 1 ? 1.6 : 0.5); water.addRipple(p.x, p.z, m.air.height > 1 ? 1.4 : 0.5); }
    if (m.sand) water.addRipple(p.x, p.z, 0.6);
    hooks.move?.(id, m);
  }

  function endMove() {
    s.queued = s.move?.next || null;
    s.move = null; s.moveId = null; s.bowWindow = false;
    fish.retract = 0; fish.inflate = 0; fish.airY = 0;
    s.nextMove = s.queued ? 0 : rand(tune.every[0], tune.every[1]);
  }

  // Steering: which way the fish drifts on screen, against the thumb.
  const lateral = () => Math.cos(s.angle) * s.side;

  function updateMoves(dt, input, reeling) {
    const m = s.move;
    if (m) {
      s.moveT += dt;
      if (m.flipEvery && (s.moveT % m.flipEvery) < dt) s.side *= -1;
      if (m.air) updateAir(m, input);
      if (m.splashEvery && s.t - s.lastSplash > m.splashEvery) {
        const p = fishPoint();
        splashes.splash(p.x, p.z, 0.6); water.addRipple(p.x, p.z, 0.6);
        s.lastSplash = s.t;
        hooks.thrash?.();
      }
      fish.retract += ((m.retract || 0) - fish.retract) * (1 - Math.exp(-8 * dt));
      fish.inflate += ((m.inflate || 0) - fish.inflate) * (1 - Math.exp(-6 * dt));
      if (s.moveT >= s.moveDur) endMove();
    } else {
      fish.retract *= Math.exp(-6 * dt);
      fish.inflate *= Math.exp(-4 * dt);
      if (s.tell) { s.tell.t += dt; if (s.tell.t >= s.tell.dur) startMove(s.tell.id, reeling); } else {
        s.nextMove -= dt;
        if (s.nextMove <= 0 && !input.busy) announce();
      }
    }
    s.sideTimer -= dt;
    if (s.sideTimer <= 0) { s.side *= -1; s.sideTimer = rand(1.6, 3.4); }
  }

  function updateAir(m, input) {
    const hopDur = m.air.dur;
    const k = clamp((s.moveT - s.hop * (hopDur + 0.08)) / hopDur, 0, 1);
    fish.airY = Math.sin(k * Math.PI) * m.air.height;
    s.bowWindow = m.bow && k > 0.25 && k < 0.75;
    if (input.bowTap && s.bowWindow && !s.bowed) {
      s.bowed = true;
      s.stamina = Math.max(0, s.stamina - 0.07 * (m.air.height > 1 ? 1.4 : 0.6));
      s.tension = Math.max(0.2, s.tension - 0.15);
      hooks.bow?.();
    }
    if (k < 1) return;
    const p = fishPoint();
    splashes.splash(p.x, p.z, m.air.height > 1 ? 1.8 : 0.5);
    water.addRipple(p.x, p.z, m.air.height > 1 ? 1.5 : 0.5);
    if (!s.bowed && m.spikeNoBow && input.reeling) bump(m.spikeNoBow * 0.6, true);
    if (m.air.height > 1) hooks.shake(0.3);
    s.hop += 1; s.bowed = false;
    if (s.hop >= m.air.hops) { fish.airY = 0; s.bowWindow = false; s.moveT = s.moveDur; }
  }

  function updateTension(dt, reeling, good, bad, pm) {
    const m = s.move;
    const hot = isHostile(m);
    if (reeling && m?.reelGain !== 0) {
      const heat = ((m?.pull ?? 1) * (m?.reelTension ?? 1)) / 1.9;
      // Quiet water: quickly up to the perfect zone, slowly through it, then on to the red. One long
      // pull, one short breath at the right moment (Casper, 26 Dec). Only a run asks to let go at once.
      const [lo, hi] = tune.zone, T = s.tension;
      let rise = hot ? Math.max(tune.hot * heat, tune.calm * 1.3) : (T < lo ? Math.max(0.42, tune.calm * 1.2) : T < hi ? (hi - lo) / tune.hold : 0.1 + tune.calm * 0.3) * (m?.reelTension ?? 1);
      if (m?.spikeIfReeling) rise = Math.max(rise, tune.hot);
      rise *= (pm?.tensionRise ?? 1) * (1 - good * 0.38 + bad * 0.4);
      s.tension += rise * dt;
    } else {
      s.tension -= (hot ? 0.6 : 0.7) * dt;
      s.tension = Math.max(s.tension, hot ? 0.24 : 0.1);
    }
    if (m?.oscillate && reeling) s.tension += Math.sin(s.t * 26) * m.oscillate * dt * 5;
    s.tension = clamp(s.tension, 0, safe && s.safe ? 0.93 : 1);
    if (reeling && s.tension >= RED) s.overload += dt; else s.overload = Math.max(0, s.overload - dt * 2.5);
    s.snapTime = tune.snap;
    if (s.overload > tune.snap) s.status = 'snap';
  }

  /** How much of the time the line is held perfect: worth up to double for the whole catch. Runs do not count. */
  function updateHold(dt) {
    const [lo, hi] = s.zone = tune.zone;
    s.inZone = s.tension >= lo && s.tension <= hi;
    if (s.tell?.hostile || isHostile(s.move)) { s.grace = Math.max(s.grace, 1); return; }
    if (s.inZone) { s.grace = 0; s.hold.in += dt; s.hold.all += dt; } else if ((s.grace -= dt) <= 0) s.hold.all += dt;
  }

  function updatePlace(dt, reeling, good, bad, pm) {
    const m = s.move;
    const pull = 0.35 + 0.1 * tune.level;
    const reelIn = reeling ? (gear.reelSpeed || 1) * 1.15 * (m?.reelGain ?? 1) * (pm?.reelGain ?? 1) : 0;
    const lineOut = pull * (m ? (m.line ?? 0.55) * (m.pull ?? 1) * 0.8 : 0.4) * (reeling ? 0.45 : 1) * (pm?.pull ?? 1);
    s.distance = clamp(s.distance + (lineOut - reelIn) * dt, near, Math.max(near, startMax));
    const drift = s.side * (0.12 + pull * 0.3) * (1 - good * 0.8 + bad * 0.4) / Math.max(1.5, s.distance * 0.35);
    let next = s.angle + drift * dt;
    const off = wrap(next - anchorAngle);
    if (Math.abs(off) > MAX_ANGLE) { next = anchorAngle + Math.sign(off) * MAX_ANGLE; s.side = -Math.sign(off); }
    const depthAt = (d) => island.waterDepthAt(playerPos.x + Math.sin(next) * d, playerPos.z + Math.cos(next) * d);
    if (depthAt(s.distance) < 0.6) {
      // Shallow: back to the cast line, and out rather than onto the sand.
      s.side *= -1;
      next = s.angle + Math.sign(wrap(anchorAngle - s.angle)) * dt * 0.4;
      s.distance += dt * 2.2;
    }
    s.angle = next;
  }
  const startMax = s.distance + 10;

  function update(dt, input) {
    if (s.status !== 'fighting') return s.status;
    s.t += dt;
    const reeling = Boolean(input.reeling);
    s.idle = reeling ? 0 : s.idle + dt;
    const steer = clamp(input.steer || 0, -1, 1);
    const lat = lateral(), sign = Math.sign(lat) || 1, mag = Math.min(1, Math.abs(lat) * 1.6 + 0.25);
    const good = Math.max(0, -steer * sign) * mag, bad = Math.max(0, steer * sign) * mag;
    s.good = good - bad;

    updateMoves(dt, input, reeling);
    const before = s.tension;
    const pm = power ? power.update(dt, api, input) : null;
    if (pm?.snap) s.tension = 1;              // a failed counter loads the line, it never cuts it
    if (!reeling) s.tension = Math.min(s.tension, Math.max(before, 0.9));
    if (pm?.flipEvery && (s.t % pm.flipEvery) < dt) s.side *= -1;
    if (pm && pm.airY !== null) fish.airY = Math.max(0, pm.airY);

    updateTension(dt, reeling, good, bad, pm);
    if (s.status === 'snap') return s.status;
    updateHold(dt);

    const m = s.move;
    if (reeling) {
      const zone = smooth(s.tension, 0.02, 0.22) * (1 - 0.8 * smooth(s.tension, 0.9, 1));
      const dmg = (1 / tune.secs) * zone * Math.max(0.35, m?.damage ?? 1) * (s.inZone ? 1.1 : 0.8) * (1 + good * 0.6) * (s.damageMult || 1);
      s.stamina -= dmg * dt;
      if (boss) { const r = boss.damage(dmg * dt); if (r.phaseChanged) hooks.phase?.(r); }
    }
    if (m?.passiveDrain && !reeling) s.stamina -= m.passiveDrain * dt;
    s.stamina = clamp(s.stamina, 0, 1);

    updatePlace(dt, reeling, good, bad, pm);
    if (s.stamina <= 0) { if (s.move) endMove(); s.tell = null; s.status = 'beaten'; }
    pose(dt);
    return s.status;
  }

  // Where the hooked fish is and how it swims. On the line it faces the rod: the line has it by the
  // mouth, and whatever bit it hangs on behind.
  function pose(dt, tired = false) {
    const p = fishPoint();
    fish.pos.x = p.x;
    fish.pos.z = p.z;
    const spent = tired || s.status === 'beaten';
    const want = s.count > 1 || spent
      ? s.angle + Math.PI + Math.sin(s.t * (spent ? 2 : 6)) * (spent ? 0.1 : 0.24)
      : s.angle + s.side * 0.55;
    const d = wrap(want - fish.heading);
    fish.heading += d * (1 - Math.exp(-7 * dt));
    fish.turnRate = d * 2;
    fish.speed = spent ? 0.5 : 1.2 + (s.move?.pull ?? 0.6);
    const deep = island.waterDepthAt(p.x, p.z), m = s.move;
    let depth = 0.45;
    if (m?.depth === 'bottom') depth = Math.max(0.4, Math.min(1.6, deep - 0.2));
    else if (typeof m?.depth === 'number') depth = Math.min(m.depth, deep - 0.2, 1.8);
    fish.depthTarget = Math.max(0.15, spent ? 0.2 : depth);
    fish.swim.set(spent ? 'tired' : (m?.swim || (s.tension > 0.6 ? 'thrash' : 'run')));
  }

  const api = {
    state: s,
    update,
    fishPoint,
    /** Between fights (the choice, the strike, the frozen snap): it hangs on the line, spent. */
    rest(dt) { s.t += dt; s.tension += (0.3 - s.tension) * (1 - Math.exp(-3 * dt)); pose(dt, true); },
    /** The bigger fish has bitten on: a new, harder fight with both on the line. */
    next({ tune: t, behaviour, count, spike = 0.5 }) {
      tune = t; lead = behaviour; boss = createBossController(lead);
      near = 3.4 + count * 0.5;
      Object.assign(s, { stamina: 1, grace: 1.7, tension: spike, overload: 0, status: 'fighting', count, move: null, moveId: null, tell: null, queued: null, nextMove: rand(1.1, 1.8), snapTime: t.snap });
      s.distance = Math.max(near, s.distance);
    },
    /** Saved after a snap: same fight, same stamina, half tension. */
    resume(tension) { Object.assign(s, { grace: 1.7, tension, overload: 0, status: 'fighting', move: null, moveId: null, tell: null, queued: null, nextMove: rand(1.4, 2) }); fish.airY = 0; },
    setSafe(on) { s.safe = Boolean(on); safe = s.safe; },
    get tune() { return tune; },
    /** x1 to x2, in steps of 0.1. Half perfect is worth little: the last bit of care pays most. */
    get holdMult() { const { in: a, all } = s.hold, k = Math.min(1, (a / Math.max(all, 0.01)) * 1.03); return 1 + Math.floor(Math.pow(k, 1.5) * Math.min(1, a / 2.2) * 10 + 1e-6) / 10; },
    get power() { return power; },
    /** The fish turned elemental mid-fight (surge.js), or the new one brings its own superpower. */
    setPower(p) { power?.stop?.(api); power = p; },
    get lateral() { return lateral(); },
    get boss() { return boss; },
  };
  return api;
}

// Weight roll and size class. A perfect cast nudges the roll up.
/** sizeU: the size you could see in the water (fishAgents); the catch matches it, give or take. */
export function rollCatch(info, perfect, sizeU = null) {
  const [lo, hi] = info.weight;
  let u = sizeU != null ? clamp(sizeU + (Math.random() - 0.5) * 0.12, 0, 1) : Math.pow(Math.random(), 1.7);
  if (perfect) u = Math.max(u, Math.pow(Math.random(), 1.2));
  const weight = Math.round((lo + (hi - lo) * u) * 100) / 100;
  const sizeClass = u < 0.3 ? 'small' : u < 0.75 ? 'normal' : u < 0.95 ? 'large' : 'trophy';
  return { weight, sizeClass, strength: 0.85 + 0.35 * u };
}
