// The terrain in square tiles that share one vertex buffer, so only the tiles in view are drawn.
// Deep sea floor, which the water hides, uses a handful of its vertices; only land high enough to throw a
// shadow is drawn into the shadow map.
import * as THREE from 'three';

const TILE = 22;       // grid cells per tile side
const DEEP = -5.5;     // a tile whose highest point is below this is drawn coarse
const SHADOW_LAND = 1.25;

export function createChunks(geo, material, seg) {
  const group = new THREE.Group();
  const position = geo.attributes.position;
  const fullIndex = geo.index;
  const row = seg + 1;
  const tiles = [];

  function makeIndex(cx, cz, step) {
    const out = [];
    for (let z = cz; z < Math.min(seg, cz + TILE); z += step) {
      for (let x = cx; x < Math.min(seg, cx + TILE); x += step) {
        const x1 = Math.min(seg, Math.min(cx + TILE, x + step)), z1 = Math.min(seg, Math.min(cz + TILE, z + step));
        const a = z * row + x, b = z1 * row + x, c = z1 * row + x1, d = z * row + x1;
        out.push(a, b, d, b, c, d);
      }
    }
    return new THREE.BufferAttribute(new Uint32Array(out), 1);
  }

  for (let cz = 0; cz < seg; cz += TILE) {
    for (let cx = 0; cx < seg; cx += TILE) {
      const g = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(geo.attributes)) g.setAttribute(name, at);
      g.boundingSphere = new THREE.Sphere();
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      mesh.name = 'terrain-tile';
      group.add(mesh);
      tiles.push({ cx, cz, mesh, step: 0 });
    }
  }

  const box = new THREE.Box3(), v = new THREE.Vector3();
  function refresh() {
    for (const t of tiles) {
      box.makeEmpty();
      for (let z = t.cz; z <= Math.min(seg, t.cz + TILE); z++) {
        for (let x = t.cx; x <= Math.min(seg, t.cx + TILE); x++) box.expandByPoint(v.fromBufferAttribute(position, z * row + x));
      }
      const step = box.max.y < DEEP ? 11 : box.max.y < DEEP + 2.5 ? 2 : 1;
      if (step !== t.step) { t.step = step; t.mesh.geometry.setIndex(makeIndex(t.cx, t.cz, step)); }
      // Rising land starts up to 15 m lower than where it ends.
      box.min.y -= 2;
      box.getBoundingSphere(t.mesh.geometry.boundingSphere);
      t.mesh.castShadow = box.max.y > SHADOW_LAND;
    }
  }
  refresh();
  return { group, fullIndex, refresh };
}
