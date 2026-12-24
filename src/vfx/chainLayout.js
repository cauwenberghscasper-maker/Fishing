// Where the chain hangs: sizes, the arc it follows, the water it leaves and the camera that sees it all,
// for any screen shape.
import * as THREE from 'three';
import { arcPoint } from './fishSprite.js';

const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils;
const SIZE = { normal: 1, big: 1.12, giant: 1.35, colossal: 1.75 };

/** Sizes in metres: true proportions, but every fish readable and clearly bigger than the last. */
function sizes(fish, lengthOf) {
  let prev = 1;
  const rel = fish.map((f, i) => {
    const boost = SIZE[f.size] ?? 1;
    prev = i === 0 ? boost : clamp(prev * Math.pow(lengthOf(f.fishId) / lengthOf(fish[i - 1].fishId), 0.7), prev * 1.22, prev * 1.46) * boost;
    return prev;
  });
  const unit = fish.length === 1 ? clamp(1.5 + lengthOf(fish[0].fishId) * 0.8, 2, 5.2) : 1.5;
  return rel.map((r) => r * unit);
}

// Water for the line to come out of, close to the fisher: in front first (the camera looks north).
function exitPoint(R, px, pz, dx) {
  const wet = (x, z) => R.waterDepthAt(x, z) > 0.35;
  for (const x of [0, 0.4, -0.4]) for (const z of [2.2, 2.8, 3.5, 4.3, 5.2]) if (wet(px + dx + x, pz + z)) return { x: px + dx + x, z: pz + z, wet: true };
  for (const z of [1.5, -2.5, -4, -6]) for (const x of [0, -1, 1, -2]) if (wet(px + dx + x, pz + z)) return { x: px + dx + x, z: pz + z, wet: true };
  return { x: px + dx, z: pz + 2.2, wet: false };
}

export function layoutChain({ fish, arts, aspect, R, lengthOf }) {
  const n = fish.length, L = sizes(fish, lengthOf), start0 = [];
  const wide = smoothstep(aspect, 0.6, 1.5);
  // From the biggest (its tail still in the sea) up to the smallest at the top.
  start0[n - 1] = n === 1 ? 0.5 : -0.3 * L[n - 1];
  for (let i = n - 2; i >= 0; i--) start0[i] = start0[i + 1] + (arts[i + 1].hx + (1 - arts[i + 1].hx) * 0.35) * L[i + 1] - arts[i].tx * L[i];
  const total = start0[0] + L[0];
  const a0 = lerp(1.72, 1.3, wide), a1 = lerp(0.82, 0.02, wide);
  const k = (a0 - a1) / total;
  const end = arcPoint(a0, k, total, {});
  // How many metres the picture shows from top to bottom, so the whole line and the fisher fit.
  const thick = L[n - 1] * arts[n - 1].aspect;
  const high = Math.max(n === 1 ? 7.8 : 6.8, (end.y + 0.5) * lerp(1.2, 1.36, wide), (end.x + thick * 0.72 + 0.7) / aspect);
  const player = R.player.position;
  const base = exitPoint(R, player.x, player.z, -end.x * 0.5 - Math.min(lerp(0.9, 2.2, wide), high * aspect * (n === 1 ? 0.24 : 0.14)));
  const fov = lerp(52, 42, wide);
  const dist = high / (2 * Math.tan(degToRad(fov / 2)));
  const cx = base.x + end.x * 0.5 + thick * lerp(0.02, 0.1, wide), camZ = base.z + dist;
  const ground = Math.max(0, R.heightAt(cx, camZ));
  return {
    L, start0, total, a0, k, high, base, dist, wide,
    // Light behind the line stands behind the island too, so it never washes over the fisher.
    backZ: Math.min(base.z, player.z) - 11,
    clip: base.wet ? 0.02 : Math.max(0, R.heightAt(base.x, base.z)),
    shot: { position: new THREE.Vector3(cx + 0.4, ground + 1.1 + high * 0.09, camZ), look: new THREE.Vector3(cx, high * 0.4, base.z), fov, ease: 5.5 },
  };
}
