// The camera is low, so a building or palm on the near side could hide the fisher. When something tall
// stands between the two, the camera rises just enough to look over it.
import * as THREE from 'three';

const box = new THREE.Box3();

export function createSightline({ island, player, cameraRig }) {
  let timer = 0;
  // Height and half width of an object, measured once.
  function measure(obj) {
    if (!obj.userData.sight) {
      box.setFromObject(obj);
      obj.userData.sight = { top: box.max.y, half: (box.max.x - box.min.x) / 2, near: box.min.z, x: (box.max.x + box.min.x) / 2, at: obj.position.x + obj.position.z };
    }
    return obj.userData.sight;
  }

  return {
    update(dt) {
      timer -= dt;
      if (timer > 0) return;
      timer = 0.2;
      const p = player.position;
      const head = Math.max(0, p.y) + 1.1;
      let need = cameraRig.basePitch;
      const lists = [Object.values(island.buildings).map((b) => b.obj), island.group.children.find((g) => g.name === 'plots')?.children ?? [], island.group.children.find((g) => g.name === 'decor')?.children ?? []];
      for (const list of lists) {
        for (const o of list) {
          if (!o || o.position.z <= p.z + 0.3 || o.position.z > p.z + 14 || Math.abs(o.position.x - p.x) > 7) continue;
          const s = measure(o);
          if (s.top < head + 0.2 || Math.abs(s.x - p.x) > s.half * 0.8 + 0.3) continue;
          const away = Math.max(0.6, s.near - p.z);
          need = Math.max(need, THREE.MathUtils.radToDeg(Math.atan2(s.top - head, away)) + 3);
        }
      }
      cameraRig.setLift(Math.min(64, need) - cameraRig.basePitch);
    },
  };
}
