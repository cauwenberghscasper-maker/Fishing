// When a full-screen ad may come (docs/MAKEOVER.md): never in the first 3 minutes or the first 4 hauls,
// at least 2 minutes apart, and a rewarded ad the player chose counts as the last one. Pure, unit-tested.
export const LIMITS = { firstSeconds: 180, firstHauls: 4, gapSeconds: 120 };

export function createAdLimits({ now = () => performance.now() / 1000, limits = LIMITS } = {}) {
  const start = now();
  let hauls = 0;
  let last = -Infinity;
  return {
    haul() { hauls += 1; },
    /** An ad of any kind was just shown. */
    shown() { last = now(); },
    allowed() {
      const t = now();
      return t - start >= limits.firstSeconds && hauls >= limits.firstHauls && t - last >= limits.gapSeconds;
    },
  };
}
