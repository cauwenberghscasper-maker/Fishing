// The HUD grows with the player: coin and cast first, then one thing at a time when it becomes useful.
// Derived from the save, so an old player sees everything at once and nothing extra is stored.
import { getCount } from '../economy/counters.js';

export function upgradesOf(p) {
  return ['rods', 'reels', 'lines', 'hooks'].reduce((n, g) => n + Math.max(0, (p.owned?.[g]?.length ?? 1) - 1), 0);
}

export function unlocks(p) {
  const caught = p.stats?.caught ?? 0;
  const upgrades = upgradesOf(p);
  const played = caught > 0 || getCount(p, 'lost') > 0;
  const built = (p.island?.plots?.length ?? 1) > 1 || (p.island?.piers?.length ?? 0) > 0;
  return {
    shop: played,
    settings: played,
    build: upgrades > 0 || built,
    tide: caught >= 6 && (upgrades > 0 || built),
    logbook: Object.keys(p.fishdex ?? {}).length >= 4,
    // inside the shop
    bait: caught >= 14 || upgrades >= 3,
    tools: upgrades >= 4 || caught >= 30,
  };
}
