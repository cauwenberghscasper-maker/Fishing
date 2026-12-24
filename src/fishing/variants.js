// Variant roll at spawn (master prompt 4.4b). Chances come from Agent B's public/data/variants.json;
// until it exists this fallback mirrors the ids so everything downstream already works.
const FALLBACK = {
  basic: { kind: 'basic', name: '', chance: 0.86, valueMult: 1 },
  bleached: { kind: 'morph', name: 'Bleached', chance: 0.035, valueMult: 1.5 },
  inkdark: { kind: 'morph', name: 'Inkdark', chance: 0.03, valueMult: 1.75 },
  gilded: { kind: 'morph', name: 'Gilded', chance: 0.02, valueMult: 2 },
  storm: { kind: 'element', element: 'storm', name: 'Storm', chance: 0.006, islandBoost: { stormspire_isles: 4 }, weatherBoost: { storm: 3 }, valueMult: 12 },
  frost: { kind: 'element', element: 'frost', name: 'Frost', chance: 0.006, islandBoost: { frostfang_fjord: 4 }, weatherBoost: { snow: 3 }, valueMult: 10 },
  ember: { kind: 'element', element: 'fire', name: 'Ember', chance: 0.006, islandBoost: { ember_caldera: 4 }, valueMult: 10 },
  bloom: { kind: 'element', element: 'bloom', name: 'Bloom', chance: 0.006, islandBoost: { mossback_bayou: 4 }, valueMult: 8 },
  rune: { kind: 'element', element: 'rune', name: 'Rune', chance: 0.005, islandBoost: { sunken_temple: 4 }, valueMult: 15 },
  abyss: { kind: 'element', element: 'deep', name: 'Abyss', chance: 0.004, islandBoost: { the_abyss: 4 }, valueMult: 25 },
  tide: { kind: 'element', element: 'tide', name: 'Tide', chance: 0.008, islandBoost: { driftwood_cove: 3 }, valueMult: 5 },
  rust: { kind: 'element', element: 'rust', name: 'Rust', chance: 0.006, islandBoost: { wreck_reef: 4 }, valueMult: 10 },
};

export function variantTable(state) {
  const v = state.data?.variants;
  return v && typeof v === 'object' && Object.keys(v).length ? v : FALLBACK;
}

export function variantInfo(state, id) {
  return variantTable(state)[id] || FALLBACK[id] || FALLBACK.basic;
}

/** The rank ladder (variants.json step): the same species from Common up to Legendary morphs. */
export function rankOf(state, id) {
  const v = variantInfo(state, id);
  return { rank: v.rank || (v.kind === 'element' ? 'mythic' : 'common'), step: v.step ?? (v.kind === 'element' ? 11 : 0) };
}
/** n steps up the morph ladder (an elemental fish stays elemental; the top morph stays). */
export function stepUp(state, id, n = 1) {
  const table = variantTable(state);
  const cur = table[id] || table.basic || { step: 0 };
  if (cur.kind === 'element') return id;
  const ladder = Object.entries(table).filter(([k, v]) => !k.startsWith('_') && v && v.kind !== 'element' && Number.isFinite(v.step)).sort((a, b) => a[1].step - b[1].step);
  const i = Math.max(0, ladder.findIndex(([k]) => k === (id || 'basic')));
  return ladder[Math.min(ladder.length - 1, i + n)]?.[0] ?? id;
}

/** The elemental variant that belongs to this island (highest island boost), e.g. tide on Driftwood Cove. */
export function islandElement(state, islandId) {
  let best = null;
  for (const [id, v] of Object.entries(variantTable(state))) {
    const b = v?.kind === 'element' ? v.islandBoost?.[islandId] || 0 : 0;
    if (b > 1 && (!best || b > best.b)) best = { id, b };
  }
  return best?.id || 'tide';
}

export function isElemental(state, id) {
  return variantInfo(state, id).kind === 'element';
}

/** Like rollVariant, with the true chance it was rolled with: { id, chance }. luck lifts everything that
 *  is not plain, the rare ones the most. */
export function rollVariantOdds(state, islandId, weather = 'clear', elementBoost = 1, luck = 1, rng = Math.random) {
  const entries = Object.entries(variantTable(state)).filter(([k, v]) => !k.startsWith('_') && v && Number.isFinite(v.chance));
  const raw = entries.map(([, v]) => v.chance * (v.islandBoost?.[islandId] || 1) * (v.weatherBoost?.[weather] || 1) * (v.kind === 'element' ? (state.test ? 30 : 1) * elementBoost : 1));
  const all = raw.reduce((a, b) => a + b, 0) || 1;
  const weights = raw.map((w, i) => (entries[i][0] === 'basic' ? w : w * Math.pow(luck, w / all > 0.02 ? 0.5 : 1)));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let r = rng() * total;
  for (let i = 0; i < entries.length; i++) { r -= weights[i]; if (r <= 0) return { id: entries[i][0], chance: weights[i] / total }; }
  return { id: 'basic', chance: 1 };
}
