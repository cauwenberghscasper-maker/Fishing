// Hauls pay straight into coins: no cooler, no trip to the shop. One path for everything that comes
// off the line: `fish:caught` with a chain is recorded and waits for `chain:haul`, a fish without one
// (a chest fish) is a haul of one. Either way the UI gets a single `haul:landed` to celebrate.
import { fishValue, sizeClassById, sizeClassFor, variantOf } from './rules.js';
import { getCount } from './counters.js';
import { factorsOf, productOf } from './power.js';
import { noteHaul } from './goals.js';

const ORPHAN_MS = 4000;   // a recorded chain whose chain:haul never came still pays

export function createHauls({ state, events, addCoins, record, wear, changed }) {
  const waiting = [];
  let orphan = 0;
  const data = () => state.data;
  const P = () => state.profile;

  /** The catch as the logbook keeps it. */
  function entryOf(payload) {
    const fishId = String(payload.fishId ?? '');
    const fish = data().fish?.[fishId];
    const weight = Number.isFinite(payload.weight) && payload.weight > 0 ? Math.round(payload.weight * 100) / 100 : fish?.weight?.[0] ?? 0.1;
    const p = P();
    const entry = {
      id: `c${++p.catchSeq}`,
      fishId,
      variant: variantOf(data(), payload.variant ?? 'basic').id,
      weight,
      sizeClass: sizeClassById(data(), payload.sizeClass)?.id ?? sizeClassFor(data(), fishId, weight).id,
      islandId: payload.islandId ?? state.world?.islandId ?? 'driftwood_cove',
      perfect: !!payload.perfectCast,
      at: Date.now(),
    };
    return entry;
  }

  function onCaught(payload = {}) {
    if (!data().fish?.[payload.fishId]) { console.warn('[economy] caught an unknown fish id', payload.fishId); return; }
    const entry = entryOf(payload);
    const value = Number.isFinite(payload.value) ? payload.value : fishValue(data(), P(), entry);
    const flags = record(entry);   // logbook, counts; returns { isNew, isRecord, isNewVariant, completed }
    wear?.(entry.weight);
    const row = { ...entry, value, size: payload.size ?? 'normal', odds: payload.odds ?? 1, ...flags };
    if (payload.chain) {
      waiting.push(row);
      clearTimeout(orphan);
      orphan = setTimeout(() => { if (waiting.length) settle({ count: waiting.length }); }, ORPHAN_MS);
      return;
    }
    settle({ count: 1, chest: payload.source === 'chest' }, [row]);
  }

  /**
   * Pay a haul and tell the UI. `chain:haul` = { count, mult, base, factors, total, show, fish }, smallest
   * first. The paid total is always exactly base x every factor, the same sum the player is shown.
   */
  function settle(haul = {}, rows = null) {
    clearTimeout(orphan);
    const known = rows ?? waiting.splice(0);
    const list = (haul.fish?.length ? haul.fish : [...known]).map((f) => {
      const at = known.findIndex((k) => k.fishId === f.fishId && (!f.variant || k.variant === f.variant));
      const k = at >= 0 ? known.splice(at, 1)[0] : null;
      const pick = (key, none) => f[key] ?? k?.[key] ?? none;
      return { fishId: f.fishId, variant: pick('variant', 'basic'), weight: pick('weight', 0), size: pick('size', 'normal'), odds: pick('odds', 1), value: Math.max(1, Math.round(pick('value', 1))), isNew: !!k?.isNew, isRecord: !!k?.isRecord, isNewVariant: !!k?.isNewVariant };
    });
    if (!list.length) return;
    const p = P();
    const count = Math.max(1, haul.count ?? list.length);
    const base = list.reduce((a, f) => a + f.value, 0);
    const factors = haul.factors?.length ? haul.factors.filter((f) => f.mult > 1) : factorsOf(data(), p, list, haul.mult ?? 1);
    const total = Math.round(base * productOf(factors));
    const best = getCount(p, 'best');
    p.stats.sold += list.length;
    if (!haul.chest) noteHaul(p, total);   // a small chest fish must not shrink the daily rewards
    // The UI hears about the haul before the coins move, so the purse can wait for the show.
    events.emit('haul:landed', { count, base, factors, total, show: haul.show ?? 0, fish: list, chest: !!haul.chest, chainRecord: count > best && count >= 2, best: Math.max(best, count) });
    addCoins(total);
    changed('coins', 'fishdex', 'stats', 'stacks');
  }

  events.on('fish:caught', onCaught);
  events.on('chain:haul', (haul) => settle(haul));
  return { onCaught };
}
