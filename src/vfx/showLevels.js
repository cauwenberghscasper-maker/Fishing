// The rarity show round the chain picture, five steps:
//   0 common     quick pop: stars and a splash
//   1 rare       a ring of light on the water, a burst of colour
//   2 epic       a glow under the water first; slow motion, the sky takes the fish's colour, rays
//   3 legendary  the sea parts, a pillar of light, the camera swoops in
//   4 secret     the sky turns, time stops, only a silhouette rises; then the reveal
// `pre` is the anticipation in seconds before anything leaves the water (half of it the second time).
// Safety for children: colour, never white, and never more than a few pulses a second (vfx/index.js).
import * as THREE from 'three';
import { decal, ribbon, rnd } from './fx.js';
import { frameIndex } from './assets.js';
import { arcPoint } from './fishSprite.js';
import { createParting } from './parting.js';

export const LEVELS = [
  { pre: 0.1, color: '#ffe9a8', drama: 0, stars: 16, rays: 0.22 },
  { pre: 0.35, color: '#46c8ff', drama: 0, stars: 28, rays: 0.42 },
  { pre: 0.7, color: '#b765ff', drama: 0.45, stars: 40, rays: 0.6 },
  { pre: 1.2, color: '#ffc02e', drama: 0.6, stars: 56, rays: 0.75 },
  { pre: 1.7, color: '#ff4fc8', drama: 1, stars: 80, rays: 0.8 },
];
const PARTY = ['#ff4f8b', '#ffd23f', '#3fe0ff', '#8dff5a', '#b76bff', '#ff8a2a'].map((c) => new THREE.Color(c));
const clamp = THREE.MathUtils.clamp;

