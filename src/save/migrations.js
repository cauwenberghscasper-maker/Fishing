// Old saves become current ones here. Every step stays for ever: players come back after months.
export const PROFILE_VERSION = 5;

// Fish ids retired in the 6 Nov redesign (master prompt 5.2) → their replacements.
const RETIRED_FISH = {
  sunscale_sardine: 'glasswing_sardine',
  driftwood_perch: 'driftback',
  chartfish: 'compass_flounder',
  tidepool_goby: 'shellback_blenny',
  kelp_ribbon: 'kelp_wraith',
  bellbuoy_bass: 'old_mooring',
};

/** Ordered migrations. Each takes a profile at version `to - 1` and returns it at version `to`. Never remove one. */
export const MIGRATIONS = [
  {
    to: 1,
    // v0: anything saved before versioning (or the M0 stub). Only shape fixes; sanitize fills the rest.
    up: (p) => ({ ...p, version: 1 }),
  },
  {
    to: 2,
    // v2: rename retired fish ids in the cooler and the logbook, merging logbook records.
    up: (p) => {
      const rename = (id) => RETIRED_FISH[id] ?? id;
      const cooler = Array.isArray(p.cooler) ? p.cooler.map((c) => ({ ...c, fishId: rename(c?.fishId) })) : p.cooler;
      const fishdex = {};
      for (const [id, rec] of Object.entries(p.fishdex ?? {})) {
        const to = rename(id);
        const prev = fishdex[to];
        fishdex[to] = prev
          ? { ...prev, count: (prev.count ?? 0) + (rec?.count ?? 0), heaviest: Math.max(prev.heaviest ?? 0, rec?.heaviest ?? 0) }
          : rec;
      }
      return { ...p, cooler, fishdex, version: 2 };
    },
  },
  {
    to: 3,
    // v3: island growth (master prompt 4.6). The old plots (gull_spit, tidewrack_flats, lantern_point, kelp_shallows)
    // are refunded at their old price; the old 5-stage buildings map onto l1-l3; everyone starts with the rowboat.
    up: (p) => {
      const OLD_PLOT_COST = { gull_spit: 1500, tidewrack_flats: 6000, lantern_point: 18000, kelp_shallows: 45000 };
      const oldPlots = Array.isArray(p.island?.plots) ? p.island.plots : [];
      const refund = oldPlots.reduce((sum, id) => sum + (OLD_PLOT_COST[id] ?? 0), 0);
      const b = p.island?.buildings ?? {};
      const fivestage = (v) => [1, 2, 2, 3, 3][Math.max(0, Math.min(4, v | 0))];   // shop, cooler, workers_hut were always built
      const fourstage = (v) => Math.max(0, Math.min(3, v | 0));                      // smokehouse, aquarium (0 = not built)
      const buildings = {
        shop: fivestage(b.shop),
        cooler: fivestage(b.cooler),
        workers_hut: fivestage(b.workers_hut),
        smokehouse: fourstage(b.smokehouse),
        aquarium: fourstage(b.aquarium),
        boat_dock: fourstage(b.boat_dock),
      };
      // a v2 player already had a cove with a shop, cooler and hut: give them the land those stand on
      const plots = ['sandbar', 'palm_spit'];
      return {
        ...p,
        coins: (Number.isFinite(p.coins) ? p.coins : 0) + refund,
        island: { plots, piers: [], buildings, boat: 'rowboat' },
        cooler: Array.isArray(p.cooler) ? p.cooler.map((c) => ({ ...c, variant: c?.variant ?? 'basic' })) : p.cooler,
        version: 3,
      };
    },
  },
  {
    to: 4,
    // v4: buildings are placed on the island (9b.6): level number → { level, x, z, rot }. x/z null = Agent A's default spot.
    up: (p) => {
      const b = p.island?.buildings ?? {};
      const buildings = Object.fromEntries(Object.entries(b).map(([id, v]) => [id, typeof v === 'object' && v ? v : { level: Number.isFinite(v) ? v : 0, x: null, z: null, rot: 0 }]));
      return { ...p, island: { ...(p.island ?? {}), buildings }, version: 4 };
    },
  },
  {
    to: 5,
    // v5 (4.7b): baits become stacks. A bait bought for good before gets 20 of it; breadcrust stays unlimited.
    up: (p) => {
      const stacks = { ...(p.stacks ?? {}) };
      for (const id of Array.isArray(p.owned?.baits) ? p.owned.baits : []) if (id !== 'breadcrust' && !(id in stacks)) stacks[id] = 20;
      return { ...p, stacks, version: 5 };
    },
  },
];

/** A building's saved state: { level, x, z, rot } (x/z null until placed). */
export function buildingState(v, fallbackLevel = 0) {
  const level = typeof v === 'object' && v ? v.level : v;
  const fin = (n) => (Number.isFinite(n) ? n : null);
  return {
    level: Number.isFinite(level) ? Math.max(0, Math.floor(level)) : fallbackLevel,
    x: typeof v === 'object' && v ? fin(v.x) : null,
    z: typeof v === 'object' && v ? fin(v.z) : null,
    rot: typeof v === 'object' && v && Number.isFinite(v.rot) ? v.rot : 0,
  };
}

export function migrate(raw) {
  let p = raw && typeof raw === 'object' ? { ...raw } : {};
  let v = Number.isInteger(p.version) ? p.version : 0;
  for (const m of MIGRATIONS) {
    if (m.to > v) { p = m.up(p); v = m.to; }
  }
  return p;
}
