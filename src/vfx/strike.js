// The strike: something bigger takes the fish on the line. First a bow wave runs in from where it was
// circling, then the painted jaws shoot up out of the sea, snap shut, and the splash wall and the
// shockwave roll away. A monster does it in the dark, with a pillar of spray.
// Listens to chain:hunter, chain:choice, chain:choice-end and chain:strike.
import * as THREE from 'three';
import { fishArt } from './chainArt.js';
import { createFishSprite } from './fishSprite.js';
import { decal, rnd } from './fx.js';
import { frameIndex, vfxTexture } from './assets.js';

const WHITE = new THREE.Color(1, 1, 1), DARK = new THREE.Color('#1b2f7a'), GOLD = new THREE.Color('#ffd27a');
const LEAP = 1.15;      // seconds the jaws are out of the water

export function createStrike(ctx) {
  const { surface, impactFx, surfaceFx, R, events, state, calm } = ctx;
  let hunter = null;      // { object, x, z, r } the shadow circling for the choice
  let wave = null;        // bow wave on its way in
  let jaws = null;        // the leap
  let dark = 0, darkGoal = 0;
  const at = new THREE.Vector3(), from = new THREE.Vector3();

  // A dark pool that follows the circling giant, so the temptation is visible even when its own shadow is deep.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    name: 'HunterPool', transparent: true, depthWrite: false, uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uAlpha, uTime; varying vec2 vUv; void main() { vec2 p = vUv - 0.5; float a = atan(p.y, p.x); float r = length(p) * 2.0 + 0.05 * sin(a * 5.0 + uTime * 2.0); gl_FragColor = vec4(0.0, 0.03, 0.09, smoothstep(1.0, 0.25, r) * uAlpha); }',
  }));
  pool.renderOrder = 4;
  pool.visible = false;
  surface.add(pool);
  const shock = decal('dc_ring', { size: 1, color: '#ffffff', alpha: 0, soft: 0, add: 1, order: 45 });
  shock.visible = false;
  surface.add(shock);

  // A collar of foam lies on the water round whatever is coming out of it.
  const collar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    name: 'FoamCollar', transparent: true, depthWrite: false, uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 }, uMap: { value: vfxTexture('ov_tide', { repeat: true }) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uAlpha, uTime; varying vec2 vUv; void main() { vec2 p = vUv - 0.5; float r = length(p) * 2.0; float f = dot(texture2D(uMap, p * 1.5 + uTime * 0.05).rgb, vec3(0.5)) + dot(texture2D(uMap, p * 2.3 - uTime * 0.07).rgb, vec3(0.4)); float a = smoothstep(1.0, 0.45, r + (0.5 - f) * 0.5) * smoothstep(1.0, 0.8, r) * uAlpha * 0.9; gl_FragColor = vec4(mix(vec3(0.42, 0.86, 0.84), vec3(0.9, 1.0, 0.97), smoothstep(0.25, 0.75, f)), a * smoothstep(0.1, 0.5, f + (1.0 - r) * 0.55)); }',
  }));
  collar.renderOrder = 59;       // over the fish (58), so its cut edge is under foam
  collar.visible = false;
  surface.add(collar);

  function wall(x, z, size, monster) {
    const n = calm() ? 6 : monster ? 14 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = size * 0.55;
      impactFx.emit({ x: x + Math.cos(a) * r, y: size * 0.3, z: z + Math.sin(a) * r * 0.7, vx: Math.cos(a) * size * 0.9, vy: 0.6, vz: Math.sin(a) * size * 0.6, drag: 1.5, life: rnd(0.6, 0.95), frame: frameIndex(i % 2 ? 'spray_fan' : 'splash_seq_3', 'impacts'), size: size * rnd(0.75, 1.1), grow: 0.4, add: 0, color: WHITE, alpha: 1.2, rot: -Math.cos(a) * 0.4, fadeIn: 0.03 });
    }
    impactFx.emit({ x, y: size * 0.55, z: z + 0.3, life: 0.85, frame: frameIndex('splash_crown', 'impacts'), size: size * 1.5, grow: 0.3, add: 0, color: WHITE, alpha: 1, rot: 0, fadeIn: 0.02 });
    for (let i = 0; i < surfaceFx.n(monster ? 90 : 55); i++) {
      const a = rnd(0, 6.283), v = rnd(1.5, 4) * Math.sqrt(size);
      surfaceFx.emit({ x, y: 0.15, z, vx: Math.cos(a) * v, vy: rnd(3, 7) * Math.sqrt(size * 0.7), vz: Math.sin(a) * v, gravity: 10, life: rnd(0.7, 1.4), frame: 16, size: rnd(0.05, 0.16) * (0.7 + size * 0.2), stretch: 0.05, add: 0.2, color: WHITE, alpha: 1.2 });
    }
  }

  async function strike({ fishId, monster = false, count = 2 } = {}) {
    at.copy(R.lure); at.y = 0;
    const size = monster ? 2.4 : 1.2 + Math.min(4, count) * 0.22;
    wall(at.x, at.z, size, monster);
    for (const [s, d] of [[2.2, 0], [1.5, 0.15], [1, 0.32]]) R.addRipple(at.x, at.z, s, d);
    shock.position.set(at.x, 0.07, at.z);
    shock.userData.t = 0;
    shock.userData.size = size * 5;
    shock.userData.u.uColor.value.copy(monster ? DARK : GOLD).lerp(WHITE, 0.55);
    shock.visible = true;
    ctx.flash(monster ? DARK : GOLD, 0.24);
    R.shake?.(monster ? 0.7 : 0.35, monster ? 0.8 : 0.4);
    darkGoal = monster ? 1 : 0;
    if (monster) darkHold = 1.5;
    wave = null;
    const art = await fishArt(fishId);
    if (!art) return;
    jaws?.sprite.dispose();
    const len = monster ? 6.6 : 3.2 + Math.min(4, count) * 0.45;
    const sprite = createFishSprite(art, { order: 58 });
    sprite.uniforms.uAxis.value.y = art.hy;             // the head leads: no slant towards the tail
    sprite.uniforms.uClip.value = 0.03;
    sprite.uniforms.uBase.value.set(at.x, 0, at.z - 0.05);
    surface.add(sprite.group);
    jaws = { sprite, t: 0, len, art, monster, snapped: false };
  }
  let darkHold = 0;

  function update(dt, realDt, time) {
    // The circling giant.
    const live = hunter && (!hunter.object || hunter.object.parent);
    if (live && hunter.object) { hunter.x = hunter.object.position.x; hunter.z = hunter.object.position.z; }
    pool.userData.a = THREE.MathUtils.lerp(pool.userData.a ?? 0, live ? 1 : 0, 1 - Math.exp(-4 * realDt));
    pool.visible = pool.userData.a > 0.02;
    if (pool.visible && hunter) {
      pool.position.set(hunter.x, 0.02, hunter.z);
      const s = hunter.length * 2.1 * (1 + 0.05 * Math.sin(time * 2.4));
      pool.scale.set(s, 1, s);
      pool.material.uniforms.uAlpha.value = pool.userData.a * 0.55;
      pool.material.uniforms.uTime.value = time;
      hunter.wake = (hunter.wake ?? 0) - realDt;
      if (live && hunter.wake <= 0) { hunter.wake = 0.4; R.addRipple(hunter.x, hunter.z, 0.55 + hunter.length * 0.12); }
    }
    // Bow wave: foam fans on both sides of a point that rushes at the bait.
    if (wave) {
      wave.t += realDt;
      const k = Math.min(1, wave.t / wave.dur), e = k * k;
      const x = from.x + (R.lure.x - from.x) * e, z = from.z + (R.lure.z - from.z) * e;
      const dx = R.lure.x - from.x, dz = R.lure.z - from.z, n = Math.hypot(dx, dz) || 1;
      for (const side of [-1, 1]) {
        surfaceFx.emit({ x: x + (-dz / n) * side * 0.35 * wave.size, y: 0.12, z: z + (dx / n) * side * 0.35 * wave.size, vx: (-dz / n) * side * 1.8 * wave.size, vy: rnd(0.8, 1.8), vz: (dx / n) * side * 1.8 * wave.size, gravity: 5, life: 0.7, frame: frameIndex('foam'), size: rnd(0.35, 0.6) * wave.size, grow: 0.6, add: 0, color: WHITE, alpha: 1, rot: 0 });
      }
      R.addRipple(x, z, 0.8);
      if (k >= 1) wave = null;
    }
    if (shock.visible) {
      const u = shock.userData;
      u.t += realDt;
      const k = u.t / 0.75;
      shock.scale.setScalar(0.5 + u.size * (1 - Math.pow(1 - Math.min(1, k), 3)));
      u.u.uAlpha.value = Math.max(0, 1 - k) * 0.7;
      if (k >= 1) shock.visible = false;
    }
    collar.visible = Boolean(jaws);
    if (jaws) {
      const ck = jaws.t / LEAP, cw = Math.min(2.7, jaws.len * jaws.art.aspect);
      collar.position.set(at.x, 0.05, at.z + 0.1);
      collar.scale.set(cw * 1.5 + 0.9, 1, cw * 0.9 + 0.8);
      collar.material.uniforms.uAlpha.value = Math.min(1, ck * 8) * Math.min(1, (1 - ck) * 5);
      collar.material.uniforms.uTime.value = time;
      jaws.t += realDt;
      // Foam keeps boiling round it, so it never looks cut off at the waterline.
      jaws.churn = (jaws.churn ?? 0) - realDt;
      if (jaws.churn <= 0) {
        jaws.churn = 0.07;
        const w = Math.min(1.1, jaws.len * jaws.art.aspect * 0.4);
        impactFx.emit({ x: at.x + rnd(-1, 1) * w, y: 0.32 + w * 0.12, z: at.z + 0.35, vy: 0.3, life: 0.5, frame: frameIndex(Math.random() < 0.5 ? 'spray_fan' : 'splash_seq_3', 'impacts'), size: 0.7 + w * 0.7, grow: 0.3, add: 0, color: WHITE, alpha: 1, rot: rnd(-0.3, 0.3), fadeIn: 0.04 });
      }
      const k = jaws.t / LEAP, u = jaws.sprite.uniforms, L = ctx.lighting;
      if (k >= 1) { jaws.sprite.dispose(); jaws = null; } else {
        // Up with open jaws, snap at the top, then back down on its side.
        const rise = k < 0.42 ? 1 - Math.pow(1 - k / 0.42, 2.4) : 1 - Math.pow((k - 0.42) / 0.58, 2.2);
        const snap = THREE.MathUtils.clamp((k - 0.27) / 0.07, 0, 1);
        const squash = snap >= 1 ? Math.exp(-(k - 0.34) * 9) * Math.sin((k - 0.34) * 40) * 0.24 : -0.08;
        jaws.sprite.setJaws(THREE.MathUtils.lerp(1.55, 0.06, snap), 0.045);
        u.uArc.value.set(1.5 - k * 0.12, 0.05 + k * 0.12, -jaws.len * (1.45 - rise * 1.17), jaws.t * 1.5);
        u.uBody.value.set(0, jaws.len, jaws.len * jaws.art.aspect * (1 + squash), 0.05 * jaws.len * 0.4);
        u.uFade.value = Math.min(1, (1 - k) * 7);   // gone before the last ripple
        u.uGain.value.copy(L.sunColor).lerp(WHITE, 0.7).multiplyScalar(jaws.monster ? 0.95 : 1.35);
        u.uRim.value.copy(jaws.monster ? DARK : L.glow).multiplyScalar(jaws.monster ? 3 : 1.2);
        u.uShine.value = k * 1.6 - 0.2;
        if (snap >= 1 && !jaws.snapped) { jaws.snapped = true; events.emit('vfx:cue', { cue: 'chomp', x: at.x, z: at.z }); R.shake?.(0.3, 0.2); for (let i = 0; i < 10; i++) surfaceFx.emit({ x: at.x + rnd(-0.4, 0.4), y: jaws.len * 0.5, z: at.z + 0.2, vx: rnd(-3, 3), vy: rnd(-0.5, 3), gravity: 7, life: 0.8, frame: 16, size: rnd(0.08, 0.2), add: 0.4, color: i % 3 ? WHITE : GOLD, alpha: 1.4 }); }
      }
    }
    if (darkHold > 0) { darkHold -= realDt; if (darkHold <= 0) darkGoal = 0; }
    dark += (darkGoal - dark) * (1 - Math.exp(-(darkGoal ? 9 : 2) * realDt));
    ctx.darkness(dark * (calm() ? 0.35 : 0.62), dark > 0.02 ? R.lure : null);
  }

  events.on('chain:hunter', ({ fishId, length = 2, object } = {}) => { hunter = { fishId, length: Math.max(2, length), object, x: object?.position.x ?? R.lure.x + 3, z: object?.position.z ?? R.lure.z + 3 }; });
  events.on('chain:choice', ({ fishId } = {}) => {
    // Without a real fish circling (tests, other builds) a shadow of our own goes round the bait.
    queueMicrotask(() => { if (!hunter?.object) { hunter = { fishId, length: 3.4, object: null, own: true, x: R.lure.x + 3, z: R.lure.z }; } });
  });
  events.on('chain:choice-end', ({ left } = {}) => {
    if (left && hunter) { from.set(hunter.x, 0, hunter.z); wave = { t: 0, dur: 0.5, size: 0.8 + hunter.length * 0.16 }; }
    hunter = null;
  });
  events.on('chain:strike', (e) => { hunter = null; if (state.render) strike(e); });
  for (const name of ['chain:haul', 'chain:lost', 'chain:over']) events.on(name, () => { hunter = null; });

  return {
    strike,
    update(dt, realDt, time) {
      if (hunter?.own) { const a = time * 1.5; hunter.x = R.lure.x + Math.cos(a) * 2.6; hunter.z = R.lure.z + Math.sin(a) * 2.2; ctx.shadowAt?.(hunter, a, time); } else ctx.shadowAt?.(null);
      update(dt, realDt, time);
    },
  };
}
