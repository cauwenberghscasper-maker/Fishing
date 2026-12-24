// Every New Tide leaves its mark: the fisher glows, the sea and sky take a new colour, the rod grows.
// Listens to `tide:changed { level }`. Colours repeat after the last one, a little stronger each round.
import * as THREE from 'three';
import { decal, rnd } from './fx.js';
import { frameIndex } from './assets.js';

const TIDES = [
  null,
  { name: 'aqua', glow: '#46f0ff', sea: ['#58f0ff', '#1098d8', '#0a4fa0'] },
  { name: 'coral', glow: '#ff7a9c', sea: ['#ffb0c4', '#e8588a', '#7a2a78'] },
  { name: 'gold', glow: '#ffc93a', sea: ['#ffe58a', '#e8a22a', '#8a5a2a'] },
  { name: 'violet', glow: '#b478ff', sea: ['#d0a8ff', '#7a4ae0', '#36208a'] },
  { name: 'emerald', glow: '#5cff8a', sea: ['#b4ffb0', '#1fc46a', '#0a6a4a'] },
  { name: 'flame', glow: '#ff7a2a', sea: ['#ffc07a', '#f0602a', '#7a2030'] },
  { name: 'starlight', glow: '#e8f0ff', sea: ['#c4d4ff', '#4a68d8', '#141c6a'], stars: true },
];
export const tideLook = (level) => (level > 0 ? TIDES[1 + ((level - 1) % (TIDES.length - 1))] : null);

export function createTideAura(ctx) {
  const { surface, surfaceFx, R, events } = ctx;
  let look = null, level = 0, acc = 0, flare = 0;
  const color = new THREE.Color(), pos = new THREE.Vector3();
  const ring = decal('dc_ring', { size: 1.9, alpha: 0, soft: 0.5, order: 3, spin: 0.35 });
  const inner = decal('dc_rune_circle', { size: 1.5, alpha: 0, soft: 0.3, order: 3, spin: -0.25 });
  ring.visible = inner.visible = false;
  surface.add(ring, inner);

  function set(next, celebrate = false) {
    level = Math.max(0, Math.round(next) || 0);
    look = tideLook(level);
    R.tintSea?.(look?.sea ?? null, 0.62 + Math.min(0.2, Math.floor((level - 1) / 7) * 0.1));
    R.growRod?.(1 + Math.min(0.9, level * 0.13));
    ring.visible = Boolean(look);
    inner.visible = level >= 3;
    if (!look) return;
    color.set(look.glow);
    ring.userData.u.uColor.value.copy(color);
    inner.userData.u.uColor.value.copy(color);
    if (celebrate) {
      flare = 1;
      R.shake?.(0.4, 0.6);
      ctx.flash(color, 0.3);
      pos.copy(R.player.position);
      for (let i = 0; i < 8; i++) R.addRipple(pos.x + rnd(-4, 4), pos.z + rnd(2, 7), 1.4, i * 0.1);
      for (let i = 0; i < surfaceFx.n(90); i++) {
        const a = rnd(0, 6.283);
        surfaceFx.emit({ x: pos.x + Math.cos(a) * 0.6, y: pos.y + 0.1, z: pos.z + Math.sin(a) * 0.6, vx: Math.cos(a) * rnd(0.5, 4), vy: rnd(2, 8), vz: Math.sin(a) * rnd(0.5, 3), drag: 1.3, gravity: 3, life: rnd(1, 2), frame: i % 3 ? 16 : frameIndex('flare'), size: i % 3 ? rnd(0.1, 0.22) : rnd(0.3, 0.6), add: 1, color, alpha: 1.6 });
      }
    }
  }

  events.on('tide:changed', ({ level: l } = {}) => set(l, (l ?? 0) > level));

  return {
    set,
    get level() { return level; },
    update(dt, realDt, time) {
      if (!look) return;
      flare = Math.max(0, flare - realDt * 0.6);
      pos.copy(R.player.position);
      const wet = pos.y < 0 ? 0.05 : pos.y + 0.05, beat = 1 + 0.08 * Math.sin(time * 2.6);
      ring.position.set(pos.x, wet, pos.z);
      ring.scale.setScalar((1.7 + Math.min(1, level * 0.08) + flare * 6) * beat);
      ring.userData.u.uTime.value = inner.userData.u.uTime.value = time;
      ring.userData.u.uAlpha.value = 0.75 + flare;
      inner.position.set(pos.x, wet + 0.01, pos.z);
      inner.userData.u.uAlpha.value = 0.55;
      acc += dt * surfaceFx.n(6 + Math.min(16, level * 2.5));
      while (acc >= 1) {
        acc--;
        const a = rnd(0, 6.283), r = rnd(0.35, 0.75);
        surfaceFx.emit({ x: Math.cos(a) * r, y: rnd(0, 0.5), z: Math.sin(a) * r, follow: R.player, vy: rnd(0.5, 1.4), life: rnd(0.7, 1.3), frame: look.stars || Math.random() < 0.2 ? frameIndex('flare') : 16, size: rnd(0.06, look.stars ? 0.3 : 0.15), grow: -0.5, add: 1, color, alpha: 1.3 });
      }
    },
  };
}
