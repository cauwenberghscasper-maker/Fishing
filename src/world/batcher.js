// Merges props that never move into a few big meshes, one per material and per map square, so a full
// island costs a handful of draw calls. Plants keep swaying: each vertex carries how far it may lean.
// The source objects stay in the scene graph (colliders and zones read them); only their meshes hide.
import * as THREE from 'three';

const CELL = 24;            // metres per square
const NEAR_UNDERWATER = 46; // squares that lie wholly under water are not drawn further away than this

// How far a plant leans at its top, metres per metre of height.
const SWAY = [[/^palm/, 0.03], [/^kelp/, 0.16], [/^(bush|beach_grass)/, 0.09], [/^plot_kelp/, 0.05]];
const swayOf = (id) => SWAY.find(([re]) => re.test(id || ''))?.[1] ?? 0;

const time = { value: 0 };
const patched = new Map();   // source material -> swaying twin

function swayMaterial(src) {
  if (patched.has(src)) return patched.get(src);
  const mat = src.clone();
  mat.name = `${src.name}_batch`;
  mat.vertexColors = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aSway;
        uniform float uSwayTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aSway.x > 0.0) {
          float gust = 0.7 + 0.3 * sin(uSwayTime * 0.37 + aSway.y);
          transformed.x += aSway.x * gust * (sin(uSwayTime * 1.15 + aSway.y) + 0.35 * sin(uSwayTime * 2.9 + aSway.y * 1.7 + position.y));
          transformed.z += aSway.x * gust * 0.7 * cos(uSwayTime * 0.9 + aSway.y * 1.3);
        }`);
  };
  mat.customProgramCacheKey = () => 'cove-batch';
  patched.set(src, mat);
  return mat;
}

const movesItself = (o) => { let yes = false; o.traverse((c) => { if (/^anim_/.test(c.name) || c.isSkinnedMesh || c.isLight) yes = true; }); return yes; };

export function createBatcher(parent) {
  const group = new THREE.Group();
  group.name = 'batched-props';
  parent.add(group);
  const cells = new Map();    // key -> { material, cast, parts: Map(mesh -> part), mesh, dirty }
  const owners = new Map();   // object -> [{ cell, mesh }]
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

  /** Take a settled object into the merged meshes. Returns false when it has moving parts of its own. */
  function add(obj, id = obj.userData.assetId) {
    if (owners.has(obj) || movesItself(obj)) return false;
    obj.updateWorldMatrix(true, true);
    const sway = swayOf(id);
    const phase = Math.random() * 6.28;
    const list = [];
    obj.traverse((m) => {
      if (!m.isMesh || !m.visible || Array.isArray(m.material)) return;
      const key = `${Math.floor(obj.position.x / CELL)},${Math.floor(obj.position.z / CELL)}|${m.material.uuid}|${m.castShadow}`;
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { material: swayMaterial(m.material), cast: m.castShadow, parts: new Map(), mesh: null, dirty: true }));
      cell.parts.set(m, { sway, phase, baseY: obj.position.y });
      cell.dirty = true;
      list.push({ cell, mesh: m });
    });
    owners.set(obj, list);
    return true;
  }

  /** Give an object its own meshes back (before it moves, changes or leaves). */
  function release(obj) {
    const list = owners.get(obj);
    if (!list) return;
    owners.delete(obj);
    for (const { cell, mesh } of list) { cell.parts.delete(mesh); cell.dirty = true; mesh.visible = true; }
  }

  function rebuild(cell) {
    cell.dirty = false;
    cell.mesh?.geometry.dispose();
    cell.mesh?.removeFromParent();
    cell.mesh = null;
    let verts = 0, idx = 0;
    for (const m of cell.parts.keys()) { verts += m.geometry.attributes.position.count; idx += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; }
    if (!verts) return;
    const pos = new Float32Array(verts * 3), nor = new Int8Array(verts * 4), uv = new Float32Array(verts * 2), col = new Uint8Array(verts * 4).fill(255), sw = new Float32Array(verts * 2);
    const index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
    let at = 0, ix = 0;
    for (const [m, part] of cell.parts) {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        const j = at + i;
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z;
        if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j * 4] = n.x * 127; nor[j * 4 + 1] = n.y * 127; nor[j * 4 + 2] = n.z * 127; }
        if (U) { uv[j * 2] = U.getX(i); uv[j * 2 + 1] = U.getY(i); }
        if (C) { col[j * 4] = C.getX(i) * 255; col[j * 4 + 1] = C.getY(i) * 255; col[j * 4 + 2] = C.getZ(i) * 255; }
        if (part.sway) { const h = Math.max(0, v.y - part.baseY); sw[j * 2] = part.sway * h * Math.min(1, h * 0.6); sw[j * 2 + 1] = part.phase; }
      }
      const I = g.index, cnt = I ? I.count : P.count;
      for (let i = 0; i < cnt; i++) index[ix + i] = at + (I ? I.getX(i) : i);
      at += P.count; ix += cnt;
      m.visible = false;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sw, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, cell.material);
    mesh.name = 'batch';
    mesh.castShadow = cell.cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    cell.mesh = mesh;
    cell.sunk = geo.boundingBox.max.y < -0.35;
    geo.boundingBox.getCenter(v);
    cell.x = v.x; cell.z = v.z;
    if (cell.sunk) mesh.castShadow = false;
  }

  return {
    group,
    add,
    release,
    has: (obj) => owners.has(obj),
    /** Merge everything that changed, now (loading) or one square per frame (play). */
    flush() { for (const c of cells.values()) if (c.dirty) rebuild(c); },
    update(t, view) {
      time.value = t;
      for (const c of cells.values()) if (c.dirty) { rebuild(c); break; }
      if (view) for (const c of cells.values()) if (c.mesh) c.mesh.visible = !c.sunk || Math.hypot(c.x - view.x, c.z - view.z) < NEAR_UNDERWATER;
    },
    get stats() { return { cells: cells.size, objects: owners.size }; },
  };
}
