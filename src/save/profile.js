// Versioned player profile. Where it is kept (site storage or this browser): src/portal/storage.js.
// Players must never lose progress: every load runs the migration list, then sanitizeProfile (fills gaps,
// repairs bad values). When it is written: src/save/autosave.js.
import { BUILDINGS, deriveGear } from '../economy/rules.js';
import { clearSave, loadSave, saveUnknown } from '../portal/index.js';
import { startAutosave, saveProfile, stopAutosave } from './autosave.js';

import { PROFILE_VERSION, buildingState, migrate } from './migrations.js';

export { saveProfile, scheduleSave } from './autosave.js';
export { MIGRATIONS, PROFILE_VERSION, buildingState, migrate } from './migrations.js';

const num = (v, fallback = 0, min = 0) => (Number.isFinite(v) && v >= min ? v : fallback);
const int = (v, fallback = 0, min = 0) => Math.floor(num(v, fallback, min));
const strArr = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : []);

function startIsland(data) {
  const s = data.economy?.start?.island ?? {};
  return {
    plots: [...(s.plots ?? ['sandbar'])],
    piers: [...(s.piers ?? [])],
    buildings: Object.fromEntries(BUILDINGS.map((b) => [b, buildingState(s.buildings?.[b], b === 'shop' ? 1 : 0)])),
    boat: s.boat ?? 'rowboat',
  };
}

export function newProfile(data, test = false) {
  const start = data.economy?.start ?? {};
  const now = Date.now();
  const gear = { rod: 'splitcane', reel: 'click_reel', line: 'cotton_line', bait: 'breadcrust', hook: 'bent_pin', sinker: 'pebble_sinker', float: 'cork_float', leader: null, lure: null, ...start.gear };
  return {
    version: PROFILE_VERSION,
    createdAt: now,
    lastSeen: now,
    coins: test && data.economy?.test?.startCoins ? data.economy.test.startCoins : start.coins ?? 15,
    pearls: start.pearls ?? 0,
    gear,
    owned: { rods: [gear.rod], reels: [gear.reel], lines: [gear.line], baits: [gear.bait], hooks: [gear.hook], sinkers: [gear.sinker], floats: [gear.float], leaders: [], lures: [], tools: [] },
    stacks: {},
    condition: { rodBroken: {}, rodStrain: {}, lineWear: 0 },
    cooler: [],
    held: null,
    catchSeq: 0,
    fishdex: {},
    island: startIsland(data),
    workers: [],
    unlockedIslands: ['driftwood_cove'],
    currentIsland: 'driftwood_cove',
    watch: 0,
    market: { saturation: {}, at: now },
    idle: { carry: 0 },
    pendingOffline: null,
    stats: { caught: 0, sold: 0, earned: 0, lost: 0 },
    settings: { sound: true, quality: 'auto' },
  };
}

function cleanCatch(c) {
  if (!c || typeof c !== 'object' || typeof c.fishId !== 'string') return null;
  return {
    id: typeof c.id === 'string' ? c.id : `c${Math.random().toString(36).slice(2, 9)}`,
    fishId: c.fishId,
    variant: typeof c.variant === 'string' ? c.variant : 'basic',
    weight: num(c.weight, 0),
    sizeClass: typeof c.sizeClass === 'string' ? c.sizeClass : 'normal',
    islandId: typeof c.islandId === 'string' ? c.islandId : 'driftwood_cove',
    perfect: !!c.perfect,
    at: num(c.at, Date.now()),
  };
}

