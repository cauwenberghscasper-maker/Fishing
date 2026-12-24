// Fish under the water are the first thing a player reads, so they are drawn bigger and darker than
// life: small fish a little, big ones a lot. This only changes how they look; bites, reach and the
// fight use the fish's real length.
import { BODY_TYPES } from '../fishing/swim.js';
import { cellIndex } from '../fishing/silhouettes.js';

const BIG = 1.6;   // metres: from here on a fish should look like trouble

// Broad bodies (ray, jelly, bulky, flat, shelled) grow less: they already fill the water.
const BROAD = new Set([BODY_TYPES.ray, BODY_TYPES.jelly, BODY_TYPES.bulky, BODY_TYPES.flat, BODY_TYPES.shelled]);

export function boldShadows(shadows) {
  const { set, acquire } = shadows;
  const pose2 = {}, look2 = {};
  const broad = new Map();
  shadows.acquire = (opts) => { const i = acquire(opts); if (i !== null) broad.set(i, BROAD.has(opts.body)); return i; };
  shadows.set = (i, pose, swim, look) => {
    const big = Math.min(1, Math.max(0, (pose.length - 0.5) / (BIG - 0.5)));
    Object.assign(pose2, pose);
    pose2.length = pose.length * (broad.get(i) ? 1.05 + 0.2 * big : 1.3 + 0.35 * big);
    // Drawn just under the surface: right where the lure would find it, and never cut by the sea floor.
    if (pose.y < -0.1) pose2.y = -0.1 + (pose.y + 0.1) * 0.12;
    pose2.width = (pose.width || 1) * (1.06 + 0.1 * big);
    Object.assign(look2, look);
    look2.opacity = Math.min(0.94, look.opacity * (1.35 + 0.35 * big));
    look2.blur = Math.max(0, (look.blur || 0) * (0.62 - 0.2 * big));
    set(i, pose2, swim, look2);
  };
  return shadows;
}

/** One extra shadow for a giant that is not a real fish (the choice moment in tests). null hides it. */
export function createGhostShadow(shadows) {
  let i = null;
  return (at, angle = 0, time = 0) => {
    if (!at) { if (i !== null) { shadows.release(i); i = null; } return; }
    if (i === null) i = shadows.acquire({ cell: cellIndex('generic'), body: BODY_TYPES.fusiform });
    shadows.set(i, { x: at.x, y: -0.4, z: at.z, heading: -angle, length: at.length, width: 1 }, { phase: time * 5, amp: 0.09, freq: 1 }, { opacity: 0.85 });
  };
}
