// Fish AI: population by habitat / depth band / time of day, personalities around the lure
// (approach, circle, nibble, bite), schools that skip over the surface, flee and respawn.
// Fish are drawn as silhouettes until their model exists in Agent C's manifest.
import * as THREE from 'three';
import { createSwimState, applySwimToModel } from './swim.js';
import { cellIndex } from './silhouettes.js';
import { fishInfo, rosterFor, TIER_POPULATION, timeAllows } from './fishData.js';
import { loadModel, hasAsset } from '../core/assets.js';
import { rollVariantOdds } from './variants.js';
import { luckOf, rollSize, sizeScale } from './rarity.js';
import { createBites } from './bites.js';
import { DISPLAY_SCALE, sizeLook } from './balance.js';
import { createObstacles } from './obstacles.js';
import { BIG_LOOK, livesAt, monsterPoint, offshore } from './offshore.js';

// Which shadow a fish casts when it has no silhouette of its own (silhouettes.js): by species, else by body.
const SHADOW_BY_BODY = { ray: 'ray', eel: 'eel', jelly: 'jelly', bulky: 'bulky', flat: 'compass', shelled: 'shellback' };
const SHADOW_BY_ID = { rigging_shark: 'shark', keelback_sawfish: 'saw', spindrift_flyingfish: 'flyer', glasswing_sardine: 'glasswing', signalflag_tuna: 'shark', weathervane_gar: 'eel', hullback_sunfish: 'bulky', seaglass_puffer: 'puffer', old_mooring: 'mooring', kelp_wraith: 'kelpwraith', driftback: 'driftback' };

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

let uidCounter = 0;

// The shadow pool holds 160 fish. Ordinary fish stop at 110, hot spots at 130, the rest is for the chain: with a full
// sea there was no hunter, and the choice to leave a fish out silently disappeared (found by QA, 24 Dec).
const SEA_MAX = 64;   // a calm sea: you can follow one fish with your eyes