/** Repair any profile into a valid current one. Unknown fish/items are kept where harmless, never crash the game. */
export function sanitizeProfile(raw, data, test = false) {
  const base = newProfile(data, test);
  const p = raw && typeof raw === 'object' ? raw : {};
  const items = data.items ?? {};
  const out = { ...base };

  out.version = PROFILE_VERSION;
  out.createdAt = num(p.createdAt, base.createdAt);
  out.lastSeen = Math.min(num(p.lastSeen, base.lastSeen), Date.now());
  out.coins = int(p.coins, base.coins);
  out.pearls = int(p.pearls, base.pearls);
  out.catchSeq = int(p.catchSeq, 0);

  // owned gear: keep starters, drop ids no longer in items.json
  out.owned = {};
  for (const group of ['rods', 'reels', 'lines', 'baits', 'hooks', 'sinkers', 'floats', 'leaders', 'lures', 'tools']) {
    const known = Object.keys(items[group] ?? {});
    const owned = strArr(p.owned?.[group]).filter((id) => !known.length || known.includes(id));
    const starters = known.filter((id) => (items[group][id]?.cost ?? 1) === 0);
    out.owned[group] = [...new Set([...starters, ...(base.owned[group] ?? []).filter((id) => !known.length || known.includes(id)), ...owned])];
  }
  out.gear = { ...base.gear };
  for (const [slot, group, optional] of [['rod', 'rods'], ['reel', 'reels'], ['line', 'lines'], ['bait', 'baits'], ['hook', 'hooks'], ['sinker', 'sinkers'], ['float', 'floats'], ['leader', 'leaders', true], ['lure', 'lures', true]]) {
    const id = p.gear?.[slot];
    out.gear[slot] = typeof id === 'string' && out.owned[group].includes(id) ? id : optional ? null : out.owned[group][0] ?? base.gear[slot];
  }
  out.stacks = Object.fromEntries(Object.entries(p.stacks && typeof p.stacks === 'object' ? p.stacks : {}).filter(([, n]) => Number.isFinite(n) && n > 0).map(([k, n]) => [k, Math.floor(n)]));
  // a stack bait/lure with nothing left falls back to bread crust / no lure
  if (out.gear.bait !== 'breadcrust' && !items.baits?.[out.gear.bait]?.unlimited && !(out.stacks[out.gear.bait] > 0)) out.gear.bait = 'breadcrust';
  if (out.gear.lure && !(out.stacks[out.gear.lure] > 0)) out.gear.lure = null;
  const cond = p.condition && typeof p.condition === 'object' ? p.condition : {};
  out.condition = {
    rodBroken: Object.fromEntries(Object.entries(cond.rodBroken ?? {}).filter(([id, v]) => v === true && !items.rods?.[id]?.unbreakable)),
    rodStrain: Object.fromEntries(Object.entries(cond.rodStrain ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0)),
    lineWear: Math.min(1, num(cond.lineWear, 0)),
  };

  out.cooler = (Array.isArray(p.cooler) ? p.cooler : []).map(cleanCatch).filter(Boolean);
  out.held = cleanCatch(p.held);

  out.fishdex = {};
  for (const [id, r] of Object.entries(p.fishdex && typeof p.fishdex === 'object' ? p.fishdex : {})) {
    if (!r || typeof r !== 'object') continue;
    const variants = {};
    for (const [v, n] of Object.entries(r.variants && typeof r.variants === 'object' ? r.variants : {})) {
      if (Number.isFinite(n) && n > 0) variants[v] = Math.floor(n);
    }
    if (!Object.keys(variants).length) variants.basic = int(r.count, 1, 0) || 1;   // records from before variants
    out.fishdex[id] = {
      count: int(r.count, 1, 0),
      heaviest: num(r.heaviest, 0),
      heaviestSize: typeof r.heaviestSize === 'string' ? r.heaviestSize : 'normal',
      first: num(r.first, Date.now()),
      variants,
      sets: Object.fromEntries(Object.entries(r.sets && typeof r.sets === 'object' ? r.sets : {}).filter(([, v]) => v === true)),
    };
  }

  const econ = data.economy ?? {};
  out.island = { ...base.island, buildings: {} };
  const known = (obj) => Object.keys(obj ?? {}).filter((k) => !k.startsWith('_'));
  const plotIds = known(econ.plots);
  const pierIds = known(econ.piers);
  out.island.plots = [...new Set([...base.island.plots, ...strArr(p.island?.plots).filter((id) => !plotIds.length || plotIds.includes(id))])];
  out.island.piers = strArr(p.island?.piers).filter((id) => !pierIds.length || pierIds.includes(id));
  out.island.boat = typeof p.island?.boat === 'string' && (!econ.boats || econ.boats[p.island.boat]) ? p.island.boat : base.island.boat;
  for (const b of BUILDINGS) {
    const max = (econ.buildings?.[b]?.levels?.length ?? 1) - 1;
    const have = p.island?.buildings?.[b];
    const st = have == null ? { ...base.island.buildings[b] } : buildingState(have, base.island.buildings[b].level);
    st.level = Math.min(st.level, Math.max(0, max));
    out.island.buildings[b] = st;
  }
  out.island.buildings.shop.level = Math.max(base.island.buildings.shop.level ?? 1, out.island.buildings.shop.level);   // there is always a shop

  out.workers = (Array.isArray(p.workers) ? p.workers : [])
    .filter((w) => w && typeof w === 'object')
    .map((w, i) => ({ id: typeof w.id === 'string' ? w.id : `w${i + 1}`, name: typeof w.name === 'string' ? w.name : 'Deckhand', hiredAt: num(w.hiredAt, Date.now()) }));

  const islandIds = Object.keys(data.islands ?? {});
  out.unlockedIslands = [...new Set(['driftwood_cove', ...strArr(p.unlockedIslands).filter((id) => !islandIds.length || islandIds.includes(id))])];
  out.currentIsland = out.unlockedIslands.includes(p.currentIsland) ? p.currentIsland : 'driftwood_cove';
  out.watch = Math.min(int(p.watch, 0), econ.offline?.watch?.length ?? 0);
  // Idle ladders, the chest charm and placed decorations (added 10-12 Nov; they were being dropped
  // on every load because this function rebuilds the profile from known fields).
  for (const k of ['training', 'netting', 'armoury']) out[k] = Math.min(int(p[k], 0), econ.crewTraining?.[k]?.tiers ?? 0);
  out.charm = p.charm && typeof p.charm.kind === 'string' && num(p.charm.casts, 0) > 0 ? { kind: p.charm.kind, casts: int(p.charm.casts, 0) } : null;
  out.island.decor = (Array.isArray(p.island?.decor) ? p.island.decor : [])
    .filter((d) => d && typeof d.uid === 'string' && typeof d.item === 'string' && Number.isFinite(d.x) && Number.isFinite(d.z) && (!econ.decor?.items || econ.decor.items[d.item]))
    .slice(0, 150).map((d) => ({ uid: d.uid, item: d.item, x: d.x, z: d.z, rot: Number.isFinite(d.rot) ? d.rot : 0 }));

  out.market = {
    saturation: Object.fromEntries(Object.entries(p.market?.saturation ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0)),
    at: num(p.market?.at, Date.now()),
  };
  out.idle = { carry: num(p.idle?.carry, 0) % 1 };
  const po = p.pendingOffline;
  out.pendingOffline = po && typeof po === 'object' && num(po.total, 0) > 0
    ? { seconds: num(po.seconds, 0), capped: !!po.capped, crew: int(po.crew), nets: int(po.nets), aquarium: int(po.aquarium), crewFish: int(po.crewFish), total: int(po.total) }
    : null;
  out.stats = {
    caught: int(p.stats?.caught), sold: int(p.stats?.sold), earned: int(p.stats?.earned), lost: int(p.stats?.lost),
  };
  out.settings = {
    sound: p.settings?.sound !== false,
    quality: ['low', 'auto', 'high'].includes(p.settings?.quality) ? p.settings.quality : 'auto',
  };
  return out;
}

// ---------------------------------------------------------------- load and erase
/** Wipe this save (Settings > Erase). Test and normal saves are separate. Await it before a reload. */
export async function eraseSave(state) {
  stopAutosave();
  state.profile = null;
  await clearSave();
}

function note(text) {
  const el = document.createElement('div');
  el.className = 'save-paused';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 8000);
}

export async function loadProfile(state, events) {
  const text = await loadSave({ test: state.test });
  let raw = null, damaged = false;
  if (text) {
    try { raw = JSON.parse(text); } catch (err) { damaged = true; console.warn('[save] damaged save, a copy is kept', err); }
    if (!damaged && (typeof raw !== 'object' || !raw)) { raw = null; damaged = true; }
  }
  state.profile = sanitizeProfile(raw ? migrate(raw) : null, state.data, state.test);
  state.gear = deriveGear(state.data, state.profile);
  state.saveInfo = { fresh: !raw, unknown: saveUnknown(), damaged };
  if (saveUnknown()) note('Connection trouble: your progress is safe. Reload when you have signal.');
  startAutosave(state, events);
  saveProfile();
  return state.profile;
}
