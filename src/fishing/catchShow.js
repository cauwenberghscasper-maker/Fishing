// The haul: every fish of the chain bursts out of the water in one line, each in the jaws of the next,
// and hangs there in slow motion, from the rod tip outwards, until the reveal closes. The world's own
// picture (vfx, `rarity:show`) hides this one by its name, 'chain-haul', when it is up.
import * as THREE from 'three';
import { BITE, createLineup, lineLengths } from './lineup.js';

const clamp = THREE.MathUtils.clamp;
const RISE = 0.85;      // seconds (game time) from the water to the line
const HOLD = 0.4;

export function createCatchShow({ surface, water, splashes, cameraRig, rod, hooks }) {
  let show = null;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), tip = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

  function start(list, result) {
    const lens = lineLengths(list.map((f) => ({ length: f.natural ?? f.length, scale: hooks.scale(f.size) })), { unit: 2, longest: 7.6 });
    const lineup = createLineup({ parent: surface, cameraRig, renderOrder: 60, name: 'chain-haul' });
    show = { t: 0, list, result, lens, lineup, trail: 0, sent: false, dark: result.haul.show >= 3 ? 1 : 0, total: lens.reduce((s, l) => s + l * BITE, 0), from: list.map((f) => f.pos.clone().setY(-0.3)) };
    list.forEach((f, i) => {
      lineup.add(f.info.model || f.id, hooks.look(f.variant));
      splashes.splash(f.pos.x, f.pos.z, 1.8 + i * 0.6);
      water.addRipple(f.pos.x, f.pos.z, 1.6);
      water.addRipple(f.pos.x, f.pos.z, 0.9, 0.2);
    });
  }

  /** One frame. Returns the point the line runs to (the first mouth), or null when nothing shows. */
  function update(dt) {
    if (!show) return null;
    const S = show, cam = cameraRig.camera;
    S.t += dt;
    S.lineup.begin();
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    up.setFromMatrixColumn(cam.matrixWorld, 1);
    rod.tipWorld(tip);
    // From the rod to where the fish came out, but never flat across a phone.
    const f0 = S.from[0];
    a.set(f0.x - tip.x, -tip.y, f0.z - tip.z);
    let sx = a.dot(right), sy = a.dot(up);
    const n = Math.hypot(sx, sy) || 1;
    sx /= n; sy /= n;
    if (cam.aspect < 1 && Math.abs(sy) < 0.8) { sy = (Math.sign(sy) || 1) * 0.8; sx = (Math.sign(sx) || 1) * 0.6; }
    let along = 0.45, head = null;
    // The first fish leads, the rest is torn out of the water behind it: one line all the way up.
    S.list.forEach((f, i) => {
      const k = clamp((S.t - i * 0.07) / RISE, 0, 1), e = 1 - Math.pow(1 - k, 3), L = S.lens[i];
      const point = (at, out) => {
        const w = Math.sin(S.t * 3.2 - at * 0.7) * 0.05 * at;
        return out.copy(tip).addScaledVector(right, sx * at - sy * w).addScaledVector(up, sy * at + sx * w);
      };
      point(along, a);
      along += L * (i < S.list.length - 1 ? BITE : 1);
      point(along, b);
      const lift = Math.sin(k * Math.PI) * (0.7 + i * 0.2);
      a.lerpVectors(S.from[i], a, e).addScaledVector(up, lift);
      b.lerpVectors(S.from[i], b, e).addScaledVector(up, lift * 0.6);
      if (i === 0) head = a.clone();
      S.lineup.place(i, a, b, { opacity: clamp(k * 6, 0, 1), spin: Math.pow(1 - e, 2) * 1.6 * (i % 2 ? 1 : -1), dark: S.dark });
      f.object?.position.copy(a).lerp(b, 0.5);
    });
    // Legendary and up: the silhouette first, the fish itself halfway through the show.
    if (S.lit) S.dark = Math.max(0, S.dark - dt * 5);
    S.trail -= dt;
    if (S.trail <= 0 && S.t < RISE) {
      S.trail = 0.06;
      for (const f of S.list) splashes.splash(f.object.position.x, f.object.position.z, 0.3);
    }
    if (!S.sent && S.t >= RISE + HOLD + S.list.length * 0.07) { S.sent = true; hooks.landed(S.list); }
    return head;
  }

  return {
    start, update,
    get active() { return Boolean(show); },
    /** How far the line reaches, for the camera. */
    get reach() { return show ? show.total : 0; },
    get anchor() { return show?.from[0] ?? null; },
    /** Let the silhouettes turn into fish. */
    light() { if (show) show.lit = true; },
    stop() { show?.lineup.dispose(); show = null; },
  };
}
