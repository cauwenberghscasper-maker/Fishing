// The glow under the water: something rare is coming and you do not know what yet. One soft light that
// follows the fish on its way to the lure, or the hunter circling the catch. Brighter = rarer.
import * as THREE from 'three';

export const GLOW_COLORS = [null, '#5fe8ff', '#b06bff', '#ffc53d', '#ff5fae'];   // rare, epic, legendary, secret

function lightTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.62)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createGlow({ surface, water, events }) {
  const mat = new THREE.MeshBasicMaterial({ map: lightTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
  mesh.renderOrder = 4;   // under the fish silhouettes (5): the body stays dark inside the light
  mesh.visible = false;
  mesh.name = 'rare-glow';
  surface.add(mesh);
  let on = null, k = 0, t = 0;

  return {
    /** Point it at a fish (null = off). level 1..4. */
    follow(fish, level = 0) {
      const next = fish && level > 0 ? fish : null;
      if (next === on) return;
      if (next) {
        mat.color.set(GLOW_COLORS[level]);
        mesh.userData.level = level;
        events.emit('fish:glow', { uid: next.uid, level, color: GLOW_COLORS[level], object: next.object });
      }
      on = next;
    },
    update(dt) {
      t += dt;
      k += ((on ? 1 : 0) - k) * (1 - Math.exp(-5 * dt));
      mesh.visible = k > 0.02;
      if (!mesh.visible) return;
      const level = mesh.userData.level || 1;
      if (on) mesh.position.set(on.pos.x, water.surfaceY(on.pos.x, on.pos.z) + 0.03, on.pos.z);
      const size = (2.4 + level * 1.1 + Math.min(3.5, (on?.length || 1) * 0.9)) * (1 + 0.1 * Math.sin(t * 5));
      mesh.scale.set(size, 1, size);
      mat.opacity = k * (0.35 + level * 0.12) * (0.85 + 0.15 * Math.sin(t * 7));
    },
    get level() { return on ? mesh.userData.level : 0; },
  };
}