export function createFishSystem({ state, island, water, splashes, events, under, shadows, lighting, audio }) {
  const obstacles = createObstacles(island), deep = obstacles.depthAt;
  const fish = [];
  const habitats = island.layout.habitats;
  let lure = null;          // { x, z, perfect, t0 }
  let engaged = null;       // fish working the lure
  let populationTimer = 0;
  let worldTime = 0;
  const listeners = { nibble: new Set() };
  // Co-op: the host simulates fish; visitors render the host's snapshots (Agent H).
  let authority = true;
  const netTargets = new Map(); // uid -> latest snapshot entry (visitors)

  // Where the player is looking (camera target): new fish favour areas near it, so the water you
  // can see is busy even though the habitats now ring the whole island.
  const viewer = { x: 0, z: 0, set: false };
  function pickArea(areas) {
    if (!viewer.set || areas.length < 3) return areas[Math.floor(Math.random() * areas.length)];
    let total = 0;
    const w = areas.map((a) => { const d = Math.hypot(a.x - viewer.x, a.z - viewer.z); const v = 1 / (1 + (d / 22) ** 2); total += v; return v; });
    let r = Math.random() * total;
    for (let i = 0; i < areas.length; i++) { r -= w[i]; if (r <= 0) return areas[i]; }
    return areas[areas.length - 1];
  }

  function areaPoint(habitatName, minDepth) {
    const hab = habitats[habitatName] || habitats.mid;
    for (let tries = 0; tries < 40; tries++) {
      const area = pickArea(hab.areas);
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * area.r;
      const x = area.x + Math.cos(a) * r, z = area.z + Math.sin(a) * r;
      if (deep(x, z) >= Math.max(1.2, minDepth ?? hab.minDepth)) return { x, z, area };
    }
    // Every try landed on land (a plot rose over this habitat): any water point in any habitat.
    for (const h of Object.values(habitats)) for (const area of h.areas) {
      if (deep(area.x, area.z) >= 1) return { x: area.x, z: area.z, area };
    }
    const area = hab.areas[0];
    return { x: area.x, z: area.z, area };
  }

  // The deepest direction from here (fish that hit the shore swim out to sea, not toward a home
  // that new land may now cover).
  function deeperHeading(x, z) {
    let best = null;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const d = deep(x + Math.sin(a) * 2.5, z + Math.cos(a) * 2.5);
      if (!best || d > best.d) best = { a, d };
    }
    return best.a;
  }

  function depthFor(f, x, z) {
    const water = deep(x, z);
    const hab = f.behaviour.habitat;
    // Monsters cruise just under the surface so their huge shadows are seen from the shore.
    if (f.info.tier === 'monster') return Math.min(water - 0.5, 1.1 + Math.random() * 0.5);
    if (hab === 'bottom') return Math.max(0.25, water - 0.18);
    if (hab === 'surface') return Math.min(water - 0.2, 0.35 + Math.random() * 0.3);
    const [a, b] = f.info.depth;
    // Fish keep to the upper water so the silhouettes stay readable; the band still orders them.
    const d = Math.min(1.8, 0.4 + (a + Math.random() * (b - a)) * 0.22);
    return Math.max(0.3, Math.min(d, water - 0.25));
  }

  function makeFish(id, at = null, school = null, variant = null, forcedUid = null, opts = {}) {
    const info = fishInfo(state, id);
    const behaviour = info.behaviour;
    if (!behaviour) return null;
    const habitat = behaviour.habitat || 'mid';
    let p = at || areaPoint(habitat);
    const out = livesAt({ info, length: 0 });
    // Monsters cruise just outside the ring they keep to, so you see them from the beach, far away.
    if (!at && info.tier === 'monster') {
      const a = Math.random() * Math.PI * 2;
      for (let r = 16; r < 70; r += 3) { const x = viewer.x + Math.sin(a) * r, z = viewer.z + Math.cos(a) * r; if (offshore(island, x, z) >= out && deep(x, z) >= 4) { p = { x, z, area: { x, z, r: 9 } }; break; } }
    }
    if (!at && out && offshore(island, p.x, p.z) < out) { const far = monsterPoint(island, p.x, p.z, false, out); if (!far) return null; p = { x: far.x, z: far.z, area: { x: far.x, z: far.z, r: 6 } }; }
    const swim = createSwimState(behaviour);
    const glow = behaviour.glow ? new THREE.Color(behaviour.glow.color) : null;
    if (forcedUid && forcedUid > uidCounter) uidCounter = forcedUid;
    // Every fish has its own size, and you can see it: a bigger shadow is a heavier catch. Schools
    // share their leader's size. Further out the fish run bigger (a long cast is a bigger catch).
    const farOut = THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), 20, 60);
    let sizeU = school?.leader?.sizeU != null ? Math.max(0, Math.min(1, school.leader.sizeU + rand(-0.1, 0.1))) : Math.pow(Math.random(), 1.5 - 0.8 * farOut);
    if (opts.sizeU !== undefined) sizeU = opts.sizeU;
    // BIG, GIANT, COLOSSAL and the mutations are rolled here, so a rare one can be seen and chased. The
    // chance it was rolled with travels along: the "1 in N" the player reads is never invented.
    let sized = opts.size ? { size: opts.size, chance: 1 } : rollSize(state, (state.world.season?.effects?.giant ?? 1) * (1 + farOut));
    const charm = state.profile?.charm?.kind === 'element' && state.profile.charm.casts > 0 ? 4 : 1;
    const mutated = variant ? { id: variant, chance: 1 } : rollVariantOdds(state, state.world.islandId, state.world.weather, (1 + 2 * farOut) * charm * (state.world.season?.effects?.elemental ?? 1), luckOf(state));
    const natural = (behaviour.length || 0.8) * DISPLAY_SCALE * sizeLook(sizeU);
    // Giants keep to deep water too: near the island a fish is never that long.
    if (!opts.size && sized.size !== 'normal' && natural * sizeScale(state, sized.size) >= BIG_LOOK && offshore(island, p.x, p.z) < 12) sized = { size: 'normal', chance: 1 };
    const f = {
      uid: forcedUid || ++uidCounter,
      id,
      info,
      behaviour,
      pos: new THREE.Vector3(p.x, 0, p.z),
      heading: Math.random() * Math.PI * 2,
      speed: 0,
      turnRate: 0,
      depth: 0.6,
      depthTarget: 0.6,
      home: p.area || { x: p.x, z: p.z, r: 5 },
      wander: null,
      state: 'wander',
      stateTime: 0,
      timer: rand(1, 3),
      swim,
      length: natural * sizeScale(state, sized.size),
      natural,              // length without its size class: the food chain goes by this
      sizeU,
      size: sized.size,     // normal | big | giant | colossal
      chance: sized.chance * mutated.chance,
      speciesChance: 1,     // set by whoever picked the species (bites.js, chain.js)
      fade: 0,
      highlight: 0,
      retract: 0,
      inflate: 0,
      air: null,            // skip/leap: { t, dur, height, hops }
      controlled: false,    // fight system drives it
      cooldown: 0,
      school,
      slot: null,
      shadow: null,
      variant: mutated.id,
      object: null,          // anchor Object3D (Agent E attaches variant looks here)
      model: null,
      swimUniforms: null,
      gone: false,
    };
    f.depth = f.depthTarget = depthFor(f, p.x, p.z);
    // Elemental fish glow their element's colour through the water, so you can spot and chase them.
    const look = state.data?.variantsLook?.[f.variant];
    f.elementGlow = look?.kind === 'element' && look.color ? new THREE.Color(look.color) : null;
    f.shadow = shadows.acquire({
      cell: cellIndex(behaviour.silhouette || SHADOW_BY_ID[id] || SHADOW_BY_BODY[behaviour.body] || 'generic'),
      body: swim.bodyId,
      glow: f.elementGlow ? f.elementGlow.clone().multiplyScalar(0.9) : glow ? glow.multiplyScalar(behaviour.glow.strength ?? 0.6) : null,
    });
    if (f.shadow === null) return null;
    f.object = new THREE.Group();
    f.object.name = `fish:${id}#${f.uid}`;
    f.object.userData = { uid: f.uid, fishId: id, variant: f.variant, length: f.length, body: swim.body, hasModel: false, depth: f.depth };
    f.object.position.set(f.pos.x, -f.depth, f.pos.z);
    under.add(f.object);
    attachModel(f);
    fish.push(f);
    events.emit('fish:spawn', { uid: f.uid, fishId: id, variant: f.variant, object: f.object });
    return f;
  }

  async function attachModel(f) {
    const modelId = f.info.model;
    if (!hasAsset('fish', modelId)) return;
    const m = await loadModel('fish', modelId);
    if (!m || f.gone) return;
    f.model = m.scene;
    f.model.scale.multiplyScalar(f.length);
    f.swimUniforms = applySwimToModel(f.model, f.swim.body);
    f.object.add(f.model);
    f.object.userData.hasModel = true;
  }

  function spawnSchool(id) {
    const info = fishInfo(state, id);
    const [a, b] = info.behaviour.school || [5, 7];
    const n = randInt(a, b);
    const leader = makeFish(id);
    if (!leader) return;
    const school = { leader, members: [leader], skipTimer: rand(5, 11) };
    leader.school = school;
    for (let i = 1; i < n; i++) {
      const slot = { x: rand(-0.9, 0.9), z: -0.45 * i + rand(-0.3, 0.3) };
      const f = makeFish(id, { x: leader.pos.x + slot.x, z: leader.pos.z + slot.z, area: leader.home }, school);
      if (!f) break;
      f.slot = slot;
      f.heading = leader.heading;
      f.depth = f.depthTarget = leader.depth + rand(-0.08, 0.08);
      school.members.push(f);
    }
  }

  function removeFish(f) {
    if (f.gone) return;
    f.gone = true;
    shadows.release(f.shadow);
    f.shadow = null;
    events.emit('fish:despawn', { uid: f.uid, fishId: f.id, variant: f.variant, object: f.object });
    f.object.removeFromParent();
    const i = fish.indexOf(f);
    if (i >= 0) fish.splice(i, 1);
    if (engaged === f) engaged = null;
    if (f.school) {
      f.school.members = f.school.members.filter((m) => m !== f);
      if (f.school.leader === f && f.school.members.length) {
        f.school.leader = f.school.members[0];
        f.school.leader.slot = null;
      }
    }
  }

  // Keep each species at its population for the current hour.
  function maintainPopulation() {
    // Recycle: a lone fish far out of view (and not busy) makes room for one near the player.
    if (viewer.set) {
      for (const f of fish) {
        if (f.controlled || f === engaged || f.school || f.gone || f.held || f.hotspot) continue;
        if (Math.hypot(f.pos.x - viewer.x, f.pos.z - viewer.z) > 62) { removeFish(f); break; }
      }
    }
    const roster = rosterFor(state, state.world.islandId);
    const hour = lighting.hour;
    // The far-out monsters have their own places: a full sea never pushes them out.
    for (const id of roster) if (state.data?.fish?.[id]?.tier === 'monster' && timeAllows(state.data.fish[id].time, hour) && !fish.some((f) => f.id === id)) { makeFish(id); break; }
    if (fish.length >= SEA_MAX) return;
    let budget = fish.length < 40 ? 4 : 1;
    for (const id of roster) {
      const info = fishInfo(state, id);
      if (!info.behaviour || !timeAllows(info.time, hour)) continue;
      const target = TIER_POPULATION[info.tier] ?? 1;
      const isSchool = Boolean(info.behaviour.school);
      // Hot-spot fish (sea.js) are extra: they don't count against the island's population.
      const count = isSchool
        ? new Set(fish.filter((f) => f.id === id && f.school && !f.hotspot).map((f) => f.school)).size
        : fish.filter((f) => f.id === id && !f.hotspot).length;
      if (count < target) {
        if (isSchool) spawnSchool(id); else makeFish(id);
        // Staggered fade-in, but never an empty sea: fill fast while the water is thin.
        if (--budget <= 0) return;
      }
    }
  }

  /** Turn like a body in water: the turn itself speeds up and slows down, so nothing twitches. */
  function turnTo(f, a, dt, turn) {
    const want = THREE.MathUtils.clamp(wrapAngle(a - f.heading) * 3, -turn, turn);
    f.turnRate += (want - f.turnRate) * (1 - Math.exp(-7 * dt));
    f.heading = wrapAngle(f.heading + f.turnRate * dt);
  }
  const steerTo = (f, tx, tz, dt, turn) => turnTo(f, Math.atan2(tx - f.pos.x, tz - f.pos.z), dt, turn);

  /** Open water for this fish in direction a, up to d metres. */
  function openWay(f, a, d, minD) {
    for (let r = 0.6; r <= d; r += 0.7) if (deep(f.pos.x + Math.sin(a) * r, f.pos.z + Math.cos(a) * r) < minD) return false;
    return true;
  }

  function advance(f, dt) {
    // Never onto the beach, into the sandy shallows or through a building. The bait may lie shallower.
    const minD = f === engaged ? 0.45 : Math.max(0.9 + f.length * 0.35, (habitats[f.behaviour.habitat]?.minDepth ?? 1) * 0.6);
    const look = f.length * 0.5 + 0.5 + f.speed * 0.9;
    if (f !== engaged && !f.avoid && !openWay(f, f.heading, look, minD)) {
      // One decision, kept for a moment: the smallest turn with open water, always to the same side first.
      f.turnSide ||= Math.random() < 0.5 ? -1 : 1;
      let a = null;
      for (let k = 1; k <= 9 && a === null; k++) for (const side of [f.turnSide, -f.turnSide]) { const t = f.heading + side * k * 0.35; if (openWay(f, t, look + 1.2, minD)) { a = t; f.turnSide = side; break; } }
      if (a === null) a = deeperHeading(f.pos.x, f.pos.z);
      f.avoid = { a, t: 1.1 };
      f.wander = null;
      if (deep(f.home.x, f.home.z) < minD) f.home = { x: f.pos.x + Math.sin(a) * 4, z: f.pos.z + Math.cos(a) * 4, r: 4 };
    }
    // Going slower while the nose still points at the obstacle.
    const free = f === engaged || openWay(f, f.heading, f.length * 0.5 + 0.7, minD * 0.8) ? 1 : 0.25;
    f.ease = (f.ease ?? 1) + (free - (f.ease ?? 1)) * (1 - Math.exp(-5 * dt));
    f.pos.x += Math.sin(f.heading) * f.speed * f.ease * dt;
    f.pos.z += Math.cos(f.heading) * f.speed * f.ease * dt;
  }

  /** A big fish that drifts toward the island turns round and makes its home further out. */
  function keepOut(f, dt) {
    f.outCheck = (f.outCheck ?? 0) - dt;
    if (f.outCheck > 0) return;
    f.outCheck = 0.6;
    const out = livesAt(f);
    if (!out) { f.outCheck = 99; return; }
    const ahead = offshore(island, f.pos.x + Math.sin(f.heading) * 3, f.pos.z + Math.cos(f.heading) * 3);
    if (ahead >= out && (!f.wander || offshore(island, f.wander.x, f.wander.z) >= out)) return;
    const far = monsterPoint(island, f.pos.x, f.pos.z, false, out);
    if (far) { f.home = { x: far.x, z: far.z, r: 4 }; f.wander = { x: far.x, z: far.z }; }
  }

  // Open water all the way between two points (samples every ~1.5 m).
  function clearPath(ax, az, bx, bz, minD) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.min(24, Math.ceil(d / 1.5));
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (deep(ax + (bx - ax) * k, az + (bz - az) * k) < minD) return false;
    }
    return true;
  }

  function setState(f, s, timer = 0) {
    f.state = s;
    f.stateTime = 0;
    f.timer = timer;
  }

  function flee(f, fromX, fromZ) {
    const a = Math.atan2(f.pos.x - fromX, f.pos.z - fromZ);
    f.heading = a;
    setState(f, 'flee', rand(1.4, 2.2));
    f.cooldown = rand(8, 14);
    if (engaged === f) engaged = null;
  }

  // --- behaviour per state -------------------------------------------------------------
  function updateWander(f, dt) {
    const cruise = f.behaviour.cruise || 0.8;
    if (f.avoid) {
      turnTo(f, f.avoid.a, dt, 2.6);
      f.speed += (cruise * 0.8 - f.speed) * (1 - Math.exp(-3 * dt));
      f.swim.set('idle');
      if ((f.avoid.t -= dt) <= 0) f.avoid = null;
      return;
    }
    if (f.school && f.slot && f.school.leader !== f) {
      const L = f.school.leader;
      const c = Math.cos(L.heading), s = Math.sin(L.heading);
      const tx = L.pos.x + f.slot.x * c + f.slot.z * s;
      const tz = L.pos.z - f.slot.x * s + f.slot.z * c;
      // Side by side with the leader: same course, a little to the left or right to find its place.
      const ex = tx - f.pos.x, ez = tz - f.pos.z, side = ex * c - ez * s, ahead = ex * s + ez * c;
      if (Math.hypot(ex, ez) > 3) steerTo(f, tx, tz, dt, 3); else turnTo(f, L.heading + THREE.MathUtils.clamp(side * 0.7, -0.6, 0.6), dt, 2.6);
      const want = THREE.MathUtils.clamp(L.speed * (L.ease ?? 1) + ahead * 0.7, 0.15, L.speed + 1.6);
      f.speed += (want - f.speed) * (1 - Math.exp(-3 * dt));
      f.swim.set('idle');
      return;
    }
    // Driftback-style "lie still like driftwood".
    if (f.behaviour.idleStill && f.timer <= 0) {
      if (f.state === 'still') { setState(f, 'wander', rand(3, 6)); }
      else if (Math.random() < f.behaviour.idleStill) { setState(f, 'still', rand(2.5, 5)); }
      else f.timer = rand(3, 6);
    }
    if (f.state === 'still') {
      f.speed *= Math.exp(-3 * dt);
      f.swim.set('still');
      return;
    }
    if (!f.wander || Math.hypot(f.wander.x - f.pos.x, f.wander.z - f.pos.z) < 0.6) {
      const p = areaPoint(f.behaviour.habitat || 'mid');
      // Stay near home most of the time.
      f.wander = (f.info.tier === 'monster' || Math.random() < 0.8) && p.area !== f.home
        ? { x: f.home.x + rand(-1, 1) * f.home.r, z: f.home.z + rand(-1, 1) * f.home.r }
        : { x: p.x, z: p.z };
      if (deep(f.wander.x, f.wander.z) < 0.6) f.wander = { x: p.x, z: p.z };
      // Only aim for water it can swim to without crossing land; else a nearby point of open water.
      if (!clearPath(f.pos.x, f.pos.z, f.wander.x, f.wander.z, 0.9)) {
        let ok = null;
        for (let i = 0; i < 8 && !ok; i++) {
          const a = Math.random() * Math.PI * 2, r = rand(2, 6);
          const x = f.pos.x + Math.sin(a) * r, z = f.pos.z + Math.cos(a) * r;
          if (deep(x, z) >= 1.2 && clearPath(f.pos.x, f.pos.z, x, z, 0.9)) ok = { x, z };
        }
        if (ok) f.wander = ok;
        else { const a = deeperHeading(f.pos.x, f.pos.z); f.wander = { x: f.pos.x + Math.sin(a) * 5, z: f.pos.z + Math.cos(a) * 5 }; }
      }
      f.cruiseNow = cruise * rand(0.6, 1.1);
    }
    steerTo(f, f.wander.x, f.wander.z, dt, 1.6);
    f.speed += ((f.cruiseNow || cruise) - f.speed) * (1 - Math.exp(-2 * dt));
    f.swim.set('idle');
  }

  function updateAir(f, dt) {
    const a = f.air;
    a.t += dt;
    if (a.t < 0) return;
    if (!a.started) {
      a.started = true;
      splashes.splash(f.pos.x, f.pos.z, 0.25, { x: Math.sin(f.heading), z: Math.cos(f.heading) });
      water.addRipple(f.pos.x, f.pos.z, 0.4);
    }
    const k = Math.min(1, a.t / a.dur);
    f.airY = Math.sin(k * Math.PI) * a.height;
    f.speed = 4.2;
    f.swim.set('leap');
    if (k >= 1) {
      water.addRipple(f.pos.x, f.pos.z, 0.45);
      splashes.splash(f.pos.x, f.pos.z, 0.3);
      a.hops -= 1;
      if (a.hops > 0) { a.t = -0.06; a.started = false; }
      else { f.air = null; f.airY = 0; }
    }
  }

  const bites = createBites({
    state, events, island: obstacles.sea, water, splashes, lighting, list: () => fish, makeFish, setState, steerTo, clearPath,
    onNibble: (f) => { for (const fn of listeners.nibble) fn(f); },
  });

  function engage(f, s = 'approach') {
    if (engaged && engaged !== f && !engaged.controlled) { setState(engaged, 'wander', 2); engaged = null; }
    engaged = f;
    if (!f) return;
    f.wander = null;
    f.air = null;
    f.airY = 0;
    setState(f, s);
  }

  function updateEngaged(f, dt) {
    if (!lure) { setState(f, 'wander', rand(2, 4)); engaged = null; return; }
    bites.swim(f, lure, dt);
  }

  function updateVisual(f, dt) {
    const surfaceY = water.surfaceY(f.pos.x, f.pos.z, worldTime);
    f.swim.update(dt, f.speed, f.turnRate);
    f.depth += (f.depthTarget - f.depth) * (1 - Math.exp(-1.5 * dt));
    const airY = f.airY || 0;
    const y = airY > 0 ? surfaceY + airY : surfaceY - f.depth;
    f.fade = Math.min(1, f.fade + dt * 0.8);
    if (f.fadeOut) f.fade = Math.max(0, f.fade - dt * 1.4);
    f.highlight += ((f.highlightTarget || 0) - f.highlight) * (1 - Math.exp(-10 * dt));
    // Camouflage (kelp wraith): faint while slow, shows itself when it moves.
    const camo = f.behaviour.camouflage ? THREE.MathUtils.lerp(f.behaviour.camouflage, 1, Math.min(1, f.speed / 1.2)) : 1;
    const depthOpacity = THREE.MathUtils.lerp(0.86, 0.34, THREE.MathUtils.smoothstep(f.depth, 0.3, 6));
    const inAir = airY > 0.02 || f.held;
    const glowBase = f.elementGlow ? 0.7 + 0.3 * Math.sin(worldTime * 4 + f.uid) : 0;   // plain fish are plain dark shadows; only a mutation shines through
    shadows.set(f.shadow,
      { x: f.pos.x, y: inAir ? -0.05 : y, z: f.pos.z, heading: f.heading, length: f.length * (1 + f.inflate * 0.15), width: 1 },
      { phase: f.swim.phase(), amp: f.swim.amp, freq: f.swim.base.freq, bend: f.swim.bend, retract: f.retract, inflate: f.inflate },
      {
        opacity: (inAir ? 0 : depthOpacity * camo) * f.fade,
        highlight: f.highlight,
        blur: Math.min(3, f.depth * 0.5),
        glow: glowBase * f.fade * (inAir ? 0 : 1),
      });
    if (!f.held) {
      f.object.position.set(f.pos.x, y, f.pos.z);
      f.object.rotation.set(f.pitch || 0, f.heading, f.roll || 0, 'YXZ');
    }
    f.object.userData.depth = inAir ? -airY : f.depth;
    f.object.userData.inAir = inAir;
    f.object.userData.fade = f.fade;
    if (f.model) {
      const u = f.swimUniforms;
      u.uSwimA.value.set(f.swim.bodyId, f.swim.phase(), f.swim.amp, f.swim.base.freq);
      u.uSwimB.value.set(f.swim.bend, f.retract, f.inflate, 0);
      f.model.visible = inAir && f.fade > 0.05 && !f.painted;   // in the water a fish is only a shadow (Casper, 24 Dec); painted: its cut-out is drawn instead
    }
  }

  function update(dt, time) {
    worldTime = time;
    obstacles.update(dt);
    populationTimer -= dt;
    if (authority && populationTimer <= 0) { populationTimer = 0.7; maintainPopulation(); }

    if (lure) {
      lure.t += dt;
      // Something scared or took the fish on its way: another comes at once.
      if (authority && !engaged) { const f = bites.begin(lure); if (f) engage(f); }
    }

    for (let i = fish.length - 1; i >= 0; i--) {
      const f = fish[i];
      f.stateTime += dt;
      f.timer -= dt;
      f.cooldown = Math.max(0, f.cooldown - dt);
      if (!authority && !f.controlled && f !== engaged) {
        followSnapshot(f, dt);
      } else if (f.remote) {
        // Fought by another player: their snapshots drive it (host side).
        followSnapshot(f, dt);
      } else if (!f.controlled && !f.air && f !== engaged && deep(f.pos.x, f.pos.z) < 0.6) {
        // Land rose right on top of it: it's gone, the population brings a new one in open water.
        // In the sandy shallows (or under land that rose): swim straight out; if it can't, it's gone.
        f.stranded = (f.stranded || 0) + dt;
        const a = deeperHeading(f.pos.x, f.pos.z);
        f.heading = wrapAngle(f.heading + THREE.MathUtils.clamp(wrapAngle(a - f.heading), -8 * dt, 8 * dt));
        f.pos.x += Math.sin(f.heading) * 2.5 * dt;
        f.pos.z += Math.cos(f.heading) * 2.5 * dt;
        if (f.stranded > 2.5 || deep(f.pos.x, f.pos.z) < 0.15) { removeFish(f); continue; }
      } else if (!f.controlled) {
        f.stranded = 0;
        if (f === engaged) f.avoid = null;
        if (f.air) updateAir(f, dt);
        else if (f === engaged) { updateEngaged(f, dt); }
        else if (f.state === 'flee' || f.state === 'leave') {
          f.speed += (3.4 - f.speed) * (1 - Math.exp(-5 * dt));
          f.swim.set('run');
          f.depthTarget = Math.min(f.depthTarget + dt * 0.4, 1.6);
          if (f.avoid) { turnTo(f, f.avoid.a, dt, 3.5); if ((f.avoid.t -= dt) <= 0) f.avoid = null; } else f.turnRate *= Math.exp(-4 * dt);
          if (f.timer <= 0) { setState(f, 'wander', rand(2, 4)); f.wander = null; }
        } else updateWander(f, dt);
        if (!f.air) f.airY = 0;
        if (f !== engaged && (!f.school || f.school.leader === f)) keepOut(f, dt);
        if (f !== engaged || f.state !== 'bite') advance(f, dt);
        if (!f.air && f.state === 'wander' && Math.random() < dt * 0.02) f.depthTarget = depthFor(f, f.pos.x, f.pos.z);
      }
      updateVisual(f, dt);
      if (f.fadeOut && f.fade <= 0) removeFish(f);
    }
    shadows.commit(time);
  }

  function followSnapshot(f, dt) {
    const t = netTargets.get(f.uid);
    if (!t) return;
    const k = 1 - Math.exp(-8 * dt);
    const dx = t.x - f.pos.x, dz = t.z - f.pos.z;
    f.pos.x += dx * k;
    f.pos.z += dz * k;
    f.speed = Math.min(4, Math.hypot(dx, dz) * 4);
    const dh = Math.atan2(Math.sin(t.heading - f.heading), Math.cos(t.heading - f.heading));
    f.heading += dh * k;
    f.turnRate = dh * 2;
    f.depthTarget = t.depth;
    f.airY = t.airY || 0;
    f.retract = t.retract || 0;
    f.inflate = t.inflate || 0;
    f.swim.set(t.swim || 'idle');
  }

  function snapshot() {
    return fish.filter((f) => !f.gone).map((f) => ({
      uid: f.uid, id: f.id, variant: f.variant,
      x: +f.pos.x.toFixed(2), z: +f.pos.z.toFixed(2), heading: +f.heading.toFixed(3),
      depth: +f.depth.toFixed(2), airY: +(f.airY || 0).toFixed(2), length: +f.length.toFixed(2),
      state: f.state, swim: f.swim.stateName, retract: +f.retract.toFixed(2), inflate: +f.inflate.toFixed(2),
      remote: f.remote || null,
    }));
  }

  // Visitors: create/update/remove local fish to mirror the host.
  function applySnapshot(list) {
    if (!Array.isArray(list)) return;
    const seen = new Set();
    for (const e of list) {
      if (!e || typeof e.uid !== 'number') continue;
      seen.add(e.uid);
      netTargets.set(e.uid, e);
      let f = fish.find((c) => c.uid === e.uid);
      if (!f) {
        f = makeFish(e.id, { x: e.x, z: e.z, area: { x: e.x, z: e.z, r: 5 } }, null, e.variant, e.uid);
        if (!f) continue;
        f.heading = e.heading;
        f.depth = f.depthTarget = e.depth;
        if (e.length) f.length = e.length;
      }
    }
    for (const f of [...fish]) {
      if (!seen.has(f.uid) && !f.controlled && f !== engaged) removeFish(f);
    }
  }

  return {
    get list() { return fish; },
    get authority() { return authority; },
    get hour() { return lighting.hour; },
    /** The island as the fish know it (obstacles.js). */
    get sea() { return obstacles.sea; },
    obstacles,
    setAuthority(on) {
      authority = Boolean(on);
      if (!authority) { for (const f of [...fish]) if (!f.controlled) removeFish(f); }
      netTargets.clear();
    },
    snapshot,
    applySnapshot,
    // Co-op bite: playerId omitted/local → this fish bites our lure now;
    // another player → the host stops simulating it (that player's fight drives it).
    netBite(uid, playerId, localId) {
      const f = fish.find((c) => c.uid === uid);
      if (!f || f.controlled || f.gone) return false;
      if (playerId && playerId !== localId) {
        f.remote = playerId;
        if (engaged === f) engaged = null;
        return true;
      }
      if (!lure) return false;
      engage(f, 'strike');
      f.fade = 1;
      lure.strikeAt = lure.t + 0.4;
      return true;
    },
    setRemoteTarget(e) { if (e && typeof e.uid === 'number') netTargets.set(e.uid, e); },
    releaseRemote(uid) { const f = fish.find((c) => c.uid === uid); if (f) f.remote = null; },
    get engaged() { return engaged; },
    update,
    onNibble(fn) { listeners.nibble.add(fn); return () => listeners.nibble.delete(fn); },
    setLure(l) {
      lure = l;
      if (!l) {
        if (engaged && !engaged.controlled) { setState(engaged, 'wander', 2); engaged = null; }
        return;
      }
      l.t = 0;
      l.strikeAt = 3;
      if (authority) { const f = bites.begin(l); if (f) engage(f); }
    },
    moveLure(x, z) { if (lure) { lure.x = x; lure.z = z; } },
    /** A tap while you wait twitches the lure: the fish comes a little sooner. */
    twitch() {
      if (!lure) return;
      water.addRipple(lure.x, lure.z, 0.4);
      if (lure.strikeAt - lure.t > 0.7) lure.strikeAt -= 0.25;
    },
    /** Where the player is looking (camera target), for spawn placement near them. */
    setViewer(x, z) { viewer.x = x; viewer.z = z; viewer.set = true; },
    /** Spawn a fish right here (hot spots: sea.js). Returns the fish or null. */
    spawnAt(id, x, z, { variant = null, school = false, r = 5, size } = {}) {
      if (fish.length >= SEA_MAX + 20) return null;
      const area = { x, z, r };
      if (school && fishInfo(state, id).behaviour?.school) {
        const leader = makeFish(id, { x, z, area }, null, variant);
        if (!leader) return null;
        const [a, b] = fishInfo(state, id).behaviour.school;
        const sc = { leader, members: [leader], skipTimer: rand(5, 11) };
        leader.school = sc;
        for (let i = 1; i < randInt(a, b); i++) {
          const slot = { x: rand(-0.9, 0.9), z: -0.45 * i + rand(-0.3, 0.3) };
          const m = makeFish(id, { x: x + slot.x, z: z + slot.z, area }, sc, variant);
          if (!m) break;
          m.slot = slot; m.heading = leader.heading; m.depth = m.depthTarget = leader.depth + rand(-0.08, 0.08);
          sc.members.push(m);
        }
        return leader;
      }
      return makeFish(id, { x, z, area }, null, variant, null, { size });
    },
    tryHook() {
      const f = engaged;
      return f && f.state === 'bite' ? { result: 'hooked', fish: f } : { result: 'none' };
    },
    biteProgress() {
      const f = engaged;
      if (!f || f.state !== 'bite') return null;
      return { fish: f, remaining: Math.max(0, f.timer), window: f.biteWindow };
    },
    take(f) {
      f.controlled = true;
      f.air = null;
      if (f.school) {
        f.school.members = f.school.members.filter((m) => m !== f);
        if (f.school.leader === f && f.school.members.length) { f.school.leader = f.school.members[0]; f.school.leader.slot = null; }
        f.school = null;
      }
      engaged = null;
    },
    // Fish leaves the scene (caught or escaped with the hook).
    finish(f, how) {
      if (how === 'caught') { removeFish(f); return; }
      if (how === 'held') {
        // Held up at the catch: the anchor leaves the water; the caller positions it.
        f.held = true;
        f.controlled = true;
        f.airY = 0;
        f.object.userData.inAir = true;
        return;
      }
      f.controlled = false;
      f.painted = false;
      f.retract = 0;
      f.inflate = 0;
      flee(f, f.pos.x - Math.sin(f.heading), f.pos.z - Math.cos(f.heading));
      f.fadeOut = true;
    },
    highlightWithin(x, z, r) {
      for (const f of fish) {
        f.highlightTarget = Math.hypot(f.pos.x - x, f.pos.z - z) < r + f.length * 0.3 && !f.air ? 1 : 0;
      }
    },
    clearHighlight() { for (const f of fish) f.highlightTarget = 0; },
    countWithin(x, z, r) {
      return fish.filter((f) => Math.hypot(f.pos.x - x, f.pos.z - z) < r + f.length * 0.3).length;
    },
    // Debug helpers
    spawn(id, x, z, variant, opts) {
      const info = fishInfo(state, id);
      if (!info.behaviour) return null;
      while (fish.length >= SEA_MAX + 40) {   // the chain always gets its place: the furthest idle fish leaves
        let far = null, best = -1;
        for (const f of fish) {
          if (f.controlled || f === engaged || f.held) continue;
          const d = Math.hypot(f.pos.x - (x ?? 0), f.pos.z - (z ?? 0));
          if (d > best) { best = d; far = f; }
        }
        if (!far) break;
        removeFish(far);
      }
      if (x === undefined || x === null) return makeFish(id, null, null, variant);
      return makeFish(id, { x, z, area: { x, z, r: 4 } }, null, variant, null, opts);
    },
    remove: removeFish,
    forceBite(id, variant) {
      if (!lure) return null;
      let f = engaged;
      if (!f || (id && f.id !== id)) {
        f = (!variant && fish.find((c) => (!id || c.id === id) && !c.controlled && !c.air))
          || makeFish(id || 'driftback', { x: lure.x + 1.5, z: lure.z + 1.0, area: { x: lure.x, z: lure.z, r: 4 } }, null, variant);
        if (!f) return null;
      }
      engage(f, 'strike');
      f.pos.set(lure.x + 0.6, 0, lure.z + 0.4);
      f.fade = 1;
      lure.strikeAt = lure.t + 0.15;
      return f;
    },
    clear() { for (const f of [...fish]) removeFish(f); },
  };
}
