// What stands in the water (piers, wrecks, rocks, buildings): fish swim round it, not through it
// (Casper, 26 Dec). A coarse map of everything near the surface, made again when the island changes.
import * as THREE from 'three';

const CELL = 0.5, LOW = -0.5, HIGH = 2.2, MARGIN = 2;   // metres; margin in cells
const key = (i, j) => (i + 2048) * 4096 + (j + 2048);
const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();

export function createObstacles(island) {
  let cells = new Set(), seen = null, wait = 0, again = 0;

  function mark(set, p) {
    if (p.y < LOW || p.y > HIGH || island.waterDepthAt(p.x, p.z) < 0.3) return;
    set.add(key(Math.round(p.x / CELL), Math.round(p.z / CELL)));
  }
  function mesh(set, o) {
    const pos = o.geometry?.attributes?.position;
    if (!pos || o.isInstancedMesh || o.isSkinnedMesh) return;
    const idx = o.geometry.index, n = idx ? idx.count : pos.count, at = (i) => (idx ? idx.getX(i) : i);
    for (let i = 0; i + 2 < n; i += 3) {
      A.fromBufferAttribute(pos, at(i)).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(o.matrixWorld);
      const steps = Math.min(24, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / CELL)) || 1;
      for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) mark(set, V.copy(A).addScaledVector(B, u / steps).addScaledVector(C, v / steps).addScaledVector(A, -(u + v) / steps));
    }
  }
  function build() {
    const core = new Set(), box = new THREE.Box3();
    for (const o of island.solids()) {
      if (o.userData.ghost || o.visible === false) continue;
      o.updateMatrixWorld(true);
      box.setFromObject(o);
      if (box.isEmpty() || box.min.y > HIGH || box.max.y < LOW) continue;
      o.traverse((m) => { if (m.isMesh) mesh(core, m); });
    }
    const wide = new Set();
    for (const k of core) { const i = Math.floor(k / 4096), j = k % 4096; for (let a = -MARGIN; a <= MARGIN; a++) for (let b = -MARGIN; b <= MARGIN; b++) if (a * a + b * b <= MARGIN * MARGIN + 1) wide.add((i + a) * 4096 + j + b); }
    cells = wide;
  }
  const blocked = (x, z) => cells.has(key(Math.round(x / CELL), Math.round(z / CELL)));
  const depthAt = (x, z) => (blocked(x, z) ? 0 : island.waterDepthAt(x, z));
  return {
    blocked, depthAt, build,
    get size() { return cells.size; },
    /** The island as a fish knows it: water with something standing in it counts as land. */
    sea: Object.create(island, { waterDepthAt: { value: depthAt } }),
    /** The colliders are a new list after every change; the models need a moment to stand. */
    update(dt) {
      if (island.colliders !== seen) { seen = island.colliders; wait = 0.8; again = 1; }
      if (wait > 0 && (wait -= dt) <= 0) { build(); if (again-- > 0) wait = 4; }
    },
  };
}