export function createLevelShow(ctx, S) {
  const { surfaceFx, camera, R, lighting, calm } = ctx;
  const color = new THREE.Color(LEVELS[0].color), mood = new THREE.Color();
  let level = 0, look = null;
  let drama = 0, bangT = -1, motes = 0;
  const shotFrom = S.shot.position.clone();
  const far = (S.dist + S.base.z - S.backZ) / S.dist;   // how much larger things at the back must be
  const eyeY = S.shot.position.y;
  const p = {}, v = new THREE.Vector3();

  const rays = decal('tx_burst', { size: 1, alpha: 0, soft: 0.7, order: 40, spin: 0.05 });
  rays.geometry.rotateX(Math.PI / 2);
  rays.material.polygonOffset = false;
  const glow = decal('dc_ring', { size: 1, alpha: 0, soft: 0.95, order: 43, spin: 0.4 });
  const ring = decal('dc_ring', { size: 1, alpha: 0, soft: 0, order: 45 });
  const halo = decal('dc_ring', { size: 1, alpha: 0, soft: 0, order: 41 });   // the same ring standing up behind the line
  halo.geometry.rotateX(Math.PI / 2);
  halo.material.polygonOffset = false;
  S.group.add(rays, glow, ring, halo);
  let pillar = null, sea = null;

  function setLevel(next, topLook, elementLook) {
    level = next;
    look = elementLook ?? topLook;
    mood.set(level >= 4 ? '#8a35ff' : LEVELS[level].color);
    if (level < 4) mood.lerp(color.set(look?.color || LEVELS[level].color), 0.5);
    color.set(level === 0 && !look?.color ? LEVELS[0].color : look?.color || look?.glint || LEVELS[level].color);
    if (level >= 4) color.lerp(new THREE.Color(LEVELS[4].color), 0.7);
    for (const d of [rays, glow, ring, halo]) d.userData.u.uColor.value.copy(color);
    if (level >= 3 && !pillar) {
      pillar = ribbon('tx_beam', { width: 3, color: `#${color.getHexString()}`, add: 1, segments: 2, order: 39, edge: 0.2 });
      S.group.add(pillar);
      sea = createParting();
      sea.uniforms.uGlow.value.copy(color);
      const half = Math.min(S.high * camera.aspect * 0.4, 2.2 + S.L[S.L.length - 1] * 0.45);
      sea.place(S.shot.look.x, S.clip, S.base.z, half, S.high * 0.17, S.dist * 1.05);
      S.group.add(sea.group);
    }
  }

  /** The moment everything is revealed: stars, colour, a ring that runs out over the water. */
  function bang() {
    bangT = 0;
    const cfg = LEVELS[level], n = surfaceFx.n(cfg.stars * (calm() ? 0.5 : 1));
    arcPoint(S.a0, S.k, S.total * 0.5, p);
    const x = S.base.x + p.x, y = p.y;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), sp = rnd(1.5, 6) * (0.7 + S.high * 0.045), c = level >= 4 || level === 0 ? PARTY[i % PARTY.length] : i % 3 ? color : PARTY[1];
      surfaceFx.emit({ x: x + Math.cos(a) * 0.5, y: y + Math.sin(a) * 0.8, z: S.base.z + rnd(-0.4, 0.8), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 1.2, vz: rnd(-0.5, 1.5), drag: 1.5, gravity: 2.2, life: rnd(0.8, 1.7), frame: i % 7 === 0 ? frameIndex('flare') : 16, size: (i % 7 === 0 ? rnd(0.3, 0.6) : rnd(0.1, 0.24)) * (0.7 + S.high * 0.04), add: i % 7 === 0 ? 1 : 0.35, color: c, alpha: 1.5, spin: rnd(-4, 4) });
    }
    if (look?.kind === 'element') ctx.catchFx.elementBurst(S.fish.find((f) => ctx.looks(f.variant) === look)?.variant, look, v.set(x, y, S.base.z + 0.3), 1 + S.high * 0.04);
    if (level >= 1) { ctx.flash(color, 0.22 + level * 0.05); R.shake?.(0.25 + level * 0.12, 0.45); }
  }

  function update(dt, time, { since, bang: afterBang }) {
    const cfg = LEVELS[level], quiet = calm();
    if (bangT >= 0) bangT += dt;
    // Before: a light under the water grows, bubbles and sparks rise, faster and faster.
    const wait = clamp(1 + since / Math.max(0.05, S.pre), 0, 1), pre = since < 0 ? wait : Math.max(0, 1 - since * 3);
    glow.position.set(S.base.x, S.clip + 0.06, S.base.z);
    glow.scale.setScalar((0.8 + wait * 1.7) * (1 + S.L[S.L.length - 1] * 0.35));
    glow.userData.u.uTime.value = time;
    glow.userData.u.uAlpha.value = pre * (0.8 + level * 0.35) * (1 + (quiet ? 0 : 0.18 * Math.sin(since * 14)));
    if (since < 0) {
      motes += dt * (8 + level * 14) * (0.3 + wait);
      while (motes >= 1) {
        motes--;
        const a = rnd(0, 6.283), r = rnd(0.2, 1.4) * (0.6 + level * 0.2);
        surfaceFx.emit({ x: S.base.x + Math.cos(a) * r, y: S.clip, z: S.base.z + Math.sin(a) * r * 0.6, vx: -Math.cos(a) * 0.5, vy: rnd(1.2, 3.4), vz: 0, life: rnd(0.5, 1), frame: Math.random() < 0.3 ? frameIndex('flare') : 16, size: rnd(0.08, 0.26), add: 1, color, alpha: 1.5 });
      }
    }
    // Rings of light at the bang: one flat on the sea, one standing behind the line.
    const rk = bangT >= 0 ? clamp(bangT / 0.9, 0, 1) : 0, out = 1 - Math.pow(1 - rk, 3);
    ring.position.set(S.base.x, S.clip + 0.08, S.base.z);
    ring.scale.setScalar(0.5 + out * S.high * 1.5);
    ring.userData.u.uAlpha.value = level >= 1 && rk > 0 ? (1 - rk) * 1.6 : 0;
    arcPoint(S.a0, S.k, S.total * 0.52, p);
    const bx = S.shot.look.x + (S.base.x + p.x - S.shot.look.x) * far, by = eyeY + (p.y - eyeY) * far;
    halo.position.set(bx, by, S.backZ);
    halo.scale.setScalar((0.5 + out * S.high * 0.95) * far);
    halo.userData.u.uAlpha.value = level >= 1 && rk > 0 ? (1 - rk * 0.75) * (rk < 1 ? 1.1 : 0.28) * S.fade : 0;
    // Rays turn slowly behind the whole line.
    const shine = clamp((level >= 4 ? afterBang : since) / 0.5, 0, 1) * S.fade;
    rays.position.set(bx, by, S.backZ - 0.5);
    rays.scale.setScalar(S.high * 1.5 * far);
    rays.userData.u.uTime.value = time;
    rays.userData.u.uAlpha.value = shine * cfg.rays;
    // The light changes with the level; at the bang of a secret it snaps from dark to colour.
    const want = S.leaving ? 0 : cfg.drama * (quiet ? 0.15 : 1);
    drama += (want - drama) * (1 - Math.exp(-(S.leaving ? 5 : 3.2) * dt));
    lighting.setDrama(drama * S.fade, mood, level >= 4 && !quiet ? 1 : 0);
    if (sea) {
      const rise = S.leaving ? Math.max(0, 1 - S.leaving) : clamp((since + S.pre) / Math.max(0.3, S.pre * 0.8), 0, 1);
      sea.update(time, rise * rise * (3 - 2 * rise), lighting.light);
    }
    if (pillar) {
      const w = 1.2 + S.L[S.L.length - 1] * 0.7;
      pillar.userData.set([v.set(S.base.x, S.clip - 0.2, S.base.z - 0.4).clone(), v.set(S.base.x + 0.2, S.high * 1.6, S.base.z - 0.4).clone()], camera, w);
      pillar.userData.u.uAlpha.value = clamp((since + S.pre * 0.6) / 0.6, 0, 1) * S.fade * 0.85;
    }
    // Camera: legendary and up start low over the water and swoop to the shot; then a slow push in.
    const go = clamp((since + S.pre) / (S.pre + 0.7), 0, 1), glide = level >= 3 && !quiet ? Math.pow(1 - go, 2) : 0;
    S.shot.position.copy(shotFrom);
    S.shot.position.x += -S.dist * 0.42 * glide + Math.sin(S.t * 0.35) * 0.22;
    S.shot.position.y += S.high * 0.42 * glide;
    S.shot.position.z += -S.dist * 0.3 * glide - Math.min(0.9, S.t * 0.07);
  }

  return {
    setLevel, bang, update,
    color,
    dispose() {
      lighting.setDrama(0);
      for (const m of [rays, glow, ring, halo, pillar]) { m?.geometry.dispose(); m?.material.dispose(); }
      sea?.dispose();
    },
  };
}
