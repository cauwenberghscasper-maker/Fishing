// The feel of the fight in one place: hit-stop, slow motion, camera kicks and haptics.
// src/core/haptics.js belongs to the sound agent; until it exists (or if it lacks a name) the plain
// vibrate patterns below are used, so nothing here can fail.
const found = Object.values(import.meta.glob('../core/haptics.js', { eager: true }))[0] || null;

const PATTERNS = {
  tick: 8, bite: [40, 30, 90], hook: 40, warn: [18, 30, 18], choice: [20, 40, 20],
  strike: [90, 30, 140], monster: [120, 40, 160, 40, 220], snap: [160], save: [30, 30, 60], haul: [30, 40, 60, 40, 100], good: 25,
};

function buzz(name) {
  const h = found?.haptics ?? found?.default ?? found;
  try {
    if (typeof h?.[name] === 'function') { h[name](); return; }
    if (typeof h?.play === 'function') { h.play(name); return; }
    if (typeof h?.buzz === 'function') { h.buzz(PATTERNS[name] ?? 20); return; }
    if (!found) navigator.vibrate?.(PATTERNS[name] ?? 20);
  } catch { /* never let a buzz stop a fight */ }
}

const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function createFeel({ state, loop, cameraRig }) {
  const calm = () => Boolean(state.settings?.calm ?? reduced?.matches);   // the "calm effects" switch

  let queue = null;   // slow motion that follows a hit-stop
  return {
    buzz,
    shake: (amp, sec = 0.4) => cameraRig.shakeFor(calm() ? amp * 0.2 : amp, sec),
    slow: (k, sec) => loop.slowmo(k, sec),
    /** Freeze for `stop` seconds, then `slow` motion for `sec`. */
    hit(stop, slow = 1, sec = 0) { loop.slowmo(0.02, stop); queue = slow < 1 ? { at: stop, slow, sec } : null; },
    update(realDt) {
      if (!queue) return;
      queue.at -= realDt;
      if (queue.at <= 0) { loop.slowmo(queue.slow, queue.sec); queue = null; }
    },
  };
}
