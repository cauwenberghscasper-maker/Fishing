// The picture the game is about: painted fish in one line, each with the tail of the one before it in
// its jaws. Used on the water during the fight (session.js) and in the air at the haul (catchShow.js).
// Cut-outs face the camera; poses.js says where each one's mouth and tail are.
import * as THREE from 'three';
import { rawAssetEntry } from '../core/assets.js';
import { poseOf } from './poses.js';

const clamp = THREE.MathUtils.clamp;
const loader = new THREE.TextureLoader();
const textures = new Map();
export const BITE = 0.86;   // how much of a fish still shows outside the next one's jaws

/** Load a fish's cut-out early (at the bite, when the hunter shows up), so it never pops in. */
export function preloadCard(fishId) {
  if (!fishId) return Promise.resolve(null);
  if (textures.has(fishId)) return textures.get(fishId);
  const e = rawAssetEntry('fish', fishId);
  const src = e?.rest || e?.preview || e?.hero;
  const p = src ? new Promise((res) => loader.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null))) : Promise.resolve(null);
  textures.set(fishId, p);
  return p;
}

/**
 * Drawn lengths: real proportions, but every fish readable and clearly bigger than the last, and a
 * GIANT or COLOSSAL one visibly out of scale. fish: [{ length, scale }] (natural length, size scale).
 */
export function lineLengths(fish, { unit = 1.2, longest = 8 } = {}) {
  let prev = 0;
  const lens = fish.map(({ length, scale = 1 }, i) => {
    const huge = Math.pow(scale, 0.7);
    if (i === 0) return (prev = huge);
    return (prev = clamp(Math.pow(length / fish[0].length, 0.75) * huge, prev * 1.24, prev * 1.7 * huge));
  });
  const total = lens.reduce((s, l, i) => s + l * (i < lens.length - 1 ? BITE : 1), 0);
  const k = Math.min(unit, longest / total);
  return lens.map((l) => l * k);
}

const WHITE = new THREE.Color(1, 1, 1);
function washOf(look) {
  const c = look?.color || look?.overlay?.albedoTint || null;
  // Bright enough to glow a little (tone mapping keeps it from burning out).
  return c ? new THREE.Color(c).lerp(WHITE, 0.25).multiplyScalar(look.kind === 'element' ? 1.7 : 1.25) : WHITE.clone();
}

export function createLineup({ parent, cameraRig, renderOrder = 40, name = 'fish-line' }) {
  const group = new THREE.Group();
  group.name = name;
  parent.add(group);
  const cards = [];
  const right = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3();

  /** look: the mutation's entry of variants-look.json, for its colour. */
  function add(fishId, look = null) {
    const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, opacity: 0 });
    const card = new THREE.Sprite(mat);
    card.renderOrder = renderOrder + cards.length;   // the bigger jaws close over the smaller tail
    card.visible = false;
    card.userData = { fishId, ready: false, wash: washOf(look) };
    group.add(card);
    cards.push(card);
    preloadCard(fishId).then((tex) => { if (tex) { mat.map = tex; mat.needsUpdate = true; card.userData.ready = true; } });
    return card;
  }

  return {
    cards,
    add,
    /** Call once per frame before place(). */
    begin() {
      right.setFromMatrixColumn(cameraRig.camera.matrixWorld, 0);
      up.setFromMatrixColumn(cameraRig.camera.matrixWorld, 1);
    },
    /** Put card i with its mouth and tail at two world points. */
    place(i, mouth, tail, { opacity = 1, spin = 0, tint = 1, dark = 0 } = {}) {
      const card = cards[i];
      if (!card) return;
      d.subVectors(tail, mouth);
      const sx = d.dot(right), sy = d.dot(up), L = Math.max(0.05, Math.hypot(sx, sy));
      const p = poseOf(card.userData.fishId), image = card.material.map?.image;
      const aspect = image ? image.width / image.height : p.aspect;
      const tx = p.tx - p.mx, ty = -(p.ty - p.my) / aspect;
      const w = L / Math.hypot(tx, ty);
      card.center.set(p.mx, 1 - p.my);
      card.position.copy(mouth);
      card.scale.set(w, w / aspect, 1);
      card.material.rotation = Math.atan2(sy, sx) - Math.atan2(ty, tx) + spin;
      card.material.opacity = opacity;
      // Water takes the warmth out, a mutation washes it in its colour, dark = only the silhouette.
      card.material.color.setRGB(0.55 + 0.45 * tint, 0.78 + 0.22 * tint, 0.82 + 0.18 * tint).multiply(card.userData.wash).multiplyScalar(1 - 0.97 * dark);
      card.visible = card.userData.ready && opacity > 0.01;
    },
    clear() { for (const c of cards.splice(0)) { c.material.dispose(); c.removeFromParent(); } },
    dispose() { this.clear(); group.removeFromParent(); },
  };
}
