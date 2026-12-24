// What the player can sensibly buy next. Used by the hints, the glow on the Shop and Build buttons
// and the simulation, so all three always agree. Pure: data + profile in, a suggestion out.
import { BUILDINGS, buildingLevel, nextPier, nextPlot, groupOf } from './rules.js';

export const UPGRADE_SLOTS = ['rod', 'line', 'reel', 'hook'];

/** The next step up in one slot: the cheapest thing better than what is in use. */
export function nextInSlot(data, profile, slot) {
  const items = data.items?.[groupOf(slot)] ?? {};
  const now = items[profile.gear?.[slot]]?.cost ?? 0;
  const owned = profile.owned?.[groupOf(slot)] ?? [];
  const next = Object.entries(items)
    .filter(([id, it]) => !it.retired && it.cost > now && !owned.includes(id))
    .sort((a, b) => a[1].cost - b[1].cost)[0];
  return next ? { slot, id: next[0], cost: next[1].cost, name: next[1].name } : null;
}

/** The cheapest gear step across the four slots that decide how long a chain holds. */
export function nextUpgrade(data, profile) {
  return UPGRADE_SLOTS.map((slot) => nextInSlot(data, profile, slot)).filter(Boolean).sort((a, b) => a.cost - b.cost)[0] ?? null;
}

/** The cheapest thing that can be built now: { kind, id, cost, sub } (sub = the Build tab it lives on). */
export function nextBuild(data, profile, { hire = null } = {}) {
  const list = [];
  const plot = nextPlot(data, profile);
  if (plot) list.push({ kind: 'plot', id: plot, sub: 'land', cost: data.economy.plots[plot].cost });
  const pier = nextPier(data, profile);
  if (pier?.plotOwned) list.push({ kind: 'pier', id: pier.id, sub: 'piers', cost: pier.cost });
  for (const id of BUILDINGS) {
    const def = data.economy?.buildings?.[id];
    if (!def || def.hidden) continue;
    const b = buildingLevel(data, profile, id);
    if (b?.next && b.siteOwned) list.push({ kind: 'building', id, sub: 'buildings', cost: b.next.cost });
  }
  if (hire != null) list.push({ kind: 'crew', id: 'crew', sub: 'crew', cost: hire });
  return list.sort((a, b) => a.cost - b.cost)[0] ?? null;
}
