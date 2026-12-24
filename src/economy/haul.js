// Hauls pay straight into coins: no cooler, no trip to the shop. One path for everything that comes
// off the line: `fish:caught` with a chain is recorded and waits for `chain:haul`, a fish without one
// (a chest fish) is a haul of one. Either way the UI gets a single `haul:landed` to celebrate.
import { priceOf, sizeClassById, sizeClassFor, variantOf } from './rules.js';
import { getCount, setCount } from './counters.js';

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
    const bonus = Number(payload.mastery?.valueMult);
    if (Number.isFinite(bonus) && bonus > 1) entry.bonus = Math.min(5, bonus);
    return entry;
  }

  function onCaught(payload = {}) {
    if (!data().fish?.[payload.fishId]) { console.warn('[economy] caught an unknown fish id', payload.fishId); return; }
    const entry = entryOf(payload);
    const value = priceOf(data(), P(), state.test, entry);
    const flags = record(entry);   // logbook, counts; returns { isNew, isRecord, isNewVariant, completed }
    wear?.(entry.weight);
    const row = { ...entry, value, ...flags };
    if (payload.chain) {
      waiting.push(row);
      clearTimeout(orphan);
      orphan = setTimeout(() => { if (waiting.length) settle({ count: waiting.length, mult: 1, fish: waiting.map((w) => ({ ...w })) }); }, ORPHAN_MS);
      return;
    }
    settle({ count: 1, mult: 1, total: value, fish: [row], chest: payload.source === 'chest' }, [row]);
  }

  /** Pay a haul and tell the UI. `chain:haul` = { count, mult, total, fish: [...] }, smallest first. */
  function settle(haul = {}, rows = null) {
    clearTimeout(orphan);
    const known = rows ?? waiting.splice(0);
    const list = (haul.fish?.length ? haul.fish : known).map((f, i) => {
      const at = known.findIndex((k) => k.fishId === f.fishId && (!f.variant || k.variant === f.variant));
      const k = at >= 0 ? known.splice(at, 1)[0] : null;
      const value = Number.isFinite(f.value) ? f.value : k?.value ?? 0;
      return { fishId: f.fishId, variant: f.variant ?? k?.variant ?? 'basic', weight: f.weight ?? k?.weight ?? 0, sizeClass: f.sizeClass ?? k?.sizeClass ?? 'normal', value, isNew: !!k?.isNew, isRecord: !!k?.isRecord, isNewVariant: !!k?.isNewVariant, completed: k?.completed ?? [], order: i };
    });
    if (!list.length) return;
    const p = P();
    const count = Math.max(1, haul.count ?? list.length);
    const mult = Math.max(1, haul.mult ?? 1);
    const sum = list.reduce((a, f) => a + f.value, 0);
    const total = Math.max(1, Math.round(Number.isFinite(haul.total) ? haul.total : sum * mult));
    const best = getCount(p, 'best');
    const bestHaul = getCount(p, 'bestpay');
    if (count > best) setCount(p, 'best', count);
    if (total > bestHaul) setCount(p, 'bestpay', total);
    p.stats.sold += list.length;
    // The UI hears about the haul before the coins move, so the purse can wait for the show.
    events.emit('haul:landed', { count, mult, sum, total, fish: list, chest: !!haul.chest, chainRecord: count > best && count >= 2, best: Math.max(best, count) });
    addCoins(total);
    changed('coins', 'fishdex', 'stats', 'stacks');
  }

  events.on('fish:caught', onCaught);
  events.on('chain:haul', (haul) => settle(haul));
  return { onCaught };
}
