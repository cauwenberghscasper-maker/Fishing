// The big monsters live far out (Casper, 25 Dec: "big monsters should only spawn and stay far away from
// the island"). One measure for everybody: how many metres of open water lie between a point and any land.
export const MONSTER_SEA = 16;   // a bait this far from land can call a monster
export const MONSTER_HOME = 20;  // and this is as close as a monster swims by itself

const LOOK = Array.from({ length: 14 }, (_, i) => [Math.sin((i / 14) * Math.PI * 2), Math.cos((i / 14) * Math.PI * 2)]);

/** Metres to the nearest land or deck, in steps of 4, up to 28. */
export function offshore(island, x, z) {
  const dry = (px, pz) => island.waterDepthAt(px, pz) < 0.5 || island.deckAt(px, pz);
  if (dry(x, z)) return 0;
  for (let r = 4; r <= 24; r += 4) for (const [sx, sz] of LOOK) if (dry(x + sx * r, z + sz * r)) return r;
  return 28;
}
/** 2 = monster, 1 = shark and other big ones, 0 = the rest. */
export const bigKind = (info) => (info.tier === 'monster' ? 2 : info.tier === 'big' || (info.behaviour?.length ?? 0) >= 2.2 ? 1 : 0);
/** How far from land each of them takes a bait, and how far out it lives. */
const TAKES = [0, 12, MONSTER_SEA], LIVES = [0, 16, MONSTER_HOME];
export const takesAt = (info, out) => out >= TAKES[bigKind(info)];
export const BIG_LOOK = 3;   // metres: a shadow this long is a big one too, whatever its kind (giants)
export const livesAt = (f) => LIVES[Math.max(bigKind(f.info), f.length >= BIG_LOOK ? 1 : 0)];

/** The nearest point where monsters live. down: prefer the side the camera looks at. */
export function monsterPoint(island, x, z, down = false, out = MONSTER_HOME) {
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (let r = 12; r <= 80; r += 4) {
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (best && r + (down ? (1 - Math.cos(a)) * 12 : 0) >= best.cost) break;
      if (island.waterDepthAt(px, pz) < 4 || offshore(island, px, pz) < out) continue;
      best = { x: px, z: pz, a, cost: r + (down ? (1 - Math.cos(a)) * 12 : 0) };
      break;
    }
  }
  return best;
}
